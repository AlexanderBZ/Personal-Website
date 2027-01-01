import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { get, put } from "@vercel/blob";

const MAX_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9._-]+$/;
const STRIPPED_PNG_CHUNKS = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);
const STRIPPED_JPEG_MARKERS = new Set([0xe1, 0xed, 0xfe]); // APP1 (EXIF/XMP), APP13 (IPTC), COM

function hasBytesAt(
  bytes: Uint8Array,
  expected: readonly number[],
  offset = 0,
): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((val, idx) => bytes[offset + idx] === val);
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIG = [0xff, 0xd8, 0xff];
const GIF87_SIG = [0x47, 0x49, 0x46, 0x38, 0x37, 0x61];
const GIF89_SIG = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61];
const RIFF_SIG = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIG = [0x57, 0x45, 0x42, 0x50];
const FTYP_SIG = [0x66, 0x74, 0x79, 0x70];
const AVIF_BRAND = [0x61, 0x76, 0x69, 0x66]; // "avif"
const AVIS_BRAND = [0x61, 0x76, 0x69, 0x73]; // "avis"

function isAvifSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 12 || !hasBytesAt(bytes, FTYP_SIG, 4)) return false;
  const boxSize =
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0;
  const scanEnd = Math.min(bytes.length, boxSize >= 12 ? boxSize : 64, 64);
  for (let offset = 8; offset + 4 <= scanEnd; offset += 4) {
    if (offset === 12) continue; // minor_version field in ISO BMFF ftyp box
    if (
      hasBytesAt(bytes, AVIF_BRAND, offset) ||
      hasBytesAt(bytes, AVIS_BRAND, offset)
    ) {
      return true;
    }
  }
  return false;
}

function matchesImageSignature(bytes: Uint8Array, mime: string): boolean {
  switch (mime) {
    case "image/png":
      return hasBytesAt(bytes, PNG_SIG);
    case "image/jpeg":
      return hasBytesAt(bytes, JPEG_SIG);
    case "image/gif":
      return hasBytesAt(bytes, GIF87_SIG) || hasBytesAt(bytes, GIF89_SIG);
    case "image/webp":
      return hasBytesAt(bytes, RIFF_SIG) && hasBytesAt(bytes, WEBP_SIG, 8);
    case "image/avif":
      return isAvifSignature(bytes);
    default:
      return false;
  }
}

function concatUint8Arrays(parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const part of parts) total += part.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function skipJpegFillBytes(bytes: Uint8Array, offset: number): number {
  let pos = offset;
  while (pos < bytes.length && bytes[pos] === 0xff) {
    pos += 1;
  }
  return pos;
}

function isStandaloneJpegMarker(marker: number): boolean {
  return (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01;
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return bytes;
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;
  let stripped = false;

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) return bytes;
    offset = skipJpegFillBytes(bytes, offset);
    if (offset >= bytes.length) break;

    const marker = bytes[offset];
    offset += 1;

    // SOS (0xDA) starts entropy-coded scan data; EOI (0xD9) ends the image.
    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(offset - 2));
      return stripped ? concatUint8Arrays(parts) : bytes;
    }

    if (isStandaloneJpegMarker(marker)) {
      parts.push(bytes.subarray(offset - 2, offset));
      continue;
    }

    if (offset + 2 > bytes.length) return bytes;
    const segLen = (bytes[offset] << 8) | bytes[offset + 1];
    if (segLen < 2 || offset + segLen > bytes.length) return bytes;

    if (STRIPPED_JPEG_MARKERS.has(marker)) {
      stripped = true;
    } else {
      parts.push(bytes.subarray(offset - 2, offset + segLen));
    }
    offset += segLen;
  }

  return stripped ? concatUint8Arrays(parts) : bytes;
}

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  if (bytes.length <= 8 || !hasBytesAt(bytes, PNG_SIG)) {
    return bytes;
  }

  const parts: Uint8Array[] = [bytes.subarray(0, 8)];
  let offset = 8;
  let stripped = false;

  while (offset + 12 <= bytes.length) {
    const dataLen =
      ((bytes[offset] << 24) |
        (bytes[offset + 1] << 16) |
        (bytes[offset + 2] << 8) |
        bytes[offset + 3]) >>>
      0;
    const chunkEnd = offset + 12 + dataLen;
    if (chunkEnd > bytes.length) {
      return bytes;
    }

    const chunkType = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );

    if (STRIPPED_PNG_CHUNKS.has(chunkType)) {
      stripped = true;
    } else {
      parts.push(bytes.subarray(offset, chunkEnd));
    }

    offset = chunkEnd;
    if (chunkType === "IEND") break;
  }

  return stripped ? concatUint8Arrays(parts) : bytes;
}

/**
 * Losslessly strips EXIF/XMP/IPTC/comment metadata chunks from JPEG and PNG
 * uploads so location and camera metadata are not published publicly.
 */
function stripImageMetadata(bytes: Uint8Array, mime: string): Uint8Array {
  if (mime === "image/jpeg") return stripJpegMetadata(bytes);
  if (mime === "image/png") return stripPngMetadata(bytes);
  return bytes;
}

function shouldUseVercelBlob(): boolean {
  if (process.env.USE_LOCAL_BLOB === "true") {
    return false;
  }
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN?.trim() ||
      process.env.BLOB_STORE_ID?.trim(),
  );
}

function getLocalMediaDir(): string {
  const configured = process.env.LOCAL_MEDIA_DIR?.trim();
  return configured
    ? path.resolve(/*turbopackIgnore: true*/ configured)
    : path.join(/*turbopackIgnore: true*/ process.cwd(), ".local-media");
}

function isValidMediaSegments(segments: string[]): boolean {
  if (segments.length < 2 || segments.length > 8) return false;
  if (segments[0] !== "uploads") return false;
  return segments.every(
    (seg) =>
      seg.length > 0 &&
      seg !== "." &&
      seg !== ".." &&
      SAFE_SEGMENT_REGEX.test(seg),
  );
}

function getMimeFromPath(filePath: string): string | null {
  const ext = path.extname(filePath).slice(1).toLowerCase();
  return EXT_TO_MIME[ext] ?? null;
}

export async function uploadStudioMedia(file: File): Promise<
  | { ok: true; url: string; path: string }
  | { ok: false; error: string; status: number }
> {
  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return {
      ok: false,
      error: "Unsupported image format. Use PNG, JPEG, WebP, GIF, or AVIF.",
      status: 400,
    };
  }

  if (file.size === 0 || file.size > MAX_MEDIA_BYTES) {
    return {
      ok: false,
      error: "Image must be between 1 byte and 10 MB.",
      status: 413,
    };
  }

  const rawBytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageSignature(rawBytes, file.type)) {
    return {
      ok: false,
      error: "File contents do not match the declared image format.",
      status: 400,
    };
  }

  const bytes = stripImageMetadata(rawBytes, file.type);

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const filename = `${crypto.randomUUID()}.${ext}`;
  const storagePath = `uploads/${year}/${month}/${filename}`;

  if (shouldUseVercelBlob()) {
    try {
      await put(storagePath, Buffer.from(bytes), {
        access: "private",
        contentType: file.type,
        addRandomSuffix: false,
        cacheControlMaxAge: 31536000,
      });
    } catch (error) {
      console.error("Vercel Blob media upload failed:", error);
      return { ok: false, error: "Failed to upload image", status: 500 };
    }
  } else {
    const baseDir = getLocalMediaDir();
    const targetPath = path.resolve(baseDir, storagePath);
    if (!targetPath.startsWith(`${baseDir}${path.sep}`)) {
      return { ok: false, error: "Invalid media path", status: 400 };
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, bytes);
  }

  return {
    ok: true,
    url: `/api/media/${storagePath}`,
    path: storagePath,
  };
}

export async function readStudioMedia(
  segments: string[],
): Promise<{ stream: ReadableStream<Uint8Array>; contentType: string } | null> {
  if (!isValidMediaSegments(segments)) return null;
  const storagePath = segments.join("/");
  const contentType = getMimeFromPath(storagePath);
  if (!contentType) return null;

  if (shouldUseVercelBlob()) {
    try {
      const result = await get(storagePath, {
        access: "private",
      });
      if (!result || result.statusCode !== 200 || !result.stream) {
        return null;
      }
      return { stream: result.stream, contentType };
    } catch (error) {
      console.error("Vercel Blob media read failed:", error);
      return null;
    }
  }

  const baseDir = getLocalMediaDir();
  const targetPath = path.resolve(baseDir, storagePath);
  if (!targetPath.startsWith(`${baseDir}${path.sep}`)) {
    return null;
  }
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    return null;
  }
  const stream = Readable.toWeb(
    fs.createReadStream(targetPath),
  ) as ReadableStream<Uint8Array>;
  return { stream, contentType };
}

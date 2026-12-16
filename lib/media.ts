import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const DEFAULT_BUCKET = "studio-media";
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

function getSupabaseMediaClient(): {
  client: SupabaseClient;
  bucket: string;
} | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  const bucket = process.env.SUPABASE_MEDIA_BUCKET?.trim() || DEFAULT_BUCKET;
  return {
    client: createClient(url, key, { auth: { persistSession: false } }),
    bucket,
  };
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

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageSignature(bytes, file.type)) {
    return {
      ok: false,
      error: "File contents do not match the declared image format.",
      status: 400,
    };
  }

  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const filename = `${crypto.randomUUID()}.${ext}`;
  const storagePath = `uploads/${year}/${month}/${filename}`;

  const supabase = getSupabaseMediaClient();
  if (supabase) {
    const { error } = await supabase.client.storage
      .from(supabase.bucket)
      .upload(storagePath, bytes, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: false,
      });
    if (error) {
      console.error("Supabase media upload failed:", error);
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
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (!isValidMediaSegments(segments)) return null;
  const storagePath = segments.join("/");
  const contentType = getMimeFromPath(storagePath);
  if (!contentType) return null;

  const supabase = getSupabaseMediaClient();
  if (supabase) {
    const { data, error } = await supabase.client.storage
      .from(supabase.bucket)
      .download(storagePath);
    if (error || !data) return null;
    const buffer = await data.arrayBuffer();
    return { bytes: new Uint8Array(buffer), contentType };
  }

  const baseDir = getLocalMediaDir();
  const targetPath = path.resolve(baseDir, storagePath);
  if (!targetPath.startsWith(`${baseDir}${path.sep}`)) {
    return null;
  }
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    return null;
  }
  const bytes = fs.readFileSync(targetPath);
  return { bytes: new Uint8Array(bytes), contentType };
}

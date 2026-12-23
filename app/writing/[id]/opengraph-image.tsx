import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { getPostById } from "@/lib/posts";
import { SITE_CONFIG } from "@/lib/site";

export const alt = SITE_CONFIG.name;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

const FALLBACK_BG = "#06131c";

// Satori (next/og) supports TTF/OTF/WOFF but not WOFF2, so fonts are bundled locally as TTF.
function loadFont(fileName: string): Promise<Buffer | null> {
  return readFile(join(process.cwd(), "assets", "fonts", fileName)).catch(
    () => null,
  );
}

function loadCoverImageDataUrl(): Promise<string | null> {
  return readFile(join(process.cwd(), "app", "opengraph-image.png"))
    .then((buffer) => `data:image/png;base64,${buffer.toString("base64")}`)
    .catch(() => null);
}

const interMediumPromise = loadFont("Inter-Medium.ttf");
const coverImageDataUrlPromise = loadCoverImageDataUrl();

function getTitleFontSize(title: string): number {
  const length = title.trim().length;
  if (length <= 18) return 96;
  if (length <= 32) return 80;
  if (length <= 52) return 68;
  return 56;
}

export default async function PostOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, interMedium, coverImageDataUrl] = await Promise.all([
    params,
    interMediumPromise,
    coverImageDataUrlPromise,
  ]);
  const post = await getPostById(id);
  if (!post) {
    notFound();
  }

  const title = post.title;
  const fontSize = getTitleFontSize(title);

  const fonts = interMedium
    ? [
        {
          name: "Inter",
          data: interMedium,
          style: "normal" as const,
          weight: 500 as const,
        },
      ]
    : [];

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: FALLBACK_BG,
          color: "#ffffff",
          padding: "80px 96px",
          fontFamily:
            fonts.length > 0 ? '"Inter", sans-serif' : "sans-serif",
        }}
      >
        {coverImageDataUrl ? (
          <img
            src={coverImageDataUrl}
            alt=""
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : null}

        <div
          style={{
            position: "relative",
            display: "flex",
            justifyContent: "center",
            maxWidth: "1008px",
            fontSize,
            fontWeight: 500,
            lineHeight: 1.12,
            letterSpacing: "-0.03em",
            textAlign: "center",
            color: "#ffffff",
          }}
        >
          {title}
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    },
  );
}


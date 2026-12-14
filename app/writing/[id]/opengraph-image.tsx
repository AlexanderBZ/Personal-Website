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

const SQUARE_SIZE = 40;
const SQUARE_GAP = 8;
const ACCENT_COLOR = "#C42C1F";

// Satori (next/og) supports TTF/OTF/WOFF but not WOFF2, so fonts are bundled locally as TTF.
function loadFont(fileName: string): Promise<Buffer | null> {
  return readFile(join(process.cwd(), "assets", "fonts", fileName)).catch(
    () => null,
  );
}

const ebGaramondRegularPromise = loadFont("EBGaramond-Regular.ttf");

function getTitleFontSize(title: string): number {
  const length = title.trim().length;
  if (length <= 18) return 148;
  if (length <= 28) return 100;
  if (length <= 48) return 84;
  return 70;
}

export default async function PostOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, ebGaramondRegular] = await Promise.all([
    params,
    ebGaramondRegularPromise,
  ]);
  const post = await getPostById(id);
  if (!post) {
    notFound();
  }

  const title = post.title;
  const fontSize = getTitleFontSize(title);
  // EB Garamond's cap-top sits ~19% below the em-box top at lineHeight 1.05,
  // so offsetting the mark aligns the bottom-left square cleanly with the cap top.
  const markOffsetLeft = -(SQUARE_SIZE + SQUARE_GAP + 4);
  const markOffsetTop = Math.round(fontSize * 0.19) - (SQUARE_SIZE + SQUARE_GAP);

  const fonts = ebGaramondRegular
    ? [
        {
          name: "EB Garamond",
          data: ebGaramondRegular,
          style: "normal" as const,
          weight: 400 as const,
        },
      ]
    : [];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#000000",
          color: "#ffffff",
          padding: "80px 96px 80px 144px",
          fontFamily:
            fonts.length > 0 ? '"EB Garamond", Georgia, serif' : "Georgia, serif",
        }}
      >
        <div
          style={{
            position: "relative",
            display: "flex",
            maxWidth: "920px",
          }}
        >
          <div
            style={{
              position: "absolute",
              left: markOffsetLeft,
              top: markOffsetTop,
              display: "flex",
              flexDirection: "column",
              gap: SQUARE_GAP,
            }}
          >
            <div style={{ display: "flex", gap: SQUARE_GAP }}>
              <div
                style={{
                  width: SQUARE_SIZE,
                  height: SQUARE_SIZE,
                  backgroundColor: ACCENT_COLOR,
                }}
              />
              <div
                style={{
                  width: SQUARE_SIZE,
                  height: SQUARE_SIZE,
                  backgroundColor: ACCENT_COLOR,
                }}
              />
            </div>
            <div style={{ display: "flex" }}>
              <div
                style={{
                  width: SQUARE_SIZE,
                  height: SQUARE_SIZE,
                  backgroundColor: ACCENT_COLOR,
                }}
              />
            </div>
          </div>

          <div
            style={{
              fontSize,
              fontWeight: 400,
              lineHeight: 1.05,
              letterSpacing: "-0.01em",
              color: "#ffffff",
            }}
          >
            {title}
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      ...(fonts.length > 0 ? { fonts } : {}),
    },
  );
}


import { NextResponse } from "next/server";
import { readStudioMedia } from "@/lib/media";

export async function GET(
  request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const incomingUrl = new URL(request.url);
  if (incomingUrl.search) {
    incomingUrl.search = "";
    return NextResponse.redirect(incomingUrl, 308);
  }

  const { path: segments } = await context.params;
  const media = await readStudioMedia(segments);
  if (!media) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return new NextResponse(media.stream, {
    status: 200,
    headers: {
      "Content-Type": media.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

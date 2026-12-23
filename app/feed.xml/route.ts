import { getAllPosts, isValidIsoDate } from "@/lib/posts";
import { getPostUrl, SITE_CONFIG } from "@/lib/site";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toRfc2822Date(value?: string): string | undefined {
  if (!value) return undefined;
  const date = isValidIsoDate(value)
    ? new Date(`${value}T00:00:00.000Z`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toUTCString();
}

export async function GET() {
  const posts = await getAllPosts();
  const feedUrl = `${SITE_CONFIG.url}/feed.xml`;

  const lastBuildDate = posts.reduce<Date | undefined>((latest, post) => {
    const raw = post.updatedAt ?? post.date;
    const candidate = isValidIsoDate(raw)
      ? new Date(`${raw}T00:00:00.000Z`)
      : new Date(raw);
    if (Number.isNaN(candidate.getTime())) return latest;
    return !latest || candidate.getTime() > latest.getTime()
      ? candidate
      : latest;
  }, undefined);

  const itemsXml = posts
    .map((post) => {
      const postUrl = getPostUrl(post.id);
      const pubDate = toRfc2822Date(post.date);
      const description = post.summary.trim();
      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(postUrl)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(postUrl)}</guid>`,
        ...(pubDate ? [`      <pubDate>${escapeXml(pubDate)}</pubDate>`] : []),
        ...(description
          ? [`      <description>${escapeXml(description)}</description>`]
          : []),
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(SITE_CONFIG.name)}</title>`,
    `    <link>${escapeXml(SITE_CONFIG.url)}</link>`,
    `    <description>${escapeXml(SITE_CONFIG.description)}</description>`,
    "    <language>en-us</language>",
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    ...(lastBuildDate
      ? [`    <lastBuildDate>${escapeXml(lastBuildDate.toUTCString())}</lastBuildDate>`]
      : []),
    ...(itemsXml ? [itemsXml] : []),
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=300",
    },
  });
}

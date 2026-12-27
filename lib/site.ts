import type { Metadata } from "next";

const EMAIL_ADDRESS = "alexander@alexanderzwerner.com";
const EMAIL_SUBJECT = "Hey Alexander!";
const CONTACT_PROMPTS = [
  "What are you exploring now and why?",
  "What non-traditional things were you doing as a kid?",
  "Anything else on your mind",
] as const;
const EMAIL_BODY = CONTACT_PROMPTS.map(
  (prompt, index) => `${index + 1}) ${prompt}`,
).join("\n");

const SITE_URL = "https://www.alexanderzwerner.com";

export const SITE_CONFIG = {
  name: "Alexander Zwerner",
  url: SITE_URL,
  displayHost: SITE_URL.replace(/^https?:\/\/(www\.)?/, ""),
  description:
    "Builder. Angel Investor. Optimist. I work on new ideas at the frontier of AI, turn them into infra products people love, and help ambitious technical founders along the way.",
  location: "San Francisco",
  timeZone: "America/Los_Angeles",
  themeColor: "#fdfdfc",
  twitterHandle: "@hey_zwerner",
  contactPrompts: CONTACT_PROMPTS,
  links: {
    linkedin: "https://www.linkedin.com/in/alexander-zwerner/",
    github: "https://github.com/AlexanderBZ",
    x: "https://x.com/hey_zwerner",
    email: EMAIL_ADDRESS,
    mailto: `mailto:${EMAIL_ADDRESS}?subject=${encodeURIComponent(
      EMAIL_SUBJECT,
    )}&body=${encodeURIComponent(EMAIL_BODY)}`,
  },
} as const;

interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  type?: "website" | "article";
  publishedTime?: string;
  modifiedTime?: string;
}

/** Builds consistent Next.js Metadata with canonical URLs, OpenGraph, and Twitter cards. */
export function createPageMetadata({
  title,
  description,
  path,
  type = "website",
  publishedTime,
  modifiedTime,
}: PageMetadataOptions): Metadata {
  const fullTitle =
    type === "article" ? title : `${title} | ${SITE_CONFIG.name}`;
  const canonicalPath = path.startsWith("/") ? path : `/${path}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      title: fullTitle,
      description,
      url: canonicalPath,
      siteName: SITE_CONFIG.name,
      locale: "en_US",
      type,
      ...(type === "article"
        ? {
            authors: [SITE_CONFIG.name],
            ...(publishedTime ? { publishedTime } : {}),
            ...(modifiedTime ? { modifiedTime } : {}),
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      creator: SITE_CONFIG.twitterHandle,
    },
  };
}

/** Resolves a site-relative path to an absolute canonical URL, preserving absolute http(s) URLs. */
export function toAbsoluteUrl(urlOrPath: string): string {
  if (/^https?:\/\//i.test(urlOrPath)) {
    return urlOrPath;
  }
  const normalizedPath = urlOrPath.startsWith("/")
    ? urlOrPath
    : `/${urlOrPath}`;
  return `${SITE_CONFIG.url}${normalizedPath}`;
}

/** Builds a Schema.org BreadcrumbList node from ordered `{ name, path }` crumbs. */
export function createBreadcrumbJsonLd(
  items: ReadonlyArray<{ name: string; path: string }>,
): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path === "/" ? SITE_CONFIG.url : toAbsoluteUrl(item.path),
    })),
  };
}

/** Builds the canonical absolute URL for a writing post. */
export function getPostUrl(id: string): string {
  return `${SITE_CONFIG.url}/writing/${encodeURIComponent(id)}`;
}

/** Serializes JSON-LD safely for inline `<script type="application/ld+json">` tags. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

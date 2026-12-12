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
    "Builder. Angel Investor. Optimist. Helping founders go from -1 to 0 with ideas, beta testing, customer intros, and occasional angel checks.",
  location: "San Francisco",
  timeZone: "America/Los_Angeles",
  themeColor: "#fdfdfc",
  twitterHandle: "@hey_zwerner",
  contactPrompts: CONTACT_PROMPTS,
  links: {
    github: "https://github.com/AlexanderBZ",
    linkedin: "https://www.linkedin.com/in/alexander-zwerner/",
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
}

/** Builds consistent Next.js Metadata with canonical URLs, OpenGraph, and Twitter cards. */
export function createPageMetadata({
  title,
  description,
  path,
  type = "website",
  publishedTime,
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

/** Builds the canonical absolute URL for a writing post. */
export function getPostUrl(id: string): string {
  return `${SITE_CONFIG.url}/writing/${encodeURIComponent(id)}`;
}

/** Serializes JSON-LD safely for inline `<script type="application/ld+json">` tags. */
export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

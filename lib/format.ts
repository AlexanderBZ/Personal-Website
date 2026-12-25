import type { TiptapDoc } from "@/lib/tiptap-doc";

/**
 * Optional cover image displayed at the top of a post and in previews.
 */
export interface CoverImage {
  url: string;
  alt?: string;
}

/**
 * A block of post content: a plain string renders as a paragraph, `{ heading }`
 * starts a new section (or level-3 subheading), and typed objects represent
 * quotes, lists, images, dividers, and code blocks.
 */
export type PostBlock =
  | string
  | { heading: string; level?: 2 | 3 }
  | { type: "quote"; text: string }
  | { type: "list"; style: "bullet" | "ordered"; items: string[] }
  | { type: "image"; url: string; alt?: string; caption?: string }
  | { type: "divider" }
  | { type: "code"; code: string; language?: string };

export type PostStatus = "draft" | "published";

export interface WritingPost {
  id: string;
  title: string;
  date: string;
  summary: string;
  content: PostBlock[];
  /** Canonical lossless TipTap ProseMirror JSON document (`editor.getJSON()`). */
  contentDoc?: TiptapDoc;
  /** Derived plain text extracted from `contentDoc` for search/excerpts/summaries. */
  contentText?: string;
  /** Derived word count computed on write from `contentDoc`. */
  wordCount?: number;
  status?: PostStatus;
  previousIds?: string[];
  /** Resend broadcast ID once emailed to subscribers, preventing duplicate sends. */
  broadcastId?: string;
  coverImage?: CoverImage;
  updatedAt?: string;
}

/** Returns true when a post should be visible on public routes (defaults to true for legacy posts). */
export function isPostPublished(post: Pick<WritingPost, "status">): boolean {
  return post.status !== "draft";
}

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PostSection {
  id: string;
  label: string;
}

interface PostListItem {
  id: string;
  title: string;
  meta: string;
  dateTime: string;
  href: string;
}

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates that an image URL is either a same-origin relative path (starting
 * with `/` but not protocol-relative `//`) or an `https://` URL.
 */
export function isSafeImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** Turns a heading or title into a URL-friendly anchor/slug, e.g. "What's in it" -> "whats-in-it". */
export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/['’]/g, "")
      .match(/[a-z0-9]+/g)
      ?.join("-") ?? ""
  );
}

/** Parses plain text (blocks separated by blank lines, `## Heading` for sections) into `PostBlock[]`. */
export function textToBlocks(text: string): PostBlock[] {
  return text
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      if (chunk === "##" || chunk.startsWith("## ")) {
        const heading = chunk.slice(2).trim();
        return heading ? { heading } : "";
      }
      if (chunk === "#" || chunk.startsWith("# ")) {
        const heading = chunk.slice(1).trim();
        return heading ? { heading } : "";
      }
      return chunk.replace(/\n+/g, " ");
    })
    .filter((block) => (typeof block === "string" ? block.length > 0 : true));
}

/** Maps `WritingPost[]` into items for `<SectionList />`. */
export function toPostListItems(posts: WritingPost[]): PostListItem[] {
  return posts.map((post) => ({
    id: post.id,
    title: post.title,
    meta: formatPostDate(post.date),
    dateTime: post.date,
    href: `/writing/${post.id}`,
  }));
}

/** Returns today's UTC date formatted as `YYYY-MM-DD`. */
export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Validates that a string is a strict `YYYY-MM-DD` date representing a real calendar day. */
export function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return false;

  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/** Formats an ISO date (YYYY-MM-DD) as "11 November, 2026". */
export function formatLongDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  const monthName = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(
    "en-US",
    { month: "long", timeZone: "UTC" },
  );
  return `${day} ${monthName}, ${year}`;
}

/** Formats an ISO date string (YYYY-MM-DD) for display without timezone drift. */
export function formatPostDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/** Formats a short month/day date (e.g. "Dec 11") without timezone drift. */
export function formatShortMonthDay(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

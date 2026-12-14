import { stripInlineFormatting } from "@/lib/inline-format";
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

export type RenderedPostBlock =
  | { type: "paragraph"; key: string; text: string }
  | { type: "heading"; key: string; id: string; heading: string }
  | { type: "subheading"; key: string; id: string; heading: string }
  | { type: "quote"; key: string; text: string }
  | {
      type: "list";
      key: string;
      style: "bullet" | "ordered";
      items: string[];
    }
  | {
      type: "image";
      key: string;
      url: string;
      alt?: string;
      caption?: string;
    }
  | { type: "divider"; key: string }
  | { type: "code"; key: string; code: string; language?: string };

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

/** Converts an array of `PostBlock` items into plain freewrite text (`## Heading` + paragraphs). */
export function blocksToText(blocks: PostBlock[]): string {
  return blocks
    .map((block) => {
      if (typeof block === "string") return block;
      if ("heading" in block) {
        return block.level === 3
          ? `### ${block.heading}`
          : `## ${block.heading}`;
      }
      switch (block.type) {
        case "quote":
          return `> ${block.text}`;
        case "list":
          return block.items
            .map((item, idx) =>
              block.style === "ordered" ? `${idx + 1}. ${item}` : `- ${item}`,
            )
            .join("\n");
        case "image":
          return block.caption
            ? `![${block.alt ?? ""}](${block.url})\n${block.caption}`
            : `![${block.alt ?? ""}](${block.url})`;
        case "divider":
          return "---";
        case "code":
          return `\`\`\`${block.language ?? ""}\n${block.code}\n\`\`\``;
      }
    })
    .join("\n\n");
}

/** Parses freewrite plain text (blocks separated by blank lines, `## Heading` for sections) into `PostBlock[]`. */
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

/** Counts words across all text-bearing blocks in a post. */
export function countPostWords(blocks: PostBlock[]): number {
  const parts: string[] = [];
  for (const block of blocks) {
    if (typeof block === "string") {
      parts.push(stripInlineFormatting(block));
    } else if ("heading" in block) {
      parts.push(stripInlineFormatting(block.heading));
    } else if (block.type === "quote") {
      parts.push(stripInlineFormatting(block.text));
    } else if (block.type === "list") {
      parts.push(...block.items.map(stripInlineFormatting));
    } else if (block.type === "image" && block.caption) {
      parts.push(block.caption);
    } else if (block.type === "code") {
      parts.push(block.code);
    }
  }
  const combined = parts.join(" ").trim();
  return combined ? combined.split(/\s+/).length : 0;
}

/** Extracts a short single-line excerpt from the first text block of a post. */
export function getPostExcerpt(blocks: PostBlock[], maxLen = 120): string {
  for (const block of blocks) {
    let raw = "";
    if (typeof block === "string") raw = stripInlineFormatting(block);
    else if (block && typeof block === "object" && "type" in block) {
      if (block.type === "quote") raw = stripInlineFormatting(block.text);
      else if (block.type === "list" && block.items[0]) {
        raw = stripInlineFormatting(block.items[0]);
      }
    }
    const clean = raw.trim().replace(/\s+/g, " ");
    if (clean) {
      return clean.length > maxLen
        ? `${clean.slice(0, maxLen).trimEnd()}…`
        : clean;
    }
  }
  return "";
}

/**
 * Pre-computes unique section anchor IDs and renderable blocks for a post so that
 * duplicate headings never collide in DOM `id`s or React keys.
 */
export function parsePostContent(content: PostBlock[]): {
  sections: PostSection[];
  blocks: RenderedPostBlock[];
} {
  const sections: PostSection[] = [];
  const blocks: RenderedPostBlock[] = [];
  const seenCounts = new Map<string, number>();

  const nextUniqueId = (heading: string, index: number) => {
    const baseId = slugify(heading) || `section-${index + 1}`;
    const count = seenCounts.get(baseId) ?? 0;
    seenCounts.set(baseId, count + 1);
    return count === 0 ? baseId : `${baseId}-${count + 1}`;
  };

  content.forEach((block, index) => {
    if (typeof block === "string") {
      blocks.push({
        type: "paragraph",
        key: `p-${index}`,
        text: block,
      });
      return;
    }

    if ("heading" in block) {
      const plainHeading = stripInlineFormatting(block.heading);
      const uniqueId = nextUniqueId(plainHeading, index);
      if (block.level === 3) {
        blocks.push({
          type: "subheading",
          key: `h3-${uniqueId}`,
          id: uniqueId,
          heading: block.heading,
        });
      } else {
        sections.push({ id: uniqueId, label: plainHeading });
        blocks.push({
          type: "heading",
          key: `h-${uniqueId}`,
          id: uniqueId,
          heading: block.heading,
        });
      }
      return;
    }

    switch (block.type) {
      case "quote":
        blocks.push({ type: "quote", key: `q-${index}`, text: block.text });
        break;
      case "list":
        blocks.push({
          type: "list",
          key: `l-${index}`,
          style: block.style,
          items: block.items,
        });
        break;
      case "image":
        blocks.push({
          type: "image",
          key: `img-${index}`,
          url: block.url,
          ...(block.alt ? { alt: block.alt } : {}),
          ...(block.caption ? { caption: block.caption } : {}),
        });
        break;
      case "divider":
        blocks.push({ type: "divider", key: `div-${index}` });
        break;
      case "code":
        blocks.push({
          type: "code",
          key: `code-${index}`,
          code: block.code,
          ...(block.language ? { language: block.language } : {}),
        });
        break;
    }
  });

  return { sections, blocks };
}

/** Estimates reading time in minutes (minimum 1) at 220 words per minute. */
export function getReadingMinutes(content: PostBlock[]): number {
  return Math.max(1, Math.round(countPostWords(content) / 220));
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

/** Formats an ISO date (YYYY-MM-DD) as "MM/DD/YYYY". */
export function formatNumericDate(isoDate: string): string {
  if (!isValidIsoDate(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-");
  return `${month}/${day}/${year}`;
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

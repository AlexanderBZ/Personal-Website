import fs from "node:fs";
import path from "node:path";
import { get, list, put } from "@vercel/blob";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import {
  isPostPublished,
  isSafeImageUrl,
  type PostBlock,
  type WritingPost,
} from "@/lib/format";
import { isValidTiptapDoc } from "@/lib/tiptap-doc";

export {
  formatPostDate,
  getTodayIso,
  isPostPublished,
  isValidIsoDate,
  slugify,
  textToBlocks,
  toPostListItems,
  type CoverImage,
  type PostBlock,
  type PostStatus,
  type WritingPost,
} from "@/lib/format";

const POSTS_BLOB_KEY = "posts.json";
export const POSTS_CACHE_TAG = "posts";
const DEFAULT_POSTS_FILE_PATH = path.join(process.cwd(), "lib", "posts.json");

/**
 * Sample essay shown only during local `next dev` when no published posts exist,
 * so the Writing list, post layout, TOC, and subscribe UI can be previewed on localhost.
 */
export const LOCAL_DEV_SAMPLE_POST: WritingPost = {
  id: "sample-local-post",
  title: "Notes on going from -1 to 0 (Local Sample)",
  date: "2026-12-05",
  summary:
    "A local-only sample essay for previewing long-form typography, TOC navigation, block elements, and subscribe UX on localhost.",
  status: "published",
  content: [
    "This is an extended sample post shown only in local development when no published posts exist. It never appears in production builds, and it is intentionally long so you can test typography, paragraph wrapping, reading progress, sticky header transitions, and table-of-contents highlighting on both desktop and mobile.",
    "Most writing about building companies starts at zero: you already have a crisp thesis, a willing first customer, and a rough architecture in mind. In reality, the hardest stretch happens **before zero**—when the problem is still half-formed, every conversation contradicts the last one, and the smartest people you know politely tell you it probably won't work.",
    { heading: "Why early conviction matters" },
    "At the earliest stage, there is rarely enough data to prove an idea right. Dashboards are empty, cohorts are tiny, and statistical significance is a mirage. Progress comes from talking to users in their actual environment, shipping small prototypes quickly, and noticing what pulls people back without being asked.",
    "Conviction is often confused with stubbornness, but the two feel completely different in practice. Stubbornness protects a *solution* from contact with reality; conviction protects a *question* long enough to discover a real answer. When you hold the problem tightly and the implementation loosely, contradictory feedback becomes fuel instead of a threat.",
    {
      type: "quote",
      text: "The earliest signal is almost never polite enthusiasm—it is someone asking whether they can use the broken prototype again tomorrow.",
    },
    "Notice how rarely people volunteer to rearrange their workflow for something merely interesting. When a user hacks around your missing features, pastes data out of a spreadsheet to make your tool work, or follows up unprompted to ask when a bug will be fixed, you are finally standing near real demand.",
    { heading: "Keeping the loop tight" },
    "The fastest way to learn is to shorten the distance between a question and a real test. Write down what you believe, put something concrete in front of someone who cares, and update based on what actually happens. Every extra week spent polishing an untested assumption compounds the cost of being wrong.",
    { heading: "What a good weekly loop looks like", level: 3 },
    "When a small team is operating well at the -1 to 0 stage, the cadence tends to be surprisingly plain and repeatable:",
    {
      type: "list",
      style: "ordered",
      items: [
        "Pick one falsifiable hypothesis about user behavior or technical feasibility—never five at once.",
        "Build the smallest artifact that lets someone experience the core interaction end to end, even if the internals are duct-taped together.",
        "Watch three to five real users try it without narrating or rescuing them when they hesitate.",
        "Write a short plain-text debrief the same evening while the exact words and friction points are still fresh.",
      ],
    },
    "Writing the debrief matters more than people expect. Memory smooths out confusion and turns awkward pauses into *they basically got it*. Putting the raw observations in a shared note keeps the team honest and gives you a trail you can re-read a month later when deciding what to cut.",
    { heading: "Designing for speed without creating sludge" },
    "Moving fast does not mean ignoring craft. It means being selective about *where* craft pays off immediately and where simplicity beats abstraction. A clean data model and a legible interface make every subsequent iteration faster; a premature plugin architecture or over-engineered design system slows everything down before you even know what you are building.",
    "In code, I usually reach for boring primitives—plain functions, explicit types, and a single source of truth for state—until a pattern has repeated at least three times. You can test the shape of a loop with something as simple as a small instrumentation helper:",
    {
      type: "code",
      language: "ts",
      code: `type Experiment = {
  hypothesis: string;
  shippedAt: string;
  signal: "pull" | "indifferent" | "confused";
};

export function summarizeWeek(runs: Experiment[]): string {
  const pulls = runs.filter((run) => run.signal === "pull").length;
  return \`\${pulls}/\${runs.length} experiments showed organic pull\`;
}`,
    },
    "Keeping instrumentation lightweight—just a few structured fields like `hypothesis` and `signal`—means you actually record the outcome instead of abandoning the tracker after week two.",
    { heading: "Signals worth paying attention to" },
    "Not all feedback carries the same weight. Over time, a few consistent patterns separate real pull from background noise:",
    {
      type: "list",
      style: "bullet",
      items: [
        "**Unprompted referrals:** a user forwards a link to a teammate without being asked or incentivized.",
        "**Specific complaints:** people only complain about edge cases and latency in tools they actually rely on.",
        "**Workarounds:** users inventing messy ways to do something your product doesn't yet support is a direct roadmap.",
        "**Speed of adoption:** the time from first seeing the product to using it on real work shrinks without hand-holding.",
      ],
    },
    { type: "divider" },
    { heading: "Knowing when you have crossed zero" },
    "You rarely notice the exact day you cross from -1 to 0. It shows up retroactively: instead of spending your energy convincing people to try the product, you start spending your energy keeping up with what they are already trying to do with it. The questions shift from *does anyone care?* to *how do we make this reliable, fast, and obvious for the next hundred people?*",
    "If you want to compare this layout against the rest of the site, you can jump back to the [writing index](/writing) or read more on the [homepage](/). Every paragraph here uses standard wrapping so you can evaluate line length, measure, and rhythm across both desktop and narrow mobile viewports.",
  ],
};

export class PostConflictError extends Error {
  constructor(slug: string) {
    super(`A post with the URL slug "${slug}" already exists.`);
    this.name = "PostConflictError";
  }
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

export function isValidCoverImage(
  value: unknown,
): value is { url: string; alt?: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.url === "string" &&
    isSafeImageUrl(candidate.url) &&
    (candidate.alt === undefined || typeof candidate.alt === "string")
  );
}

function isValidListBlock(candidate: Record<string, unknown>): boolean {
  return (
    (candidate.style === "bullet" || candidate.style === "ordered") &&
    Array.isArray(candidate.items) &&
    candidate.items.every((item) => typeof item === "string")
  );
}

function isValidImageBlock(candidate: Record<string, unknown>): boolean {
  return (
    typeof candidate.url === "string" &&
    isSafeImageUrl(candidate.url) &&
    (candidate.alt === undefined || typeof candidate.alt === "string") &&
    (candidate.caption === undefined || typeof candidate.caption === "string")
  );
}

export function isValidPostBlock(block: unknown): block is PostBlock {
  if (typeof block === "string") return true;
  if (typeof block !== "object" || block === null || Array.isArray(block)) {
    return false;
  }
  const candidate = block as Record<string, unknown>;
  if ("heading" in candidate) {
    return (
      typeof candidate.heading === "string" &&
      (candidate.level === undefined ||
        candidate.level === 2 ||
        candidate.level === 3)
    );
  }
  if (candidate.type === "quote") return typeof candidate.text === "string";
  if (candidate.type === "list") return isValidListBlock(candidate);
  if (candidate.type === "image") return isValidImageBlock(candidate);
  if (candidate.type === "divider") return true;
  if (candidate.type === "code") {
    return (
      typeof candidate.code === "string" &&
      (candidate.language === undefined ||
        typeof candidate.language === "string")
    );
  }
  return false;
}

function hasValidDerivedContentFields(
  candidate: Record<string, unknown>,
): boolean {
  const contentDocOk =
    candidate.contentDoc === undefined ||
    isValidTiptapDoc(candidate.contentDoc);
  const contentTextOk =
    candidate.contentText === undefined ||
    typeof candidate.contentText === "string";
  const wordCountOk =
    candidate.wordCount === undefined ||
    (typeof candidate.wordCount === "number" &&
      Number.isInteger(candidate.wordCount) &&
      candidate.wordCount >= 0);
  return contentDocOk && contentTextOk && wordCountOk;
}

function hasValidOptionalPostFields(
  candidate: Record<string, unknown>,
): boolean {
  const statusOk =
    candidate.status === undefined ||
    candidate.status === "draft" ||
    candidate.status === "published";
  const prevOk =
    candidate.previousIds === undefined ||
    (Array.isArray(candidate.previousIds) &&
      candidate.previousIds.every(
        (prev) => typeof prev === "string" && prev.length > 0,
      ));
  const broadcastOk =
    candidate.broadcastId === undefined ||
    (typeof candidate.broadcastId === "string" &&
      candidate.broadcastId.length > 0);
  const coverOk =
    candidate.coverImage === undefined ||
    isValidCoverImage(candidate.coverImage);
  const updatedOk =
    candidate.updatedAt === undefined ||
    typeof candidate.updatedAt === "string";
  return (
    statusOk &&
    prevOk &&
    broadcastOk &&
    coverOk &&
    updatedOk &&
    hasValidDerivedContentFields(candidate)
  );
}

function isValidWritingPost(item: unknown): item is WritingPost {
  if (typeof item !== "object" || item === null) return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.title === "string" &&
    typeof candidate.date === "string" &&
    typeof candidate.summary === "string" &&
    Array.isArray(candidate.content) &&
    candidate.content.every(isValidPostBlock) &&
    hasValidOptionalPostFields(candidate)
  );
}

function parsePostsArray(raw: unknown): WritingPost[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter(isValidWritingPost);
}

/** Reads local posts from the configured local blob file (`lib/posts.json` by default). */
export function readPostsFromDisk(): WritingPost[] {
  try {
    const configured = process.env.LOCAL_BLOB_PATH?.trim();
    const raw = configured
      ? fs.readFileSync(
          /*turbopackIgnore: true*/ path.resolve(
            /*turbopackIgnore: true*/ process.cwd(),
            configured,
          ),
          "utf8",
        )
      : fs.readFileSync(DEFAULT_POSTS_FILE_PATH, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return parsePostsArray(parsed) ?? [];
  } catch {
    return [];
  }
}

/** Writes posts to the local blob file, creating parent directories if needed. */
function writePostsToDisk(posts: WritingPost[]): void {
  const serialized = `${JSON.stringify(posts, null, 2)}\n`;
  const configured = process.env.LOCAL_BLOB_PATH?.trim();
  if (configured) {
    const filePath = path.resolve(
      /*turbopackIgnore: true*/ process.cwd(),
      configured,
    );
    fs.mkdirSync(/*turbopackIgnore: true*/ path.dirname(filePath), {
      recursive: true,
    });
    fs.writeFileSync(/*turbopackIgnore: true*/ filePath, serialized, "utf8");
    return;
  }
  fs.writeFileSync(DEFAULT_POSTS_FILE_PATH, serialized, "utf8");
}

/** Best-effort sync to local disk when running alongside Vercel Blob. */
function tryWritePostsToDisk(posts: WritingPost[]): void {
  try {
    writePostsToDisk(posts);
  } catch {
    // Read-only filesystem in serverless production environments; safe to ignore.
  }
}

async function readBlobPayload(url: string): Promise<WritingPost[]> {
  const result = await get(url, {
    access: "private",
    useCache: false,
  });
  if (!result || result.statusCode !== 200 || !result.stream) {
    throw new Error(
      `Failed to read "${POSTS_BLOB_KEY}" from private Vercel Blob store.`,
    );
  }
  const parsed: unknown = await new Response(result.stream).json();
  const validated = parsePostsArray(parsed);
  if (!validated) {
    throw new Error(`Invalid "${POSTS_BLOB_KEY}" payload in Vercel Blob.`);
  }
  return validated;
}

/** Reads `posts.json` from Vercel Blob when enabled, falling back to local disk for public reads. */
async function readPostsStore(options?: {
  allowDiskFallback?: boolean;
}): Promise<WritingPost[]> {
  const allowDiskFallback = options?.allowDiskFallback ?? true;

  if (shouldUseVercelBlob()) {
    try {
      const { blobs } = await list({ prefix: POSTS_BLOB_KEY, limit: 10 });
      const match = blobs.find((b) => b.pathname === POSTS_BLOB_KEY);

      if (match?.url) {
        return await readBlobPayload(match.url);
      }

      // Seed initial posts from local disk into Vercel Blob on first read
      const initialPosts = readPostsFromDisk();
      if (allowDiskFallback && initialPosts.length > 0) {
        await writePostsStore(initialPosts);
      }
      return initialPosts;
    } catch (error) {
      if (!allowDiskFallback) {
        throw error;
      }
      if (
        process.env.NEXT_PHASE === "phase-production-build" &&
        error instanceof Error &&
        error.message.includes("No blob credentials found")
      ) {
        console.warn(
          "Vercel Blob credentials unavailable during build; using local posts fallback.",
        );
      } else {
        console.error(
          "Failed to read posts from Vercel Blob, falling back to local disk:",
          error,
        );
      }
    }
  }

  return readPostsFromDisk();
}

/** Writes the full `WritingPost[]` list to private Vercel Blob (when enabled) and local disk. */
async function writePostsStore(posts: WritingPost[]): Promise<void> {
  const serialized = `${JSON.stringify(posts, null, 2)}\n`;

  if (shouldUseVercelBlob()) {
    await put(POSTS_BLOB_KEY, serialized, {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0,
    });

    tryWritePostsToDisk(posts);
    return;
  }

  writePostsToDisk(posts);
}

function sortPostsNewestFirst(posts: WritingPost[]): WritingPost[] {
  return [...posts].sort((a, b) => b.date.localeCompare(a.date));
}

const cachedReadPostsStore =
  typeof unstable_cache === "function"
    ? unstable_cache(
        async (): Promise<WritingPost[]> => readPostsStore(),
        ["posts-store"],
        { tags: [POSTS_CACHE_TAG], revalidate: false },
      )
    : null;

async function readPublicPostsStore(): Promise<WritingPost[]> {
  // Next.js `unstable_cache` provides an isolated cache boundary for ISR/static routes
  // (so inner `no-store` Blob reads don't throw static-to-dynamic errors at runtime).
  // Skip it under Vitest where no Next.js incrementalCache exists.
  if (!cachedReadPostsStore || process.env.VITEST) {
    return readPostsStore();
  }
  return cachedReadPostsStore();
}

/**
 * Returns all writing posts (including drafts) sorted from newest to oldest.
 * Intended for authenticated admin views only; always bypasses the public ISR cache.
 */
export const getAllAdminPosts = cache(async (): Promise<WritingPost[]> => {
  const posts = await readPostsStore();
  return sortPostsNewestFirst(posts);
});

/**
 * Returns all published writing posts sorted from newest to oldest.
 * Backed by `unstable_cache` (tagged `POSTS_CACHE_TAG`) for ISR/CDN caching and
 * wrapped in `React.cache` to deduplicate reads within a single render pass.
 */
export const getAllPosts = cache(async (): Promise<WritingPost[]> => {
  const posts = await readPublicPostsStore();
  const published = sortPostsNewestFirst(posts).filter(isPostPublished);
  if (published.length === 0 && process.env.NODE_ENV === "development") {
    return [LOCAL_DEV_SAMPLE_POST];
  }
  return published;
});

/**
 * Finds a single published writing post by its id, or returns undefined if not found.
 * Reuses the per-request cached `getAllPosts` list.
 */
export const getPostById = cache(
  async (id: string): Promise<WritingPost | undefined> => {
    const posts = await getAllPosts();
    return posts.find((post) => post.id === id);
  },
);

/**
 * Finds a published post that previously used `id` as its slug, or returns undefined.
 * Used to redirect old post URLs to their current canonical slug after a rename.
 */
export const getPostRedirectByPreviousId = cache(
  async (id: string): Promise<WritingPost | undefined> => {
    const posts = await getAllPosts();
    return posts.find(
      (post) => post.id !== id && post.previousIds?.includes(id),
    );
  },
);

function removeSlugFromOtherPreviousIds(
  posts: WritingPost[],
  claimedId: string,
  ignoreIndex?: number,
): void {
  for (let i = 0; i < posts.length; i++) {
    if (i === ignoreIndex) continue;
    const prev = posts[i].previousIds;
    if (!prev || !prev.includes(claimedId)) continue;
    const filtered = prev.filter((slug) => slug !== claimedId);
    if (filtered.length > 0) {
      posts[i] = { ...posts[i], previousIds: filtered };
    } else {
      const { previousIds: _removed, ...rest } = posts[i];
      void _removed;
      posts[i] = rest;
    }
  }
}

/** Upserts a post and returns the saved post, sorted list, and whether it was previously published. */
export async function savePostAndList(params: {
  originalId?: string;
  post: WritingPost;
}): Promise<{ post: WritingPost; posts: WritingPost[]; wasPublished: boolean }> {
  const existing = await readPostsStore({ allowDiskFallback: false });
  const { originalId, post } = params;
  let wasPublished = false;
  let savedPost: WritingPost = post;

  if (originalId) {
    // Editing an existing post: ensure the new slug doesn't collide with a different post
    if (
      originalId !== post.id &&
      existing.some((p) => p.id === post.id)
    ) {
      throw new PostConflictError(post.id);
    }

    const index = existing.findIndex((p) => p.id === originalId);
    if (index >= 0) {
      const previousPost = existing[index];
      wasPublished = isPostPublished(previousPost);

      const previousIdsSet = new Set(previousPost.previousIds ?? []);
      if (wasPublished && originalId !== post.id) {
        previousIdsSet.add(originalId);
      }
      previousIdsSet.delete(post.id);

      const nextPreviousIds = [...previousIdsSet];
      const nextBroadcastId = post.broadcastId ?? previousPost.broadcastId;
      const {
        previousIds: _removedPrev,
        broadcastId: _removedBroadcast,
        ...rest
      } = post;
      void _removedPrev;
      void _removedBroadcast;
      savedPost = {
        ...rest,
        ...(nextPreviousIds.length > 0 ? { previousIds: nextPreviousIds } : {}),
        ...(nextBroadcastId ? { broadcastId: nextBroadcastId } : {}),
      };

      existing[index] = savedPost;
      removeSlugFromOtherPreviousIds(existing, savedPost.id, index);
    } else {
      removeSlugFromOtherPreviousIds(existing, savedPost.id);
      existing.unshift(savedPost);
    }
  } else {
    // Creating a new post: reject if slug is already taken
    if (existing.some((p) => p.id === post.id)) {
      throw new PostConflictError(post.id);
    }
    removeSlugFromOtherPreviousIds(existing, savedPost.id);
    existing.unshift(savedPost);
  }

  await writePostsStore(existing);
  return { post: savedPost, posts: sortPostsNewestFirst(existing), wasPublished };
}

/** Deletes a post by id and returns the remaining sorted posts along with the removed post (if any). */
export async function deletePostAndList(
  id: string,
): Promise<{ posts: WritingPost[]; deletedPost?: WritingPost }> {
  const existing = await readPostsStore({ allowDiskFallback: false });
  const deletedPost = existing.find((post) => post.id === id);
  const filtered = existing.filter((post) => post.id !== id);
  await writePostsStore(filtered);
  return { posts: sortPostsNewestFirst(filtered), deletedPost };
}

import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { isAdminAuthenticated, verifySameOrigin } from "@/lib/auth";
import {
  getPostHogClient,
  getPostHogCorrelationFromRequest,
} from "@/lib/posthog-server";
import {
  type CoverImage,
  deletePostAndList,
  getAllAdminPosts,
  getTodayIso,
  isPostPublished,
  isValidCoverImage,
  isValidIsoDate,
  isValidPostBlock,
  type PostBlock,
  PostConflictError,
  POSTS_CACHE_TAG,
  type PostStatus,
  savePostAndList,
  slugify,
  textToBlocks,
  type WritingPost,
} from "@/lib/posts";
import { broadcastNewPost, type PostBroadcastResult } from "@/lib/resend";
import {
  blocksToTiptapDoc,
  countTiptapWords,
  extractTiptapPlainText,
  getTiptapFirstParagraph,
  isValidTiptapDoc,
  type TiptapDoc,
  tiptapDocToBlocks,
} from "@/lib/tiptap-doc";

const MAX_BODY_CHARS = 100_000;
const MAX_POST_REQUEST_BYTES = 512 * 1024; // 512 KB
const MAX_TITLE_CHARS = 200;
const MAX_SUMMARY_CHARS = 500;
const MAX_SLUG_CHARS = 100;
const VALID_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const broadcastingPostIds = new Set<string>();

type ParsedPostInput =
  | {
      ok: true;
      originalId?: string;
      post: WritingPost;
      sendEmail: boolean;
    }
  | { ok: false; error: string; status: number };

function revalidatePublicPosts(postPaths: string[]): void {
  revalidateTag(POSTS_CACHE_TAG, { expire: 0 });
  revalidatePath("/");
  revalidatePath("/writing");
  revalidatePath("/sitemap.xml");
  revalidatePath("/llms.txt");
  revalidatePath("/feed.xml");
  for (const postPath of postPaths) {
    revalidatePath(postPath);
    revalidatePath(`${postPath}/opengraph-image`);
  }
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function parseOriginalId(value: unknown): string | undefined {
  const raw = readOptionalString(value)?.trim();
  if (!raw || raw.length > MAX_SLUG_CHARS || !VALID_SLUG_REGEX.test(raw)) {
    return undefined;
  }
  return raw;
}

function parsePostStatus(
  value: unknown,
): { ok: true; status: PostStatus } | { ok: false } {
  const raw = readOptionalString(value)?.trim();
  if (raw !== undefined && raw !== "draft" && raw !== "published") {
    return { ok: false };
  }
  return { ok: true, status: raw === "draft" ? "draft" : "published" };
}

function resolveSlug(rawId: unknown, title: string): string {
  const slugBase = slugify(readOptionalString(rawId)?.trim() || title)
    .slice(0, MAX_SLUG_CHARS)
    .replace(/-+$/, "");
  return slugBase || `post-${Date.now()}`;
}

function resolveSummary(
  rawSummary: unknown,
  contentDoc: TiptapDoc,
  title: string,
): string {
  const trimmed = readOptionalString(rawSummary)?.trim() ?? "";
  if (trimmed) return trimmed.slice(0, MAX_SUMMARY_CHARS);
  const firstParagraph = getTiptapFirstParagraph(contentDoc);
  return (firstParagraph ? firstParagraph.slice(0, 140) : title).slice(
    0,
    MAX_SUMMARY_CHARS,
  );
}

type ParsedContentResult =
  | {
      ok: true;
      content: PostBlock[];
      contentDoc: TiptapDoc;
      contentText: string;
      wordCount: number;
    }
  | { ok: false; error: string; status: number };

function buildDerivedContent(
  contentDoc: TiptapDoc,
  content: PostBlock[],
): ParsedContentResult {
  return {
    ok: true,
    content,
    contentDoc,
    contentText: extractTiptapPlainText(contentDoc),
    wordCount: countTiptapWords(contentDoc),
  };
}

function parsePostContentField(
  payload: Record<string, unknown>,
  bodyText: string,
): ParsedContentResult {
  if (payload.contentDoc !== undefined) {
    const serialized = JSON.stringify(payload.contentDoc);
    if (!serialized || serialized.length > MAX_BODY_CHARS) {
      return {
        ok: false,
        error: "Post body exceeds maximum size limit",
        status: 413,
      };
    }
    if (!isValidTiptapDoc(payload.contentDoc)) {
      return { ok: false, error: "Invalid post document", status: 400 };
    }
    return buildDerivedContent(
      payload.contentDoc,
      tiptapDocToBlocks(payload.contentDoc),
    );
  }

  if (Array.isArray(payload.blocks)) {
    if (JSON.stringify(payload.blocks).length > MAX_BODY_CHARS) {
      return {
        ok: false,
        error: "Post body exceeds maximum size limit",
        status: 413,
      };
    }
    if (!payload.blocks.every(isValidPostBlock)) {
      return { ok: false, error: "Invalid post blocks", status: 400 };
    }
    const contentDoc = blocksToTiptapDoc(payload.blocks);
    return buildDerivedContent(contentDoc, payload.blocks);
  }

  const content = textToBlocks(bodyText);
  return buildDerivedContent(blocksToTiptapDoc(content), content);
}

function parseCoverImageField(
  raw: unknown,
): { ok: true; coverImage?: CoverImage } | { ok: false; error: string; status: number } {
  if (raw === undefined || raw === null) return { ok: true };
  if (!isValidCoverImage(raw)) {
    return { ok: false, error: "Invalid cover image", status: 400 };
  }
  const alt = raw.alt?.trim();
  return {
    ok: true,
    coverImage: { url: raw.url.trim(), ...(alt ? { alt } : {}) },
  };
}

function parsePostPayload(rawPayload: unknown): ParsedPostInput {
  if (
    typeof rawPayload !== "object" ||
    rawPayload === null ||
    Array.isArray(rawPayload)
  ) {
    return { ok: false, error: "Invalid request payload", status: 400 };
  }

  const payload = rawPayload as Record<string, unknown>;
  const bodyText = readOptionalString(payload.bodyText) ?? "";
  if (bodyText.length > MAX_BODY_CHARS) {
    return {
      ok: false,
      error: "Post body exceeds maximum size limit",
      status: 413,
    };
  }

  const parsedStatus = parsePostStatus(payload.status);
  if (!parsedStatus.ok) {
    return { ok: false, error: "Invalid post status", status: 400 };
  }

  const parsedContent = parsePostContentField(payload, bodyText);
  if (!parsedContent.ok) return parsedContent;

  const parsedCover = parseCoverImageField(payload.coverImage);
  if (!parsedCover.ok) return parsedCover;

  const title = (readOptionalString(payload.title)?.trim() || "Untitled").slice(
    0,
    MAX_TITLE_CHARS,
  );
  const id = resolveSlug(payload.id, title);
  const rawDate = readOptionalString(payload.date)?.trim() ?? "";
  const date = isValidIsoDate(rawDate) ? rawDate : getTodayIso();
  const summary = resolveSummary(
    payload.summary,
    parsedContent.contentDoc,
    title,
  );

  return {
    ok: true,
    originalId: parseOriginalId(payload.originalId),
    sendEmail: payload.sendEmail === true,
    post: {
      id,
      title,
      date,
      summary,
      content: parsedContent.content,
      contentDoc: parsedContent.contentDoc,
      contentText: parsedContent.contentText,
      wordCount: parsedContent.wordCount,
      status: parsedStatus.status,
      ...(parsedCover.coverImage ? { coverImage: parsedCover.coverImage } : {}),
      updatedAt: new Date().toISOString(),
    },
  };
}

async function maybeBroadcastPost(
  saved: WritingPost,
  posts: WritingPost[],
  wasPublished: boolean,
): Promise<{
  post: WritingPost;
  posts: WritingPost[];
  broadcast?: PostBroadcastResult;
}> {
  if (
    !isPostPublished(saved) ||
    wasPublished ||
    saved.broadcastId ||
    broadcastingPostIds.has(saved.id)
  ) {
    return { post: saved, posts };
  }

  broadcastingPostIds.add(saved.id);
  try {
    const broadcast = await broadcastNewPost(saved);
    if (broadcast.status !== "sent") {
      return { post: saved, posts, broadcast };
    }

    try {
      const updated = await savePostAndList({
        originalId: saved.id,
        post: { ...saved, broadcastId: broadcast.id },
      });
      return { post: updated.post, posts: updated.posts, broadcast };
    } catch (persistError) {
      console.error("Failed to persist broadcastId on post:", persistError);
      return { post: saved, posts, broadcast };
    }
  } finally {
    broadcastingPostIds.delete(saved.id);
  }
}

async function captureStudioEvent(
  request: Request,
  event: string,
  properties: Record<string, unknown>,
): Promise<void> {
  const { distinctId, sessionId } = getPostHogCorrelationFromRequest(request);
  const posthog = getPostHogClient(request);
  posthog?.capture({
    distinctId: distinctId || "admin",
    event,
    properties: {
      ...(sessionId ? { $session_id: sessionId } : {}),
      ...properties,
    },
  });
  await posthog?.flush().catch(() => {});
}

async function captureStudioException(
  request: Request,
  error: unknown,
  method: "POST" | "DELETE",
): Promise<void> {
  const { distinctId, sessionId } = getPostHogCorrelationFromRequest(request);
  const posthog = getPostHogClient(request);
  posthog?.captureException(error, distinctId || "admin", {
    ...(sessionId ? { $session_id: sessionId } : {}),
    route: "/api/studio/posts",
    method,
  });
  await posthog?.flush().catch(() => {});
}

function collectAffectedPaths(
  postId: string,
  previousIds?: string[],
  originalId?: string,
): string[] {
  const postPaths = new Set([`/writing/${postId}`]);
  if (originalId && originalId !== postId) {
    postPaths.add(`/writing/${originalId}`);
  }
  for (const previousId of previousIds ?? []) {
    postPaths.add(`/writing/${previousId}`);
  }
  return [...postPaths];
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const posts = await getAllAdminPosts();
  return NextResponse.json({ posts });
}

async function readBoundedJsonText(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false }> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false };
  }
  if (!request.body) {
    return { ok: true, text: "" };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

export async function POST(request: Request) {
  if (!(await verifySameOrigin())) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const bodyResult = await readBoundedJsonText(request, MAX_POST_REQUEST_BYTES);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: "Post body exceeds maximum size limit" },
        { status: 413 },
      );
    }

    let rawPayload: unknown;
    try {
      rawPayload = JSON.parse(bodyResult.text);
    } catch {
      return NextResponse.json(
        { error: "Invalid request payload" },
        { status: 400 },
      );
    }

    const parsed = parsePostPayload(rawPayload);
    if (!parsed.ok) {
      return NextResponse.json(
        { error: parsed.error },
        { status: parsed.status },
      );
    }

    const initialSave = await savePostAndList({
      originalId: parsed.originalId,
      post: parsed.post,
    });

    if (isPostPublished(initialSave.post) || initialSave.wasPublished) {
      revalidatePublicPosts(
        collectAffectedPaths(
          initialSave.post.id,
          initialSave.post.previousIds,
          parsed.originalId,
        ),
      );
    }

    const { post: saved, posts, broadcast } = parsed.sendEmail
      ? await maybeBroadcastPost(
          initialSave.post,
          initialSave.posts,
          initialSave.wasPublished,
        )
      : { post: initialSave.post, posts: initialSave.posts, broadcast: undefined };

    await captureStudioEvent(request, "admin_post_saved", {
      post_id: saved.id,
      status: saved.status ?? "published",
      is_new_post: !parsed.originalId,
      renamed_slug: Boolean(parsed.originalId && parsed.originalId !== saved.id),
      block_count: parsed.post.content.length,
      ...(broadcast ? { broadcast_status: broadcast.status } : {}),
    });

    return NextResponse.json({
      post: saved,
      posts,
      ...(broadcast ? { broadcast } : {}),
    });
  } catch (error) {
    if (error instanceof PostConflictError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    await captureStudioException(request, error, "POST");
    console.error("Failed to save post:", error);
    return NextResponse.json({ error: "Failed to save post" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!(await verifySameOrigin())) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id")?.trim();
    if (!id || id.length > MAX_SLUG_CHARS || !VALID_SLUG_REGEX.test(id)) {
      return NextResponse.json({ error: "Invalid post id" }, { status: 400 });
    }

    const { posts, deletedPost } = await deletePostAndList(id);
    revalidatePublicPosts(collectAffectedPaths(id, deletedPost?.previousIds));
    await captureStudioEvent(request, "admin_post_deleted", { post_id: id });

    return NextResponse.json({ posts });
  } catch (error) {
    await captureStudioException(request, error, "DELETE");
    console.error("Failed to delete post:", error);
    return NextResponse.json(
      { error: "Failed to delete post" },
      { status: 500 },
    );
  }
}

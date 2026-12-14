"use client";

import type { CoverImage, PostBlock, PostStatus, WritingPost } from "@/lib/format";
import { getPostHogCorrelationHeaders as getPostHogHeaders } from "@/lib/posthog-client";
import type { TiptapDoc } from "@/lib/tiptap-doc";

export interface SavePostPayload {
  originalId?: string;
  id: string;
  title: string;
  date: string;
  summary: string;
  contentDoc?: TiptapDoc;
  blocks?: PostBlock[];
  coverImage?: CoverImage | null;
  status: PostStatus;
  sendEmail?: boolean;
}

export type SaveRequestResult =
  | { kind: "ok"; post: WritingPost; posts: WritingPost[] }
  | { kind: "unauthorized" }
  | { kind: "error"; message: string };

export type DeleteRequestResult =
  | { kind: "ok"; posts: WritingPost[] }
  | { kind: "unauthorized" }
  | { kind: "error" };

export type UploadMediaResult =
  | { kind: "ok"; url: string; path: string }
  | { kind: "unauthorized" }
  | { kind: "error"; message: string };

export function getSavingStatusLabel(
  effectiveStatus: PostStatus,
  wasPublished: boolean,
): string {
  if (effectiveStatus === "draft") return "Saving…";
  return wasPublished ? "Updating…" : "Publishing…";
}

export function getSavedStatusLabel(
  savedStatus: PostStatus,
  wasPublished: boolean,
): string {
  if (savedStatus === "draft") return "Saved";
  return wasPublished ? "Updated" : "Published";
}

export async function requestSavePost(
  payload: SavePostPayload,
): Promise<SaveRequestResult> {
  const response = await fetch("/api/studio/posts", {
    method: "POST",
    headers: getPostHogHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });

  if (response.status === 401) {
    return { kind: "unauthorized" };
  }

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    return { kind: "error", message: err.error || "Error saving" };
  }

  const data = (await response.json()) as {
    post: WritingPost;
    posts: WritingPost[];
  };
  return { kind: "ok", post: data.post, posts: data.posts };
}

export async function requestDeletePost(
  idToDelete: string,
): Promise<DeleteRequestResult> {
  const response = await fetch(
    `/api/studio/posts?id=${encodeURIComponent(idToDelete)}`,
    {
      method: "DELETE",
      headers: getPostHogHeaders(),
    },
  );

  if (response.status === 401) {
    return { kind: "unauthorized" };
  }

  if (!response.ok) {
    return { kind: "error" };
  }

  const data = (await response.json()) as { posts: WritingPost[] };
  return { kind: "ok", posts: data.posts };
}

export async function requestUploadMedia(file: File): Promise<UploadMediaResult> {
  const form = new FormData();
  form.append("file", file);

  const response = await fetch("/api/studio/media", {
    method: "POST",
    headers: getPostHogHeaders(),
    body: form,
  });

  if (response.status === 401) {
    return { kind: "unauthorized" };
  }

  if (!response.ok) {
    const err = (await response.json().catch(() => ({}))) as { error?: string };
    return { kind: "error", message: err.error || "Image upload failed" };
  }

  const data = (await response.json()) as { url: string; path: string };
  return { kind: "ok", url: data.url, path: data.path };
}

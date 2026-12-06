"use client";

import type { PostStatus, WritingPost } from "@/lib/format";
import { getPostHogCorrelationHeaders as getPostHogHeaders } from "@/lib/posthog-client";

export interface SavePostPayload {
  originalId?: string;
  id: string;
  title: string;
  date: string;
  summary: string;
  bodyText: string;
  status: PostStatus;
}

export type SaveRequestResult =
  | { kind: "ok"; post: WritingPost; posts: WritingPost[] }
  | { kind: "unauthorized" }
  | { kind: "error"; message: string };

export type DeleteRequestResult =
  | { kind: "ok"; posts: WritingPost[] }
  | { kind: "unauthorized" }
  | { kind: "error" };

export function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function getSavingStatusLabel(
  effectiveStatus: PostStatus,
  wasPublished: boolean,
): string {
  if (effectiveStatus === "draft") return "Saving draft...";
  return wasPublished ? "Updating..." : "Publishing...";
}

export function getSavedStatusLabel(
  savedStatus: PostStatus,
  wasPublished: boolean,
): string {
  if (savedStatus === "draft") return "Draft saved";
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

"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  type CoverImage,
  getTodayIso,
  type PostStatus,
  slugify,
  type WritingPost,
} from "@/lib/format";
import { captureClientEvent } from "@/lib/posthog-client";
import {
  countTiptapWords,
  EMPTY_TIPTAP_DOC,
  getPostTiptapDoc,
  hasTiptapContent,
  type TiptapDoc,
} from "@/lib/tiptap-doc";
import { getSavedStatusLabel } from "./studioApi";

interface DraftValues {
  selectedPostId: string | null;
  title: string;
  slug: string;
  date: string;
  summary: string;
  contentDoc: TiptapDoc;
  coverImage: CoverImage | null;
  postStatus: PostStatus;
  broadcastId?: string;
}

function createDraftFromPost(post?: WritingPost): DraftValues {
  if (!post) {
    return {
      selectedPostId: null,
      title: "",
      slug: "",
      date: getTodayIso(),
      summary: "",
      contentDoc: EMPTY_TIPTAP_DOC,
      coverImage: null,
      postStatus: "draft",
      broadcastId: undefined,
    };
  }
  return {
    selectedPostId: post.id,
    title: post.title,
    slug: post.id,
    date: post.date,
    summary: post.summary,
    contentDoc: getPostTiptapDoc(post),
    coverImage: post.coverImage ?? null,
    postStatus: post.status ?? "published",
    broadcastId: post.broadcastId,
  };
}

function mergeSavedPostIntoDraft(
  prev: DraftValues,
  saved: WritingPost,
  savedStatus: PostStatus,
  syncFields: boolean,
): DraftValues {
  if (!syncFields) {
    return {
      ...prev,
      selectedPostId: saved.id,
      postStatus: savedStatus,
      broadcastId: saved.broadcastId,
    };
  }
  return {
    ...prev,
    selectedPostId: saved.id,
    postStatus: savedStatus,
    title: saved.title,
    slug: saved.id,
    date: saved.date,
    summary: saved.summary,
    coverImage: saved.coverImage ?? null,
    broadcastId: saved.broadcastId,
  };
}

function applyTitleChange(prev: DraftValues, nextTitle: string): DraftValues {
  const shouldSyncSlug =
    prev.postStatus === "draft" &&
    (prev.slug === "" || prev.slug === slugify(prev.title));
  return {
    ...prev,
    title: nextTitle,
    slug: shouldSyncSlug ? slugify(nextTitle) : prev.slug,
  };
}

export function useDraftFields(
  initialPosts: WritingPost[],
  initialPost: WritingPost | undefined,
  onFocusTitle: () => void,
) {
  const [posts, setPosts] = useState<WritingPost[]>(initialPosts);
  const [values, setValues] = useState<DraftValues>(() =>
    createDraftFromPost(initialPost),
  );
  const [saveStatus, setSaveStatus] = useState<string | null>(
    initialPost ? "Saved" : null,
  );
  const [saveError, setSaveError] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [autoSavePaused, setAutoSavePaused] = useState(false);
  const [editorResetKey, setEditorResetKey] = useState(0);

  const revisionRef = useRef(0);
  const entrySessionRef = useRef(0);
  const wordCount = useMemo(
    () => countTiptapWords(values.contentDoc),
    [values.contentDoc],
  );
  const hasContent = Boolean(
    values.title.trim() ||
      hasTiptapContent(values.contentDoc) ||
      values.coverImage ||
      values.summary.trim(),
  );

  const markDirty = useCallback(() => {
    revisionRef.current += 1;
    setIsDirty(true);
    setAutoSavePaused(false);
    setSaveError(false);
    setSaveStatus("Unsaved");
  }, []);

  const resetDraft = useCallback((next: DraftValues, status: string | null) => {
    entrySessionRef.current += 1;
    revisionRef.current += 1;
    setValues(next);
    setEditorResetKey((k) => k + 1);
    setIsDirty(false);
    setAutoSavePaused(false);
    setSaveError(false);
    setSaveStatus(status);
  }, []);

  const selectPost = useCallback(
    (post: WritingPost) => resetDraft(createDraftFromPost(post), "Saved"),
    [resetDraft],
  );

  const startNewEntry = useCallback(() => {
    resetDraft(createDraftFromPost(), null);
    captureClientEvent("new_post_started");
    window.requestAnimationFrame(onFocusTitle);
  }, [onFocusTitle, resetDraft]);

  const applySavedPost = useCallback(
    (
      saved: WritingPost,
      nextPosts: WritingPost[],
      meta: {
        isAutoSave: boolean;
        isNewPost: boolean;
        wasPublished: boolean;
        savedRevision: number;
        savedEntrySession: number;
      },
    ) => {
      const savedStatus: PostStatus = saved.status ?? "published";
      setPosts(nextPosts);
      if (!meta.isAutoSave || savedStatus === "published") {
        captureClientEvent("post_saved", {
          post_id: saved.id,
          status: savedStatus,
          is_new_post: meta.isNewPost,
          word_count: wordCount,
        });
      }
      if (entrySessionRef.current !== meta.savedEntrySession) return;
      setAutoSavePaused(false);
      setSaveError(false);
      const isLatestRevision = revisionRef.current === meta.savedRevision;
      setValues((prev) =>
        mergeSavedPostIntoDraft(prev, saved, savedStatus, isLatestRevision),
      );
      if (isLatestRevision) {
        setIsDirty(false);
        setSaveStatus(getSavedStatusLabel(savedStatus, meta.wasPublished));
      } else {
        setSaveStatus("Unsaved");
      }
    },
    [wordCount],
  );

  const updateTitle = useCallback(
    (nextTitle: string) => {
      setValues((prev) => applyTitleChange(prev, nextTitle));
      markDirty();
    },
    [markDirty],
  );

  const updateContentDoc = useCallback(
    (nextDoc: TiptapDoc) => {
      setValues((prev) => ({ ...prev, contentDoc: nextDoc }));
      markDirty();
    },
    [markDirty],
  );

  const updateCoverImage = useCallback(
    (nextCover: CoverImage | null) => {
      setValues((prev) => ({ ...prev, coverImage: nextCover }));
      markDirty();
    },
    [markDirty],
  );

  const bumpSession = useCallback(() => {
    entrySessionRef.current += 1;
  }, []);
  const getVersionSnapshot = useCallback(
    () => ({ revision: revisionRef.current, entrySession: entrySessionRef.current }),
    [],
  );

  return {
    ...values,
    posts,
    setPosts,
    saveStatus,
    setSaveStatus,
    saveError,
    setSaveError,
    isDirty,
    autoSavePaused,
    setAutoSavePaused,
    editorResetKey,
    wordCount,
    hasContent,
    selectPost,
    startNewEntry,
    applySavedPost,
    updateTitle,
    updateContentDoc,
    updateCoverImage,
    bumpSession,
    getVersionSnapshot,
  };
}

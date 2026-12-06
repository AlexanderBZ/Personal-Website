"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  blocksToText,
  getTodayIso,
  type PostStatus,
  slugify,
  type WritingPost,
} from "@/lib/format";
import { captureClientEvent } from "@/lib/posthog-client";
import { PLACEHOLDERS } from "./constants";
import { countWords, getSavedStatusLabel } from "./studioApi";

interface DraftValues {
  selectedPostId: string | null;
  title: string;
  slug: string;
  date: string;
  summary: string;
  bodyText: string;
  postStatus: PostStatus;
}

function createDraftFromPost(post?: WritingPost): DraftValues {
  if (!post) {
    return {
      selectedPostId: null,
      title: "",
      slug: "",
      date: getTodayIso(),
      summary: "",
      bodyText: "",
      postStatus: "draft",
    };
  }
  return {
    selectedPostId: post.id,
    title: post.title,
    slug: post.id,
    date: post.date,
    summary: post.summary,
    bodyText: blocksToText(post.content),
    postStatus: post.status ?? "published",
  };
}

export function useDraftFields(
  initialPosts: WritingPost[],
  onFocusEditor: () => void,
) {
  const [posts, setPosts] = useState<WritingPost[]>(initialPosts);
  const [values, setValues] = useState<DraftValues>(() =>
    createDraftFromPost(initialPosts[0]),
  );
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [autoSavePaused, setAutoSavePaused] = useState(false);

  const revisionRef = useRef(0);
  const entrySessionRef = useRef(0);
  const wordCount = useMemo(
    () => countWords(values.bodyText),
    [values.bodyText],
  );

  const markDirty = useCallback(() => {
    revisionRef.current += 1;
    setIsDirty(true);
    setAutoSavePaused(false);
    setSaveStatus("Unsaved");
  }, []);

  const confirmDiscardChanges = useCallback((): boolean => {
    if (!isDirty) return true;
    return window.confirm("You have unsaved changes. Discard them?");
  }, [isDirty]);

  const selectPost = useCallback((post: WritingPost) => {
    entrySessionRef.current += 1;
    revisionRef.current += 1;
    setValues(createDraftFromPost(post));
    setIsDirty(false);
    setAutoSavePaused(false);
    setSaveStatus(null);
  }, []);

  const startNewEntry = useCallback(() => {
    entrySessionRef.current += 1;
    revisionRef.current += 1;
    setValues(createDraftFromPost());
    setPlaceholderIndex((prev) => (prev + 1) % PLACEHOLDERS.length);
    setIsDirty(false);
    setAutoSavePaused(false);
    setSaveStatus(null);
    captureClientEvent("new_post_started");
    window.requestAnimationFrame(onFocusEditor);
  }, [onFocusEditor]);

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
      if (revisionRef.current === meta.savedRevision) {
        setValues((prev) => ({
          ...prev,
          selectedPostId: saved.id,
          postStatus: savedStatus,
          title: saved.title,
          slug: saved.id,
          date: saved.date,
          summary: saved.summary,
        }));
        setIsDirty(false);
        setSaveStatus(getSavedStatusLabel(savedStatus, meta.wasPublished));
      } else {
        setValues((prev) => ({
          ...prev,
          selectedPostId: saved.id,
          postStatus: savedStatus,
        }));
        setSaveStatus("Unsaved");
      }
    },
    [wordCount],
  );

  const updateTitle = useCallback(
    (nextTitle: string) => {
      setValues((prev) => {
        const shouldSyncSlug =
          prev.postStatus === "draft" &&
          (prev.slug === "" || prev.slug === slugify(prev.title));
        return {
          ...prev,
          title: nextTitle,
          slug: shouldSyncSlug ? slugify(nextTitle) : prev.slug,
        };
      });
      markDirty();
    },
    [markDirty],
  );

  const updateField = useCallback(
    (field: "slug" | "date" | "summary" | "bodyText", value: string) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      markDirty();
    },
    [markDirty],
  );

  return {
    ...values,
    posts,
    setPosts,
    saveStatus,
    setSaveStatus,
    isDirty,
    autoSavePaused,
    setAutoSavePaused,
    placeholder: PLACEHOLDERS[placeholderIndex],
    wordCount,
    confirmDiscardChanges,
    selectPost,
    startNewEntry,
    applySavedPost,
    updateTitle,
    updateField,
    bumpSession: useCallback(() => {
      entrySessionRef.current += 1;
    }, []),
    getVersionSnapshot: useCallback(
      () => ({
        revision: revisionRef.current,
        entrySession: entrySessionRef.current,
      }),
      [],
    ),
  };
}

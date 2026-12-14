"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import {
  getTodayIso,
  type PostStatus,
  slugify,
  type WritingPost,
} from "@/lib/format";
import {
  captureClientEvent,
  captureClientException,
  identifyClientUser,
  resetClientPostHog,
} from "@/lib/posthog-client";
import {
  getSavingStatusLabel,
  requestDeletePost,
  requestSavePost,
  requestUploadMedia,
} from "./studioApi";
import { useDraftFields } from "./useDraftFields";

interface UseFreewriteEditorOptions {
  initialAuthenticated: boolean;
  initialPosts: WritingPost[];
  initialAuthError?: string | null;
  onFocusTitle: () => void;
}

export interface SaveOverrides {
  slug?: string;
  date?: string;
  summary?: string;
  sendEmail?: boolean;
}

function useFreewriteAuth(
  initialAuthenticated: boolean,
  initialAuthError: string | null,
) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [authError, setAuthError] = useState<string | null>(initialAuthError);
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (initialAuthenticated) {
      identifyClientUser("admin", { role: "admin" });
    }
  }, [initialAuthenticated]);

  const handleGitHubLogin = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      captureClientEvent("admin_login_started", { provider: "github" });
      const result = await authClient.signIn.social({
        provider: "github",
        callbackURL: "/studio",
        errorCallbackURL: "/studio",
      });
      if (result?.error) {
        setAuthError(result.error.message || "Unable to sign in with GitHub");
        setAuthLoading(false);
      }
    } catch (error) {
      captureClientException(error);
      setAuthError("Unable to sign in with GitHub");
      setAuthLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    captureClientEvent("admin_signed_out");
    resetClientPostHog();
    try {
      await authClient.signOut();
    } finally {
      setAuthenticated(false);
    }
  }, []);

  return {
    authenticated,
    setAuthenticated,
    authError,
    setAuthError,
    authLoading,
    handleGitHubLogin,
    signOut,
  };
}

function useEditorWindowEffects(options: {
  authenticated: boolean;
  isDirty: boolean;
  onShortcutSave: () => void;
}) {
  const { authenticated, isDirty, onShortcutSave } = options;

  useEffect(() => {
    if (!authenticated || !isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [authenticated, isDirty]);

  useEffect(() => {
    if (!authenticated) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        onShortcutSave();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authenticated, onShortcutSave]);
}

function buildSavePayload(
  draft: ReturnType<typeof useDraftFields>,
  status: PostStatus,
  overrides?: SaveOverrides,
) {
  const effectiveTitle = draft.title.trim() || "Untitled";
  const rawSlug = overrides?.slug ?? draft.slug;
  const rawDate = overrides?.date ?? draft.date;
  const rawSummary = overrides?.summary ?? draft.summary;
  return {
    originalId: draft.selectedPostId ?? undefined,
    id: slugify(rawSlug.trim() || effectiveTitle),
    title: effectiveTitle,
    date: rawDate || getTodayIso(),
    summary: rawSummary.trim(),
    contentDoc: draft.contentDoc,
    coverImage: draft.coverImage,
    status,
    ...(overrides?.sendEmail !== undefined
      ? { sendEmail: overrides.sendEmail }
      : {}),
  };
}

function useDeleteAndMediaActions(options: {
  auth: ReturnType<typeof useFreewriteAuth>;
  draft: ReturnType<typeof useDraftFields>;
  selectPost: (post: WritingPost) => void;
  startNewEntry: () => void;
}) {
  const { auth, draft, selectPost, startNewEntry } = options;
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  const handleDeleteConfirmed = useCallback(
    async (idToDelete: string): Promise<boolean> => {
      setIsDeleting(true);
      try {
        const result = await requestDeletePost(idToDelete);
        if (result.kind === "unauthorized") {
          auth.setAuthenticated(false);
          auth.setAuthError("Session expired. Please sign in again.");
          return false;
        }
        if (result.kind === "error") {
          draft.setSaveError(true);
          draft.setSaveStatus("Error deleting");
          return false;
        }
        captureClientEvent("post_deleted", { post_id: idToDelete });
        draft.setPosts(result.posts);
        if (draft.selectedPostId === idToDelete) {
          if (result.posts[0]) selectPost(result.posts[0]);
          else startNewEntry();
        }
        return true;
      } catch (error) {
        captureClientException(error);
        draft.setSaveError(true);
        draft.setSaveStatus("Error deleting");
        return false;
      } finally {
        setIsDeleting(false);
      }
    },
    [auth, draft, selectPost, startNewEntry],
  );

  const handleUploadImage = useCallback(
    async (file: File): Promise<string | null> => {
      setIsUploadingMedia(true);
      try {
        const result = await requestUploadMedia(file);
        if (result.kind === "unauthorized") {
          auth.setAuthenticated(false);
          auth.setAuthError("Session expired. Please sign in again.");
          return null;
        }
        if (result.kind === "error") {
          draft.setSaveError(true);
          draft.setSaveStatus(result.message);
          return null;
        }
        return result.url;
      } catch (error) {
        captureClientException(error);
        draft.setSaveError(true);
        draft.setSaveStatus("Image upload failed");
        return null;
      } finally {
        setIsUploadingMedia(false);
      }
    },
    [auth, draft],
  );

  return { isDeleting, isUploadingMedia, handleDeleteConfirmed, handleUploadImage };
}

export function useFreewriteEditor({
  initialAuthenticated,
  initialPosts,
  initialAuthError = null,
  onFocusTitle,
}: UseFreewriteEditorOptions) {
  const auth = useFreewriteAuth(initialAuthenticated, initialAuthError);
  const draft = useDraftFields(initialPosts, onFocusTitle);
  const [isSaving, setIsSaving] = useState(false);

  const autoSaveTimeoutRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef<{
    status: PostStatus;
    overrides?: SaveOverrides;
  } | null>(null);

  const clearAutoSaveTimer = useCallback(() => {
    if (autoSaveTimeoutRef.current !== null) {
      window.clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => clearAutoSaveTimer, [clearAutoSaveTimer]);

  const selectPost = useCallback(
    (post: WritingPost) => {
      clearAutoSaveTimer();
      pendingSaveRef.current = null;
      draft.selectPost(post);
    },
    [clearAutoSaveTimer, draft],
  );

  const startNewEntry = useCallback(() => {
    clearAutoSaveTimer();
    pendingSaveRef.current = null;
    draft.startNewEntry();
  }, [clearAutoSaveTimer, draft]);

  const handleSave = useCallback(
    async (
      isAutoSave = false,
      targetStatus?: PostStatus,
      overrides?: SaveOverrides,
    ): Promise<boolean> => {
      const effectiveStatus = targetStatus ?? draft.postStatus;
      if (isSavingRef.current) {
        if (!isAutoSave) {
          pendingSaveRef.current = { status: effectiveStatus, overrides };
        }
        return false;
      }

      isSavingRef.current = true;
      setIsSaving(true);
      pendingSaveRef.current = null;
      const wasPublished = draft.postStatus === "published";
      draft.setSaveError(false);
      draft.setSaveStatus(getSavingStatusLabel(effectiveStatus, wasPublished));

      const { revision, entrySession } = draft.getVersionSnapshot();

      try {
        const result = await requestSavePost(
          buildSavePayload(draft, effectiveStatus, overrides),
        );
        if (result.kind === "unauthorized") {
          auth.setAuthenticated(false);
          draft.setAutoSavePaused(true);
          draft.setSaveError(true);
          auth.setAuthError("Session expired. Sign in again to save your draft.");
          draft.setSaveStatus("Session expired");
          return false;
        }
        if (result.kind === "error") {
          draft.setAutoSavePaused(true);
          draft.setSaveError(true);
          draft.setSaveStatus(result.message);
          return false;
        }
        draft.applySavedPost(result.post, result.posts, {
          isAutoSave,
          isNewPost: !draft.selectedPostId,
          wasPublished,
          savedRevision: revision,
          savedEntrySession: entrySession,
        });
        return true;
      } catch (error) {
        captureClientException(error);
        draft.setAutoSavePaused(true);
        draft.setSaveError(true);
        draft.setSaveStatus("Error saving");
        return false;
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    },
    [auth, draft],
  );

  useEffect(() => {
    if (!auth.authenticated || isSaving || !pendingSaveRef.current) return;
    const queued = pendingSaveRef.current;
    pendingSaveRef.current = null;
    void handleSave(false, queued.status, queued.overrides);
  }, [auth.authenticated, handleSave, isSaving]);

  const autoSaveEnabled =
    auth.authenticated &&
    draft.isDirty &&
    !isSaving &&
    !draft.autoSavePaused &&
    draft.postStatus === "draft" &&
    Boolean(draft.selectedPostId || draft.hasContent);

  useEffect(() => {
    if (!autoSaveEnabled) return;
    clearAutoSaveTimer();
    autoSaveTimeoutRef.current = window.setTimeout(() => {
      void handleSave(true);
    }, 1500);
    return clearAutoSaveTimer;
  }, [autoSaveEnabled, clearAutoSaveTimer, handleSave]);

  useEditorWindowEffects({
    authenticated: auth.authenticated,
    isDirty: draft.isDirty,
    onShortcutSave: useCallback(() => {
      void handleSave();
    }, [handleSave]),
  });

  const mediaAndDelete = useDeleteAndMediaActions({
    auth,
    draft,
    selectPost,
    startNewEntry,
  });

  const handleLogout = useCallback(async () => {
    clearAutoSaveTimer();
    draft.bumpSession();
    pendingSaveRef.current = null;
    await auth.signOut();
  }, [auth, clearAutoSaveTimer, draft]);

  return {
    ...draft,
    ...mediaAndDelete,
    authenticated: auth.authenticated,
    authError: auth.authError,
    authLoading: auth.authLoading,
    isSaving,
    selectPost,
    startNewEntry,
    handleSave,
    handleGitHubLogin: auth.handleGitHubLogin,
    handleLogout,
  };
}

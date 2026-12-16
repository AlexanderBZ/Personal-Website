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

interface UseStudioEditorOptions {
  initialAuthenticated: boolean;
  initialPosts: WritingPost[];
  initialPost?: WritingPost;
  initialAuthError?: string | null;
  authCallbackUrl?: string;
  onFocusTitle: () => void;
  onPostSaved?: (saved: WritingPost) => void;
}

export interface SaveOverrides {
  slug?: string;
  date?: string;
  summary?: string;
  sendEmail?: boolean;
}

function useStudioAuth(
  initialAuthenticated: boolean,
  initialAuthError: string | null,
  authCallbackUrl: string,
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
        callbackURL: authCallbackUrl,
        errorCallbackURL: authCallbackUrl,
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
  }, [authCallbackUrl]);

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
  auth: ReturnType<typeof useStudioAuth>;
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

function useAutoSaveTimer({
  authenticated,
  isDirty,
  isSaving,
  autoSavePaused,
  postStatus,
  hasTargetOrContent,
  onAutoSave,
}: {
  authenticated: boolean;
  isDirty: boolean;
  isSaving: boolean;
  autoSavePaused: boolean;
  postStatus: PostStatus;
  hasTargetOrContent: boolean;
  onAutoSave: () => void;
}) {
  const autoSaveTimeoutRef = useRef<number | null>(null);

  const clearAutoSaveTimer = useCallback(() => {
    if (autoSaveTimeoutRef.current !== null) {
      window.clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => clearAutoSaveTimer, [clearAutoSaveTimer]);

  const autoSaveEnabled =
    authenticated &&
    isDirty &&
    !isSaving &&
    !autoSavePaused &&
    postStatus === "draft" &&
    hasTargetOrContent;

  useEffect(() => {
    if (!autoSaveEnabled) return;
    clearAutoSaveTimer();
    autoSaveTimeoutRef.current = window.setTimeout(onAutoSave, 1500);
    return clearAutoSaveTimer;
  }, [autoSaveEnabled, clearAutoSaveTimer, onAutoSave]);

  return clearAutoSaveTimer;
}

export function useStudioEditor({
  initialAuthenticated,
  initialPosts,
  initialPost,
  initialAuthError = null,
  authCallbackUrl = "/studio",
  onFocusTitle,
  onPostSaved,
}: UseStudioEditorOptions) {
  const auth = useStudioAuth(
    initialAuthenticated,
    initialAuthError,
    authCallbackUrl,
  );
  const draft = useDraftFields(initialPosts, initialPost, onFocusTitle);
  const [isSaving, setIsSaving] = useState(false);

  const isSavingRef = useRef(false);
  const pendingSaveRef = useRef<{
    status: PostStatus;
    overrides?: SaveOverrides;
  } | null>(null);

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
        onPostSaved?.(result.post);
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
    [auth, draft, onPostSaved],
  );

  const clearAutoSaveTimer = useAutoSaveTimer({
    authenticated: auth.authenticated,
    isDirty: draft.isDirty,
    isSaving,
    autoSavePaused: draft.autoSavePaused,
    postStatus: draft.postStatus,
    hasTargetOrContent: Boolean(draft.selectedPostId || draft.hasContent),
    onAutoSave: useCallback(() => {
      void handleSave(true);
    }, [handleSave]),
  });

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

  useEffect(() => {
    if (!auth.authenticated || isSaving || !pendingSaveRef.current) return;
    const queued = pendingSaveRef.current;
    pendingSaveRef.current = null;
    void handleSave(false, queued.status, queued.overrides);
  }, [auth.authenticated, handleSave, isSaving]);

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

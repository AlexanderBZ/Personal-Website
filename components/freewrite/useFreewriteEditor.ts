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
} from "./studioApi";
import { useDraftFields } from "./useDraftFields";

interface UseFreewriteEditorOptions {
  initialAuthenticated: boolean;
  initialPosts: WritingPost[];
  initialAuthError?: string | null;
  onFocusEditor: () => void;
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

function useAutoSaveEffect(options: {
  enabled: boolean;
  hasContent: boolean;
  clearTimer: () => void;
  scheduleTimer: (fn: () => void, ms: number) => void;
  onAutoSave: () => void;
}) {
  const { enabled, hasContent, clearTimer, scheduleTimer, onAutoSave } =
    options;

  useEffect(() => {
    if (!enabled || !hasContent) return;
    clearTimer();
    scheduleTimer(onAutoSave, 1500);
    return clearTimer;
  }, [clearTimer, enabled, hasContent, onAutoSave, scheduleTimer]);
}

function useDeletePostAction(options: {
  draft: ReturnType<typeof useDraftFields>;
  onUnauthorized: (message: string) => void;
  selectPost: (post: WritingPost) => void;
  startNewEntry: () => void;
}) {
  const { draft, onUnauthorized, selectPost, startNewEntry } = options;

  return useCallback(
    async (idToDelete: string) => {
      if (
        !window.confirm(
          `Delete "${idToDelete}"? This will remove it from your website.`,
        )
      ) {
        return;
      }

      try {
        const result = await requestDeletePost(idToDelete);
        if (result.kind === "unauthorized") {
          onUnauthorized("Session expired. Please sign in again.");
          return;
        }
        if (result.kind === "error") {
          draft.setSaveStatus("Error deleting");
          return;
        }

        captureClientEvent("post_deleted", { post_id: idToDelete });
        draft.setPosts(result.posts);
        if (draft.selectedPostId === idToDelete) {
          if (result.posts[0]) selectPost(result.posts[0]);
          else startNewEntry();
        }
      } catch (error) {
        captureClientException(error);
        draft.setSaveStatus("Error deleting");
      }
    },
    [draft, onUnauthorized, selectPost, startNewEntry],
  );
}

function buildSavePayload(
  draft: ReturnType<typeof useDraftFields>,
  status: PostStatus,
) {
  const effectiveTitle = draft.title.trim() || "Untitled";
  return {
    originalId: draft.selectedPostId ?? undefined,
    id: slugify(draft.slug.trim() || effectiveTitle),
    title: effectiveTitle,
    date: draft.date || getTodayIso(),
    summary: draft.summary.trim(),
    bodyText: draft.bodyText,
    status,
  };
}

export function useFreewriteEditor({
  initialAuthenticated,
  initialPosts,
  initialAuthError = null,
  onFocusEditor,
}: UseFreewriteEditorOptions) {
  const auth = useFreewriteAuth(initialAuthenticated, initialAuthError);
  const draft = useDraftFields(initialPosts, onFocusEditor);
  const [isSaving, setIsSaving] = useState(false);

  const autoSaveTimeoutRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const pendingSaveStatusRef = useRef<PostStatus | null>(null);

  const clearAutoSaveTimer = useCallback(() => {
    if (autoSaveTimeoutRef.current !== null) {
      window.clearTimeout(autoSaveTimeoutRef.current);
      autoSaveTimeoutRef.current = null;
    }
  }, []);

  const scheduleAutoSaveTimer = useCallback((fn: () => void, ms: number) => {
    autoSaveTimeoutRef.current = window.setTimeout(fn, ms);
  }, []);

  useEffect(() => clearAutoSaveTimer, [clearAutoSaveTimer]);

  const selectPost = useCallback(
    (post: WritingPost) => {
      clearAutoSaveTimer();
      pendingSaveStatusRef.current = null;
      draft.selectPost(post);
    },
    [clearAutoSaveTimer, draft],
  );

  const startNewEntry = useCallback(() => {
    clearAutoSaveTimer();
    pendingSaveStatusRef.current = null;
    draft.startNewEntry();
  }, [clearAutoSaveTimer, draft]);

  const handleSave = useCallback(
    async (isAutoSave = false, targetStatus?: PostStatus) => {
      const effectiveStatus = targetStatus ?? draft.postStatus;
      if (isSavingRef.current) {
        if (!isAutoSave) pendingSaveStatusRef.current = effectiveStatus;
        return;
      }

      isSavingRef.current = true;
      setIsSaving(true);
      pendingSaveStatusRef.current = null;
      const wasPublished = draft.postStatus === "published";
      draft.setSaveStatus(getSavingStatusLabel(effectiveStatus, wasPublished));

      const { revision, entrySession } = draft.getVersionSnapshot();

      try {
        const result = await requestSavePost(
          buildSavePayload(draft, effectiveStatus),
        );

        if (result.kind === "unauthorized") {
          auth.setAuthenticated(false);
          draft.setAutoSavePaused(true);
          auth.setAuthError(
            "Session expired. Sign in again to save your draft.",
          );
          draft.setSaveStatus("Session expired");
          return;
        }
        if (result.kind === "error") {
          draft.setAutoSavePaused(true);
          draft.setSaveStatus(result.message);
          return;
        }

        draft.applySavedPost(result.post, result.posts, {
          isAutoSave,
          isNewPost: !draft.selectedPostId,
          wasPublished,
          savedRevision: revision,
          savedEntrySession: entrySession,
        });
      } catch (error) {
        captureClientException(error);
        draft.setAutoSavePaused(true);
        draft.setSaveStatus("Error saving");
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    },
    [auth, draft],
  );

  useEffect(() => {
    if (!auth.authenticated || isSaving || !pendingSaveStatusRef.current) return;
    const nextStatus = pendingSaveStatusRef.current;
    pendingSaveStatusRef.current = null;
    void handleSave(false, nextStatus);
  }, [auth.authenticated, handleSave, isSaving]);

  useAutoSaveEffect({
    enabled:
      auth.authenticated &&
      draft.isDirty &&
      !isSaving &&
      !draft.autoSavePaused &&
      draft.postStatus === "draft",
    hasContent: Boolean(
      draft.selectedPostId ||
        draft.title.trim() ||
        draft.bodyText.trim() ||
        draft.summary.trim(),
    ),
    clearTimer: clearAutoSaveTimer,
    scheduleTimer: scheduleAutoSaveTimer,
    onAutoSave: useCallback(() => void handleSave(true), [handleSave]),
  });

  useEditorWindowEffects({
    authenticated: auth.authenticated,
    isDirty: draft.isDirty,
    onShortcutSave: useCallback(() => void handleSave(), [handleSave]),
  });

  const handleUnauthorized = useCallback(
    (message: string) => {
      auth.setAuthenticated(false);
      auth.setAuthError(message);
    },
    [auth],
  );

  const handleDelete = useDeletePostAction({
    draft,
    onUnauthorized: handleUnauthorized,
    selectPost,
    startNewEntry,
  });

  const handleLogout = useCallback(async () => {
    if (!draft.confirmDiscardChanges()) return;
    clearAutoSaveTimer();
    draft.bumpSession();
    pendingSaveStatusRef.current = null;
    await auth.signOut();
  }, [auth, clearAutoSaveTimer, draft]);

  return {
    ...draft,
    authenticated: auth.authenticated,
    authError: auth.authError,
    authLoading: auth.authLoading,
    isSaving,
    selectPost,
    startNewEntry,
    handleSave,
    handleDelete,
    handleGitHubLogin: auth.handleGitHubLogin,
    handleLogout,
  };
}

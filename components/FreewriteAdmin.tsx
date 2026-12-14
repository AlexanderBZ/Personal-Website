"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  type CoverImage,
  formatLongDate,
  isPostPublished,
  isSafeImageUrl,
  type WritingPost,
} from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site";
import { getPostTiptapDoc, type TiptapDoc } from "@/lib/tiptap-doc";
import PostBody from "./PostBody";
import { FreewriteLoginGate } from "./freewrite/FreewriteLoginGate";
import {
  StudioBlockEditor,
  type StudioBlockEditorHandle,
} from "./freewrite/StudioBlockEditor";
import { CloseIcon, CoverImageIcon } from "./freewrite/StudioIcons";
import {
  DeleteConfirmModal,
  DiscardChangesModal,
  PreviewOverlay,
  type PublishConfirmOptions,
  PublishModal,
} from "./freewrite/StudioModals";
import {
  type SidebarFilter,
  StudioSidebar,
} from "./freewrite/StudioSidebar";
import { StudioTopBar } from "./freewrite/StudioTopBar";
import { useFreewriteEditor } from "./freewrite/useFreewriteEditor";

interface FreewriteAdminProps {
  initialAuthenticated: boolean;
  initialPosts: WritingPost[];
  initialAuthError?: string | null;
}

function StudioCoverSection({
  coverImage,
  isUploading,
  onPickCover,
  onRemoveCover,
}: {
  coverImage: { url: string; alt?: string } | null;
  isUploading: boolean;
  onPickCover: () => void;
  onRemoveCover: () => void;
}) {
  if (!coverImage || !isSafeImageUrl(coverImage.url)) {
    return (
      <div className="studio-cover-empty">
        <button
          type="button"
          className="studio-add-cover-btn"
          onClick={onPickCover}
          disabled={isUploading}
        >
          <CoverImageIcon size={15} />
          <span>{isUploading ? "Uploading…" : "Add a cover"}</span>
        </button>
      </div>
    );
  }
  return (
    <div className="studio-cover-wrap">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={coverImage.url}
        alt={coverImage.alt ?? ""}
        className="studio-cover-image"
      />
      <div className="studio-media-overlay">
        <button
          type="button"
          className="studio-media-pill"
          onClick={onPickCover}
          disabled={isUploading}
        >
          {isUploading ? "Uploading…" : "Edit"}
        </button>
        <button
          type="button"
          className="studio-media-close"
          onClick={onRemoveCover}
          aria-label="Remove cover image"
        >
          <CloseIcon size={14} />
        </button>
      </div>
    </div>
  );
}

function resolvePreviewData(
  previewTarget: WritingPost | "current" | null,
  editor: ReturnType<typeof useFreewriteEditor>,
) {
  if (!previewTarget) return null;
  if (previewTarget === "current") {
    return {
      title: editor.title,
      date: editor.date,
      summary: editor.summary,
      status: editor.postStatus,
      contentDoc: editor.contentDoc,
      coverImage: editor.coverImage,
    };
  }
  return {
    title: previewTarget.title,
    date: previewTarget.date,
    summary: previewTarget.summary,
    status: previewTarget.status ?? ("published" as const),
    contentDoc: getPostTiptapDoc(previewTarget),
    coverImage: previewTarget.coverImage ?? null,
  };
}

function StudioOverlays({
  editor,
  showPublishModal,
  previewTarget,
  deleteTarget,
  hasPendingDiscard,
  onClosePublish,
  onConfirmPublish,
  onClosePreview,
  onCancelDelete,
  onConfirmDelete,
  onCancelDiscard,
  onConfirmDiscard,
}: {
  editor: ReturnType<typeof useFreewriteEditor>;
  showPublishModal: boolean;
  previewTarget: WritingPost | "current" | null;
  deleteTarget: { id: string; title: string } | null;
  hasPendingDiscard: boolean;
  onClosePublish: () => void;
  onConfirmPublish: (options: PublishConfirmOptions) => void;
  onClosePreview: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onCancelDiscard: () => void;
  onConfirmDiscard: () => void;
}) {
  const activePreview = resolvePreviewData(previewTarget, editor);
  return (
    <>
      {showPublishModal ? (
        <PublishModal
          title={editor.title}
          slug={editor.slug}
          date={editor.date}
          summary={editor.summary}
          contentDoc={editor.contentDoc}
          coverImage={editor.coverImage}
          postStatus={editor.postStatus}
          alreadyBroadcast={Boolean(editor.broadcastId)}
          isSaving={editor.isSaving}
          errorMessage={editor.saveError ? editor.saveStatus : null}
          onClose={onClosePublish}
          onConfirm={onConfirmPublish}
        />
      ) : null}
      {activePreview ? (
        <PreviewOverlay
          title={activePreview.title}
          date={activePreview.date}
          summary={activePreview.summary}
          status={activePreview.status}
          contentDoc={activePreview.contentDoc}
          coverImage={activePreview.coverImage}
          onClose={onClosePreview}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteConfirmModal
          articleTitle={deleteTarget.title}
          isDeleting={editor.isDeleting}
          onCancel={onCancelDelete}
          onConfirm={onConfirmDelete}
        />
      ) : null}
      {hasPendingDiscard ? (
        <DiscardChangesModal
          onCancel={onCancelDiscard}
          onDiscard={onConfirmDiscard}
        />
      ) : null}
    </>
  );
}

function StudioCanvas({
  editor,
  titleRef,
  blockEditorRef,
  coverInputRef,
  onHistoryChange,
}: {
  editor: ReturnType<typeof useFreewriteEditor>;
  titleRef: React.RefObject<HTMLTextAreaElement | null>;
  blockEditorRef: React.RefObject<StudioBlockEditorHandle | null>;
  coverInputRef: React.RefObject<HTMLInputElement | null>;
  onHistoryChange: (state: { canUndo: boolean; canRedo: boolean }) => void;
}) {
  const handleCoverUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const url = await editor.handleUploadImage(file);
    if (url) {
      editor.updateCoverImage({
        url,
        alt: editor.title.trim() || file.name.replace(/\.[^.]+$/, ""),
      });
    }
  };

  return (
    <div className="studio-canvas-scroll">
      <div className="studio-canvas">
        <input
          ref={coverInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          className="sr-only"
          onChange={(e) => void handleCoverUpload(e)}
        />
        <StudioCoverSection
          coverImage={editor.coverImage}
          isUploading={editor.isUploadingMedia}
          onPickCover={() => coverInputRef.current?.click()}
          onRemoveCover={() => editor.updateCoverImage(null)}
        />
        <textarea
          ref={titleRef}
          rows={1}
          value={editor.title}
          onChange={(e) => editor.updateTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              blockEditorRef.current?.focus();
            }
          }}
          placeholder="Add a title"
          aria-label="Post title"
          className="studio-title-input"
        />
        <p className="studio-byline">{SITE_CONFIG.name}</p>
        <StudioBlockEditor
          ref={blockEditorRef}
          initialDoc={editor.contentDoc}
          resetKey={editor.editorResetKey}
          isUploadingMedia={editor.isUploadingMedia}
          onChangeDoc={editor.updateContentDoc}
          onHistoryChange={onHistoryChange}
          onUploadImage={editor.handleUploadImage}
        />
      </div>
    </div>
  );
}

function printArticleDocument(title: string) {
  const previousTitle = document.title;
  const articleTitle = title.trim();
  if (articleTitle) {
    document.title = articleTitle;
  }
  const restoreTitle = () => {
    document.title = previousTitle;
    window.removeEventListener("afterprint", restoreTitle);
  };
  window.addEventListener("afterprint", restoreTitle, { once: true });
  window.print();
  restoreTitle();
}

function StudioPrintArticle({
  title,
  date,
  contentDoc,
  coverImage,
}: {
  title: string;
  date: string;
  contentDoc: TiptapDoc;
  coverImage: CoverImage | null;
}) {
  const displayTitle = title.trim() || "Untitled";

  return (
    <article className="studio-print-article article article-post" aria-hidden="true">
      <header>
        <h1>{displayTitle}</h1>
        <p className="article-meta">
          {SITE_CONFIG.name} · <time dateTime={date}>{formatLongDate(date)}</time>
        </p>
      </header>
      <PostBody doc={contentDoc} coverImage={coverImage} />
    </article>
  );
}

export default function FreewriteAdmin({
  initialAuthenticated,
  initialPosts,
  initialAuthError = null,
}: FreewriteAdminProps) {
  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const blockEditorRef = useRef<StudioBlockEditorHandle | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const focusTitle = useCallback(() => titleRef.current?.focus(), []);

  const editor = useFreewriteEditor({
    initialAuthenticated,
    initialPosts,
    initialAuthError,
    onFocusTitle: focusTitle,
  });

  const [view, setView] = useState<"list" | "editor">("list");
  const [sidebarFilter, setSidebarFilter] = useState<SidebarFilter>(() =>
    initialPosts[0] && isPostPublished(initialPosts[0]) ? "published" : "drafts",
  );
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<WritingPost | "current" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el || view !== "editor") return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [editor.title, view]);

  const runWithDirtyGuard = useCallback(
    (action: () => void) => {
      if (!editor.isDirty) return action();
      if (editor.postStatus === "draft" && editor.hasContent) {
        void editor.handleSave(true).then(() => action());
        return;
      }
      setPendingAction(() => action);
    },
    [editor],
  );

  if (!editor.authenticated) {
    return (
      <FreewriteLoginGate
        authError={editor.authError}
        authLoading={editor.authLoading}
        onLogin={() => void editor.handleGitHubLogin()}
      />
    );
  }

  return (
    <div className="studio-shell">
      {view === "list" ? (
        <StudioSidebar
          posts={editor.posts}
          filter={sidebarFilter}
          onFilterChange={setSidebarFilter}
          onNewEntry={() => {
            setSidebarFilter("drafts");
            editor.startNewEntry();
            setView("editor");
          }}
          onOpenPost={(post) => {
            editor.selectPost(post);
            setView("editor");
          }}
          onPreviewPost={(post) => setPreviewTarget(post)}
          onRequestDeletePost={(post) =>
            setDeleteTarget({ id: post.id, title: post.title || "Untitled" })
          }
          onLogout={() => void editor.handleLogout()}
        />
      ) : (
        <div className="studio-workspace">
          <StudioTopBar
            postStatus={editor.postStatus}
            selectedPostId={editor.selectedPostId}
            wordCount={editor.wordCount}
            saveStatus={editor.saveStatus}
            saveError={editor.saveError}
            isSaving={editor.isSaving}
            canPublish={editor.hasContent}
            canUndo={historyState.canUndo}
            canRedo={historyState.canRedo}
            onBack={() => runWithDirtyGuard(() => setView("list"))}
            onUndo={() => blockEditorRef.current?.undo()}
            onRedo={() => blockEditorRef.current?.redo()}
            onPreview={() => setPreviewTarget("current")}
            onPrint={() => printArticleDocument(editor.title)}
            onOpenPublish={() => setShowPublishModal(true)}
            onRetrySave={() => void editor.handleSave(false)}
            onOpenDelete={() => {
              if (editor.selectedPostId) {
                setDeleteTarget({ id: editor.selectedPostId, title: editor.title.trim() || "Untitled" });
              }
            }}
          />
          <StudioCanvas
            editor={editor}
            titleRef={titleRef}
            blockEditorRef={blockEditorRef}
            coverInputRef={coverInputRef}
            onHistoryChange={setHistoryState}
          />
        </div>
      )}

      {view === "editor" ? (
        <StudioPrintArticle title={editor.title} date={editor.date} contentDoc={editor.contentDoc} coverImage={editor.coverImage} />
      ) : null}

      <StudioOverlays
        editor={editor}
        showPublishModal={showPublishModal}
        previewTarget={previewTarget}
        deleteTarget={deleteTarget}
        hasPendingDiscard={pendingAction !== null}
        onClosePublish={() => setShowPublishModal(false)}
        onConfirmPublish={(options) => {
          void editor.handleSave(false, "published", options).then((ok) => {
            if (ok) {
              setShowPublishModal(false);
              setSidebarFilter("published");
            }
          });
        }}
        onClosePreview={() => setPreviewTarget(null)}
        onCancelDelete={() => setDeleteTarget(null)}
        onConfirmDelete={() => {
          if (!deleteTarget) return;
          const deletedSelected = deleteTarget.id === editor.selectedPostId;
          void editor.handleDeleteConfirmed(deleteTarget.id).then((ok) => {
            if (ok) {
              setDeleteTarget(null);
              if (deletedSelected) setView("list");
            }
          });
        }}
        onCancelDiscard={() => setPendingAction(null)}
        onConfirmDiscard={() => {
          const action = pendingAction;
          setPendingAction(null);
          action?.();
        }}
      />
    </div>
  );
}

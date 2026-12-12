"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PostStatus } from "@/lib/format";
import {
  ArrowLeftIcon,
  MoreHorizontalIcon,
  RedoIcon,
  TrashIcon,
  UndoIcon,
} from "./StudioIcons";

interface StudioTopBarProps {
  postStatus: PostStatus;
  selectedPostId: string | null;
  wordCount: number;
  saveStatus: string | null;
  saveError: boolean;
  isSaving: boolean;
  canPublish: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onBack: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onPreview: () => void;
  onOpenPublish: () => void;
  onRetrySave: () => void;
  onOpenDelete: () => void;
}

function TopBarOverflowMenu({
  postStatus,
  selectedPostId,
  onOpenDelete,
}: {
  postStatus: PostStatus;
  selectedPostId: string | null;
  onOpenDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  if (!selectedPostId) return null;

  return (
    <div className="studio-popover-anchor" ref={menuRef}>
      <button
        type="button"
        className="studio-icon-btn"
        data-open={menuOpen}
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-label="More article options"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
      >
        <MoreHorizontalIcon size={16} />
      </button>

      {menuOpen ? (
        <div className="studio-popover studio-popover-right" role="menu">
          {postStatus === "published" ? (
            <>
              <Link
                href={`/writing/${selectedPostId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="studio-popover-item"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
              >
                View live ↗
              </Link>
              <div className="studio-popover-divider" />
            </>
          ) : null}
          <button
            type="button"
            className="studio-popover-item is-danger"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenDelete();
            }}
          >
            <TrashIcon size={15} />
            <span>Delete Article</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function StudioTopBar({
  postStatus,
  selectedPostId,
  wordCount,
  saveStatus,
  saveError,
  isSaving,
  canPublish,
  canUndo,
  canRedo,
  onBack,
  onUndo,
  onRedo,
  onPreview,
  onOpenPublish,
  onRetrySave,
  onOpenDelete,
}: StudioTopBarProps) {
  const statusLabel = postStatus === "draft" ? "Draft" : "Published";

  return (
    <header className="studio-topbar">
      <div className="studio-topbar-left">
        <button
          type="button"
          className="studio-icon-btn"
          onClick={onBack}
          aria-label="Back to articles"
          title="Back to articles"
        >
          <ArrowLeftIcon size={16} />
        </button>

        <div className="studio-status-crumb" aria-live="polite">
          <span className="studio-status-badge">{statusLabel}</span>
          {wordCount > 0 ? (
            <>
              <span className="studio-crumb-dot" aria-hidden="true">
                ·
              </span>
              <span className="studio-wordcount">
                {wordCount} {wordCount === 1 ? "word" : "words"}
              </span>
            </>
          ) : null}
          {saveStatus ? (
            <>
              <span className="studio-crumb-dot" aria-hidden="true">
                ·
              </span>
              <span
                className={
                  saveError ? "studio-save-status is-error" : "studio-save-status"
                }
              >
                {saveStatus}
              </span>
              {saveError ? (
                <button
                  type="button"
                  className="studio-retry-btn"
                  onClick={onRetrySave}
                >
                  Retry
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="studio-topbar-right">
        <div className="studio-history-btns">
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (⌘Z)"
          >
            <UndoIcon size={16} />
          </button>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (⇧⌘Z)"
          >
            <RedoIcon size={16} />
          </button>
        </div>

        <button type="button" className="studio-text-btn" onClick={onPreview}>
          Preview
        </button>

        <button
          type="button"
          className="studio-pill-primary"
          onClick={onOpenPublish}
          disabled={isSaving || !canPublish}
        >
          {postStatus === "draft" ? "Publish" : "Update"}
        </button>

        <TopBarOverflowMenu
          postStatus={postStatus}
          selectedPostId={selectedPostId}
          onOpenDelete={onOpenDelete}
        />
      </div>
    </header>
  );
}

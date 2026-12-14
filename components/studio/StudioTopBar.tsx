"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PostStatus } from "@/lib/format";
import {
  ArrowLeftIcon,
  MoreHorizontalIcon,
  PrinterIcon,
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
  onPrint: () => void;
  onOpenPublish: () => void;
  onRetrySave: () => void;
  onOpenDelete: () => void;
}

function TopBarOverflowMenu({
  postStatus,
  selectedPostId,
  onPrint,
  onOpenDelete,
}: {
  postStatus: PostStatus;
  selectedPostId: string | null;
  onPrint: () => void;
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
          {selectedPostId && postStatus === "published" ? (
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
          ) : null}
          <button
            type="button"
            className="studio-popover-item"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onPrint();
            }}
          >
            <PrinterIcon size={15} />
            <span>Print Article</span>
          </button>
          {selectedPostId ? (
            <>
              <div className="studio-popover-divider" />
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
            </>
          ) : null}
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
  onPrint,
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
          onPrint={onPrint}
          onOpenDelete={onOpenDelete}
        />
      </div>
    </header>
  );
}

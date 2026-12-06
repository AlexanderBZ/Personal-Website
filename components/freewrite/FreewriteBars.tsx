"use client";

import Link from "next/link";
import type { PostStatus } from "@/lib/format";
import { FONT_LABELS, type FontChoice } from "./constants";

interface FreewriteTopBarProps {
  showMetaDrawer: boolean;
  postStatus: PostStatus;
  selectedPostId: string | null;
  saveStatus: string | null;
  isSaving: boolean;
  onToggleMetaDrawer: () => void;
  onPublishOrUpdate: () => void;
}

export function FreewriteTopBar({
  showMetaDrawer,
  postStatus,
  selectedPostId,
  saveStatus,
  isSaving,
  onToggleMetaDrawer,
  onPublishOrUpdate,
}: FreewriteTopBarProps) {
  return (
    <header className="freewrite-topbar">
      <div className="freewrite-topbar-left">
        <button
          type="button"
          onClick={onToggleMetaDrawer}
          className="freewrite-nav-btn"
        >
          {showMetaDrawer ? "Hide details" : "Post details"}
        </button>
        {postStatus === "draft" ? (
          <>
            <span className="freewrite-dot">•</span>
            <span className="freewrite-badge">Draft</span>
          </>
        ) : selectedPostId ? (
          <>
            <span className="freewrite-dot">•</span>
            <Link
              href={`/writing/${selectedPostId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="freewrite-nav-btn"
            >
              View live ↗
            </Link>
          </>
        ) : null}
      </div>

      <div className="freewrite-topbar-right">
        {saveStatus ? (
          <span className="freewrite-status" aria-live="polite">
            {saveStatus}
          </span>
        ) : null}
        <button
          type="button"
          onClick={onPublishOrUpdate}
          disabled={isSaving}
          className="freewrite-save-btn"
        >
          {postStatus === "draft" ? "Publish" : "Update"}
        </button>
      </div>
    </header>
  );
}

interface FreewriteBottomBarProps {
  fontSize: number;
  font: FontChoice;
  wordCount: number;
  postCount: number;
  onCycleFontSize: () => void;
  onCycleFont: () => void;
  onNewEntry: () => void;
  onToggleSidebar: () => void;
  onLogout: () => void;
}

export function FreewriteBottomBar({
  fontSize,
  font,
  wordCount,
  postCount,
  onCycleFontSize,
  onCycleFont,
  onNewEntry,
  onToggleSidebar,
  onLogout,
}: FreewriteBottomBarProps) {
  return (
    <footer className="freewrite-bottombar">
      <div className="freewrite-bottom-left">
        <button
          type="button"
          onClick={onCycleFontSize}
          className="freewrite-nav-btn"
          title="Cycle font size"
        >
          {fontSize}px
        </button>
        <span className="freewrite-dot">•</span>
        <button
          type="button"
          onClick={onCycleFont}
          className="freewrite-nav-btn"
          title="Switch font family"
        >
          {FONT_LABELS[font]}
        </button>
        <span className="freewrite-dot">•</span>
        <span className="freewrite-wordcount">
          {wordCount} {wordCount === 1 ? "word" : "words"}
        </span>
      </div>

      <div className="freewrite-bottom-right">
        <button
          type="button"
          onClick={onNewEntry}
          className="freewrite-nav-btn"
        >
          New Entry
        </button>
        <span className="freewrite-dot">•</span>
        <button
          type="button"
          onClick={onToggleSidebar}
          className="freewrite-nav-btn"
        >
          History ({postCount})
        </button>
        <span className="freewrite-dot">•</span>
        <button
          type="button"
          onClick={onLogout}
          className="freewrite-nav-btn"
        >
          Sign out
        </button>
      </div>
    </footer>
  );
}

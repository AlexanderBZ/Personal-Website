"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { PostStatus } from "@/lib/format";
import {
  ArrowLeftIcon,
  MoreHorizontalIcon,
  PrinterIcon,
  RedoIcon,
  TrashIcon,
  UndoIcon,
} from "./StudioIcons";
import {
  STUDIO_ICON_BTN,
  STUDIO_PILL_PRIMARY,
  STUDIO_POPOVER,
  STUDIO_POPOVER_DANGER_ITEM,
  STUDIO_POPOVER_DIVIDER,
  STUDIO_POPOVER_ITEM,
} from "./studioStyles";
import { useDismissOnOutsideOrEscape } from "./useDismissible";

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

  useDismissOnOutsideOrEscape(menuOpen, menuRef, () => setMenuOpen(false));

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        className={STUDIO_ICON_BTN}
        data-open={menuOpen}
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-label="More article options"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
      >
        <MoreHorizontalIcon size={16} />
      </button>

      {menuOpen ? (
        <div className={STUDIO_POPOVER} role="menu">
          {selectedPostId && postStatus === "published" ? (
            <Link
              href={`/writing/${selectedPostId}`}
              target="_blank"
              rel="noopener noreferrer"
              className={STUDIO_POPOVER_ITEM}
              role="menuitem"
              onClick={() => setMenuOpen(false)}
            >
              View live ↗
            </Link>
          ) : null}
          <button
            type="button"
            className={STUDIO_POPOVER_ITEM}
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
              <div className={STUDIO_POPOVER_DIVIDER} />
              <button
                type="button"
                className={STUDIO_POPOVER_DANGER_ITEM}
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
    <header className="h-14 px-5 flex items-center justify-between gap-4 shrink-0 bg-paper">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={STUDIO_ICON_BTN}
          onClick={onBack}
          aria-label="Back to articles"
          title="Back to articles"
        >
          <ArrowLeftIcon size={16} />
        </button>

        <div
          className="flex items-center gap-1.5 text-ds-sm text-muted tabular-nums"
          aria-live="polite"
        >
          <span className="text-muted">{statusLabel}</span>
          {wordCount > 0 ? (
            <>
              <span className="text-underline select-none" aria-hidden="true">
                ·
              </span>
              <span>
                {wordCount} {wordCount === 1 ? "word" : "words"}
              </span>
            </>
          ) : null}
          {saveStatus ? (
            <>
              <span className="text-underline select-none" aria-hidden="true">
                ·
              </span>
              <span className={saveError ? "text-error font-medium" : undefined}>
                {saveStatus}
              </span>
              {saveError ? (
                <button
                  type="button"
                  className="bg-transparent border-0 px-1 text-ds-sm text-error underline cursor-pointer"
                  onClick={onRetrySave}
                >
                  Retry
                </button>
              ) : null}
            </>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="flex items-center gap-0.5 mr-1">
          <button
            type="button"
            className={STUDIO_ICON_BTN}
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (⌘Z)"
          >
            <UndoIcon size={16} />
          </button>
          <button
            type="button"
            className={STUDIO_ICON_BTN}
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (⇧⌘Z)"
          >
            <RedoIcon size={16} />
          </button>
        </div>

        <button
          type="button"
          className="px-2.5 py-1.5 rounded-full bg-transparent border-0 text-ds-sm font-medium text-ink cursor-pointer transition-colors duration-150 hover:bg-hairline"
          onClick={onPreview}
        >
          Preview
        </button>

        <button
          type="button"
          className={STUDIO_PILL_PRIMARY}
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

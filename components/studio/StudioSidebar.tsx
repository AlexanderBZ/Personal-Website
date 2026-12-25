"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  formatShortMonthDay,
  isPostPublished,
  isSafeImageUrl,
  type WritingPost,
} from "@/lib/format";
import { getPostTiptapDoc, getTiptapExcerpt } from "@/lib/tiptap-doc";
import {
  CheckIcon,
  ChevronDownIcon,
  ComposeIcon,
  MoreHorizontalIcon,
  SignOutIcon,
  TrashIcon,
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

export type SidebarFilter = "drafts" | "published";

interface StudioArticlesPageProps {
  posts: WritingPost[];
  filter: SidebarFilter;
  onFilterChange: (next: SidebarFilter) => void;
  onPreviewPost: (post: WritingPost) => void;
  onRequestDeletePost: (post: WritingPost) => void;
  onLogout: () => void;
}

function formatCardTimestamp(
  post: WritingPost,
  nowMs: number | null,
): string {
  if (nowMs !== null && post.updatedAt) {
    const parsed = Date.parse(post.updatedAt);
    if (!Number.isNaN(parsed)) {
      const diffSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
      if (diffSec < 45) return "now";
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHr = Math.floor(diffMin / 60);
      if (diffHr < 24) return `${diffHr}h ago`;
      const diffDays = Math.floor(diffHr / 24);
      if (diffDays < 7) return `${diffDays}d ago`;
    }
  }
  return formatShortMonthDay(post.date);
}

function ArticleCardRow({
  post,
  menuOpen,
  nowMs,
  onOpen,
  onToggleMenu,
  onPreview,
  onRequestDelete,
}: {
  post: WritingPost;
  menuOpen: boolean;
  nowMs: number | null;
  onOpen: () => void;
  onToggleMenu: () => void;
  onPreview: () => void;
  onRequestDelete: () => void;
}) {
  const excerpt = getTiptapExcerpt(getPostTiptapDoc(post), 110);
  const editHref = `/studio/${encodeURIComponent(post.id)}`;

  return (
    <li className="group relative flex items-center gap-1 rounded-xl py-2.5 pr-2.5 pl-3 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--hairline)_70%,transparent)]">
      <Link
        href={editHref}
        className="flex-1 min-w-0 flex items-center justify-between gap-2.5 text-left bg-transparent border-0 p-0 cursor-pointer"
        onClick={onOpen}
      >
        <div className="flex-1 min-w-0 flex flex-col gap-[0.2rem]">
          <span className="text-ds-ui font-semibold text-ink truncate">
            {post.title || "Untitled"}
          </span>
          {excerpt ? (
            <span className="text-ds-sm text-muted truncate">{excerpt}</span>
          ) : null}
          <span className="text-ds-xs text-muted tabular-nums">
            {formatCardTimestamp(post, nowMs)}
          </span>
        </div>

        {post.coverImage && isSafeImageUrl(post.coverImage.url) ? (
          <span className="w-11 h-11 rounded-lg overflow-hidden shrink-0 bg-divider">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={post.coverImage.url}
              alt=""
              className="w-full h-full object-cover block"
            />
          </span>
        ) : null}
      </Link>

      <div className="relative shrink-0">
        <button
          type="button"
          className={`${STUDIO_ICON_BTN} opacity-55 group-hover:opacity-100 data-[open=true]:opacity-100`}
          data-open={menuOpen}
          aria-label={`Actions for ${post.title || "Untitled"}`}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
        >
          <MoreHorizontalIcon size={15} />
        </button>

        {menuOpen ? (
          <div className={STUDIO_POPOVER} role="menu">
            <button
              type="button"
              className={STUDIO_POPOVER_ITEM}
              role="menuitem"
              onClick={onPreview}
            >
              Preview
            </button>
            <Link
              href={editHref}
              className={STUDIO_POPOVER_ITEM}
              role="menuitem"
              onClick={onOpen}
            >
              Edit
            </Link>
            <div className={STUDIO_POPOVER_DIVIDER} />
            <button
              type="button"
              className={STUDIO_POPOVER_DANGER_ITEM}
              role="menuitem"
              onClick={onRequestDelete}
            >
              <TrashIcon size={15} />
              <span>Delete Article</span>
            </button>
          </div>
        ) : null}
      </div>
    </li>
  );
}

function ArticlesFilterDropdown({
  filter,
  draftCount,
  publishedCount,
  open,
  onToggle,
  onSelect,
}: {
  filter: SidebarFilter;
  draftCount: number;
  publishedCount: number;
  open: boolean;
  onToggle: () => void;
  onSelect: (next: SidebarFilter) => void;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        className="inline-flex items-center gap-1 py-[0.35rem] px-2.5 rounded-full text-ds-sm font-medium text-ink bg-transparent border-0 cursor-pointer transition-colors duration-150 hover:bg-hairline"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span>{filter === "drafts" ? "Drafts" : "Published"}</span>
        <ChevronDownIcon size={14} />
      </button>

      {open ? (
        <div className={STUDIO_POPOVER} role="menu">
          <button
            type="button"
            className={`${STUDIO_POPOVER_ITEM} justify-between gap-3`}
            role="menuitemradio"
            aria-checked={filter === "drafts"}
            onClick={() => onSelect("drafts")}
          >
            <span>Drafts ({draftCount})</span>
            {filter === "drafts" ? <CheckIcon size={14} /> : null}
          </button>
          <button
            type="button"
            className={`${STUDIO_POPOVER_ITEM} justify-between gap-3`}
            role="menuitemradio"
            aria-checked={filter === "published"}
            onClick={() => onSelect("published")}
          >
            <span>Published ({publishedCount})</span>
            {filter === "published" ? <CheckIcon size={14} /> : null}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function StudioSidebar({
  posts,
  filter,
  onFilterChange,
  onPreviewPost,
  onRequestDeletePost,
  onLogout,
}: StudioArticlesPageProps) {
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const initial = window.setTimeout(() => setNowMs(Date.now()), 0);
    const interval = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, []);

  useDismissOnOutsideOrEscape(
    filterMenuOpen || Boolean(rowMenuId),
    containerRef,
    () => {
      setFilterMenuOpen(false);
      setRowMenuId(null);
    },
  );

  const draftPosts = posts.filter((post) => !isPostPublished(post));
  const publishedPosts = posts.filter((post) => isPostPublished(post));
  const visiblePosts = filter === "drafts" ? draftPosts : publishedPosts;

  return (
    <div
      className="flex-1 min-w-0 min-h-0 flex flex-col bg-paper print:hidden"
      ref={containerRef}
    >
      <header className="h-14 px-5 grid grid-cols-[1fr_auto_1fr] items-center gap-4 shrink-0 bg-paper">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={`${STUDIO_ICON_BTN} relative after:content-[attr(data-tooltip)] after:absolute after:left-[calc(100%+0.4rem)] after:top-1/2 after:-translate-y-1/2 after:py-1 after:px-2 after:rounded-md after:bg-ink after:text-paper after:text-ds-xs after:font-medium after:whitespace-nowrap after:pointer-events-none after:opacity-0 after:transition-opacity after:duration-100 after:z-30 hover:after:opacity-100 focus-visible:after:opacity-100`}
            onClick={onLogout}
            aria-label="Sign out"
            data-tooltip="Sign out"
          >
            <SignOutIcon size={16} />
          </button>
        </div>

        <h1 className="text-base font-semibold tracking-[-0.015rem] text-ink text-center">
          Articles
        </h1>

        <div className="flex items-center justify-end gap-2">
          <ArticlesFilterDropdown
            filter={filter}
            draftCount={draftPosts.length}
            publishedCount={publishedPosts.length}
            open={filterMenuOpen}
            onToggle={() => {
              setRowMenuId(null);
              setFilterMenuOpen((prev) => !prev);
            }}
            onSelect={(next) => {
              onFilterChange(next);
              setFilterMenuOpen(false);
            }}
          />

          <Link
            href="/studio/new"
            className={`${STUDIO_PILL_PRIMARY} inline-flex items-center gap-1.5 py-[0.4rem] px-3`}
          >
            <ComposeIcon size={14} />
            <span>Write</span>
          </Link>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-6 pt-6 pb-40">
        <ul className="list-none w-full max-w-[42rem] mx-auto p-0 flex flex-col gap-1">
          {visiblePosts.length === 0 ? (
            <li className="py-6 px-3 text-ds-sm text-muted leading-normal">
              {filter === "drafts"
                ? "No drafts yet. Click Write to start one."
                : "No published articles yet."}
            </li>
          ) : (
            visiblePosts.map((post) => (
              <ArticleCardRow
                key={post.id}
                post={post}
                menuOpen={rowMenuId === post.id}
                nowMs={nowMs}
                onOpen={() => {
                  setRowMenuId(null);
                }}
                onToggleMenu={() => {
                  setFilterMenuOpen(false);
                  setRowMenuId((prev) => (prev === post.id ? null : post.id));
                }}
                onPreview={() => {
                  setRowMenuId(null);
                  onPreviewPost(post);
                }}
                onRequestDelete={() => {
                  setRowMenuId(null);
                  onRequestDeletePost(post);
                }}
              />
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

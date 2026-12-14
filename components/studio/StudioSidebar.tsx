"use client";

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

export type SidebarFilter = "drafts" | "published";

interface StudioArticlesPageProps {
  posts: WritingPost[];
  filter: SidebarFilter;
  onFilterChange: (next: SidebarFilter) => void;
  onNewEntry: () => void;
  onOpenPost: (post: WritingPost) => void;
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

  return (
    <li className="studio-article-card">
      <button
        type="button"
        className="studio-article-card-main"
        onClick={onOpen}
      >
        <div className="studio-article-card-text">
          <span className="studio-article-card-title">
            {post.title || "Untitled"}
          </span>
          {excerpt ? (
            <span className="studio-article-card-excerpt">{excerpt}</span>
          ) : null}
          <span className="studio-article-card-time">
            {formatCardTimestamp(post, nowMs)}
          </span>
        </div>

        {post.coverImage && isSafeImageUrl(post.coverImage.url) ? (
          <span className="studio-article-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.coverImage.url} alt="" />
          </span>
        ) : null}
      </button>

      <div className="studio-popover-anchor studio-article-card-menu">
        <button
          type="button"
          className="studio-icon-btn studio-row-more-btn"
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
          <div className="studio-popover studio-popover-right" role="menu">
            <button
              type="button"
              className="studio-popover-item"
              role="menuitem"
              onClick={onPreview}
            >
              Preview
            </button>
            <button
              type="button"
              className="studio-popover-item"
              role="menuitem"
              onClick={onOpen}
            >
              Edit
            </button>
            <div className="studio-popover-divider" />
            <button
              type="button"
              className="studio-popover-item is-danger"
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
    <div className="studio-popover-anchor">
      <button
        type="button"
        className="studio-filter-btn"
        onClick={onToggle}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span>{filter === "drafts" ? "Drafts" : "Published"}</span>
        <ChevronDownIcon size={14} />
      </button>

      {open ? (
        <div className="studio-popover studio-popover-right" role="menu">
          <button
            type="button"
            className="studio-popover-item studio-popover-check-item"
            role="menuitemradio"
            aria-checked={filter === "drafts"}
            onClick={() => onSelect("drafts")}
          >
            <span>Drafts ({draftCount})</span>
            {filter === "drafts" ? <CheckIcon size={14} /> : null}
          </button>
          <button
            type="button"
            className="studio-popover-item studio-popover-check-item"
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
  onNewEntry,
  onOpenPost,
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

  useEffect(() => {
    if (!filterMenuOpen && !rowMenuId) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setFilterMenuOpen(false);
        setRowMenuId(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFilterMenuOpen(false);
        setRowMenuId(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [filterMenuOpen, rowMenuId]);

  const draftPosts = posts.filter((post) => !isPostPublished(post));
  const publishedPosts = posts.filter((post) => isPostPublished(post));
  const visiblePosts = filter === "drafts" ? draftPosts : publishedPosts;

  return (
    <div className="studio-articles-page" ref={containerRef}>
      <header className="studio-topbar studio-articles-topbar">
        <div className="studio-topbar-left">
          <button
            type="button"
            className="studio-icon-btn studio-tooltip-btn"
            onClick={onLogout}
            aria-label="Sign out"
            data-tooltip="Sign out"
          >
            <SignOutIcon size={16} />
          </button>
        </div>

        <h1 className="studio-sidebar-title studio-articles-heading">Articles</h1>

        <div className="studio-topbar-right">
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

          <button
            type="button"
            className="studio-pill-primary studio-write-btn"
            onClick={onNewEntry}
          >
            <ComposeIcon size={14} />
            <span>Write</span>
          </button>
        </div>
      </header>

      <div className="studio-articles-scroll">
        <ul className="studio-article-list studio-article-list-centered">
          {visiblePosts.length === 0 ? (
            <li className="studio-empty-list">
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
                  onOpenPost(post);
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

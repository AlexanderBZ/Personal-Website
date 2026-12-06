"use client";

import type { WritingPost } from "@/lib/format";

interface FreewriteSidebarProps {
  posts: WritingPost[];
  selectedPostId: string | null;
  onNewEntry: () => void;
  onSelectPost: (post: WritingPost) => void;
  onDeletePost: (id: string) => void;
}

export function FreewriteSidebar({
  posts,
  selectedPostId,
  onNewEntry,
  onSelectPost,
  onDeletePost,
}: FreewriteSidebarProps) {
  return (
    <aside className="freewrite-sidebar" aria-label="Post history">
      <div className="freewrite-sidebar-header">
        <h2>Posts ({posts.length})</h2>
        <button
          type="button"
          onClick={onNewEntry}
          className="freewrite-nav-btn"
        >
          + New
        </button>
      </div>
      <ul className="freewrite-history-list">
        {posts.map((post) => {
          const isSelected = post.id === selectedPostId;
          return (
            <li key={post.id} data-selected={isSelected}>
              <button
                type="button"
                onClick={() => {
                  if (!isSelected) {
                    onSelectPost(post);
                  }
                }}
                className="freewrite-history-item"
              >
                <span className="freewrite-history-title">{post.title}</span>
                <span className="freewrite-history-date">
                  {post.date}
                  {post.status === "draft" ? " · Draft" : ""}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onDeletePost(post.id)}
                aria-label={`Delete ${post.title}`}
                className="freewrite-delete-btn"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

"use client";

import { slugify } from "@/lib/format";

interface FreewriteMetaDrawerProps {
  title: string;
  slug: string;
  date: string;
  summary: string;
  onSlugChange: (value: string) => void;
  onDateChange: (value: string) => void;
  onSummaryChange: (value: string) => void;
}

export function FreewriteMetaDrawer({
  title,
  slug,
  date,
  summary,
  onSlugChange,
  onDateChange,
  onSummaryChange,
}: FreewriteMetaDrawerProps) {
  return (
    <section className="freewrite-meta-drawer" aria-label="Post metadata">
      <div className="freewrite-meta-grid">
        <label className="freewrite-meta-field">
          <span>URL Slug</span>
          <input
            type="text"
            value={slug}
            onChange={(e) => onSlugChange(e.target.value)}
            placeholder={slugify(title || "post-slug")}
          />
        </label>
        <label className="freewrite-meta-field">
          <span>Date (YYYY-MM-DD)</span>
          <input
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
          />
        </label>
      </div>
      <label className="freewrite-meta-field">
        <span>Summary (for SEO & OpenGraph)</span>
        <input
          type="text"
          value={summary}
          onChange={(e) => onSummaryChange(e.target.value)}
          placeholder="Defaults to first paragraph if left blank..."
        />
      </label>
      <p className="freewrite-meta-hint">
        Tip: Separate paragraphs with a blank line. Start a line with{" "}
        <code>## Section Name</code> to create a section divider + Table of
        Contents heading. Drafts auto-save as you write; edits to live posts
        stay local until you click Update (or press <code>⌘S</code>).
      </p>
    </section>
  );
}

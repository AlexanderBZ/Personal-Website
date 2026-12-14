"use client";

import { useEffect, useState } from "react";
import type { PostSection } from "@/lib/format";
import { captureClientEvent } from "@/lib/posthog-client";

interface PostTocProps {
  /** Section headings for the table of contents. */
  items: PostSection[];
}

/**
 * Sticky table of contents for writing pages that highlights the section in view,
 * defaulting to the first heading on load and snapping to the final heading at the
 * bottom of the page.
 */
export default function PostToc({ items }: PostTocProps) {
  const [activeId, setActiveId] = useState<string | null>(
    () => items[0]?.id ?? null,
  );

  useEffect(() => {
    if (items.length === 0) return;

    let frameId: number | null = null;

    const updateScrollState = () => {
      frameId = null;

      const atBottom =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 24;

      if (atBottom) {
        setActiveId(items[items.length - 1]?.id ?? null);
        return;
      }

      let current: string = items[0].id;
      for (const { id } of items) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 140) current = id;
      }
      setActiveId(current);
    };

    const onScroll = () => {
      if (frameId === null) {
        frameId = window.requestAnimationFrame(updateScrollState);
      }
    };

    updateScrollState();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [items]);

  if (items.length === 0) return null;

  return (
    <nav className="post-toc" aria-label="Table of contents">
      <div className="post-toc-label">On this page</div>
      <ul>
        {items.map((item) => (
          <li key={item.id} data-active={activeId === item.id}>
            <a
              href={`#${item.id}`}
              aria-current={activeId === item.id ? "location" : undefined}
              onClick={() =>
                captureClientEvent("toc_section_clicked", {
                  section_id: item.id,
                  section_label: item.label,
                })
              }
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

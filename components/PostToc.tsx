"use client";

import { useEffect, useRef, useState } from "react";
import type { PostSection } from "@/lib/format";
import { captureClientEvent } from "@/lib/posthog-client";

interface PostTocProps {
  /** Section headings for the table of contents. */
  items: PostSection[];
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let parent = el?.parentElement ?? null;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const { overflowY } = window.getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

function findHeadingElement(
  id: string,
  scrollContainer: HTMLElement | null,
): HTMLElement | null {
  if (scrollContainer) {
    const headings = scrollContainer.querySelectorAll<HTMLElement>("[id]");
    for (const heading of headings) {
      if (heading.id === id) return heading;
    }
  }
  return document.getElementById(id);
}

/**
 * Sticky table of contents for writing pages that highlights the section in view,
 * defaulting to the first heading on load and snapping to the final heading at the
 * bottom of the page.
 */
export default function PostToc({ items }: PostTocProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const [activeId, setActiveId] = useState<string | null>(
    () => items[0]?.id ?? null,
  );

  useEffect(() => {
    if (items.length === 0) return;

    const scrollContainer = findScrollContainer(navRef.current);
    let frameId: number | null = null;

    const updateScrollState = () => {
      frameId = null;

      const isAtBottom = scrollContainer
        ? scrollContainer.scrollHeight > scrollContainer.clientHeight + 24 &&
          scrollContainer.scrollTop + scrollContainer.clientHeight >=
            scrollContainer.scrollHeight - 24
        : document.documentElement.scrollHeight > window.innerHeight + 24 &&
          window.scrollY + window.innerHeight >=
            document.documentElement.scrollHeight - 24;

      if (isAtBottom) {
        setActiveId(items[items.length - 1]?.id ?? null);
        return;
      }

      const threshold =
        (scrollContainer ? scrollContainer.getBoundingClientRect().top : 0) + 140;

      let current: string = items[0].id;
      for (const { id } of items) {
        const el = findHeadingElement(id, scrollContainer);
        if (el && el.getBoundingClientRect().top < threshold) current = id;
      }
      setActiveId(current);
    };

    const onScroll = () => {
      if (frameId === null) {
        frameId = window.requestAnimationFrame(updateScrollState);
      }
    };

    updateScrollState();
    const scrollTarget: EventTarget = scrollContainer ?? window;
    scrollTarget.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      scrollTarget.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [items]);

  if (items.length === 0) return null;

  return (
    <nav ref={navRef} className="text-ds-sm" aria-label="Table of contents">
      <div className="block text-muted-subtle mb-2.5">On this page</div>
      <ul className="grid gap-[0.1875rem] list-none m-0 p-0">
        {items.map((item) => {
          const isActive = activeId === item.id;
          return (
            <li key={item.id} data-active={isActive}>
              <a
                href={`#${item.id}`}
                aria-current={isActive ? "location" : undefined}
                className={`block py-[0.1875rem] pl-3 border-l leading-[1.4] transition-colors duration-200 ease-editorial ${
                  isActive
                    ? "text-ink border-ink"
                    : "text-muted-subtle border-hairline hover:text-muted"
                }`}
                onClick={(event) => {
                  captureClientEvent("toc_section_clicked", {
                    section_id: item.id,
                    section_label: item.label,
                  });
                  const scrollContainer = findScrollContainer(navRef.current);
                  if (scrollContainer) {
                    event.preventDefault();
                    const target = findHeadingElement(item.id, scrollContainer);
                    target?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }
                }}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

interface PostActionsProps {
  title: string;
}

const xIcon = (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <path d="M9.3 6.9 14.5 1h-1.2L8.8 6.1 5.1 1H1l5.4 7.7L1 15h1.2l4.8-5.4 3.8 5.4H15L9.3 6.9Zm-1.7 1.9-.6-.8L2.7 1.9h1.9l3.5 4.9.6.8 4.5 6.4h-1.9l-3.7-5.2Z" />
  </svg>
);

const linkIcon = (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.3"
    aria-hidden="true"
  >
    <path d="M6.75 9.25a2.75 2.75 0 0 0 3.9 0l2-2a2.76 2.76 0 0 0-3.9-3.9l-.6.6" />
    <path d="M9.25 6.75a2.75 2.75 0 0 0-3.9 0l-2 2a2.76 2.76 0 0 0 3.9 3.9l.6-.6" />
  </svg>
);

/**
 * End-of-post Share on X and Copy link pill buttons with toast confirmation.
 */
export default function PostActions({ title }: PostActionsProps) {
  const [toast, setToast] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  function handleShareX() {
    const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
      `${title} — @hey_zwerner`,
    )}&url=${encodeURIComponent(window.location.href)}`;
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // Clipboard unavailable in insecure contexts.
    }
    setToast("Link copied");
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToast(null), 1600);
  }

  const actionBtnClass =
    "inline-flex items-center gap-2 h-[2.125rem] px-3 rounded-[0.625rem] text-ds-ui font-medium text-ink shadow-hairline transition-[background-color,transform] duration-200 ease-editorial hover:bg-hover active:scale-[0.97] [&_svg]:w-3.5 [&_svg]:h-3.5 [&_svg]:text-muted";

  return (
    <div>
      <div className="flex flex-wrap gap-2 mt-12">
        <button type="button" className={actionBtnClass} onClick={handleShareX}>
          {xIcon}
          Share on X
        </button>
        <button
          type="button"
          className={actionBtnClass}
          onClick={handleCopyLink}
        >
          {linkIcon}
          Copy link
        </button>
      </div>
      <div
        className={`fixed left-1/2 bottom-6 z-40 px-3.5 py-2 rounded-[0.625rem] text-ds-sm bg-ink text-paper pointer-events-none transition-[opacity,transform] duration-300 ease-editorial -translate-x-1/2 ${
          toast ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
        role="status"
        aria-live="polite"
        data-show={toast ? "true" : undefined}
      >
        {toast}
      </div>
    </div>
  );
}

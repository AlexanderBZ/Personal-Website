"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import PostBackLink from "@/components/PostBackLink";
import ThemeToggle from "@/components/ThemeToggle";
import { getPreviousPath } from "@/lib/navigation";

interface SiteHeaderProps {
  backHref?: string;
  backLabel?: string;
  /** Enables the copy-link icon button and `Esc` back shortcut on post pages. */
  isPost?: boolean;
}

const linkIcon = (
  <svg
    className="icon-link"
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

const checkIcon = (
  <svg
    className="icon-check"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    aria-hidden="true"
  >
    <path d="M3.5 8.5 6.5 11.5 12.5 5" />
  </svg>
);

/**
 * Top bar for subpages (`/writing`, `/portfolio`, `/writing/[id]`, 404).
 * On post pages, also renders the copy-link icon button and `Esc` keyboard shortcut
 * back to the parent index.
 */
export default function SiteHeader({
  backHref = "/",
  backLabel = "Index",
  isPost = false,
}: SiteHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const copyTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isPost) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      const cameFromHome = backHref !== "/" && getPreviousPath(pathname) === "/";
      router.push(cameFromHome ? "/" : backHref);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPost, backHref, pathname, router]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // Clipboard unavailable in insecure contexts.
    }
    setCopied(true);
    setToast("Link copied");
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 1600);
  }

  return (
    <>
      <header className="site-header">
        <div className="site-header-inner">
          <PostBackLink href={backHref} label={backLabel} />
          <div className="site-header-actions">
            {isPost ? (
              <button
                type="button"
                className="icon-btn"
                data-done={copied ? "true" : undefined}
                aria-label="Copy link"
                onClick={handleCopyLink}
              >
                <span className="swap a">{linkIcon}</span>
                <span className="swap b">{checkIcon}</span>
                <span className="tip">Copy link</span>
              </button>
            ) : null}
            <ThemeToggle />
          </div>
        </div>
      </header>
      {isPost ? (
        <div
          className="site-toast"
          role="status"
          aria-live="polite"
          data-show={toast ? "true" : undefined}
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}

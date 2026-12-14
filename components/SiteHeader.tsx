"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import PostBackLink from "@/components/PostBackLink";
import ThemeToggle from "@/components/ThemeToggle";
import { getPreviousPath } from "@/lib/navigation";

interface SiteHeaderProps {
  backHref?: string;
  backLabel?: string;
  /** Enables the `Esc` keyboard shortcut back to the parent index on post pages. */
  isPost?: boolean;
}

/**
 * Top bar for subpages (`/writing`, `/portfolio`, `/writing/[id]`, 404).
 * On post pages, also enables the `Esc` keyboard shortcut back to the parent index.
 */
export default function SiteHeader({
  backHref = "/",
  backLabel = "Index",
  isPost = false,
}: SiteHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();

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

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <PostBackLink href={backHref} label={backLabel} />
        <div className="site-header-actions">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

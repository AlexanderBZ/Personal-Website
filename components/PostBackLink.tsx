"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getPreviousPath } from "@/lib/navigation";

interface PostBackLinkProps {
  /** Default destination (also rendered on SSR for crawlers and direct visitors). */
  href: string;
  /** Default label (also rendered on SSR). */
  label: string;
}

const backArrowIcon = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path d="M10 3.5 5.5 8l4.5 4.5" />
  </svg>
);

/**
 * Renders the subpage top-bar back link inside `SiteHeader`. On SSR and direct
 * visits it uses `href`/`label` (e.g. `← Writing`). When the reader navigated
 * here client-side from `/`, it points back to `/` (`← Index`) instead.
 */
export default function PostBackLink({ href, label }: PostBackLinkProps) {
  const pathname = usePathname();
  const cameFromHome = href !== "/" && getPreviousPath(pathname) === "/";
  const resolvedHref = cameFromHome ? "/" : href;
  const resolvedLabel = cameFromHome ? "Index" : label;

  return (
    <Link
      className="post-back inline-flex items-center gap-1.5 text-ds-ui text-muted py-1.5 pr-2.5 pl-2 -ml-2 rounded-lg transition-colors duration-200 ease-editorial hover:text-ink hover:bg-hover [&_svg]:w-3.5 [&_svg]:h-3.5"
      href={resolvedHref}
    >
      {backArrowIcon}
      {resolvedLabel}
    </Link>
  );
}

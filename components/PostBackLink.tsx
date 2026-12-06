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
    viewBox="0 0 14 14"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M5.5 4L1.5 8M1.5 8L5.5 12M1.5 8H10C11.3807 8 12.5 6.88071 12.5 5.5V5.5C12.5 4.11929 11.3807 3 10 3H8.5"
      stroke="currentColor"
    />
  </svg>
);

/**
 * Renders the left-aside back link. On SSR and direct visits it uses `href`/`label`
 * (e.g. `← Writing`). When the reader navigated here client-side from `/`, it
 * points back to `/` (`← Index`) instead.
 */
export default function PostBackLink({ href, label }: PostBackLinkProps) {
  const pathname = usePathname();
  const cameFromHome = href !== "/" && getPreviousPath(pathname) === "/";
  const resolvedHref = cameFromHome ? "/" : href;
  const resolvedLabel = cameFromHome ? "Index" : label;

  return (
    <Link
      className="post-back"
      href={resolvedHref}
      aria-label={`Back to ${resolvedLabel}`}
    >
      {backArrowIcon}
      {resolvedLabel}
    </Link>
  );
}

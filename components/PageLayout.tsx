import type { ReactNode } from "react";
import PostAside from "@/components/PostAside";
import SiteHeader from "@/components/SiteHeader";
import type { PostSection } from "@/lib/format";

interface PageLayoutProps {
  title: string;
  /** Optional element rendered above `<h1>` (e.g. date on post pages). */
  preTitle?: ReactNode;
  /** Optional subtitle or byline element rendered inside `<header>` below `<h1>`. */
  meta?: ReactNode;
  /** Optional Table of Contents section items for the left aside. */
  tocItems?: PostSection[];
  /** Custom back link destination (defaults to `"/"`). */
  backHref?: string;
  /** Custom back link label (defaults to `"Index"`). */
  backLabel?: string;
  /** Enables blog-post typography, reading progress bar, and header title reveal. */
  isPost?: boolean;
  /** Article body content rendered inside `<article>`. */
  children?: ReactNode;
  /** Additional sections rendered below `<article>` (e.g., `<SectionList />`, `<SubscribeForm />`). */
  after?: ReactNode;
}

/**
 * Shared layout shell for subpages (`/writing`, `/portfolio`, `/writing/[id]`, 404).
 * Renders the sticky `<SiteHeader />`, optional left-margin `<PostAside />` TOC,
 * the `<article>` header/body, and trailing sections.
 */
export default function PageLayout({
  title,
  preTitle,
  meta,
  tocItems,
  backHref,
  backLabel,
  isPost = false,
  children,
  after,
}: PageLayoutProps) {
  return (
    <div>
      <SiteHeader
        backHref={backHref}
        backLabel={backLabel}
        isPost={isPost}
      />
      <PostAside items={tocItems} />
      <article className={isPost ? "article article-post" : "article"}>
        <header>
          {preTitle}
          <h1>{title}</h1>
          {meta}
        </header>
        {children}
      </article>
      {after}
    </div>
  );
}

import PostBackLink from "@/components/PostBackLink";
import PostToc from "@/components/PostToc";
import type { PostSection } from "@/lib/format";

interface PostAsideProps {
  /** Where the back button goes, defaults to "/" */
  backHref?: string;
  /** Text next to the back arrow, defaults to "Index" */
  backLabel?: string;
  /** Post title, shown at the top of the table of contents once scrolled. */
  title?: string;
  /** Section headings for the table of contents. Hidden when empty. */
  items?: PostSection[];
}

const EMPTY_TOC_ITEMS: PostSection[] = [];

/**
 * Left-hand aside for subpages and writing pages: a back link (adapts to `Index`
 * when navigated from `/`) and, when section items are provided, the sticky TOC.
 */
export default function PostAside({
  backHref = "/",
  backLabel = "Index",
  title,
  items = EMPTY_TOC_ITEMS,
}: PostAsideProps) {
  return (
    <aside className="post-aside" data-ready="true">
      <PostBackLink href={backHref} label={backLabel} />

      {items.length > 0 ? <PostToc title={title} items={items} /> : null}
    </aside>
  );
}

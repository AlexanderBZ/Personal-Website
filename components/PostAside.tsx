import PostBackLink from "@/components/PostBackLink";
import PostToc, { type TocItem } from "@/components/PostToc";

export type { TocItem };

interface PostAsideProps {
  /** Where the back button goes, defaults to "/" */
  backHref?: string;
  /** Text next to the back arrow, defaults to "Index" */
  backLabel?: string;
  /** Post title, shown at the top of the table of contents once scrolled. */
  title?: string;
  /** Section headings for the table of contents. Hidden when empty. */
  items?: TocItem[];
}

const EMPTY_TOC_ITEMS: TocItem[] = [];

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
    <aside
      className="post-aside"
      aria-label="Page navigation"
      data-ready="true"
    >
      <PostBackLink href={backHref} label={backLabel} />

      {items.length > 0 ? <PostToc title={title} items={items} /> : null}
    </aside>
  );
}

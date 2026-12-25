import PostToc from "@/components/PostToc";
import type { PostSection } from "@/lib/format";

interface PostAsideProps {
  /** Section headings for the table of contents. Hidden when empty. */
  items?: PostSection[];
}

const EMPTY_TOC_ITEMS: PostSection[] = [];

/**
 * Left-margin aside for long-form writing pages rendering the sticky TOC.
 */
export default function PostAside({ items = EMPTY_TOC_ITEMS }: PostAsideProps) {
  if (items.length === 0) return null;

  return (
    <aside className="post-aside hidden toc:block fixed top-[6.25rem] left-[max(1.5rem,calc(50%-var(--w)/2-13.75rem))] w-[11.5rem]">
      <PostToc items={items} />
    </aside>
  );
}

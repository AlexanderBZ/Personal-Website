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
    <aside className="post-aside">
      <PostToc items={items} />
    </aside>
  );
}

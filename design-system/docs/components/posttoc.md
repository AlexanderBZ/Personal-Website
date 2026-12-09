# PostToc

> Scroll-tracking sticky table of contents for long-form writing pages.

- **Import**: `import PostToc from "@/components/PostToc";`
- **Source**: `components/PostToc.tsx`

## Usage

Rendered automatically by `PostAside` / `PageLayout` when `tocItems` is non-empty. Tracks `.section-heading` `h2[id]` anchors.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | No | Post title, shown at the top of the table of contents once scrolled. |
| `items` | `PostSection[]` | Yes | Section headings for the table of contents. |

## Do

- Ensure every `PostSection` `id` matches a rendered `<h2 id={...}>` in the article body.

## Don't

- Do not render `PostToc` directly on pages using `PageLayout` — pass `tocTitle` and `tocItems` to `PageLayout`.

## Example

```tsx
import PostToc from "@/components/PostToc";

export function TocExample() {
  return (
    <PostToc
      title="Essay Title"
      items={[{ id: "intro", label: "Introduction" }]}
    />
  );
}
```

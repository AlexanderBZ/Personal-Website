# PostAside

> Fixed left-margin aside rendering the sticky `PostToc` on long-form writing pages.

- **Import**: `import PostAside from "@/components/PostAside";`
- **Source**: `components/PostAside.tsx`

## Usage

Automatically rendered by `PageLayout` when `tocItems` is non-empty (returns `null` when empty). Only use directly if building a custom layout outside `PageLayout`.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `PostSection[]` | No | Section headings for the table of contents. Hidden when empty. |

## Do

- Prefer passing `tocItems` to `PageLayout` instead of rendering `PostAside` directly.

## Don't

- Do not render `PostAside` inside a page that already uses `PageLayout`.

## Example

```tsx
import PostAside from "@/components/PostAside";

export function CustomAside() {
  return <PostAside items={[{ id: "intro", label: "Introduction" }]} />;
}
```

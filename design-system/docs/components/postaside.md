# PostAside

> Fixed left-hand aside containing `PostBackLink` and an optional sticky `PostToc`.

- **Import**: `import PostAside from "@/components/PostAside";`
- **Source**: `components/PostAside.tsx`

## Usage

Automatically rendered by `PageLayout`. Only use directly if building a custom layout outside `PageLayout`.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `items` | `PostSection[]` | No | Section headings for the table of contents. Hidden when empty. |

## Do

- Prefer passing `backHref`, `backLabel`, `tocTitle`, and `tocItems` to `PageLayout` instead of rendering `PostAside` directly.

## Don't

- Do not render `PostAside` inside a page that already uses `PageLayout`.

## Example

```tsx
import PostAside from "@/components/PostAside";

export function CustomAside() {
  return <PostAside backHref="/writing" backLabel="Writing" />;
}
```

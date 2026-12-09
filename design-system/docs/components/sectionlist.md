# SectionList

> Hairline-headed vertical list with left-aligned titles and right-aligned muted metadata or dates.

- **Import**: `import SectionList from "@/components/SectionList";`
- **Source**: `components/SectionList.tsx`
- **Exported types**: `SectionListItem`

## Usage

Use `SectionList` for any structured collection of links or items (writing archive, portfolio investments, reading list, links). Supports internal links, external links (`external: true`), ISO `<time>` metadata (`dateTime`), and non-linked rows.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | Yes | — |
| `titleHref` | `string` | No | Optional internal link for the section heading (e.g. `"/writing"`). |
| `items` | `SectionListItem[]` | Yes | — |

## Do

- Build items matching the `SectionListItem` interface (`id`, `title`, `meta`, optional `dateTime`, `href`, `external`).
- Set `external: true` for off-site URLs so links open safely with `rel="noopener noreferrer"`.
- Pass `dateTime` whenever `meta` is a formatted date so `<time>` is rendered semantically.

## Don't

- Do not build custom card grids or bordered boxes for lists — use `SectionList`.
- Do not pass empty arrays expecting a placeholder — `SectionList` returns `null` when `items` is empty; render an empty-state `<p>` in `PageLayout` `children` instead.

## Example

```tsx
import SectionList, { type SectionListItem } from "@/components/SectionList";

const items: SectionListItem[] = [
  {
    id: "example",
    title: "How to Build",
    meta: "2026",
    href: "https://example.com",
    external: true,
  },
];

export function ReadingSection() {
  return <SectionList title="Reading" items={items} />;
}
```

# SiteHeader

> Sticky frosted 60px top bar for subpages with `PostBackLink`, `ThemeToggle`, and post reading progress.

- **Import**: `import SiteHeader from "@/components/SiteHeader";`
- **Source**: `components/SiteHeader.tsx`

## Usage

Rendered automatically by `PageLayout`. On post pages (`isPost`), adds a 2px reading progress bar, scroll-revealed post title, copy-link button, and `Esc` back shortcut.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `backHref` | `string` | No | — |
| `backLabel` | `string` | No | — |
| `isPost` | `boolean` | No | Enables the `Esc` keyboard shortcut back to the parent index on post pages. |

## Do

- Use `PageLayout` props (`backHref`, `backLabel`, `isPost`, `title`) instead of rendering `SiteHeader` manually.

## Don't

- Do not render `SiteHeader` on the homepage (`/`), which uses `.top-row`.

## Example

```tsx
import SiteHeader from "@/components/SiteHeader";

export function SubpageHeader() {
  return <SiteHeader backHref="/" backLabel="Index" />;
}
```

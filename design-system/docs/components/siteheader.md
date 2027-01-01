# SiteHeader

> Top bar for subpages with `PostBackLink` and `Esc` back shortcut on post pages.

- **Import**: `import SiteHeader from "@/components/SiteHeader";`
- **Source**: `components/SiteHeader.tsx`

## Usage

Rendered automatically by `PageLayout`. Renders `PostBackLink`, and on post pages (`isPost`), enables the `Esc` keyboard shortcut back to the parent index.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `backHref` | `string` | No | — |
| `backLabel` | `string` | No | — |
| `isPost` | `boolean` | No | Enables the `Esc` keyboard shortcut back to the parent index on post pages. |

## Do

- Use `PageLayout` props (`backHref`, `backLabel`, `isPost`) instead of rendering `SiteHeader` manually.

## Don't

- Do not render `SiteHeader` on the homepage (`/`), which uses its own top mark row.

## Example

```tsx
import SiteHeader from "@/components/SiteHeader";

export function SubpageHeader() {
  return <SiteHeader backHref="/" backLabel="Index" />;
}
```

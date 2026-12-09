# SiteFooter

> Minimal site footer with San Francisco local time (`LocalTime`) and an expanding inline subscribe link.

- **Import**: `import SiteFooter from "@/components/SiteFooter";`
- **Source**: `components/SiteFooter.tsx`

## Usage

Render `SiteFooter` at the bottom of index/directory pages (`/` and `/writing`, or new directory pages) inside `PageLayout`'s `after` prop.

## Props

This component takes no props.

## Do

- Use `SiteFooter` on top-level index or directory pages.
- Place `SiteFooter` inside `PageLayout`'s `after` slot on subpages.

## Don't

- Do not render `SiteFooter` on individual essay pages that already end with `<SubscribeForm variant="block" />`.
- Do not recreate a custom `<footer>` with duplicated `LocalTime` or subscribe links.

## Example

```tsx
import SiteFooter from "@/components/SiteFooter";

export function FooterExample() {
  return <SiteFooter />;
}
```

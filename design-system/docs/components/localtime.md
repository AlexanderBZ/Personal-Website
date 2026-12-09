# LocalTime

> Client-rendered San Francisco local time with the Golden Gate Bridge SVG mark.

- **Import**: `import LocalTime from "@/components/LocalTime";`
- **Source**: `components/LocalTime.tsx`

## Usage

Rendered inside `SiteFooter`. Avoids SSR hydration mismatches by formatting time on mount.

## Props

This component takes no props.

## Do

- Use `SiteFooter` when you want the standard site footer with `LocalTime`.

## Don't

- Do not render `new Date()` directly in a Server Component or during initial client render.

## Example

```tsx
import LocalTime from "@/components/LocalTime";

export function TimeBadge() {
  return <LocalTime />;
}
```

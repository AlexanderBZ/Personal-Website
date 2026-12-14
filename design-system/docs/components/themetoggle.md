# ThemeToggle

> Half-circle light/dark theme toggle persisted to `localStorage` (`az-theme`).

- **Import**: `import ThemeToggle from "@/components/ThemeToggle";`
- **Source**: `components/ThemeToggle.tsx`

## Usage

Rendered in the home `.top-row` and inside `SiteHeader` on all subpages.

## Props

This component takes no props.

## Do

- Use `ThemeToggle` whenever a page needs theme switching.

## Don't

- Do not duplicate theme toggle state or `localStorage` keys outside `ThemeToggle`.

## Example

```tsx
import ThemeToggle from "@/components/ThemeToggle";

export function TopBarActions() {
  return <ThemeToggle />;
}
```

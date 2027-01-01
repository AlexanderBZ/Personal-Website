# EmailPrompt

> Homepage contact line (`email`, `LinkedIn`, `GitHub`, and `X`) with a direct `mailto:` link.

- **Import**: `import EmailPrompt from "@/components/EmailPrompt";`
- **Source**: `components/EmailPrompt.tsx`

## Usage

Rendered inside the homepage intro article (`app/page.tsx`).

## Props

This component takes no props.

## Do

- Keep external links using `SITE_CONFIG.links` with `rel="noopener noreferrer"`.
- Keep the `email` link pointing directly to `SITE_CONFIG.links.mailto`.

## Don't

- Do not add `(copy)` clutter or an intermediate dropdown next to the `email` link.

## Example

```tsx
import EmailPrompt from "@/components/EmailPrompt";

export function IntroContact() {
  return <EmailPrompt />;
}
```

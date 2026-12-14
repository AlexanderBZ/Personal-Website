# EmailPrompt

> Homepage contact line (`LinkedIn`, `GitHub`, `X`, or `email`) with an expanding 3-question drawer.

- **Import**: `import EmailPrompt from "@/components/EmailPrompt";`
- **Source**: `components/EmailPrompt.tsx`

## Usage

Rendered inside the homepage intro article (`app/page.tsx`).

## Props

This component takes no props.

## Do

- Keep external links using `SITE_CONFIG.links` with `rel="noopener noreferrer"`.

## Don't

- Do not add `(copy)` clutter next to the `email` trigger.

## Example

```tsx
import EmailPrompt from "@/components/EmailPrompt";

export function IntroContact() {
  return <EmailPrompt />;
}
```

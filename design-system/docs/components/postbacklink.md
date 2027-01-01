# PostBackLink

> Context-aware back link that adapts to `← Index` when the visitor navigated client-side from `/`.

- **Import**: `import PostBackLink from "@/components/PostBackLink";`
- **Source**: `components/PostBackLink.tsx`

## Usage

Rendered inside `SiteHeader` (and therefore `PageLayout`). Preserves SSR defaults for crawlers and direct visits.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `href` | `string` | Yes | Default destination (also rendered on SSR for crawlers and direct visitors). |
| `label` | `string` | Yes | Default label (also rendered on SSR). |

## Do

- Provide a sensible SSR fallback `href` and `label` (e.g. `href="/writing" label="Writing"`).

## Don't

- Do not hardcode a plain `<Link>` back arrow in subpages — use `PageLayout`'s `backHref` and `backLabel` props.

## Example

```tsx
import PostBackLink from "@/components/PostBackLink";

export function BackExample() {
  return <PostBackLink href="/writing" label="Writing" />;
}
```

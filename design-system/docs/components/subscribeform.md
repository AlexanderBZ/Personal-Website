# SubscribeForm

> Newsletter signup UI backed by `POST /api/subscribe` (Resend + BotID) in `block` or `inline` variants.

- **Import**: `import SubscribeForm from "@/components/SubscribeForm";`
- **Source**: `components/SubscribeForm.tsx`

## Usage

Use `variant="block"` at the end of long-form posts or dedicated newsletter pages. Use `variant="inline"` to reveal that same card from a quiet trigger link (as in `SiteFooter`).

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `variant` | `"block" \| "inline"` | No | `block`: end-of-post prompt with a visible email field. `inline`: a quiet text link that reveals the same signup card. |
| `label` | `string` | No | Text for the inline trigger link. |
| `className` | `string` | No | — |

## Do

- Use `variant="block"` in `PageLayout`'s `after` prop on writing/essay pages.
- Use `variant="inline"` with a short `label` when embedding in a compact footer or metadata row.

## Don't

- Do not build a raw `<form>` calling `/api/subscribe` directly — reuse `SubscribeForm` so validation, ARIA states, and error handling stay consistent.
- Do not render two `SubscribeForm` instances on the same page unless intentionally distinct.

## Example

```tsx
import SubscribeForm from "@/components/SubscribeForm";

export function PostSubscribe() {
  return <SubscribeForm variant="block" />;
}
```

# PostActions

> End-of-post `Share on X` and `Copy link` pill buttons with toast confirmation.

- **Import**: `import PostActions from "@/components/PostActions";`
- **Source**: `components/PostActions.tsx`

## Usage

Rendered inside `PageLayout`'s `after` prop on `/writing/[id]` above `<SubscribeForm variant="block" />`.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | Yes | — |

## Do

- Pass the essay `title` prop so the X share intent pre-fills the essay title and `@hey_zwerner`.

## Don't

- Do not render `PostActions` on index or portfolio pages.

## Example

```tsx
import PostActions from "@/components/PostActions";

export function EndOfPost() {
  return <PostActions title="Labs Don't Eat Everything" />;
}
```

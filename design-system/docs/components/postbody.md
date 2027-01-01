# PostBody

> Canonical TipTap JSON article renderer for `/writing/[id]` and studio previews.

- **Import**: `import PostBody from "@/components/PostBody";`
- **Source**: `components/PostBody.tsx`

## Usage

Render inside `PageLayout` `children` on `/writing/[id]` (and inside studio preview modals) to display cover images, headings with anchor links, prose, inline code, quotes, lists, images, code blocks, and dividers.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `doc` | `TiptapDoc` | Yes | Canonical TipTap JSON document to render. |
| `coverImage` | `CoverImage \| null` | No | Optional cover image displayed above the article body. |
| `omitHeadingIds` | `boolean` | No | Suppress heading `id` attributes and anchor links (e.g., hidden print views). |

## Do

- Pass the canonical `TiptapDoc` from `getPostTiptapDoc(post)` and optional `coverImage`.
- Set `omitHeadingIds` when rendering a duplicate/hidden print copy so heading IDs stay unique on the page.

## Don't

- Do not render raw HTML with `dangerouslySetInnerHTML` for post bodies — always use `PostBody` so URLs and marks stay sanitized.

## Example

```tsx
import PostBody from "@/components/PostBody";

export function ArticleContent({ doc, coverImage }) {
  return <PostBody doc={doc} coverImage={coverImage} />;
}
```

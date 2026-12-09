# PageLayout

> Shared layout shell for all public subpages (/writing, /writing/[id], /portfolio, 404, error).

- **Import**: `import PageLayout from "@/components/PageLayout";`
- **Source**: `components/PageLayout.tsx`

## Usage

Wrap every public subpage (everything except `/` and `/studio`) in `PageLayout`. It renders the left-hand `PostAside` back navigation and optional sticky TOC, the `<article className="article">` header (`<h1>` + optional `meta`) and body (`children`), and trailing sections (`after`).

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | Yes | — |
| `meta` | `ReactNode` | No | Optional subtitle/date element rendered inside the `<header>` below `<h1>`. |
| `tocTitle` | `string` | No | Optional Table of Contents heading title (typically `title` for long-form posts). |
| `tocItems` | `PostSection[]` | No | Optional Table of Contents section items for the left aside. |
| `backHref` | `string` | No | Custom back link destination (defaults to `"/""`). |
| `backLabel` | `string` | No | Custom back link label (defaults to `"Index"`). |
| `children` | `ReactNode` | No | Article body content rendered inside `<article className="article">`. |
| `after` | `ReactNode` | No | Additional sections rendered below `<article>` (e.g., `<SectionList />`). |

## Do

- Use `PageLayout` as the top-level wrapper for every new public subpage.
- Pair every public page with `createPageMetadata()` from `@/lib/site`.
- Place trailing `<SectionList />`, `<SubscribeForm variant="block" />`, or `<SiteFooter />` in the `after` prop.
- Pass `tocTitle` and `tocItems` on long-form essay pages so readers get the sticky left TOC.

## Don't

- Do not render a second `<h1>` inside `children` — `PageLayout` renders `<h1>{title}</h1>`.
- Do not wrap `PageLayout` in `.site-container` — `app/layout.tsx` already provides it.
- Do not render `<PostAside />` manually when using `PageLayout`.

## Example

```tsx
import PageLayout from "@/components/PageLayout";
import SectionList from "@/components/SectionList";
import SiteFooter from "@/components/SiteFooter";

export default function ExamplePage() {
  return (
    <PageLayout
      title="Reading List"
      meta={<span className="article-meta">Updated 2026</span>}
      after={
        <>
          <SectionList title="Books" items={items} />
          <SiteFooter />
        </>
      }
    >
      <p>Books I return to often.</p>
    </PageLayout>
  );
}
```

# PageLayout

> Shared layout shell for all public subpages (/writing, /writing/[id], /portfolio, 404, error).

- **Import**: `import PageLayout from "@/components/PageLayout";`
- **Source**: `components/PageLayout.tsx`

## Usage

Wrap every public subpage (everything except `/` and `/studio`) in `PageLayout`. It renders the top `SiteHeader` back navigation, the optional left-margin `PostAside` sticky TOC, the `<article className="article">` header (`<h1>` + optional `preTitle`/`meta`) and body (`children`), and trailing sections (`after`).

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `title` | `string` | Yes | — |
| `preTitle` | `ReactNode` | No | Optional element rendered above `<h1>` (e.g. date on post pages). |
| `meta` | `ReactNode` | No | Optional subtitle or byline element rendered inside `<header>` below `<h1>`. |
| `tocItems` | `PostSection[]` | No | Optional Table of Contents section items for the left aside. |
| `backHref` | `string` | No | Custom back link destination (defaults to `"/"`). |
| `backLabel` | `string` | No | Custom back link label (defaults to `"Index"`). |
| `isPost` | `boolean` | No | Enables blog-post typography and the `Esc` back shortcut in `SiteHeader`. |
| `children` | `ReactNode` | No | Article body content rendered inside `<article>`. |
| `after` | `ReactNode` | No | Additional sections rendered below `<article>` (e.g., `<SectionList />`, `<SubscribeForm />`). |

## Do

- Use `PageLayout` as the top-level wrapper for every new public subpage.
- Pair every public page with `createPageMetadata()` from `@/lib/site`.
- Place trailing `<SectionList />`, `<SubscribeForm variant="block" />`, or `<SiteFooter />` in the `after` prop.
- Pass `tocItems` on long-form essay pages so readers get the sticky left TOC.

## Don't

- Do not render a second `<h1>` inside `children` — `PageLayout` renders `<h1>{title}</h1>`.
- Do not wrap `PageLayout` in `.site-container` — `app/layout.tsx` already provides it.
- Do not render `<SiteHeader />` or `<PostAside />` manually when using `PageLayout`.

## Example

```tsx
import PageLayout from "@/components/PageLayout";
import SectionList from "@/components/SectionList";
import SiteFooter from "@/components/SiteFooter";

export default function ExamplePage() {
  return (
    <PageLayout
      title="Reading List"
      meta={<p className="text-ds-base text-muted">Updated 2026</p>}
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

---
name: review-ui
description: Review public UI changes against the alexanderzwerner.com design system rules and conventions.
---

# Review UI

Use this skill when auditing or reviewing changes to `app/` or `components/`.

## 1. Run deterministic checks first

```bash
npm run ds -- check
npm run lint && npm run knip && npm test
```

If `ds check` reports any violations, flag them immediately with file, line, and rule ID.

## 2. Semantic & intent checklist

Static checks catch raw colors, arbitrary pixel classes, bad imports, and missing `PageLayout`/`createPageMetadata`. Also verify these design intent rules by reading the diff:

1. **Single `<h1>`**: `PageLayout` already renders `<h1>{title}</h1>`. No duplicate `<h1>` inside `children`.
2. **Right component for the job**:
   - Lists of items/links use `SectionList` (not custom card grids or manual `<ul>` flex rows).
   - Newsletter signup uses `SubscribeForm` (`variant="block"` at the end of essays/newsletter pages; `variant="inline"` in compact footers).
   - Homepage/directory pages can end with `SiteFooter`; essay pages end with `<PostActions />` + `<SubscribeForm variant="block" />` (not `SiteFooter`).
   - Inline links inside `.article` paragraphs use `className="basic-link"`.
3. **External links**: Every off-site `<a target="_blank">` includes `rel="noopener noreferrer"`, and `SectionListItem` external links set `external: true`.
4. **Dates & time**: Use `<time dateTime={iso}>` (or `SectionListItem.dateTime`) for dates; never call `new Date()` in SSR or initial client render.
5. **Docs freshness**: If component props or `:root` tokens changed, confirm `design-system/docs/` was regenerated via `npm run ds -- generate`.

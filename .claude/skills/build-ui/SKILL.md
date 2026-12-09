---
name: build-ui
description: Build or modify public UI pages and components using the alexanderzwerner.com design system.
---

# Build UI

Use this skill whenever creating or editing public pages or components in `app/` or `components/`.

## 1. Look up before writing

Match your task to the right command first so you load only the docs you need:

| Task | Run this command |
| --- | --- |
| Creating a new public subpage (`/about`, `/books`, `/links`, etc.) | `npm run ds -- docs get PageLayout` |
| Listing links, essays, books, or investments | `npm run ds -- docs get SectionList` |
| Adding an email newsletter signup | `npm run ds -- docs get SubscribeForm` |
| Adding the site footer (time + inline subscribe) | `npm run ds -- docs get SiteFooter` |
| Adding inline underlined links or inline action buttons | `npm run ds -- docs get basic-link` |
| Adding long-form section dividers + TOC anchors | `npm run ds -- docs get section-heading` |
| Choosing colors or typography tokens | `npm run ds -- tokens list` |
| Checking what exists (and what does not) | `npm run ds -- exports` |
| Searching by concept (e.g. `footer`, `hairline`, `time`) | `npm run ds -- docs search <query>` |

## 2. Optional starter scaffolding

To start from compliant boilerplate:

```bash
npm run ds -- add page app/example/page.tsx --title "Example"
npm run ds -- add section components/ExampleSection.tsx --title "Example"
```

## 3. Core layout conventions

- `app/layout.tsx` already renders `<div className="site-container"><main>{children}</main></div>` and imports `./globals.css`. Never duplicate either.
- Every public subpage wraps its content in `<PageLayout title="...">` and exports `metadata = createPageMetadata({ title, description, path })` from `@/lib/site`.
- Inside `<PageLayout>`, write plain semantic `<p>` paragraphs as `children`. Put trailing `<SectionList />`, `<SubscribeForm variant="block" />`, or `<SiteFooter />` in the `after` prop.
- Do not invent `<Box>`, `<Flex>`, `<Grid>`, `<Stack>`, `<Card>`, `<Button>`, or `<TextField>` components.
- Never write raw hex/rgb colors in inline `style` or arbitrary Tailwind color/pixel classes (`text-[#111]`, `p-[16px]`).

## 4. Verify (generate -> check -> fix)

After every edit:

```bash
npm run ds -- check <edited-file>
```

Before finishing:

```bash
npm run ds -- check
npm run lint && npm run knip && npm test
```

If you changed a component's props or `app/globals.css` tokens, regenerate the machine-readable docs:

```bash
npm run ds -- generate
```

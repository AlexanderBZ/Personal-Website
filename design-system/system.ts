/**
 * Single source of truth for the alexanderzwerner.com design system.
 *
 * Generated docs (`design-system/docs/*`), the `ds` CLI, static checks,
 * and harness tests all read from this file alongside the real component
 * TypeScript definitions (`components/*.tsx`) and CSS tokens (`app/globals.css`).
 */

export interface ComponentSpec {
  /** Exported React component name. */
  name: string;
  /** Repo-relative path to the component source file. */
  sourcePath: string;
  /** Import path consumers use. */
  importPath: string;
  /** One-line summary shown in llms.txt and search results. */
  summary: string;
  /** When to use this component. */
  usage: string;
  /** Concrete do guidelines. */
  dos: string[];
  /** Concrete don't guidelines. */
  donts: string[];
  /** Minimal copy-pasteable TSX example. */
  example: string;
  /** Additional named types exported alongside the default component. */
  exportedTypes?: string[];
}

export interface CssPrimitiveSpec {
  /** CSS selector / class name. */
  className: string;
  /** One-line description. */
  summary: string;
  /** Usage guidance. */
  usage: string;
  /** Minimal JSX example. */
  example: string;
}

export interface TokenMeta {
  /** CSS custom property name, e.g. `--body-color`. */
  name: string;
  /** Token category for grouping in docs and CLI output. */
  category: "color" | "typography" | "other";
  /** Human/agent-readable description of when to use this token. */
  usage: string;
}

export interface NotExportedEntry {
  /** Component name agents commonly hallucinate from MUI/Chakra/Tailwind kits. */
  name: string;
  /** Real component or CSS primitive to use instead (must exist in this system). */
  replacement: string;
  /** Short explanation printed by `ds docs get <Name>` and `llms.txt`. */
  reason: string;
}

export const DESIGN_SYSTEM_NAME = "alexanderzwerner.com Design System";

export const DESIGN_SYSTEM_SUMMARY =
  "Minimalist editorial React & CSS design system modeled after benji.org. Built on semantic HTML, CSS custom properties in app/globals.css, and a small set of layout/content components in components/. Only the exports and CSS primitives listed here exist.";

export const TOKENS_CSS_PATH = "app/globals.css";
export const ROOT_LAYOUT_PATH = "app/layout.tsx";
export const DOCS_DIR = "design-system/docs";

/**
 * Scope configuration for `ds check`.
 * Public UI lives in `app/` and `components/`. Internal studio editor files
 * and Satori OG image routes (which require inline styles) are excluded.
 */
export const CHECK_CONFIG = {
  includeDirs: ["app", "components"],
  excludePatterns: [
    "app/studio/",
    "app/api/",
    "app/ingest/",
    "app/llms.txt/",
    "app/robots.ts",
    "app/sitemap.ts",
    "app/global-error.tsx",
    "opengraph-image.tsx",
    "components/studio/",
    "components/NavigationTracker.tsx",
  ],
  /** Files allowed to contain a brand SVG hex stroke (empty — all colors use tokens). */
  allowRawHexInFiles: [],
} as const;

export const TOKEN_METADATA: Record<string, Omit<TokenMeta, "name">> = {
  "--font-fallback": {
    category: "typography",
    usage: "System UI fallback font stack used behind Geist.",
  },
  "--font-primary": {
    category: "typography",
    usage: "Primary sans-serif font stack (Geist via next/font + fallback).",
  },
  "--body-bg": {
    category: "color",
    usage: "Page background surface color (warm off-white paper).",
  },
  "--bg-elev": {
    category: "color",
    usage: "Elevated surface color for cards, inputs, and prompt drawers.",
  },
  "--body-color": {
    category: "color",
    usage: "Primary text and heading ink color.",
  },
  "--body-color-hover": {
    category: "color",
    usage: "Hover ink color for subtle navigation controls (back link, interactive labels).",
  },
  "--muted": {
    category: "color",
    usage: "Secondary metadata, timestamps, subtle labels, and inactive links.",
  },
  "--muted-subtle": {
    category: "color",
    usage: "Tertiary/quiet ink color for placeholders, anchor hashes, and subtle hints.",
  },
  "--hairline": {
    category: "color",
    usage: "1px horizontal dividers between list rows and subtle hairline borders/shadows.",
  },
  "--divider-color": {
    category: "color",
    usage: "Short 50px editorial divider rule above `SiteFooter` and horizontal rules/code blocks in `PostBody`.",
  },
  "--underline": {
    category: "color",
    usage: "Default hairline underline for `.basic-link` and inline triggers.",
  },
  "--underline-hover": {
    category: "color",
    usage: "Darkened underline color on hover or expanded trigger state.",
  },
  "--hover": {
    category: "color",
    usage: "Subtle surface tint on button/icon hover states.",
  },
  "--input-border": {
    category: "color",
    usage: "Default border for underline and card form inputs.",
  },
  "--selection-bg": {
    category: "color",
    usage: "Text selection highlight background.",
  },
  "--selection-fg": {
    category: "color",
    usage: "Text selection highlight foreground ink.",
  },
  "--focus-color": {
    category: "color",
    usage: "Accessible `:focus-visible` outline and input focus ring color.",
  },
  "--error-color": {
    category: "color",
    usage: "Validation error text, invalid input borders, and destructive hover states.",
  },
  "--accent-bridge": {
    category: "color",
    usage: "International Orange brand accent for the Golden Gate Bridge icon in `LocalTime`.",
  },
  "--text-xs": {
    category: "typography",
    usage: "12px micro label size (TOC labels, tooltips, uppercase micro labels).",
  },
  "--text-sm": {
    category: "typography",
    usage: "13px metadata size (dates, reading time, footer, TOC links, row meta).",
  },
  "--text-ui": {
    category: "typography",
    usage: "14px UI control size (back links, buttons, form inputs, prompt drawer).",
  },
  "--text-base": {
    category: "typography",
    usage: "15px base reading prose and list row title size.",
  },
  "--text-h2": {
    category: "typography",
    usage: "17px essay section heading (`h2.section-heading`) size.",
  },
  "--text-h1": {
    category: "typography",
    usage: "24px index subpage heading (`Writing`, `Portfolio`) size.",
  },
  "--text-title": {
    category: "typography",
    usage: "28px essay title (`h1` on `/writing/[id]`) size.",
  },
  "--ease": {
    category: "other",
    usage: "Standard easing curve for micro-interactions (hover, focus).",
  },
  "--w": {
    category: "other",
    usage: "600px unified reading column max-width across all public pages.",
  },
};

export const COMPONENTS: ComponentSpec[] = [
  {
    name: "PageLayout",
    sourcePath: "components/PageLayout.tsx",
    importPath: "@/components/PageLayout",
    summary:
      "Shared layout shell for all public subpages (/writing, /writing/[id], /portfolio, 404, error).",
    usage:
      "Wrap every public subpage (everything except `/` and `/studio`) in `PageLayout`. It renders the top `SiteHeader` back navigation, the optional left-margin `PostAside` sticky TOC, the `<article className=\"article\">` header (`<h1>` + optional `preTitle`/`meta`) and body (`children`), and trailing sections (`after`).",
    dos: [
      "Use `PageLayout` as the top-level wrapper for every new public subpage.",
      "Pair every public page with `createPageMetadata()` from `@/lib/site`.",
      "Place trailing `<SectionList />`, `<SubscribeForm variant=\"block\" />`, or `<SiteFooter />` in the `after` prop.",
      "Pass `tocItems` on long-form essay pages so readers get the sticky left TOC.",
    ],
    donts: [
      "Do not render a second `<h1>` inside `children` — `PageLayout` renders `<h1>{title}</h1>`.",
      "Do not wrap `PageLayout` in `.site-container` — `app/layout.tsx` already provides it.",
      "Do not render `<SiteHeader />` or `<PostAside />` manually when using `PageLayout`.",
    ],
    example: `import PageLayout from "@/components/PageLayout";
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
}`,
  },
  {
    name: "SectionList",
    sourcePath: "components/SectionList.tsx",
    importPath: "@/components/SectionList",
    summary:
      "Hairline-headed vertical list with left-aligned titles and right-aligned muted metadata or dates.",
    usage:
      "Use `SectionList` for any structured collection of links or items (writing archive, portfolio investments, reading list, links). Supports internal links, external links (`external: true`), ISO `<time>` metadata (`dateTime`), and non-linked rows.",
    dos: [
      "Build items matching the `SectionListItem` interface (`id`, `title`, `meta`, optional `dateTime`, `href`, `external`).",
      "Set `external: true` for off-site URLs so links open safely with `rel=\"noopener noreferrer\"`.",
      "Pass `dateTime` whenever `meta` is a formatted date so `<time>` is rendered semantically.",
    ],
    donts: [
      "Do not build custom card grids or bordered boxes for lists — use `SectionList`.",
      "Do not pass empty arrays expecting a placeholder — `SectionList` returns `null` when `items` is empty; render an empty-state `<p>` in `PageLayout` `children` instead.",
    ],
    example: `import SectionList, { type SectionListItem } from "@/components/SectionList";

const items: SectionListItem[] = [
  {
    id: "example",
    title: "How to Build",
    meta: "2026",
    href: "https://example.com",
    external: true,
  },
];

export function ReadingSection() {
  return <SectionList title="Reading" items={items} />;
}`,
    exportedTypes: ["SectionListItem"],
  },
  {
    name: "SiteFooter",
    sourcePath: "components/SiteFooter.tsx",
    importPath: "@/components/SiteFooter",
    summary:
      "Minimal site footer with San Francisco local time (`LocalTime`) and an expanding inline subscribe link.",
    usage:
      "Render `SiteFooter` at the bottom of `/` or top-level directory pages (inside `PageLayout`'s `after` prop on subpages).",
    dos: [
      "Use `SiteFooter` on top-level index or directory pages.",
      "Place `SiteFooter` inside `PageLayout`'s `after` slot on subpages.",
    ],
    donts: [
      "Do not render `SiteFooter` on individual essay pages that already end with `<SubscribeForm variant=\"block\" />`.",
      "Do not recreate a custom `<footer>` with duplicated `LocalTime` or subscribe links.",
    ],
    example: `import SiteFooter from "@/components/SiteFooter";

export function FooterExample() {
  return <SiteFooter />;
}`,
  },
  {
    name: "SubscribeForm",
    sourcePath: "components/SubscribeForm.tsx",
    importPath: "@/components/SubscribeForm",
    summary:
      "Newsletter signup UI backed by `POST /api/subscribe` (Resend + BotID) in `block` or `inline` variants.",
    usage:
      "Use `variant=\"block\"` at the end of long-form posts or dedicated newsletter pages. Use `variant=\"inline\"` to reveal that same card from a quiet trigger link (as in `SiteFooter`).",
    dos: [
      "Use `variant=\"block\"` in `PageLayout`'s `after` prop on writing/essay pages.",
      "Use `variant=\"inline\"` with a short `label` when embedding in a compact footer or metadata row.",
    ],
    donts: [
      "Do not build a raw `<form>` calling `/api/subscribe` directly — reuse `SubscribeForm` so validation, ARIA states, and error handling stay consistent.",
      "Do not render two `SubscribeForm` instances on the same page unless intentionally distinct.",
    ],
    example: `import SubscribeForm from "@/components/SubscribeForm";

export function PostSubscribe() {
  return <SubscribeForm variant="block" />;
}`,
  },
  {
    name: "PostAside",
    sourcePath: "components/PostAside.tsx",
    importPath: "@/components/PostAside",
    summary:
      "Fixed left-margin aside rendering the sticky `PostToc` on long-form writing pages.",
    usage:
      "Automatically rendered by `PageLayout` when `tocItems` is non-empty (returns `null` when empty). Only use directly if building a custom layout outside `PageLayout`.",
    dos: [
      "Prefer passing `tocItems` to `PageLayout` instead of rendering `PostAside` directly.",
    ],
    donts: [
      "Do not render `PostAside` inside a page that already uses `PageLayout`.",
    ],
    example: `import PostAside from "@/components/PostAside";

export function CustomAside() {
  return <PostAside items={[{ id: "intro", label: "Introduction" }]} />;
}`,
  },
  {
    name: "PostBackLink",
    sourcePath: "components/PostBackLink.tsx",
    importPath: "@/components/PostBackLink",
    summary:
      "Context-aware back link that adapts to `← Index` when the visitor navigated client-side from `/`.",
    usage:
      "Rendered inside `SiteHeader` (and therefore `PageLayout`). Preserves SSR defaults for crawlers and direct visits.",
    dos: [
      "Provide a sensible SSR fallback `href` and `label` (e.g. `href=\"/writing\" label=\"Writing\"`).",
    ],
    donts: [
      "Do not hardcode a plain `<Link>` back arrow in subpages — use `PageLayout`'s `backHref` and `backLabel` props.",
    ],
    example: `import PostBackLink from "@/components/PostBackLink";

export function BackExample() {
  return <PostBackLink href="/writing" label="Writing" />;
}`,
  },
  {
    name: "PostBody",
    sourcePath: "components/PostBody.tsx",
    importPath: "@/components/PostBody",
    summary:
      "Canonical TipTap JSON article renderer for `/writing/[id]` and studio previews.",
    usage:
      "Render inside `PageLayout` `children` on `/writing/[id]` (and inside studio preview modals) to display cover images, headings with anchor links, prose, inline code, quotes, lists, images, code blocks, and dividers.",
    dos: [
      "Pass the canonical `TiptapDoc` from `getPostTiptapDoc(post)` and optional `coverImage`.",
      "Set `omitHeadingIds` when rendering a duplicate/hidden print copy so heading IDs stay unique on the page.",
    ],
    donts: [
      "Do not render raw HTML with `dangerouslySetInnerHTML` for post bodies — always use `PostBody` so URLs and marks stay sanitized.",
    ],
    example: `import PostBody from "@/components/PostBody";

export function ArticleContent({ doc, coverImage }) {
  return <PostBody doc={doc} coverImage={coverImage} />;
}`,
  },
  {
    name: "PostToc",
    sourcePath: "components/PostToc.tsx",
    importPath: "@/components/PostToc",
    summary:
      "Scroll-tracking sticky table of contents for long-form writing pages.",
    usage:
      "Rendered automatically by `PostAside` / `PageLayout` when `tocItems` is non-empty. Tracks `.section-heading` `h2[id]` anchors.",
    dos: [
      "Ensure every `PostSection` `id` matches a rendered `<h2 id={...}>` in the article body.",
    ],
    donts: [
      "Do not render `PostToc` directly on pages using `PageLayout` — pass `tocItems` to `PageLayout`.",
    ],
    example: `import PostToc from "@/components/PostToc";

export function TocExample() {
  return <PostToc items={[{ id: "intro", label: "Introduction" }]} />;
}`,
  },
  {
    name: "LocalTime",
    sourcePath: "components/LocalTime.tsx",
    importPath: "@/components/LocalTime",
    summary:
      "Client-rendered San Francisco local time with the Golden Gate Bridge SVG mark.",
    usage:
      "Rendered inside `SiteFooter`. Avoids SSR hydration mismatches by formatting time on mount.",
    dos: [
      "Use `SiteFooter` when you want the standard site footer with `LocalTime`.",
    ],
    donts: [
      "Do not render `new Date()` directly in a Server Component or during initial client render.",
    ],
    example: `import LocalTime from "@/components/LocalTime";

export function TimeBadge() {
  return <LocalTime />;
}`,
  },
  {
    name: "SiteHeader",
    sourcePath: "components/SiteHeader.tsx",
    importPath: "@/components/SiteHeader",
    summary:
      "Top bar for subpages with `PostBackLink` and `Esc` back shortcut on post pages.",
    usage:
      "Rendered automatically by `PageLayout`. Renders `PostBackLink`, and on post pages (`isPost`), enables the `Esc` keyboard shortcut back to the parent index.",
    dos: [
      "Use `PageLayout` props (`backHref`, `backLabel`, `isPost`) instead of rendering `SiteHeader` manually.",
    ],
    donts: [
      "Do not render `SiteHeader` on the homepage (`/`), which uses its own top mark row.",
    ],
    example: `import SiteHeader from "@/components/SiteHeader";

export function SubpageHeader() {
  return <SiteHeader backHref="/" backLabel="Index" />;
}`,
  },
  {
    name: "EmailPrompt",
    sourcePath: "components/EmailPrompt.tsx",
    importPath: "@/components/EmailPrompt",
    summary:
      "Homepage contact line (`email`, `LinkedIn`, `GitHub`, and `X`) with a direct `mailto:` link.",
    usage:
      "Rendered inside the homepage intro article (`app/page.tsx`).",
    dos: [
      "Keep external links using `SITE_CONFIG.links` with `rel=\"noopener noreferrer\"`.",
      "Keep the `email` link pointing directly to `SITE_CONFIG.links.mailto`.",
    ],
    donts: [
      "Do not add `(copy)` clutter or an intermediate dropdown next to the `email` link.",
    ],
    example: `import EmailPrompt from "@/components/EmailPrompt";

export function IntroContact() {
  return <EmailPrompt />;
}`,
  },
  {
    name: "PostActions",
    sourcePath: "components/PostActions.tsx",
    importPath: "@/components/PostActions",
    summary:
      "End-of-post `Share on X` and `Copy link` pill buttons with toast confirmation.",
    usage:
      "Rendered inside `PageLayout`'s `after` prop on `/writing/[id]` above `<SubscribeForm variant=\"block\" />`.",
    dos: [
      "Pass the essay `title` prop so the X share intent pre-fills the essay title and `@hey_zwerner`.",
    ],
    donts: [
      "Do not render `PostActions` on index or portfolio pages.",
    ],
    example: `import PostActions from "@/components/PostActions";

export function EndOfPost() {
  return <PostActions title="Labs Don't Eat Everything" />;
}`,
  },
];

export const CSS_PRIMITIVES: CssPrimitiveSpec[] = [
  {
    className: "basic-link",
    summary: "Underlined inline link or inline action button with subtle hairline underline.",
    usage:
      "Apply `className=\"basic-link\"` to inline `<Link>`, `<a>`, or inline `<button type=\"button\">` elements inside `.article` paragraphs.",
    example: `<Link className="basic-link" href="/portfolio">
  portfolio
</Link>`,
  },
  {
    className: "section-heading",
    summary: "Marker class on essay `<h2>` section headings linked to `PostToc` anchors.",
    usage:
      "Applied by `PostBody` to `<h2 id=\"...\" className=\"section-heading ...\">` inside `<article className=\"article article-post\">` so headings pair cleanly with `PostToc` anchors.",
    example: `<h2 id="notes" className="section-heading text-ds-h2 font-medium text-ink scroll-mt-[5.5rem]">
  Notes
</h2>`,
  },
  {
    className: "article",
    summary: "Editorial prose container styling direct-child `<p>` spacing and typography (plus `.article-post` on essay pages).",
    usage:
      "Rendered automatically by `PageLayout`. Only used directly on the homepage (`app/page.tsx`).",
    example: `<article className="article">
  <header>
    <h1>Title</h1>
    <p className="text-ds-base text-muted">Subtitle</p>
  </header>
  <p>Body paragraph.</p>
</article>`,
  },
  {
    className: "site-container",
    summary: "Centered 600px (`--w`) reading column wrapper.",
    usage:
      "Rendered once in `app/layout.tsx`. Never add a second `.site-container` in pages or components.",
    example: `// Provided automatically by app/layout.tsx`,
  },
];

export const NOT_EXPORTED: NotExportedEntry[] = [
  {
    name: "Box",
    replacement: "PageLayout",
    reason: "Layout uses `.site-container` (from `app/layout.tsx`) and `PageLayout`.",
  },
  {
    name: "Container",
    replacement: "PageLayout",
    reason: "`.site-container` is already provided once in `app/layout.tsx`; use `PageLayout` for subpages.",
  },
  {
    name: "Flex",
    replacement: "SectionList",
    reason: "No `Flex` primitive exists; use semantic HTML or `SectionList` for rows.",
  },
  {
    name: "Stack",
    replacement: "PageLayout",
    reason: "Vertical rhythm is handled by `.article` inside `PageLayout` and `SectionList`.",
  },
  {
    name: "Grid",
    replacement: "SectionList",
    reason: "Single-column editorial layout; use `SectionList` for collections.",
  },
  {
    name: "Card",
    replacement: "SectionList",
    reason: "No boxed cards in this design system; use hairlines and `SectionList`.",
  },
  {
    name: "Header",
    replacement: "PageLayout",
    reason: "Page headers (`<header><h1>...</h1></header>`) are rendered by `PageLayout`.",
  },
  {
    name: "Navbar",
    replacement: "SiteHeader",
    reason: "No global site navbar exists; subpages use `SiteHeader` (with `PostBackLink`) via `PageLayout`.",
  },
  {
    name: "Footer",
    replacement: "SiteFooter",
    reason: "Use `SiteFooter`.",
  },
  {
    name: "Button",
    replacement: "basic-link",
    reason: "No generic button component on public pages; use `<button className=\"basic-link\">` for inline actions or `SubscribeForm` for newsletter signup.",
  },
  {
    name: "TextField",
    replacement: "SubscribeForm",
    reason: "No generic form kit on public pages; use `SubscribeForm` for email capture.",
  },
  {
    name: "Heading",
    replacement: "PageLayout",
    reason: "Use `PageLayout`'s `title` prop for `<h1>` and `.section-heading` for `<h2>`.",
  },
];

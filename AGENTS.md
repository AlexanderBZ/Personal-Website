# AGENTS.md

Agent notes for `alexanderzwerner.com`: Next.js 16 App Router, React 19, TypeScript, Vercel Blob posts & media, Resend email, PostHog, Vercel BotID. Human docs: [README.md](README.md).

## Commands (npm, Node 22+)

| Command | Purpose |
| --- | --- |
| `npm run dev` / `npm run build` | Dev server (`:3000`) / production build |
| `npm run lint` / `npm run knip` | `next typegen` + `tsc --noEmit` + ESLint / dead-code check |
| `npm test` / `npm run test:e2e` | Vitest / Playwright smoke tests (run `test:e2e` after `build`) |
| `npm run ds -- <cmd>` | Design system CLI (`docs get`, `docs search`, `exports`, `tokens list`, `check`, `generate`) |

Run `npm run lint && npm run knip && npm test` before finishing. For UI, layout, or CSP changes, also run `npm run ds -- check && npm run build && npm run test:e2e`.

## Design system

All public UI uses this repo's editorial design system (`components/` + `app/globals.css`). Look things up; do not guess.

1. **Read before you write.** Run `npm run ds -- docs get <Component>` before using a component.
2. **Use only exported components and primitives.** `npm run ds -- exports` prints the complete list and common non-exports.
3. **No raw values.** Never write raw hex/rgb colors or arbitrary pixel classes (`text-[14px]`). Run `npm run ds -- tokens list`.
4. **A task is not complete until `npm run ds -- check` passes.** Fix every violation and re-run.
5. **Import `globals.css` once.** Only `app/layout.tsx` imports `./globals.css`.

Read the skill for your task before starting UI work:
- Building or changing UI: [.claude/skills/build-ui/SKILL.md](.claude/skills/build-ui/SKILL.md)
- Reviewing UI: [.claude/skills/review-ui/SKILL.md](.claude/skills/review-ui/SKILL.md)

## Where things live

- `app/`: routes, Better Auth (`app/api/auth/[...all]/route.ts`), studio API (`app/api/studio/posts/route.ts`, `app/api/studio/media/route.ts`), media serving (`app/api/media/[...path]/route.ts`), subscribe API (`app/api/subscribe/route.ts`, `app/api/subscribe/confirm/route.ts`), PostHog proxy (`app/ingest/[...path]/route.ts`), `app/feed.xml/route.ts`, `app/llms.txt/route.ts`, `app/studio/studio.css`.
- `components/`: public DS (`PageLayout`, `SiteHeader`, `SectionList`, `SiteFooter`, `EmailPrompt`, `SubscribeForm`, `PostActions`, `PostAside`, `PostBackLink`, `PostBody`, `PostToc`, `LocalTime`), `NavigationTracker`, and `studio/` (`StudioAdmin` + editor/modals/hooks).
- `lib/`: `posts.ts`, `tiptap-doc.ts`, `inline-format.ts`, `media.ts`, `auth.ts` / `auth-client.ts`, `resend.ts`, `rate-limit.ts`, `format.ts`, `site.ts`, `portfolio.ts`, `navigation.ts`, `posthog-*.ts`.
- `design-system/` + `scripts/ds/`: DS single source of truth, generated docs (`design-system/docs/llms.txt`), and CLI/checker.
- `__tests__/`, `e2e/`, `next.config.js` (static CSP & security headers), `proxy.ts` (trailing-slash redirects + nonce CSP for `/studio`), `instrumentation-client.ts` (BotID + PostHog), `assets/fonts/` (TTF for `next/og`).

## Rules & boundaries

- New public pages: use `PageLayout` + `createPageMetadata()` from `lib/site.ts`.
- Post mutations: revalidate `POSTS_CACHE_TAG`, `/`, `/writing`, `/writing/<id>` (+ `/opengraph-image`, and old ids on rename/delete), `/feed.xml`, `/sitemap.xml`, `/llms.txt`.
- Mutating `/api/studio/*` routes keep `verifySameOrigin()` + `isAdminAuthenticated()` before parsing; `/api/subscribe` (+ `POST /confirm`) keeps `verifySameOrigin()`, `checkBotId()`, and rate limits; `/ingest` keeps origin/path allowlists + rate limits.
- PostHog stays off on localhost unless `NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL=true`. New env vars go in `.env.example`.
- ✅ **Always**: run lint + tests + `ds check`; add tests for auth/API changes. ⚠️ **Ask first**: new dependencies, auth/session changes, `next.config.js` headers. 🚫 **Never**: commit secrets/`.env.local` or weaken CSRF/session/BotID/allowlist/rate-limit checks.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

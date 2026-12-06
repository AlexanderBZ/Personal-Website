# AGENTS.md

Agent notes for `alexanderzwerner.com`: Next.js 16 App Router, React 19, TypeScript, Vercel Blob posts, Resend email, PostHog, Vercel BotID. Human docs: [README.md](README.md).

## Commands (npm, Node 22+)

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server at `http://localhost:3000` |
| `npm run lint` | `next typegen` + `tsc --noEmit` + ESLint (with complexity guardrails) |
| `npm run knip` | Dead-code, unused-export, and unused-dependency check |
| `npm test` | Vitest (parallel; isolated via temp `LOCAL_BLOB_PATH`) |
| `npm run build` | Production build |
| `npm run test:e2e` | Playwright browser smoke tests against `next start` (run after `npm run build`) |
| `npx next typegen` | After adding, renaming, or deleting routes |

Run `npm run lint && npm run knip && npm test` before finishing. For UI, layout, or CSP changes, also run `npm run build && npm run test:e2e`.

## Where things live

- `app/`: routes and pages; Better Auth handler in `app/api/auth/[...all]/route.ts`, studio posts API in `app/api/studio/posts/route.ts`, newsletter subscribe API in `app/api/subscribe/route.ts`, cookie-stripping PostHog proxy in `app/ingest/[...path]/route.ts`, and `app/llms.txt/route.ts`.
- `components/`: `FreewriteAdmin.tsx` + `freewrite/` (studio), `PageLayout.tsx` (shell), `SiteFooter.tsx`, `SubscribeForm.tsx`, `PostAside.tsx`, `PostBackLink.tsx`, `PostToc.tsx`, `SectionList.tsx`, `LocalTime.tsx`, `NavigationTracker.tsx`.
- `lib/`: `posts.ts` (storage), `auth.ts` / `auth-client.ts` (Better Auth sessions/CSRF), `resend.ts` (subscriptions, welcome email, new-post broadcasts), `format.ts` (pure helpers), `site.ts` (metadata), `portfolio.ts` (portfolio page data), `navigation.ts`, `posthog-shared.ts`, `posthog-client.ts`, `posthog-server.ts`.
- `__tests__/`: Vitest suites. `e2e/`: Playwright browser smoke tests (`playwright.config.ts`). `next.config.js`: static CSP (public routes), security headers, `skipTrailingSlashRedirect` for `/ingest`. `proxy.ts`: per-request nonce CSP for `/studio`. `instrumentation-client.ts`: BotID (`POST /api/subscribe`) + deferred PostHog init.
- `assets/fonts/`: TTF fonts for `next/og` image routes (Satori can't read WOFF2).

## Rules

- New public pages: use `createPageMetadata()` from `lib/site.ts`.
- Post mutations: revalidate `POSTS_CACHE_TAG`, `/`, `/writing`, `/writing/<id>` (and old/previous ids on rename or delete), `/sitemap.xml`, `/llms.txt`.
- Mutating `/api/studio/*` routes keep `verifySameOrigin()` + `isAdminAuthenticated()`, checked before parsing input. `POST /api/subscribe` keeps `verifySameOrigin()` + `checkBotId()` before parsing input.
- PostHog stays off on localhost unless `NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL=true`. New env vars go in `.env.example`.

## Boundaries

- ✅ **Always**: run lint + tests; add tests when changing auth or API validation.
- ⚠️ **Ask first**: new dependencies, auth/session changes, `next.config.js` headers.
- 🚫 **Never**: commit secrets or `.env.local`; weaken CSRF, session, BotID, or email allowlist checks.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

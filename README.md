# Alexander Zwerner (`alexanderzwerner.com`)

Personal site: bio, angel investments, writing archive, email subscriptions, and a GitHub-authenticated writing studio. Built with Next.js 16 (App Router), React 19, TypeScript, Tailwind, Vercel Blob, Resend, and PostHog.

**Live:** [www.alexanderzwerner.com](https://www.alexanderzwerner.com)

## Quickstart

Requires Node 22+.

```bash
npm install
cp .env.example .env.local   # required for /studio and email subscriptions; public routes work without it
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Routes: `/` · `/portfolio` · `/writing` · `/studio` · `/feed.xml` · `/sitemap.xml` · `/robots.txt` · `/llms.txt`.

## Scripts

`npm run dev`, `build`, `start`, `lint` (`next typegen` + typecheck + ESLint), `knip` (dead-code check), `test` (Vitest), `test:watch`, `test:e2e` (Playwright smoke tests after `build`), `ds` / `ds:check` / `ds:generate` (design system CLI).

## Configuration

Copy [`.env.example`](.env.example) to `.env.local` (or `.env.development`):

- **Admin auth (Better Auth + GitHub OAuth, stateless JWE cookies):** Set `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (local dev and Production; omit on Vercel previews), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `ADMIN_ALLOWED_EMAILS` (comma-separated verified GitHub emails; fails closed if empty). Configure GitHub OAuth callback URLs as `http://localhost:3000/api/auth/callback/github` (dev) and `https://www.alexanderzwerner.com/api/auth/callback/github` (prod).
- **Post & media storage:** Set `BLOB_READ_WRITE_TOKEN` or `BLOB_STORE_ID` (with Vercel OIDC) for a private Vercel Blob store (used for both posts and studio image uploads). Without them (or with `USE_LOCAL_BLOB=true`), posts persist locally in [`lib/posts.json`](lib/posts.json) (or `LOCAL_BLOB_PATH`) and uploaded images save locally under `.local-media/` (or `LOCAL_MEDIA_DIR`).
- **Email subscriptions & broadcasts (Resend):** Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (verified sender), plus optional `RESEND_SEGMENT_ID` for subscriber segments/broadcasts and `SUBSCRIBE_TOKEN_SECRET` for signing double opt-in confirmation links (falls back to `BETTER_AUTH_SECRET`).
- **Analytics:** `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and `NEXT_PUBLIC_POSTHOG_HOST` enable PostHog (off on localhost unless `NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL=true`).

## Publishing

Sign in with an allowlisted GitHub account at `/studio`. Write with the rich TipTap block editor (headings, quotes, lists, images, code blocks, dividers, inline formatting, cover images, and article/email preview). Drafts auto-save after 1.5s; edits to published posts stay local until you click **Update** or press `⌘S`. Publishing, updating, or deleting revalidates the affected pages, `/feed.xml`, `/sitemap.xml`, and `/llms.txt` so changes go live without a redeploy; on first publish, choose **Web only** or **Web + Email subscribers** to broadcast via Resend when configured.

## Testing & Deployment

Run `npm run lint && npm run knip && npm run ds:check && npm test` locally (and `npm run build && npm run test:e2e` for UI/layout changes). CI runs two parallel jobs on PRs and `main`: **Lint & Unit Tests** (`npm audit`, `lint`, `knip`, `test`) and **Build & E2E Tests** (`build`, Playwright `test:e2e`). Deployed on Vercel — set env vars and connect a Blob store. Security: Better Auth encrypted JWE cookies, GitHub OAuth with verified-email allowlist enforced at sign-in and per-request, same-origin CSRF checks, Vercel BotID protection and rate limiting on `/api/subscribe` (plus POST-confirmed double opt-in on `/api/subscribe/confirm`), EXIF/metadata stripping and sandboxed CSP on uploaded media, an origin/path-allowlisted cookie-stripping `/ingest` PostHog proxy with rate limiting, per-request nonce CSP on `/studio`, and HSTS/`no-store`/CORP headers with `X-Powered-By` disabled.

## Contact

[alexander@alexanderzwerner.com](mailto:alexander@alexanderzwerner.com) · [LinkedIn](https://www.linkedin.com/in/alexander-zwerner/) · [X](https://x.com/hey_zwerner)

Licensed under the [MIT License](LICENSE).

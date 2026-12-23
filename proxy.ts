import { NextResponse, type NextRequest } from "next/server";

/**
 * 1. Normalizes trailing-slash URLs (outside `/ingest/` and `/api/`) with a 308
 *    redirect, since `skipTrailingSlashRedirect: true` is enabled for PostHog.
 * 2. Generates a strict per-request nonce-based Content Security Policy for `/studio`
 *    (which is already dynamically rendered), removing `'unsafe-inline'` from `script-src`
 *    while keeping canonical public routes statically/ISR cached.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.length > 1 &&
    pathname.endsWith("/") &&
    !pathname.startsWith("/ingest/") &&
    !pathname.startsWith("/api/")
  ) {
    const redirectUrl = new URL(request.url);
    let end = pathname.length;
    while (end > 1 && pathname.charCodeAt(end - 1) === 47) {
      end -= 1;
    }
    redirectUrl.pathname = pathname.slice(0, end);
    return NextResponse.redirect(redirectUrl, 308);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const cspHeader = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""} https://*.posthog.com`,
    "style-src 'self' 'unsafe-inline' https://*.posthog.com",
    "img-src 'self' data: blob: https://*.posthog.com",
    "font-src 'self' https://*.posthog.com",
    "connect-src 'self' https://*.posthog.com",
    "worker-src 'self' blob: data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", cspHeader);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", cspHeader);

  return response;
}

export const config = {
  matcher: [
    {
      source: "/studio",
    },
    {
      source: "/studio/:path*",
    },
    {
      source: "/((?!ingest/|api/).+)/",
    },
  ],
};

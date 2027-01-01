import { verifySameOrigin } from "@/lib/auth";
import { createRateLimiter, getClientIp } from "@/lib/rate-limit";
import {
  SubscribeConfigError,
  subscribeEmail,
  verifySubscribeToken,
} from "@/lib/resend";
import { SITE_CONFIG } from "@/lib/site";

const MAX_CONFIRM_BODY_BYTES = 4096;

const confirmRateLimiter = createRateLimiter({
  maxRequests: 10,
  windowMs: 10 * 60 * 1000, // 10 minutes
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlResponse(
  status: number,
  title: string,
  message: string,
  actionHtml: string,
  extraHeaders?: Record<string, string>,
): Response {
  const safeTitle = escapeHtml(title);
  const safeSiteName = escapeHtml(SITE_CONFIG.name);
  const safeMessage = escapeHtml(message);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${safeTitle} — ${safeSiteName}</title>
  </head>
  <body style="margin:0;padding:48px 20px;background:#fdfdfc;color:#161514;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;">
    <main style="max-width:520px;margin:0 auto;">
      <h1 style="font-size:20px;font-weight:500;margin:0 0 12px;">${safeTitle}</h1>
      <p style="margin:0 0 24px;color:#55524d;">${safeMessage}</p>
      ${actionHtml}
    </main>
  </body>
</html>`;

  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      ...extraHeaders,
    },
  });
}

function linkAction(href: string, label: string): string {
  return `<a href="${escapeHtml(href)}" style="color:#161514;text-decoration:underline;text-underline-offset:3px;">${escapeHtml(label)}</a>`;
}

function rateLimitExceededResponse(retryAfterSeconds: number): Response {
  return htmlResponse(
    429,
    "Too many requests",
    "You’ve made too many confirmation attempts. Please wait a few minutes and try again.",
    linkAction("/", "Return to site"),
    { "Retry-After": String(retryAfterSeconds) },
  );
}

async function readBoundedFormText(
  request: Request,
): Promise<{ ok: true; text: string } | { ok: false }> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_CONFIRM_BODY_BYTES) {
    return { ok: false };
  }
  if (!request.body) {
    return { ok: true, text: "" };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_CONFIRM_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, text: new TextDecoder().decode(merged) };
}

/**
 * Renders a confirmation prompt without mutating state so email link scanners
 * and prefetchers cannot auto-confirm a subscription via GET.
 */
export async function GET(request: Request) {
  const rateLimit = confirmRateLimiter.check(getClientIp(request));
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit.retryAfterSeconds);
  }

  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const email = verifySubscribeToken(token);

  if (!email || !token) {
    return htmlResponse(
      400,
      "Invalid or expired link",
      "This confirmation link is invalid or has expired. Please enter your email again on the site to receive a fresh link.",
      linkAction("/", "Return to site"),
    );
  }

  const formHtml = `<form method="POST" action="/api/subscribe/confirm" style="margin:0;">
        <input type="hidden" name="token" value="${escapeHtml(token)}" />
        <button type="submit" style="padding:10px 18px;background:#161514;color:#fdfdfc;border:0;border-radius:8px;font-size:14px;font-weight:500;cursor:pointer;">Confirm subscription</button>
      </form>`;

  return htmlResponse(
    200,
    "Confirm your subscription",
    `Click below to confirm subscribing ${email} to new posts from ${SITE_CONFIG.name}.`,
    formHtml,
  );
}

export async function POST(request: Request) {
  if (!(await verifySameOrigin())) {
    return htmlResponse(
      403,
      "Forbidden request",
      "This confirmation request could not be verified. Please open the link from your email again.",
      linkAction("/", "Return to site"),
    );
  }

  const rateLimit = confirmRateLimiter.check(getClientIp(request));
  if (!rateLimit.allowed) {
    return rateLimitExceededResponse(rateLimit.retryAfterSeconds);
  }

  const bodyResult = await readBoundedFormText(request);
  if (!bodyResult.ok) {
    return htmlResponse(
      413,
      "Invalid request",
      "The confirmation request was too large. Please open the link from your email again.",
      linkAction("/", "Return to site"),
    );
  }

  const params = new URLSearchParams(bodyResult.text);
  const token = params.get("token");
  const email = verifySubscribeToken(token);

  if (!email) {
    return htmlResponse(
      400,
      "Invalid or expired link",
      "This confirmation link is invalid or has expired. Please enter your email again on the site to receive a fresh link.",
      linkAction("/", "Return to site"),
    );
  }

  try {
    await subscribeEmail(email);
    return htmlResponse(
      200,
      "Subscription confirmed",
      "You’re subscribed. I’ll email you when I publish something new.",
      linkAction("/writing", "Read past posts"),
    );
  } catch (error) {
    if (error instanceof SubscribeConfigError) {
      return htmlResponse(
        503,
        "Temporarily unavailable",
        "Subscriptions are temporarily unavailable. Please try again later.",
        linkAction("/", "Return to site"),
      );
    }

    return htmlResponse(
      502,
      "Something went wrong",
      "We couldn’t finish confirming your subscription right now. Please try clicking the link again shortly.",
      linkAction("/", "Return to site"),
    );
  }
}

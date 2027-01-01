import { checkBotId } from "botid/server";
import { NextResponse } from "next/server";
import { verifySameOrigin } from "@/lib/auth";
import { createRateLimiter } from "@/lib/rate-limit";
import {
  normalizeEmail,
  requestSubscriptionConfirmation,
  SubscribeConfigError,
} from "@/lib/resend";

const MAX_SUBSCRIBE_BODY_BYTES = 4096;

const subscribeRateLimiter = createRateLimiter({
  maxRequests: 5,
  windowMs: 10 * 60 * 1000, // 10 minutes
});

const subscribeEmailRateLimiter = createRateLimiter({
  maxRequests: 2,
  windowMs: 10 * 60 * 1000, // 10 minutes
});

function getClientIp(request: Request): string {
  const trustProxyHeaders =
    Boolean(process.env.VERCEL) || process.env.NODE_ENV !== "production";
  if (!trustProxyHeaders) {
    return "unknown";
  }

  const vercelForwarded = request.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (vercelForwarded) return vercelForwarded;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwardedFor = request.headers.get("x-forwarded-for");
  const firstForwarded = forwardedFor?.split(",")[0]?.trim();
  if (firstForwarded) return firstForwarded;

  return "unknown";
}

async function readBoundedText(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false }> {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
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
      if (totalBytes > maxBytes) {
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

export async function POST(request: Request) {
  if (!(await verifySameOrigin())) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const verification = await checkBotId();
  if (verification.isBot) {
    return NextResponse.json({ error: "Access denied" }, { status: 403 });
  }

  const rateLimit = subscribeRateLimiter.check(getClientIp(request));
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const bodyResult = await readBoundedText(request, MAX_SUBSCRIBE_BODY_BYTES);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let rawPayload: unknown;
  try {
    rawPayload = JSON.parse(bodyResult.text);
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 },
    );
  }

  if (
    typeof rawPayload !== "object" ||
    rawPayload === null ||
    Array.isArray(rawPayload)
  ) {
    return NextResponse.json(
      { error: "Invalid request payload" },
      { status: 400 },
    );
  }

  const email = normalizeEmail((rawPayload as Record<string, unknown>).email);
  if (!email) {
    return NextResponse.json(
      { error: "Please enter a valid email." },
      { status: 400 },
    );
  }

  const emailLimit = subscribeEmailRateLimiter.check(email);
  if (!emailLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(emailLimit.retryAfterSeconds) },
      },
    );
  }

  try {
    await requestSubscriptionConfirmation(email);
    return NextResponse.json({ ok: true, pendingConfirmation: true });
  } catch (error) {
    if (error instanceof SubscribeConfigError) {
      return NextResponse.json(
        { error: "Subscriptions are temporarily unavailable." },
        { status: 503 },
      );
    }

    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 502 },
    );
  }
}

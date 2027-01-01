import { NextResponse } from "next/server";
import { createRateLimiter, getClientIp } from "@/lib/rate-limit";

const ALLOWED_POSTHOG_HOSTS = new Set(["us.i.posthog.com", "eu.i.posthog.com"]);
const ALLOWED_API_PATHS = new Set([
  "/e",
  "/s",
  "/i/v0/e",
  "/decide",
  "/flags",
  "/batch",
  "/capture",
  "/engage",
  "/track",
]);
const MAX_PROXY_BODY_BYTES = 1024 * 1024; // 1 MB
const UPSTREAM_TIMEOUT_MS = 5_000;

const ingestRateLimiter = createRateLimiter({
  maxRequests: 120,
  windowMs: 60 * 1000, // 1 minute
});

const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "content-type",
  "content-encoding",
  "user-agent",
  "x-forwarded-for",
] as const;

function resolvePostHogHosts(): { apiHost: string; assetHost: string } {
  let apiHost = "us.i.posthog.com";
  try {
    if (process.env.NEXT_PUBLIC_POSTHOG_HOST) {
      const candidate = new URL(process.env.NEXT_PUBLIC_POSTHOG_HOST).hostname;
      if (ALLOWED_POSTHOG_HOSTS.has(candidate)) {
        apiHost = candidate;
      }
    }
  } catch {
    apiHost = "us.i.posthog.com";
  }

  return {
    apiHost,
    assetHost: apiHost.replace(".i.posthog.com", "-assets.i.posthog.com"),
  };
}

function isAllowedApiPath(strippedPath: string): boolean {
  const normalized =
    strippedPath.length > 1 && strippedPath.endsWith("/")
      ? strippedPath.slice(0, -1)
      : strippedPath;
  return ALLOWED_API_PATHS.has(normalized);
}

function isAllowedAssetPath(strippedPath: string): boolean {
  return (
    strippedPath === "/static" ||
    strippedPath.startsWith("/static/") ||
    strippedPath === "/array" ||
    strippedPath.startsWith("/array/")
  );
}

function resolveExpectedOrigin(request: Request): string | null {
  const configuredBaseUrl = process.env.BETTER_AUTH_URL?.trim();
  if (configuredBaseUrl) {
    try {
      return new URL(configuredBaseUrl).origin.toLowerCase();
    } catch {
      return null;
    }
  }
  try {
    return new URL(request.url).origin.toLowerCase();
  } catch {
    return null;
  }
}

function isAllowedProxyOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "none"
  ) {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return request.method !== "POST";
  }

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    return false;
  }

  const expectedOrigin = resolveExpectedOrigin(request);
  return Boolean(
    expectedOrigin && originUrl.origin.toLowerCase() === expectedOrigin,
  );
}

type UpstreamUrlResult =
  | { ok: true; url: URL }
  | { ok: false; status: 400 | 404; error: string };

function buildUpstreamUrl(request: Request): UpstreamUrlResult {
  const incomingUrl = new URL(request.url);
  const strippedPath =
    incomingUrl.pathname.replace(/^\/ingest(?=\/|$)/, "") || "/";

  if (strippedPath.includes("..") || strippedPath.startsWith("//")) {
    return { ok: false, status: 400, error: "Invalid path" };
  }

  const isAssetPath = isAllowedAssetPath(strippedPath);
  if (!isAssetPath && !isAllowedApiPath(strippedPath)) {
    return { ok: false, status: 404, error: "Not found" };
  }

  const { apiHost, assetHost } = resolvePostHogHosts();
  const targetOrigin = `https://${isAssetPath ? assetHost : apiHost}`;
  const upstreamUrl = new URL(
    `${strippedPath}${incomingUrl.search}`,
    targetOrigin,
  );
  if (upstreamUrl.origin !== targetOrigin) {
    return { ok: false, status: 400, error: "Invalid path" };
  }
  return { ok: true, url: upstreamUrl };
}

function buildUpstreamHeaders(request: Request): Headers {
  const upstreamHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      upstreamHeaders.set(name, value);
    }
  }
  return upstreamHeaders;
}

async function readBoundedBody(
  request: Request,
): Promise<{ ok: true; body?: ArrayBuffer } | { ok: false }> {
  if (request.method === "GET" || request.method === "HEAD") {
    return { ok: true };
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_BODY_BYTES) {
    return { ok: false };
  }
  if (!request.body) {
    return { ok: true };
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
      if (totalBytes > MAX_PROXY_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    return { ok: true };
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, body: merged.buffer };
}

function buildProxyResponse(
  request: Request,
  upstreamResponse: Response,
): Response {
  const responseHeaders = new Headers();
  for (const name of ["content-type", "cache-control"] as const) {
    const value = upstreamResponse.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  const isNullBodyStatus =
    upstreamResponse.status === 204 ||
    upstreamResponse.status === 205 ||
    upstreamResponse.status === 304;
  if (request.method === "HEAD" || isNullBodyStatus) {
    void upstreamResponse.body?.cancel().catch(() => {});
    return new Response(null, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    headers: responseHeaders,
  });
}

/**
 * Proxies PostHog analytics requests while stripping `Cookie`, `Authorization`,
 * and internal headers so same-origin admin session cookies are never forwarded
 * to PostHog's servers.
 */
async function proxyToPostHog(request: Request): Promise<Response> {
  if (!isAllowedProxyOrigin(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const rateLimit = ingestRateLimiter.check(getClientIp(request));
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many requests" },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  const upstream = buildUpstreamUrl(request);
  if (!upstream.ok) {
    return NextResponse.json(
      { error: upstream.error },
      { status: upstream.status },
    );
  }

  const bodyResult = await readBoundedBody(request);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  try {
    const upstreamResponse = await fetch(upstream.url, {
      method: request.method,
      headers: buildUpstreamHeaders(request),
      body: bodyResult.body,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    return buildProxyResponse(request, upstreamResponse);
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      { error: isTimeout ? "Upstream timeout" : "Upstream request failed" },
      { status: isTimeout ? 504 : 502 },
    );
  }
}

export async function GET(request: Request) {
  return proxyToPostHog(request);
}

export async function POST(request: Request) {
  return proxyToPostHog(request);
}

export async function HEAD(request: Request) {
  return proxyToPostHog(request);
}

export async function OPTIONS(request: Request) {
  return proxyToPostHog(request);
}

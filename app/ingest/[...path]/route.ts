import { NextResponse } from "next/server";

const ALLOWED_POSTHOG_HOSTS = new Set(["us.i.posthog.com", "eu.i.posthog.com"]);
const MAX_PROXY_BODY_BYTES = 1024 * 1024; // 1 MB
const UPSTREAM_TIMEOUT_MS = 5_000;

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

function buildUpstreamUrl(request: Request): URL | null {
  const incomingUrl = new URL(request.url);
  const strippedPath =
    incomingUrl.pathname.replace(/^\/ingest(?=\/|$)/, "") || "/";

  if (strippedPath.includes("..") || strippedPath.startsWith("//")) {
    return null;
  }

  const { apiHost, assetHost } = resolvePostHogHosts();
  const isAssetPath =
    strippedPath === "/static" ||
    strippedPath.startsWith("/static/") ||
    strippedPath === "/array" ||
    strippedPath.startsWith("/array/");
  const targetOrigin = `https://${isAssetPath ? assetHost : apiHost}`;
  const upstreamUrl = new URL(
    `${strippedPath}${incomingUrl.search}`,
    targetOrigin,
  );
  return upstreamUrl.origin === targetOrigin ? upstreamUrl : null;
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

async function buildProxyResponse(
  request: Request,
  upstreamResponse: Response,
): Promise<Response> {
  const responseHeaders = new Headers();
  for (const name of ["content-type", "cache-control"] as const) {
    const value = upstreamResponse.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }

  const isNullBodyStatus =
    upstreamResponse.status === 204 ||
    upstreamResponse.status === 205 ||
    upstreamResponse.status === 304;
  const responseBody =
    request.method === "HEAD" || isNullBodyStatus
      ? null
      : await upstreamResponse.arrayBuffer();

  return new Response(responseBody, {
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
  const upstreamUrl = buildUpstreamUrl(request);
  if (!upstreamUrl) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const bodyResult = await readBoundedBody(request);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  try {
    const upstreamResponse = await fetch(upstreamUrl, {
      method: request.method,
      headers: buildUpstreamHeaders(request),
      body: bodyResult.body,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    return await buildProxyResponse(request, upstreamResponse);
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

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

/**
 * Proxies PostHog analytics requests while stripping `Cookie`, `Authorization`,
 * and internal headers so same-origin admin session cookies are never forwarded
 * to PostHog's servers.
 */
async function proxyToPostHog(request: Request): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const strippedPath = incomingUrl.pathname.replace(/^\/ingest(?=\/|$)/, "") || "/";

  if (strippedPath.includes("..") || strippedPath.startsWith("//")) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const { apiHost, assetHost } = resolvePostHogHosts();
  const isAssetPath =
    strippedPath === "/static" ||
    strippedPath.startsWith("/static/") ||
    strippedPath === "/array" ||
    strippedPath.startsWith("/array/");
  const targetHost = isAssetPath ? assetHost : apiHost;
  const targetOrigin = `https://${targetHost}`;
  const upstreamUrl = new URL(
    `${strippedPath}${incomingUrl.search}`,
    targetOrigin,
  );
  if (upstreamUrl.origin !== targetOrigin) {
    return NextResponse.json({ error: "Invalid path" }, { status: 400 });
  }

  const upstreamHeaders = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) {
      upstreamHeaders.set(name, value);
    }
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  if (hasBody) {
    const contentLength = Number(request.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_PROXY_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
  }
  const body = hasBody ? await request.arrayBuffer() : undefined;
  if (body && body.byteLength > MAX_PROXY_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      method: request.method,
      headers: upstreamHeaders,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      { error: isTimeout ? "Upstream timeout" : "Upstream request failed" },
      { status: isTimeout ? 504 : 502 },
    );
  }

  const responseHeaders = new Headers();
  const contentType = upstreamResponse.headers.get("content-type");
  if (contentType) {
    responseHeaders.set("content-type", contentType);
  }
  const cacheControl = upstreamResponse.headers.get("cache-control");
  if (cacheControl) {
    responseHeaders.set("cache-control", cacheControl);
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

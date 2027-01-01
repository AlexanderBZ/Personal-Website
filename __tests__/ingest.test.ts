import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, HEAD, OPTIONS, POST } from "@/app/ingest/[...path]/route";

describe("/ingest/[...path] PostHog proxy", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
    vi.stubEnv("BETTER_AUTH_URL", "");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("strips Cookie and Authorization headers before forwarding to PostHog", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: 1 }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "set-cookie": "ph_session=should-not-pass",
        },
      }),
    );

    const request = new Request("https://www.alexanderzwerner.com/ingest/e/?v=2", {
      method: "POST",
      headers: {
        origin: "https://www.alexanderzwerner.com",
        "content-type": "application/json",
        cookie: "__Secure-better-auth.session_token=secret-jwe-token",
        authorization: "Bearer secret-token",
        "x-vercel-oidc-token": "secret-oidc",
      },
      body: JSON.stringify({ event: "$pageview" }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [upstreamUrl, init] = fetchMock.mock.calls[0];
    expect(String(upstreamUrl)).toBe("https://us.i.posthog.com/e/?v=2");

    const forwardedHeaders = init?.headers as Headers;
    expect(forwardedHeaders.get("cookie")).toBeNull();
    expect(forwardedHeaders.get("authorization")).toBeNull();
    expect(forwardedHeaders.get("x-vercel-oidc-token")).toBeNull();
    expect(forwardedHeaders.get("content-type")).toBe("application/json");
  });

  it("rejects cross-origin requests, missing-origin POSTs, and disallowed PostHog paths", async () => {
    const crossOriginPost = await POST(
      new Request("https://www.alexanderzwerner.com/ingest/e/", {
        method: "POST",
        headers: { origin: "https://evil.example.com" },
        body: "{}",
      }),
    );
    expect(crossOriginPost.status).toBe(403);

    const missingOriginPost = await POST(
      new Request("https://www.alexanderzwerner.com/ingest/e/", {
        method: "POST",
        body: "{}",
      }),
    );
    expect(missingOriginPost.status).toBe(403);

    const crossSiteGet = await GET(
      new Request("https://www.alexanderzwerner.com/ingest/static/array.js", {
        headers: { "sec-fetch-site": "cross-site" },
      }),
    );
    expect(crossSiteGet.status).toBe(403);

    const disallowedPath = await GET(
      new Request("https://www.alexanderzwerner.com/ingest/api/projects/"),
    );
    expect(disallowedPath.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("routes /ingest/static/* to the PostHog assets host", async () => {
    fetchMock.mockResolvedValue(
      new Response("console.log('ok')", {
        status: 200,
        headers: { "content-type": "application/javascript" },
      }),
    );

    const request = new Request(
      "https://www.alexanderzwerner.com/ingest/static/array.js",
      { method: "GET" },
    );

    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "https://us-assets.i.posthog.com/static/array.js",
    );
  });

  it("rejects path traversal and protocol-relative path attempts with 400", async () => {
    const traversalRes = await GET({
      url: "https://www.alexanderzwerner.com/ingest/..//evil",
      method: "GET",
      headers: new Headers(),
    } as unknown as Request);
    expect(traversalRes.status).toBe(400);

    const protocolRelativeRes = await GET({
      url: "https://www.alexanderzwerner.com/ingest//evil.example.com/steal",
      method: "GET",
      headers: new Headers(),
    } as unknown as Request);
    expect(protocolRelativeRes.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("routes EU PostHog host to eu.i.posthog.com / eu-assets.i.posthog.com and blocks arbitrary SSRF hosts", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response("ok", {
          status: 200,
          headers: {
            "content-type": "text/plain",
            "cache-control": "public, max-age=60",
            "x-powered-by": "should-be-stripped",
          },
        }),
    );

    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://eu.i.posthog.com");
    const euApiRes = await POST(
      new Request("https://www.alexanderzwerner.com/ingest/e/", {
        method: "POST",
        headers: { origin: "https://www.alexanderzwerner.com" },
        body: "{}",
      }),
    );
    expect(euApiRes.status).toBe(200);
    expect(euApiRes.headers.get("cache-control")).toBe("public, max-age=60");
    expect(euApiRes.headers.get("x-powered-by")).toBeNull();
    expect(String(fetchMock.mock.calls[0][0])).toBe("https://eu.i.posthog.com/e/");

    await GET(
      new Request("https://www.alexanderzwerner.com/ingest/array/phc_123/config.js"),
    );
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      "https://eu-assets.i.posthog.com/array/phc_123/config.js",
    );

    // Disallowed host falls back to us.i.posthog.com instead of SSRF
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://evil.example.com");
    await GET(
      new Request("https://www.alexanderzwerner.com/ingest/decide/?v=3"),
    );
    expect(String(fetchMock.mock.calls[2][0])).toBe(
      "https://us.i.posthog.com/decide/?v=3",
    );

    // Malformed host falls back to us.i.posthog.com
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "not-a-url");
    await GET(
      new Request("https://www.alexanderzwerner.com/ingest/decide/?v=3"),
    );
    expect(String(fetchMock.mock.calls[3][0])).toBe(
      "https://us.i.posthog.com/decide/?v=3",
    );
  });

  it("handles HEAD and OPTIONS requests and enforces Content-Length limit before reading body", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("ignored-on-head", {
        status: 200,
        headers: { "content-type": "application/javascript" },
      }),
    );

    const headRes = await HEAD(
      new Request("https://www.alexanderzwerner.com/ingest/static/array.js", {
        method: "HEAD",
      }),
    );
    expect(headRes.status).toBe(200);
    expect(await headRes.text()).toBe("");
    expect(fetchMock.mock.calls[0][1]?.method).toBe("HEAD");

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const optionsRes = await OPTIONS(
      new Request("https://www.alexanderzwerner.com/ingest/e/", {
        method: "OPTIONS",
      }),
    );
    expect(optionsRes.status).toBe(204);
    expect(fetchMock.mock.calls[1][1]?.method).toBe("OPTIONS");

    const hugeHeaderRes = await POST(
      new Request("https://www.alexanderzwerner.com/ingest/e/", {
        method: "POST",
        headers: {
          origin: "https://www.alexanderzwerner.com",
          "content-length": String(2 * 1024 * 1024),
        },
        body: "small",
      }),
    );
    expect(hugeHeaderRes.status).toBe(413);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects oversized request bodies with 413 and aborts chunked streams without buffering the full payload", async () => {
    const oversizedBody = "a".repeat(1024 * 1024 + 1);
    const request = new Request("https://www.alexanderzwerner.com/ingest/e/", {
      method: "POST",
      headers: {
        origin: "https://www.alexanderzwerner.com",
        "content-type": "application/json",
      },
      body: oversizedBody,
    });

    const res = await POST(request);
    expect(res.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();

    let pulls = 0;
    const chunkSize = 512 * 1024;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        if (pulls <= 10) {
          controller.enqueue(new Uint8Array(chunkSize));
        } else {
          controller.close();
        }
      },
    });

    const chunkedReq = new Request("https://www.alexanderzwerner.com/ingest/e/", {
      method: "POST",
      headers: {
        origin: "https://www.alexanderzwerner.com",
        "content-type": "application/json",
      },
      body: stream,
      duplex: "half",
    } as RequestInit);

    const chunkedRes = await POST(chunkedReq);
    expect(chunkedRes.status).toBe(413);
    expect(pulls).toBeLessThanOrEqual(4);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 504 on upstream timeout and 502 on upstream network failure", async () => {
    const timeoutError = new DOMException("The operation timed out.", "TimeoutError");
    fetchMock.mockRejectedValueOnce(timeoutError);

    const timeoutRes = await GET(
      new Request("https://www.alexanderzwerner.com/ingest/static/array.js"),
    );
    expect(timeoutRes.status).toBe(504);

    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const errorRes = await GET(
      new Request("https://www.alexanderzwerner.com/ingest/static/array.js"),
    );
    expect(errorRes.status).toBe(502);
  });

  it("enforces per-IP rate limiting with 429 and Retry-After", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response("ok", {
          status: 200,
          headers: { "content-type": "application/javascript" },
        }),
    );

    const ip = "203.0.113.42";
    for (let i = 0; i < 120; i += 1) {
      const res = await GET(
        new Request("https://www.alexanderzwerner.com/ingest/static/array.js", {
          headers: { "x-real-ip": ip },
        }),
      );
      expect(res.status).toBe(200);
    }

    const blocked = await GET(
      new Request("https://www.alexanderzwerner.com/ingest/static/array.js", {
        headers: { "x-real-ip": ip },
      }),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(120);
  });
});

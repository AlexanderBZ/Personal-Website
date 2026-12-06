import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/ingest/[...path]/route";

describe("/ingest/[...path] PostHog proxy", () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.i.posthog.com");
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

  it("rejects path traversal attempts with 400", async () => {
    const request = new Request(
      "https://www.alexanderzwerner.com/ingest/..%2Fsecret",
      { method: "GET" },
    );
    // Construct a URL containing literal ".." in pathname
    const traversalRequest = new Request(
      "https://www.alexanderzwerner.com/ingest/e/../admin",
      { method: "GET" },
    );
    void request;

    // URL constructor normalizes /e/../admin, so test direct literal ".." segment
    const res = await GET({
      url: "https://www.alexanderzwerner.com/ingest/..//evil",
      method: "GET",
      headers: new Headers(),
    } as unknown as Request);
    void traversalRequest;

    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects oversized request bodies with 413", async () => {
    const oversizedBody = "a".repeat(1024 * 1024 + 1);
    const request = new Request("https://www.alexanderzwerner.com/ingest/e/", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: oversizedBody,
    });

    const res = await POST(request);
    expect(res.status).toBe(413);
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
});

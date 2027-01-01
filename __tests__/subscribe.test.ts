import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockVerifySameOrigin = vi.fn<() => Promise<boolean>>();
const mockCheckBotId = vi.fn<() => Promise<{ isBot: boolean }>>();
const mockGetContact = vi.fn();
const mockCreateContact = vi.fn();
const mockSendEmail = vi.fn();
const mockCreateBroadcast = vi.fn();

vi.mock("@/lib/auth", () => ({
  verifySameOrigin: () => mockVerifySameOrigin(),
}));

vi.mock("botid/server", () => ({
  checkBotId: () => mockCheckBotId(),
}));

vi.mock("resend", () => ({
  Resend: class MockResend {
    contacts = {
      get: (...args: unknown[]) => mockGetContact(...args),
      create: (...args: unknown[]) => mockCreateContact(...args),
    };
    emails = { send: (...args: unknown[]) => mockSendEmail(...args) };
    broadcasts = {
      create: (...args: unknown[]) => mockCreateBroadcast(...args),
    };
  },
}));

import {
  GET as confirmGet,
  POST as confirmPost,
} from "@/app/api/subscribe/confirm/route";
import { POST } from "@/app/api/subscribe/route";
import {
  broadcastNewPost,
  createSubscribeToken,
  normalizeEmail,
  verifySubscribeToken,
} from "@/lib/resend";

let ipCounter = 1;

function nextTestIp(): string {
  ipCounter += 1;
  const thirdOctet = Math.floor(ipCounter / 250) % 255;
  const fourthOctet = (ipCounter % 250) + 1;
  return `198.51.${thirdOctet}.${fourthOctet}`;
}

function makeRequest(body: unknown, ip = nextTestIp()): Request {
  return new Request("http://localhost:3000/api/subscribe", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-real-ip": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/subscribe (double opt-in + rate limit)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockVerifySameOrigin.mockResolvedValue(true);
    mockCheckBotId.mockResolvedValue({ isBot: false });
    mockGetContact.mockResolvedValue({
      data: null,
      error: { name: "not_found", message: "Contact not found" },
    });
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv(
      "RESEND_FROM_EMAIL",
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
    );
    vi.stubEnv("RESEND_SEGMENT_ID", "");
    vi.stubEnv("SUBSCRIBE_TOKEN_SECRET", "test-subscribe-secret-32-chars-min");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("normalizes valid emails and rejects invalid or oversized ones", () => {
    expect(normalizeEmail("  Alex@Example.COM ")).toBe("alex@example.com");
    expect(normalizeEmail("")).toBeNull();
    expect(normalizeEmail("not-an-email")).toBeNull();
    expect(normalizeEmail(123)).toBeNull();
    expect(normalizeEmail(`${"a".repeat(315)}@b.com`)).toBeNull();
  });

  it("rejects cross-origin requests with 403 before parsing input", async () => {
    mockVerifySameOrigin.mockResolvedValue(false);
    const res = await POST(makeRequest("not-json"));
    expect(res.status).toBe(403);
    expect(mockCheckBotId).not.toHaveBeenCalled();
    expect(mockCreateContact).not.toHaveBeenCalled();
  });

  it("rejects bot requests flagged by BotID with 403 before parsing input", async () => {
    mockCheckBotId.mockResolvedValue({ isBot: true });
    const res = await POST(makeRequest("not-json"));
    expect(res.status).toBe(403);
    expect(mockGetContact).not.toHaveBeenCalled();
    expect(mockCreateContact).not.toHaveBeenCalled();
  });

  it("enforces per-IP rate limiting with 429 and Retry-After", async () => {
    mockSendEmail.mockResolvedValue({ data: { id: "email_1" }, error: null });
    const sharedIp = nextTestIp();

    for (let i = 0; i < 5; i += 1) {
      const res = await POST(
        makeRequest({ email: `ip-reader${i}@example.com` }, sharedIp),
      );
      expect(res.status).toBe(200);
    }

    const blocked = await POST(
      makeRequest({ email: "ip-reader5@example.com" }, sharedIp),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(mockSendEmail).toHaveBeenCalledTimes(5);
  });

  it("enforces per-email rate limiting across distinct IPs with 429", async () => {
    mockSendEmail.mockResolvedValue({ data: { id: "email_1" }, error: null });
    const targetEmail = "repeated-target@example.com";

    const first = await POST(makeRequest({ email: targetEmail }));
    const second = await POST(makeRequest({ email: targetEmail }));
    const third = await POST(makeRequest({ email: targetEmail }));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(mockSendEmail).toHaveBeenCalledTimes(2);
  });

  it("rejects oversized JSON payloads with 413 before parsing", async () => {
    const oversized = JSON.stringify({
      email: "oversized@example.com",
      padding: "x".repeat(5000),
    });
    const res = await POST(makeRequest(oversized));
    expect(res.status).toBe(413);
    expect(mockGetContact).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 400 on malformed JSON, non-object payloads, or invalid email", async () => {
    const badJson = await POST(makeRequest("{broken"));
    expect(badJson.status).toBe(400);

    for (const nonObject of [
      null,
      ["reader@example.com"],
      "reader@example.com",
      42,
    ]) {
      const res = await POST(makeRequest(nonObject));
      expect(res.status).toBe(400);
    }

    const badEmail = await POST(makeRequest({ email: "nope" }));
    expect(badEmail.status).toBe(400);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });

  it("returns 503 when RESEND_API_KEY, RESEND_FROM_EMAIL, or signing secret is not configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const res1 = await POST(makeRequest({ email: "unconfigured1@example.com" }));
    expect(res1.status).toBe(503);

    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const res2 = await POST(makeRequest({ email: "unconfigured2@example.com" }));
    expect(res2.status).toBe(503);

    vi.stubEnv(
      "RESEND_FROM_EMAIL",
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
    );
    vi.stubEnv("SUBSCRIBE_TOKEN_SECRET", "");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    const res3 = await POST(makeRequest({ email: "unconfigured3@example.com" }));
    expect(res3.status).toBe(503);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });

  it("sends a signed confirmation email without creating a Resend contact yet", async () => {
    mockSendEmail.mockResolvedValue({
      data: { id: "confirm_email_1" },
      error: null,
    });

    const res = await POST(makeRequest({ email: "  FreshReader@Example.com " }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, pendingConfirmation: true });

    expect(mockCreateContact).not.toHaveBeenCalled();
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
        to: "freshreader@example.com",
        replyTo: "alexander@alexanderzwerner.com",
        subject: "Confirm your subscription to Alexander Zwerner",
      }),
    );

    const payload = mockSendEmail.mock.calls[0][0] as {
      html: string;
      text: string;
    };
    expect(payload.html).toContain("/api/subscribe/confirm?token=");
    expect(payload.html).toContain("Confirm subscription");
    expect(payload.text).toContain("/api/subscribe/confirm?token=");
  });

  it("skips confirmation email when contact already exists", async () => {
    mockGetContact.mockResolvedValue({
      data: {
        id: "contact_existing",
        email: "existing-reader@example.com",
        unsubscribed: true,
      },
      error: null,
    });

    const res = await POST(makeRequest({ email: "existing-reader@example.com" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, pendingConfirmation: true });
    expect(mockCreateContact).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("returns 502 when Resend fails to send the confirmation email or check contacts", async () => {
    mockSendEmail.mockResolvedValue({
      data: null,
      error: { message: "Domain not verified", name: "validation_error" },
    });

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const sendFailRes = await POST(
      makeRequest({ email: "send-fail@example.com" }),
    );
    expect(sendFailRes.status).toBe(502);

    mockGetContact.mockResolvedValue({
      data: null,
      error: { message: "Rate limit exceeded", name: "rate_limit_exceeded" },
    });
    const getFailRes = await POST(makeRequest({ email: "get-fail@example.com" }));
    errSpy.mockRestore();

    expect(getFailRes.status).toBe(502);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });
});

describe("GET/POST /api/subscribe/confirm (double opt-in verification)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockVerifySameOrigin.mockResolvedValue(true);
    mockGetContact.mockResolvedValue({
      data: null,
      error: { name: "not_found", message: "Contact not found" },
    });
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv(
      "RESEND_FROM_EMAIL",
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
    );
    vi.stubEnv("RESEND_SEGMENT_ID", "");
    vi.stubEnv("SUBSCRIBE_TOKEN_SECRET", "test-subscribe-secret-32-chars-min");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates and verifies signed tokens and rejects tampered or expired tokens", () => {
    const now = 1_700_000_000_000;
    const token = createSubscribeToken("Reader@Example.com", now);
    expect(verifySubscribeToken(token, now + 1_000)).toBe("reader@example.com");

    // Expired after 24h
    expect(verifySubscribeToken(token, now + 24 * 60 * 60 * 1000 + 1)).toBeNull();

    // Tampered signature
    const [payload, sig] = token.split(".");
    const tampered = `${payload}.${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
    expect(verifySubscribeToken(tampered, now + 1_000)).toBeNull();

    // Malformed
    expect(verifySubscribeToken("")).toBeNull();
    expect(verifySubscribeToken("no-dot")).toBeNull();
  });

  it("renders a confirmation form on GET without mutating state, then confirms on POST", async () => {
    vi.stubEnv("RESEND_SEGMENT_ID", "seg_123");
    mockCreateContact.mockResolvedValue({
      data: { id: "contact_1", object: "contact" },
      error: null,
    });
    mockSendEmail.mockResolvedValue({
      data: { id: "welcome_1" },
      error: null,
    });

    const token = createSubscribeToken("reader@example.com");
    const getRes = await confirmGet(
      new Request(
        `http://localhost:3000/api/subscribe/confirm?token=${encodeURIComponent(token)}`,
      ),
    );

    expect(getRes.status).toBe(200);
    expect(getRes.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(getRes.headers.get("referrer-policy")).toBe("no-referrer");
    expect(getRes.headers.get("content-security-policy")).toContain(
      "default-src 'none'",
    );
    const getHtml = await getRes.text();
    expect(getHtml).toContain('<form method="POST" action="/api/subscribe/confirm"');
    expect(getHtml).toContain("Confirm subscription");
    // Email scanners hitting GET must not create a contact or send welcome email
    expect(mockCreateContact).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();

    const postRes = await confirmPost(
      new Request("http://localhost:3000/api/subscribe/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token }).toString(),
      }),
    );

    expect(postRes.status).toBe(200);
    expect(postRes.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(postRes.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await postRes.text()).toContain("Subscription confirmed");

    expect(mockCreateContact).toHaveBeenCalledWith({
      email: "reader@example.com",
      unsubscribed: false,
      segments: [{ id: "seg_123" }],
    });
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "reader@example.com",
        subject: "Subscribed to Alexander Zwerner",
      }),
    );

    const welcomePayload = mockSendEmail.mock.calls[0][0] as {
      html: string;
      text: string;
    };
    expect(welcomePayload.html).toContain("max-width:552px");
    expect(welcomePayload.html).toContain("Thanks for subscribing");
    expect(welcomePayload.text).toContain("Thanks for subscribing");
  });

  it("rejects cross-origin POST and missing or invalid tokens without creating a contact", async () => {
    mockVerifySameOrigin.mockResolvedValueOnce(false);
    const crossOriginRes = await confirmPost(
      new Request("http://localhost:3000/api/subscribe/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "token=anything",
      }),
    );
    expect(crossOriginRes.status).toBe(403);

    const invalidGetRes = await confirmGet(
      new Request("http://localhost:3000/api/subscribe/confirm?token=invalid.sig"),
    );
    expect(invalidGetRes.status).toBe(400);

    const invalidPostRes = await confirmPost(
      new Request("http://localhost:3000/api/subscribe/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "token=invalid.sig",
      }),
    );
    expect(invalidPostRes.status).toBe(400);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });

  it("enforces per-IP rate limiting on /api/subscribe/confirm with 429 and Retry-After", async () => {
    const sharedIp = nextTestIp();
    for (let i = 0; i < 10; i += 1) {
      const res = await confirmGet(
        new Request("http://localhost:3000/api/subscribe/confirm?token=invalid.sig", {
          headers: { "x-real-ip": sharedIp },
        }),
      );
      expect(res.status).toBe(400);
    }

    const blocked = await confirmGet(
      new Request("http://localhost:3000/api/subscribe/confirm?token=invalid.sig", {
        headers: { "x-real-ip": sharedIp },
      }),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("broadcastNewPost", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv(
      "RESEND_FROM_EMAIL",
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
    );
    vi.stubEnv("RESEND_SEGMENT_ID", "seg_123");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("skips broadcasting when required Resend env vars are missing", async () => {
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    const result = await broadcastNewPost({
      id: "hello",
      title: "Hello",
      date: "2026-12-05",
      summary: "Summary",
      content: ["Body"],
      status: "published",
    });
    expect(result.status).toBe("skipped");
    expect(mockCreateBroadcast).not.toHaveBeenCalled();
  });

  it("broadcasts a newly published post with escaped HTML and unsubscribe link", async () => {
    mockCreateBroadcast.mockResolvedValue({
      data: { id: "bc_123" },
      error: null,
    });

    const result = await broadcastNewPost({
      id: "going-zero-to-one",
      title: "Going -1 -> 0",
      date: "2026-12-05",
      summary: "Summary",
      content: [
        "First <script>alert(1)</script> paragraph.",
        { heading: "Next section" },
        "Second paragraph.",
      ],
      status: "published",
    });

    expect(result).toEqual({ status: "sent", id: "bc_123" });
    expect(mockCreateBroadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        segmentId: "seg_123",
        from: "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
        replyTo: "alexander@alexanderzwerner.com",
        subject: "Going -1 -> 0",
        send: true,
      }),
    );

    const payload = mockCreateBroadcast.mock.calls[0][0] as {
      html: string;
      text: string;
    };
    expect(payload.html).not.toContain("<script>");
    expect(payload.html).toContain("<h1");
    expect(payload.html).toContain("Going -1 -&gt; 0");
    expect(payload.html).toContain("Dec 5, 2026");
    expect(payload.html).toContain("<h2");
    expect(payload.html).toContain("&lt;script&gt;");
    expect(payload.html).toContain("{{{RESEND_UNSUBSCRIBE_URL}}}");
    expect(payload.html).toContain("/writing/going-zero-to-one");
    expect(payload.html).toContain("Read on alexanderzwerner.com");
    expect(payload.text).toContain("Going -1 -> 0");
    expect(payload.text).toContain("Dec 5, 2026");
    expect(payload.text).toContain("{{{RESEND_UNSUBSCRIBE_URL}}}");
  });

  it("returns failed status instead of throwing when Resend errors", async () => {
    mockCreateBroadcast.mockResolvedValue({
      data: null,
      error: { message: "Domain not verified" },
    });

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await broadcastNewPost({
      id: "hello",
      title: "Hello",
      date: "2026-12-05",
      summary: "Summary",
      content: ["Body"],
      status: "published",
    });
    errSpy.mockRestore();

    expect(result).toEqual({
      status: "failed",
      error: "Domain not verified",
    });
  });

  it("returns failed status instead of throwing when Resend broadcasts.create rejects", async () => {
    mockCreateBroadcast.mockRejectedValue(new Error("Network down"));

    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await broadcastNewPost({
      id: "hello",
      title: "Hello",
      date: "2026-12-05",
      summary: "Summary",
      content: ["Body"],
      status: "published",
    });
    errSpy.mockRestore();

    expect(result).toEqual({
      status: "failed",
      error: "Network down",
    });
  });
});

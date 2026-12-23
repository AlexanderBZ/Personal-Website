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

import { GET as confirmGet } from "@/app/api/subscribe/confirm/route";
import { POST } from "@/app/api/subscribe/route";
import {
  broadcastNewPost,
  createSubscribeToken,
  normalizeEmail,
  verifySubscribeToken,
} from "@/lib/resend";

const ORIGINAL_ENV = {
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
  RESEND_SEGMENT_ID: process.env.RESEND_SEGMENT_ID,
  SUBSCRIBE_TOKEN_SECRET: process.env.SUBSCRIBE_TOKEN_SECRET,
};

let ipCounter = 1;

function nextTestIp(): string {
  ipCounter += 1;
  return `198.51.100.${(ipCounter % 250) + 1}`;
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
    vi.clearAllMocks();
    mockVerifySameOrigin.mockResolvedValue(true);
    mockCheckBotId.mockResolvedValue({ isBot: false });
    mockGetContact.mockResolvedValue({
      data: null,
      error: { name: "not_found", message: "Contact not found" },
    });
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM_EMAIL =
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>";
    delete process.env.RESEND_SEGMENT_ID;
    delete process.env.SUBSCRIBE_TOKEN_SECRET;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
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
    const sharedIp = "203.0.113.42";

    for (let i = 0; i < 5; i += 1) {
      const res = await POST(
        makeRequest({ email: `reader${i}@example.com` }, sharedIp),
      );
      expect(res.status).toBe(200);
    }

    const blocked = await POST(
      makeRequest({ email: "reader5@example.com" }, sharedIp),
    );
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(mockSendEmail).toHaveBeenCalledTimes(5);
  });

  it("rejects oversized JSON payloads with 413 before parsing", async () => {
    const oversized = JSON.stringify({
      email: "reader@example.com",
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

  it("returns 503 when RESEND_API_KEY or RESEND_FROM_EMAIL is not configured", async () => {
    delete process.env.RESEND_API_KEY;
    const res1 = await POST(makeRequest({ email: "reader@example.com" }));
    expect(res1.status).toBe(503);

    process.env.RESEND_API_KEY = "re_test_key";
    delete process.env.RESEND_FROM_EMAIL;
    const res2 = await POST(makeRequest({ email: "reader@example.com" }));
    expect(res2.status).toBe(503);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });

  it("sends a signed confirmation email without creating a Resend contact yet", async () => {
    mockSendEmail.mockResolvedValue({
      data: { id: "confirm_email_1" },
      error: null,
    });

    const res = await POST(makeRequest({ email: "  Reader@Example.com " }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, pendingConfirmation: true });

    expect(mockCreateContact).not.toHaveBeenCalled();
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: "Alexander Zwerner <alexander@writing.alexanderzwerner.com>",
        to: "reader@example.com",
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
        email: "reader@example.com",
        unsubscribed: true,
      },
      error: null,
    });

    const res = await POST(makeRequest({ email: "reader@example.com" }));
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
      makeRequest({ email: "reader@example.com" }),
    );
    expect(sendFailRes.status).toBe(502);

    mockGetContact.mockResolvedValue({
      data: null,
      error: { message: "Rate limit exceeded", name: "rate_limit_exceeded" },
    });
    const getFailRes = await POST(makeRequest({ email: "reader@example.com" }));
    errSpy.mockRestore();

    expect(getFailRes.status).toBe(502);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });
});

describe("GET /api/subscribe/confirm (double opt-in verification)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetContact.mockResolvedValue({
      data: null,
      error: { name: "not_found", message: "Contact not found" },
    });
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM_EMAIL =
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>";
    delete process.env.RESEND_SEGMENT_ID;
    delete process.env.SUBSCRIBE_TOKEN_SECRET;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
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

  it("confirms a valid token, creates the Resend contact, and sends the welcome email", async () => {
    process.env.RESEND_SEGMENT_ID = "seg_123";
    mockCreateContact.mockResolvedValue({
      data: { id: "contact_1", object: "contact" },
      error: null,
    });
    mockSendEmail.mockResolvedValue({
      data: { id: "welcome_1" },
      error: null,
    });

    const token = createSubscribeToken("reader@example.com");
    const res = await confirmGet(
      new Request(
        `http://localhost:3000/api/subscribe/confirm?token=${encodeURIComponent(token)}`,
      ),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store, max-age=0");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await res.text()).toContain("Subscription confirmed");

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

  it("rejects missing or invalid tokens with 400 and creates no contact", async () => {
    const res = await confirmGet(
      new Request("http://localhost:3000/api/subscribe/confirm?token=invalid.sig"),
    );
    expect(res.status).toBe(400);
    expect(mockCreateContact).not.toHaveBeenCalled();
  });
});

describe("broadcastNewPost", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.RESEND_API_KEY = "re_test_key";
    process.env.RESEND_FROM_EMAIL =
      "Alexander Zwerner <alexander@writing.alexanderzwerner.com>";
    process.env.RESEND_SEGMENT_ID = "seg_123";
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(ORIGINAL_ENV)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it("skips broadcasting when required Resend env vars are missing", async () => {
    delete process.env.RESEND_FROM_EMAIL;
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

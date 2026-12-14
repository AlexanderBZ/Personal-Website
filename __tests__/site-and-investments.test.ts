import { describe, expect, it, vi } from "vitest";
import { investments, toInvestmentListItems } from "@/lib/portfolio";
import {
  createPageMetadata,
  serializeJsonLd,
  SITE_CONFIG,
} from "@/lib/site";

describe("lib/site", () => {
  it("exposes valid site configuration and mailto link", () => {
    expect(SITE_CONFIG.name).toBe("Alexander Zwerner");
    expect(SITE_CONFIG.url).toBe("https://www.alexanderzwerner.com");
    expect(SITE_CONFIG.links.github).toBe("https://github.com/AlexanderBZ");
    expect(SITE_CONFIG.links.mailto).toContain(
      "mailto:alexander@alexanderzwerner.com?subject=",
    );
  });

  it("builds website metadata with normalized canonical paths", () => {
    const meta = createPageMetadata({
      title: "Writing",
      description: "Essays and notes.",
      path: "writing",
    });

    expect(meta.title).toBe("Writing");
    expect(meta.description).toBe("Essays and notes.");
    expect(meta.alternates?.canonical).toBe("/writing");
    expect(meta.openGraph).toMatchObject({
      title: `Writing | ${SITE_CONFIG.name}`,
      description: "Essays and notes.",
      url: "/writing",
      type: "website",
    });
  });

  it("builds article metadata with author and publishedTime", () => {
    const meta = createPageMetadata({
      title: "Hello Again",
      description: "Why I redesigned this site.",
      path: "/writing/hello-again",
      type: "article",
      publishedTime: "2026-04-05",
    });

    expect(meta.alternates?.canonical).toBe("/writing/hello-again");
    expect(meta.openGraph).toMatchObject({
      title: "Hello Again",
      type: "article",
      authors: [SITE_CONFIG.name],
      publishedTime: "2026-04-05",
    });
  });

  it("escapes '<' in serializeJsonLd to prevent script tag breakout XSS", () => {
    const serialized = serializeJsonLd({
      headline: "</script><script>alert(1)</script>",
      safe: "Hello & welcome",
    });

    expect(serialized).not.toContain("</script>");
    expect(serialized).not.toContain("<");
    expect(serialized).toContain("\\u003c/script>");
    expect(JSON.parse(serialized)).toEqual({
      headline: "</script><script>alert(1)</script>",
      safe: "Hello & welcome",
    });
  });
});

describe("instrumentation-client", () => {
  it("protects POST /api/subscribe with BotID and initializes PostHog deferred", async () => {
    const mockInitBotId = vi.fn();
    const mockInitPostHogDeferred = vi.fn();

    vi.resetModules();
    vi.doMock("botid/client/core", () => ({
      initBotId: mockInitBotId,
    }));
    vi.doMock("@/lib/posthog-client", () => ({
      initPostHogDeferred: mockInitPostHogDeferred,
    }));

    await import("@/instrumentation-client");

    expect(mockInitBotId).toHaveBeenCalledWith({
      protect: [{ path: "/api/subscribe", method: "POST" }],
    });
    expect(mockInitPostHogDeferred).toHaveBeenCalledTimes(1);

    vi.doUnmock("botid/client/core");
    vi.doUnmock("@/lib/posthog-client");
  });
});

describe("lib/portfolio", () => {
  it("maps investments into SectionListItem records", () => {
    expect(investments.length).toBeGreaterThan(0);

    const mapped = toInvestmentListItems([
      {
        name: "AstroForge",
        description: "Series B",
        href: "https://www.astroforge.com/",
      },
      {
        name: "Stealth Co",
        description: "Seed",
      },
    ]);

    expect(mapped).toEqual([
      {
        id: "AstroForge",
        title: "AstroForge",
        meta: "Series B",
        href: "https://www.astroforge.com/",
        external: true,
      },
      {
        id: "Stealth Co",
        title: "Stealth Co",
        meta: "Seed",
        href: undefined,
        external: false,
      },
    ]);
  });
});


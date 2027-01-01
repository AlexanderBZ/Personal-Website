import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "@/next.config.js";
import { config as proxyConfig, proxy } from "@/proxy";

describe("Security headers & CSP", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("proxy.ts (/studio per-request nonce CSP)", () => {
    it("generates a unique base64 nonce per request and sets strict CSP headers in production", () => {
      vi.stubEnv("NODE_ENV", "production");

      const req1 = new NextRequest("https://www.alexanderzwerner.com/studio", {
        headers: { "x-custom-header": "keep-me" },
      });
      const req2 = new NextRequest("https://www.alexanderzwerner.com/studio");

      const res1 = proxy(req1);
      const res2 = proxy(req2);

      const csp1 = res1.headers.get("Content-Security-Policy");
      const csp2 = res2.headers.get("Content-Security-Policy");
      expect(csp1).toBeTruthy();
      expect(csp2).toBeTruthy();

      const nonce1 = csp1?.match(/'nonce-([^']+)'/)?.[1];
      const nonce2 = csp2?.match(/'nonce-([^']+)'/)?.[1];
      expect(nonce1).toBeTruthy();
      expect(nonce2).toBeTruthy();
      expect(nonce1).not.toBe(nonce2);

      // Strict script-src: nonce + strict-dynamic, no unsafe-inline or unsafe-eval in production
      const scriptSrc = csp1
        ?.split(";")
        .map((d) => d.trim())
        .find((d) => d.startsWith("script-src "));
      expect(scriptSrc).toContain(`'nonce-${nonce1}'`);
      expect(scriptSrc).toContain("'strict-dynamic'");
      expect(scriptSrc).not.toContain("'unsafe-inline'");
      expect(scriptSrc).not.toContain("'unsafe-eval'");

      // Hardening directives
      expect(csp1).toContain("object-src 'none'");
      expect(csp1).toContain("frame-ancestors 'none'");
      expect(csp1).toContain("base-uri 'self'");
      expect(csp1).toContain("form-action 'self'");
      expect(csp1).toContain("upgrade-insecure-requests");

      // NextResponse.next() forwards x-nonce and existing headers to the route
      expect(res1.headers.get("x-middleware-request-x-nonce")).toBe(nonce1);
      expect(res1.headers.get("x-middleware-request-x-custom-header")).toBe(
        "keep-me",
      );
      expect(
        res1.headers.get("x-middleware-request-content-security-policy"),
      ).toBe(csp1);
    });

    it("allows unsafe-eval and omits upgrade-insecure-requests in development", () => {
      vi.stubEnv("NODE_ENV", "development");

      const req = new NextRequest("http://localhost:3000/studio");
      const res = proxy(req);
      const csp = res.headers.get("Content-Security-Policy") ?? "";

      expect(csp).toContain("'unsafe-eval'");
      expect(csp).not.toContain("upgrade-insecure-requests");
    });

    it("keeps strict CSP when NODE_ENV is unset or non-development", () => {
      for (const envValue of ["", "staging"]) {
        vi.stubEnv("NODE_ENV", envValue);
        const req = new NextRequest("https://www.alexanderzwerner.com/studio");
        const res = proxy(req);
        const csp = res.headers.get("Content-Security-Policy") ?? "";

        expect(csp).not.toContain("'unsafe-eval'");
        expect(csp).toContain("upgrade-insecure-requests");
      }
    });

    it("matches /studio routes unconditionally (including prefetch headers) and non-API/ingest trailing-slash routes", () => {
      expect(proxyConfig.matcher).toEqual([
        {
          source: "/studio",
        },
        {
          source: "/studio/:path*",
        },
        {
          source: "/((?!ingest/|api/).+)/",
        },
      ]);

      vi.stubEnv("NODE_ENV", "production");
      const prefetchReq = new NextRequest(
        "https://www.alexanderzwerner.com/studio",
        {
          headers: {
            "next-router-prefetch": "1",
            purpose: "prefetch",
          },
        },
      );
      const prefetchRes = proxy(prefetchReq);
      expect(prefetchRes.headers.get("Content-Security-Policy")).toContain(
        "'strict-dynamic'",
      );
    });

    it("permanently redirects trailing-slash public URLs in linear time while leaving /ingest/ untouched", () => {
      const trailingReq = new NextRequest(
        "https://www.alexanderzwerner.com/writing/?ref=hn",
      );
      const trailingRes = proxy(trailingReq);
      expect(trailingRes.status).toBe(308);
      expect(trailingRes.headers.get("location")).toBe(
        "https://www.alexanderzwerner.com/writing?ref=hn",
      );

      const multiSlashReq = new NextRequest(
        "https://www.alexanderzwerner.com/writing///",
      );
      const multiSlashRes = proxy(multiSlashReq);
      expect(multiSlashRes.status).toBe(308);
      expect(multiSlashRes.headers.get("location")).toBe(
        "https://www.alexanderzwerner.com/writing",
      );

      const ingestReq = new NextRequest(
        "https://www.alexanderzwerner.com/ingest/e/",
      );
      const ingestRes = proxy(ingestReq);
      expect(ingestRes.status).toBe(200);
    });
  });

  describe("next.config.js headers()", () => {
    async function getHeaderRules() {
      expect(nextConfig.headers).toBeTypeOf("function");
      return nextConfig.headers!();
    }

    it("sets global security headers on all routes and disables X-Powered-By", async () => {
      expect(nextConfig.poweredByHeader).toBe(false);

      const headerRules = await getHeaderRules();
      const globalRule = headerRules.find((r) => r.source === "/(.*)");
      expect(globalRule).toBeDefined();

      const map = new Map(
        globalRule!.headers.map((h) => [h.key.toLowerCase(), h.value]),
      );
      expect(map.get("x-frame-options")).toBe("DENY");
      expect(map.get("x-content-type-options")).toBe("nosniff");
      expect(map.get("referrer-policy")).toBe(
        "strict-origin-when-cross-origin",
      );
      expect(map.get("cross-origin-opener-policy")).toBe("same-origin");
      expect(map.get("permissions-policy")).toContain("camera=()");
      expect(map.get("strict-transport-security")).toContain("max-age=");
    });

    it("applies static CSP to public routes while excluding /studio", async () => {
      const headerRules = await getHeaderRules();
      const cspRule = headerRules.find((r) =>
        r.headers.some((h) => h.key === "Content-Security-Policy"),
      );
      expect(cspRule).toBeDefined();

      const pattern = new RegExp(`^${cspRule!.source}$`);
      expect(pattern.test("/")).toBe(true);
      expect(pattern.test("/writing")).toBe(true);
      expect(pattern.test("/writing/studio-notes")).toBe(true);
      expect(pattern.test("/portfolio")).toBe(true);
      expect(pattern.test("/studio")).toBe(false);
      expect(pattern.test("/studio/settings")).toBe(false);

      const csp = cspRule!.headers.find(
        (h) => h.key === "Content-Security-Policy",
      )!.value;
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("base-uri 'self'");
      expect(csp).toContain("form-action 'self'");
    });

    it("sets noindex, no-store, and same-origin CORP headers on /studio and auth/studio API routes", async () => {
      const headerRules = await getHeaderRules();
      const protectedSources = [
        "/studio",
        "/studio/:path*",
        "/api/studio/:path*",
        "/api/auth/:path*",
      ];

      for (const source of protectedSources) {
        const rule = headerRules.find((r) => r.source === source);
        expect(rule, `missing no-cache rule for ${source}`).toBeDefined();
        const map = new Map(rule!.headers.map((h) => [h.key, h.value]));
        expect(map.get("X-Robots-Tag")).toBe("noindex, nofollow, noarchive");
        expect(map.get("Cache-Control")).toBe("no-store, max-age=0");
        expect(map.get("Cross-Origin-Resource-Policy")).toBe("same-origin");
      }
    });
  });
});

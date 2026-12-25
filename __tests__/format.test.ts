import { describe, expect, it } from "vitest";
import {
  formatLongDate,
  formatPostDate,
  getTodayIso,
  isPostPublished,
  isValidIsoDate,
  slugify,
  textToBlocks,
  toPostListItems,
  type WritingPost,
} from "@/lib/format";
import {
  parseInlineMarkdown,
  serializeInlineNodes,
} from "@/lib/inline-format";

describe("lib/format", () => {
  describe("slugify", () => {
    it("converts titles and headings into lowercase hyphenated slugs", () => {
      expect(slugify("Hello Again")).toBe("hello-again");
      expect(slugify("What's in it for 2026?")).toBe("whats-in-it-for-2026");
      expect(slugify("  ---Multiple   Spaces & Symbols!---  ")).toBe(
        "multiple-spaces-symbols",
      );
    });

    it("returns an empty string for symbol-only input", () => {
      expect(slugify("!!!")).toBe("");
      expect(slugify("")).toBe("");
    });

    it("handles curly apostrophes and long hyphen runs in linear time", () => {
      expect(slugify("Alexander’s Notes")).toBe("alexanders-notes");
      expect(slugify(`${"-".repeat(50_000)}a${"-".repeat(50_000)}`)).toBe("a");
    });
  });

  describe("textToBlocks", () => {
    it("parses paragraphs and ## headings from plain text", () => {
      const text =
        "First paragraph of the essay.\n\n## Section One\n\nSecond paragraph under section one.";
      expect(textToBlocks(text)).toEqual([
        "First paragraph of the essay.",
        { heading: "Section One" },
        "Second paragraph under section one.",
      ]);
    });

    it("normalizes single-# headings and collapses intra-paragraph newlines", () => {
      const raw = "# Top Heading\n\nLine one\nline two\n\n##   \n\nFinal line";
      expect(textToBlocks(raw)).toEqual([
        { heading: "Top Heading" },
        "Line one line two",
        "Final line",
      ]);
    });
  });

  describe("date validation and formatting", () => {
    it("validates strict YYYY-MM-DD calendar dates including leap years", () => {
      expect(isValidIsoDate("2026-11-11")).toBe(true);
      expect(isValidIsoDate("2024-02-29")).toBe(true); // leap year
      expect(isValidIsoDate("2025-02-29")).toBe(false); // non-leap year
      expect(isValidIsoDate("2026-02-30")).toBe(false);
      expect(isValidIsoDate("2026-13-01")).toBe(false);
      expect(isValidIsoDate("2026-00-10")).toBe(false);
      expect(isValidIsoDate("11/11/2026")).toBe(false);
    });

    it("formats valid ISO dates and returns invalid strings unchanged", () => {
      expect(formatLongDate("2026-11-11")).toBe("11 November, 2026");
      expect(formatLongDate("invalid")).toBe("invalid");

      expect(formatPostDate("2026-04-05")).toBe("Apr 5, 2026");
      expect(formatPostDate("invalid")).toBe("invalid");

      expect(isValidIsoDate(getTodayIso())).toBe(true);
    });
  });

  describe("toPostListItems", () => {
    it("maps WritingPost objects into SectionList-ready items", () => {
      const posts: WritingPost[] = [
        {
          id: "hello-again",
          title: "Hello Again",
          date: "2026-04-05",
          summary: "Summary",
          content: ["Hello world"],
        },
      ];

      expect(toPostListItems(posts)).toEqual([
        {
          id: "hello-again",
          title: "Hello Again",
          meta: "Apr 5, 2026",
          dateTime: "2026-04-05",
          href: "/writing/hello-again",
        },
      ]);
    });
  });

  describe("isPostPublished", () => {
    it("treats missing status and published status as published, and draft as unpublished", () => {
      const base: WritingPost = {
        id: "sample",
        title: "Sample",
        date: "2026-11-11",
        summary: "",
        content: ["Hello"],
      };

      expect(isPostPublished(base)).toBe(true);
      expect(isPostPublished({ ...base, status: "published" })).toBe(true);
      expect(isPostPublished({ ...base, status: "draft" })).toBe(false);
    });
  });

  describe("parseInlineMarkdown resilience", () => {
    it("handles deeply nested and unclosed delimiters without stack overflow or quadratic stalls", () => {
      const pathologicalInputs = [
        "*".repeat(50_000),
        "**".repeat(25_000),
        "[".repeat(2000) + "x" + "](https://example.com)".repeat(2000),
        "[".repeat(50_000),
        "[".repeat(50_000) + "]",
        "*a ".repeat(10_000),
        "<u>".repeat(20_000),
        "**a ".repeat(3000) + "x" + " a**".repeat(3000),
        "~~a ".repeat(3000) + "x" + " a~~".repeat(3000),
        "`a ``b ".repeat(5000),
      ];

      const start = performance.now();
      for (const input of pathologicalInputs) {
        const ast = parseInlineMarkdown(input);
        expect(ast.length).toBeGreaterThan(0);
        expect(() => serializeInlineNodes(ast)).not.toThrow();
      }
      expect(performance.now() - start).toBeLessThan(2000);
    });
  });
});


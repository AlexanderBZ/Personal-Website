import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  COMPONENTS,
  CSS_PRIMITIVES,
  NOT_EXPORTED,
} from "../design-system/system.ts";
import {
  checkFile,
  checkGeneratedDocsFreshness,
  runCheck,
} from "../scripts/ds/check.ts";
import {
  getDocs,
  listExports,
  listTokens,
  searchDocs,
} from "../scripts/ds/core.ts";
import { extractTokens } from "../scripts/ds/generate.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

describe("AGENTS.md guardrails", () => {
  const agentsPath = path.join(REPO_ROOT, "AGENTS.md");
  const agentsContent = fs.readFileSync(agentsPath, "utf8");
  const lines = agentsContent.trimEnd().split("\n");

  it("stays under 60 lines so it remains a concise router", () => {
    expect(lines.length).toBeLessThan(60);
  });

  it("includes the exact ds check completion rule", () => {
    expect(agentsContent).toContain(
      "A task is not complete until `npm run ds -- check` passes.",
    );
  });

  it("links to existing UI build and review skills", () => {
    const buildSkill = ".claude/skills/build-ui/SKILL.md";
    const reviewSkill = ".claude/skills/review-ui/SKILL.md";
    expect(agentsContent).toContain(buildSkill);
    expect(agentsContent).toContain(reviewSkill);
    expect(fs.existsSync(path.join(REPO_ROOT, buildSkill))).toBe(true);
    expect(fs.existsSync(path.join(REPO_ROOT, reviewSkill))).toBe(true);
  });
});

describe("design system single source of truth", () => {
  const componentNames = new Set(COMPONENTS.map((c) => c.name));
  const primitiveNames = new Set(CSS_PRIMITIVES.map((p) => p.className));

  it("every registered component exists on disk", () => {
    for (const comp of COMPONENTS) {
      expect(fs.existsSync(path.join(REPO_ROOT, comp.sourcePath))).toBe(true);
    }
  });

  it("known hallucinations are not exported and their replacements exist", () => {
    for (const entry of NOT_EXPORTED) {
      expect(componentNames.has(entry.name)).toBe(false);
      expect(
        fs.existsSync(
          path.join(REPO_ROOT, "components", `${entry.name}.tsx`),
        ),
      ).toBe(false);
      expect(
        componentNames.has(entry.replacement) ||
          primitiveNames.has(entry.replacement),
      ).toBe(true);
    }
  });

  it("generated docs on disk match source code byte-for-byte", () => {
    expect(checkGeneratedDocsFreshness(REPO_ROOT)).toEqual([]);
  });

  it("extracts :root CSS tokens from app/globals.css", () => {
    const tokens = extractTokens(REPO_ROOT);
    const names = tokens.map((t) => t.name);
    expect(names).toContain("--body-color");
    expect(names).toContain("--body-bg");
    expect(names).toContain("--muted");
    expect(names).toContain("--hairline");
  });
});

describe("ds CLI retrieval commands", () => {
  it("returns focused docs for a real component", () => {
    const res = getDocs(REPO_ROOT, "PageLayout");
    expect(res.ok).toBe(true);
    expect(res.output).toContain("# PageLayout");
    expect(res.output).toContain("| `title` |");
    expect(res.output).not.toContain("# SectionList");
  });

  it("redirects known hallucinations to valid replacements", () => {
    const res = getDocs(REPO_ROOT, "Box");
    expect(res.ok).toBe(false);
    expect(res.output).toContain("Box is not a component");
    expect(res.output).toContain("PageLayout");
  });

  it("searches across components, primitives, and tokens", () => {
    const res = searchDocs(REPO_ROOT, "hairline");
    expect(res.ok).toBe(true);
    expect(res.output).toContain("--hairline");
    expect(res.output).toContain("SectionList");
  });

  it("lists exports and tokens", () => {
    expect(listExports().output).toContain("PageLayout");
    expect(listExports().output).toContain("Not exported");
    expect(listTokens(REPO_ROOT).output).toContain("--body-color");
  });
});

describe("ds check static analyzer", () => {
  it("passes cleanly on the entire repository", () => {
    const report = runCheck(REPO_ROOT);
    expect(report.violations).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it("flags raw hex colors, arbitrary px classes, hallucinated imports, and missing PageLayout", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ds-check-test-"));
    try {
      const badPage = path.join(tmpDir, "app", "bad", "page.tsx");
      fs.mkdirSync(path.dirname(badPage), { recursive: true });
      fs.writeFileSync(
        badPage,
        `import "@/app/globals.css";
import Box from "@/components/Box";

export default function BadPage() {
  return (
    <div style={{ color: "#ff0000" }} className="p-[16px] text-[#111]">
      <Box />
      <a href="https://example.com" target="_blank">External</a>
    </div>
  );
}
`,
        "utf8",
      );

      const violations = checkFile(tmpDir, "app/bad/page.tsx");
      const rules = violations.map((v) => v.rule);
      expect(rules).toContain("ds/single-stylesheet-import");
      expect(rules).toContain("ds/no-hallucinated-import");
      expect(rules).toContain("ds/no-raw-color");
      expect(rules).toContain("ds/no-arbitrary-px");
      expect(rules).toContain("ds/safe-external-links");
      expect(rules).toContain("ds/subpage-uses-page-layout");
      expect(rules).toContain("ds/subpage-uses-page-metadata");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

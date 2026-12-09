import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  CHECK_CONFIG,
  NOT_EXPORTED,
  ROOT_LAYOUT_PATH,
} from "../../design-system/system.ts";
import { buildGeneratedDocs } from "./generate.ts";

export interface CheckViolation {
  file: string;
  line: number;
  rule: string;
  message: string;
}

export interface CheckReport {
  ok: boolean;
  checkedFiles: number;
  violations: CheckViolation[];
}

const RAW_HEX_REGEX = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/;
const RAW_RGB_REGEX = /\brgba?\s*\(/i;
const ARBITRARY_COLOR_CLASS_REGEX =
  /\b(?:text|bg|border|fill|stroke|outline|ring)-\[(?:#[0-9a-fA-F]{3,8}|rgba?\([^\]]+\))\]/;
const ARBITRARY_PX_CLASS_REGEX =
  /\b(?:text|p|px|py|pt|pr|pb|pl|m|mx|my|mt|mr|mb|ml|gap|space-x|space-y|w|h|min-w|max-w|min-h|max-h|rounded)-\[\d+(?:\.\d+)?px\]/;

const HALLUCINATED_NAMES = new Set(NOT_EXPORTED.map((entry) => entry.name));

function normalizeRelPath(repoRoot: string, filePath: string): string {
  const abs = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(repoRoot, filePath);
  return path.relative(repoRoot, abs).split(path.sep).join("/");
}

export function isScopedUiFile(relPath: string): boolean {
  if (!/\.(?:ts|tsx)$/.test(relPath)) return false;
  const inIncluded = CHECK_CONFIG.includeDirs.some(
    (dir) => relPath === dir || relPath.startsWith(`${dir}/`),
  );
  if (!inIncluded) return false;
  return !CHECK_CONFIG.excludePatterns.some(
    (pattern) => relPath === pattern || relPath.includes(pattern),
  );
}

function collectScopedFiles(repoRoot: string): string[] {
  const results: string[] = [];

  function walk(dirAbs: string) {
    if (!fs.existsSync(dirAbs)) return;
    for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      const full = path.join(dirAbs, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const rel = normalizeRelPath(repoRoot, full);
        if (isScopedUiFile(rel)) {
          results.push(rel);
        }
      }
    }
  }

  for (const dir of CHECK_CONFIG.includeDirs) {
    walk(path.join(repoRoot, dir));
  }

  return results.sort();
}

function getLine(sourceFile: ts.SourceFile, node: ts.Node): number {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function extractStringLiterals(node: ts.Node): string[] {
  const strings: string[] = [];
  function visit(n: ts.Node) {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      strings.push(n.text);
    } else if (ts.isTemplateExpression(n)) {
      strings.push(n.head.text);
      for (const span of n.templateSpans) {
        strings.push(span.literal.text);
        visit(span.expression);
      }
      return;
    }
    ts.forEachChild(n, visit);
  }
  visit(node);
  return strings;
}

function checkImports(
  sourceFile: ts.SourceFile,
  relPath: string,
  violations: CheckViolation[],
) {
  ts.forEachChild(sourceFile, (node) => {
    if (!ts.isImportDeclaration(node)) return;
    if (!ts.isStringLiteral(node.moduleSpecifier)) return;

    const spec = node.moduleSpecifier.text;
    const line = getLine(sourceFile, node);

    // 1. globals.css imported only once in app/layout.tsx
    if (
      (spec === "./globals.css" || spec.endsWith("/globals.css")) &&
      relPath !== ROOT_LAYOUT_PATH
    ) {
      violations.push({
        file: relPath,
        line,
        rule: "ds/single-stylesheet-import",
        message: `Import globals.css only in ${ROOT_LAYOUT_PATH}.`,
      });
    }

    // 2. Hallucinated component imports (e.g. @/components/Box, @/components/Card)
    const compMatch = spec.match(/^@\/components\/([A-Za-z0-9_-]+)$/);
    if (compMatch && HALLUCINATED_NAMES.has(compMatch[1])) {
      const entry = NOT_EXPORTED.find((e) => e.name === compMatch[1]);
      violations.push({
        file: relPath,
        line,
        rule: "ds/no-hallucinated-import",
        message: `"${compMatch[1]}" is not exported by this design system. Use ${entry?.replacement ?? "an exported component"} (run: npm run ds -- exports).`,
      });
    }
  });
}

function checkJsxNode(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  relPath: string,
  allowRawHex: boolean,
  violations: CheckViolation[],
) {
  // Check JSX attributes: style={{ ... }} and className="..."
  if (ts.isJsxAttribute(node) && ts.isIdentifier(node.name)) {
    const attrName = node.name.text;
    const line = getLine(sourceFile, node);

    if (attrName === "style" && node.initializer && !allowRawHex) {
      const strings = extractStringLiterals(node.initializer);
      for (const value of strings) {
        if (RAW_HEX_REGEX.test(value) || RAW_RGB_REGEX.test(value)) {
          violations.push({
            file: relPath,
            line,
            rule: "ds/no-raw-color",
            message: `Avoid raw color "${value}" in inline style. Use CSS tokens from app/globals.css (run: npm run ds -- tokens list).`,
          });
        }
      }
    }

    if (attrName === "className" && node.initializer) {
      const strings = extractStringLiterals(node.initializer);
      for (const value of strings) {
        const colorMatch = value.match(ARBITRARY_COLOR_CLASS_REGEX);
        if (colorMatch && !allowRawHex) {
          violations.push({
            file: relPath,
            line,
            rule: "ds/no-raw-color",
            message: `Avoid arbitrary color class "${colorMatch[0]}". Use CSS tokens or classes from app/globals.css.`,
          });
        }
        const pxMatch = value.match(ARBITRARY_PX_CLASS_REGEX);
        if (pxMatch) {
          violations.push({
            file: relPath,
            line,
            rule: "ds/no-arbitrary-px",
            message: `Avoid arbitrary pixel class "${pxMatch[0]}". Use design system classes or semantic styles in app/globals.css.`,
          });
        }
      }
    }
  }

  // Check external <a target="_blank"> has rel containing noopener and noreferrer
  if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
    if (ts.isIdentifier(node.tagName) && node.tagName.text === "a") {
      let hasBlankTarget = false;
      let relValue = "";
      for (const prop of node.attributes.properties) {
        if (!ts.isJsxAttribute(prop) || !ts.isIdentifier(prop.name)) continue;
        if (prop.name.text === "target" && prop.initializer) {
          const vals = extractStringLiterals(prop.initializer);
          if (vals.includes("_blank")) hasBlankTarget = true;
        }
        if (prop.name.text === "rel" && prop.initializer) {
          relValue = extractStringLiterals(prop.initializer).join(" ");
        }
      }
      if (
        hasBlankTarget &&
        (!relValue.includes("noopener") || !relValue.includes("noreferrer"))
      ) {
        violations.push({
          file: relPath,
          line: getLine(sourceFile, node),
          rule: "ds/safe-external-links",
          message:
            'External links with target="_blank" must include rel="noopener noreferrer".',
        });
      }
    }
  }
}

function checkSubpageConventions(
  sourceFile: ts.SourceFile,
  relPath: string,
  violations: CheckViolation[],
) {
  const isPublicSubpage =
    /^app\/.+\/page\.tsx$/.test(relPath) && relPath !== "app/page.tsx";
  if (!isPublicSubpage) return;

  const text = sourceFile.getText();
  let usesPageLayout = false;
  let usesPageMetadata = false;

  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (ts.isIdentifier(node.tagName) && node.tagName.text === "PageLayout") {
        usesPageLayout = true;
      }
    }
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "createPageMetadata"
    ) {
      usesPageMetadata = true;
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);

  if (!usesPageLayout) {
    violations.push({
      file: relPath,
      line: 1,
      rule: "ds/subpage-uses-page-layout",
      message:
        "Public subpages must wrap their content in <PageLayout> (see: npm run ds -- docs get PageLayout).",
    });
  }

  if (!usesPageMetadata && !text.includes("generateMetadata")) {
    violations.push({
      file: relPath,
      line: 1,
      rule: "ds/subpage-uses-page-metadata",
      message:
        "Public subpages must define metadata using createPageMetadata() from @/lib/site.",
    });
  }
}

/**
 * Checks a single TSX/TS file against all design system rules.
 */
export function checkFile(
  repoRoot: string,
  filePath: string,
): CheckViolation[] {
  const relPath = normalizeRelPath(repoRoot, filePath);
  const absPath = path.resolve(repoRoot, relPath);
  if (!fs.existsSync(absPath)) {
    return [
      {
        file: relPath,
        line: 1,
        rule: "ds/file-exists",
        message: `File not found: ${relPath}`,
      },
    ];
  }

  const sourceText = fs.readFileSync(absPath, "utf8");
  const sourceFile = ts.createSourceFile(
    absPath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    relPath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );

  const violations: CheckViolation[] = [];
  const allowRawHex = (CHECK_CONFIG.allowRawHexInFiles as readonly string[]).includes(
    relPath,
  );

  checkImports(sourceFile, relPath, violations);

  function walk(node: ts.Node) {
    checkJsxNode(node, sourceFile, relPath, allowRawHex, violations);
    ts.forEachChild(node, walk);
  }
  walk(sourceFile);

  checkSubpageConventions(sourceFile, relPath, violations);

  return violations;
}

/**
 * Checks that generated docs on disk match what `buildGeneratedDocs` produces.
 */
export function checkGeneratedDocsFreshness(
  repoRoot: string,
): CheckViolation[] {
  const expected = buildGeneratedDocs(repoRoot);
  const violations: CheckViolation[] = [];

  for (const [relPath, expectedContent] of expected.entries()) {
    const absPath = path.join(repoRoot, relPath);
    if (!fs.existsSync(absPath)) {
      violations.push({
        file: relPath,
        line: 1,
        rule: "ds/docs-fresh",
        message: `Missing generated doc "${relPath}". Run: npm run ds -- generate`,
      });
      continue;
    }
    const actual = fs.readFileSync(absPath, "utf8");
    if (actual !== expectedContent) {
      violations.push({
        file: relPath,
        line: 1,
        rule: "ds/docs-fresh",
        message: `Generated doc "${relPath}" is out of date. Run: npm run ds -- generate`,
      });
    }
  }

  return violations;
}

/**
 * Runs deterministic design system checks on the given files (or all scoped
 * UI files + generated docs freshness when no file list is given).
 */
export function runCheck(
  repoRoot: string,
  targetFiles: string[] = [],
): CheckReport {
  const isFullCheck = targetFiles.length === 0;
  const filesToCheck = isFullCheck
    ? collectScopedFiles(repoRoot)
    : targetFiles
        .map((f) => normalizeRelPath(repoRoot, f))
        .filter((rel) => /\.(?:ts|tsx)$/.test(rel));

  const violations: CheckViolation[] = [];
  for (const rel of filesToCheck) {
    violations.push(...checkFile(repoRoot, rel));
  }

  if (isFullCheck) {
    violations.push(...checkGeneratedDocsFreshness(repoRoot));
  }

  return {
    ok: violations.length === 0,
    checkedFiles: filesToCheck.length,
    violations,
  };
}

export function formatCheckReport(report: CheckReport): string {
  if (report.ok) {
    return `ds check passed (${report.checkedFiles} file${report.checkedFiles === 1 ? "" : "s"} checked, 0 violations).`;
  }

  const lines = [
    `ds check failed with ${report.violations.length} violation${report.violations.length === 1 ? "" : "s"}:`,
    "",
  ];
  for (const v of report.violations) {
    lines.push(`- ${v.file}:${v.line} [${v.rule}] ${v.message}`);
  }
  return lines.join("\n");
}

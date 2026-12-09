import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { checkFile, type CheckViolation } from "../scripts/ds/check.ts";

interface IntentRule {
  /** JSX element tag name to match (e.g. "PageLayout", "h1", "SubscribeForm"). */
  element?: string;
  /** Function call identifier to match (e.g. "createPageMetadata"). */
  call?: string;
  /** Required JSX attribute string values (or `true` for presence). */
  props?: Record<string, string | boolean>;
  /** Exact required match count. */
  count?: number;
  /** Minimum required match count (defaults to 1 when `count` is omitted). */
  minCount?: number;
  /** Rule identifier for reporting. */
  rule: string;
}

export interface EvalTask {
  id: string;
  prompt: string;
  target: string;
  intent: IntentRule[];
}

interface UnmetIntent {
  rule: string;
  reason: string;
}

export interface EvalScoreResult {
  passed: boolean;
  targetExists: boolean;
  checkViolations: CheckViolation[];
  unmetIntents: UnmetIntent[];
}

interface ParsedElement {
  name: string;
  props: Map<string, string | boolean>;
}

function parseJsxAndCalls(sourceFile: ts.SourceFile): {
  elements: ParsedElement[];
  calls: string[];
} {
  const elements: ParsedElement[] = [];
  const calls: string[] = [];

  function readAttrValue(
    attr: ts.JsxAttribute,
  ): string | boolean {
    if (!attr.initializer) return true;
    if (ts.isStringLiteral(attr.initializer)) {
      return attr.initializer.text;
    }
    if (
      ts.isJsxExpression(attr.initializer) &&
      attr.initializer.expression
    ) {
      const expr = attr.initializer.expression;
      if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
        return expr.text;
      }
      if (expr.kind === ts.SyntaxKind.TrueKeyword) return true;
      if (expr.kind === ts.SyntaxKind.FalseKeyword) return false;
      return expr.getText(sourceFile);
    }
    return true;
  }

  function visit(node: ts.Node) {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(sourceFile);
      const props = new Map<string, string | boolean>();
      for (const prop of node.attributes.properties) {
        if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name)) {
          props.set(prop.name.text, readAttrValue(prop));
        }
      }
      elements.push({ name, props });
    } else if (ts.isCallExpression(node)) {
      calls.push(node.expression.getText(sourceFile));
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return { elements, calls };
}

function matchesProps(
  actual: Map<string, string | boolean>,
  expected: Record<string, string | boolean> | undefined,
): boolean {
  if (!expected) return true;
  for (const [key, expectedVal] of Object.entries(expected)) {
    if (!actual.has(key)) return false;
    const actualVal = actual.get(key);
    if (expectedVal === true) continue;
    if (actualVal !== expectedVal) return false;
  }
  return true;
}

/**
 * Scores a generated target file against `ds check` AND every task intent rule.
 */
export function scoreTarget(
  repoRoot: string,
  task: EvalTask,
  agentExitedCleanly = true,
): EvalScoreResult {
  const absTarget = path.resolve(repoRoot, task.target);
  if (!fs.existsSync(absTarget)) {
    return {
      passed: false,
      targetExists: false,
      checkViolations: [],
      unmetIntents: [
        { rule: "target/exists", reason: `Target file not found: ${task.target}` },
      ],
    };
  }

  const checkViolations = checkFile(repoRoot, task.target);
  const sourceText = fs.readFileSync(absTarget, "utf8");
  const sourceFile = ts.createSourceFile(
    absTarget,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  const { elements, calls } = parseJsxAndCalls(sourceFile);
  const unmetIntents: UnmetIntent[] = [];

  for (const rule of task.intent) {
    let matches = 0;

    if (rule.element) {
      matches = elements.filter(
        (el) => el.name === rule.element && matchesProps(el.props, rule.props),
      ).length;
    } else if (rule.call) {
      matches = calls.filter((c) => c === rule.call).length;
    }

    if (rule.count !== undefined) {
      if (matches !== rule.count) {
        unmetIntents.push({
          rule: rule.rule,
          reason: `Expected exactly ${rule.count} match(es) for ${rule.element ?? rule.call}, found ${matches}.`,
        });
      }
    } else {
      const min = rule.minCount ?? 1;
      if (matches < min) {
        unmetIntents.push({
          rule: rule.rule,
          reason: `Expected at least ${min} match(es) for ${rule.element ?? rule.call}, found ${matches}.`,
        });
      }
    }
  }

  const passed =
    agentExitedCleanly &&
    checkViolations.length === 0 &&
    unmetIntents.length === 0;

  return {
    passed,
    targetExists: true,
    checkViolations,
    unmetIntents,
  };
}

export function loadEvalTasks(repoRoot: string): EvalTask[] {
  const tasksDir = path.join(repoRoot, "evals", "tasks");
  if (!fs.existsSync(tasksDir)) return [];
  return fs
    .readdirSync(tasksDir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const raw = fs.readFileSync(path.join(tasksDir, file), "utf8");
      return JSON.parse(raw) as EvalTask;
    });
}

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  COMPONENTS,
  CSS_PRIMITIVES,
  DESIGN_SYSTEM_NAME,
  DESIGN_SYSTEM_SUMMARY,
  DOCS_DIR,
  NOT_EXPORTED,
  TOKEN_METADATA,
  TOKENS_CSS_PATH,
  type ComponentSpec,
} from "../../design-system/system.ts";

interface ExtractedProp {
  name: string;
  type: string;
  required: boolean;
  description: string;
}

export interface ExtractedToken {
  name: string;
  value: string;
  category: "color" | "typography" | "other";
  usage: string;
}

/**
 * Extracts `:root { --token: value; }` CSS custom properties from `app/globals.css`.
 */
export function extractTokens(repoRoot: string): ExtractedToken[] {
  const cssPath = path.join(repoRoot, TOKENS_CSS_PATH);
  const css = fs.readFileSync(cssPath, "utf8");
  const rootMatch = css.match(/:root\s*\{([\s\S]*?)\}/);
  if (!rootMatch) return [];

  const tokens: ExtractedToken[] = [];
  const declRegex = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  for (const match of rootMatch[1].matchAll(declRegex)) {
    const name = match[1].trim();
    const value = match[2].replace(/\s+/g, " ").trim();
    const meta = TOKEN_METADATA[name];
    tokens.push({
      name,
      value,
      category: meta?.category ?? "other",
      usage: meta?.usage ?? "CSS custom property defined in app/globals.css.",
    });
  }
  return tokens;
}

/**
 * Extracts component prop definitions and JSDoc comments from `<Name>Props`
 * in a component's `.tsx` source file using the TypeScript compiler API.
 */
function extractComponentProps(
  repoRoot: string,
  spec: ComponentSpec,
): ExtractedProp[] {
  const filePath = path.join(repoRoot, spec.sourcePath);
  const sourceText = fs.readFileSync(filePath, "utf8");
  const sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );

  const propsInterfaceName = `${spec.name}Props`;
  const props: ExtractedProp[] = [];

  function getJsDocComment(node: ts.Node): string {
    const jsDocs = (node as { jsDoc?: ts.JSDoc[] }).jsDoc;
    if (!jsDocs || jsDocs.length === 0) return "";
    const parts: string[] = [];
    for (const doc of jsDocs) {
      if (typeof doc.comment === "string") {
        parts.push(doc.comment.trim());
      } else if (Array.isArray(doc.comment)) {
        parts.push(
          doc.comment
            .map((part) => (typeof part.text === "string" ? part.text : ""))
            .join("")
            .trim(),
        );
      }
    }
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  ts.forEachChild(sourceFile, (node) => {
    if (
      ts.isInterfaceDeclaration(node) &&
      node.name.text === propsInterfaceName
    ) {
      for (const member of node.members) {
        if (!ts.isPropertySignature(member) || !member.name) continue;
        const name = member.name.getText(sourceFile);
        const type = member.type
          ? member.type.getText(sourceFile).replace(/\s+/g, " ").trim()
          : "unknown";
        const required = !member.questionToken;
        const description = getJsDocComment(member);
        props.push({ name, type, required, description });
      }
    }
  });

  return props;
}

function escapeMarkdownCell(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
}

function renderComponentMarkdown(
  spec: ComponentSpec,
  props: ExtractedProp[],
): string {
  const lines: string[] = [
    `# ${spec.name}`,
    "",
    `> ${spec.summary}`,
    "",
    `- **Import**: \`import ${spec.name} from "${spec.importPath}";\``,
    `- **Source**: \`${spec.sourcePath}\``,
  ];

  if (spec.exportedTypes && spec.exportedTypes.length > 0) {
    lines.push(
      `- **Exported types**: ${spec.exportedTypes.map((t) => `\`${t}\``).join(", ")}`,
    );
  }

  lines.push("", "## Usage", "", spec.usage, "");

  lines.push("## Props", "");
  if (props.length === 0) {
    lines.push("This component takes no props.", "");
  } else {
    lines.push("| Prop | Type | Required | Description |");
    lines.push("| --- | --- | --- | --- |");
    for (const prop of props) {
      lines.push(
        `| \`${prop.name}\` | \`${escapeMarkdownCell(prop.type)}\` | ${prop.required ? "Yes" : "No"} | ${escapeMarkdownCell(prop.description || "—")} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Do", "");
  for (const item of spec.dos) {
    lines.push(`- ${item}`);
  }
  lines.push("");

  lines.push("## Don't", "");
  for (const item of spec.donts) {
    lines.push(`- ${item}`);
  }
  lines.push("");

  lines.push("## Example", "", "```tsx", spec.example.trim(), "```", "");
  return lines.join("\n");
}

function renderTokensDoc(tokens: ExtractedToken[]): string {
  const lines: string[] = [
    `# ${DESIGN_SYSTEM_NAME} — Tokens & CSS Primitives`,
    "",
    `> Source of truth: \`${TOKENS_CSS_PATH}\`. Never hardcode raw hex colors or arbitrary pixel sizes in public UI components.`,
    "",
    "## CSS Custom Properties (`:root`)",
    "",
    "| Token | Category | Value | Usage |",
    "| --- | --- | --- | --- |",
  ];

  for (const token of tokens) {
    lines.push(
      `| \`${token.name}\` | ${token.category} | \`${escapeMarkdownCell(token.value)}\` | ${escapeMarkdownCell(token.usage)} |`,
    );
  }

  lines.push("", "## CSS Primitives", "");
  for (const primitive of CSS_PRIMITIVES) {
    lines.push(
      `### \`.${primitive.className}\``,
      "",
      primitive.summary,
      "",
      primitive.usage,
      "",
      "```tsx",
      primitive.example.trim(),
      "```",
      "",
    );
  }

  return lines.join("\n");
}

function renderLlmsIndex(): string {
  const lines: string[] = [
    `# ${DESIGN_SYSTEM_NAME}`,
    "",
    `> ${DESIGN_SYSTEM_SUMMARY}`,
    "",
    "## Docs",
    "",
    "- [All components](llms-components.txt): props, examples, and Do/Don't rules for every component in one file",
    "- [Tokens](llms-tokens.txt): every CSS custom property token and CSS primitive class",
    "",
    "## Components",
    "",
  ];

  for (const spec of COMPONENTS) {
    lines.push(
      `- [${spec.name}](components/${spec.name.toLowerCase()}.md): ${spec.summary}`,
    );
  }

  const componentNames = COMPONENTS.map((c) => `\`${c.name}\``).join(", ");
  const exportedTypes = COMPONENTS.flatMap((c) => c.exportedTypes ?? [])
    .map((t) => `\`${t}\``)
    .join(", ");
  const cssClasses = CSS_PRIMITIVES.map((c) => `\`.${c.className}\``).join(", ");

  lines.push(
    "",
    "## Exports",
    "",
    "This is the complete list of public UI components and primitives in this design system.",
    "",
    `- Components: ${componentNames}`,
    `- Types: ${exportedTypes || "None"}`,
    `- CSS primitives: ${cssClasses}`,
    "",
    "## Not exported",
    "",
  );

  for (const entry of NOT_EXPORTED) {
    lines.push(
      `- \`${entry.name}\` does not exist. Use \`${entry.replacement}\`. ${entry.reason}`,
    );
  }

  lines.push("");
  return lines.join("\n");
}

/**
 * Builds the complete map of generated doc files (repo-relative path -> content).
 * Used by both `ds generate` (write) and `ds check` / tests (freshness check).
 */
export function buildGeneratedDocs(repoRoot: string): Map<string, string> {
  const files = new Map<string, string>();
  const tokens = extractTokens(repoRoot);

  const componentDocs: string[] = [
    `# ${DESIGN_SYSTEM_NAME} — All Components`,
    "",
    `> Generated from \`design-system/system.ts\` and \`components/*.tsx\`.`,
    "",
  ];

  for (const spec of COMPONENTS) {
    const props = extractComponentProps(repoRoot, spec);
    const md = renderComponentMarkdown(spec, props);
    files.set(
      path.join(DOCS_DIR, "components", `${spec.name.toLowerCase()}.md`),
      md,
    );
    componentDocs.push(md, "---", "");
  }

  files.set(path.join(DOCS_DIR, "llms.txt"), renderLlmsIndex());
  files.set(path.join(DOCS_DIR, "llms-tokens.txt"), renderTokensDoc(tokens));
  files.set(
    path.join(DOCS_DIR, "llms-components.txt"),
    componentDocs.join("\n"),
  );

  return files;
}

export function writeGeneratedDocs(repoRoot: string): string[] {
  const files = buildGeneratedDocs(repoRoot);
  const written: string[] = [];

  for (const [relPath, content] of files.entries()) {
    const absPath = path.join(repoRoot, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, "utf8");
    written.push(relPath);
  }

  return written;
}

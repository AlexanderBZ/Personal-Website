import fs from "node:fs";
import path from "node:path";
import {
  COMPONENTS,
  CSS_PRIMITIVES,
  DOCS_DIR,
  NOT_EXPORTED,
} from "../../design-system/system.ts";
import { buildGeneratedDocs, extractTokens } from "./generate.ts";

export interface CommandResult {
  ok: boolean;
  output: string;
}

/**
 * Retrieves focused docs for a single component or CSS primitive.
 * Known hallucinations return a direct redirect to the valid replacement.
 */
export function getDocs(repoRoot: string, rawName: string): CommandResult {
  const query = rawName.trim().replace(/^\./, "");
  if (!query) {
    return {
      ok: false,
      output: "Usage: npm run ds -- docs get <ComponentOrPrimitive>",
    };
  }

  const lower = query.toLowerCase();

  const component = COMPONENTS.find((c) => c.name.toLowerCase() === lower);
  if (component) {
    const docRel = path.join(
      DOCS_DIR,
      "components",
      `${component.name.toLowerCase()}.md`,
    );
    const docAbs = path.join(repoRoot, docRel);
    if (fs.existsSync(docAbs)) {
      return { ok: true, output: fs.readFileSync(docAbs, "utf8").trim() };
    }
    const generated = buildGeneratedDocs(repoRoot).get(docRel);
    if (generated) {
      return { ok: true, output: generated.trim() };
    }
  }

  const primitive = CSS_PRIMITIVES.find(
    (p) => p.className.toLowerCase() === lower,
  );
  if (primitive) {
    return {
      ok: true,
      output: [
        `# .${primitive.className}`,
        "",
        `> ${primitive.summary}`,
        "",
        primitive.usage,
        "",
        "```tsx",
        primitive.example.trim(),
        "```",
      ].join("\n"),
    };
  }

  const hallucination = NOT_EXPORTED.find(
    (entry) => entry.name.toLowerCase() === lower,
  );
  if (hallucination) {
    return {
      ok: false,
      output: `${hallucination.name} is not a component in this design system. Use ${hallucination.replacement} (see: npm run ds -- docs get ${hallucination.replacement}). ${hallucination.reason}`,
    };
  }

  const available = [
    ...COMPONENTS.map((c) => c.name),
    ...CSS_PRIMITIVES.map((p) => `.${p.className}`),
  ].join(", ");
  return {
    ok: false,
    output: `Unknown component or primitive "${query}". Available: ${available}`,
  };
}

/**
 * Searches across component docs, CSS primitives, and tokens.
 */
export function searchDocs(repoRoot: string, rawQuery: string): CommandResult {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return { ok: false, output: "Usage: npm run ds -- docs search <query>" };
  }

  const matches: string[] = [];

  for (const spec of COMPONENTS) {
    const haystack = [
      spec.name,
      spec.summary,
      spec.usage,
      ...spec.dos,
      ...spec.donts,
    ]
      .join("\n")
      .toLowerCase();
    if (haystack.includes(query)) {
      matches.push(
        `- Component \`${spec.name}\` (${spec.importPath}): ${spec.summary}  -> run: npm run ds -- docs get ${spec.name}`,
      );
    }
  }

  for (const primitive of CSS_PRIMITIVES) {
    const haystack = [primitive.className, primitive.summary, primitive.usage]
      .join("\n")
      .toLowerCase();
    if (haystack.includes(query)) {
      matches.push(
        `- CSS primitive \`.${primitive.className}\`: ${primitive.summary}  -> run: npm run ds -- docs get ${primitive.className}`,
      );
    }
  }

  for (const token of extractTokens(repoRoot)) {
    const haystack = [token.name, token.value, token.category, token.usage]
      .join("\n")
      .toLowerCase();
    if (haystack.includes(query)) {
      matches.push(
        `- Token \`${token.name}\` = \`${token.value}\`: ${token.usage}`,
      );
    }
  }

  for (const entry of NOT_EXPORTED) {
    const haystack = [entry.name, entry.replacement, entry.reason]
      .join("\n")
      .toLowerCase();
    if (haystack.includes(query)) {
      matches.push(
        `- Not exported \`${entry.name}\`: use \`${entry.replacement}\` (${entry.reason})`,
      );
    }
  }

  if (matches.length === 0) {
    return {
      ok: true,
      output: `No matches for "${rawQuery}". Try: npm run ds -- exports`,
    };
  }

  return {
    ok: true,
    output: [`Matches for "${rawQuery}":`, "", ...matches].join("\n"),
  };
}

/**
 * Lists all exported components, types, CSS primitives, and known non-exports.
 */
export function listExports(): CommandResult {
  const lines: string[] = [
    "## Exported components",
    ...COMPONENTS.map(
      (c) => `- ${c.name} (${c.importPath}) — ${c.summary}`,
    ),
    "",
    "## Exported types",
    ...COMPONENTS.flatMap((c) =>
      (c.exportedTypes ?? []).map((t) => `- ${t} (${c.importPath})`),
    ),
    "",
    "## CSS primitives (app/globals.css)",
    ...CSS_PRIMITIVES.map((p) => `- .${p.className} — ${p.summary}`),
    "",
    "## Not exported (do not invent)",
    ...NOT_EXPORTED.map(
      (n) => `- ${n.name} -> use ${n.replacement} (${n.reason})`,
    ),
  ];

  return { ok: true, output: lines.join("\n") };
}

/**
 * Prints every CSS custom property token parsed from `app/globals.css`.
 */
export function listTokens(repoRoot: string): CommandResult {
  const tokens = extractTokens(repoRoot);
  const lines: string[] = [
    "| Token | Category | Value | Usage |",
    "| --- | --- | --- | --- |",
    ...tokens.map(
      (t) => `| \`${t.name}\` | ${t.category} | \`${t.value}\` | ${t.usage} |`,
    ),
  ];
  return { ok: true, output: lines.join("\n") };
}

function toPascalCase(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");
}

/**
 * Scaffolds a compliant starter page or section file using the design system.
 */
export function addPattern(
  repoRoot: string,
  pattern: string,
  targetRelPath: string,
  title?: string,
): CommandResult {
  if (!targetRelPath) {
    return {
      ok: false,
      output:
        'Usage: npm run ds -- add <page|section> <target-path> [--title "Title"]',
    };
  }

  const absTarget = path.resolve(repoRoot, targetRelPath);
  if (!absTarget.startsWith(path.resolve(repoRoot) + path.sep)) {
    return { ok: false, output: "Target path must be inside the repository." };
  }
  if (fs.existsSync(absTarget)) {
    return {
      ok: false,
      output: `File already exists: ${targetRelPath}`,
    };
  }

  let content: string;
  if (pattern === "page") {
    const dirName = path.basename(path.dirname(targetRelPath));
    const pageTitle = title || toPascalCase(dirName) || "New Page";
    const componentName = `${toPascalCase(pageTitle)}Page`;
    const routePath = targetRelPath
      .replace(/^app\//, "/")
      .replace(/\/page\.tsx$/, "")
      .replace(/^\/?/, "/");

    content = `import type { Metadata } from "next";
import PageLayout from "@/components/PageLayout";
import SiteFooter from "@/components/SiteFooter";
import { createPageMetadata } from "@/lib/site";

export const metadata: Metadata = createPageMetadata({
  title: "${pageTitle}",
  description: "${pageTitle}.",
  path: "${routePath}",
});

export default function ${componentName}() {
  return (
    <PageLayout title="${pageTitle}" after={<SiteFooter />}>
      <p>Replace this paragraph with page content.</p>
    </PageLayout>
  );
}
`;
  } else if (pattern === "section") {
    const baseName = path.basename(targetRelPath, path.extname(targetRelPath));
    const componentName = toPascalCase(baseName) || "CustomSection";
    const sectionTitle = title || componentName;

    content = `import SectionList, { type SectionListItem } from "@/components/SectionList";

const items: SectionListItem[] = [
  {
    id: "example",
    title: "Example item",
    meta: "2026",
  },
];

export default function ${componentName}() {
  return <SectionList title="${sectionTitle}" items={items} />;
}
`;
  } else {
    return {
      ok: false,
      output: `Unknown pattern "${pattern}". Supported patterns: page, section`,
    };
  }

  fs.mkdirSync(path.dirname(absTarget), { recursive: true });
  fs.writeFileSync(absTarget, content, "utf8");
  return {
    ok: true,
    output: `Created ${targetRelPath} using pattern "${pattern}". Next: run \`npm run ds -- check ${targetRelPath}\`.`,
  };
}

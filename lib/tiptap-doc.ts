import {
  isSafeImageUrl,
  type PostBlock,
  type PostSection,
  slugify,
} from "@/lib/format";
import {
  type InlineNode,
  isSafeLinkUrl,
  parseInlineMarkdown,
  serializeInlineNodes,
} from "@/lib/inline-format";

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  marks?: TiptapMark[];
  text?: string;
}

export interface TiptapDoc {
  type: "doc";
  content?: TiptapNode[];
}

export const EMPTY_TIPTAP_DOC: TiptapDoc = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

const MAX_DOC_DEPTH = 24;

const ALLOWED_NODE_TYPES = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "bulletList",
  "orderedList",
  "listItem",
  "horizontalRule",
  "codeBlock",
  "hardBreak",
  "text",
  "image",
]);

const ALLOWED_MARK_TYPES = new Set([
  "bold",
  "italic",
  "underline",
  "strike",
  "code",
  "link",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalNullableString(value: unknown): boolean {
  return value === undefined || value === null || typeof value === "string";
}

function isValidTiptapMark(value: unknown): value is TiptapMark {
  if (!isPlainObject(value) || typeof value.type !== "string") return false;
  if (!ALLOWED_MARK_TYPES.has(value.type)) return false;
  if (value.attrs !== undefined && !isPlainObject(value.attrs)) return false;
  if (value.type === "link") {
    const href = value.attrs?.href;
    return typeof href === "string" && isSafeLinkUrl(href);
  }
  return true;
}

function isValidImageAttrs(attrs: Record<string, unknown> | undefined): boolean {
  if (!attrs || typeof attrs.src !== "string" || !isSafeImageUrl(attrs.src)) {
    return false;
  }
  return (
    isOptionalNullableString(attrs.alt) &&
    isOptionalNullableString(attrs.caption)
  );
}

function isValidOrderedListStart(start: unknown): boolean {
  if (start === undefined || start === null) return true;
  return typeof start === "number" && Number.isInteger(start) && start >= 1;
}

function isValidNodeAttrs(
  type: string,
  attrs: Record<string, unknown> | undefined,
): boolean {
  if (type === "image") return isValidImageAttrs(attrs);
  if (type === "heading") {
    return attrs?.level === undefined || attrs.level === 2 || attrs.level === 3;
  }
  if (type === "orderedList") return isValidOrderedListStart(attrs?.start);
  if (type === "codeBlock") return isOptionalNullableString(attrs?.language);
  return true;
}

function isValidTiptapNode(value: unknown, depth: number): value is TiptapNode {
  if (depth > MAX_DOC_DEPTH || !isPlainObject(value)) return false;
  if (typeof value.type !== "string" || !ALLOWED_NODE_TYPES.has(value.type)) {
    return false;
  }
  if (value.attrs !== undefined && !isPlainObject(value.attrs)) return false;
  if (!isValidNodeAttrs(value.type, value.attrs)) return false;

  if (value.type === "text") {
    if (typeof value.text !== "string") return false;
    if (
      value.marks !== undefined &&
      (!Array.isArray(value.marks) || !value.marks.every(isValidTiptapMark))
    ) {
      return false;
    }
    return value.content === undefined;
  }

  if (value.content !== undefined) {
    if (!Array.isArray(value.content)) return false;
    return value.content.every((child) => isValidTiptapNode(child, depth + 1));
  }
  return true;
}

/**
 * Strictly validates a TipTap `doc` JSON payload: whitelisted nodes/marks,
 * bounded nesting depth, and safe URLs on `image.attrs.src` and `link.attrs.href`.
 */
export function isValidTiptapDoc(value: unknown): value is TiptapDoc {
  if (!isPlainObject(value) || value.type !== "doc") return false;
  if (value.content === undefined) return true;
  if (!Array.isArray(value.content)) return false;
  return value.content.every((node) => isValidTiptapNode(node, 1));
}

function extractNodePlainText(node: TiptapNode | undefined): string {
  if (!node) return "";
  if (node.type === "text" && typeof node.text === "string") {
    return node.text;
  }
  if (node.type === "hardBreak") {
    return "\n";
  }
  if (node.type === "image") {
    return typeof node.attrs?.caption === "string" ? node.attrs.caption : "";
  }
  if (!Array.isArray(node.content)) return "";
  return node.content.map(extractNodePlainText).join("");
}

function collectBlockTexts(nodes: TiptapNode[] | undefined, out: string[]): void {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    switch (node.type) {
      case "paragraph":
      case "heading":
      case "codeBlock": {
        const text = extractNodePlainText(node).trim();
        if (text) out.push(text);
        break;
      }
      case "image": {
        const caption =
          typeof node.attrs?.caption === "string"
            ? node.attrs.caption.trim()
            : "";
        if (caption) out.push(caption);
        break;
      }
      case "blockquote":
      case "bulletList":
      case "orderedList":
      case "listItem":
        collectBlockTexts(node.content, out);
        break;
    }
  }
}

/** Extracts clean plain text across all text-bearing nodes in a TipTap doc. */
export function extractTiptapPlainText(doc: TiptapDoc): string {
  const parts: string[] = [];
  collectBlockTexts(doc.content, parts);
  return parts.join("\n\n");
}

/** Returns true when a TipTap doc contains any non-empty text, image, or divider. */
export function hasTiptapContent(doc: TiptapDoc): boolean {
  const walk = (nodes: TiptapNode[] | undefined): boolean => {
    if (!Array.isArray(nodes)) return false;
    for (const node of nodes) {
      if (node.type === "image" || node.type === "horizontalRule") return true;
      if (node.type === "text" && typeof node.text === "string" && node.text.trim()) {
        return true;
      }
      if (walk(node.content)) return true;
    }
    return false;
  };
  return walk(doc.content);
}

/** Counts words across all text-bearing nodes in a TipTap doc. */
export function countTiptapWords(doc: TiptapDoc): number {
  const combined = extractTiptapPlainText(doc).trim();
  return combined ? combined.split(/\s+/).length : 0;
}

/** Estimates reading time in minutes (minimum 1) at 220 words per minute. */
export function getReadingMinutesFromWordCount(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 220));
}

function findFirstBodyText(nodes: TiptapNode[] | undefined): string {
  if (!Array.isArray(nodes)) return "";
  for (const node of nodes) {
    if (node.type === "paragraph") {
      const text = extractNodePlainText(node).replace(/\s+/g, " ").trim();
      if (text) return text;
    } else if (
      node.type === "blockquote" ||
      node.type === "bulletList" ||
      node.type === "orderedList" ||
      node.type === "listItem"
    ) {
      const nested = findFirstBodyText(node.content);
      if (nested) return nested;
    }
  }
  return "";
}

/** Extracts a short single-line excerpt from the first body text block of a TipTap doc. */
export function getTiptapExcerpt(doc: TiptapDoc, maxLen = 120): string {
  const clean = findFirstBodyText(doc.content);
  if (!clean) return "";
  return clean.length > maxLen ? `${clean.slice(0, maxLen).trimEnd()}…` : clean;
}

/** Returns the first non-empty paragraph text in a TipTap doc for summary fallback. */
export function getTiptapFirstParagraph(doc: TiptapDoc): string {
  for (const node of doc.content ?? []) {
    if (node.type === "paragraph") {
      const text = extractNodePlainText(node).trim();
      if (text) return text;
    }
  }
  return "";
}

/**
 * Computes unique anchor IDs for top-level headings in a TipTap doc and returns
 * the H2 table-of-contents sections along with a node-index -> anchor-id map.
 */
export function extractTiptapHeadings(doc: TiptapDoc): {
  sections: PostSection[];
  headingIds: Map<number, string>;
} {
  const sections: PostSection[] = [];
  const headingIds = new Map<number, string>();
  const seenCounts = new Map<string, number>();

  (doc.content ?? []).forEach((node, index) => {
    if (node.type !== "heading") return;
    const label = extractNodePlainText(node).trim();
    if (!label) return;
    const baseId = slugify(label) || `section-${index + 1}`;
    const count = seenCounts.get(baseId) ?? 0;
    seenCounts.set(baseId, count + 1);
    const uniqueId = count === 0 ? baseId : `${baseId}-${count + 1}`;
    headingIds.set(index, uniqueId);
    if (node.attrs?.level !== 3) {
      sections.push({ id: uniqueId, label });
    }
  });

  return { sections, headingIds };
}

/* -------------------------------------------------------------------------- */
/* Legacy PostBlock[] <-> TiptapDoc codec                                     */
/* -------------------------------------------------------------------------- */

type MarkKind = "link" | "underline" | "strike" | "bold" | "italic" | "code";

const MARK_ORDER: readonly MarkKind[] = [
  "link",
  "underline",
  "strike",
  "bold",
  "italic",
  "code",
];

interface NormalizedTextRun {
  kind: "text";
  text: string;
  marks: {
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strike: boolean;
    code: boolean;
    linkHref: string | null;
  };
}

type NormalizedInlineItem = NormalizedTextRun | { kind: "hardBreak" };

function extractTextMarks(
  rawMarks: TiptapMark[] | undefined,
): NormalizedTextRun["marks"] {
  const marks: NormalizedTextRun["marks"] = {
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    code: false,
    linkHref: null,
  };
  for (const mark of rawMarks ?? []) {
    if (mark.type === "bold") marks.bold = true;
    else if (mark.type === "italic") marks.italic = true;
    else if (mark.type === "underline") marks.underline = true;
    else if (mark.type === "strike") marks.strike = true;
    else if (mark.type === "code") marks.code = true;
    else if (mark.type === "link") {
      const href =
        typeof mark.attrs?.href === "string" ? mark.attrs.href.trim() : "";
      if (isSafeLinkUrl(href)) {
        marks.linkHref = href;
      }
    }
  }
  return marks;
}

function normalizeTiptapInline(
  content: TiptapNode[] | undefined,
): NormalizedInlineItem[] {
  if (!Array.isArray(content)) return [];
  const items: NormalizedInlineItem[] = [];

  for (const child of content) {
    if (child.type === "hardBreak") {
      items.push({ kind: "hardBreak" });
      continue;
    }
    if (child.type === "text" && typeof child.text === "string" && child.text) {
      items.push({
        kind: "text",
        text: child.text,
        marks: extractTextMarks(child.marks),
      });
    }
  }

  return items;
}

function getMarkValue(
  item: NormalizedInlineItem,
  kind: MarkKind,
): string | boolean {
  if (item.kind !== "text") return false;
  if (kind === "link") return item.marks.linkHref ?? false;
  return item.marks[kind];
}

function buildInlineTree(
  items: NormalizedInlineItem[],
  orderIndex = 0,
): InlineNode[] {
  if (items.length === 0) return [];
  if (orderIndex >= MARK_ORDER.length) {
    return items.map((item) =>
      item.kind === "hardBreak"
        ? { type: "hardBreak" }
        : { type: "text", text: item.text },
    );
  }

  const kind = MARK_ORDER[orderIndex];
  const nodes: InlineNode[] = [];
  let i = 0;

  while (i < items.length) {
    const val = getMarkValue(items[i], kind);
    if (!val) {
      const start = i;
      while (i < items.length && !getMarkValue(items[i], kind)) {
        i += 1;
      }
      nodes.push(...buildInlineTree(items.slice(start, i), orderIndex + 1));
      continue;
    }

    const start = i;
    while (i < items.length && getMarkValue(items[i], kind) === val) {
      i += 1;
    }
    const group = items.slice(start, i);

    if (kind === "code") {
      const text = group
        .map((item) => (item.kind === "text" ? item.text : "\n"))
        .join("");
      if (text) nodes.push({ type: "code", text });
    } else if (kind === "link" && typeof val === "string") {
      nodes.push({
        type: "link",
        href: val,
        children: buildInlineTree(group, orderIndex + 1),
      });
    } else if (
      kind === "bold" ||
      kind === "italic" ||
      kind === "underline" ||
      kind === "strike"
    ) {
      nodes.push({
        type: kind,
        children: buildInlineTree(group, orderIndex + 1),
      });
    }
  }

  return nodes;
}

function serializeTiptapInline(node: TiptapNode | undefined): string {
  if (!node || !Array.isArray(node.content)) return "";
  const items = normalizeTiptapInline(node.content);
  return serializeInlineNodes(buildInlineTree(items));
}

function inlineNodesToTiptap(
  nodes: InlineNode[],
  activeMarks: TiptapMark[] = [],
): TiptapNode[] {
  const out: TiptapNode[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case "text":
        if (node.text) {
          out.push(
            activeMarks.length > 0
              ? { type: "text", text: node.text, marks: [...activeMarks] }
              : { type: "text", text: node.text },
          );
        }
        break;
      case "hardBreak":
        out.push({ type: "hardBreak" });
        break;
      case "code":
        if (node.text) {
          out.push({
            type: "text",
            text: node.text,
            marks: [...activeMarks, { type: "code" }],
          });
        }
        break;
      case "bold":
      case "italic":
      case "underline":
      case "strike":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: node.type },
          ]),
        );
        break;
      case "link":
        out.push(
          ...inlineNodesToTiptap(node.children, [
            ...activeMarks,
            { type: "link", attrs: { href: node.href } },
          ]),
        );
        break;
    }
  }

  return out;
}

function paragraphNode(text: string): TiptapNode {
  const content = text ? inlineNodesToTiptap(parseInlineMarkdown(text)) : [];
  return content.length > 0
    ? { type: "paragraph", content }
    : { type: "paragraph" };
}

/** Converts legacy `PostBlock[]` into a canonical TipTap `doc` JSON structure. */
export function blocksToTiptapDoc(blocks: PostBlock[]): TiptapDoc {
  if (blocks.length === 0) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }

  const content: TiptapNode[] = blocks.map((block) => {
    if (typeof block === "string") {
      return paragraphNode(block);
    }

    if ("heading" in block) {
      const headingContent = block.heading
        ? inlineNodesToTiptap(parseInlineMarkdown(block.heading))
        : [];
      return {
        type: "heading",
        attrs: { level: block.level === 3 ? 3 : 2 },
        content: headingContent,
      };
    }

    switch (block.type) {
      case "quote":
        return {
          type: "blockquote",
          content: [paragraphNode(block.text)],
        };
      case "list":
        return {
          type: block.style === "ordered" ? "orderedList" : "bulletList",
          content: block.items.map((item) => ({
            type: "listItem",
            content: [paragraphNode(item)],
          })),
        };
      case "image":
        return {
          type: "image",
          attrs: {
            src: block.url,
            alt: block.alt ?? null,
            caption: block.caption ?? null,
          },
        };
      case "divider":
        return { type: "horizontalRule" };
      case "code":
        return {
          type: "codeBlock",
          attrs: { language: block.language ?? null },
          content: block.code ? [{ type: "text", text: block.code }] : [],
        };
    }
  });

  return { type: "doc", content };
}

function parseListNode(node: TiptapNode): PostBlock | null {
  const items = (node.content ?? [])
    .map((item) =>
      (item.content ?? [])
        .map((child) => serializeTiptapInline(child).trim())
        .filter(Boolean)
        .join(" ")
        .trim(),
    )
    .filter(Boolean);
  if (items.length === 0) return null;
  return {
    type: "list",
    style: node.type === "orderedList" ? "ordered" : "bullet",
    items,
  };
}

function parseImageNode(node: TiptapNode): PostBlock | null {
  const url = typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
  if (!url) return null;
  const alt =
    typeof node.attrs?.alt === "string" ? node.attrs.alt.trim() : "";
  const caption =
    typeof node.attrs?.caption === "string" ? node.attrs.caption.trim() : "";
  return {
    type: "image",
    url,
    ...(alt ? { alt } : {}),
    ...(caption ? { caption } : {}),
  };
}

function parseCodeNode(node: TiptapNode): PostBlock | null {
  const code = extractNodePlainText(node);
  if (code.trim().length === 0) return null;
  const language =
    typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
  return {
    type: "code",
    code,
    ...(language ? { language } : {}),
  };
}

function tiptapNodeToBlock(node: TiptapNode): PostBlock | null {
  switch (node.type) {
    case "paragraph": {
      const text = serializeTiptapInline(node).trim();
      return text || null;
    }
    case "heading": {
      const heading = serializeTiptapInline(node).trim();
      if (!heading) return null;
      return node.attrs?.level === 3 ? { heading, level: 3 } : { heading };
    }
    case "blockquote": {
      const text = (node.content ?? [])
        .map((child) => serializeTiptapInline(child).trim())
        .filter(Boolean)
        .join("\n")
        .trim();
      return text ? { type: "quote", text } : null;
    }
    case "bulletList":
    case "orderedList":
      return parseListNode(node);
    case "image":
      return parseImageNode(node);
    case "horizontalRule":
      return { type: "divider" };
    case "codeBlock":
      return parseCodeNode(node);
    default:
      return null;
  }
}

/** Converts a TipTap `doc` JSON structure into legacy `PostBlock[]` for compatibility. */
export function tiptapDocToBlocks(doc: TiptapDoc | undefined): PostBlock[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  return doc.content
    .map(tiptapNodeToBlock)
    .filter((block): block is PostBlock => block !== null);
}

/** Returns a post's canonical TipTap document, converting legacy `content` blocks if needed. */
export function getPostTiptapDoc(post: {
  content: PostBlock[];
  contentDoc?: TiptapDoc;
}): TiptapDoc {
  return post.contentDoc ?? blocksToTiptapDoc(post.content);
}

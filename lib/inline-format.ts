export type InlineNode =
  | { type: "text"; text: string }
  | { type: "hardBreak" }
  | { type: "bold"; children: InlineNode[] }
  | { type: "italic"; children: InlineNode[] }
  | { type: "underline"; children: InlineNode[] }
  | { type: "strike"; children: InlineNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: InlineNode[] };

const ESCAPABLE_CHARS = new Set(["\\", "*", "~", "`", "[", "]", "<"]);

/**
 * Validates that an inline link URL uses a safe scheme (`https:`, `http:`,
 * `mailto:`) or is a relative path/hash (excluding protocol-relative `//`).
 */
export function isSafeLinkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") || trimmed.startsWith("#")) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

function isWhitespace(ch: string | undefined): boolean {
  return ch !== undefined && /\s/.test(ch);
}

function countCharRun(input: string, start: number, ch: string): number {
  let end = start;
  while (end < input.length && input[end] === ch) {
    end += 1;
  }
  return end;
}

function matchStarClose(
  input: string,
  index: number,
  from: number,
  delimiter: "*" | "**",
): { closePos: number; nextIndex: number } {
  const runEnd = countCharRun(input, index, "*");
  const runLen = runEnd - index;
  if (delimiter === "**") {
    const closePos = runEnd - 2;
    const valid = closePos > from && !isWhitespace(input[closePos - 1]);
    return { closePos: valid ? closePos : -1, nextIndex: runEnd };
  }
  const closePos = runEnd - 1;
  const valid =
    runLen % 2 === 1 && closePos > from && !isWhitespace(input[closePos - 1]);
  return { closePos: valid ? closePos : -1, nextIndex: runEnd };
}

function findDelimitedClose(
  input: string,
  from: number,
  delimiter: "*" | "**" | "~~",
): number {
  const len = delimiter.length;
  let i = from;
  while (i <= input.length - len) {
    if (input[i] === "\\" && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (!input.startsWith(delimiter, i)) {
      i += 1;
      continue;
    }
    if (delimiter === "*" || delimiter === "**") {
      const { closePos, nextIndex } = matchStarClose(input, i, from, delimiter);
      if (closePos !== -1) return closePos;
      i = nextIndex;
      continue;
    }
    if (i > from && !isWhitespace(input[i - 1])) {
      return i;
    }
    i += 1;
  }
  return -1;
}

function findInlineCodeClose(
  input: string,
  from: number,
  tickCount: number,
): number {
  let i = from;
  while (i < input.length) {
    if (input[i] !== "`") {
      i += 1;
      continue;
    }
    const runEnd = countCharRun(input, i, "`");
    if (runEnd - i === tickCount) return i;
    i = runEnd;
  }
  return -1;
}

function findBalancedClose(
  input: string,
  start: number,
  openCh: string,
  closeCh: string,
): number {
  let i = start + 1;
  let depth = 1;
  while (i < input.length && depth > 0) {
    if (input[i] === "\\" && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (input[i] === openCh) depth += 1;
    else if (input[i] === closeCh) depth -= 1;
    if (depth > 0) i += 1;
  }
  return depth === 0 ? i : -1;
}

function findLinkEnd(
  input: string,
  start: number,
): { label: string; href: string; nextIndex: number } | null {
  const labelEnd = findBalancedClose(input, start, "[", "]");
  if (labelEnd === -1 || input[labelEnd + 1] !== "(") return null;

  const urlEnd = findBalancedClose(input, labelEnd + 1, "(", ")");
  if (urlEnd === -1) return null;

  const href = input.slice(labelEnd + 2, urlEnd).trim();
  if (!isSafeLinkUrl(href)) return null;

  return {
    label: input.slice(start + 1, labelEnd),
    href,
    nextIndex: urlEnd + 1,
  };
}

function pushText(nodes: InlineNode[], text: string): void {
  if (!text) return;
  const last = nodes[nodes.length - 1];
  if (last && last.type === "text") {
    last.text += text;
  } else {
    nodes.push({ type: "text", text });
  }
}

interface ParsedToken {
  node?: InlineNode;
  literal?: string;
  nextIndex: number;
}

function tryParseCodeSpan(input: string, index: number): ParsedToken {
  const tickEnd = countCharRun(input, index, "`");
  const tickCount = tickEnd - index;
  const closeIndex = findInlineCodeClose(input, tickEnd, tickCount);
  if (closeIndex === -1) {
    return { literal: input.slice(index, tickEnd), nextIndex: tickEnd };
  }
  let code = input.slice(tickEnd, closeIndex);
  if (
    code.length >= 2 &&
    code.startsWith(" ") &&
    code.endsWith(" ") &&
    code.trim().length > 0
  ) {
    code = code.slice(1, -1);
  }
  return {
    ...(code.length > 0 ? { node: { type: "code", text: code } } : {}),
    nextIndex: closeIndex + tickCount,
  };
}

function tryParseDelimited(
  input: string,
  index: number,
  delimiter: "**" | "*" | "~~",
  type: "bold" | "italic" | "strike",
): ParsedToken | null {
  const len = delimiter.length;
  if (!input.startsWith(delimiter, index)) return null;
  if (delimiter === "*" && input[index + 1] === "*") return null;
  if (isWhitespace(input[index + len])) return null;

  const closeIndex = findDelimitedClose(input, index + len, delimiter);
  if (closeIndex === -1) return null;
  const inner = input.slice(index + len, closeIndex);
  if (!inner) return null;

  return {
    node: { type, children: parseInlineMarkdown(inner) },
    nextIndex: closeIndex + len,
  };
}

function tryParseUnderline(input: string, index: number): ParsedToken | null {
  if (!input.startsWith("<u>", index)) return null;
  const closeIndex = input.indexOf("</u>", index + 3);
  if (closeIndex === -1) return null;
  const inner = input.slice(index + 3, closeIndex);
  if (!inner) return null;
  return {
    node: { type: "underline", children: parseInlineMarkdown(inner) },
    nextIndex: closeIndex + 4,
  };
}

function tryParseLink(input: string, index: number): ParsedToken | null {
  const link = findLinkEnd(input, index);
  if (!link || !link.label) return null;
  return {
    node: {
      type: "link",
      href: link.href,
      children: parseInlineMarkdown(link.label),
    },
    nextIndex: link.nextIndex,
  };
}

function parseNextToken(input: string, index: number): ParsedToken | null {
  const ch = input[index];
  if (ch === "\n") {
    return { node: { type: "hardBreak" }, nextIndex: index + 1 };
  }
  if (ch === "\\" && index + 1 < input.length && ESCAPABLE_CHARS.has(input[index + 1])) {
    return { literal: input[index + 1], nextIndex: index + 2 };
  }
  if (ch === "`") return tryParseCodeSpan(input, index);
  if (ch === "*") {
    return (
      tryParseDelimited(input, index, "**", "bold") ??
      tryParseDelimited(input, index, "*", "italic")
    );
  }
  if (ch === "~") return tryParseDelimited(input, index, "~~", "strike");
  if (ch === "<") return tryParseUnderline(input, index);
  if (ch === "[") return tryParseLink(input, index);
  return null;
}

/**
 * Parses lightweight inline markdown (`**bold**`, `*italic*`, `<u>underline</u>`,
 * `~~strike~~`, `` `code` ``, `[label](url)`, and `\n` hard breaks) into an
 * `InlineNode[]` AST. Plain text without formatting passes through unchanged.
 */
export function parseInlineMarkdown(input: string): InlineNode[] {
  if (!input) return [];

  const nodes: InlineNode[] = [];
  let i = 0;

  while (i < input.length) {
    const parsed = parseNextToken(input, i);
    if (parsed) {
      if (parsed.node) nodes.push(parsed.node);
      if (parsed.literal) pushText(nodes, parsed.literal);
      i = parsed.nextIndex;
      continue;
    }
    pushText(nodes, input[i]);
    i += 1;
  }

  return nodes;
}

function escapeInlineText(text: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (
      ch === "\\" &&
      (i === text.length - 1 || ESCAPABLE_CHARS.has(text[i + 1]))
    ) {
      out += "\\\\";
    } else if (ch === "*" || ch === "`" || ch === "[" || ch === "]") {
      out += `\\${ch}`;
    } else if (ch === "~" && text[i + 1] === "~") {
      out += "\\~";
    } else if (ch === "<" && text.startsWith("<u>", i)) {
      out += "\\<";
    } else {
      out += ch;
    }
  }
  return out;
}

function wrapWithDelimiters(
  content: string,
  open: string,
  close: string,
): string {
  if (!content) return "";
  const leading = content.match(/^\s*/)?.[0] ?? "";
  const trailing = content.match(/\s*$/)?.[0] ?? "";
  const core = content.slice(leading.length, content.length - trailing.length);
  if (!core) return content;
  return `${leading}${open}${core}${close}${trailing}`;
}

function serializeCode(code: string): string {
  const longestRun = (code.match(/`+/g) ?? []).reduce(
    (max, run) => Math.max(max, run.length),
    0,
  );
  const fence = "`".repeat(longestRun + 1);
  const needsPadding =
    code.startsWith("`") ||
    code.endsWith("`") ||
    (code.startsWith(" ") && code.endsWith(" ") && code.trim().length > 0);
  return needsPadding ? `${fence} ${code} ${fence}` : `${fence}${code}${fence}`;
}

/** Serializes an `InlineNode[]` AST into canonical inline markdown. */
export function serializeInlineNodes(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
          return escapeInlineText(node.text);
        case "hardBreak":
          return "\n";
        case "bold":
          return wrapWithDelimiters(
            serializeInlineNodes(node.children),
            "**",
            "**",
          );
        case "italic":
          return wrapWithDelimiters(
            serializeInlineNodes(node.children),
            "*",
            "*",
          );
        case "strike":
          return wrapWithDelimiters(
            serializeInlineNodes(node.children),
            "~~",
            "~~",
          );
        case "underline":
          return wrapWithDelimiters(
            serializeInlineNodes(node.children),
            "<u>",
            "</u>",
          );
        case "code":
          return serializeCode(node.text);
        case "link": {
          const inner = serializeInlineNodes(node.children);
          if (!inner || !isSafeLinkUrl(node.href)) return inner;
          return `[${inner}](${node.href.trim()})`;
        }
      }
    })
    .join("");
}

function nodesToPlainText(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.text;
        case "hardBreak":
          return "\n";
        case "bold":
        case "italic":
        case "underline":
        case "strike":
        case "link":
          return nodesToPlainText(node.children);
      }
    })
    .join("");
}

/** Strips inline markdown delimiters and returns plain readable text. */
export function stripInlineFormatting(input: string): string {
  if (!input) return "";
  return nodesToPlainText(parseInlineMarkdown(input));
}

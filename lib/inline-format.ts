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
const MAX_INLINE_DEPTH = 16;

interface ParseContext {
  input: string;
  squareMatches: Map<number, number> | null;
  parenMatches: Map<number, number> | null;
}

interface RangeState {
  ctx: ParseContext;
  end: number;
  depth: number;
  failedDelims: Set<string>;
  failedCodeTicks: Set<number>;
  failedUnderline: boolean;
}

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

function countCharRun(
  input: string,
  start: number,
  end: number,
  ch: string,
): number {
  let i = start;
  while (i < end && input[i] === ch) {
    i += 1;
  }
  return i;
}

function buildBracketMatches(
  input: string,
  openCh: string,
  closeCh: string,
): Map<number, number> {
  const matches = new Map<number, number>();
  const stack: number[] = [];
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === "\\" && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (ch === openCh) {
      stack.push(i);
    } else if (ch === closeCh && stack.length > 0) {
      const openIdx = stack.pop()!;
      matches.set(openIdx, i);
    }
    i += 1;
  }
  return matches;
}

function getBalancedClose(
  ctx: ParseContext,
  start: number,
  end: number,
  openCh: "[" | "(",
): number {
  let table: Map<number, number>;
  if (openCh === "[") {
    if (!ctx.squareMatches) {
      ctx.squareMatches = buildBracketMatches(ctx.input, "[", "]");
    }
    table = ctx.squareMatches;
  } else {
    if (!ctx.parenMatches) {
      ctx.parenMatches = buildBracketMatches(ctx.input, "(", ")");
    }
    table = ctx.parenMatches;
  }
  const closeIdx = table.get(start);
  return closeIdx !== undefined && closeIdx < end ? closeIdx : -1;
}

function matchStarClose(
  input: string,
  index: number,
  from: number,
  end: number,
  delimiter: "*" | "**",
): { closePos: number; nextIndex: number } {
  const runEnd = countCharRun(input, index, end, "*");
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
  end: number,
  delimiter: "*" | "**" | "~~",
): number {
  const len = delimiter.length;
  let i = from;
  while (i <= end - len) {
    if (input[i] === "\\" && i + 1 < end) {
      i += 2;
      continue;
    }
    if (!input.startsWith(delimiter, i)) {
      i += 1;
      continue;
    }
    if (delimiter === "*" || delimiter === "**") {
      const { closePos, nextIndex } = matchStarClose(
        input,
        i,
        from,
        end,
        delimiter,
      );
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
  end: number,
  tickCount: number,
): number {
  let i = from;
  while (i < end) {
    if (input[i] !== "`") {
      i += 1;
      continue;
    }
    const runEnd = countCharRun(input, i, end, "`");
    if (runEnd - i === tickCount) return i;
    i = runEnd;
  }
  return -1;
}

function findLinkEnd(
  ctx: ParseContext,
  start: number,
  end: number,
): { labelStart: number; labelEnd: number; href: string; nextIndex: number } | null {
  const { input } = ctx;
  const labelEnd = getBalancedClose(ctx, start, end, "[");
  if (labelEnd === -1 || labelEnd + 1 >= end || input[labelEnd + 1] !== "(") {
    return null;
  }

  const urlEnd = getBalancedClose(ctx, labelEnd + 1, end, "(");
  if (urlEnd === -1) return null;

  const href = input.slice(labelEnd + 2, urlEnd).trim();
  if (!isSafeLinkUrl(href)) return null;

  return {
    labelStart: start + 1,
    labelEnd,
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

function tryParseCodeSpan(
  index: number,
  state: RangeState,
): ParsedToken {
  const { input } = state.ctx;
  const { end } = state;
  const tickEnd = countCharRun(input, index, end, "`");
  const tickCount = tickEnd - index;
  if (state.failedCodeTicks.has(tickCount)) {
    return { literal: input.slice(index, tickEnd), nextIndex: tickEnd };
  }
  const closeIndex = findInlineCodeClose(input, tickEnd, end, tickCount);
  if (closeIndex === -1) {
    state.failedCodeTicks.add(tickCount);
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
  index: number,
  state: RangeState,
  delimiter: "**" | "*" | "~~",
  type: "bold" | "italic" | "strike",
): ParsedToken | null {
  if (state.depth >= MAX_INLINE_DEPTH || state.failedDelims.has(delimiter)) {
    return null;
  }
  const { input } = state.ctx;
  const { end } = state;
  const len = delimiter.length;
  if (index + len >= end || !input.startsWith(delimiter, index)) return null;
  if (delimiter === "*" && input[index + 1] === "*") return null;
  if (isWhitespace(input[index + len])) return null;

  const closeIndex = findDelimitedClose(input, index + len, end, delimiter);
  if (closeIndex === -1) {
    state.failedDelims.add(delimiter);
    return null;
  }
  if (closeIndex <= index + len) return null;

  return {
    node: {
      type,
      children: parseInlineRange(
        state.ctx,
        index + len,
        closeIndex,
        state.depth + 1,
      ),
    },
    nextIndex: closeIndex + len,
  };
}

function tryParseUnderline(
  index: number,
  state: RangeState,
): ParsedToken | null {
  if (state.depth >= MAX_INLINE_DEPTH || state.failedUnderline) return null;
  const { input } = state.ctx;
  const { end } = state;
  if (index + 3 >= end || !input.startsWith("<u>", index)) return null;
  const closeIndex = input.indexOf("</u>", index + 3);
  if (closeIndex === -1 || closeIndex + 4 > end) {
    state.failedUnderline = true;
    return null;
  }
  if (closeIndex <= index + 3) return null;
  return {
    node: {
      type: "underline",
      children: parseInlineRange(
        state.ctx,
        index + 3,
        closeIndex,
        state.depth + 1,
      ),
    },
    nextIndex: closeIndex + 4,
  };
}

function tryParseLink(index: number, state: RangeState): ParsedToken | null {
  if (state.depth >= MAX_INLINE_DEPTH) return null;
  const link = findLinkEnd(state.ctx, index, state.end);
  if (!link || link.labelEnd <= link.labelStart) return null;
  return {
    node: {
      type: "link",
      href: link.href,
      children: parseInlineRange(
        state.ctx,
        link.labelStart,
        link.labelEnd,
        state.depth + 1,
      ),
    },
    nextIndex: link.nextIndex,
  };
}

function parseNextToken(
  index: number,
  state: RangeState,
): ParsedToken | null {
  const { input } = state.ctx;
  const { end } = state;
  const ch = input[index];
  if (ch === "\n") {
    return { node: { type: "hardBreak" }, nextIndex: index + 1 };
  }
  if (ch === "\\" && index + 1 < end && ESCAPABLE_CHARS.has(input[index + 1])) {
    return { literal: input[index + 1], nextIndex: index + 2 };
  }
  if (ch === "`") return tryParseCodeSpan(index, state);
  if (ch === "*") {
    return (
      tryParseDelimited(index, state, "**", "bold") ??
      tryParseDelimited(index, state, "*", "italic")
    );
  }
  if (ch === "~") {
    return tryParseDelimited(index, state, "~~", "strike");
  }
  if (ch === "<") return tryParseUnderline(index, state);
  if (ch === "[") return tryParseLink(index, state);
  return null;
}

function parseInlineRange(
  ctx: ParseContext,
  start: number,
  end: number,
  depth: number,
): InlineNode[] {
  const { input } = ctx;
  const nodes: InlineNode[] = [];
  const state: RangeState = {
    ctx,
    end,
    depth,
    failedDelims: new Set(),
    failedCodeTicks: new Set(),
    failedUnderline: false,
  };
  let i = start;

  while (i < end) {
    const parsed = parseNextToken(i, state);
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

/**
 * Parses lightweight inline markdown (`**bold**`, `*italic*`, `<u>underline</u>`,
 * `~~strike~~`, `` `code` ``, `[label](url)`, and `\n` hard breaks) into an
 * `InlineNode[]` AST. Plain text without formatting passes through unchanged.
 */
export function parseInlineMarkdown(input: string): InlineNode[] {
  if (!input) return [];
  const ctx: ParseContext = {
    input,
    squareMatches: null,
    parenMatches: null,
  };
  return parseInlineRange(ctx, 0, input.length, 0);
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

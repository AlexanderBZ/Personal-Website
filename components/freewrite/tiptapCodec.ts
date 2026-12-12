import type { JSONContent } from "@tiptap/react";
import type { PostBlock } from "@/lib/format";

function extractPlainText(node: JSONContent | undefined): string {
  if (!node) return "";
  if (node.type === "text" && typeof node.text === "string") {
    return node.text;
  }
  if (node.type === "hardBreak") {
    return "\n";
  }
  if (!Array.isArray(node.content)) return "";
  return node.content.map(extractPlainText).join("");
}

function paragraphNode(text: string): JSONContent {
  return text
    ? { type: "paragraph", content: [{ type: "text", text }] }
    : { type: "paragraph" };
}

/** Converts canonical `PostBlock[]` into a TipTap `doc` JSON structure. */
export function blocksToTiptapDoc(blocks: PostBlock[]): JSONContent {
  if (blocks.length === 0) {
    return { type: "doc", content: [{ type: "paragraph" }] };
  }

  const content: JSONContent[] = blocks.map((block) => {
    if (typeof block === "string") {
      return paragraphNode(block);
    }

    if ("heading" in block) {
      return {
        type: "heading",
        attrs: { level: block.level === 3 ? 3 : 2 },
        content: block.heading ? [{ type: "text", text: block.heading }] : [],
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

function parseListNode(node: JSONContent): PostBlock | null {
  const items = (node.content ?? [])
    .map((item) =>
      (item.content ?? [])
        .map((child) => extractPlainText(child).trim())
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

function parseImageNode(node: JSONContent): PostBlock | null {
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

function parseCodeNode(node: JSONContent): PostBlock | null {
  const code = extractPlainText(node);
  if (code.trim().length === 0) return null;
  const language =
    typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
  return {
    type: "code",
    code,
    ...(language ? { language } : {}),
  };
}

function tiptapNodeToBlock(node: JSONContent): PostBlock | null {
  switch (node.type) {
    case "paragraph": {
      const text = extractPlainText(node).trim();
      return text || null;
    }
    case "heading": {
      const heading = extractPlainText(node).trim();
      if (!heading) return null;
      return node.attrs?.level === 3 ? { heading, level: 3 } : { heading };
    }
    case "blockquote": {
      const text = (node.content ?? [])
        .map((child) => extractPlainText(child).trim())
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

/** Converts a TipTap `doc` JSON structure back into canonical `PostBlock[]`. */
export function tiptapDocToBlocks(doc: JSONContent | undefined): PostBlock[] {
  if (!doc || !Array.isArray(doc.content)) return [];
  return doc.content
    .map(tiptapNodeToBlock)
    .filter((block): block is PostBlock => block !== null);
}

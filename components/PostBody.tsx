import { Fragment, type ReactNode } from "react";
import { type CoverImage, isSafeImageUrl } from "@/lib/format";
import { isSafeLinkUrl } from "@/lib/inline-format";
import {
  extractTiptapHeadings,
  type TiptapDoc,
  type TiptapMark,
  type TiptapNode,
} from "@/lib/tiptap-doc";

interface PostBodyProps {
  doc: TiptapDoc;
  coverImage?: CoverImage | null;
  /** Suppress heading `id` attributes and anchor links (e.g., hidden print views). */
  omitHeadingIds?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Canonical TipTap JSON renderer                                             */
/* -------------------------------------------------------------------------- */

function getTiptapPlainText(node: TiptapNode): string {
  if (node.type === "text" && typeof node.text === "string") return node.text;
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";
  return node.content.map(getTiptapPlainText).join("");
}

function wrapWithMark(
  content: ReactNode,
  mark: TiptapMark,
  key: string,
): ReactNode {
  switch (mark.type) {
    case "bold":
      return <strong key={key}>{content}</strong>;
    case "italic":
      return <em key={key}>{content}</em>;
    case "underline":
      return <u key={key}>{content}</u>;
    case "strike":
      return <s key={key}>{content}</s>;
    case "code":
      return <code key={key}>{content}</code>;
    case "link": {
      const href =
        typeof mark.attrs?.href === "string" ? mark.attrs.href.trim() : "";
      if (!isSafeLinkUrl(href)) return content;
      const isExternal =
        href.startsWith("http://") || href.startsWith("https://");
      return (
        <a
          key={key}
          href={href}
          className="basic-link"
          {...(isExternal
            ? { target: "_blank", rel: "noopener noreferrer" }
            : {})}
        >
          {content}
        </a>
      );
    }
    default:
      return content;
  }
}

function renderTiptapInline(
  nodes: TiptapNode[] | undefined,
  keyPrefix: string,
): ReactNode {
  if (!Array.isArray(nodes)) return null;
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "hardBreak") {
      return <br key={key} />;
    }
    if (node.type === "text" && typeof node.text === "string") {
      let el: ReactNode = <Fragment key={key}>{node.text}</Fragment>;
      const marks = node.marks ?? [];
      for (let m = marks.length - 1; m >= 0; m--) {
        el = wrapWithMark(el, marks[m], `${key}-m${m}`);
      }
      return el;
    }
    return null;
  });
}

function renderTiptapListItem(
  item: TiptapNode,
  key: string,
  headingIds: Map<number, string>,
): ReactNode {
  const children = item.content ?? [];
  return (
    <li key={key}>
      {children.map((child, idx) => {
        const childKey = `${key}-${idx}`;
        if (child.type === "paragraph") {
          const inline = renderTiptapInline(child.content, childKey);
          return idx === 0 && children.length <= 2 ? (
            <Fragment key={childKey}>{inline}</Fragment>
          ) : (
            <p key={childKey}>{inline}</p>
          );
        }
        return renderTiptapBlock(child, childKey, -1, headingIds);
      })}
    </li>
  );
}

function renderTiptapHeading(
  node: TiptapNode,
  key: string,
  topLevelIndex: number,
  headingIds: Map<number, string>,
): ReactNode {
  const label = getTiptapPlainText(node).trim();
  if (!label) return null;
  const id = headingIds.get(topLevelIndex);
  if (node.attrs?.level === 3) {
    return (
      <h3 key={key} id={id} className="post-subheading">
        {renderTiptapInline(node.content, key)}
      </h3>
    );
  }
  return (
    <h2 key={key} id={id} className="section-heading">
      {id ? (
        <a
          className="heading-anchor"
          href={`#${id}`}
          aria-label={`Link to ${label}`}
        >
          #
        </a>
      ) : null}
      {renderTiptapInline(node.content, key)}
    </h2>
  );
}

function renderTiptapImage(node: TiptapNode, key: string): ReactNode {
  const src = typeof node.attrs?.src === "string" ? node.attrs.src.trim() : "";
  if (!isSafeImageUrl(src)) return null;
  const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
  const caption =
    typeof node.attrs?.caption === "string" ? node.attrs.caption.trim() : "";
  return (
    <figure key={key} className="post-figure">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="post-image"
      />
      {caption ? (
        <figcaption className="post-figcaption">{caption}</figcaption>
      ) : null}
    </figure>
  );
}

function renderTiptapList(
  node: TiptapNode,
  key: string,
  headingIds: Map<number, string>,
): ReactNode {
  const items = (node.content ?? []).map((item, idx) =>
    renderTiptapListItem(item, `${key}-${idx}`, headingIds),
  );
  if (node.type === "bulletList") {
    return (
      <ul key={key} className="post-body-list">
        {items}
      </ul>
    );
  }
  const start =
    typeof node.attrs?.start === "number" &&
    Number.isInteger(node.attrs.start) &&
    node.attrs.start > 1
      ? node.attrs.start
      : undefined;
  return (
    <ol
      key={key}
      start={start}
      className="post-body-list post-body-list-ordered"
    >
      {items}
    </ol>
  );
}

function renderTiptapBlock(
  node: TiptapNode,
  key: string,
  topLevelIndex: number,
  headingIds: Map<number, string>,
): ReactNode {
  switch (node.type) {
    case "paragraph": {
      if (!node.content || node.content.length === 0) return null;
      return <p key={key}>{renderTiptapInline(node.content, key)}</p>;
    }
    case "heading":
      return renderTiptapHeading(node, key, topLevelIndex, headingIds);
    case "blockquote":
      return (
        <blockquote key={key} className="post-quote">
          {(node.content ?? []).map((child, idx) =>
            renderTiptapBlock(child, `${key}-${idx}`, -1, headingIds),
          )}
        </blockquote>
      );
    case "bulletList":
    case "orderedList":
      return renderTiptapList(node, key, headingIds);
    case "image":
      return renderTiptapImage(node, key);
    case "codeBlock": {
      const code = getTiptapPlainText(node);
      if (!code.trim()) return null;
      return (
        <pre key={key} className="post-code">
          <code>{code}</code>
        </pre>
      );
    }
    case "horizontalRule":
      return <hr key={key} className="post-divider" />;
    default:
      return null;
  }
}

export default function PostBody({
  doc,
  coverImage,
  omitHeadingIds = false,
}: PostBodyProps) {
  const headingIds = omitHeadingIds
    ? new Map<number, string>()
    : extractTiptapHeadings(doc).headingIds;

  return (
    <>
      {coverImage && isSafeImageUrl(coverImage.url) ? (
        <figure className="post-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverImage.url}
            alt={coverImage.alt ?? ""}
            fetchPriority="high"
            decoding="async"
            className="post-cover-image"
          />
        </figure>
      ) : null}

      {(doc.content ?? []).map((node, index) =>
        renderTiptapBlock(node, `doc-${index}`, index, headingIds),
      )}
    </>
  );
}

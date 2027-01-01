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
  /** Canonical TipTap JSON document to render. */
  doc: TiptapDoc;
  /** Optional cover image displayed above the article body. */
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
      return (
        <code
          key={key}
          className="rounded bg-hover px-1.5 py-0.5 text-ds-sm shadow-hairline"
        >
          {content}
        </code>
      );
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
      <h3
        key={key}
        id={id}
        className="mt-[1.75em] mb-[0.5em] text-ds-base font-medium leading-[1.45] text-ink tracking-[-0.01em] print:break-after-avoid"
      >
        {renderTiptapInline(node.content, key)}
      </h3>
    );
  }
  return (
    <h2
      key={key}
      id={id}
      className="section-heading group relative mt-[2.4em] mb-[0.75em] text-ds-h2 font-medium tracking-[-0.015em] leading-[1.4] text-ink scroll-mt-[5.5rem] print:break-after-avoid"
    >
      {id ? (
        <a
          className="hidden xs:inline absolute -left-[1.375rem] top-0 w-[1.375rem] text-muted-subtle opacity-0 font-normal transition-[opacity,color] duration-200 ease-editorial group-hover:opacity-100 hover:text-ink print:hidden"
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
    <figure key={key} className="my-6 print:break-inside-avoid">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="block w-full h-auto rounded-xl"
      />
      {caption ? (
        <figcaption className="mt-2 text-ds-sm text-muted text-center">
          {caption}
        </figcaption>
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
  const listBaseClass =
    "mt-[1.25em] pl-[1.25em] flex flex-col gap-[0.45em] text-ds-base leading-[1.72] tracking-[-0.005em] [&_li]:pl-[0.25em] [&_li::marker]:text-muted-subtle";
  if (node.type === "bulletList") {
    return (
      <ul key={key} className={`${listBaseClass} list-disc`}>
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
      className={`${listBaseClass} list-decimal tabular-nums`}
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
        <blockquote
          key={key}
          className="my-[1.25em] py-[0.25em] pl-[1em] border-l-2 border-underline text-muted text-ds-base leading-[1.72] tracking-[-0.005em] italic [&_p]:m-0 print:break-inside-avoid"
        >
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
        <pre
          key={key}
          className="my-5 px-4 py-3.5 rounded-lg bg-hover border border-divider text-ds-sm leading-[1.55] overflow-x-auto print:break-inside-avoid"
        >
          <code>{code}</code>
        </pre>
      );
    }
    case "horizontalRule":
      return <hr key={key} className="my-7 border-0 border-t border-divider" />;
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
        <figure className="mb-7 print:break-inside-avoid">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverImage.url}
            alt={coverImage.alt ?? ""}
            fetchPriority="high"
            decoding="async"
            className="block w-full h-auto rounded-xl object-cover"
          />
        </figure>
      ) : null}

      {(doc.content ?? []).map((node, index) =>
        renderTiptapBlock(node, `doc-${index}`, index, headingIds),
      )}
    </>
  );
}

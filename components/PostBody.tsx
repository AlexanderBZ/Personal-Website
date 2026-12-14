import {
  type CoverImage,
  isSafeImageUrl,
  type RenderedPostBlock,
} from "@/lib/format";

interface PostBodyProps {
  blocks: RenderedPostBlock[];
  coverImage?: CoverImage | null;
}

export default function PostBody({ blocks, coverImage }: PostBodyProps) {
  return (
    <>
      {coverImage && isSafeImageUrl(coverImage.url) ? (
        <figure className="post-cover">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverImage.url}
            alt={coverImage.alt ?? ""}
            className="post-cover-image"
          />
        </figure>
      ) : null}

      {blocks.map((block) => {
        switch (block.type) {
          case "paragraph":
            return <p key={block.key}>{block.text}</p>;
          case "heading":
            return (
              <h2 key={block.key} id={block.id} className="section-heading">
                <a
                  className="heading-anchor"
                  href={`#${block.id}`}
                  aria-label={`Link to ${block.heading}`}
                >
                  #
                </a>
                {block.heading}
              </h2>
            );
          case "subheading":
            return (
              <h3 key={block.key} id={block.id} className="post-subheading">
                {block.heading}
              </h3>
            );
          case "quote":
            return (
              <blockquote key={block.key} className="post-quote">
                <p>{block.text}</p>
              </blockquote>
            );
          case "list": {
            const ListTag = block.style === "ordered" ? "ol" : "ul";
            return (
              <ListTag
                key={block.key}
                className={
                  block.style === "ordered"
                    ? "post-body-list post-body-list-ordered"
                    : "post-body-list"
                }
              >
                {block.items.map((item, idx) => (
                  <li key={`${block.key}-${idx}`}>{item}</li>
                ))}
              </ListTag>
            );
          }
          case "image":
            if (!isSafeImageUrl(block.url)) return null;
            return (
              <figure key={block.key} className="post-figure">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={block.url}
                  alt={block.alt ?? ""}
                  className="post-image"
                />
                {block.caption ? (
                  <figcaption className="post-figcaption">
                    {block.caption}
                  </figcaption>
                ) : null}
              </figure>
            );
          case "code":
            return (
              <pre key={block.key} className="post-code">
                <code>{block.code}</code>
              </pre>
            );
          case "divider":
            return <hr key={block.key} className="post-divider" />;
        }
      })}
    </>
  );
}

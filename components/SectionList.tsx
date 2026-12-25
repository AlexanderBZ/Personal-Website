import Link from "next/link";
import { useId } from "react";

export interface SectionListItem {
  id: string;
  title: string;
  meta: string;
  /** Optional ISO date string when `meta` represents a date/time. */
  dateTime?: string;
  /** Optional internal or external link URL. */
  href?: string;
  /** Whether the link should open in a new tab. */
  external?: boolean;
}

interface SectionListProps {
  title: string;
  /** Optional internal link for the section heading (e.g. `"/writing"`). */
  titleHref?: string;
  items: SectionListItem[];
}

function isSafeHref(href: string): boolean {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  try {
    const parsed = new URL(href);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

/**
 * Reusable section list with a hairline heading, item titles on the left,
 * and muted metadata/dates on the right. Used for Writing posts and Angel Investments.
 */
export default function SectionList({
  title,
  titleHref,
  items,
}: SectionListProps) {
  const headingId = useId();

  if (items.length === 0) return null;

  const safeTitleHref =
    titleHref && isSafeHref(titleHref) ? titleHref : undefined;

  const linkRowClass =
    "flex items-baseline justify-between gap-4 py-[0.8125rem] transition-opacity duration-[160ms] ease-editorial [@media(hover:hover)]:group-hover/list:opacity-[0.34] [@media(hover:hover)]:hover:!opacity-100";

  return (
    <section className="pt-10 md:pt-11" aria-labelledby={headingId}>
      <h2
        id={headingId}
        className="block text-muted text-ds-base font-normal leading-normal pb-[0.5625rem] border-b border-hairline"
      >
        {safeTitleHref ? (
          <Link
            href={safeTitleHref}
            className="text-inherit no-underline transition-colors duration-150 hover:text-ink"
          >
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>
      <ul className="group/list flex flex-col list-none">
        {items.map((item) => {
          const safeHref =
            item.href && isSafeHref(item.href) ? item.href : undefined;
          const content = (
            <>
              <h3 className="inline-flex items-center text-ink text-ds-base font-medium leading-normal tracking-[-0.01em]">
                {item.title}
              </h3>
              {item.dateTime ? (
                <time
                  dateTime={item.dateTime}
                  className="text-muted-subtle text-ds-base font-normal leading-normal tabular-nums whitespace-nowrap"
                >
                  {item.meta}
                </time>
              ) : (
                <span className="text-muted-subtle text-ds-base font-normal leading-normal tabular-nums whitespace-nowrap">
                  {item.meta}
                </span>
              )}
            </>
          );

          return (
            <li key={item.id} className="border-b border-hairline last:border-b-0">
              {safeHref ? (
                item.external ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkRowClass}
                  >
                    {content}
                  </a>
                ) : (
                  <Link href={safeHref} className={linkRowClass}>
                    {content}
                  </Link>
                )
              ) : (
                <div className="flex items-baseline justify-between gap-4 py-[0.8125rem]">
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

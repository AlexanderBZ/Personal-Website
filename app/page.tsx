import type { Metadata } from "next";
import Link from "next/link";
import EmailPrompt from "@/components/EmailPrompt";
import SectionList from "@/components/SectionList";
import SiteFooter from "@/components/SiteFooter";
import ThemeToggle from "@/components/ThemeToggle";
import { formatPostDate, getAllPosts, toPostListItems } from "@/lib/posts";
import { serializeJsonLd, SITE_CONFIG } from "@/lib/site";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

const homeJsonLd = serializeJsonLd({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
      description: SITE_CONFIG.description,
      jobTitle: "Builder & Angel Investor",
      homeLocation: {
        "@type": "Place",
        name: SITE_CONFIG.location,
      },
      sameAs: [
        SITE_CONFIG.links.linkedin,
        SITE_CONFIG.links.github,
        SITE_CONFIG.links.x,
      ],
    },
    {
      "@type": "WebSite",
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
      description: SITE_CONFIG.description,
    },
  ],
});

export default async function Home() {
  const posts = await getAllPosts();
  const lastUpdated = posts[0]?.date;
  const postItems = toPostListItems(posts);

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: homeJsonLd }}
      />
      <div className="top-row">
        <a
          href="#top"
          className="site-mark"
          aria-label={SITE_CONFIG.name}
        />
        <ThemeToggle />
      </div>

      <article className="article article-home">
        <header>
          <h1>{SITE_CONFIG.name}</h1>
          {lastUpdated ? (
            <span className="article-meta">
              Updated{" "}
              <time dateTime={lastUpdated}>{formatPostDate(lastUpdated)}</time>
            </span>
          ) : null}
        </header>
        <p>
          Builder. Angel Investor. Optimist. Helping founders go from -1 to 0.
        </p>
        <p>
          Product, UX, customer intros (+ occasional angel check). See my{" "}
          <Link className="basic-link" href="/portfolio">
            portfolio
          </Link>
          .
        </p>
        <EmailPrompt />
      </article>

      <SectionList title="Writing" titleHref="/writing" items={postItems} />

      <SiteFooter />
    </div>
  );
}

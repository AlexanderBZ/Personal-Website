import type { Metadata } from "next";
import Link from "next/link";
import EmailPrompt from "@/components/EmailPrompt";
import SectionList from "@/components/SectionList";
import SiteFooter from "@/components/SiteFooter";
import { formatPostDate, getAllPosts, toPostListItems } from "@/lib/posts";
import { serializeJsonLd, SITE_CONFIG } from "@/lib/site";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

const PERSON_ID = `${SITE_CONFIG.url}/#person`;
const WEBSITE_ID = `${SITE_CONFIG.url}/#website`;

const homeJsonLd = serializeJsonLd({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": PERSON_ID,
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
      description: SITE_CONFIG.description,
      jobTitle: "Angel Investor & Infra Product Manager at Salesforce",
      worksFor: {
        "@type": "Organization",
        name: "Salesforce",
      },
      alumniOf: {
        "@type": "CollegeOrUniversity",
        name: "Washington University in St. Louis",
      },
      knowsAbout: [
        "AI Infrastructure",
        "AI Agents",
        "Agent Evaluations",
        "Product Management",
        "Angel Investing",
      ],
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
      "@id": WEBSITE_ID,
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
      description: SITE_CONFIG.description,
      inLanguage: "en-US",
      publisher: {
        "@id": PERSON_ID,
      },
    },
    {
      "@type": "ProfilePage",
      "@id": `${SITE_CONFIG.url}/#profile`,
      url: SITE_CONFIG.url,
      name: SITE_CONFIG.name,
      isPartOf: {
        "@id": WEBSITE_ID,
      },
      mainEntity: {
        "@id": PERSON_ID,
      },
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
      <div className="flex items-center justify-between mb-10 md:h-[3.75rem] md:mb-2">
        <a
          href="#top"
          className="block w-[1.375rem] h-[1.375rem] rounded bg-mark transition-[transform,border-radius] duration-[450ms] ease-editorial hover:rotate-90 hover:rounded-[0.3125rem]"
          aria-label={SITE_CONFIG.name}
        />
      </div>

      <article className="article article-home">
        <header className="flex flex-col gap-1 md:gap-0.5 mb-6 md:mb-[1.375rem]">
          <h1 className="text-ds-base leading-normal font-medium tracking-[-0.01em] text-ink">
            {SITE_CONFIG.name}
          </h1>
          {lastUpdated ? (
            <span className="text-ds-base text-muted tabular-nums">
              Updated{" "}
              <time dateTime={lastUpdated}>{formatPostDate(lastUpdated)}</time>
            </span>
          ) : null}
        </header>
        <p>Builder. Angel Investor. Optimist.</p>
        <p>
          I work on new ideas at the frontier of AI, turn them into infra products people love, and help ambitious technical founders along the way. See my{" "}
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

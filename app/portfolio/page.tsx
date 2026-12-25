import type { Metadata } from "next";
import PageLayout from "@/components/PageLayout";
import SectionList from "@/components/SectionList";
import { investments, toInvestmentListItems } from "@/lib/portfolio";
import {
  createBreadcrumbJsonLd,
  createPageMetadata,
  serializeJsonLd,
  SITE_CONFIG,
} from "@/lib/site";

const PORTFOLIO_DESCRIPTION =
  "Angel investments and portfolio companies backed by Alexander Zwerner.";

export const metadata: Metadata = createPageMetadata({
  title: "Portfolio",
  description: PORTFOLIO_DESCRIPTION,
  path: "/portfolio",
});

const portfolioJsonLd = serializeJsonLd({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "CollectionPage",
      "@id": `${SITE_CONFIG.url}/portfolio#collection`,
      url: `${SITE_CONFIG.url}/portfolio`,
      name: `Portfolio | ${SITE_CONFIG.name}`,
      description: PORTFOLIO_DESCRIPTION,
      inLanguage: "en-US",
      isPartOf: {
        "@id": `${SITE_CONFIG.url}/#website`,
      },
    },
    createBreadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Portfolio", path: "/portfolio" },
    ]),
  ],
});

export default function PortfolioPage() {
  const investmentItems = toInvestmentListItems(investments);

  return (
    <PageLayout
      title="Portfolio"
      meta={
        <p className="text-ds-base text-muted">
          Founders and teams I&rsquo;ve backed early.
        </p>
      }
      after={<SectionList title="Angel Investments" items={investmentItems} />}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: portfolioJsonLd }}
      />
      {investments.length === 0 ? <p>No investments listed yet.</p> : null}
    </PageLayout>
  );
}

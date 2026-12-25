import type { Metadata } from "next";
import PageLayout from "@/components/PageLayout";
import SectionList from "@/components/SectionList";
import { getAllPosts, toPostListItems } from "@/lib/posts";
import {
  createBreadcrumbJsonLd,
  createPageMetadata,
  serializeJsonLd,
  SITE_CONFIG,
} from "@/lib/site";

const WRITING_DESCRIPTION =
  "Essays and notes on building and investing at the earliest stages.";

export const metadata: Metadata = createPageMetadata({
  title: "Writing",
  description: WRITING_DESCRIPTION,
  path: "/writing",
});

const writingJsonLd = serializeJsonLd({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Blog",
      "@id": `${SITE_CONFIG.url}/writing#blog`,
      url: `${SITE_CONFIG.url}/writing`,
      name: `Writing | ${SITE_CONFIG.name}`,
      description: WRITING_DESCRIPTION,
      inLanguage: "en-US",
      author: {
        "@type": "Person",
        "@id": `${SITE_CONFIG.url}/#person`,
        name: SITE_CONFIG.name,
        url: SITE_CONFIG.url,
      },
    },
    createBreadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Writing", path: "/writing" },
    ]),
  ],
});

export default async function WritingPage() {
  const posts = await getAllPosts();
  const postItems = toPostListItems(posts);

  return (
    <PageLayout
      title="Writing"
      meta={
        <p className="text-ds-base text-muted">
          Notes on technology, markets, and building.
        </p>
      }
      after={<SectionList title="All posts" items={postItems} />}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: writingJsonLd }}
      />
      {posts.length === 0 ? <p>No posts yet.</p> : null}
    </PageLayout>
  );
}

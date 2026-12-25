import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import PageLayout from "@/components/PageLayout";
import PostActions from "@/components/PostActions";
import PostBody from "@/components/PostBody";
import SectionList from "@/components/SectionList";
import SubscribeForm from "@/components/SubscribeForm";
import {
  formatPostDate,
  getAllPosts,
  getPostById,
  getPostRedirectByPreviousId,
  toPostListItems,
} from "@/lib/posts";
import {
  createBreadcrumbJsonLd,
  createPageMetadata,
  getPostUrl,
  serializeJsonLd,
  SITE_CONFIG,
  toAbsoluteUrl,
} from "@/lib/site";
import {
  countTiptapWords,
  extractTiptapHeadings,
  getPostTiptapDoc,
  getReadingMinutesFromWordCount,
} from "@/lib/tiptap-doc";

export async function generateStaticParams() {
  const posts = await getAllPosts();
  return posts.map((post) => ({
    id: post.id,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const post = await getPostById(id);

  if (!post) {
    return {
      title: "Not Found",
    };
  }

  const metadata = createPageMetadata({
    title: post.title,
    description: post.summary,
    path: `/writing/${post.id}`,
    type: "article",
    publishedTime: post.date,
    modifiedTime: post.updatedAt ?? post.date,
  });

  const ogImage = {
    url: `/writing/${encodeURIComponent(post.id)}/opengraph-image`,
    width: 1200,
    height: 630,
    alt: post.title,
    type: "image/png",
  };

  return {
    ...metadata,
    openGraph: {
      ...metadata.openGraph,
      images: [ogImage],
    },
    twitter: {
      ...metadata.twitter,
      images: [ogImage],
    },
  };
}

export default async function WritingPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const post = await getPostById(id);

  if (!post) {
    const redirectedPost = await getPostRedirectByPreviousId(id);
    if (redirectedPost) {
      permanentRedirect(`/writing/${encodeURIComponent(redirectedPost.id)}`);
    }
    notFound();
  }

  const allPosts = await getAllPosts();
  const morePostItems = toPostListItems(
    allPosts.filter((candidate) => candidate.id !== post.id).slice(0, 3),
  );

  const doc = getPostTiptapDoc(post);
  const { sections } = extractTiptapHeadings(doc);
  const wordCount = post.wordCount ?? countTiptapWords(doc);
  const readingMinutes = getReadingMinutesFromWordCount(wordCount);
  const postUrl = getPostUrl(post.id);
  const ogImageUrl = `${postUrl}/opengraph-image`;
  const postImages = post.coverImage?.url
    ? [toAbsoluteUrl(post.coverImage.url), ogImageUrl]
    : ogImageUrl;
  const personRef = {
    "@type": "Person",
    "@id": `${SITE_CONFIG.url}/#person`,
    name: SITE_CONFIG.name,
    url: SITE_CONFIG.url,
  };
  const postJsonLd = serializeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${postUrl}#article`,
        headline: post.title,
        description: post.summary,
        datePublished: post.date,
        dateModified: post.updatedAt ?? post.date,
        wordCount,
        inLanguage: "en-US",
        image: postImages,
        url: postUrl,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": postUrl,
        },
        author: personRef,
        publisher: personRef,
      },
      createBreadcrumbJsonLd([
        { name: "Home", path: "/" },
        { name: "Writing", path: "/writing" },
        { name: post.title, path: `/writing/${encodeURIComponent(post.id)}` },
      ]),
    ],
  });

  return (
    <PageLayout
      isPost
      title={post.title}
      meta={
        <span className="text-ds-base text-muted-subtle tabular-nums">
          {SITE_CONFIG.name} ·{" "}
          <time dateTime={post.date}>{formatPostDate(post.date)}</time> ·{" "}
          {readingMinutes} min read
        </span>
      }
      tocItems={sections}
      backHref="/writing"
      backLabel="Writing"
      after={
        <>
          <PostActions title={post.title} />
          <SubscribeForm variant="block" />
          <SectionList
            title="More writing"
            titleHref="/writing"
            items={morePostItems}
          />
        </>
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: postJsonLd }}
      />
      <PostBody doc={doc} coverImage={post.coverImage} />
    </PageLayout>
  );
}

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import PageLayout from "@/components/PageLayout";
import PostActions from "@/components/PostActions";
import SubscribeForm from "@/components/SubscribeForm";
import {
  formatPostDate,
  getAllPosts,
  getPostById,
  getPostRedirectByPreviousId,
  getReadingMinutes,
  parsePostContent,
} from "@/lib/posts";
import {
  createPageMetadata,
  getPostUrl,
  serializeJsonLd,
  SITE_CONFIG,
} from "@/lib/site";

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

  return createPageMetadata({
    title: post.title,
    description: post.summary,
    path: `/writing/${post.id}`,
    type: "article",
    publishedTime: post.date,
  });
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

  const { sections, blocks } = parsePostContent(post.content);
  const readingMinutes = getReadingMinutes(post.content);
  const postUrl = getPostUrl(post.id);
  const postJsonLd = serializeJsonLd({
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.summary,
    datePublished: post.date,
    dateModified: post.date,
    image: `${postUrl}/opengraph-image`,
    url: postUrl,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": postUrl,
    },
    author: {
      "@type": "Person",
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
    },
    publisher: {
      "@type": "Person",
      name: SITE_CONFIG.name,
      url: SITE_CONFIG.url,
    },
  });

  return (
    <PageLayout
      isPost
      title={post.title}
      meta={
        <span className="article-read-time">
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
        </>
      }
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: postJsonLd }}
      />
      {blocks.map((block) =>
        block.type === "paragraph" ? (
          <p key={block.key}>{block.text}</p>
        ) : (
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
        ),
      )}
    </PageLayout>
  );
}

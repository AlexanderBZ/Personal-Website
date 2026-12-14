import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import PageLayout from "@/components/PageLayout";
import PostActions from "@/components/PostActions";
import PostBody from "@/components/PostBody";
import SubscribeForm from "@/components/SubscribeForm";
import {
  formatPostDate,
  getAllPosts,
  getPostById,
  getPostRedirectByPreviousId,
} from "@/lib/posts";
import {
  createPageMetadata,
  getPostUrl,
  serializeJsonLd,
  SITE_CONFIG,
} from "@/lib/site";
import {
  countTiptapWords,
  extractTiptapHeadings,
  getPostTiptapDoc,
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

  const doc = getPostTiptapDoc(post);
  const { sections } = extractTiptapHeadings(doc);
  const readingMinutes = Math.max(
    1,
    Math.round((post.wordCount ?? countTiptapWords(doc)) / 220),
  );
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
      <PostBody doc={doc} coverImage={post.coverImage} />
    </PageLayout>
  );
}

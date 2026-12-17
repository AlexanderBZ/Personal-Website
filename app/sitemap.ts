import type { MetadataRoute } from "next";
import { getAllPosts, isValidIsoDate } from "@/lib/posts";
import { getPostUrl, SITE_CONFIG, toAbsoluteUrl } from "@/lib/site";

function toValidDate(value?: string): Date | undefined {
  if (!value) return undefined;
  if (isValidIsoDate(value)) {
    return new Date(value);
  }
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp) ? undefined : new Date(timestamp);
}

function getLatestDate(dates: Array<Date | undefined>): Date | undefined {
  let latest: Date | undefined;
  for (const date of dates) {
    if (date && (!latest || date.getTime() > latest.getTime())) {
      latest = date;
    }
  }
  return latest;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await getAllPosts();
  const postDates = posts.map((post) => toValidDate(post.updatedAt ?? post.date));
  const latestPostDate = getLatestDate(postDates);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: SITE_CONFIG.url,
      ...(latestPostDate ? { lastModified: latestPostDate } : {}),
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${SITE_CONFIG.url}/writing`,
      ...(latestPostDate ? { lastModified: latestPostDate } : {}),
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${SITE_CONFIG.url}/portfolio`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];

  const postRoutes: MetadataRoute.Sitemap = posts.map((post, index) => {
    const lastModified = postDates[index];
    return {
      url: getPostUrl(post.id),
      ...(lastModified ? { lastModified } : {}),
      ...(post.coverImage?.url
        ? { images: [toAbsoluteUrl(post.coverImage.url)] }
        : {}),
      changeFrequency: "monthly",
      priority: 0.6,
    };
  });

  return [...staticRoutes, ...postRoutes];
}


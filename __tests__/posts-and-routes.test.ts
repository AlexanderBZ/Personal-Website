import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getFeedXml } from "@/app/feed.xml/route";
import { GET as getLlmsTxt } from "@/app/llms.txt/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import {
  getPostHogCorrelationHeaders,
  loadPostHog,
} from "@/lib/posthog-client";
import {
  getPostHogClient,
  getPostHogCorrelationFromRequest,
  shutdownPostHog,
} from "@/lib/posthog-server";
import { isLocalhostHost, shouldEnablePostHog } from "@/lib/posthog-shared";
import {
  deletePostAndList,
  getAllPosts,
  getPostById,
  LOCAL_DEV_SAMPLE_POST,
  PostConflictError,
  readPostsFromDisk,
  savePostAndList,
  type WritingPost,
} from "@/lib/posts";
import { SITE_CONFIG } from "@/lib/site";

const FIXTURE_POSTS_PATH = path.join(process.cwd(), "lib", "posts.json");

describe("lib/posts, SEO routes, and PostHog server helpers", () => {
  let tempDir: string;
  let tempPostsPath: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-posts-routes-"));
    tempPostsPath = path.join(tempDir, "posts.json");
    fs.copyFileSync(FIXTURE_POSTS_PATH, tempPostsPath);

    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("BLOB_STORE_ID", "");
    vi.stubEnv("LOCAL_BLOB_PATH", tempPostsPath);
  });

  afterEach(async () => {
    await shutdownPostHog();
    vi.unstubAllEnvs();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("reads, creates, updates, renames, and deletes posts with conflict detection", async () => {
    const initial = readPostsFromDisk();
    expect(Array.isArray(initial)).toBe(true);

    const newPost: WritingPost = {
      id: "unit-test-post",
      title: "Unit Test Post & <script>",
      date: "2026-11-11",
      summary: "Testing post persistence & XML escaping",
      content: ["Paragraph one.", { heading: "Details" }, "Paragraph two."],
    };

    const { post: created } = await savePostAndList({ post: newPost });
    expect(created.id).toBe("unit-test-post");

    // Duplicate creation should throw PostConflictError
    await expect(savePostAndList({ post: newPost })).rejects.toThrow(
      PostConflictError,
    );

    // Updating existing post and renaming slug
    const { post: renamed } = await savePostAndList({
      originalId: "unit-test-post",
      post: { ...newPost, id: "unit-test-post-renamed" },
    });
    expect(renamed.id).toBe("unit-test-post-renamed");

    // Deleting the post restores original state
    await deletePostAndList("unit-test-post-renamed");
    expect(readPostsFromDisk().some((p) => p.id === "unit-test-post-renamed")).toBe(
      false,
    );
  });

  it("generates robots.txt, sitemap.xml, and llms.txt", async () => {
    const robotsConfig = robots();
    expect(robotsConfig.sitemap).toBe(`${SITE_CONFIG.url}/sitemap.xml`);
    expect(robotsConfig.rules).toEqual({
      userAgent: "*",
      allow: ["/", "/api/media/"],
      disallow: ["/studio", "/api/", "/ingest/"],
    });

    const posts = await getAllPosts();
    if (posts[0]) {
      const found = await getPostById(posts[0].id);
      expect(found?.title).toBe(posts[0].title);
    }

    const sitemapEntries = await sitemap();
    expect(sitemapEntries.some((entry) => entry.url === SITE_CONFIG.url)).toBe(
      true,
    );
    expect(
      sitemapEntries.some((entry) => entry.url === `${SITE_CONFIG.url}/writing`),
    ).toBe(true);
    expect(
      sitemapEntries.some(
        (entry) => entry.url === `${SITE_CONFIG.url}/portfolio`,
      ),
    ).toBe(true);

    const llmsResponse = await getLlmsTxt();
    expect(llmsResponse.headers.get("Content-Type")).toContain("text/plain");
    const llmsTxt = await llmsResponse.text();
    expect(llmsTxt).toContain(`# ${SITE_CONFIG.name}`);
    expect(llmsTxt).toContain(`> ${SITE_CONFIG.description}`);
    expect(llmsTxt).toContain("What are you exploring now and why?");
    expect(llmsTxt).toContain(
      "What non-traditional things were you doing as a kid?",
    );
    expect(llmsTxt).toContain(
      "[AstroForge](https://www.astroforge.com/): Series B",
    );
    expect(llmsTxt).toContain(`Email: ${SITE_CONFIG.links.email}`);
    expect(llmsTxt).toContain(`GitHub: ${SITE_CONFIG.links.github}`);
  });

  it("includes published posts dynamically in llms.txt", async () => {
    const post: WritingPost = {
      id: "llms-dynamic-post",
      title: "Notes on -1 to 0",
      date: "2026-12-01",
      summary: "Lessons from helping early-stage founders.",
      content: ["Body paragraph."],
    };

    await savePostAndList({ post });
    const llmsTxt = await (await getLlmsTxt()).text();

    expect(llmsTxt).toContain("## Writing");
    expect(llmsTxt).toContain(`- [Notes on -1 to 0](${SITE_CONFIG.url}/writing/llms-dynamic-post) (2026-12-01): Lessons from helping early-stage founders.`);
  });

  it("generates RSS feed (/feed.xml) with XML escaping and uses updatedAt + coverImage in sitemap", async () => {
    const post: WritingPost = {
      id: "rss-and-sitemap-post",
      title: "Building & Scaling <0 to 1>",
      date: "2026-12-01",
      updatedAt: "2026-12-10T15:30:00.000Z",
      summary: 'Notes on "PMF" & early founders.',
      coverImage: {
        url: "/api/media/uploads/2026/12/cover.png",
        alt: "Cover",
      },
      content: ["Body paragraph."],
    };

    await savePostAndList({ post });

    const sitemapEntries = await sitemap();
    const postEntry = sitemapEntries.find(
      (entry) => entry.url === `${SITE_CONFIG.url}/writing/rss-and-sitemap-post`,
    );
    expect(postEntry?.lastModified).toEqual(new Date("2026-12-10T15:30:00.000Z"));
    expect(postEntry?.images).toEqual([
      `${SITE_CONFIG.url}/api/media/uploads/2026/12/cover.png`,
    ]);

    const feedResponse = await getFeedXml();
    expect(feedResponse.headers.get("Content-Type")).toContain(
      "application/rss+xml",
    );
    const xml = await feedResponse.text();
    expect(xml).toContain("<rss version=\"2.0\"");
    expect(xml).toContain(`<link>${SITE_CONFIG.url}</link>`);
    expect(xml).toContain(
      "<title>Building &amp; Scaling &lt;0 to 1&gt;</title>",
    );
    expect(xml).toContain(
      "<description>Notes on &quot;PMF&quot; &amp; early founders.</description>",
    );
    expect(xml).toContain(
      `<guid isPermaLink="true">${SITE_CONFIG.url}/writing/rss-and-sitemap-post</guid>`,
    );
    expect(xml).toContain("<lastBuildDate>Thu, 10 Dec 2026 15:30:00 GMT</lastBuildDate>");
  });

  it("returns a sample post only in local development when no published posts exist", async () => {
    fs.writeFileSync(tempPostsPath, "[]\n", "utf8");

    // In production or tests, no sample post is returned
    vi.stubEnv("NODE_ENV", "production");
    expect(await getAllPosts()).toEqual([]);

    // In local development with no published posts, returns the local sample post
    vi.stubEnv("NODE_ENV", "development");
    const devPosts = await getAllPosts();
    expect(devPosts).toEqual([LOCAL_DEV_SAMPLE_POST]);
    expect(await getPostById(LOCAL_DEV_SAMPLE_POST.id)).toEqual(
      LOCAL_DEV_SAMPLE_POST,
    );
  });

  it("extracts PostHog correlation headers and guards server client initialization", () => {
    const req = new Request("https://alexanderzwerner.com/api/studio/posts", {
      headers: {
        "X-POSTHOG-DISTINCT-ID": "  admin-user  ",
        "X-POSTHOG-SESSION-ID": "  session-123  ",
      },
    });

    expect(getPostHogCorrelationFromRequest(req)).toEqual({
      distinctId: "admin-user",
      sessionId: "session-123",
    });
    expect(getPostHogCorrelationFromRequest()).toEqual({});

    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    expect(getPostHogClient()).toBeNull();

    // Detects localhost hosts (with or without ports)
    expect(isLocalhostHost("localhost:3000")).toBe(true);
    expect(isLocalhostHost("127.0.0.1:3000")).toBe(true);
    expect(isLocalhostHost("[::1]:3000")).toBe(true);
    expect(isLocalhostHost("dev.localhost")).toBe(true);
    expect(isLocalhostHost("alexanderzwerner.com")).toBe(false);

    // Disabled in development / localhost by default even when token is present
    expect(
      shouldEnablePostHog({
        token: "phc_test",
        nodeEnv: "development",
        enableLocal: "false",
      }),
    ).toBe(false);
    expect(
      shouldEnablePostHog({
        token: "phc_test",
        nodeEnv: "production",
        host: "localhost:3000",
      }),
    ).toBe(false);

    // Enabled in production on non-localhost domain or when NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL=true
    expect(
      shouldEnablePostHog({
        token: "phc_test",
        nodeEnv: "production",
        host: "alexanderzwerner.com",
      }),
    ).toBe(true);
    expect(
      shouldEnablePostHog({
        token: "phc_test",
        nodeEnv: "development",
        enableLocal: "true",
        host: "localhost:3000",
      }),
    ).toBe(true);

    // getPostHogClient skips initialization on localhost unless NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL=true
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_test");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL", "false");
    const localhostReq = new Request("http://localhost:3000/api/studio/posts");
    expect(getPostHogClient(localhostReq)).toBeNull();
  });

  it("guards lazy client PostHog loading on localhost/SSR and preserves extra headers", async () => {
    expect(await loadPostHog()).toBeNull();
    expect(
      getPostHogCorrelationHeaders({ "Content-Type": "application/json" }),
    ).toEqual({ "Content-Type": "application/json" });
  });
});


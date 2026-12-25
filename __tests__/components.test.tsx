import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockUsePathname = vi.fn<() => string | null>(() => null);

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";
import NotFound from "@/app/not-found";
import PortfolioPage, {
  metadata as portfolioMetadata,
} from "@/app/portfolio/page";
import { metadata as studioLayoutMetadata } from "@/app/studio/layout";
import { metadata as studioMetadata } from "@/app/studio/page";
import EmailPrompt from "@/components/EmailPrompt";
import StudioAdmin from "@/components/studio/StudioAdmin";
import { PreviewOverlay } from "@/components/studio/StudioModals";
import NavigationTracker from "@/components/NavigationTracker";
import PageLayout from "@/components/PageLayout";
import PostAside from "@/components/PostAside";
import PostBackLink from "@/components/PostBackLink";
import SectionList from "@/components/SectionList";
import SiteFooter from "@/components/SiteFooter";
import SubscribeForm from "@/components/SubscribeForm";
import {
  getPreviousPath,
  recordNavigation,
  resetNavigation,
} from "@/lib/navigation";
import { blocksToTiptapDoc } from "@/lib/tiptap-doc";

describe("SubscribeForm", () => {
  it("renders the end-of-post block with a labelled email field", () => {
    const html = renderToStaticMarkup(<SubscribeForm variant="block" />);
    expect(html).toContain("Get new posts by email.");
    expect(html).toContain('type="email"');
    expect(html).toContain('autoComplete="email"');
    expect(html).toContain("Email address</label>");
    expect(html).toContain('type="submit"');
  });

  it("renders the inline variant collapsed as a Subscribe link", () => {
    const html = renderToStaticMarkup(<SubscribeForm variant="inline" />);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain(">Subscribe</button>");
    expect(html).not.toContain("<input");
  });

  it("uses a custom label for the inline trigger", () => {
    const html = renderToStaticMarkup(
      <SubscribeForm variant="inline" label="Subscribe by Email" />,
    );
    expect(html).toContain(">Subscribe by Email</button>");
  });

  it("renders the shared SiteFooter with local time and Subscribe by Email", () => {
    const html = renderToStaticMarkup(<SiteFooter />);
    expect(html).toContain("San Francisco");
    expect(html).not.toContain('href="/feed.xml"');
    expect(html).toContain(">Subscribe by Email</button>");
  });
});

describe("Navigation history tracking", () => {
  afterEach(() => {
    resetNavigation();
  });

  it("tracks the previous in-app pathname without affecting SSR", () => {
    resetNavigation();

    // Direct load / SSR: no previous path
    expect(getPreviousPath("/writing/sample")).toBeNull();

    // Navigate from home -> post
    recordNavigation("/");
    expect(getPreviousPath("/writing/sample")).toBe("/");
    recordNavigation("/writing/sample");
    expect(getPreviousPath("/writing/sample")).toBe("/");

    // Navigate from /writing -> post
    recordNavigation("/writing");
    expect(getPreviousPath("/writing/sample")).toBe("/writing");
    recordNavigation("/writing/sample");
    expect(getPreviousPath("/writing/sample")).toBe("/writing");
  });
});

describe("UI Components", () => {
  describe("SectionList", () => {
    it("returns empty markup when items array is empty", () => {
      const html = renderToStaticMarkup(
        <SectionList title="Writing" items={[]} />,
      );
      expect(html).toBe("");
    });

    it("renders internal links, external links, time elements, and neutralizes unsafe hrefs", () => {
      const html = renderToStaticMarkup(
        <SectionList
          title="Links"
          items={[
            {
              id: "internal",
              title: "Hello Again",
              meta: "04/05/2026",
              dateTime: "2026-04-05",
              href: "/writing/hello-again",
            },
            {
              id: "external",
              title: "AstroForge",
              meta: "Series B",
              href: "https://www.astroforge.com/",
              external: true,
            },
            {
              id: "unsafe",
              title: "Unsafe Link",
              meta: "Blocked",
              href: "javascript:alert(1)",
            },
          ]}
        />,
      );

      expect(html).toContain('href="/writing/hello-again"');
      expect(html).toContain('<time dateTime="2026-04-05">04/05/2026</time>');
      expect(html).toContain(
        'href="https://www.astroforge.com/" target="_blank" rel="noopener noreferrer"',
      );
      expect(html).not.toContain("javascript:alert(1)");
      expect(html).toContain('<div class="post-list-row"><h3>Unsafe Link</h3>');
    });
  });

  describe("PageLayout and NotFound", () => {
    it("renders page layout with back link, table of contents, and body content", () => {
      const html = renderToStaticMarkup(
        <PageLayout
          isPost
          preTitle={<time dateTime="2026-11-11">Nov 11, 2026</time>}
          title="Sample Essay"
          meta={<span className="article-read-time">Alexander Zwerner · 1 min read</span>}
          tocItems={[{ id: "part-1", label: "Part 1" }]}
        >
          <p>Essay body paragraph.</p>
        </PageLayout>,
      );

      expect(html).toContain("<h1>Sample Essay</h1>");
      expect(html).toContain('href="#part-1"');
      expect(html).toContain("<p>Essay body paragraph.</p>");
    });

    it("renders EmailPrompt with a direct mailto link and no dropdown drawer", () => {
      const html = renderToStaticMarkup(<EmailPrompt />);
      expect(html).toContain('href="mailto:alexander@alexanderzwerner.com?subject=');
      expect(html).toContain(">email</a>");
      expect(html).not.toContain("aria-expanded");
      expect(html).not.toContain("prompt-wrap");
    });

    it("renders Studio PreviewOverlay article view matching WritingPostPage", () => {
      const html = renderToStaticMarkup(
        <PreviewOverlay
          title="Sample Draft"
          date="2026-11-11"
          summary="Short summary"
          status="draft"
          contentDoc={blocksToTiptapDoc([
            { heading: "Intro" },
            "First paragraph body.",
          ])}
          coverImage={null}
          onClose={() => {}}
        />,
      );
      expect(html).toContain("<h1>Sample Draft</h1>");
      expect(html).toContain('class="article-read-time"');
      expect(html).toContain("Alexander Zwerner");
      expect(html).toContain("1 min read");
      expect(html).toContain("Share on X");
      expect(html).toContain("Get new posts by email.");
    });

    it("renders NotFound page", () => {
      const html = renderToStaticMarkup(<NotFound />);
      expect(html).toContain("Page not found");
      expect(html).toContain("The page you are looking for does not exist.");
    });

    it("renders PortfolioPage with investments and canonical metadata", () => {
      expect(portfolioMetadata.title).toBe("Portfolio");
      expect(portfolioMetadata.alternates?.canonical).toBe("/portfolio");

      const html = renderToStaticMarkup(<PortfolioPage />);
      expect(html).toContain("<h1>Portfolio</h1>");
      expect(html).toContain("Angel Investments");
      expect(html).toContain("AstroForge");
    });

    it("renders ErrorPage and GlobalError boundaries", () => {
      const error = new Error("Boom");
      const reset = vi.fn();

      const errorHtml = renderToStaticMarkup(
        <ErrorPage error={error} reset={reset} />,
      );
      expect(errorHtml).toContain("<h1>Something went wrong</h1>");
      expect(errorHtml).toContain("An unexpected error occurred.");
      expect(errorHtml).toContain(">Try again</button>");

      const globalErrorHtml = renderToStaticMarkup(
        <GlobalError error={error} reset={reset} />,
      );
      expect(globalErrorHtml).toContain('<html lang="en">');
      expect(globalErrorHtml).toContain("<body>");
    });
  });

  describe("PostBackLink, PostAside, and NavigationTracker", () => {
    afterEach(() => {
      resetNavigation();
      mockUsePathname.mockReturnValue(null);
    });

    it("renders default back link on SSR/direct visit and adapts to Index when coming from home", () => {
      mockUsePathname.mockReturnValue("/writing/sample");
      const directHtml = renderToStaticMarkup(
        <PostBackLink href="/writing" label="Writing" />,
      );
      expect(directHtml).toContain('href="/writing"');
      expect(directHtml).toContain("Writing");

      // Navigating from / to /writing/sample switches back link to Index (/)
      recordNavigation("/");
      recordNavigation("/writing/sample");
      const fromHomeHtml = renderToStaticMarkup(
        <PostBackLink href="/writing" label="Writing" />,
      );
      expect(fromHomeHtml).toContain('href="/"');
      expect(fromHomeHtml).toContain("Index");
    });

    it("renders PostAside as empty when items are empty and with TOC when provided", () => {
      const withoutToc = renderToStaticMarkup(<PostAside />);
      expect(withoutToc).toBe("");

      const withToc = renderToStaticMarkup(
        <PostAside items={[{ id: "intro", label: "Intro" }]} />,
      );
      expect(withToc).toContain('aria-label="Table of contents"');
      expect(withToc).toContain('href="#intro"');
      expect(withToc).toContain("On this page");
    });

    it("renders NavigationTracker as null", () => {
      expect(renderToStaticMarkup(<NavigationTracker />)).toBe("");
    });
  });

  describe("StudioAdmin and /studio routes", () => {
    it("exports shared noindex/nofollow metadata on /studio layout and page", () => {
      for (const meta of [studioLayoutMetadata, studioMetadata]) {
        expect(meta.title).toBe("Studio");
        expect(meta.robots).toEqual({
          index: false,
          follow: false,
        });
      }
    });

    it("renders GitHub login gate when unauthenticated", () => {
      const html = renderToStaticMarkup(
        <StudioAdmin initialAuthenticated={false} initialPosts={[]} />,
      );

      expect(html).toContain("<h1>Studio</h1>");
      expect(html).toContain(
        "Sign in with an authorized GitHub account to open the writing studio.",
      );
      expect(html).toContain("Continue with GitHub");
      expect(html).not.toContain('type="password"');
      expect(html).not.toContain(">Publish<");
    });

    it("renders the main Articles page when authenticated with no existing posts", () => {
      const html = renderToStaticMarkup(
        <StudioAdmin initialAuthenticated={true} initialPosts={[]} />,
      );

      expect(html).toContain(">Articles<");
      expect(html).toContain(">Drafts<");
      expect(html).toContain('href="/studio/new"');
      expect(html).toContain(">Write<");
      expect(html).toContain("No drafts yet.");
      expect(html).toContain("Sign out");
      expect(html).not.toContain("studio-workspace");
    });

    it("renders published articles on the main Articles page when the latest post is published", () => {
      const html = renderToStaticMarkup(
        <StudioAdmin
          initialAuthenticated={true}
          initialPosts={[
            {
              id: "first-essay",
              title: "First Essay",
              date: "2026-11-11",
              summary: "My first essay summary",
              content: [
                { heading: "Intro" },
                "One two three four five words.",
              ],
            },
          ]}
        />,
      );

      expect(html).toContain(">Articles<");
      expect(html).toContain(">Published<");
      expect(html).toContain('href="/studio/first-essay"');
      expect(html).toContain("First Essay");
      expect(html).toContain("One two three four five words.");
      expect(html).not.toContain("studio-workspace");
    });

    it("renders drafts on the main Articles page when the latest post is a draft", () => {
      const html = renderToStaticMarkup(
        <StudioAdmin
          initialAuthenticated={true}
          initialPosts={[
            {
              id: "draft-essay",
              title: "Draft Essay",
              date: "2026-11-11",
              summary: "Work in progress",
              status: "draft",
              content: ["Working through ideas."],
            },
          ]}
        />,
      );

      expect(html).toContain(">Articles<");
      expect(html).toContain(">Drafts<");
      expect(html).toContain('href="/studio/draft-essay"');
      expect(html).toContain("Draft Essay");
      expect(html).toContain("Working through ideas.");
    });

    it("renders the editor workspace for /studio/[id] and /studio/new", () => {
      const editHtml = renderToStaticMarkup(
        <StudioAdmin
          initialView="editor"
          initialPostId="first-essay"
          initialAuthenticated={true}
          initialPosts={[
            {
              id: "first-essay",
              title: "First Essay",
              date: "2026-11-11",
              summary: "My first essay summary",
              content: [{ heading: "Intro" }, "Body text."],
            },
          ]}
        />,
      );

      expect(editHtml).toContain("studio-workspace");
      expect(editHtml).toContain("First Essay");
      expect(editHtml).not.toContain('id="intro"');

      const newHtml = renderToStaticMarkup(
        <StudioAdmin
          initialView="new"
          initialAuthenticated={true}
          initialPosts={[]}
        />,
      );

      expect(newHtml).toContain("studio-workspace");
      expect(newHtml).toContain('placeholder="Add a title"');
    });
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockUsePathname = vi.fn<() => string | null>(() => null);

vi.mock("next/navigation", () => ({
  usePathname: () => mockUsePathname(),
}));

import ErrorPage from "@/app/error";
import GlobalError from "@/app/global-error";
import NotFound from "@/app/not-found";
import PortfolioPage, {
  metadata as portfolioMetadata,
} from "@/app/portfolio/page";
import { metadata as studioMetadata } from "@/app/studio/page";
import FreewriteAdmin from "@/components/FreewriteAdmin";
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

    resetNavigation();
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
      expect(html).toContain("(opens in a new tab)");
      expect(html).not.toContain("javascript:alert(1)");
      expect(html).toContain('<div class="post-list-row"><h3>Unsafe Link</h3>');
    });
  });

  describe("PageLayout and NotFound", () => {
    it("renders page layout with back link, table of contents, and body content", () => {
      const html = renderToStaticMarkup(
        <PageLayout
          title="Sample Essay"
          meta={<time dateTime="2026-11-11">11 November, 2026</time>}
          tocTitle="Sample Essay"
          tocItems={[{ id: "part-1", label: "Part 1" }]}
        >
          <p>Essay body paragraph.</p>
        </PageLayout>,
      );

      expect(html).toContain("<h1>Sample Essay</h1>");
      expect(html).toContain('href="#part-1"');
      expect(html).toContain("<p>Essay body paragraph.</p>");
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

    it("renders PostAside without TOC when items are empty and with TOC when provided", () => {
      const withoutToc = renderToStaticMarkup(<PostAside />);
      expect(withoutToc).toContain('href="/"');
      expect(withoutToc).not.toContain('aria-label="Table of contents"');

      const withToc = renderToStaticMarkup(
        <PostAside
          title="My Essay"
          items={[{ id: "intro", label: "Intro" }]}
        />,
      );
      expect(withToc).toContain('aria-label="Page navigation"');
      expect(withToc).toContain('aria-label="Table of contents"');
      expect(withToc).toContain('aria-hidden="true"');
      expect(withToc).toContain('aria-label="My Essay — scroll to top"');
      expect(withToc).toContain('href="#intro"');
      expect(withToc).toContain("My Essay");
    });

    it("renders NavigationTracker as null", () => {
      expect(renderToStaticMarkup(<NavigationTracker />)).toBe("");
    });
  });

  describe("FreewriteAdmin and /studio page", () => {
    it("exports noindex/nofollow metadata on /studio", () => {
      expect(studioMetadata.title).toBe("Freewrite Studio");
      expect(studioMetadata.robots).toEqual({
        index: false,
        follow: false,
      });
    });

    it("renders GitHub login gate when unauthenticated", () => {
      const html = renderToStaticMarkup(
        <FreewriteAdmin initialAuthenticated={false} initialPosts={[]} />,
      );

      expect(html).toContain("<h1>freewrite</h1>");
      expect(html).toContain(
        "Sign in with an authorized GitHub account to open the writing studio.",
      );
      expect(html).toContain("Continue with GitHub");
      expect(html).not.toContain('type="password"');
      expect(html).not.toContain(">Publish<");
    });

    it("renders blank writing studio when authenticated with no existing posts", () => {
      const html = renderToStaticMarkup(
        <FreewriteAdmin initialAuthenticated={true} initialPosts={[]} />,
      );

      expect(html).toContain('<h1 class="sr-only">Freewrite Studio</h1>');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-controls="freewrite-meta-drawer"');
      expect(html).toContain('aria-controls="freewrite-sidebar"');
      expect(html).toContain('role="status" aria-live="polite"');
      expect(html).toContain(">Publish<");
      expect(html).not.toContain("Save draft");
      expect(html).toContain("Post details");
      expect(html).toContain("0 words");
      expect(html).toContain("History (0)");
      expect(html).toContain("New Entry");
      expect(html).toContain("Sign out");
      expect(html).not.toContain("View live ↗");
    });

    it("renders writing studio preloaded with the latest post when authenticated", () => {
      const html = renderToStaticMarkup(
        <FreewriteAdmin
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

      expect(html).toContain(">Update<");
      expect(html).not.toContain(">Publish<");
      expect(html).not.toContain("Save changes");
      expect(html).not.toContain("Unpublish");
      expect(html).toContain('href="/writing/first-essay"');
      expect(html).toContain("View live ↗");
      expect(html).toContain('value="First Essay"');
      expect(html).toContain("## Intro\n\nOne two three four five words.");
      expect(html).toContain("8 words");
      expect(html).toContain("History (1)");
    });

    it("renders draft badge, Publish as the only save action, and hides live link when preloaded post is a draft", () => {
      const html = renderToStaticMarkup(
        <FreewriteAdmin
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

      expect(html).toContain('<h1 class="sr-only">Freewrite Studio</h1>');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-controls="freewrite-meta-drawer"');
      expect(html).toContain('aria-controls="freewrite-sidebar"');
      expect(html).toContain('role="status" aria-live="polite"');
      expect(html).toContain(">Publish<");
      expect(html).not.toContain("Save draft");
      expect(html).not.toContain("Save changes");
      expect(html).toContain('<span class="freewrite-badge">Draft</span>');
      expect(html).not.toContain("View live ↗");
      expect(html).not.toContain("Unpublish");
    });
  });
});

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blocksToTiptapDoc,
  tiptapDocToBlocks,
} from "@/components/freewrite/tiptapCodec";
import {
  DeleteConfirmModal,
  PreviewOverlay,
  PublishModal,
} from "@/components/freewrite/StudioModals";
import { StudioTopBar } from "@/components/freewrite/StudioTopBar";
import PostBody from "@/components/PostBody";
import { isSafeImageUrl, parsePostContent, type PostBlock } from "@/lib/format";

const mockVerifySameOrigin = vi.fn();
const mockIsAdminAuthenticated = vi.fn();

vi.mock("@/lib/auth", () => ({
  verifySameOrigin: () => mockVerifySameOrigin(),
  isAdminAuthenticated: () => mockIsAdminAuthenticated(),
}));

import { GET as getMedia } from "@/app/api/media/[...path]/route";
import { POST as uploadMedia } from "@/app/api/studio/media/route";

describe("Studio blocks, modals, and media API", () => {
  let tempDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-media-test-"));
    vi.stubEnv("LOCAL_MEDIA_DIR", tempDir);
    vi.stubEnv("SUPABASE_URL", "");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    mockVerifySameOrigin.mockResolvedValue(true);
    mockIsAdminAuthenticated.mockResolvedValue(true);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("round-trips all 8 supported block types through TipTap JSON", () => {
    const blocks: PostBlock[] = [
      "Opening paragraph.",
      { heading: "Main Section" },
      { heading: "Sub Section", level: 3 },
      { type: "quote", text: "A memorable quote." },
      { type: "list", style: "bullet", items: ["One", "Two"] },
      { type: "list", style: "ordered", items: ["First", "Second"] },
      {
        type: "image",
        url: "/api/media/uploads/2026/12/sample.png",
        alt: "Sample",
        caption: "Sample caption",
      },
      { type: "divider" },
      { type: "code", code: "const x = 1;", language: "ts" },
    ];

    const doc = blocksToTiptapDoc(blocks);
    expect(tiptapDocToBlocks(doc)).toEqual(blocks);
  });

  it("renders PostBody with cover image and all block variants", () => {
    const { blocks } = parsePostContent([
      "Hello world",
      { heading: "Section", level: 2 },
      { heading: "Subheading", level: 3 },
      { type: "quote", text: "Quoted text" },
      { type: "list", style: "bullet", items: ["Alpha"] },
      { type: "list", style: "ordered", items: ["One"] },
      {
        type: "image",
        url: "/api/media/uploads/2026/12/pic.png",
        alt: "Alt",
        caption: "Caption",
      },
      { type: "code", code: "console.log(1);" },
      { type: "divider" },
    ]);

    const html = renderToStaticMarkup(
      <PostBody
        blocks={blocks}
        coverImage={{ url: "/api/media/uploads/2026/12/cover.png", alt: "Cover" }}
      />,
    );

    expect(html).toContain("post-cover");
    expect(html).toContain("section-heading");
    expect(html).toContain("post-subheading");
    expect(html).toContain("post-quote");
    expect(html).toContain('<ul class="post-body-list"');
    expect(html).toContain('<ol class="post-body-list post-body-list-ordered"');
    expect(html).not.toContain('class="post-list');
    expect(html).toContain("post-figcaption");
    expect(html).toContain("post-code");
    expect(html).toContain("post-divider");
  });

  it("renders DeleteConfirmModal, PublishModal, and PreviewOverlay", () => {
    const deleteHtml = renderToStaticMarkup(
      <DeleteConfirmModal
        articleTitle="My Draft"
        isDeleting={false}
        onCancel={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(deleteHtml).toContain("Delete Article");
    expect(deleteHtml).toContain("My Draft");

    const publishHtml = renderToStaticMarkup(
      <PublishModal
        title="My Draft"
        slug="my-draft"
        date="2026-12-11"
        summary="Short summary"
        blocks={["Body"]}
        coverImage={null}
        postStatus="draft"
        alreadyBroadcast={false}
        isSaving={false}
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(publishHtml).toContain("Publish Article");
    expect(publishHtml).toContain("Email subscribers via Resend on publish");

    const previewHtml = renderToStaticMarkup(
      <PreviewOverlay
        title="My Draft"
        date="2026-12-11"
        summary="Short summary"
        status="draft"
        blocks={["Body"]}
        coverImage={null}
        onClose={() => {}}
      />,
    );
    expect(previewHtml).toContain("Only you can view this unpublished article.");
    expect(previewHtml).toContain(">Article<");
    expect(previewHtml).toContain(">Email<");
    expect(previewHtml).toContain("Dec 11, 2026");
    expect(previewHtml).toContain("1 min read");
    expect(previewHtml).toContain("Share on X");
    expect(previewHtml).toContain("Get new posts by email.");
  });

  it("enforces CSRF and auth on POST /api/studio/media and serves uploaded images via GET /api/media/[...path]", async () => {
    mockVerifySameOrigin.mockResolvedValueOnce(false);
    const forbidden = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", { method: "POST" }),
    );
    expect(forbidden.status).toBe(403);

    mockIsAdminAuthenticated.mockResolvedValueOnce(false);
    const unauthorized = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", { method: "POST" }),
    );
    expect(unauthorized.status).toBe(401);

    const form = new FormData();
    const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    form.append("file", new File([bytes], "cover.png", { type: "image/png" }));

    const uploadRes = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", {
        method: "POST",
        body: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const body = (await uploadRes.json()) as { url: string; path: string };
    expect(body.url).toMatch(/^\/api\/media\/uploads\/\d{4}\/\d{2}\/.+\.png$/);

    const segments = body.path.split("/");
    const mediaRes = await getMedia(
      new Request(`http://localhost:3000${body.url}`),
      { params: Promise.resolve({ path: segments }) },
    );
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get("content-type")).toBe("image/png");

    const traversalRes = await getMedia(
      new Request("http://localhost:3000/api/media/uploads/../secret.png"),
      { params: Promise.resolve({ path: ["uploads", "..", "secret.png"] }) },
    );
    expect(traversalRes.status).toBe(404);
    expect(mediaRes.headers.get("content-security-policy")).toBe(
      "default-src 'none'; sandbox",
    );

    const spoofedForm = new FormData();
    spoofedForm.append(
      "file",
      new File(["<script>alert(1)</script>"], "evil.png", {
        type: "image/png",
      }),
    );
    const spoofedRes = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", {
        method: "POST",
        body: spoofedForm,
      }),
    );
    expect(spoofedRes.status).toBe(400);
  });

  it("rejects unsafe image URLs and surfaces publish errors inside PublishModal", () => {
    expect(isSafeImageUrl("/api/media/uploads/2026/12/ok.png")).toBe(true);
    expect(isSafeImageUrl("https://example.com/ok.png")).toBe(true);
    expect(isSafeImageUrl("//evil.com/x.png")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeImageUrl("data:text/html,<script>alert(1)</script>")).toBe(
      false,
    );

    const errorHtml = renderToStaticMarkup(
      <PublishModal
        title="Conflict"
        slug="duplicate-slug"
        date="2026-12-11"
        summary=""
        blocks={["Body"]}
        coverImage={null}
        postStatus="draft"
        alreadyBroadcast={false}
        isSaving={false}
        errorMessage='A post with the URL slug "duplicate-slug" already exists.'
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain("duplicate-slug");
  });

  it("renders the top-right more menu trigger for both new unsaved drafts and saved posts", () => {
    const newDraftHtml = renderToStaticMarkup(
      <StudioTopBar
        postStatus="draft"
        selectedPostId={null}
        wordCount={0}
        saveStatus={null}
        saveError={false}
        isSaving={false}
        canPublish={false}
        canUndo={false}
        canRedo={false}
        onBack={() => {}}
        onUndo={() => {}}
        onRedo={() => {}}
        onPreview={() => {}}
        onPrint={() => {}}
        onOpenPublish={() => {}}
        onRetrySave={() => {}}
        onOpenDelete={() => {}}
      />,
    );
    expect(newDraftHtml).toContain('aria-label="More article options"');
    expect(newDraftHtml).toContain('aria-haspopup="menu"');

    const savedPostHtml = renderToStaticMarkup(
      <StudioTopBar
        postStatus="published"
        selectedPostId="existing-post"
        wordCount={42}
        saveStatus="Saved"
        saveError={false}
        isSaving={false}
        canPublish
        canUndo
        canRedo={false}
        onBack={() => {}}
        onUndo={() => {}}
        onRedo={() => {}}
        onPreview={() => {}}
        onPrint={() => {}}
        onOpenPublish={() => {}}
        onRetrySave={() => {}}
        onOpenDelete={() => {}}
      />,
    );
    expect(savedPostHtml).toContain('aria-label="More article options"');
  });
});

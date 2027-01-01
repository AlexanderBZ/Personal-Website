import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DeleteConfirmModal,
  PreviewOverlay,
  PublishModal,
} from "@/components/studio/StudioModals";
import { StudioTopBar } from "@/components/studio/StudioTopBar";
import PostBody from "@/components/PostBody";
import { isSafeImageUrl, type PostBlock } from "@/lib/format";
import {
  blocksToTiptapDoc,
  countTiptapWords,
  extractTiptapHeadings,
  getTiptapExcerpt,
  isValidTiptapDoc,
  tiptapDocToBlocks,
  type TiptapDoc,
} from "@/lib/tiptap-doc";

const mockVerifySameOrigin = vi.fn();
const mockIsAdminAuthenticated = vi.fn();
const mockBlobPut = vi.fn();
const mockBlobGet = vi.fn();

vi.mock("@/lib/auth", () => ({
  verifySameOrigin: () => mockVerifySameOrigin(),
  isAdminAuthenticated: () => mockIsAdminAuthenticated(),
}));

vi.mock("@vercel/blob", () => ({
  put: (...args: unknown[]) => mockBlobPut(...args),
  get: (...args: unknown[]) => mockBlobGet(...args),
}));

import { GET as getMedia } from "@/app/api/media/[...path]/route";
import { POST as uploadMedia } from "@/app/api/studio/media/route";

describe("Studio blocks, modals, and media API", () => {
  let tempDir: string;

  beforeEach(() => {
    vi.clearAllMocks();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "studio-media-test-"));
    vi.stubEnv("LOCAL_MEDIA_DIR", tempDir);
    vi.stubEnv("BLOB_STORE_ID", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("USE_LOCAL_BLOB", "");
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

  it("preserves bold and other inline marks across TipTap save/reload round-trips", () => {
    const tiptapDoc: TiptapDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "This entire line is bold ",
              marks: [{ type: "bold" }],
            },
          ],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Mix of " },
            { type: "text", text: "bold ", marks: [{ type: "bold" }] },
            {
              type: "text",
              text: "and italic",
              marks: [{ type: "bold" }, { type: "italic" }],
            },
            { type: "text", text: ", " },
            { type: "text", text: "underlined", marks: [{ type: "underline" }] },
            { type: "text", text: ", " },
            { type: "text", text: "struck", marks: [{ type: "strike" }] },
            { type: "text", text: ", " },
            { type: "text", text: "inline()", marks: [{ type: "code" }] },
            { type: "text", text: ", and " },
            {
              type: "text",
              text: "a link",
              marks: [{ type: "link", attrs: { href: "https://example.com" } }],
            },
            { type: "hardBreak" },
            { type: "text", text: "Literal 2 * 3 * 4 stays literal." },
          ],
        },
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Quoted bold", marks: [{ type: "bold" }] },
              ],
            },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Item with " },
                    { type: "text", text: "bold", marks: [{ type: "bold" }] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const blocks = tiptapDocToBlocks(tiptapDoc);
    expect(blocks[0]).toBe("**This entire line is bold**");
    expect(blocks[2]).toEqual({ type: "quote", text: "**Quoted bold**" });
    expect(blocks[3]).toEqual({
      type: "list",
      style: "bullet",
      items: ["Item with **bold**"],
    });

    // Reloading into TipTap preserves every mark and round-trips identically
    const reloadedDoc = blocksToTiptapDoc(blocks);
    expect(reloadedDoc.content?.[0]).toEqual({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "This entire line is bold",
          marks: [{ type: "bold" }],
        },
      ],
    });
    expect(tiptapDocToBlocks(reloadedDoc)).toEqual(blocks);

    // Unsafe links are stripped while keeping their label text
    const unsafeDoc: TiptapDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Click me",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
      ],
    };
    expect(tiptapDocToBlocks(unsafeDoc)).toEqual(["Click me"]);
  });

  it("renders inline formatting in PostBody and strips markers in TipTap plain-text helpers", () => {
    const rawBlocks: PostBlock[] = [
      "**Bold line** with *italic*, <u>underline</u>, ~~strike~~, `code`, and [link](https://example.com)\nSecond line",
      { heading: "**Important** Section" },
    ];
    const doc = blocksToTiptapDoc(rawBlocks);
    const { sections } = extractTiptapHeadings(doc);

    expect(sections).toEqual([
      { id: "important-section", label: "Important Section" },
    ]);
    expect(countTiptapWords(doc)).toBe(13);
    expect(getTiptapExcerpt(doc)).toBe(
      "Bold line with italic, underline, strike, code, and link Second line",
    );

    const html = renderToStaticMarkup(<PostBody doc={doc} />);
    expect(html).toContain("<strong>Bold line</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<u>underline</u>");
    expect(html).toContain("<s>strike</s>");
    expect(html).toContain(
      '<code class="rounded bg-hover px-1.5 py-0.5 text-ds-sm shadow-hairline">code</code>',
    );
    expect(html).toContain(
      '<a href="https://example.com" class="basic-link" target="_blank" rel="noopener noreferrer">link</a>',
    );
    expect(html).toContain("<br/>Second line");
    expect(html).toContain('aria-label="Link to Important Section"');
  });

  it("validates and renders canonical TipTap JSON including nested lists and custom ordered list start", () => {
    const richDoc: TiptapDoc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "Deep Dive" }],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Parent", marks: [{ type: "bold" }] },
                  ],
                },
                {
                  type: "bulletList",
                  content: [
                    {
                      type: "listItem",
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "Nested child" }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 5 },
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [{ type: "text", text: "Fifth item" }],
                },
              ],
            },
          ],
        },
        {
          type: "blockquote",
          content: [
            {
              type: "paragraph",
              content: [{ type: "text", text: "First quote line" }],
            },
            {
              type: "paragraph",
              content: [{ type: "text", text: "Second quote line" }],
            },
          ],
        },
      ],
    };

    expect(isValidTiptapDoc(richDoc)).toBe(true);
    expect(extractTiptapHeadings(richDoc).sections).toEqual([
      { id: "deep-dive", label: "Deep Dive" },
    ]);

    const html = renderToStaticMarkup(<PostBody doc={richDoc} />);
    expect(html).toContain('id="deep-dive"');
    expect(html).toContain("<strong>Parent</strong>");
    expect(html).toContain("Nested child");
    expect(html).toMatch(/<ol start="5" class="[^"]*list-decimal/);
    expect(html).toContain("<p>First quote line</p><p>Second quote line</p>");

    // Validator rejects unknown node types, unsafe links, and unsafe images
    expect(
      isValidTiptapDoc({
        type: "doc",
        content: [{ type: "script", content: [] }],
      }),
    ).toBe(false);
    expect(
      isValidTiptapDoc({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Bad",
                marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
              },
            ],
          },
        ],
      }),
    ).toBe(false);
    expect(
      isValidTiptapDoc({
        type: "doc",
        content: [
          {
            type: "image",
            attrs: { src: "javascript:alert(1)" },
          },
        ],
      }),
    ).toBe(false);
  });

  it("renders PostBody with cover image and all block variants", () => {
    const doc = blocksToTiptapDoc([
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
        doc={doc}
        coverImage={{ url: "/api/media/uploads/2026/12/cover.png", alt: "Cover" }}
      />,
    );

    expect(html).toContain('src="/api/media/uploads/2026/12/cover.png"');
    expect(html).toContain("section-heading");
    expect(html).toMatch(/<h3 id="subheading"[^>]*>Subheading<\/h3>/);
    expect(html).toContain("<blockquote");
    expect(html).toMatch(/<ul class="[^"]*list-disc/);
    expect(html).toMatch(/<ol class="[^"]*list-decimal/);
    expect(html).not.toContain('class="post-list');
    expect(html).toMatch(/<figcaption[^>]*>Caption<\/figcaption>/);
    expect(html).toContain("<code>console.log(1);</code>");
    expect(html).toContain("<hr");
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
        contentDoc={blocksToTiptapDoc(["Body"])}
        coverImage={null}
        postStatus="draft"
        alreadyBroadcast={false}
        isSaving={false}
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    expect(publishHtml).toContain("Publish Article");
    expect(publishHtml).toContain("Web only");
    expect(publishHtml).toContain("No email");
    expect(publishHtml).toContain("Web + Email subscribers");
    expect(publishHtml).toContain(">Publish to site<");

    const previewHtml = renderToStaticMarkup(
      <PreviewOverlay
        title="My Draft"
        date="2026-12-11"
        summary="Short summary"
        status="draft"
        contentDoc={blocksToTiptapDoc(["Body"])}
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

  it("stores and serves studio media via private Vercel Blob when configured", async () => {
    vi.stubEnv("BLOB_STORE_ID", "store_test");
    const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
    const stored = new Map<string, Uint8Array>();

    mockBlobPut.mockImplementation(
      async (pathname: string, body: Buffer | Uint8Array) => {
        stored.set(pathname, new Uint8Array(body));
        return { url: `https://blob.vercel-storage.com/${pathname}`, pathname };
      },
    );
    mockBlobGet.mockImplementation(async (pathname: string) => {
      const bytes = stored.get(pathname);
      if (!bytes) return null;
      return {
        statusCode: 200,
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
      };
    });

    const form = new FormData();
    form.append("file", new File([pngBytes], "cover.png", { type: "image/png" }));

    const uploadRes = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", {
        method: "POST",
        body: form,
      }),
    );
    expect(uploadRes.status).toBe(201);
    const body = (await uploadRes.json()) as { url: string; path: string };
    expect(mockBlobPut).toHaveBeenCalledWith(
      body.path,
      expect.any(Buffer),
      expect.objectContaining({
        access: "private",
        contentType: "image/png",
        addRandomSuffix: false,
      }),
    );

    const mediaRes = await getMedia(
      new Request(`http://localhost:3000${body.url}`),
      { params: Promise.resolve({ path: body.path.split("/") }) },
    );
    expect(mediaRes.status).toBe(200);
    expect(mediaRes.headers.get("content-type")).toBe("image/png");
    expect(mockBlobGet).toHaveBeenCalledWith(body.path, { access: "private" });
    expect(new Uint8Array(await mediaRes.arrayBuffer())).toEqual(pngBytes);

    const missingRes = await getMedia(
      new Request("http://localhost:3000/api/media/uploads/2026/12/missing.png"),
      {
        params: Promise.resolve({
          path: ["uploads", "2026", "12", "missing.png"],
        }),
      },
    );
    expect(missingRes.status).toBe(404);

    const queryRedirectRes = await getMedia(
      new Request(`http://localhost:3000${body.url}?cb=123`),
      { params: Promise.resolve({ path: body.path.split("/") }) },
    );
    expect(queryRedirectRes.status).toBe(308);
    expect(queryRedirectRes.headers.get("location")).toBe(
      `http://localhost:3000${body.url}`,
    );
  });

  it("strips EXIF/COM metadata from JPEG uploads and eXIf/tEXt chunks from PNG uploads", async () => {
    // JPEG: SOI + APP1 (EXIF "GPS") + COM ("note") + SOS + scan data + EOI
    const jpegWithExif = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe1, 0x00, 0x05, 0x47, 0x50, 0x53, // APP1 (len 5: 2 len + "GPS")
      0xff, 0xfe, 0x00, 0x04, 0x68, 0x69, // COM (len 4: 2 len + "hi")
      0xff, 0xda, 0x00, 0x02, 0xaa, 0xbb, 0xff, 0xd9, // SOS + data + EOI
    ]);
    const jpegForm = new FormData();
    jpegForm.append(
      "file",
      new File([jpegWithExif], "photo.jpg", { type: "image/jpeg" }),
    );

    const jpegRes = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", {
        method: "POST",
        body: jpegForm,
      }),
    );
    expect(jpegRes.status).toBe(201);
    const jpegBody = (await jpegRes.json()) as { url: string; path: string };
    const servedJpeg = await getMedia(
      new Request(`http://localhost:3000${jpegBody.url}`),
      { params: Promise.resolve({ path: jpegBody.path.split("/") }) },
    );
    const servedJpegBytes = new Uint8Array(await servedJpeg.arrayBuffer());
    expect(servedJpegBytes).toEqual(
      new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xaa, 0xbb, 0xff, 0xd9]),
    );

    // PNG: sig + IHDR (0 bytes) + tEXt ("GPS") + IEND (0 bytes)
    const pngWithText = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x00, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x00, // IHDR
      0x00, 0x00, 0x00, 0x03, 0x74, 0x45, 0x58, 0x74, 0x47, 0x50, 0x53, 0x00, 0x00, 0x00, 0x00, // tEXt "GPS"
      0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0x00, 0x00, 0x00, 0x00, // IEND
    ]);
    const pngForm = new FormData();
    pngForm.append(
      "file",
      new File([pngWithText], "shot.png", { type: "image/png" }),
    );
    const pngRes = await uploadMedia(
      new Request("http://localhost:3000/api/studio/media", {
        method: "POST",
        body: pngForm,
      }),
    );
    expect(pngRes.status).toBe(201);
    const pngBody = (await pngRes.json()) as { url: string; path: string };
    const servedPng = await getMedia(
      new Request(`http://localhost:3000${pngBody.url}`),
      { params: Promise.resolve({ path: pngBody.path.split("/") }) },
    );
    const servedPngBytes = new Uint8Array(await servedPng.arrayBuffer());
    expect(servedPngBytes).toEqual(
      new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        0x00, 0x00, 0x00, 0x00, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0x00, 0x00, 0x00, 0x00,
      ]),
    );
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
        contentDoc={blocksToTiptapDoc(["Body"])}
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

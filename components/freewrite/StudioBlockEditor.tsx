"use client";

import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import {
  EditorContent,
  type Editor,
  NodeViewWrapper,
  type NodeViewProps,
  ReactNodeViewRenderer,
  useEditor,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { isSafeImageUrl, type PostBlock } from "@/lib/format";
import {
  BulletListIcon,
  CloseIcon,
  CodeIcon,
  CoverImageIcon,
  DividerIcon,
  NumberedListIcon,
  PlusIcon,
  QuoteIcon,
} from "./StudioIcons";
import { ImageEditModal } from "./StudioModals";
import { blocksToTiptapDoc, tiptapDocToBlocks } from "./tiptapCodec";

function StudioImageNodeView({
  node,
  updateAttributes,
  deleteNode,
  selected,
}: NodeViewProps) {
  const [editing, setEditing] = useState(false);
  const src = typeof node.attrs.src === "string" ? node.attrs.src : "";
  const alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
  const caption =
    typeof node.attrs.caption === "string" ? node.attrs.caption : "";

  if (!isSafeImageUrl(src)) {
    return null;
  }

  return (
    <NodeViewWrapper
      className="studio-inline-image-wrap"
      data-selected={selected}
      contentEditable={false}
    >
      <figure className="studio-inline-image-figure">
        <div className="studio-inline-image-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="studio-inline-image" />
          <div className="studio-media-overlay">
            <button
              type="button"
              className="studio-media-pill"
              onClick={() => setEditing(true)}
            >
              Edit
            </button>
            <button
              type="button"
              className="studio-media-close"
              onClick={deleteNode}
              aria-label="Remove image"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        </div>
        {caption ? (
          <figcaption className="studio-inline-figcaption">{caption}</figcaption>
        ) : null}
      </figure>

      {editing ? (
        <ImageEditModal
          alt={alt}
          caption={caption}
          onClose={() => setEditing(false)}
          onSave={(next) => {
            updateAttributes({
              alt: next.alt.trim() || null,
              caption: next.caption.trim() || null,
            });
            setEditing(false);
          }}
        />
      ) : null}
    </NodeViewWrapper>
  );
}

const StudioImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      caption: {
        default: null,
      },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(StudioImageNodeView);
  },
});

export interface StudioBlockEditorHandle {
  focus: () => void;
  undo: () => void;
  redo: () => void;
}

interface StudioBlockEditorProps {
  initialBlocks: PostBlock[];
  resetKey: number;
  isUploadingMedia: boolean;
  onChangeBlocks: (blocks: PostBlock[]) => void;
  onHistoryChange: (state: { canUndo: boolean; canRedo: boolean }) => void;
  onUploadImage: (file: File) => Promise<string | null>;
}

function BlockInsertMenu({
  editor,
  placement,
  isUploadingMedia,
  onTriggerUpload,
  onClose,
}: {
  editor: Editor;
  placement: "below" | "above";
  isUploadingMedia: boolean;
  onTriggerUpload: () => void;
  onClose: () => void;
}) {
  const run = (action: () => void) => {
    action();
    onClose();
  };

  return (
    <div
      className="studio-block-menu"
      data-placement={placement}
      role="menu"
    >
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() =>
          run(() => editor.chain().focus().toggleHeading({ level: 2 }).run())
        }
      >
        <span className="studio-block-menu-glyph">H1</span>
        <span>Heading</span>
      </button>
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() =>
          run(() => editor.chain().focus().toggleHeading({ level: 3 }).run())
        }
      >
        <span className="studio-block-menu-glyph">H2</span>
        <span>Subheading</span>
      </button>
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().toggleBlockquote().run())}
      >
        <QuoteIcon size={16} />
        <span>Quote</span>
      </button>
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().toggleBulletList().run())}
      >
        <BulletListIcon size={16} />
        <span>Bulleted list</span>
      </button>
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() =>
          run(() => editor.chain().focus().toggleOrderedList().run())
        }
      >
        <NumberedListIcon size={16} />
        <span>Numbered list</span>
      </button>
      <div className="studio-popover-divider" />
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        disabled={isUploadingMedia}
        onClick={() => {
          onClose();
          onTriggerUpload();
        }}
      >
        <CoverImageIcon size={16} />
        <span>{isUploadingMedia ? "Uploading…" : "Media"}</span>
      </button>
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().setHorizontalRule().run())}
      >
        <DividerIcon size={16} />
        <span>Divider</span>
      </button>
      <button
        type="button"
        className="studio-block-menu-item"
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().toggleCodeBlock().run())}
      >
        <CodeIcon size={16} />
        <span>Code</span>
      </button>
    </div>
  );
}

function useDismissOnOutsideOrEscape(
  open: boolean,
  ref: React.RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, ref, onClose]);
}

function createStudioExtensions() {
  return [
    StarterKit.configure({ heading: { levels: [2, 3] } }),
    StudioImageExtension,
    Placeholder.configure({
      placeholder: ({ node }) =>
        node.type.name === "paragraph"
          ? "Write, or press + to add a heading, photo, or code"
          : "",
    }),
  ];
}

export const StudioBlockEditor = forwardRef<
  StudioBlockEditorHandle,
  StudioBlockEditorProps
>(function StudioBlockEditor(
  {
    initialBlocks,
    resetKey,
    isUploadingMedia,
    onChangeBlocks,
    onHistoryChange,
    onUploadImage,
  },
  ref,
) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [plusTop, setPlusTop] = useState<number | null>(null);
  const [menuPlacement, setMenuPlacement] = useState<"below" | "above">("below");
  const [menuOpenForKey, setMenuOpenForKey] = useState<number | null>(null);
  const menuOpen = menuOpenForKey === resetKey;
  const closeMenu = useCallback(() => setMenuOpenForKey(null), []);

  useDismissOnOutsideOrEscape(menuOpen, menuRef, closeMenu);

  const syncPlusPosition = useCallback((instance: Editor) => {
    const { selection } = instance.state;
    const parent = selection.$from.parent;
    const isEmpty =
      selection.empty &&
      parent.type.name === "paragraph" &&
      parent.content.size === 0;
    if (!isEmpty || !wrapperRef.current) {
      setPlusTop(null);
      setMenuOpenForKey(null);
      return;
    }
    try {
      const coords = instance.view.coordsAtPos(selection.from);
      const wrapRect = wrapperRef.current.getBoundingClientRect();
      setPlusTop(Math.max(0, coords.top - wrapRect.top - 2));
      setMenuPlacement(window.innerHeight - coords.bottom < 320 ? "above" : "below");
    } catch {
      setPlusTop(null);
    }
  }, []);

  const syncHistory = useCallback(
    (instance: Editor) => {
      onHistoryChange({
        canUndo: instance.can().undo(),
        canRedo: instance.can().redo(),
      });
    },
    [onHistoryChange],
  );

  const editor = useEditor({
    extensions: createStudioExtensions(),
    content: blocksToTiptapDoc(initialBlocks),
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "studio-prosemirror", "aria-label": "Article body" },
    },
    onUpdate({ editor: instance }) {
      onChangeBlocks(tiptapDocToBlocks(instance.getJSON()));
      syncHistory(instance);
      syncPlusPosition(instance);
    },
    onSelectionUpdate({ editor: instance }) {
      syncHistory(instance);
      syncPlusPosition(instance);
    },
    onFocus({ editor: instance }) {
      syncPlusPosition(instance);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editor.commands.setContent(blocksToTiptapDoc(initialBlocks), {
      emitUpdate: false,
    });
    syncHistory(editor);
    // Only reset editor content when switching/creating posts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, resetKey]);

  useImperativeHandle(
    ref,
    () => ({
      focus: () => editor?.commands.focus("start"),
      undo: () => {
        editor?.chain().focus().undo().run();
      },
      redo: () => {
        editor?.chain().focus().redo().run();
      },
    }),
    [editor],
  );

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !editor) return;
    const url = await onUploadImage(file);
    if (url) {
      editor
        .chain()
        .focus()
        .setImage({ src: url, alt: file.name.replace(/\.[^.]+$/, "") })
        .createParagraphNear()
        .run();
    }
  };

  return (
    <div className="studio-editor-wrap" ref={wrapperRef}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />

      {plusTop !== null ? (
        <div
          className="studio-plus-anchor"
          style={{ top: `${plusTop}px` }}
          ref={menuRef}
        >
          <button
            type="button"
            className="studio-plus-btn"
            data-open={menuOpen}
            aria-label="Insert block"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() =>
              setMenuOpenForKey((prev) => (prev === resetKey ? null : resetKey))
            }
          >
            <PlusIcon size={15} />
          </button>

          {menuOpen && editor ? (
            <BlockInsertMenu
              editor={editor}
              placement={menuPlacement}
              isUploadingMedia={isUploadingMedia}
              onTriggerUpload={() => fileInputRef.current?.click()}
              onClose={closeMenu}
            />
          ) : null}
        </div>
      ) : null}

      <EditorContent editor={editor} />
    </div>
  );
});

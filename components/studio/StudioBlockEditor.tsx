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
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { isSafeImageUrl } from "@/lib/format";
import type { TiptapDoc } from "@/lib/tiptap-doc";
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
import {
  STUDIO_MEDIA_CLOSE,
  STUDIO_MEDIA_OVERLAY,
  STUDIO_MEDIA_PILL,
  STUDIO_POPOVER_DIVIDER,
} from "./studioStyles";
import { useDismissOnOutsideOrEscape } from "./useDismissible";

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
      className="my-6"
      data-selected={selected}
      contentEditable={false}
    >
      <figure className="m-0">
        <div className="group relative rounded-xl overflow-hidden bg-hairline">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={alt} className="block w-full h-auto" />
          <div className={STUDIO_MEDIA_OVERLAY}>
            <button
              type="button"
              className={STUDIO_MEDIA_PILL}
              onClick={() => setEditing(true)}
            >
              Edit
            </button>
            <button
              type="button"
              className={STUDIO_MEDIA_CLOSE}
              onClick={deleteNode}
              aria-label="Remove image"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        </div>
        {caption ? (
          <figcaption className="mt-2 text-ds-sm text-muted text-center">
            {caption}
          </figcaption>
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
  editorRef?: React.RefObject<StudioBlockEditorHandle | null>;
  initialDoc: TiptapDoc;
  resetKey: number;
  isUploadingMedia: boolean;
  onChangeDoc: (doc: TiptapDoc) => void;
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

  const menuItemClass =
    "w-full flex items-center gap-2.5 py-[0.45rem] px-2.5 rounded-lg border-0 bg-transparent text-ink text-ds-sm font-medium text-left cursor-pointer transition-colors duration-100 hover:enabled:bg-hairline";
  const glyphClass = "w-4 text-center text-ds-xs font-semibold text-ink";

  return (
    <div
      className={`absolute left-0 w-[12.5rem] p-1.5 rounded-[0.875rem] bg-paper border border-divider shadow-[0_12px_32px_color-mix(in_srgb,var(--body-color)_12%,transparent)] flex flex-col gap-0.5 ${
        placement === "above"
          ? "bottom-[calc(100%+0.375rem)]"
          : "top-[calc(100%+0.375rem)]"
      }`}
      data-placement={placement}
      role="menu"
    >
      <button
        type="button"
        className={menuItemClass}
        role="menuitem"
        onClick={() =>
          run(() => editor.chain().focus().toggleHeading({ level: 2 }).run())
        }
      >
        <span className={glyphClass}>H1</span>
        <span>Heading</span>
      </button>
      <button
        type="button"
        className={menuItemClass}
        role="menuitem"
        onClick={() =>
          run(() => editor.chain().focus().toggleHeading({ level: 3 }).run())
        }
      >
        <span className={glyphClass}>H2</span>
        <span>Subheading</span>
      </button>
      <button
        type="button"
        className={menuItemClass}
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().toggleBlockquote().run())}
      >
        <QuoteIcon size={16} />
        <span>Quote</span>
      </button>
      <button
        type="button"
        className={menuItemClass}
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().toggleBulletList().run())}
      >
        <BulletListIcon size={16} />
        <span>Bulleted list</span>
      </button>
      <button
        type="button"
        className={menuItemClass}
        role="menuitem"
        onClick={() =>
          run(() => editor.chain().focus().toggleOrderedList().run())
        }
      >
        <NumberedListIcon size={16} />
        <span>Numbered list</span>
      </button>
      <div className={STUDIO_POPOVER_DIVIDER} />
      <button
        type="button"
        className={menuItemClass}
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
        className={menuItemClass}
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().setHorizontalRule().run())}
      >
        <DividerIcon size={16} />
        <span>Divider</span>
      </button>
      <button
        type="button"
        className={menuItemClass}
        role="menuitem"
        onClick={() => run(() => editor.chain().focus().toggleCodeBlock().run())}
      >
        <CodeIcon size={16} />
        <span>Code</span>
      </button>
    </div>
  );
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

export function StudioBlockEditor({
  editorRef,
  initialDoc,
  resetKey,
  isUploadingMedia,
  onChangeDoc,
  onHistoryChange,
  onUploadImage,
}: StudioBlockEditorProps) {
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
    content: initialDoc,
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "studio-prosemirror", "aria-label": "Article body" },
    },
    onUpdate({ editor: instance }) {
      onChangeDoc(instance.getJSON() as TiptapDoc);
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
    editor.commands.setContent(initialDoc, {
      emitUpdate: false,
    });
    syncHistory(editor);
    // Only reset editor content when switching/creating posts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, resetKey]);

  useImperativeHandle(
    editorRef,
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
    <div className="relative min-h-[18rem]" ref={wrapperRef}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />

      {plusTop !== null ? (
        <div
          className="relative mb-2 md:mb-0 md:absolute md:-left-10 z-[25]"
          style={{ top: `${plusTop}px` }}
          ref={menuRef}
        >
          <button
            type="button"
            className="w-7 h-7 rounded-full border border-input-border bg-paper text-muted inline-flex items-center justify-center cursor-pointer transition-[color,border-color,transform] duration-150 hover:text-ink hover:border-underline-hover data-[open=true]:text-ink data-[open=true]:border-underline-hover data-[open=true]:rotate-45"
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
}

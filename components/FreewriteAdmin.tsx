"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { WritingPost } from "@/lib/format";
import {
  FONT_FAMILIES,
  FONT_ORDER,
  FONT_SIZES,
  type FontChoice,
} from "./freewrite/constants";
import { FreewriteBottomBar, FreewriteTopBar } from "./freewrite/FreewriteBars";
import { FreewriteLoginGate } from "./freewrite/FreewriteLoginGate";
import { FreewriteMetaDrawer } from "./freewrite/FreewriteMetaDrawer";
import { FreewriteSidebar } from "./freewrite/FreewriteSidebar";
import { useFreewriteEditor } from "./freewrite/useFreewriteEditor";

interface FreewriteAdminProps {
  initialAuthenticated: boolean;
  initialPosts: WritingPost[];
  initialAuthError?: string | null;
}

function useTypingChrome() {
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    const handleMouseMove = () => setIsTyping(false);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  const markTyping = useCallback(() => {
    setIsTyping(true);
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      setIsTyping(false);
    }, 2500);
  }, []);

  return { isTyping, markTyping };
}

export default function FreewriteAdmin({
  initialAuthenticated,
  initialPosts,
  initialAuthError = null,
}: FreewriteAdminProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const focusEditor = useCallback(() => {
    textareaRef.current?.focus();
  }, []);

  const editor = useFreewriteEditor({
    initialAuthenticated,
    initialPosts,
    initialAuthError,
    onFocusEditor: focusEditor,
  });
  const { isTyping, markTyping } = useTypingChrome();

  const [font, setFont] = useState<FontChoice>("sans");
  const [fontSizeIndex, setFontSizeIndex] = useState(1);
  const [showSidebar, setShowSidebar] = useState(false);
  const [showMetaDrawer, setShowMetaDrawer] = useState(false);

  const cycleFont = () => {
    setFont(
      (prev) => FONT_ORDER[(FONT_ORDER.indexOf(prev) + 1) % FONT_ORDER.length],
    );
  };

  const cycleFontSize = () => {
    setFontSizeIndex((prev) => (prev + 1) % FONT_SIZES.length);
  };

  if (!editor.authenticated) {
    return (
      <FreewriteLoginGate
        authError={editor.authError}
        authLoading={editor.authLoading}
        onLogin={() => void editor.handleGitHubLogin()}
      />
    );
  }

  const currentFontSize = FONT_SIZES[fontSizeIndex];

  return (
    <div className="freewrite-studio" data-typing={isTyping}>
      <FreewriteTopBar
        showMetaDrawer={showMetaDrawer}
        postStatus={editor.postStatus}
        selectedPostId={editor.selectedPostId}
        saveStatus={editor.saveStatus}
        isSaving={editor.isSaving}
        onToggleMetaDrawer={() => setShowMetaDrawer((prev) => !prev)}
        onPublishOrUpdate={() => void editor.handleSave(false, "published")}
      />

      {showMetaDrawer ? (
        <FreewriteMetaDrawer
          title={editor.title}
          slug={editor.slug}
          date={editor.date}
          summary={editor.summary}
          onSlugChange={(value) => editor.updateField("slug", value)}
          onDateChange={(value) => editor.updateField("date", value)}
          onSummaryChange={(value) => editor.updateField("summary", value)}
        />
      ) : null}

      <div className="freewrite-main">
        <div
          className="freewrite-canvas"
          style={{ fontFamily: FONT_FAMILIES[font] }}
        >
          <input
            type="text"
            value={editor.title}
            onChange={(e) => {
              editor.updateTitle(e.target.value);
              markTyping();
            }}
            placeholder="Title..."
            aria-label="Post title"
            className="freewrite-title-input"
          />

          <textarea
            ref={textareaRef}
            value={editor.bodyText}
            onChange={(e) => {
              editor.updateField("bodyText", e.target.value);
              markTyping();
            }}
            placeholder={editor.placeholder}
            aria-label="Post content"
            className="freewrite-textarea"
            style={{
              fontSize: `${currentFontSize}px`,
              lineHeight: 1.65,
            }}
          />
        </div>

        {showSidebar ? (
          <FreewriteSidebar
            posts={editor.posts}
            selectedPostId={editor.selectedPostId}
            onNewEntry={() => {
              if (editor.confirmDiscardChanges()) editor.startNewEntry();
            }}
            onSelectPost={(post) => {
              if (editor.confirmDiscardChanges()) editor.selectPost(post);
            }}
            onDeletePost={(id) => void editor.handleDelete(id)}
          />
        ) : null}
      </div>

      <FreewriteBottomBar
        fontSize={currentFontSize}
        font={font}
        wordCount={editor.wordCount}
        postCount={editor.posts.length}
        onCycleFontSize={cycleFontSize}
        onCycleFont={cycleFont}
        onNewEntry={() => {
          if (editor.confirmDiscardChanges()) editor.startNewEntry();
        }}
        onToggleSidebar={() => setShowSidebar((prev) => !prev)}
        onLogout={() => void editor.handleLogout()}
      />
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import PageLayout from "@/components/PageLayout";
import PostActions from "@/components/PostActions";
import PostBody from "@/components/PostBody";
import SubscribeForm from "@/components/SubscribeForm";
import {
  type CoverImage,
  formatPostDate,
  isSafeImageUrl,
  type PostBlock,
  type PostStatus,
  slugify,
} from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site";
import {
  blocksToTiptapDoc,
  countTiptapWords,
  extractTiptapHeadings,
  getTiptapExcerpt,
  type TiptapDoc,
} from "@/lib/tiptap-doc";
import { CloseIcon, LockIcon } from "./StudioIcons";

function useEscapeClose(onClose: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
}

interface DeleteConfirmModalProps {
  articleTitle: string;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmModal({
  articleTitle,
  isDeleting,
  onCancel,
  onConfirm,
}: DeleteConfirmModalProps) {
  useEscapeClose(onCancel);

  return (
    <div
      className="studio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-delete-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="studio-modal studio-modal-compact">
        <div className="studio-modal-header">
          <h2 id="studio-delete-title">Delete Article</h2>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onCancel}
            aria-label="Close dialog"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <p className="studio-modal-body-text">
          Are you sure you want to delete{" "}
          <strong>{articleTitle || "Untitled"}</strong>? This will permanently
          remove it from your website.
        </p>
        <div className="studio-modal-footer">
          <button
            type="button"
            className="studio-secondary-btn"
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="studio-danger-btn"
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

export interface PublishConfirmOptions {
  slug: string;
  date: string;
  summary: string;
  sendEmail: boolean;
}

interface PublishModalProps {
  title: string;
  slug: string;
  date: string;
  summary: string;
  contentDoc?: TiptapDoc;
  blocks?: PostBlock[];
  coverImage: CoverImage | null;
  postStatus: PostStatus;
  alreadyBroadcast: boolean;
  isSaving: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onConfirm: (options: PublishConfirmOptions) => void;
}

function getPublishButtonLabel(
  isSaving: boolean,
  isUpdate: boolean,
  sendEmail: boolean,
): string {
  if (isSaving) return isUpdate ? "Updating…" : "Publishing…";
  if (isUpdate) return "Update";
  return sendEmail ? "Publish & email" : "Publish to site";
}

function PublishDeliveryOptions({
  isUpdate,
  alreadyBroadcast,
  sendEmail,
  onChangeSendEmail,
}: {
  isUpdate: boolean;
  alreadyBroadcast: boolean;
  sendEmail: boolean;
  onChangeSendEmail: (send: boolean) => void;
}) {
  return (
    <div className="studio-publish-options">
      {!isUpdate && !alreadyBroadcast ? (
        <fieldset className="studio-delivery-fieldset">
          <legend className="studio-delivery-legend">Delivery</legend>
          <label
            className="studio-delivery-option"
            data-selected={!sendEmail}
          >
            <input
              type="radio"
              name="studio-publish-delivery"
              value="web"
              checked={!sendEmail}
              onChange={() => onChangeSendEmail(false)}
            />
            <span className="studio-delivery-option-body">
              <span className="studio-delivery-option-title">
                <span>Web only</span>
                <span className="studio-delivery-badge">No email</span>
              </span>
              <span className="studio-delivery-option-desc">
                Publishes quietly to {SITE_CONFIG.displayHost}/writing.
                Subscribers are not emailed.
              </span>
            </span>
          </label>
          <label
            className="studio-delivery-option"
            data-selected={sendEmail}
          >
            <input
              type="radio"
              name="studio-publish-delivery"
              value="email"
              checked={sendEmail}
              onChange={() => onChangeSendEmail(true)}
            />
            <span className="studio-delivery-option-body">
              <span className="studio-delivery-option-title">
                <span>Web + Email subscribers</span>
              </span>
              <span className="studio-delivery-option-desc">
                Publishes to your site and sends a newsletter broadcast via
                Resend.
              </span>
            </span>
          </label>
        </fieldset>
      ) : alreadyBroadcast ? (
        <p className="studio-publish-note">
          Already emailed to subscribers. Updating will not send another
          broadcast.
        </p>
      ) : null}
    </div>
  );
}

export function PublishModal({
  title,
  slug,
  date,
  summary,
  contentDoc,
  blocks = [],
  coverImage,
  postStatus,
  alreadyBroadcast,
  isSaving,
  errorMessage = null,
  onClose,
  onConfirm,
}: PublishModalProps) {
  useEscapeClose(onClose);

  const [draftSlug, setDraftSlug] = useState(slug);
  const [draftDate, setDraftDate] = useState(date);
  const [draftSummary, setDraftSummary] = useState(summary);
  const [sendEmail, setSendEmail] = useState(false);

  const isUpdate = postStatus === "published";
  const displayTitle = title.trim() || "Untitled";
  const resolvedDoc = contentDoc ?? blocksToTiptapDoc(blocks);
  const excerpt = draftSummary.trim() || getTiptapExcerpt(resolvedDoc, 140);

  return (
    <div
      className="studio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-publish-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="studio-modal">
        <div className="studio-modal-header">
          <h2 id="studio-publish-title">
            {isUpdate ? "Update Article" : "Publish Article"}
          </h2>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        <div className="studio-publish-card">
          {coverImage && isSafeImageUrl(coverImage.url) ? (
            <div className="studio-publish-card-media">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={coverImage.url} alt={coverImage.alt ?? displayTitle} />
            </div>
          ) : null}
          <div className="studio-publish-card-content">
            <span className="studio-publish-card-kicker">Article</span>
            <h3>{displayTitle}</h3>
            {excerpt ? <p>{excerpt}</p> : null}
          </div>
        </div>

        <div className="studio-modal-fields">
          <div className="studio-modal-grid">
            <label className="studio-field">
              <span>URL slug</span>
              <input
                type="text"
                value={draftSlug}
                onChange={(e) => setDraftSlug(e.target.value)}
                placeholder={slugify(displayTitle) || "post-slug"}
              />
            </label>
            <label className="studio-field">
              <span>Publish date</span>
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
              />
            </label>
          </div>
          <label className="studio-field">
            <span>Summary (SEO &amp; email preheader)</span>
            <input
              type="text"
              value={draftSummary}
              onChange={(e) => setDraftSummary(e.target.value)}
              placeholder="Optional — defaults to opening paragraph"
            />
          </label>
        </div>

        <PublishDeliveryOptions
          isUpdate={isUpdate}
          alreadyBroadcast={alreadyBroadcast}
          sendEmail={sendEmail}
          onChangeSendEmail={setSendEmail}
        />

        {errorMessage ? (
          <p className="studio-modal-error" role="alert">
            {errorMessage}
          </p>
        ) : null}

        <div className="studio-modal-footer">
          <button
            type="button"
            className="studio-secondary-btn"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            type="button"
            className="studio-pill-primary"
            disabled={isSaving}
            onClick={() =>
              onConfirm({
                slug: draftSlug,
                date: draftDate,
                summary: draftSummary,
                sendEmail,
              })
            }
          >
            {getPublishButtonLabel(isSaving, isUpdate, sendEmail)}
          </button>
        </div>
      </div>
    </div>
  );
}

interface PreviewOverlayProps {
  title: string;
  date: string;
  summary: string;
  status: PostStatus;
  contentDoc?: TiptapDoc;
  blocks?: PostBlock[];
  coverImage: CoverImage | null;
  onClose: () => void;
}

function EmailPreview({
  title,
  date,
  summary,
  doc,
  coverImage,
}: {
  title: string;
  date: string;
  summary: string;
  doc: TiptapDoc;
  coverImage: CoverImage | null;
}) {
  const year = new Date().getUTCFullYear();

  return (
    <div className="studio-preview-email">
      <div className="studio-preview-email-meta">
        <div>
          <span className="studio-preview-email-label">Subject</span>
          <strong>{title}</strong>
        </div>
        {summary ? (
          <div>
            <span className="studio-preview-email-label">Preview</span>
            <span>{summary}</span>
          </div>
        ) : null}
      </div>
      <div className="studio-preview-email-body">
        <div className="studio-preview-email-topbar">
          <span className="studio-preview-email-brand">
            <span className="studio-preview-email-mark" aria-hidden="true" />
            {SITE_CONFIG.name}
          </span>
          <span className="studio-preview-email-read-link">
            Read online &rarr;
          </span>
        </div>
        <div className="studio-preview-email-header">
          <h1>{title}</h1>
          {summary ? (
            <p className="studio-preview-email-subtitle">{summary}</p>
          ) : null}
          <p className="studio-preview-email-date">
            {SITE_CONFIG.name} · {formatPostDate(date)}
          </p>
        </div>
        <div className="article article-post">
          <PostBody doc={doc} coverImage={coverImage} />
        </div>
        <div className="studio-preview-email-cta">
          <p>
            Have a thought, question, or disagreement? Just hit reply.
            I&rsquo;d love to hear from you.
          </p>
          <span className="studio-preview-email-cta-btn">
            Read on {SITE_CONFIG.displayHost}
          </span>
        </div>
        <div className="studio-preview-email-footer">
          <p>
            &copy; {year} {SITE_CONFIG.name} &middot; {SITE_CONFIG.location}
          </p>
          <p>Writing &middot; Portfolio &middot; Unsubscribe</p>
        </div>
      </div>
    </div>
  );
}

export function PreviewOverlay({
  title,
  date,
  summary,
  status,
  contentDoc,
  blocks = [],
  coverImage,
  onClose,
}: PreviewOverlayProps) {
  useEscapeClose(onClose);
  const [mode, setMode] = useState<"article" | "email">("article");

  const displayTitle = title.trim() || "Untitled";
  const trimmedSummary = summary.trim();
  const resolvedDoc = contentDoc ?? blocksToTiptapDoc(blocks);
  const { sections } = extractTiptapHeadings(resolvedDoc);
  const readingMinutes = Math.max(
    1,
    Math.round(countTiptapWords(resolvedDoc) / 220),
  );

  return (
    <div
      className="studio-preview-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Article preview"
    >
      <header className="studio-preview-header">
        <button
          type="button"
          className="studio-icon-btn"
          onClick={onClose}
          aria-label="Close preview"
        >
          <CloseIcon size={18} />
        </button>

        <div className="studio-segmented" role="tablist" aria-label="Preview format">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "article"}
            data-active={mode === "article"}
            onClick={() => setMode("article")}
          >
            Article
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "email"}
            data-active={mode === "email"}
            onClick={() => setMode("email")}
          >
            Email
          </button>
        </div>

        <span className="studio-preview-spacer" aria-hidden="true" />
      </header>

      <div className="studio-preview-scroll">
        {status === "draft" ? (
          <div className="studio-preview-banner">
            <LockIcon size={14} />
            <span>Only you can view this unpublished article.</span>
          </div>
        ) : null}

        {mode === "article" ? (
          <div
            className="studio-preview-site"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest(".post-back")) {
                event.preventDefault();
                onClose();
              }
            }}
          >
            <PageLayout
              isPost
              title={displayTitle}
              meta={
                <span className="article-read-time">
                  {SITE_CONFIG.name} ·{" "}
                  <time dateTime={date}>{formatPostDate(date)}</time> ·{" "}
                  {readingMinutes} min read
                </span>
              }
              tocItems={sections}
              backHref="/writing"
              backLabel="Writing"
              after={
                <>
                  <PostActions title={displayTitle} />
                  <SubscribeForm variant="block" />
                </>
              }
            >
              <PostBody doc={resolvedDoc} coverImage={coverImage} />
            </PageLayout>
          </div>
        ) : (
          <EmailPreview
            title={displayTitle}
            date={date}
            summary={trimmedSummary}
            doc={resolvedDoc}
            coverImage={coverImage}
          />
        )}
      </div>
    </div>
  );
}

export function DiscardChangesModal({
  onCancel,
  onDiscard,
}: {
  onCancel: () => void;
  onDiscard: () => void;
}) {
  useEscapeClose(onCancel);

  return (
    <div
      className="studio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-discard-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="studio-modal studio-modal-compact">
        <div className="studio-modal-header">
          <h2 id="studio-discard-title">Unsaved changes</h2>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onCancel}
            aria-label="Close dialog"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <p className="studio-modal-body-text">
          This published article has unsaved edits. Discard them and continue?
        </p>
        <div className="studio-modal-footer">
          <button
            type="button"
            className="studio-secondary-btn"
            onClick={onCancel}
          >
            Keep editing
          </button>
          <button
            type="button"
            className="studio-danger-btn"
            onClick={onDiscard}
          >
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}

interface ImageEditModalProps {
  alt: string;
  caption: string;
  onClose: () => void;
  onSave: (next: { alt: string; caption: string }) => void;
}

export function ImageEditModal({
  alt,
  caption,
  onClose,
  onSave,
}: ImageEditModalProps) {
  useEscapeClose(onClose);
  const [nextAlt, setNextAlt] = useState(alt);
  const [nextCaption, setNextCaption] = useState(caption);

  return (
    <div
      className="studio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-image-edit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="studio-modal studio-modal-compact">
        <div className="studio-modal-header">
          <h2 id="studio-image-edit-title">Edit image</h2>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        <div className="studio-modal-fields">
          <label className="studio-field">
            <span>Alt text</span>
            <input
              type="text"
              value={nextAlt}
              onChange={(e) => setNextAlt(e.target.value)}
              placeholder="Describe the image for accessibility"
            />
          </label>
          <label className="studio-field">
            <span>Caption (optional)</span>
            <input
              type="text"
              value={nextCaption}
              onChange={(e) => setNextCaption(e.target.value)}
              placeholder="Shown beneath the image"
            />
          </label>
        </div>
        <div className="studio-modal-footer">
          <button
            type="button"
            className="studio-secondary-btn"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="studio-pill-primary"
            onClick={() => onSave({ alt: nextAlt, caption: nextCaption })}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

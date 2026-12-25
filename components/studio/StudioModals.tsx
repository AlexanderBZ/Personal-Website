"use client";

import { type ReactNode, useId, useState } from "react";
import PageLayout from "@/components/PageLayout";
import PostActions from "@/components/PostActions";
import PostBody from "@/components/PostBody";
import SubscribeForm from "@/components/SubscribeForm";
import {
  type CoverImage,
  formatPostDate,
  isSafeImageUrl,
  type PostStatus,
  slugify,
} from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site";
import {
  countTiptapWords,
  extractTiptapHeadings,
  getReadingMinutesFromWordCount,
  getTiptapExcerpt,
  type TiptapDoc,
} from "@/lib/tiptap-doc";
import { CloseIcon, LockIcon } from "./StudioIcons";
import { useEscapeKey } from "./useDismissible";

interface StudioDialogProps {
  title: string;
  compact?: boolean;
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
}

function StudioDialog({
  title,
  compact = false,
  onClose,
  footer,
  children,
}: StudioDialogProps) {
  const titleId = useId();
  useEscapeKey(true, onClose, { preventDefault: true });

  return (
    <div
      className="studio-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={
          compact ? "studio-modal studio-modal-compact" : "studio-modal"
        }
      >
        <div className="studio-modal-header">
          <h2 id={titleId}>{title}</h2>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        {children}
        <div className="studio-modal-footer">{footer}</div>
      </div>
    </div>
  );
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
  return (
    <StudioDialog
      title="Delete Article"
      compact
      onClose={onCancel}
      footer={
        <>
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
        </>
      }
    >
      <p className="studio-modal-body-text">
        Are you sure you want to delete{" "}
        <strong>{articleTitle || "Untitled"}</strong>? This will permanently
        remove it from your website.
      </p>
    </StudioDialog>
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
  contentDoc: TiptapDoc;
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
  coverImage,
  postStatus,
  alreadyBroadcast,
  isSaving,
  errorMessage = null,
  onClose,
  onConfirm,
}: PublishModalProps) {
  const [draftSlug, setDraftSlug] = useState(slug);
  const [draftDate, setDraftDate] = useState(date);
  const [draftSummary, setDraftSummary] = useState(summary);
  const [sendEmail, setSendEmail] = useState(false);

  const isUpdate = postStatus === "published";
  const displayTitle = title.trim() || "Untitled";
  const excerpt = draftSummary.trim() || getTiptapExcerpt(contentDoc, 140);

  return (
    <StudioDialog
      title={isUpdate ? "Update Article" : "Publish Article"}
      onClose={onClose}
      footer={
        <>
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
        </>
      }
    >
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
    </StudioDialog>
  );
}

interface PreviewOverlayProps {
  title: string;
  date: string;
  summary: string;
  status: PostStatus;
  contentDoc: TiptapDoc;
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
  coverImage,
  onClose,
}: PreviewOverlayProps) {
  useEscapeKey(true, onClose, { preventDefault: true });
  const [mode, setMode] = useState<"article" | "email">("article");

  const displayTitle = title.trim() || "Untitled";
  const trimmedSummary = summary.trim();
  const { sections } = extractTiptapHeadings(contentDoc);
  const readingMinutes = getReadingMinutesFromWordCount(
    countTiptapWords(contentDoc),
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
              <PostBody doc={contentDoc} coverImage={coverImage} />
            </PageLayout>
          </div>
        ) : (
          <EmailPreview
            title={displayTitle}
            date={date}
            summary={trimmedSummary}
            doc={contentDoc}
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
  return (
    <StudioDialog
      title="Unsaved changes"
      compact
      onClose={onCancel}
      footer={
        <>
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
        </>
      }
    >
      <p className="studio-modal-body-text">
        This published article has unsaved edits. Discard them and continue?
      </p>
    </StudioDialog>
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
  const [nextAlt, setNextAlt] = useState(alt);
  const [nextCaption, setNextCaption] = useState(caption);

  return (
    <StudioDialog
      title="Edit image"
      compact
      onClose={onClose}
      footer={
        <>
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
        </>
      }
    >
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
    </StudioDialog>
  );
}

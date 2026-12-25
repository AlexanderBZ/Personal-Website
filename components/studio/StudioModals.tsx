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
import { STUDIO_ICON_BTN, STUDIO_PILL_PRIMARY } from "./studioStyles";
import { useEscapeKey } from "./useDismissible";

const STUDIO_SECONDARY_BTN =
  "px-3.5 py-[0.425rem] rounded-full border border-input-border bg-paper text-ink text-ds-sm font-medium cursor-pointer transition-colors duration-150 hover:enabled:bg-hairline";

const STUDIO_DANGER_BTN =
  "px-[0.95rem] py-[0.425rem] rounded-full border-0 bg-error text-paper text-ds-sm font-medium cursor-pointer transition-opacity duration-150 hover:enabled:opacity-[0.88]";

const STUDIO_FIELD_LABEL =
  "flex flex-col gap-[0.3rem] text-ds-xs font-medium text-muted";

const STUDIO_FIELD_INPUT =
  "py-[0.45rem] px-2.5 rounded-lg border border-input-border bg-paper text-ink text-ds-sm";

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
      className="fixed inset-0 z-[60] bg-[color-mix(in_srgb,var(--body-color)_32%,transparent)] flex items-center justify-center p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${
          compact ? "max-w-[26rem]" : "max-w-[34rem]"
        } bg-paper rounded-2xl border border-divider shadow-[0_20px_50px_color-mix(in_srgb,var(--body-color)_18%,transparent)] py-5 px-[1.375rem] flex flex-col gap-4`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-base font-semibold text-ink">
            {title}
          </h2>
          <button
            type="button"
            className={STUDIO_ICON_BTN}
            onClick={onClose}
            aria-label="Close dialog"
          >
            <CloseIcon size={16} />
          </button>
        </div>
        {children}
        <div className="flex items-center justify-end gap-2 mt-1">{footer}</div>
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
            className={STUDIO_SECONDARY_BTN}
            onClick={onCancel}
            disabled={isDeleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className={STUDIO_DANGER_BTN}
            onClick={onConfirm}
            disabled={isDeleting}
          >
            {isDeleting ? "Deleting…" : "Delete"}
          </button>
        </>
      }
    >
      <p className="text-ds-ui leading-[1.55] text-ink-hover">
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
  const deliveryOptionClass =
    "flex items-start gap-2.5 py-[0.7rem] px-[0.85rem] rounded-xl border border-divider bg-transparent cursor-pointer transition-colors duration-150 hover:border-underline-hover data-[selected=true]:border-ink data-[selected=true]:bg-hairline";

  return (
    <div className="text-ds-sm text-ink-hover">
      {!isUpdate && !alreadyBroadcast ? (
        <fieldset className="border-0 m-0 p-0 flex flex-col gap-2">
          <legend className="text-ds-xs font-medium text-muted mb-1.5 p-0">
            Delivery
          </legend>
          <label className={deliveryOptionClass} data-selected={!sendEmail}>
            <input
              type="radio"
              name="studio-publish-delivery"
              value="web"
              checked={!sendEmail}
              onChange={() => onChangeSendEmail(false)}
              className="mt-[0.2rem] accent-ink cursor-pointer shrink-0"
            />
            <span className="flex flex-col gap-[0.2rem] min-w-0">
              <span className="inline-flex items-center gap-[0.45rem] text-ds-sm font-semibold text-ink">
                <span>Web only</span>
                <span className="text-[0.6875rem] font-medium py-[0.1rem] px-1.5 rounded-md bg-divider text-ink">
                  No email
                </span>
              </span>
              <span className="text-ds-xs leading-[1.45] text-muted">
                Publishes quietly to {SITE_CONFIG.displayHost}/writing.
                Subscribers are not emailed.
              </span>
            </span>
          </label>
          <label className={deliveryOptionClass} data-selected={sendEmail}>
            <input
              type="radio"
              name="studio-publish-delivery"
              value="email"
              checked={sendEmail}
              onChange={() => onChangeSendEmail(true)}
              className="mt-[0.2rem] accent-ink cursor-pointer shrink-0"
            />
            <span className="flex flex-col gap-[0.2rem] min-w-0">
              <span className="inline-flex items-center gap-[0.45rem] text-ds-sm font-semibold text-ink">
                <span>Web + Email subscribers</span>
              </span>
              <span className="text-ds-xs leading-[1.45] text-muted">
                Publishes to your site and sends a newsletter broadcast via
                Resend.
              </span>
            </span>
          </label>
        </fieldset>
      ) : alreadyBroadcast ? (
        <p className="text-ds-sm text-muted">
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
            className={STUDIO_SECONDARY_BTN}
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </button>
          <button
            type="button"
            className={STUDIO_PILL_PRIMARY}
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
      <div className="rounded-xl overflow-hidden border border-divider bg-hairline">
        {coverImage && isSafeImageUrl(coverImage.url) ? (
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={coverImage.url}
              alt={coverImage.alt ?? displayTitle}
              className="block w-full max-h-44 object-cover"
            />
          </div>
        ) : null}
        <div className="py-3.5 px-4 flex flex-col gap-1">
          <span className="text-[0.7rem] font-semibold uppercase tracking-[0.04em] text-muted">
            Article
          </span>
          <h3 className="text-ds-base font-semibold text-ink">{displayTitle}</h3>
          {excerpt ? (
            <p className="text-ds-sm text-muted leading-[1.45]">{excerpt}</p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className={STUDIO_FIELD_LABEL}>
            <span>URL slug</span>
            <input
              type="text"
              className={STUDIO_FIELD_INPUT}
              value={draftSlug}
              onChange={(e) => setDraftSlug(e.target.value)}
              placeholder={slugify(displayTitle) || "post-slug"}
            />
          </label>
          <label className={STUDIO_FIELD_LABEL}>
            <span>Publish date</span>
            <input
              type="date"
              className={STUDIO_FIELD_INPUT}
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
            />
          </label>
        </div>
        <label className={STUDIO_FIELD_LABEL}>
          <span>Summary (SEO &amp; email preheader)</span>
          <input
            type="text"
            className={STUDIO_FIELD_INPUT}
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
        <p className="text-ds-sm font-medium text-error" role="alert">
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
    <div className="max-w-reading mx-auto border border-divider rounded-xl overflow-hidden bg-paper">
      <div className="py-3.5 px-5 bg-hover border-b border-divider flex flex-col gap-1 text-ds-sm">
        <div className="flex gap-2.5">
          <span className="text-muted min-w-[3.75rem]">Subject</span>
          <strong>{title}</strong>
        </div>
        {summary ? (
          <div className="flex gap-2.5">
            <span className="text-muted min-w-[3.75rem]">Preview</span>
            <span>{summary}</span>
          </div>
        ) : null}
      </div>
      <div className="px-6 pt-8 pb-10">
        <div className="flex items-center justify-between mb-7">
          <span className="inline-flex items-center gap-2 text-ds-ui font-medium tracking-[-0.01em] text-ink">
            <span
              className="inline-block w-3.5 h-3.5 rounded-[0.1875rem] bg-ink"
              aria-hidden="true"
            />
            {SITE_CONFIG.name}
          </span>
          <span className="text-ds-sm text-muted">Read online &rarr;</span>
        </div>
        <div className="pb-6 border-b border-divider mb-7">
          <h1 className="text-ds-title font-medium leading-[1.2] tracking-[-0.03em] text-ink mb-2.5">
            {title}
          </h1>
          {summary ? (
            <p className="text-ds-base leading-normal text-muted mb-3.5">
              {summary}
            </p>
          ) : null}
          <p className="text-ds-sm text-muted-subtle tabular-nums">
            {SITE_CONFIG.name} · {formatPostDate(date)}
          </p>
        </div>
        <div className="article article-post">
          <PostBody doc={doc} coverImage={coverImage} />
        </div>
        <div className="mt-7 pt-6 pb-7 border-t border-divider">
          <p className="mb-4 text-ds-ui leading-normal text-muted">
            Have a thought, question, or disagreement? Just hit reply.
            I&rsquo;d love to hear from you.
          </p>
          <span className="inline-block py-[0.5625rem] px-4 rounded-lg bg-ink text-paper text-ds-sm font-medium">
            Read on {SITE_CONFIG.displayHost}
          </span>
        </div>
        <div className="pt-5 border-t border-divider text-center text-ds-xs leading-normal text-muted-subtle space-y-1.5">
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

  const segBtnClass =
    "py-[0.3rem] px-3.5 rounded-full border-0 bg-transparent text-muted text-ds-sm font-medium cursor-pointer transition-colors duration-150 data-[active=true]:bg-paper data-[active=true]:text-ink data-[active=true]:shadow-[0_1px_2px_color-mix(in_srgb,var(--body-color)_8%,transparent)]";

  return (
    <div
      className="fixed inset-0 z-[55] bg-paper flex flex-col print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Article preview"
    >
      <header className="h-14 px-5 flex items-center justify-between shrink-0">
        <button
          type="button"
          className={STUDIO_ICON_BTN}
          onClick={onClose}
          aria-label="Close preview"
        >
          <CloseIcon size={18} />
        </button>

        <div
          className="inline-flex p-[0.2rem] rounded-full bg-hairline gap-0.5"
          role="tablist"
          aria-label="Preview format"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "article"}
            data-active={mode === "article"}
            className={segBtnClass}
            onClick={() => setMode("article")}
          >
            Article
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "email"}
            data-active={mode === "email"}
            className={segBtnClass}
            onClick={() => setMode("email")}
          >
            Email
          </button>
        </div>

        <span className="w-8" aria-hidden="true" />
      </header>

      <div className="flex-1 overflow-y-auto px-6 pt-4 pb-20">
        {status === "draft" ? (
          <div className="max-w-[40rem] mx-auto mb-6 py-2.5 px-3.5 rounded-[0.625rem] bg-[color-mix(in_srgb,var(--focus-color)_18%,var(--body-bg))] text-ink text-ds-sm font-medium flex items-center gap-2">
            <LockIcon size={14} />
            <span>Only you can view this unpublished article.</span>
          </div>
        ) : null}

        {mode === "article" ? (
          <div
            className="max-w-reading mx-auto px-6 pt-8 pb-14 [&_.post-aside]:top-[5.25rem]"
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
                <span className="text-ds-base text-muted-subtle tabular-nums">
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
            className={STUDIO_SECONDARY_BTN}
            onClick={onCancel}
          >
            Keep editing
          </button>
          <button
            type="button"
            className={STUDIO_DANGER_BTN}
            onClick={onDiscard}
          >
            Discard
          </button>
        </>
      }
    >
      <p className="text-ds-ui leading-[1.55] text-ink-hover">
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
            className={STUDIO_SECONDARY_BTN}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className={STUDIO_PILL_PRIMARY}
            onClick={() => onSave({ alt: nextAlt, caption: nextCaption })}
          >
            Save
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <label className={STUDIO_FIELD_LABEL}>
          <span>Alt text</span>
          <input
            type="text"
            className={STUDIO_FIELD_INPUT}
            value={nextAlt}
            onChange={(e) => setNextAlt(e.target.value)}
            placeholder="Describe the image for accessibility"
          />
        </label>
        <label className={STUDIO_FIELD_LABEL}>
          <span>Caption (optional)</span>
          <input
            type="text"
            className={STUDIO_FIELD_INPUT}
            value={nextCaption}
            onChange={(e) => setNextCaption(e.target.value)}
            placeholder="Shown beneath the image"
          />
        </label>
      </div>
    </StudioDialog>
  );
}

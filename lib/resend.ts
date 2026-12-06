import { Resend } from "resend";
import type { PostBlock, WritingPost } from "@/lib/format";
import { SITE_CONFIG } from "@/lib/site";

export const MAX_EMAIL_LENGTH = 320;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const DEFAULT_REPLY_TO = "alexander@alexanderzwerner.com";

const EMAIL_FONT_STACK =
  "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

function wrapEmailHtml(innerHtml: string): string {
  return [
    `<!doctype html><html><head><meta charset="utf-8" />`,
    `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" rel="stylesheet" />`,
    `</head><body style="margin:0;padding:0;background:#ffffff;">`,
    `<div style="max-width:560px;font-family:${EMAIL_FONT_STACK};font-size:14px;line-height:20px;letter-spacing:-0.09px;color:#111111;-webkit-font-smoothing:antialiased;">`,
    innerHtml,
    `</div></body></html>`,
  ].join("");
}

export interface SubscribeResult {
  contactId: string;
  welcomeEmailId?: string;
  alreadyExists?: boolean;
}

export class SubscribeConfigError extends Error {
  constructor(message = "Email subscriptions are not configured yet.") {
    super(message);
    this.name = "SubscribeConfigError";
  }
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.length > MAX_EMAIL_LENGTH) return null;
  if (!EMAIL_REGEX.test(normalized)) return null;
  return normalized;
}

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new SubscribeConfigError();
  }
  return new Resend(apiKey);
}

/**
 * Adds a reader to Resend Contacts (and optional segment). If the contact
 * already exists (whether subscribed or previously unsubscribed), returns
 * without modifying their subscription preference or sending a duplicate
 * welcome email. For new contacts, sends a short welcome email when
 * `RESEND_FROM_EMAIL` is set without blocking signup if sending fails.
 */
export async function subscribeEmail(email: string): Promise<SubscribeResult> {
  const resend = getResendClient();
  const segmentId = process.env.RESEND_SEGMENT_ID?.trim();

  const { data: existing, error: getError } = await resend.contacts.get({
    email,
  });

  if (existing?.id) {
    return {
      contactId: existing.id,
      alreadyExists: true,
    };
  }

  if (getError && getError.name !== "not_found") {
    console.error("Resend contacts.get failed:", getError);
    throw new Error(getError.message || "Failed to check subscriber.");
  }

  const { data: contact, error: contactError } = await resend.contacts.create({
    email,
    unsubscribed: false,
    ...(segmentId ? { segments: [{ id: segmentId }] } : {}),
  });

  if (contactError || !contact?.id) {
    console.error("Resend contacts.create failed:", contactError);
    throw new Error(contactError?.message || "Failed to save subscriber.");
  }

  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  let welcomeEmailId: string | undefined;

  if (fromEmail) {
    try {
      const { data: sent, error: sendError } = await resend.emails.send({
        from: fromEmail,
        to: email,
        replyTo: DEFAULT_REPLY_TO,
        subject: `Subscribed to ${SITE_CONFIG.name}`,
        text: [
          "Thanks for subscribing.",
          "",
          "I'll email you when I publish something new. Occasional essays on building and investing at the earliest stages.",
          "",
          `Read past posts at ${SITE_CONFIG.url}/writing.`,
          "",
          "Alexander",
        ].join("\n"),
        html: wrapEmailHtml(
          [
            `<p style="margin:0 0 16px;">Thanks for subscribing.</p>`,
            `<p style="margin:0 0 16px;">I&rsquo;ll email you when I publish something new. Occasional essays on building and investing at the earliest stages.</p>`,
            `<p style="margin:0 0 16px;">Read past posts at <a href="${SITE_CONFIG.url}/writing" style="color:#111111;text-decoration:underline;text-decoration-color:#d9d9d9;text-underline-offset:3px;">${SITE_CONFIG.url.replace(/^https?:\/\//, "")}/writing</a>.</p>`,
            `<p style="margin:0;">Alexander</p>`,
          ].join(""),
        ),
      });

      if (sendError) {
        console.error("Resend welcome email failed:", sendError);
      } else if (sent?.id) {
        welcomeEmailId = sent.id;
      }
    } catch (err) {
      console.error("Resend welcome email threw:", err);
    }
  }

  return {
    contactId: contact.id,
    ...(welcomeEmailId ? { welcomeEmailId } : {}),
  };
}

export type PostBroadcastResult =
  | { status: "sent"; id: string }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderPostEmailContent(post: WritingPost): {
  html: string;
  text: string;
} {
  const postUrl = `${SITE_CONFIG.url}/writing/${encodeURIComponent(post.id)}`;

  const htmlBlocks = post.content.map((block: PostBlock) =>
    typeof block === "string"
      ? `<p style="margin:0 0 16px;">${escapeHtml(block)}</p>`
      : `<div style="border-top:1px solid #f2f2f2;margin:32px 0 14px;padding-top:10px;font-size:13px;font-weight:400;line-height:18px;color:#999999;">${escapeHtml(block.heading)}</div>`,
  );

  const textBlocks = post.content.map((block: PostBlock) =>
    typeof block === "string" ? block : `\n${block.heading}\n`,
  );

  const html = wrapEmailHtml(
    [
      ...htmlBlocks,
      `<div style="width:50px;height:1px;background:#ededed;margin:32px 0 20px;"></div>`,
      `<p style="margin:0;font-size:13px;line-height:18px;letter-spacing:-0.04px;color:#999999;"><a href="${escapeHtml(postUrl)}" style="color:#999999;text-decoration:underline;text-decoration-color:#d9d9d9;text-underline-offset:3px;">Read on the web</a> &middot; <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#999999;text-decoration:underline;text-decoration-color:#d9d9d9;text-underline-offset:3px;">Unsubscribe</a></p>`,
    ].join(""),
  );

  const text = [
    ...textBlocks,
    "",
    "---",
    `Read on the web: ${postUrl}`,
    "Unsubscribe: {{{RESEND_UNSUBSCRIBE_URL}}}",
  ].join("\n");

  return { html, text };
}

/**
 * Broadcasts a newly published post to the configured Resend segment.
 * Never throws so publishing a post is never blocked by email delivery issues.
 */
export async function broadcastNewPost(
  post: WritingPost,
): Promise<PostBroadcastResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  const segmentId = process.env.RESEND_SEGMENT_ID?.trim();

  if (!apiKey || !fromEmail || !segmentId) {
    return {
      status: "skipped",
      reason: "Resend broadcast env vars not configured",
    };
  }

  try {
    const resend = new Resend(apiKey);
    const { html, text } = renderPostEmailContent(post);
    const { data, error } = await resend.broadcasts.create({
      segmentId,
      from: fromEmail,
      replyTo: DEFAULT_REPLY_TO,
      name: post.title,
      subject: post.title,
      html,
      text,
      send: true,
    });

    if (error || !data?.id) {
      console.error("Resend broadcasts.create failed:", error);
      return {
        status: "failed",
        error: error?.message || "Failed to send broadcast.",
      };
    }

    return { status: "sent", id: data.id };
  } catch (err) {
    console.error("Resend broadcasts.create threw:", err);
    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Failed to send broadcast.",
    };
  }
}

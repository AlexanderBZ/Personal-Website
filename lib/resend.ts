import { Resend } from "resend";
import {
  EMAIL_REGEX,
  formatPostDate,
  isSafeImageUrl,
  type PostBlock,
  type WritingPost,
} from "@/lib/format";
import { getPostUrl, SITE_CONFIG } from "@/lib/site";

const MAX_EMAIL_LENGTH = 320;

const EMAIL_FONT_STACK =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

interface EmailLayoutOptions {
  preheader?: string;
  topRightLink: { href: string; label: string };
  title: string;
  subtitle?: string;
  byline?: string;
  bodyHtml: string;
  ctaPrompt: string;
  ctaButton: { href: string; label: string };
  includeUnsubscribe?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEmailLayout({
  preheader,
  topRightLink,
  title,
  subtitle,
  byline,
  bodyHtml,
  ctaPrompt,
  ctaButton,
  includeUnsubscribe = false,
}: EmailLayoutOptions): string {
  const writingUrl = `${SITE_CONFIG.url}/writing`;
  const portfolioUrl = `${SITE_CONFIG.url}/portfolio`;
  const year = new Date().getUTCFullYear();

  const escapedName = escapeHtml(SITE_CONFIG.name);
  const escapedLocation = escapeHtml(SITE_CONFIG.location);
  const escapedTitle = escapeHtml(title);
  const escapedSubtitle = subtitle ? escapeHtml(subtitle) : "";
  const escapedPreheader = preheader ? escapeHtml(preheader) : "";
  const hasSubtitle = Boolean(subtitle);
  const hasByline = Boolean(byline);

  const footerLinks = [
    `<a href="${escapeHtml(writingUrl)}" style="color:#6b6865;text-decoration:underline;">Writing</a>`,
    `<a href="${escapeHtml(portfolioUrl)}" style="color:#6b6865;text-decoration:underline;">Portfolio</a>`,
    ...(includeUnsubscribe
      ? [
          `<a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#6b6865;text-decoration:underline;">Unsubscribe</a>`,
        ]
      : []),
  ].join(" &nbsp;&middot;&nbsp; ");

  return [
    `<!doctype html><html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>`,
    `<body style="margin:0;padding:0;background-color:#fdfdfc;font-family:${EMAIL_FONT_STACK};color:#161514;-webkit-font-smoothing:antialiased;">`,
    escapedPreheader
      ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${escapedPreheader}</div>`
      : "",
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#fdfdfc;">`,
    `<tr><td align="center" style="padding:36px 20px 56px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:552px;width:100%;">`,
    `<tr><td style="padding:0 0 28px;">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`,
    `<td style="vertical-align:middle;">`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>`,
    `<td width="14" height="14" style="width:14px;height:14px;min-width:14px;background-color:#161514;border-radius:3px;font-size:0;line-height:0;">&nbsp;</td>`,
    `<td width="8" style="width:8px;font-size:0;line-height:0;">&nbsp;</td>`,
    `<td style="font-size:14px;font-weight:500;line-height:14px;color:#161514;letter-spacing:-0.01em;vertical-align:middle;">${escapedName}</td>`,
    `</tr></table>`,
    `</td>`,
    `<td align="right" style="vertical-align:middle;">`,
    `<a href="${escapeHtml(topRightLink.href)}" style="font-size:13px;color:#6b6865;text-decoration:none;">${escapeHtml(topRightLink.label)} &rarr;</a>`,
    `</td>`,
    `</tr></table>`,
    `</td></tr>`,
    `<tr><td style="padding:0 0 24px;border-bottom:1px solid #e9e8e6;">`,
    `<h1 style="margin:0${hasSubtitle || hasByline ? " 0 10px" : ""};font-size:28px;font-weight:500;line-height:34px;letter-spacing:-0.03em;color:#161514;">${escapedTitle}</h1>`,
    hasSubtitle
      ? `<p style="margin:0${hasByline ? " 0 14px" : ""};font-size:15px;line-height:23px;color:#6b6865;font-weight:400;">${escapedSubtitle}</p>`
      : "",
    byline
      ? `<p style="margin:0;font-size:13px;line-height:18px;color:#9e9a95;">${byline}</p>`
      : "",
    `</td></tr>`,
    `<tr><td style="padding:28px 0 8px;font-size:15px;line-height:26px;color:#161514;">`,
    bodyHtml,
    `</td></tr>`,
    `<tr><td style="padding:24px 0 28px;border-top:1px solid #e9e8e6;">`,
    `<p style="margin:0 0 16px;font-size:14px;line-height:21px;color:#6b6865;">${escapeHtml(ctaPrompt)}</p>`,
    `<a href="${escapeHtml(ctaButton.href)}" style="display:inline-block;padding:9px 16px;background-color:#161514;color:#fdfdfc;font-size:13px;font-weight:500;text-decoration:none;border-radius:8px;">${escapeHtml(ctaButton.label)}</a>`,
    `</td></tr>`,
    `<tr><td align="center" style="padding:20px 0 0;border-top:1px solid #e9e8e6;font-size:12px;line-height:18px;color:#9e9a95;">`,
    `<p style="margin:0 0 6px;">&copy; ${year} ${escapedName} &middot; ${escapedLocation}</p>`,
    `<p style="margin:0;">${footerLinks}</p>`,
    `</td></tr>`,
    `</table>`,
    `</td></tr></table>`,
    `</body></html>`,
  ].join("");
}

function renderWelcomeEmailContent(): { html: string; text: string } {
  const writingUrl = `${SITE_CONFIG.url}/writing`;
  const subtitle =
    "Occasional essays on building and investing at the earliest stages.";
  const ctaPrompt =
    "Want to say hello or share what you’re working on? Just hit reply. I’d love to hear from you.";

  const html = renderEmailLayout({
    preheader: "I’ll email you when I publish something new.",
    topRightLink: { href: SITE_CONFIG.url, label: "Visit site" },
    title: "Thanks for subscribing",
    subtitle,
    bodyHtml: [
      `<p style="margin:0 0 20px;">I&rsquo;ll email you when I publish something new.</p>`,
      `<p style="margin:0 0 20px;">In the meantime, you can browse past posts at <a href="${escapeHtml(writingUrl)}" style="color:#111111;text-decoration:underline;text-decoration-color:#d9d9d9;text-underline-offset:3px;">${escapeHtml(SITE_CONFIG.displayHost)}/writing</a>.</p>`,
      `<p style="margin:0 0 20px;">Alexander</p>`,
    ].join(""),
    ctaPrompt,
    ctaButton: { href: writingUrl, label: "Read past posts" },
  });

  const text = [
    "Thanks for subscribing",
    subtitle,
    "",
    "I'll email you when I publish something new.",
    `In the meantime, you can browse past posts at ${writingUrl}.`,
    "",
    "Alexander",
    "",
    "---",
    ctaPrompt,
    `Read past posts: ${writingUrl}`,
  ].join("\n");

  return { html, text };
}

interface SubscribeResult {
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

async function sendWelcomeEmail(
  resend: Resend,
  email: string,
): Promise<string | undefined> {
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  if (!fromEmail) return undefined;

  try {
    const { html, text } = renderWelcomeEmailContent();
    const { data: sent, error: sendError } = await resend.emails.send({
      from: fromEmail,
      to: email,
      replyTo: SITE_CONFIG.links.email,
      subject: `Subscribed to ${SITE_CONFIG.name}`,
      text,
      html,
    });

    if (sendError) {
      console.error("Resend welcome email failed:", sendError);
      return undefined;
    }
    return sent?.id;
  } catch (err) {
    console.error("Resend welcome email threw:", err);
    return undefined;
  }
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

  const welcomeEmailId = await sendWelcomeEmail(resend, email);

  return {
    contactId: contact.id,
    ...(welcomeEmailId ? { welcomeEmailId } : {}),
  };
}

export type PostBroadcastResult =
  | { status: "sent"; id: string }
  | { status: "skipped"; reason: string }
  | { status: "failed"; error: string };

function renderPostEmailContent(post: WritingPost): {
  html: string;
  text: string;
} {
  const postUrl = getPostUrl(post.id);
  const formattedDate = formatPostDate(post.date);
  const summary = post.summary.trim();
  const ctaPrompt =
    "Have a thought, question, or disagreement? Just hit reply. I’d love to hear from you.";

  const coverHtml =
    post.coverImage?.url && isSafeImageUrl(post.coverImage.url)
      ? `<p style="margin:0 0 24px;"><img src="${escapeHtml(
          post.coverImage.url.startsWith("/")
            ? `${SITE_CONFIG.url}${post.coverImage.url}`
            : post.coverImage.url,
        )}" alt="${escapeHtml(post.coverImage.alt || post.title)}" style="display:block;width:100%;height:auto;border-radius:8px;" /></p>`
      : "";

  const htmlBlocks = post.content.map((block: PostBlock) => {
    if (typeof block === "string") {
      return `<p style="margin:0 0 20px;">${escapeHtml(block)}</p>`;
    }
    if ("heading" in block) {
      if (block.level === 3) {
        return `<h3 style="margin:24px 0 10px;font-size:15px;font-weight:500;line-height:22px;letter-spacing:-0.01em;color:#161514;">${escapeHtml(block.heading)}</h3>`;
      }
      return `<h2 style="margin:32px 0 12px;font-size:17px;font-weight:500;line-height:24px;letter-spacing:-0.015em;color:#161514;">${escapeHtml(block.heading)}</h2>`;
    }
    switch (block.type) {
      case "quote":
        return `<blockquote style="margin:0 0 20px;padding:4px 0 4px 16px;border-left:2px solid #c9c7c4;color:#6b6865;font-style:italic;">${escapeHtml(block.text)}</blockquote>`;
      case "list": {
        const tag = block.style === "ordered" ? "ol" : "ul";
        const items = block.items
          .map(
            (item) =>
              `<li style="margin:0 0 8px;">${escapeHtml(item)}</li>`,
          )
          .join("");
        return `<${tag} style="margin:0 0 20px;padding-left:22px;">${items}</${tag}>`;
      }
      case "image": {
        if (!isSafeImageUrl(block.url)) return "";
        const src = block.url.startsWith("/")
          ? `${SITE_CONFIG.url}${block.url}`
          : block.url;
        const caption = block.caption
          ? `<p style="margin:8px 0 0;font-size:13px;color:#6b6865;text-align:center;">${escapeHtml(block.caption)}</p>`
          : "";
        return `<div style="margin:0 0 24px;"><img src="${escapeHtml(src)}" alt="${escapeHtml(block.alt ?? "")}" style="display:block;width:100%;height:auto;border-radius:8px;" />${caption}</div>`;
      }
      case "divider":
        return `<hr style="margin:28px 0;border:0;border-top:1px solid #e9e8e6;" />`;
      case "code":
        return `<pre style="margin:0 0 20px;padding:14px 16px;background-color:#f4f4f2;border:1px solid #e9e8e6;border-radius:8px;font-size:13px;line-height:20px;overflow-x:auto;"><code>${escapeHtml(block.code)}</code></pre>`;
    }
  });

  const textBlocks = post.content.map((block: PostBlock) => {
    if (typeof block === "string") return block;
    if ("heading" in block) return `\n${block.heading}\n`;
    switch (block.type) {
      case "quote":
        return `> ${block.text}`;
      case "list":
        return block.items
          .map((item, idx) =>
            block.style === "ordered" ? `${idx + 1}. ${item}` : `- ${item}`,
          )
          .join("\n");
      case "image":
        return block.caption ? `[Image: ${block.caption}]` : "[Image]";
      case "divider":
        return "---";
      case "code":
        return `\`\`\`\n${block.code}\n\`\`\``;
    }
  });

  const html = renderEmailLayout({
    preheader: summary || undefined,
    topRightLink: { href: postUrl, label: "Read online" },
    title: post.title,
    subtitle: summary || undefined,
    byline: `${escapeHtml(SITE_CONFIG.name)} &nbsp;&middot;&nbsp; ${escapeHtml(formattedDate)}`,
    bodyHtml: `${coverHtml}${htmlBlocks.join("")}`,
    ctaPrompt,
    ctaButton: { href: postUrl, label: `Read on ${SITE_CONFIG.displayHost}` },
    includeUnsubscribe: true,
  });

  const text = [
    post.title,
    ...(summary ? [summary] : []),
    `${SITE_CONFIG.name} · ${formattedDate}`,
    "",
    ...textBlocks,
    "",
    "---",
    ctaPrompt,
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
      replyTo: SITE_CONFIG.links.email,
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

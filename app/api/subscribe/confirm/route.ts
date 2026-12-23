import {
  SubscribeConfigError,
  subscribeEmail,
  verifySubscribeToken,
} from "@/lib/resend";
import { SITE_CONFIG } from "@/lib/site";

function htmlResponse(
  status: number,
  title: string,
  message: string,
  linkHref: string,
  linkLabel: string,
): Response {
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${title} — ${SITE_CONFIG.name}</title>
  </head>
  <body style="margin:0;padding:48px 20px;background:#fdfdfc;color:#161514;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;line-height:1.6;">
    <main style="max-width:520px;margin:0 auto;">
      <h1 style="font-size:20px;font-weight:500;margin:0 0 12px;">${title}</h1>
      <p style="margin:0 0 24px;color:#55524d;">${message}</p>
      <a href="${linkHref}" style="color:#161514;text-decoration:underline;text-underline-offset:3px;">${linkLabel}</a>
    </main>
  </body>
</html>`;

  return new Response(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const email = verifySubscribeToken(token);

  if (!email) {
    return htmlResponse(
      400,
      "Invalid or expired link",
      "This confirmation link is invalid or has expired. Please enter your email again on the site to receive a fresh link.",
      "/",
      "Return to site",
    );
  }

  try {
    await subscribeEmail(email);
    return htmlResponse(
      200,
      "Subscription confirmed",
      "You’re subscribed. I’ll email you when I publish something new.",
      "/writing",
      "Read past posts",
    );
  } catch (error) {
    if (error instanceof SubscribeConfigError) {
      return htmlResponse(
        503,
        "Temporarily unavailable",
        "Subscriptions are temporarily unavailable. Please try again later.",
        "/",
        "Return to site",
      );
    }

    return htmlResponse(
      502,
      "Something went wrong",
      "We couldn’t finish confirming your subscription right now. Please try clicking the link again shortly.",
      "/",
      "Return to site",
    );
  }
}

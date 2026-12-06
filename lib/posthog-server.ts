import { PostHog } from "posthog-node";
import {
  getPostHogToken,
  MISSING_POSTHOG_TOKEN_WARNING,
  shouldEnablePostHog,
} from "@/lib/posthog-shared";

let posthogClient: PostHog | null = null;

function getRequestHost(request?: Request): string | null {
  if (!request) return null;
  const headerHost =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (headerHost) return headerHost;
  try {
    return new URL(request.url).host;
  } catch {
    return null;
  }
}

export function getPostHogClient(request?: Request): PostHog | null {
  const token = getPostHogToken();
  const isLocalEnabled =
    process.env.NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL === "true";

  if (!token) {
    if (isLocalEnabled) {
      console.warn(MISSING_POSTHOG_TOKEN_WARNING);
    }
    return null;
  }

  if (!shouldEnablePostHog({ token, host: getRequestHost(request) })) {
    return null;
  }

  if (!posthogClient) {
    posthogClient = new PostHog(token, {
      host:
        process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com",
      flushAt: 1,
      flushInterval: 0,
      requestTimeout: 2000,
      fetchRetryCount: 0,
      enableExceptionAutocapture: process.env.NEXT_RUNTIME === "nodejs",
    });

    if (isLocalEnabled) {
      posthogClient.debug(true);
    }
  }

  return posthogClient;
}

export function getPostHogCorrelationFromRequest(request?: Request): {
  distinctId?: string;
  sessionId?: string;
} {
  if (!request) return {};
  const distinctId =
    request.headers.get("x-posthog-distinct-id")?.trim() || undefined;
  const sessionId =
    request.headers.get("x-posthog-session-id")?.trim() || undefined;
  return { distinctId, sessionId };
}

export async function shutdownPostHog(): Promise<void> {
  if (posthogClient) {
    const client = posthogClient;
    posthogClient = null;
    await client.shutdown(3000).catch(() => {});
  }
}


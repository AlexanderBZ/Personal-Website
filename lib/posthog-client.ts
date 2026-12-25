import type { PostHog } from "posthog-js/dist/module.slim";
import {
  getPostHogToken,
  MISSING_POSTHOG_TOKEN_WARNING,
  shouldEnablePostHog,
} from "@/lib/posthog-shared";

let posthogPromise: Promise<PostHog | null> | null = null;
let loadedPostHog: PostHog | null = null;
let initialized = false;

function getClientHost(): string {
  return typeof window !== "undefined" ? window.location.hostname : "";
}

/**
 * Lazily imports and initializes the slim `posthog-js` bundle only when
 * analytics are enabled, keeping the SDK out of the initial critical bundle.
 */
export function loadPostHog(): Promise<PostHog | null> {
  const token = getPostHogToken();
  if (
    typeof window === "undefined" ||
    !token ||
    !shouldEnablePostHog({ token, host: getClientHost() })
  ) {
    return Promise.resolve(null);
  }

  if (loadedPostHog) {
    return Promise.resolve(loadedPostHog);
  }

  if (!posthogPromise) {
    posthogPromise = import("posthog-js/dist/module.slim")
      .then(({ default: posthog }) => {
        if (!initialized) {
          const isLocalEnabled =
            process.env.NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL === "true";
          posthog.init(token, {
            api_host: "/ingest",
            ui_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.includes("eu.")
              ? "https://eu.posthog.com"
              : "https://us.posthog.com",
            defaults: "2026-08-30",
            capture_exceptions: true,
            debug: isLocalEnabled,
          });
          initialized = true;
        }
        loadedPostHog = posthog;
        return posthog;
      })
      .catch(() => {
        posthogPromise = null;
        return null;
      });
  }

  return posthogPromise;
}

/** Defers PostHog loading until the browser is idle after initial hydration. */
export function initPostHogDeferred(): void {
  if (typeof window === "undefined") return;

  const isLocalEnabled =
    process.env.NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL === "true";
  if (!shouldEnablePostHog({ host: getClientHost() })) {
    if (isLocalEnabled && !getPostHogToken()) {
      console.warn(MISSING_POSTHOG_TOKEN_WARNING);
    }
    return;
  }

  const start = () => {
    void loadPostHog();
  };

  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(start, { timeout: 2000 });
  } else {
    window.setTimeout(start, 1);
  }
}

export function captureClientEvent(
  event: string,
  properties?: Record<string, unknown>,
): void {
  if (loadedPostHog) {
    loadedPostHog.capture(event, properties);
    return;
  }
  void loadPostHog().then((ph) => {
    ph?.capture(event, properties);
  });
}

export function captureClientException(error: unknown): void {
  if (loadedPostHog) {
    loadedPostHog.captureException(error);
    return;
  }
  void loadPostHog().then((ph) => {
    ph?.captureException(error);
  });
}

export function identifyClientUser(
  distinctId: string,
  properties?: Record<string, unknown>,
): void {
  if (loadedPostHog) {
    loadedPostHog.identify(distinctId, properties);
    return;
  }
  void loadPostHog().then((ph) => {
    ph?.identify(distinctId, properties);
  });
}

export function resetClientPostHog(): void {
  loadedPostHog?.reset();
}

export function getPostHogCorrelationHeaders(
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = { ...extra };
  const distinctId = loadedPostHog?.get_distinct_id?.();
  const sessionId = loadedPostHog?.get_session_id?.();
  if (distinctId) headers["X-POSTHOG-DISTINCT-ID"] = distinctId;
  if (sessionId) headers["X-POSTHOG-SESSION-ID"] = sessionId;
  return headers;
}

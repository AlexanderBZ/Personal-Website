export const MISSING_POSTHOG_TOKEN_WARNING =
  "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured";

export function getPostHogToken(): string | undefined {
  return (
    process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN ||
    process.env.NEXT_PUBLIC_POSTHOG_KEY
  );
}

export function isLocalhostHost(host?: string | null): boolean {
  if (!host) return false;
  const trimmed = host.trim().toLowerCase();
  if (!trimmed) return false;

  // Strip port from IPv4/hostname (e.g., localhost:3000) or bracketed IPv6 (e.g., [::1]:3000)
  const hostname = trimmed.startsWith("[")
    ? trimmed.slice(0, trimmed.indexOf("]") + 1)
    : trimmed.split(":")[0];

  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  );
}

export function shouldEnablePostHog(options?: {
  token?: string;
  nodeEnv?: string;
  enableLocal?: string;
  host?: string | null;
}): boolean {
  const token = (options?.token ?? getPostHogToken() ?? "").trim();
  if (!token) return false;

  const nodeEnv = options?.nodeEnv ?? process.env.NODE_ENV;
  const enableLocal =
    options?.enableLocal ?? process.env.NEXT_PUBLIC_POSTHOG_ENABLE_LOCAL;

  const isLocalEnabled = enableLocal === "true";
  const isLocalEnv =
    nodeEnv !== "production" || isLocalhostHost(options?.host);

  return !isLocalEnv || isLocalEnabled;
}

interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
  maxKeys?: number;
}

/**
 * Simple in-memory sliding-window rate limiter keyed by client identifier.
 * Keeps memory bounded by pruning expired entries and evicting the oldest key
 * when `maxKeys` is reached.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const { maxRequests, windowMs, maxKeys = 10_000 } = options;
  const buckets = new Map<string, number[]>();

  function prune(now: number) {
    const cutoff = now - windowMs;
    for (const [key, timestamps] of buckets) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, active);
      }
    }
  }

  return {
    check(key: string, now = Date.now()): RateLimitResult {
      const cutoff = now - windowMs;
      const existing = buckets.get(key);
      const active = existing ? existing.filter((ts) => ts > cutoff) : [];

      if (active.length >= maxRequests) {
        buckets.set(key, active);
        const oldest = active[0] ?? now;
        const retryAfterMs = Math.max(1_000, oldest + windowMs - now);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
        };
      }

      if (!buckets.has(key) && buckets.size >= maxKeys) {
        prune(now);
        if (buckets.size >= maxKeys) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) {
            buckets.delete(oldestKey);
          }
        }
      }

      active.push(now);
      buckets.set(key, active);
      return { allowed: true, retryAfterSeconds: 0 };
    },

    reset() {
      buckets.clear();
    },
  };
}

/**
 * Extracts the client IP from trusted proxy headers on Vercel (or in local
 * dev/test). Falls back to `"unknown"` in non-Vercel production environments
 * where forwarded headers may be spoofable.
 */
export function getClientIp(request: Request): string {
  const trustProxyHeaders =
    Boolean(process.env.VERCEL) || process.env.NODE_ENV !== "production";
  if (!trustProxyHeaders) {
    return "unknown";
  }

  const vercelForwarded = request.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (vercelForwarded) return vercelForwarded;

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  const forwardedFor = request.headers.get("x-forwarded-for");
  const firstForwarded = forwardedFor?.split(",")[0]?.trim();
  if (firstForwarded) return firstForwarded;

  return "unknown";
}

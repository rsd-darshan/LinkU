/**
 * In-process fixed-window rate limiter.
 *
 * Caveat: state is per server instance, not shared across regions or
 * cold starts. It stops single-instance abuse and basic scripted attacks,
 * but is not a hard guarantee on serverless platforms with multiple
 * concurrent instances. For a hard guarantee, back this with Upstash
 * Redis (or similar) and swap the implementation below.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

const CLEANUP_INTERVAL_MS = 60_000;
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, CLEANUP_INTERVAL_MS);

export type RateLimitResult = {
  allowed: boolean;
  retryAfterSeconds: number;
};

/** Fixed-window limit: at most `limit` calls per `windowMs` for a given key. */
export function checkRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (bucket.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }

  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

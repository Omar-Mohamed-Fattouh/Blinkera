/**
 * Lightweight in-process sliding-window rate limiter for interactive discovery routes.
 * Prevents runaway loops or accidental double-submission bursts without blocking normal usage.
 */
const buckets = new Map<string, number[]>();

export function checkDiscoveryRateLimit(input: {
  key: string;
  maxRequests: number;
  windowMs: number;
}): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - input.windowMs;
  const existing = (buckets.get(input.key) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= input.maxRequests) {
    const oldest = existing[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + input.windowMs - now) / 1000));
    buckets.set(input.key, existing);
    return { allowed: false, retryAfterSec };
  }

  existing.push(now);
  buckets.set(input.key, existing);

  // Opportunistic cleanup so the map stays bounded.
  if (buckets.size > 1000) {
    for (const [k, list] of buckets.entries()) {
      if (list.every((ts) => ts <= cutoff)) {
        buckets.delete(k);
      }
    }
  }

  return { allowed: true };
}

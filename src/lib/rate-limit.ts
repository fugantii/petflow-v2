/**
 * Rate limiter leve em memória com janela deslizante (sliding window)
 * por IP ou userId para proteção contra brute-force e abuso de cotas de IA.
 */

export interface RateLimitOptions {
  key: string;
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const globalForRateLimit = globalThis as unknown as {
  __petflowRateLimitBuckets?: Map<string, number[]>;
  __petflowRateLimitLastPrune?: number;
};

const buckets =
  globalForRateLimit.__petflowRateLimitBuckets ?? new Map<string, number[]>();

if (!globalForRateLimit.__petflowRateLimitBuckets) {
  globalForRateLimit.__petflowRateLimitBuckets = buckets;
}

function pruneStaleBuckets(now: number, maxWindowMs: number) {
  const lastPrune = globalForRateLimit.__petflowRateLimitLastPrune ?? 0;
  if (buckets.size < 500 && now - lastPrune < 60_000) {
    return;
  }
  globalForRateLimit.__petflowRateLimitLastPrune = now;
  const cutoff = now - maxWindowMs;
  for (const [bucketKey, timestamps] of buckets.entries()) {
    const active = timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      buckets.delete(bucketKey);
    } else {
      buckets.set(bucketKey, active);
    }
  }
}

export function checkRateLimit(options: RateLimitOptions): RateLimitResult {
  const { key, limit, windowMs } = options;
  const now = Date.now();
  const cutoff = now - windowMs;

  pruneStaleBuckets(now, Math.max(windowMs, 5 * 60_000));

  const existing = buckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= limit) {
    const oldest = active[0] ?? now;
    const retryAfterMs = Math.max(1_000, oldest + windowMs - now);
    buckets.set(key, active);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  active.push(now);
  buckets.set(key, active);

  return {
    allowed: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIpFromHeaders(headerStore: {
  get(name: string): string | null;
}): string {
  const forwarded = headerStore.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headerStore.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

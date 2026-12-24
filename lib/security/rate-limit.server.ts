import "server-only";
import { getRedisClient } from "@/lib/cache/redis.server";

/**
 * Fixed Window Rate Limiter.
 * - Redis khả dụng: INCR + PEXPIRE trên key `rl:{bucket}:{windowTs}` (shared across instances).
 * - Chưa cấu hình Redis: fallback In-Memory Map (single instance / dev).
 * - Fail-Open: Redis lỗi -> fallback in-memory, không chặn nhầm traffic.
 */

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number; // epoch ms
  retryAfterSeconds: number;
}

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, MemoryBucket>();
const MEMORY_MAX_KEYS = 10_000;

function memoryCheck(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  let bucket = memoryStore.get(key);

  if (!bucket || bucket.resetAt <= now) {
    if (memoryStore.size >= MEMORY_MAX_KEYS) {
      // Dọn các bucket đã hết hạn để tránh rò rỉ bộ nhớ
      for (const [k, b] of memoryStore) {
        if (b.resetAt <= now) memoryStore.delete(k);
      }
      if (memoryStore.size >= MEMORY_MAX_KEYS) memoryStore.clear();
    }
    bucket = { count: 0, resetAt: now + windowMs };
    memoryStore.set(key, bucket);
  }

  bucket.count += 1;
  const allowed = bucket.count <= limit;
  const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - bucket.count),
    resetAt: bucket.resetAt,
    retryAfterSeconds,
  };
}

async function redisCheck(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult | null> {
  const redis = getRedisClient();
  if (!redis) return null;

  const windowMs = windowSeconds * 1000;
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const redisKey = `rl:${key}:${windowStart}`;

  try {
    const count = await redis.incr(redisKey);
    if (count === 1) {
      await redis.pexpire(redisKey, windowMs + 1000); // +1s buffer chống lệch clock
    }

    const pttl = await redis.pttl(redisKey);
    const resetAt = pttl > 0 ? now + pttl : windowStart + windowMs;
    const allowed = count <= limit;

    return {
      allowed,
      limit,
      remaining: Math.max(0, limit - count),
      resetAt,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - now) / 1000)),
    };
  } catch (err) {
    console.warn("[RateLimit] Redis error, fallback in-memory:", err);
    return null;
  }
}

/**
 * Kiểm tra rate limit cho 1 định danh (IP, userId, ...).
 * @param key    Định danh duy nhất, vd: `chat:ip:1.2.3.4`
 * @param limit  Số request tối đa trong window
 * @param windowSeconds Độ dài window (giây)
 */
export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const fromRedis = await redisCheck(key, limit, windowSeconds);
  if (fromRedis) return fromRedis;
  return memoryCheck(key, limit, windowSeconds);
}

/** Trích IP client từ request (hỗ trợ proxy Vercup/Cloudflare). */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("cf-connecting-ip") ||
    "unknown"
  );
}

/**
 * Gắn rate-limit headers vào response thành công.
 */
export function withRateLimitHeaders(
  headers: Headers,
  result: RateLimitResult
): void {
  headers.set("X-RateLimit-Limit", String(result.limit));
  headers.set("X-RateLimit-Remaining", String(result.remaining));
  headers.set("X-RateLimit-Reset", String(Math.ceil(result.resetAt / 1000)));
}

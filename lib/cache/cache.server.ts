import "server-only";
import { revalidatePath } from "next/cache";
import { getRedisClient, type CacheRedis } from "./redis.server";

/**
 * Cache-Aside với Versioned Tag Invalidation.
 * - Mỗi tag (products, categories, banners, coupons) có 1 version key trong Redis.
 * - Cache key = prefix + tag-version + custom key -> invalidate chỉ cần INCR version (O(1)).
 * - Fail-Open: Redis lỗi hoặc chưa cấu hình -> gọi thẳng fetcher, không cache.
 */

export type CacheTag = "products" | "categories" | "banners" | "coupons";

const KEY_PREFIX = "luxe:cache:";
const VERSION_PREFIX = "luxe:ver:";
const VERSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 ngày
const DEFAULT_TTL_SECONDS = 60 * 5; // 5 phút

const versionKey = (tag: CacheTag) => `${VERSION_PREFIX}${tag}`;
const cacheKey = (tag: CacheTag, version: number, key: string) =>
  `${KEY_PREFIX}${tag}:v${version}:${key}`;

async function safeGet(redis: CacheRedis, key: string): Promise<string | null> {
  try {
    return await redis.get(key);
  } catch (err) {
    console.warn("[Cache] Redis GET failed, fail-open:", err);
    return null;
  }
}

async function getTagVersion(redis: CacheRedis | null, tag: CacheTag): Promise<number> {
  if (!redis) return 0;
  try {
    const raw = await redis.get(versionKey(tag));
    const v = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export interface CacheMeta {
  hit: boolean;
  latencyMs: number;
  driver: "redis" | "memory" | "none";
}

export interface WithCacheOptions {
  tags: CacheTag[];
  ttlSeconds?: number;
  /** Gắn version của tag đầu tiên vào key (mặc định true) */
  versioned?: boolean;
}

/**
 * Cache-Aside: đọc Redis trước, MISS thì gọi fetcher và ghi lại.
 * Trả về { data, meta } — meta.hit cho biết HIT/MISS.
 */
export async function withCacheWithMeta<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: WithCacheOptions
): Promise<{ data: T; meta: CacheMeta }> {
  const start = Date.now();
  const ttl = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const primaryTag = options.tags[0];

  // Trong lúc `next build` prerender static, bỏ qua Redis: fetch nội bộ của
  // Upstash REST bị Next.js coi là "no-store fetch" -> DynamicServerError.
  // Fetcher (Supabase) vẫn chạy bình thường; runtime mới dùng cache.
  if (process.env.NEXT_PHASE === "phase-production-build") {
    const data = await fetcher();
    return { data, meta: { hit: false, latencyMs: Date.now() - start, driver: "none" } };
  }

  const redis = getRedisClient();

  if (redis && primaryTag) {
    try {
      const version = options.versioned === false ? 0 : await getTagVersion(redis, primaryTag);
      const fullKey = cacheKey(primaryTag, version, key);
      const cachedRaw = await safeGet(redis, fullKey);

      if (cachedRaw !== null) {
        return {
          data: JSON.parse(cachedRaw) as T,
          meta: { hit: true, latencyMs: Date.now() - start, driver: "redis" },
        };
      }

      const data = await fetcher();
      try {
        await redis.setEx(fullKey, JSON.stringify(data), ttl);
      } catch (err) {
        console.warn("[Cache] Redis SET failed:", err);
      }
      return { data, meta: { hit: false, latencyMs: Date.now() - start, driver: "redis" } };
    } catch (err) {
      console.warn("[Cache] Redis error, fail-open to fetcher:", err);
    }
  }

  const data = await fetcher();
  return { data, meta: { hit: false, latencyMs: Date.now() - start, driver: "none" } };
}

/**
 * Bản đơn giản của withCacheWithMeta — chỉ trả về data.
 */
export async function withCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: WithCacheOptions
): Promise<T> {
  const { data } = await withCacheWithMeta(key, fetcher, options);
  return data;
}

/**
 * Invalidate các tag: INCR version key (O(1), không dùng KEYS *) + revalidatePath storefront.
 */
export async function invalidateCacheTags(tags: CacheTag[]): Promise<{ invalidated: CacheTag[] }> {
  const redis = getRedisClient();
  if (redis) {
    for (const tag of tags) {
      try {
        await redis.incr(versionKey(tag));
        await redis.pexpire(versionKey(tag), VERSION_TTL_SECONDS * 1000);
      } catch (err) {
        console.warn(`[Cache] Failed to invalidate tag "${tag}":`, err);
      }
    }
  }

  // Revalidate Next.js Router Cache / Full Route Cache cho các trang public
  try {
    revalidatePath("/");
    revalidatePath("/products");
    revalidatePath("/product/[id]", "page");
    revalidatePath("/checkout");
  } catch (err) {
    // revalidatePath có thể throw ngoài request context (vd: test, worker) — bỏ qua an toàn
    console.warn("[Cache] revalidatePath skipped:", err);
  }

  return { invalidated: tags };
}

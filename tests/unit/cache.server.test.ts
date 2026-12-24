import { describe, it, expect, vi, beforeEach } from "vitest";
import type { CacheRedis } from "@/lib/cache/redis.server";

// Mock Redis client in-memory để test Cache-Aside mà không cần Redis thật
let mockClient: CacheRedis | null = null;
const store = new Map<string, string>();

function createFakeRedis(): CacheRedis {
  return {
    driver: "tcp",
    get: async (key) => store.get(key) ?? null,
    setEx: async (key, value) => {
      store.set(key, value);
    },
    incr: async (key) => {
      const next = parseInt(store.get(key) ?? "0", 10) + 1;
      store.set(key, String(next));
      return next;
    },
    pexpire: async () => {},
    pttl: async () => 60_000,
    ping: async () => "PONG",
  };
}

vi.mock("@/lib/cache/redis.server", () => ({
  getRedisClient: () => mockClient,
}));

import { withCache, withCacheWithMeta, invalidateCacheTags } from "@/lib/cache/cache.server";

beforeEach(() => {
  store.clear();
  mockClient = createFakeRedis();
});

describe("cache.server — Cache-Aside HIT/MISS", () => {
  it("MISS lần đầu -> gọi fetcher, HIT lần sau -> không gọi lại", async () => {
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return { hello: "world", n: calls };
    };

    const first = await withCacheWithMeta("test:key", fetcher, { tags: ["products"] });
    expect(first.meta.hit).toBe(false);
    expect(first.data.n).toBe(1);

    const second = await withCacheWithMeta("test:key", fetcher, { tags: ["products"] });
    expect(second.meta.hit).toBe(true);
    expect(second.data.n).toBe(1); // data từ cache, không phải fetcher mới
    expect(calls).toBe(1);
  });

  it("withCache trả về data trực tiếp", async () => {
    const data = await withCache("test:simple", async () => 42, { tags: ["banners"] });
    expect(data).toBe(42);
  });
});

describe("cache.server — invalidateCacheTags (versioned tag)", () => {
  it("invalidate làm tăng version -> entry cũ MISS", async () => {
    let calls = 0;
    const fetcher = async () => ++calls;

    await withCache("products:list", fetcher, { tags: ["products"] });
    await withCache("products:list", fetcher, { tags: ["products"] });
    expect(calls).toBe(1); // HIT

    await invalidateCacheTags(["products"]);

    const after = await withCacheWithMeta("products:list", fetcher, { tags: ["products"] });
    expect(after.meta.hit).toBe(false);
    expect(calls).toBe(2); // MISS -> fetcher chạy lại
  });

  it("invalidate tag A không ảnh hưởng tag B", async () => {
    let callsA = 0;
    let callsB = 0;
    const fetchA = async () => ++callsA;
    const fetchB = async () => ++callsB;

    await withCache("a", fetchA, { tags: ["products"] });
    await withCache("b", fetchB, { tags: ["banners"] });

    await invalidateCacheTags(["products"]);

    await withCache("a", fetchA, { tags: ["products"] }); // MISS -> callsA=2
    await withCache("b", fetchB, { tags: ["banners"] });   // vẫn HIT -> callsB=1
    expect(callsA).toBe(2);
    expect(callsB).toBe(1);
  });
});

describe("cache.server — Fail-Open khi Redis lỗi/chưa cấu hình", () => {
  it("getRedisClient() = null -> vẫn trả data từ fetcher", async () => {
    mockClient = null;
    const data = await withCache("nofallback", async () => "direct", { tags: ["coupons"] });
    expect(data).toBe("direct");
  });

  it("Redis GET throw -> fail-open gọi fetcher", async () => {
    mockClient = {
      ...createFakeRedis(),
      get: async () => {
        throw new Error("Redis down");
      },
    };
    const { data, meta } = await withCacheWithMeta("err", async () => "ok", {
      tags: ["products"],
    });
    expect(data).toBe("ok");
    // getTagVersion cũng throw -> bị catch -> version 0 -> safeGet throw -> null -> fetcher
    expect(meta.driver).toBe("redis");
  });
});

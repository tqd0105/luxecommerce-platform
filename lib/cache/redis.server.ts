import "server-only";
import Redis from "ioredis";
import { Redis as UpstashRedis } from "@upstash/redis";

/**
 * Dual-Mode Redis Adapter
 * - Docker/VPS: REDIS_URL (redis://...) -> ioredis TCP
 * - Vercel Serverless: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN -> @upstash/redis HTTP
 * - Chưa cấu hình: trả về null -> caller Fail-Open về Supabase/In-Memory
 */

export type RedisDriver = "tcp" | "rest";

export interface CacheRedis {
  driver: RedisDriver;
  get(key: string): Promise<string | null>;
  setEx(key: string, value: string, ttlSeconds: number): Promise<void>;
  incr(key: string): Promise<number>;
  pexpire(key: string, ttlMs: number): Promise<void>;
  pttl(key: string): Promise<number>;
  ping(): Promise<string>;
}

interface HealthResult {
  configured: boolean;
  healthy: boolean;
  latencyMs: number | null;
  driver: RedisDriver | null;
  error?: string;
}

let tcpClient: Redis | null = null;
let restClient: UpstashRedis | null = null;
let cached: CacheRedis | null | undefined;

function getTcpClient(): CacheRedis | null {
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!tcpClient) {
    tcpClient = new Redis(url, {
      maxRetriesPerRequest: 2,
      lazyConnect: true,
      // Giữ offline queue: command phát sinh trong lúc đang connect sẽ chờ
      // thay vì reject ngay (tránh health check/cache MISS giả lúc khởi động).
      enableOfflineQueue: true,
    });
    tcpClient.on("error", (err) => {
      console.warn("[Redis TCP] connection error:", err?.message);
    });
    // Khởi tạo kết nối ngay — lazyConnect chỉ trì hoãn tới command đầu tiên,
    // khiến command đó reject khi enableOfflineQueue=false.
    void tcpClient.connect().catch((err) => {
      console.warn("[Redis TCP] initial connect failed:", err?.message);
    });
  }
  return {
    driver: "tcp",
    get: async (key) => {
      const v = await tcpClient!.get(key);
      return v === null ? null : String(v);
    },
    setEx: async (key, value, ttlSeconds) => {
      await tcpClient!.set(key, value, "EX", ttlSeconds);
    },
    incr: async (key) => tcpClient!.incr(key),
    pexpire: async (key, ttlMs) => {
      await tcpClient!.pexpire(key, ttlMs);
    },
    pttl: async (key) => tcpClient!.pttl(key),
    ping: async () => tcpClient!.ping(),
  };
}

function getRestClient(): CacheRedis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  if (!restClient) {
    restClient = new UpstashRedis({ url, token });
  }
  return {
    driver: "rest",
    get: async (key) => {
      const v = await restClient!.get<string | number | null>(key);
      return v === null || v === undefined ? null : String(v);
    },
    setEx: async (key, value, ttlSeconds) => {
      await restClient!.set(key, value, { ex: ttlSeconds });
    },
    incr: async (key) => Number(await restClient!.incr(key)),
    pexpire: async (key, ttlMs) => {
      await restClient!.pexpire(key, Math.max(1, ttlMs));
    },
    pttl: async (key) => {
      const ttl = await restClient!.pttl(key);
      return typeof ttl === "number" ? ttl : -1;
    },
    ping: async () => {
      const res = await restClient!.ping();
      return typeof res === "string" ? res : "PONG";
    },
  };
}

/**
 * Lấy Redis client theo thứ tự ưu tiên: REDIS_URL (TCP) -> Upstash REST -> null.
 * Kết quả được cache trong process lifetime.
 */
export function getRedisClient(): CacheRedis | null {
  if (cached !== undefined) return cached;
  cached = getTcpClient() ?? getRestClient() ?? null;
  return cached;
}

/** Reset singleton — chỉ dùng cho testing. */
export function __resetRedisClientForTests() {
  cached = undefined;
  tcpClient = null;
  restClient = null;
}

/**
 * Kiểm tra sức khỏe kết nối Redis (dùng cho /api/health).
 */
export async function checkRedisHealth(): Promise<HealthResult> {
  const client = getRedisClient();
  if (!client) {
    return { configured: false, healthy: false, latencyMs: null, driver: null };
  }
  const start = Date.now();
  try {
    const pong = await client.ping();
    const latencyMs = Date.now() - start;
    return {
      configured: true,
      healthy: pong === "PONG" || pong === "OK" || pong.length > 0,
      latencyMs,
      driver: client.driver,
    };
  } catch (err: any) {
    return {
      configured: true,
      healthy: false,
      latencyMs: Date.now() - start,
      driver: client.driver,
      error: err?.message || "Redis ping failed",
    };
  }
}

import { describe, it, expect } from "vitest";
import { checkRateLimit } from "@/lib/security/rate-limit.server";

describe("rate-limit.server — Fixed Window (In-Memory fallback)", () => {
  it("cho phép request trong giới hạn, chặn khi vượt ngưỡng", async () => {
    const key = `test:rl:${Date.now()}:${Math.random()}`;
    const limit = 5;
    const window = 60;

    for (let i = 0; i < limit; i++) {
      const r = await checkRateLimit(key, limit, window);
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(limit - i - 1);
    }

    const blocked = await checkRateLimit(key, limit, window);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.resetAt).toBeGreaterThan(Date.now());
  });

  it("key khác nhau đếm độc lập", async () => {
    const base = `test:rl2:${Date.now()}`;
    await checkRateLimit(`${base}:a`, 1, 60);
    const blockedA = await checkRateLimit(`${base}:a`, 1, 60);
    const okB = await checkRateLimit(`${base}:b`, 1, 60);

    expect(blockedA.allowed).toBe(false);
    expect(okB.allowed).toBe(true);
  });
});

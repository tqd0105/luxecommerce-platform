import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { POST } from "@/app/api/cache/invalidate/route";

function makeRequest(headers: Record<string, string> = {}, body?: unknown) {
  return new Request("http://localhost/api/cache/invalidate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("POST /api/cache/invalidate — authorization", () => {
  const ORIGINAL_SECRET = process.env.CACHE_INVALIDATE_SECRET;

  beforeEach(() => {
    process.env.CACHE_INVALIDATE_SECRET = "test-secret-123";
  });

  afterEach(() => {
    if (ORIGINAL_SECRET === undefined) delete process.env.CACHE_INVALIDATE_SECRET;
    else process.env.CACHE_INVALIDATE_SECRET = ORIGINAL_SECRET;
  });

  it("từ chối request không có auth -> 401", async () => {
    const res = await POST(makeRequest({}, { tags: ["products"] }));
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json.success).toBe(false);
  });

  it("từ chối sai x-cache-secret -> 403", async () => {
    const res = await POST(
      makeRequest({ "x-cache-secret": "wrong-secret" }, { tags: ["products"] })
    );
    expect(res.status).toBe(403);
  });

  it("cho phép x-cache-secret hợp lệ -> 200 và invalidate tags", async () => {
    const res = await POST(
      makeRequest({ "x-cache-secret": "test-secret-123" }, { tags: ["products", "banners"] })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.invalidated).toEqual(["products", "banners"]);
  });

  it("body rỗng -> invalidate tất cả tags hợp lệ", async () => {
    const res = await POST(makeRequest({ "x-cache-secret": "test-secret-123" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.invalidated).toContain("products");
    expect(json.invalidated).toContain("categories");
    expect(json.invalidated).toContain("banners");
    expect(json.invalidated).toContain("coupons");
  });

  it("tags không hợp lệ bị lọc bỏ", async () => {
    const res = await POST(
      makeRequest({ "x-cache-secret": "test-secret-123" }, { tags: ["products", "hack"] })
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.invalidated).toEqual(["products"]);
  });
});

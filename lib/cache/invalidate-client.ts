import { supabase } from "@/lib/supabase/client";
import type { CacheTag } from "@/lib/cache/cache.server";

/**
 * Client-safe trigger: gọi POST /api/cache/invalidate để tăng version tag trên Redis
 * và revalidate Next.js Router Cache. Dùng được cả trong Server Components lẫn Client Components.
 * Fail-silent: lỗi cache không được phép làm hỏng flow admin.
 */
export async function triggerCacheInvalidation(tags: CacheTag[]): Promise<void> {
  if (!Array.isArray(tags) || tags.length === 0) return;

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    // Gắn JWT hiện tại (nếu có session) để route xác thực admin/staff
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (token) headers["Authorization"] = `Bearer ${token}`;
    } catch {
      // Không có session -> route sẽ fallback sang x-cache-secret hoặc từ chối
    }

    await fetch("/api/cache/invalidate", {
      method: "POST",
      headers,
      body: JSON.stringify({ tags }),
      cache: "no-store",
    });
  } catch (err) {
    console.warn("[Cache] triggerCacheInvalidation failed:", err);
  }
}

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { invalidateCacheTags, type CacheTag } from "@/lib/cache/cache.server";

const VALID_TAGS: CacheTag[] = ["products", "categories", "banners", "coupons"];

/**
 * POST /api/cache/invalidate
 * Xác thực: header `x-cache-secret` === CACHE_INVALIDATE_SECRET
 * hoặc Bearer JWT của user có role admin/staff.
 * Body: { "tags": ["products", "categories", ...] } — bỏ trống = invalidate tất cả.
 */
export async function POST(req: Request) {
  try {
    // 1. Auth bằng shared secret (server-to-server / CI)
    const secret = req.headers.get("x-cache-secret");
    const expectedSecret = process.env.CACHE_INVALIDATE_SECRET;
    const secretOk = !!expectedSecret && secret === expectedSecret;

    let authorized = secretOk;

    // 2. Auth bằng Bearer JWT -> check role admin/staff
    if (!authorized) {
      const authHeader = req.headers.get("authorization");
      const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
      if (token) {
        const { data: userData, error: userError } =
          await supabaseAdmin.auth.getUser(token);
        const userId = userData?.user?.id;
        if (!userError && userId) {
          const { data: profile } = await supabaseAdmin
            .from("profiles")
            .select("role_id, roles(name)")
            .eq("id", userId)
            .single();
          const roleName = (profile as any)?.roles?.name;
          if (roleName === "admin" || roleName === "staff") {
            authorized = true;
          }
        }
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: secret || req.headers.get("authorization") ? 403 : 401 }
      );
    }

    // 3. Parse & validate tags
    let tags: CacheTag[] = [...VALID_TAGS];
    try {
      const body = await req.json();
      if (Array.isArray(body?.tags)) {
        const requested = body.tags.filter((t: unknown): t is CacheTag =>
          VALID_TAGS.includes(t as CacheTag)
        );
        if (requested.length > 0) tags = requested;
      }
    } catch {
      // Body rỗng/không hợp lệ -> invalidate tất cả
    }

    const result = await invalidateCacheTags(tags);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    console.error("❌ [API cache/invalidate] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

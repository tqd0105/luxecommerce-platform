import { getPromoBanners } from "@/lib/services/banner.service";
import { getAllCategories } from "@/lib/services/category.service";
import {
  getProduct,
  getProductById,
  getRelatedProducts,
  getFlashSaleProducts,
  getNewArrivals,
  getDistinctBrands,
} from "@/lib/services/product.service";
import { supabase } from "@/lib/supabase/client";
import { withCache, type CacheTag } from "@/lib/cache/cache.server";

/**
 * Storefront Catalog Caching Layer.
 * Bọc các truy vấn Supabase public bằng Cache-Aside (Redis) + tag versioning.
 * Khi admin thay đổi dữ liệu -> triggerCacheInvalidation(tags) -> version tăng -> cache MISS tự động.
 */

const STOREFRONT_TTL = 60 * 5; // 5 phút

// ---- Banners (Hero) ----
export async function getCachedPromoBanners() {
  return withCache("banners:active", () => getPromoBanners(), {
    tags: ["banners"],
    ttlSeconds: STOREFRONT_TTL,
  });
}

// ---- Categories + product collage images ----
export async function getCachedCategoriesSection() {
  return withCache(
    "categories:section",
    async () => {
      const [{ data: categories }, { data: products }] = await Promise.all([
        getAllCategories(),
        supabase
          .from("products")
          .select("id, name, image_url, category_id")
          .not("image_url", "is", null)
          .order("created_at", { ascending: false }),
      ]);
      return { categories: categories ?? [], products: products ?? [] };
    },
    { tags: ["categories", "products"], ttlSeconds: STOREFRONT_TTL }
  );
}

// ---- Flash Sale ----
export async function getCachedFlashSaleProducts(limit = 4) {
  return withCache(`flashsale:${limit}`, () => getFlashSaleProducts(limit), {
    tags: ["products"],
    ttlSeconds: 60, // Flash sale đổi nhanh — TTL ngắn
  });
}

// ---- New Arrivals ----
export async function getCachedNewArrivals(limit = 8) {
  return withCache(`newarrivals:${limit}`, () => getNewArrivals(limit), {
    tags: ["products"],
    ttlSeconds: STOREFRONT_TTL,
  });
}

// ---- Product listing (trang /products) ----
export interface StorefrontProductQuery {
  search?: string;
  page?: number;
  pageSize?: number;
  category_ids?: string[];
  brands?: string[];
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
  /** Chỉ lấy các cột cần cho ProductCard — giảm payload (từ remote merge) */
  slim?: boolean;
}

export async function getCachedProducts(query: StorefrontProductQuery = {}) {
  const key = `products:list:${JSON.stringify({
    s: query.search ?? null,
    p: query.page ?? 1,
    ps: query.pageSize ?? 12,
    c: query.category_ids ?? [],
    b: query.brands ?? [],
    min: query.minPrice ?? null,
    max: query.maxPrice ?? null,
    sort: query.sort ?? null,
    slim: query.slim ?? false,
  })}`;
  return withCache(
    key,
    () =>
      getProduct(query.search, query.page ?? 1, query.pageSize ?? 12, {
        category_ids: query.category_ids,
        brands: query.brands,
        minPrice: query.minPrice,
        maxPrice: query.maxPrice,
        sort: query.sort,
        slim: query.slim,
      }),
    { tags: ["products"], ttlSeconds: STOREFRONT_TTL }
  );
}

export async function getCachedCategories() {
  return withCache("categories:all", () => getAllCategories(), {
    tags: ["categories"],
    ttlSeconds: STOREFRONT_TTL,
  });
}

export async function getCachedDistinctBrands() {
  return withCache("products:brands", () => getDistinctBrands(), {
    tags: ["products"],
    ttlSeconds: STOREFRONT_TTL,
  });
}

// ---- Product detail ----
export async function getCachedProductById(id: string) {
  return withCache(`product:${id}`, () => getProductById(id), {
    tags: ["products"],
    ttlSeconds: STOREFRONT_TTL,
  });
}

export async function getCachedRelatedProducts(
  categoryId: string | null,
  excludeProductId: string,
  limit = 4
) {
  if (!categoryId) return { data: [], error: null };
  return withCache(
    `product:related:${categoryId}:${excludeProductId}:${limit}`,
    () => getRelatedProducts(categoryId, excludeProductId, limit),
    { tags: ["products"], ttlSeconds: STOREFRONT_TTL }
  );
}

export type { CacheTag };

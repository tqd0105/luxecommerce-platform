import { HeroBanner } from "@/components/storefront/hero-banner";
import { FlashSale } from "@/components/storefront/flash-sale";
import { CategoriesSection } from "@/components/storefront/categories-section";
import { NewArrivals } from "@/components/storefront/new-arrivals";

// Bật ISR cache 60 giây trên Edge/CDN để giảm TTFB mà không gây Layout Shift (CLS) từ Skeleton streaming
export const revalidate = 60;

export default function StorefrontHomePage() {
  return (
    <>
      <HeroBanner />
      <CategoriesSection />
      <FlashSale />
      <NewArrivals />
    </>
  );
}

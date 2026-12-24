import { SiteHeader } from "@/components/storefront/site-header";
import { SiteFooter } from "@/components/storefront/site-footer";
import { DeferredStorefrontOverlays } from "@/components/storefront/deferred-storefront-overlays";
import { ReferralTracker } from "@/components/storefront/referral-tracker";

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground font-sans selection:bg-primary selection:text-primary-foreground">
      <ReferralTracker />
      <SiteHeader />
      <main className="flex-1 min-h-screen">
        {children}
      </main>
      <SiteFooter />
      <DeferredStorefrontOverlays />
    </div>
  );
}


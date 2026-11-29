import { Prompt } from "next/font/google";
import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/components/providers/auth-provider";
import { Toaster } from "@/components/ui/sonner";
import NextTopLoader from "nextjs-toploader";
import Providers from "@/components/providers";

const prompt = Prompt({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800", "900"],
  display: "optional",
  variable: "--font-prompt",
});

export const metadata: Metadata = {
  title: "LuxeCommerce - Mua sắm hàng hiệu",
  description: "Trải nghiệm mua sắm đẳng cấp với những sản phẩm được tuyển chọn kỹ lưỡng.",
  icons: {
    icon: "/icons/luxecommerce.png?v=2",
  },
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={prompt.variable} suppressHydrationWarning>
      <body className={prompt.className}>
        <NextTopLoader
          color="#ff00ffff"
          initialPosition={0.7}
          crawlSpeed={200}
          height={4}
          crawl={true}
          showSpinner={false}
          easing="ease"
          speed={300}
          shadow="0 0 10px #18181b,0 0 5px #18181b"
        />
        <Providers>
          <AuthProvider>
            {children}
            <Toaster position="top-center" richColors />
          </AuthProvider>
        </Providers>
      </body>
    </html>
  );
}

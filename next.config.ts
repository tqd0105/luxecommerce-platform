import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Chỉ bật standalone output khi build Docker (DOCKER_BUILD=true) — không ảnh hưởng Vercel
  output: process.env.DOCKER_BUILD === "true" ? "standalone" : undefined,
  images: {
    formats: ["image/webp"],
    qualities: [75, 80, 85],
    minimumCacheTTL: 2592000,
    dangerouslyAllowSVG: true,
    contentDispositionType: "attachment",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**"
      },
      {
        protocol: "http",
        hostname: "**"
      }
    ]
  }
};

export default nextConfig;

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Chỉ bật standalone output khi build Docker (DOCKER_BUILD=true) — không ảnh hưởng Vercel
  output: process.env.DOCKER_BUILD === "true" ? "standalone" : undefined,
  images: {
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

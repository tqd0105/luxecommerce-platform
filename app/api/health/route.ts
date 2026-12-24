import { NextResponse } from "next/server";
import { checkRedisHealth } from "@/lib/cache/redis.server";

/**
 * GET /api/health
 * Healthcheck cho Docker HEALTHCHECK, monitoring và load balancer.
 * - redis.configured=false -> Fail-Open mode (Vercel/Serverless không Redis) vẫn healthy.
 * - redis.configured=true nhưng ping fail -> degraded (503).
 */
export async function GET() {
  const redis = await checkRedisHealth();
  const healthy = !redis.configured || redis.healthy;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      redis,
    },
    { status: healthy ? 200 : 503 }
  );
}

import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit.server";
import { enqueueEmailJob } from "@/lib/queue/email.queue";
import type { OrderConfirmationData } from "@/lib/email/templates";

export async function POST(req: Request) {
  try {
    // Rate limit: 10 req / 60s / IP
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`email:order-confirmation:${ip}`, 10, 60);
    if (!rl.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests. Vui lòng thử lại sau.", retryAfter: rl.retryAfterSeconds },
        {
          status: 429,
          headers: {
            "X-RateLimit-Limit": String(rl.limit),
            "X-RateLimit-Remaining": String(rl.remaining),
            "Retry-After": String(rl.retryAfterSeconds),
          },
        }
      );
    }

    const body = await req.json();
    const { to, ...orderData }: { to: string } & OrderConfirmationData = body;

    if (!to || !orderData.orderId) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (to, orderId)" },
        { status: 400 }
      );
    }

    // Dual-Mode: BullMQ (Docker) hoặc next/server after() (Serverless) -> trả 202 ngay
    const result = await enqueueEmailJob({
      type: "order-confirmation",
      to,
      order: orderData,
    });

    return NextResponse.json(
      { success: true, queued: true, mode: result.mode, jobId: result.jobId },
      { status: 202 }
    );
  } catch (error: any) {
    console.error("❌ [API order-confirmation] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

import "server-only";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { after } from "next/server";
import {
  processEmailJob,
  EMAIL_QUEUE_NAME,
  type EmailJob,
  type EmailJobData,
} from "./email-handlers.server";

export { EMAIL_QUEUE_NAME };

/**
 * Dual-Mode Email Queue Dispatcher
 * - REDIS_URL tồn tại (Docker/VPS): đẩy job vào BullMQ `luxe-email-queue`,
 *   worker độc lập (scripts/worker.ts) xử lý với retry 3 lần + exponential backoff.
 * - Không có REDIS_URL (Vercel Serverless): chạy processEmailJob trong next/server `after()`
 *   để trả response 202 ngay và xử lý nền sau khi response kết thúc.
 */

let queueInstance: Queue | null = null;
let connectionInstance: IORedis | null = null;

function getBullMQQueue(): Queue | null {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return null;

  if (!queueInstance) {
    connectionInstance = new IORedis(redisUrl, {
      maxRetriesPerRequest: null, // Bắt buộc cho BullMQ
      enableOfflineQueue: false,
    });
    connectionInstance.on("error", (err) => {
      console.warn("[EmailQueue] Redis connection error:", err?.message);
    });
    queueInstance = new Queue(EMAIL_QUEUE_NAME, { connection: connectionInstance });
  }
  return queueInstance;
}

export interface EnqueueResult {
  mode: "bullmq" | "after";
  jobId?: string;
}

/**
 * Đẩy email job vào hàng đợi. Trả về mode đã dùng để route log/response.
 */
export async function enqueueEmailJob(data: EmailJobData): Promise<EnqueueResult> {
  const queue = getBullMQQueue();

  if (queue) {
    const job: EmailJob = { name: data.type, data };
    const added = await queue.add(data.type, data, {
      attempts: 3,
      backoff: { type: "exponential", delay: 2000 },
      removeOnComplete: 200,
      removeOnFail: 1000,
    });
    return { mode: "bullmq", jobId: added.id };
  }

  // Serverless fallback: next/server after() — chạy nền sau khi trả response
  after(async () => {
    try {
      await processEmailJob({ name: data.type, data });
    } catch (err) {
      console.error(`❌ [EmailQueue] after() job "${data.type}" failed:`, err);
    }
  });

  return { mode: "after" };
}

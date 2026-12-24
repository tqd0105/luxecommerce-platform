/**
 * BullMQ Worker độc lập cho hàng đợi email (Docker/VPS mode).
 * Chạy: pnpm worker  (tsx scripts/worker.ts)
 * Yêu cầu: REDIS_URL phải được cấu hình.
 */
import { Worker, type Job } from "bullmq";
import IORedis from "ioredis";
import {
  processEmailJob,
  EMAIL_QUEUE_NAME,
  type EmailJob,
  type EmailJobData,
} from "../lib/queue/email-handlers.server";

const REDIS_URL = process.env.REDIS_URL;
if (!REDIS_URL) {
  console.error("❌ [Worker] REDIS_URL chưa được cấu hình. Worker chỉ chạy ở môi trường Docker/VPS.");
  process.exit(1);
}

const connection = new IORedis(REDIS_URL, {
  maxRetriesPerRequest: null,
  enableOfflineQueue: false,
});

connection.on("error", (err) => {
  console.error("❌ [Worker] Redis connection error:", err?.message);
});

const worker = new Worker<EmailJobData>(
  EMAIL_QUEUE_NAME,
  async (job: Job<EmailJobData>) => {
    const emailJob: EmailJob = { name: job.name, data: job.data };
    return processEmailJob(emailJob);
  },
  {
    connection,
    concurrency: 3,
  }
);

worker.on("completed", (job) => {
  console.log(`✅ [Worker] Job ${job.id} (${job.name}) completed`);
});

worker.on("failed", (job, err) => {
  console.error(`❌ [Worker] Job ${job?.id} (${job?.name}) failed:`, err?.message);
});

worker.on("error", (err) => {
  console.error("❌ [Worker] Worker error:", err);
});

console.log(`🚀 [Worker] LuxeCommerce email worker started (queue: ${EMAIL_QUEUE_NAME}, concurrency: 3)`);

// Graceful shutdown
async function shutdown(signal: string) {
  console.log(`🛑 [Worker] Received ${signal}, shutting down gracefully...`);
  try {
    await worker.close();
    await connection.quit();
    console.log("👋 [Worker] Shutdown complete.");
    process.exit(0);
  } catch (err) {
    console.error("❌ [Worker] Error during shutdown:", err);
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

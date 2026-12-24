import { sendEmail, sendBulkEmail } from "@/lib/email/nodemailer";
import {
  generateOrderConfirmationHtml,
  generateOrderConfirmationText,
  generateOrderDeliveredHtml,
  generateOrderDeliveredText,
  type OrderConfirmationData,
  type OrderDeliveredData,
} from "@/lib/email/templates";
import { generateEmailHtml, type EmailType } from "@/lib/utils/email-templates";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Shared Email Job Processor — chạy trong BullMQ Worker (Docker/VPS)
 * hoặc trong next/server `after()` (Vercel Serverless).
 * LƯU Ý: KHÔNG được thêm `import "server-only"` vào file này vì
 * scripts/worker.ts (tsx/Node thuần) cũng import module này.
 */

export const EMAIL_QUEUE_NAME = "luxe-email-queue";

export type EmailJobData =
  | {
      type: "order-confirmation";
      to: string;
      order: OrderConfirmationData;
    }
  | {
      type: "order-delivered";
      to: string;
      order: OrderDeliveredData;
    }
  | {
      type: "bulk-campaign";
      mode: "all" | "selected";
      subject: string;
      message: string;
      link?: string;
      emailType?: EmailType;
      recipients: string[];
    };

export interface EmailJob {
  name: string;
  data: EmailJobData;
}

function shortOrderId(orderId: string): string {
  return orderId.split("-")[0].toUpperCase();
}

async function handleOrderConfirmation(to: string, order: OrderConfirmationData) {
  const html = generateOrderConfirmationHtml(order);
  const text = generateOrderConfirmationText(order);
  const subject = `Xác nhận đơn hàng #${shortOrderId(order.orderId)} - LuxeCommerce`;

  const result = await sendEmail({ to, subject, html, text });
  if (!result.success) {
    throw new Error(
      `order-confirmation email failed: ${typeof result.error === "string" ? result.error : "unknown"}`
    );
  }
  return { messageId: result.messageId };
}

async function handleOrderDelivered(to: string, order: OrderDeliveredData) {
  const html = generateOrderDeliveredHtml(order);
  const text = generateOrderDeliveredText(order);
  const subject = `Đơn hàng #${shortOrderId(order.orderId)} đã được giao thành công - LuxeCommerce`;

  const result = await sendEmail({ to, subject, html, text });
  if (!result.success) {
    throw new Error(
      `order-delivered email failed: ${typeof result.error === "string" ? result.error : "unknown"}`
    );
  }
  return { messageId: result.messageId };
}

async function handleBulkCampaign(data: Extract<EmailJobData, { type: "bulk-campaign" }>) {
  const emailType = data.emailType || "standard";
  const html = generateEmailHtml(emailType, data.subject, data.message, data.link?.trim() || undefined);
  const text = [data.subject, "", data.message, data.link?.trim() ? `Link: ${data.link.trim()}` : null]
    .filter(Boolean)
    .join("\n");

  const result = await sendBulkEmail({
    subject: data.subject,
    html,
    text,
    recipients: data.recipients,
  });

  // Ghi log chiến dịch vào email_send_logs + email_send_log_results
  const resultRows = result.results ?? [];
  const { data: logData, error: logError } = await supabaseAdmin
    .from("email_send_logs")
    .insert({
      mode: data.mode,
      subject: data.subject,
      message: data.message,
      link: data.link?.trim() || null,
      recipients_total: data.recipients.length,
      success_count: result.successCount,
      failure_count: result.failureCount,
      email_type: emailType,
    })
    .select("id")
    .single();

  if (!logError && logData?.id && resultRows.length > 0) {
    await supabaseAdmin.from("email_send_log_results").insert(
      resultRows.map((r) => ({
        log_id: logData.id,
        to_email: r.to,
        success: r.success,
        error: r.error || null,
      }))
    );
  }

  return {
    successCount: result.successCount,
    failureCount: result.failureCount,
    logId: logData?.id ?? null,
  };
}

/**
 * Xử lý 1 email job. Throw error để BullMQ retry (tối đa 3 lần, exponential backoff).
 */
export async function processEmailJob(job: EmailJob): Promise<unknown> {
  const { name, data } = job;
  console.log(`📨 [Email Worker] Processing job "${name}"`);

  switch (data.type) {
    case "order-confirmation":
      return handleOrderConfirmation(data.to, data.order);
    case "order-delivered":
      return handleOrderDelivered(data.to, data.order);
    case "bulk-campaign":
      return handleBulkCampaign(data);
    default:
      throw new Error(`Unknown email job type: ${(data as EmailJobData).type}`);
  }
}

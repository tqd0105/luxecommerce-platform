import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit.server";
import { enqueueEmailJob } from "@/lib/queue/email.queue";
import type { EmailType } from "@/lib/utils/email-templates";

interface BulkEmailRequest {
  mode: "all" | "selected";
  subject: string;
  message: string;
  link?: string;
  recipients?: string[];
  emailType?: EmailType;
}

type EmailLogRow = {
  id: string;
  created_at: string;
  mode: "all" | "selected";
  subject: string;
  message: string;
  link: string | null;
  recipients_total: number;
  success_count: number;
  failure_count: number;
  email_type: string;
  email_send_log_results?: Array<{
    to_email: string;
    success: boolean;
    error: string | null;
  }>;
};

function mapHistoryRows(rows: EmailLogRow[]) {
  return rows.map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    mode: row.mode,
    subject: row.subject,
    message: row.message,
    link: row.link || undefined,
    emailType: row.email_type,
    recipientsTotal: row.recipients_total,
    successCount: row.success_count,
    failureCount: row.failure_count,
    results: (row.email_send_log_results ?? []).map((result) => ({
      to: result.to_email,
      success: result.success,
      error: result.error || undefined
    }))
  }));
}

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from("email_send_logs")
      .select(
        "id, created_at, mode, subject, message, link, recipients_total, success_count, failure_count, email_type, email_send_log_results(to_email, success, error)"
      )
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      history: mapHistoryRows((data ?? []) as EmailLogRow[])
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}



export async function POST(req: Request) {
  try {
    // Rate limit: 5 req / 60s / IP
    const ip = getClientIp(req);
    const rl = await checkRateLimit(`email:bulk:${ip}`, 5, 60);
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

    const body: BulkEmailRequest = await req.json();
    const subject = body.subject?.trim();
    const message = body.message?.trim();

    if (!subject || !message) {
      return NextResponse.json(
        { success: false, error: "Missing required fields (subject, message)" },
        { status: 400 }
      );
    }

    let recipients: string[] = [];

    if (body.mode === "all") {
      const { data, error } = await supabaseAdmin
        .from("profiles")
        .select("email")
        .not("email", "is", null);

      if (error) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
      }

      recipients = (data ?? [])
        .map((item) => item.email)
        .filter((email): email is string => typeof email === "string" && email.trim().length > 0);
    } else {
      recipients = Array.isArray(body.recipients) ? body.recipients : [];
    }

    if (recipients.length === 0) {
      return NextResponse.json(
        { success: false, error: "No email recipients found" },
        { status: 400 }
      );
    }

    // Dual-Mode: BullMQ (Docker) hoặc next/server after() (Serverless) -> trả 202 ngay.
    // Việc gửi email + ghi email_send_logs/email_send_log_results do worker xử lý.
    const result = await enqueueEmailJob({
      type: "bulk-campaign",
      mode: body.mode,
      subject,
      message,
      link: body.link?.trim() || undefined,
      emailType: body.emailType,
      recipients,
    });

    return NextResponse.json(
      {
        success: true,
        queued: true,
        mode: result.mode,
        jobId: result.jobId,
        recipientsTotal: recipients.length,
      },
      { status: 202 }
    );
  } catch (error: any) {
    console.error("❌ [API bulk-email] Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}

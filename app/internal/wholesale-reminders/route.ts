import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendSms } from "@/lib/auth/sms";
import { env } from "@/lib/env";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";

export const dynamic = "force-dynamic";

function expectedToken(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  return url ? createHash("sha256").update(url).digest("hex") : null;
}

export async function POST(request: Request) {
  const expected = expectedToken();
  if (!expected) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const provided = Buffer.from(request.headers.get("x-tart-cron") ?? "");
  const expectedBuffer = Buffer.from(expected);
  if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) {
    return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 403 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const reminderUntil = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  const { data: invoices, error } = await supabase
    .from("orders")
    .select("id, order_number, customer_name, customer_phone, total, wholesale_due_at")
    .eq("is_wholesale", true)
    .eq("payment_status", "pending")
    .neq("status", "cancelled")
    .neq("status", "returned")
    .lte("wholesale_due_at", reminderUntil)
    .is("wholesale_reminder_sent_at", null)
    .limit(100);
  if (error) return NextResponse.json({ ok: false, message: "فاکتورهای سررسید نزدیک بارگذاری نشدند." }, { status: 503 });

  let sent = 0;
  let failed = 0;
  for (const invoice of invoices ?? []) {
    const claimedAt = new Date().toISOString();
    const { data: claimed } = await supabase
      .from("orders")
      .update({ wholesale_reminder_sent_at: claimedAt })
      .eq("id", invoice.id)
      .eq("payment_status", "pending")
      .is("wholesale_reminder_sent_at", null)
      .select("id")
      .maybeSingle();
    if (!claimed) continue;

    const dueDate = invoice.wholesale_due_at ? formatJalali(invoice.wholesale_due_at, true) : "به‌زودی";
    const message = `یادآوری نان تارت: سررسید فاکتور ${invoice.order_number} به مبلغ ${formatToman(invoice.total, false)} تومان ${dueDate} است. مشاهده و پرداخت: ${env.siteUrl}/account/wholesale`;
    const result = await sendSms(invoice.customer_phone, message, "wholesale_reminder");
    if (result.sent) {
      sent += 1;
    } else {
      failed += 1;
      await supabase.from("orders").update({ wholesale_reminder_sent_at: null }).eq("id", invoice.id).eq("wholesale_reminder_sent_at", claimedAt);
    }
  }

  return NextResponse.json({ ok: true, message: `پیامک یادآوری ارسال‌شده: ${sent}، ناموفق: ${failed}.` }, { headers: { "Cache-Control": "private, no-store" } });
}

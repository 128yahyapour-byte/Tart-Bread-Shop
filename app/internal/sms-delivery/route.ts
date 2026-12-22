import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { syncSmsDeliveryStatuses } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

function expectedToken(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  return url ? createHash("sha256").update(url).digest("hex") : null;
}

/**
 * استعلام خودکار ساعتی وضعیت تحویل پیامک‌ها؛ فقط از زمان‌بند خود سرور
 * (scripts/sms-delivery-scheduler.mjs) صدا زده می‌شود. توکن همان هش SHA-256
 * DATABASE_URL است و هیچ‌جا ذخیره یا نمایش داده نمی‌شود.
 */
export async function POST(request: Request) {
  const expected = expectedToken();
  if (!expected) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const provided = Buffer.from(request.headers.get("x-tart-cron") ?? "");
  const expectedBuffer = Buffer.from(expected);
  if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) {
    return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 403 });
  }

  const result = await syncSmsDeliveryStatuses();
  return NextResponse.json(result, {
    status: result.ok ? 200 : 503,
    headers: { "Cache-Control": "private, no-store" }
  });
}

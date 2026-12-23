import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runDailySubscriptionDrafts } from "@/lib/subscriptions";
import { tehranToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";

/**
 * مسیر داخلی ساخت پیش‌نویس‌های روز اشتراک نان (هفتگی و ماهانه)؛ فقط از خود سرور (زمان‌بند
 * scripts/subscription-scheduler.mjs) صدا زده می‌شود. توکن این مسیر هش SHA-256
 * همان DATABASE_URL است و هیچ‌جا ذخیره یا نمایش داده نمی‌شود.
 */
function expectedToken(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  if (!url) return null;
  return createHash("sha256").update(url).digest("hex");
}

export async function POST(request: Request) {
  const expected = expectedToken();
  if (!expected) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const provided = request.headers.get("x-tart-cron") ?? "";
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
    return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 403 });
  }

  const result = await runDailySubscriptionDrafts(tehranToday());
  return NextResponse.json(result, {
    status: result.ok ? 200 : 503,
    headers: { "Cache-Control": "private, no-store" }
  });
}

import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runAbandonedCartReminders } from "@/lib/abandoned-cart";

export const dynamic = "force-dynamic";

function expectedToken(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  return url ? createHash("sha256").update(url).digest("hex") : null;
}

/**
 * یادآوری سبد رهاشده: مشتری عضوی که اقلامی در سبد ذخیره‌شده دارد و شش ساعت
 * (قابل تنظیم) سفارشی ثبت نکرده، یک‌بار یادآوری می‌گیرد. با زمان‌بند داخلی
 * هر یک ساعت اجرا می‌شود.
 */
export async function POST(request: Request) {
  const expected = expectedToken();
  if (!expected) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const provided = Buffer.from(request.headers.get("x-tart-cron") ?? "");
  const expectedBuffer = Buffer.from(expected);
  if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) {
    return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 403 });
  }

  const result = await runAbandonedCartReminders();
  const status = result.ok ? 200 : 503;
  return NextResponse.json(result, { status, headers: { "Cache-Control": "private, no-store" } });
}

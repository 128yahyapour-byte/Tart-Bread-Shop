import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { syncSmsOptOuts } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

function expectedToken(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  return url ? createHash("sha256").update(url).digest("hex") : null;
}

/**
 * همگام‌سازی صندوق پیامک‌های دریافتی: «۱۱» یا «لغو11» شماره را از دریافت
 * پیامک انصراف می‌دهد و «۱۲» دوباره فعالش می‌کند. با زمان‌بند داخلی هر چند
 * دقیقه اجرا می‌شود و از پنل مدیریت هم می‌توان دستی اجرا کرد.
 */
export async function POST(request: Request) {
  const expected = expectedToken();
  if (!expected) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const provided = Buffer.from(request.headers.get("x-tart-cron") ?? "");
  const expectedBuffer = Buffer.from(expected);
  if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) {
    return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 403 });
  }

  const result = await syncSmsOptOuts();
  return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "private, no-store" } });
}

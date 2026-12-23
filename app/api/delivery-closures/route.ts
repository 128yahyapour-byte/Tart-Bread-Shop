import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isDeliveryDate } from "@/lib/delivery-slots";
import { deliveryClosureState } from "@/lib/delivery-closures";

export const dynamic = "force-dynamic";

const MAX_RANGE_DAYS = 70;

function dayNumber(date: string): number {
  return Math.round(new Date(`${date}T12:00:00Z`).getTime() / 86_400_000);
}

/**
 * روزهای تعطیلی نانوایی در یک بازهٔ تاریخ (برای تقویم انتخاب روز سفارش).
 * closedDates: روزی که هر دو روش تحویل (حضوری و پیک) در همهٔ بازه‌ها بسته است.
 * partialDates: روزی که بخشی از روش‌ها یا بازه‌ها بسته است ولی هنوز تحویل ممکن است.
 * این مسیر عمومی است چون صفحهٔ تسویه و پیگیری سفارش هم از آن می‌خواند.
 */
export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const from = search.get("from") ?? "";
  const to = search.get("to") ?? "";
  if (!isDeliveryDate(from) || !isDeliveryDate(to) || to < from) {
    return NextResponse.json({ ok: false, message: "بازهٔ تاریخ معتبر نیست." }, { status: 400 });
  }
  if (dayNumber(to) - dayNumber(from) > MAX_RANGE_DAYS) {
    return NextResponse.json({ ok: false, message: "بازهٔ تاریخ بیش از حد بزرگ است." }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  }

  const { data, error } = await supabase
    .from("delivery_blackouts")
    .select("delivery_date, delivery_method, closed_slots")
    .gte("delivery_date", from)
    .lte("delivery_date", to);
  if (error) {
    return NextResponse.json({ ok: false, message: "خواندن روزهای تعطیل انجام نشد." }, { status: 503 });
  }

  const { closedDates, partialDates } = deliveryClosureState(data ?? []);
  return NextResponse.json(
    { ok: true, closedDates, partialDates },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

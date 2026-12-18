import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { isFlourDate, loadFlourData } from "@/lib/flour";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  date: z.string().refine(isFlourDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  supplierName: z.string().trim().min(2, "نام تأمین‌کننده را وارد کنید.").max(255, "نام تأمین‌کننده طولانی است."),
  sackCount: z.number({ invalid_type_error: "تعداد کیسه‌ها باید عدد صحیح باشد.", required_error: "تعداد کیسه‌ها را وارد کنید." }).int("تعداد کیسه‌ها باید عدد صحیح باشد.").min(1, "تعداد کیسه‌ها باید دست‌کم ۱ باشد.").max(100000, "تعداد کیسه‌ها بیش از حد مجاز است."),
  weightPerSack: z.number({ invalid_type_error: "وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد.", required_error: "وزن هر کیسه را وارد کنید." }).finite("وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد.").gt(0, "وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد.").max(100000, "وزن هر کیسه بیش از حد مجاز است."),
  lotNumber: z.string().trim().min(1, "شمارهٔ لات را وارد کنید.").max(100, "شمارهٔ لات طولانی است."),
  note: z.string().trim().max(500, "یادداشت طولانی است.").optional().or(z.literal(""))
});

/** تحویل‌های آرد یک روز تهران */
export async function GET(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isFlourDate(date)) {
    return NextResponse.json(
      { ok: false, message: "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید." },
      { status: 400 }
    );
  }

  try {
    const data = await loadFlourData(supabase, date);
    return NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن تحویل‌های آرد این روز انجام نشد." },
      { status: 503 }
    );
  }
}

/** ثبت یک تحویل آرد تازه */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;
  const weightPerSack = Math.round(input.weightPerSack * 100) / 100;
  const totalWeight = Math.round(input.sackCount * weightPerSack * 100) / 100;

  const { data: delivery, error } = await supabase
    .from("flour_deliveries")
    .insert({
      delivery_date: input.date,
      supplier_name: input.supplierName,
      sack_count: input.sackCount,
      weight_per_sack: weightPerSack,
      total_weight: totalWeight,
      lot_number: input.lotNumber,
      note: input.note ? input.note : null,
      recorded_by: guard.admin.id
    })
    .select("id, delivery_date, supplier_name, sack_count, weight_per_sack, total_weight, lot_number, note, recorded_by, created_at")
    .single();
  if (error || !delivery) {
    return NextResponse.json({ ok: false, message: "ثبت تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "record_flour_delivery",
    "flour_delivery",
    delivery.id,
    null,
    {
      delivery_date: input.date,
      supplier_name: input.supplierName,
      sack_count: input.sackCount,
      weight_per_sack: weightPerSack,
      total_weight: totalWeight,
      lot_number: input.lotNumber,
      note: input.note || null
    },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: "تحویل آرد ثبت شد.",
      delivery: {
        ...delivery,
        sack_count: Number(delivery.sack_count) || 0,
        weight_per_sack: Number(delivery.weight_per_sack) || 0,
        total_weight: totalWeight
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

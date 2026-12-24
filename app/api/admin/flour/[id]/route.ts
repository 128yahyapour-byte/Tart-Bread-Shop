import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { isFlourDate } from "@/lib/flour";

export const dynamic = "force-dynamic";

const restoreSchema = z.object({
  delivery_date: z.string().refine(isFlourDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  supplier_name: z.string().trim().min(2, "نام تأمین‌کننده را وارد کنید.").max(255, "نام تأمین‌کننده طولانی است."),
  sack_count: z.number({ invalid_type_error: "تعداد کیسه‌ها باید عدد صحیح باشد.", required_error: "تعداد کیسه‌ها را وارد کنید." }).int("تعداد کیسه‌ها باید عدد صحیح باشد.").min(1, "تعداد کیسه‌ها باید دست‌کم ۱ باشد.").max(100000, "تعداد کیسه‌ها بیش از حد مجاز است."),
  weight_per_sack: z.number({ invalid_type_error: "وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد.", required_error: "وزن هر کیسه را وارد کنید." }).finite("وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد.").gt(0, "وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد.").max(100000, "وزن هر کیسه بیش از حد مجاز است."),
  lot_number: z.string().trim().min(1, "شمارهٔ لات را وارد کنید.").max(100, "شمارهٔ لات طولانی است."),
  note: z.string().trim().max(500, "یادداشت طولانی است.").nullable().optional(),
  recorded_by: z.string().uuid().nullable().optional(),
  created_at: z.string().optional()
});

/** حذف یک ردیف تحویل آرد اشتباه همراه با ثبت در audit log */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ ردیف تحویل آرد معتبر نیست." }, { status: 400 });
  }

  const { data: delivery, error: readError } = await supabase
    .from("flour_deliveries")
    .select("id, delivery_date, supplier_name, sack_count, weight_per_sack, total_weight, lot_number, note, recorded_by, created_at")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!delivery) {
    return NextResponse.json({ ok: false, message: "این ردیف تحویل آرد پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
  }

  const { error } = await supabase.from("flour_deliveries").delete().eq("id", delivery.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "حذف ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "delete_flour_delivery",
    "flour_delivery",
    delivery.id,
    {
      delivery_date: delivery.delivery_date,
      supplier_name: delivery.supplier_name,
      sack_count: Number(delivery.sack_count) || 0,
      weight_per_sack: Number(delivery.weight_per_sack) || 0,
      total_weight:
        Math.round((Number(delivery.sack_count) || 0) * (Number(delivery.weight_per_sack) || 0) * 100) / 100,
      lot_number: delivery.lot_number,
      note: delivery.note ?? null
    },
    null,
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: "ردیف تحویل آرد حذف شد.",
      /* اطلاعات ردیف حذف‌شده برای دکمهٔ «برگردان» در همان اعلان */
      delivery: {
        id: delivery.id,
        delivery_date: delivery.delivery_date,
        supplier_name: delivery.supplier_name,
        sack_count: Number(delivery.sack_count) || 0,
        weight_per_sack: Number(delivery.weight_per_sack) || 0,
        lot_number: delivery.lot_number,
        note: delivery.note ?? null,
        recorded_by: delivery.recorded_by ?? null,
        created_at: delivery.created_at
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

/** بازگرداندن ردیف حذف‌شدهٔ تحویل آرد با همان شناسه و همان اطلاعات، همراه با ثبت در audit log */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ ردیف تحویل آرد معتبر نیست." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = restoreSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error, "اطلاعات ردیف تحویل آرد معتبر نیست.") }, { status: 400 });
  }
  const input = parsed.data;

  const { data: existing, error: existingError } = await supabase
    .from("flour_deliveries")
    .select("id")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json({ ok: false, message: "خواندن ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (existing) {
    return NextResponse.json({ ok: false, message: "این ردیف تحویل آرد هم‌اکنون بازگردانده شده است." }, { status: 409 });
  }

  const weightPerSack = Math.round(input.weight_per_sack * 100) / 100;
  const totalWeight = Math.round(input.sack_count * weightPerSack * 100) / 100;
  const payload: Record<string, unknown> = {
    id: idParsed.data,
    delivery_date: input.delivery_date,
    supplier_name: input.supplier_name,
    sack_count: input.sack_count,
    weight_per_sack: weightPerSack,
    total_weight: totalWeight,
    lot_number: input.lot_number,
    note: input.note ? input.note : null,
    recorded_by: input.recorded_by ?? null
  };
  if (input.created_at && !Number.isNaN(new Date(input.created_at).getTime())) {
    payload.created_at = input.created_at;
  }

  const { error } = await supabase.from("flour_deliveries").insert(payload);
  if (error) {
    return NextResponse.json({ ok: false, message: "بازگرداندن ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "restore_flour_delivery",
    "flour_delivery",
    idParsed.data,
    null,
    {
      delivery_date: input.delivery_date,
      supplier_name: input.supplier_name,
      sack_count: input.sack_count,
      weight_per_sack: weightPerSack,
      total_weight: totalWeight,
      lot_number: input.lot_number,
      note: input.note || null
    },
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "ردیف تحویل آرد بازگردانده شد." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

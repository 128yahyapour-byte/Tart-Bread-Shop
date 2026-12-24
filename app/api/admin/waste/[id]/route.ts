import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { WASTE_REASONS, isWasteDate } from "@/lib/waste";

export const dynamic = "force-dynamic";

const restoreSchema = z.object({
  waste_date: z.string().refine(isWasteDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  product_id: z.string().uuid("محصول را انتخاب کنید."),
  quantity: z.number().int("تعداد باید عدد صحیح باشد.").min(1, "تعداد باید دست‌کم ۱ باشد.").max(100000, "تعداد ضایعات بیش از حد مجاز است."),
  reason: z.enum(WASTE_REASONS, { errorMap: () => ({ message: "دلیل ضایعات را انتخاب کنید." }) }),
  note: z.string().trim().max(500, "یادداشت طولانی است.").nullable().optional(),
  unit_price: z.number().int("قیمت واحد معتبر نیست.").min(0, "قیمت واحد معتبر نیست.").max(100000000000, "قیمت واحد معتبر نیست."),
  recorded_by: z.string().uuid().nullable().optional(),
  created_at: z.string().optional()
});

/** حذف یک ردیف ضایعات اشتباه همراه با ثبت در audit log */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ ردیف ضایعات معتبر نیست." }, { status: 400 });
  }

  const { data: entry, error: readError } = await supabase
    .from("bread_waste_entries")
    .select("id, waste_date, product_id, quantity, reason, note, unit_price, recorded_by, created_at")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن ردیف ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!entry) {
    return NextResponse.json({ ok: false, message: "این ردیف ضایعات پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
  }

  const { error } = await supabase.from("bread_waste_entries").delete().eq("id", entry.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "حذف ردیف ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "delete_bread_waste",
    "bread_waste_entry",
    entry.id,
    {
      waste_date: entry.waste_date,
      product_id: entry.product_id,
      quantity: entry.quantity,
      reason: entry.reason,
      note: entry.note ?? null,
      unit_price: Number(entry.unit_price) || 0,
      estimated_value: (Number(entry.quantity) || 0) * (Number(entry.unit_price) || 0)
    },
    null,
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: "ردیف ضایعات حذف شد.",
      /* اطلاعات ردیف حذف‌شده برای دکمهٔ «برگردان» در همان اعلان */
      entry: {
        id: entry.id,
        waste_date: entry.waste_date,
        product_id: entry.product_id,
        quantity: Number(entry.quantity) || 0,
        reason: entry.reason,
        note: entry.note ?? null,
        unit_price: Number(entry.unit_price) || 0,
        recorded_by: entry.recorded_by ?? null,
        created_at: entry.created_at
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

/** بازگرداندن ردیف حذف‌شدهٔ ضایعات با همان شناسه و همان اطلاعات، همراه با ثبت در audit log */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ ردیف ضایعات معتبر نیست." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = restoreSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error, "اطلاعات ردیف ضایعات معتبر نیست.") }, { status: 400 });
  }
  const input = parsed.data;

  const { data: existing, error: existingError } = await supabase
    .from("bread_waste_entries")
    .select("id")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json({ ok: false, message: "خواندن ردیف ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (existing) {
    return NextResponse.json({ ok: false, message: "این ردیف ضایعات هم‌اکنون بازگردانده شده است." }, { status: 409 });
  }

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id")
    .eq("id", input.product_id)
    .maybeSingle();
  if (productError) {
    return NextResponse.json({ ok: false, message: "خواندن محصول انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!product) {
    return NextResponse.json({ ok: false, message: "محصول این ردیف ضایعات دیگر در دسترس نیست؛ بازگرداندن ممکن نیست." }, { status: 409 });
  }

  const payload: Record<string, unknown> = {
    id: idParsed.data,
    waste_date: input.waste_date,
    product_id: input.product_id,
    quantity: input.quantity,
    reason: input.reason,
    note: input.note ? input.note : null,
    unit_price: input.unit_price,
    recorded_by: input.recorded_by ?? null
  };
  if (input.created_at && !Number.isNaN(new Date(input.created_at).getTime())) {
    payload.created_at = input.created_at;
  }

  const { error } = await supabase.from("bread_waste_entries").insert(payload);
  if (error) {
    return NextResponse.json({ ok: false, message: "بازگرداندن ردیف ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "restore_bread_waste",
    "bread_waste_entry",
    idParsed.data,
    null,
    {
      waste_date: input.waste_date,
      product_id: input.product_id,
      quantity: input.quantity,
      reason: input.reason,
      note: input.note || null,
      unit_price: input.unit_price,
      estimated_value: input.quantity * input.unit_price
    },
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "ردیف ضایعات بازگردانده شد." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

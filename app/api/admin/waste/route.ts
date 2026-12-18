import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { WASTE_REASONS, isWasteDate, loadWasteData } from "@/lib/waste";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  date: z.string().refine(isWasteDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  productId: z.string().uuid("محصول را انتخاب کنید."),
  quantity: z.number().int("تعداد باید عدد صحیح باشد.").min(1, "تعداد باید دست‌کم ۱ باشد.").max(100000, "تعداد ضایعات بیش از حد مجاز است."),
  reason: z.enum(WASTE_REASONS, { errorMap: () => ({ message: "دلیل ضایعات را انتخاب کنید." }) }),
  note: z.string().trim().max(500, "یادداشت طولانی است.").optional().or(z.literal(""))
});

/** ضایعات ثبت‌شدهٔ یک روز تهران */
export async function GET(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isWasteDate(date)) {
    return NextResponse.json(
      { ok: false, message: "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید." },
      { status: 400 }
    );
  }

  try {
    const data = await loadWasteData(supabase, date);
    return NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن ضایعات این روز انجام نشد." },
      { status: 503 }
    );
  }
}

/** ثبت یک ردیف ضایعات تازه برای محصول فعال */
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

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, name, price, is_active")
    .eq("id", input.productId)
    .maybeSingle();
  if (productError) {
    return NextResponse.json({ ok: false, message: "خواندن محصول انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!product || !product.is_active) {
    return NextResponse.json({ ok: false, message: "محصول انتخاب‌شده فعال نیست یا پیدا نشد." }, { status: 404 });
  }

  const unitPrice = Number(product.price) || 0;
  const estimatedValue = unitPrice * input.quantity;
  const { data: entry, error } = await supabase
    .from("bread_waste_entries")
    .insert({
      waste_date: input.date,
      product_id: product.id,
      quantity: input.quantity,
      reason: input.reason,
      note: input.note ? input.note : null,
      unit_price: unitPrice,
      recorded_by: guard.admin.id
    })
    .select("id, waste_date, product_id, quantity, reason, note, unit_price, recorded_by, created_at")
    .single();
  if (error || !entry) {
    return NextResponse.json({ ok: false, message: "ثبت ضایعات انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "record_bread_waste",
    "bread_waste_entry",
    entry.id,
    null,
    {
      waste_date: input.date,
      product_id: product.id,
      product_name: product.name,
      quantity: input.quantity,
      reason: input.reason,
      note: input.note || null,
      unit_price: unitPrice,
      estimated_value: estimatedValue
    },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: "ضایعات ثبت شد.",
      entry: {
        ...entry,
        product_name: product.name,
        quantity: Number(entry.quantity) || 0,
        unit_price: Number(entry.unit_price) || 0,
        estimated_value: estimatedValue
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { tehranToday } from "@/lib/admin/tehran";
import { notifyWaitingCustomers, type WaitlistProduct } from "@/lib/waitlist";

export const dynamic = "force-dynamic";

const numberField = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** ویرایش محصول */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before } = await supabase.from("products").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "محصول پیدا نشد." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const update: Record<string, unknown> = {};
  const strings = ["name", "short_description", "description", "ingredients", "health_id", "meta_title", "meta_description"];
  for (const key of strings) {
    const value = body?.[key];
    if (value !== undefined) update[key] = value === null || value === "" ? null : String(value);
  }
  if (body?.categoryId !== undefined) update.category_id = body.categoryId || null;
  if (body?.unit !== undefined) {
    const unit = String(body.unit ?? "");
    if (unit && !["بسته", "عدد", "کیلو"].includes(unit)) {
      return NextResponse.json({ ok: false, message: "واحد باید «بسته»، «عدد» یا «کیلو» باشد." }, { status: 400 });
    }
    update.unit = unit || null;
  }
  if (body?.price !== undefined) {
    const price = Number(body.price);
    if (!Number.isInteger(price) || price < 0) {
      return NextResponse.json({ ok: false, message: "قیمت باید عدد صحیح صفر یا بیشتر باشد." }, { status: 400 });
    }
    update.price = price;
  }
  for (const key of ["compare_price", "cost_price", "weight_grams", "pieces_count", "min_order_qty", "max_order_qty", "bake_time_minutes"]) {
    if (body?.[key] !== undefined) update[key] = numberField(body[key]);
  }
  if (body?.daily_stock !== undefined) {
    const stock = Number(body.daily_stock);
    if (!Number.isInteger(stock) || stock < 0) {
      return NextResponse.json({ ok: false, message: "موجودی روزانه باید عددی صحیح و صفر یا بیشتر باشد." }, { status: 400 });
    }
    update.daily_stock = stock;
  }
  for (const key of ["is_active", "is_featured", "is_new", "is_popular", "is_available_today"]) {
    if (body?.[key] !== undefined) update[key] = Boolean(body[key]);
  }

  const { error } = await supabase.from("products").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ محصول ناموفق بود: " + error.message }, { status: 500 });

  if (update.is_available_today !== undefined || update.daily_stock !== undefined) {
    try {
      await notifyWaitingCustomers(supabase, { ...before, ...update } as WaitlistProduct, tehranToday());
    } catch {
      // خطای اطلاع‌رسانی منتظران نباید ذخیرهٔ محصول را ناموفق کند.
    }
  }

  await logAdminAction(guard.admin.id, "update_product", "product", params.id, before, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "محصول ذخیره شد." });
}

/** حذف نرم: غیرفعال‌سازی با دلیل (سفارش‌های گذشته و عکس‌ها حفظ می‌شوند) */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const reason = String(body?.reason ?? "").trim().slice(0, 500);
  if (reason.length < 2) {
    return NextResponse.json({ ok: false, message: "دلیل غیرفعال‌سازی محصول را بنویسید." }, { status: 400 });
  }

  const { data: before } = await supabase.from("products").select("id, name, is_active").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "محصول پیدا نشد." }, { status: 404 });
  if (!before.is_active) return NextResponse.json({ ok: false, message: "این محصول از قبل غیرفعال است." }, { status: 409 });

  const { error } = await supabase.from("products").update({ is_active: false, is_available_today: false }).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "غیرفعال‌سازی محصول ناموفق بود: " + error.message }, { status: 500 });

  await logAdminAction(
    guard.admin.id,
    "deactivate_product",
    "product",
    params.id,
    { name: before.name, is_active: before.is_active },
    { is_active: false, is_available_today: false, reason },
    requestMeta(request)
  );
  return NextResponse.json({ ok: true, message: "محصول غیرفعال شد؛ تاریخچهٔ سفارش‌ها و عکس‌ها حفظ می‌شود." });
}

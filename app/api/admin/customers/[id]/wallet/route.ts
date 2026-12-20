import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const MAX_AMOUNT = 2_000_000_000;

/** اقدام مدیر روی کیف پول مشتری: شارژ دستی یا ثبت بازگشت وجه — فقط مدیر و بالاتر */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const entryType = body?.entryType === "refund" ? "refund" : body?.entryType === "charge" ? "charge" : null;
  if (!entryType) {
    return NextResponse.json({ ok: false, message: "نوع تراکنش معتبر نیست." }, { status: 400 });
  }
  const amount = Math.trunc(Number(body?.amount));
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return NextResponse.json({ ok: false, message: "مبلغ باید عددی بزرگ‌تر از صفر و در بازهٔ مجاز باشد." }, { status: 400 });
  }
  const description = String(body?.description ?? "").trim().slice(0, 300);

  const { data: before } = await supabase
    .from("customers")
    .select("full_name, wallet_balance")
    .eq("id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "مشتری پیدا نشد." }, { status: 404 });

  const { data: result, error } = await supabase.rpc("admin_wallet_post_transaction", {
    p_customer: params.id,
    p_entry_type: entryType,
    p_amount: amount,
    p_description: description,
    p_admin: guard.admin.id
  });
  if (error || !result?.ok) {
    return NextResponse.json(
      { ok: false, message: result?.message ?? "ثبت تراکنش کیف پول ناموفق بود؛ دوباره تلاش کنید." },
      { status: error ? 503 : 400 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    entryType === "charge" ? "customer_wallet_charge" : "customer_wallet_refund",
    "customer",
    params.id,
    { wallet_balance: Number(before.wallet_balance ?? 0) },
    { amount, entry_type: entryType, description, wallet_balance: Number(result.balance ?? 0) },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    balance: Number(result.balance ?? 0),
    message: entryType === "charge"
      ? `کیف پول ${before.full_name} به‌اندازهٔ ${amount.toLocaleString("fa-IR")} تومان شارژ شد.`
      : `بازگشت وجه ${amount.toLocaleString("fa-IR")} تومانی برای ${before.full_name} در دفتر کیف پول ثبت شد.`
  });
}

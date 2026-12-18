import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { WHOLESALE_PAYMENT_METHODS } from "@/lib/wholesale";

export const dynamic = "force-dynamic";

const termsSchema = z.object({
  isActive: z.boolean(),
  paymentMethods: z.array(z.enum(WHOLESALE_PAYMENT_METHODS)).min(1).max(WHOLESALE_PAYMENT_METHODS.length),
  creditLimit: z.number().int().min(0).max(9_000_000_000_000),
  paymentDueDays: z.number().int().min(0).max(180)
}).superRefine((value, context) => {
  if (new Set(value.paymentMethods).size !== value.paymentMethods.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "یک روش پرداخت بیش از یک‌بار انتخاب شده است." });
  }
  if (value.paymentMethods.includes("wholesale_credit") && value.creditLimit <= 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "برای فعال‌کردن اعتبار، سقف اعتبار باید بیشتر از صفر باشد." });
  }
});

export async function PUT(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin", "wholesale.manage");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = termsSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? "شرایط پرداخت معتبر نیست." }, { status: 400 });
  }
  const { data: customer } = await supabase.from("customers").select("id").eq("id", params.id).maybeSingle();
  if (!customer) return NextResponse.json({ ok: false, message: "مشتری پیدا نشد." }, { status: 404 });

  const { data: before } = await supabase
    .from("wholesale_customer_terms")
    .select("is_active, payment_methods, credit_limit, payment_due_days")
    .eq("customer_id", params.id)
    .maybeSingle();
  const values = {
    is_active: parsed.data.isActive,
    payment_methods: parsed.data.paymentMethods,
    credit_limit: parsed.data.creditLimit,
    payment_due_days: parsed.data.paymentDueDays
  };
  const { error } = await supabase
    .from("wholesale_customer_terms")
    .upsert({ customer_id: params.id, ...values }, { onConflict: "customer_id" });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ شرایط خریدار عمده انجام نشد؛ پایگاه‌داده را بررسی کنید." }, { status: 500 });

  await logAdminAction(
    guard.admin.id,
    "update_wholesale_terms",
    "wholesale_customer_terms",
    params.id,
    before,
    values,
    requestMeta(request)
  );
  return NextResponse.json({ ok: true, message: "شرایط پرداخت خریدار عمده ذخیره شد." });
}

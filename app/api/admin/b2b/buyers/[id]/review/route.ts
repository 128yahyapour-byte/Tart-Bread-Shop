import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(["approve", "reject"], {
    errorMap: () => ({ message: "تصمیم بررسی حساب خریدار عمده معتبر نیست." })
  }),
  licenseNumber: z.string().trim().max(60, "شمارهٔ مجوز طولانی است.").optional(),
  reason: z.string().trim().max(300, "دلیل رد حساب طولانی است.").optional()
});

/** تأیید یا رد حساب خریدار عمده و بررسی/اصلاح شمارهٔ مجوز */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin", "wholesale.manage");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;

  const { data: before } = await supabase
    .from("b2b_buyers")
    .select("id, customer_id, business_name, license_number, status, rejection_reason")
    .eq("id", params.id)
    .maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "حساب خریدار عمده پیدا نشد." }, { status: 404 });

  const licenseNumber = (input.licenseNumber ?? before.license_number ?? "").trim();
  if (input.action === "approve" && licenseNumber.length < 2) {
    return NextResponse.json({ ok: false, message: "شمارهٔ مجوز بهداشتی خریدار عمده را بررسی و وارد کنید." }, { status: 400 });
  }
  if (input.action === "reject" && before.status === "rejected" && !input.reason && !before.rejection_reason) {
    return NextResponse.json({ ok: false, message: "دلیل رد حساب خریدار عمده را بنویسید." }, { status: 400 });
  }

  const update = input.action === "approve"
    ? {
        status: "approved",
        license_number: licenseNumber,
        rejection_reason: null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: guard.admin.id
      }
    : {
        status: "rejected",
        license_number: licenseNumber || before.license_number,
        rejection_reason: (input.reason ?? "").trim() || null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: guard.admin.id
      };

  const { data: updated, error } = await supabase
    .from("b2b_buyers")
    .update(update)
    .eq("id", params.id)
    .select("id, status")
    .maybeSingle();
  if (error || !updated) {
    return NextResponse.json(
      { ok: false, message: "ثبت نتیجهٔ بررسی حساب خریدار عمده انجام نشد؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    input.action === "approve" ? "approve_b2b_buyer" : "reject_b2b_buyer",
    "b2b_buyer",
    params.id,
    { status: before.status, license_number: before.license_number, rejection_reason: before.rejection_reason },
    { status: update.status, license_number: update.license_number, rejection_reason: update.rejection_reason },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: input.action === "approve"
      ? `حساب «${before.business_name}» تأیید شد و سبد عمده‌فروشی آن فعال است.`
      : `حساب «${before.business_name}» رد شد.`
  });
}

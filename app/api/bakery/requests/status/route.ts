import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { zodFirstError } from "@/lib/validation";
import {
  applyB2BAction,
  b2bStatusLabel,
  canApplyB2BAction,
  getBakerySession,
  type B2BAction,
  type B2BStatus
} from "@/lib/bakery-panel";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  id: z
    .string({ required_error: "شناسهٔ درخواست معتبر نیست.", invalid_type_error: "شناسهٔ درخواست معتبر نیست." })
    .uuid("شناسهٔ درخواست معتبر نیست."),
  action: z.enum(["accept", "reject", "prepare", "ready", "ship", "deliver"], {
    errorMap: () => ({ message: "اقدام انتخاب‌شده معتبر نیست." })
  })
});

/** پذیرش، رد یا پیش‌بردن وضعیت درخواست عمده‌فروشیِ همان نانوایی */
export async function POST(request: Request) {
  const session = await getBakerySession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد پنل نانوایی شوید." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const { id, action } = parsed.data as { id: string; action: B2BAction };

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست؛ کمی بعد دوباره تلاش کنید." }, { status: 503 });
  }

  const { data: row, error } = await supabase
    .from("b2b_requests")
    .select("id, tracking_code, bakery_slug, status")
    .eq("id", id)
    .maybeSingle();
  if (error || !row || row.bakery_slug !== session.bakery.slug) {
    return NextResponse.json(
      { ok: false, message: "درخواست پیدا نشد یا به این نانوایی تعلق ندارد." },
      { status: 404 }
    );
  }

  const current = String(row.status);
  if (!canApplyB2BAction(action, current as B2BStatus)) {
    return NextResponse.json(
      { ok: false, message: `این اقدام از وضعیت «${b2bStatusLabel(current)}» ممکن نیست.` },
      { status: 409 }
    );
  }

  const next = applyB2BAction(action);
  const { error: updateError } = await supabase.from("b2b_requests").update({ status: next }).eq("id", id);
  if (updateError) {
    return NextResponse.json(
      { ok: false, message: "ثبت وضعیت انجام نشد؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  await logAdminAction(
    null,
    `bakery.${action}`,
    "b2b_request",
    id,
    { status: current },
    { status: next, tracking_code: row.tracking_code, bakery: session.bakery.slug },
    requestMeta(request)
  );

  return NextResponse.json({ ok: true, status: next, message: `وضعیت به «${b2bStatusLabel(next)}» ثبت شد.` });
}

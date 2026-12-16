import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";
const schema = z.object({ status: z.enum(["pending", "approved", "rejected"]).optional(), isFeatured: z.boolean().optional() });

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data ?? {}).length) return NextResponse.json({ ok: false, message: "وضعیت معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("testimonials").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "بازخورد پیدا نشد." }, { status: 404 });
  const update: Record<string, unknown> = {};
  if (parsed.data.status !== undefined) {
    update.status = parsed.data.status;
    update.approved_by = parsed.data.status === "approved" ? guard.admin.id : null;
    update.approved_at = parsed.data.status === "approved" ? new Date().toISOString() : null;
  }
  if (parsed.data.isFeatured !== undefined) update.is_featured = parsed.data.isFeatured;
  const { error } = await supabase.from("testimonials").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ بازخورد ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "moderate_testimonial", "testimonial", params.id, { status: before.status }, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "وضعیت بازخورد ذخیره شد." });
}

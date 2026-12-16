import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";
const schema = z.object({
  status: z.enum(["pending", "approved", "rejected"]).optional(),
  adminReply: z.string().trim().max(2000).optional()
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data ?? {}).length) return NextResponse.json({ ok: false, message: "وضعیت یا پاسخ معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("product_reviews").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "نظر پیدا نشد." }, { status: 404 });
  const update: Record<string, unknown> = {};
  if (parsed.data.status !== undefined) update.status = parsed.data.status;
  if (parsed.data.adminReply !== undefined) {
    update.admin_reply = parsed.data.adminReply || null;
    update.admin_replied_by = parsed.data.adminReply ? guard.admin.id : null;
    update.admin_replied_at = parsed.data.adminReply ? new Date().toISOString() : null;
  }
  const { error } = await supabase.from("product_reviews").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ نظر ناموفق بود." }, { status: 500 });

  const status = parsed.data.status ?? before.status;
  const { data: approved } = await supabase.from("product_reviews").select("rating").eq("product_id", before.product_id).eq("status", "approved");
  const ratings = approved ?? [];
  const count = ratings.length;
  const average = count ? Math.round((ratings.reduce((sum, review) => sum + review.rating, 0) / count) * 100) / 100 : 0;
  await supabase.from("products").update({ rating_count: count, rating_average: average }).eq("id", before.product_id);

  await logAdminAction(guard.admin.id, "moderate_product_review", "product_review", params.id, { status: before.status }, { ...update, status }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "نظر ذخیره شد." });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";
const schema = z.object({
  question: z.string().trim().min(5).max(500).optional(),
  answer: z.string().trim().min(10).max(5000).optional(),
  category: z.string().trim().max(100).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional()
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !Object.keys(parsed.data ?? {}).length) return NextResponse.json({ ok: false, message: "تغییری برای ذخیره معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("faqs").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "پرسش پیدا نشد." }, { status: 404 });
  const value = parsed.data;
  const update: Record<string, unknown> = {};
  if (value.question !== undefined) update.question = value.question;
  if (value.answer !== undefined) update.answer = value.answer.replace(/<\/?[a-z][^>]*>/gi, "");
  if (value.category !== undefined) update.category = value.category || null;
  if (value.isActive !== undefined) update.is_active = value.isActive;
  if (value.sortOrder !== undefined) update.sort_order = value.sortOrder;
  const { error } = await supabase.from("faqs").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ پرسش ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "update_faq", "faq", params.id, before, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "پرسش ذخیره شد." });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("faqs").select("id, question").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "پرسش پیدا نشد." }, { status: 404 });
  const { error } = await supabase.from("faqs").delete().eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "حذف پرسش ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "delete_faq", "faq", params.id, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "پرسش حذف شد." });
}

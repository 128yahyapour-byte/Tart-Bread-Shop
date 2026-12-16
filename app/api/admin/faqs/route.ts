import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const faqSchema = z.object({
  question: z.string().trim().min(5).max(500),
  answer: z.string().trim().min(10).max(5000),
  category: z.string().trim().max(100).optional().default("عمومی"),
  isActive: z.boolean().default(true)
});

export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const parsed = faqSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: "پرسش یا پاسخ کامل و معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { count } = await supabase.from("faqs").select("id", { count: "exact", head: true });
  const { data, error } = await supabase.from("faqs").insert({
    question: parsed.data.question,
    answer: parsed.data.answer.replace(/<\/?[a-z][^>]*>/gi, ""),
    category: parsed.data.category || null,
    is_active: parsed.data.isActive,
    sort_order: (count ?? 0) + 1
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, message: "ساخت پرسش ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "create_faq", "faq", data.id, null, parsed.data, requestMeta(request));
  return NextResponse.json({ ok: true, message: "پرسش متداول اضافه شد." }, { status: 201 });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsedId = z.string().uuid().safeParse(params.id);
  if (!parsedId.success) return NextResponse.json({ ok: false, message: "محدودیت تحویل معتبر نیست." }, { status: 400 });

  const { data: before, error: readError } = await supabase
    .from("delivery_blackouts")
    .select("id, delivery_date, delivery_method, closed_slots, reason")
    .eq("id", parsedId.data)
    .maybeSingle();
  if (readError) return NextResponse.json({ ok: false, message: "خواندن محدودیت تحویل ناموفق بود." }, { status: 503 });
  if (!before) return NextResponse.json({ ok: false, message: "محدودیت تحویل پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("delivery_blackouts").delete().eq("id", before.id);
  if (error) return NextResponse.json({ ok: false, message: "بازکردن این روز یا بازه انجام نشد." }, { status: 503 });

  await logAdminAction(guard.admin.id, "remove_delivery_blackout", "delivery_blackout", before.id, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "روز یا بازهٔ تحویل دوباره باز شد." }, { headers: { "Cache-Control": "private, no-store" } });
}

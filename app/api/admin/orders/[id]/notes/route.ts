import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** یادداشت داخلی مدیر روی سفارش */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const note = typeof body?.admin_notes === "string" ? body.admin_notes.trim().slice(0, 2000) : "";

  const { data: before } = await supabase.from("orders").select("id, admin_notes").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("orders").update({ admin_notes: note || null }).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ یادداشت ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "update_order_notes", "order", params.id, { admin_notes: before.admin_notes }, { admin_notes: note }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "یادداشت ذخیره شد." });
}

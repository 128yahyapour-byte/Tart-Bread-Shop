import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { tehranToday } from "@/lib/admin/tehran";
import { DELIVERY_METHODS, DELIVERY_SLOTS, isDeliveryDate } from "@/lib/delivery-slots";

export const dynamic = "force-dynamic";

const blackoutSchema = z.object({
  date: z.string().refine(isDeliveryDate),
  methods: z.array(z.enum(DELIVERY_METHODS)).min(1).max(DELIVERY_METHODS.length),
  slots: z.array(z.enum(DELIVERY_SLOTS)).max(DELIVERY_SLOTS.length).default([]),
  reason: z.string().trim().max(500).optional().default("")
}).refine((value) => new Set(value.methods).size === value.methods.length && new Set(value.slots).size === value.slots.length, {
  message: "روش یا بازهٔ تکراری است."
});

export async function GET() {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data, error } = await supabase
    .from("delivery_blackouts")
    .select("id, delivery_date, delivery_method, closed_slots, reason, created_at")
    .gte("delivery_date", tehranToday())
    .order("delivery_date")
    .order("delivery_method");
  if (error) return NextResponse.json({ ok: false, message: "خواندن روزهای بدون تحویل انجام نشد." }, { status: 503 });

  return NextResponse.json({ ok: true, blackouts: data ?? [] }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = blackoutSchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "تاریخ، روش تحویل یا بازهٔ انتخاب‌شده معتبر نیست." }, { status: 400 });
  const { date, slots } = parsed.data;
  if (date < tehranToday()) return NextResponse.json({ ok: false, message: "روزهای گذشته را نمی‌توان بست." }, { status: 400 });

  const methods = DELIVERY_METHODS.filter((method) => parsed.data.methods.includes(method));
  const { data: before, error: readError } = await supabase
    .from("delivery_blackouts")
    .select("id, delivery_date, delivery_method, closed_slots, reason, created_by, created_at")
    .eq("delivery_date", date)
    .in("delivery_method", methods);
  if (readError) return NextResponse.json({ ok: false, message: "خواندن محدودیت‌های قبلی انجام نشد." }, { status: 503 });

  const now = new Date().toISOString();
  const rows = methods.map((method) => {
    const existing = (before ?? []).find((entry) => entry.delivery_method === method);
    const closedSlots = !slots.length || existing?.closed_slots === null
      ? null
      : DELIVERY_SLOTS.filter((slot) => slots.includes(slot) || (existing?.closed_slots ?? []).includes(slot));
    return {
      delivery_date: date,
      delivery_method: method,
      closed_slots: closedSlots,
      reason: parsed.data.reason || existing?.reason || null,
      created_by: existing?.created_by ?? guard.admin.id,
      updated_by: guard.admin.id,
      updated_at: now
    };
  });

  const { error } = await supabase
    .from("delivery_blackouts")
    .upsert(rows, { onConflict: "delivery_date,delivery_method" });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ محدودیت تحویل انجام نشد." }, { status: 503 });

  await logAdminAction(guard.admin.id, "manage_delivery_blackout", "delivery_blackout", date, before ?? [], rows, requestMeta(request));
  return NextResponse.json({ ok: true, message: "محدودیت تحویل ذخیره شد." }, { headers: { "Cache-Control": "private, no-store" } });
}

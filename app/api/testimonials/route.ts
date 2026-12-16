import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z.string().trim().min(2).max(80),
  rating: z.number().int().min(1).max(5),
  content: z.string().trim().min(10).max(1000)
});

export async function POST(request: Request) {
  const limit = checkRateLimit(request, "testimonial-submit", 5, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد ارسال بازخورد زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: "نام، امتیاز و متن بازخورد را بررسی کنید." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const session = await getCustomerSession();
  const { error } = await supabase.from("testimonials").insert({
    customer_id: session?.customer.id ?? null,
    customer_name: parsed.data.name,
    rating: parsed.data.rating,
    content: parsed.data.content,
    status: "pending",
    is_featured: false
  });
  if (error) return NextResponse.json({ ok: false, message: "ثبت بازخورد انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "بازخورد ثبت شد و پس از بررسی مجتمع نمایش داده می‌شود." }, { status: 201 });
}

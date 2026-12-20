import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { zodFirstError } from "@/lib/validation";
import {
  isWebPushConfigured,
  isValidPushAuth,
  isValidPushEndpoint,
  isValidPushP256dh,
  listPushDevices,
  removePushSubscriptions,
  savePushSubscription,
  webPushPublicKey
} from "@/lib/web-push";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

const bodySchema = z.object({
  endpoint: z
    .string({ required_error: "نشانی اشتراک اعلان را وارد کنید.", invalid_type_error: "نشانی اشتراک اعلان معتبر نیست." })
    .trim()
    .refine(isValidPushEndpoint, "نشانی اشتراک اعلان معتبر نیست."),
  keys: z.object({
    p256dh: z
      .string({ required_error: "کلید p256dh اشتراک اعلان را وارد کنید.", invalid_type_error: "کلید p256dh اشتراک اعلان معتبر نیست." })
      .trim()
      .refine(isValidPushP256dh, "کلید p256dh اشتراک اعلان معتبر نیست."),
    auth: z
      .string({ required_error: "کلید auth اشتراک اعلان را وارد کنید.", invalid_type_error: "کلید auth اشتراک اعلان معتبر نیست." })
      .trim()
      .refine(isValidPushAuth, "کلید auth اشتراک اعلان معتبر نیست.")
  }),
  userAgent: z.string().trim().max(500, "شناسهٔ مرورگر طولانی است.").optional().or(z.literal(""))
});

/** وضعیت اعلان فشاری و فهرست دستگاه‌های فعال همین مشتری */
export async function GET() {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  try {
    const devices = await listPushDevices(supabase, session.customer.id);
    return NextResponse.json(
      {
        ok: true,
        configured: isWebPushConfigured(),
        publicKey: webPushPublicKey(),
        devices
      },
      { headers: noStore }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "فهرست دستگاه‌های اعلان بارگذاری نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }
}

/** ذخیرهٔ کلید اشتراک مرورگر برای اعلان‌های فشاری همین مشتری */
export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400, headers: noStore });
  }
  const input = parsed.data;
  const meta = requestMeta(request);

  try {
    const devices = await savePushSubscription(supabase, session.customer.id, {
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      userAgent: input.userAgent || meta.userAgent || null
    });
    return NextResponse.json(
      {
        ok: true,
        devices,
        message: "اعلان فشاری برای این دستگاه فعال شد؛ از تغییر وضعیت سفارش خبردار می‌شوید."
      },
      { headers: noStore }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "ذخیرهٔ اشتراک اعلان انجام نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }
}

/** قطع اشتراک اعلان: همهٔ دستگاه‌های همین مشتری یا یک دستگاه مشخص */
export async function DELETE(request: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const endpoint = typeof body?.endpoint === "string" && body.endpoint.trim() ? body.endpoint.trim() : undefined;
  if (endpoint && !isValidPushEndpoint(endpoint)) {
    return NextResponse.json({ ok: false, message: "نشانی اشتراک اعلان معتبر نیست." }, { status: 400, headers: noStore });
  }

  try {
    const devices = await removePushSubscriptions(supabase, session.customer.id, endpoint);
    return NextResponse.json(
      {
        ok: true,
        devices,
        message: endpoint ? "اشتراک اعلان این دستگاه قطع شد." : "اشتراک اعلان فشاری قطع شد."
      },
      { headers: noStore }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "قطع اشتراک اعلان انجام نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }
}

import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadCustomerNotifications, NOTIFICATIONS_PAGE_SIZE } from "@/lib/notifications-center";

export const dynamic = "force-dynamic";

/** صفحه‌های بعدی اعلان‌های مشتری برای «بارگذاری اعلان‌های قدیمی‌تر» */
export async function GET(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  }

  const offsetParam = Number(new URL(request.url).searchParams.get("offset") ?? "0");
  const offset = Number.isFinite(offsetParam) && offsetParam > 0 ? Math.floor(offsetParam) : 0;
  try {
    const result = await loadCustomerNotifications(
      supabase,
      session.customer.id,
      offset,
      NOTIFICATIONS_PAGE_SIZE
    );
    return NextResponse.json(
      {
        ok: true,
        notifications: result.notifications,
        hasMore: result.hasMore,
        offset: offset + result.notifications.length
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "اعلان‌ها بارگذاری نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }
}

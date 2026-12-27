import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth/session";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadPosState, type PosState } from "@/lib/pos";
import { formatJalali } from "@/lib/jalali";
import { tehranToday } from "@/lib/admin/tehran";
import { isSmsReady } from "@/lib/auth/sms";
import { isOnlinePaymentAvailable } from "@/lib/env";
import PosTerminal from "@/components/pos/PosTerminal";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "صندوق فروش حضوری | نان تارت",
  robots: { index: false, follow: false }
};

export default async function PosPage() {
  const session = await getAdminSession(false);
  if (!session) redirect("/admin/login?next=/pos");
  const admin = session.admin;
  if (!hasAdminPermission(admin, "pos.sell")) redirect("/admin/no-access");

  const supabase = getSupabaseAdmin();
  let state: PosState;
  if (supabase) {
    state = await loadPosState(supabase, admin);
  } else {
    const today = tehranToday();
    state = {
      today,
      todayLabel: formatJalali(`${today}T12:00:00+03:30`, true),
      products: [],
      openShift: null,
      lastClosedShift: null,
      todaySales: [],
      pickupOrders: [],
      smsReady: await isSmsReady().catch(() => false),
      onlineAvailable: isOnlinePaymentAvailable(),
      canDiscount: hasAdminPermission(admin, "pos.discount"),
      canReopen: admin.role === "super_admin",
      canOpenShift: true,
      adminName: admin.full_name,
      error: "پایگاه‌داده متصل نیست؛ باید تنظیمات اتصال را بررسی کنید."
    };
  }

  return (
    <PosTerminal
      initialState={state}
      canVoid={hasAdminPermission(admin, "pos.void")}
      canShift={hasAdminPermission(admin, "pos.shift")}
      isSuperAdmin={admin.role === "super_admin"}
    />
  );
}

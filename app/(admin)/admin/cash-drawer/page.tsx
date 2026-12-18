import { requireAdmin } from "@/lib/auth/admin";
import { tehranToday } from "@/lib/admin/tehran";
import CashDrawerManager from "@/components/admin/CashDrawerManager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "صندوق روز | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

export default async function CashDrawerPage() {
  const admin = await requireAdmin("staff");
  return (
    <CashDrawerManager
      initialDate={tehranToday()}
      canReopen={admin.role === "super_admin"}
    />
  );
}

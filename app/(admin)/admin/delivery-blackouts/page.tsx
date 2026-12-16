import { requireAdmin } from "@/lib/auth/admin";
import { tehranToday } from "@/lib/admin/tehran";
import DeliveryBlackoutManager from "@/components/admin/DeliveryBlackoutManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "روزهای بدون تحویل | پنل مدیریت نان تارت" };

export default async function DeliveryBlackoutsPage() {
  await requireAdmin("admin");
  return <DeliveryBlackoutManager initialDate={tehranToday()} />;
}

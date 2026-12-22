import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata = { title: "مجوزهای دسترسی | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

/** صفحهٔ قدیمی مجوزهای دسترسی به بخش یکپارچهٔ «حساب‌ها و دسترسی‌ها» منتقل شد */
export default function AdminPermissionsRedirectPage() {
  redirect("/admin/users?tab=access-precise");
}

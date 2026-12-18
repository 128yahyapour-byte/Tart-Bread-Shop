import Link from "next/link";
import { redirect } from "next/navigation";
import LogoutButton from "@/components/auth/LogoutButton";
import { getAdminSession } from "@/lib/auth/session";
import { hasAdminPermission } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";
export const metadata = { title: "دسترسی ندارید | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminNoAccessPage() {
  const session = await getAdminSession(false);
  if (!session) redirect("/admin/login");
  const canDashboard = hasAdminPermission(session.admin, "dashboard.view");

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center text-center">
      <span aria-hidden="true" className="grid h-16 w-16 place-items-center rounded-2xl bg-tart-red/10 text-2xl font-bold text-tart-red-dark">⚿</span>
      <p className="mt-5 text-xs font-bold text-tart-red-dark">پنل مدیریت مجتمع نان تارت</p>
      <h1 className="mt-2 text-2xl font-extrabold leading-9">به این بخش دسترسی ندارید.</h1>
      <p className="mt-3 max-w-md text-sm leading-8 text-tart-muted">
        {session.admin.full_name}، برای این بخش مجوزی برای حساب شما ثبت نشده است؛ از مدیر ارشد بخواهید مجوزهای دسترسی‌تان را از بخش «مجوزهای دسترسی» تنظیم کند.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {canDashboard && (
          <Link href="/admin" className="rounded-full bg-tart-charcoal px-5 py-2.5 text-sm font-bold text-white transition hover:bg-tart-red-dark">بازگشت به داشبورد</Link>
        )}
        <Link href="/" className="rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-sm font-bold transition hover:border-tart-red/40">سایت</Link>
        <LogoutButton sessionType="admin" />
      </div>
    </div>
  );
}

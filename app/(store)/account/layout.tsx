import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/auth/LogoutButton";
import { getCustomerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

const accountNav = [
  { href: "/account", label: "حساب من" },
  { href: "/account/profile", label: "پروفایل" },
  { href: "/account/addresses", label: "نشانی‌ها" },
  { href: "/account/orders", label: "سفارش‌ها" },
  { href: "/account/subscriptions", label: "اشتراک هفتگی نان" },
  { href: "/account/favorites", label: "نان‌های محبوب من" }
];

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account");

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">حساب کاربری</p>
          <h1 className="text-2xl font-extrabold">{session.customer.full_name}</h1>
          <p className="mt-1 text-xs text-tart-muted" dir="ltr">
            {session.customer.phone}
            {session.customer.is_vip && <span className="mr-2 rounded-full bg-tart-gold/15 px-2 py-0.5 text-tart-brown">مشتری ویژه</span>}
          </p>
        </div>
        <LogoutButton sessionType="customer" />
      </div>
      <nav aria-label="بخش‌های حساب" className="mb-7 flex flex-wrap gap-2">
        {accountNav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {children}
    </div>
  );
}

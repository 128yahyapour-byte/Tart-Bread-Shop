import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/auth/LogoutButton";
import AccountNotificationsBell from "@/components/account/AccountNotificationsBell";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getUnreadNotificationCount } from "@/lib/notifications-center";
import { getB2BBuyer } from "@/lib/b2b";

export const dynamic = "force-dynamic";

const accountNav = [
  { href: "/account", label: "حساب من" },
  { href: "/account/wallet", label: "کیف پول" },
  { href: "/account/profile", label: "پروفایل" },
  { href: "/account/security", label: "امنیت حساب" },
  { href: "/account/addresses", label: "نشانی‌ها" },
  { href: "/account/orders", label: "سفارش‌ها" },
  { href: "/account/b2b", label: "سبد عمده‌فروشی" },
  { href: "/account/wholesale", label: "صورت‌حساب عمده" },
  { href: "/account/subscriptions", label: "اشتراک نان" },
  { href: "/account/b2b/weekly", label: "سفارش هفتگی عمده" },
  { href: "/account/favorites", label: "نان‌های محبوب من" },
  { href: "/account/reviews", label: "نظرهای من" },
  { href: "/account/notifications", label: "اعلان‌ها" }
];

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account");
  const supabase = getSupabaseAdmin();
  const [{ data: wholesaleTerms }, unreadCount, buyer] = supabase
    ? await Promise.all([
        supabase.from("wholesale_customer_terms").select("customer_id").eq("customer_id", session.customer.id).maybeSingle(),
        getUnreadNotificationCount(supabase, session.customer.id),
        getB2BBuyer(supabase, session.customer.id)
      ])
    : [{ data: null }, 0, null];
  const hasApprovedB2B = buyer?.status === "approved";

  let showReviewsLink = false;
  if (supabase) {
    try {
      const [reviewResult, deliveredResult] = await Promise.all([
        supabase
          .from("product_reviews")
          .select("id", { count: "exact", head: true })
          .eq("customer_id", session.customer.id)
          .limit(1),
        supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("customer_id", session.customer.id)
          .eq("status", "delivered")
          .limit(1)
      ]);
      showReviewsLink = (reviewResult.count ?? 0) > 0 || (deliveredResult.count ?? 0) > 0;
    } catch {
      showReviewsLink = false;
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div data-print-hide className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">حساب کاربری</p>
          <h1 className="text-2xl font-extrabold">{session.customer.full_name}</h1>
          <p className="mt-1 text-xs text-tart-muted" dir="ltr">
            {session.customer.phone}
            {session.customer.is_vip && <span className="mr-2 rounded-full bg-tart-gold/15 px-2 py-0.5 text-tart-brown">مشتری ویژه</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AccountNotificationsBell initialUnreadCount={unreadCount} />
          <LogoutButton sessionType="customer" />
        </div>
      </div>
      <nav data-print-hide aria-label="بخش‌های حساب" className="mb-7 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] md:flex-wrap md:overflow-visible [&::-webkit-scrollbar]:hidden">
        {accountNav.map((item) =>
          (item.href === "/account/b2b" || item.href === "/account/b2b/weekly") && !hasApprovedB2B ? null : item.href === "/account/wholesale" && !wholesaleTerms ? null : item.href === "/account/reviews" && !showReviewsLink ? null : item.href === "/account/notifications" ? (
            <AccountNotificationsBell key={item.href} initialUnreadCount={unreadCount} variant="nav" />
          ) : (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-tart-charcoal/10 bg-white px-4 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              {item.label}
            </Link>
          )
        )}
      </nav>
      {children}
    </div>
  );
}

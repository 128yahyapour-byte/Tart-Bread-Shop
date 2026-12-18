import { getAdminSession } from "@/lib/auth/session";
import LogoutButton from "@/components/auth/LogoutButton";

const adminNav = [
  { href: "/admin", label: "داشبورد", icon: "▣" },
  { href: "/admin/products", label: "محصولات", icon: "◍" },
  { href: "/admin/inventory", label: "موجودی روزانه", icon: "▥" },
  { href: "/admin/waste", label: "ضایعات نان", icon: "▨" },
  { href: "/admin/flour", label: "دفتر تحویل آرد", icon: "◰" },
  { href: "/admin/quality", label: "کنترل کیفیت نان", icon: "✓" },
  { href: "/admin/delivery-capacity", label: "ظرفیت تحویل", icon: "▦" },
  { href: "/admin/delivery-blackouts", label: "روزهای بدون تحویل", icon: "▧" },
  { href: "/admin/orders", label: "سفارش‌ها", icon: "▤" },
  { href: "/admin/cash-drawer", label: "صندوق روز", icon: "◫" },
  { href: "/admin/bake-board", label: "تختهٔ پخت امروز", icon: "◐" },
  { href: "/admin/subscriptions", label: "اشتراک هفتگی", icon: "▦" },
  { href: "/admin/customers", label: "مشتریان", icon: "◉" },
  { href: "/admin/discounts", label: "تخفیف‌ها", icon: "◈" },
  { href: "/admin/blog", label: "مجله", icon: "✎" },
  { href: "/admin/pages", label: "صفحه‌های ثابت", icon: "▧" },
  { href: "/admin/faqs", label: "پرسش‌های متداول", icon: "؟" },
  { href: "/admin/testimonials", label: "بازخورد مشتریان", icon: "☆" },
  { href: "/admin/reviews", label: "نظرهای محصولات", icon: "★" },
  { href: "/admin/reports", label: "گزارش‌ها", icon: "▥" },
  { href: "/admin/settings", label: "تنظیمات", icon: "⚙" },
  { href: "/admin/users", label: "کاربران", icon: "◎" }
];

const roleLabels: Record<string, string> = {
  super_admin: "مدیر ارشد",
  admin: "مدیر",
  staff: "کارمند",
  accountant: "حسابدار"
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession(false);

  // بدون سشن، پنل بدون کروم رندر می‌شود تا صفحهٔ ورود تمیز بماند
  if (!session) {
    return <main className="min-h-screen">{children}</main>;
  }

  const visibleAdminNav = adminNav.filter((item) =>
    (item.href !== "/admin/users" || session.admin.role === "super_admin") &&
    (item.href !== "/admin/inventory" || session.admin.role !== "accountant") &&
    (item.href !== "/admin/waste" || session.admin.role !== "accountant") &&
    (item.href !== "/admin/flour" || session.admin.role !== "accountant") &&
    (item.href !== "/admin/quality" || session.admin.role !== "accountant") &&
    (item.href !== "/admin/cash-drawer" || session.admin.role !== "accountant") &&
    (item.href !== "/admin/bake-board" || session.admin.role !== "accountant") &&
    (item.href !== "/admin/delivery-capacity" || session.admin.role === "admin" || session.admin.role === "super_admin") &&
    (item.href !== "/admin/delivery-blackouts" || session.admin.role === "admin" || session.admin.role === "super_admin")
  );

  return (
    <div className="grid min-h-screen lg:grid-cols-[260px_1fr]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-bold focus:text-tart-charcoal">رفتن به محتوای اصلی</a>
      <aside className="sticky top-0 hidden h-screen flex-col gap-1.5 overflow-y-auto bg-tart-charcoal p-4 text-[#efe6d8] lg:flex">
        <div className="mb-4 flex items-center gap-3 border-b border-white/10 pb-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-tart-red font-latin text-[11px] font-bold text-white">TART</span>
          <div>
            <strong className="block text-sm text-white">پنل مدیریت</strong>
            <small className="font-latin text-[9px] tracking-[0.2em] text-[#b7ab9b]">TART BREAD · ADMIN</small>
          </div>
        </div>
        <nav aria-label="منوی مدیریت" className="space-y-1.5">
          {visibleAdminNav.map((item) => (
            <a key={item.href} href={item.href} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-[#cabfb0] transition-colors hover:bg-white/6 hover:text-white">
              <span aria-hidden="true" className="w-5 text-center">{item.icon}</span>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="mt-auto border-t border-white/10 pt-3 text-[11px] text-[#a99e90]">
          <a href="/" className="text-[#f2b0b0]">نمایش سایت ↗</a>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-tart-charcoal/6 bg-tart-cream/90 px-5 backdrop-blur lg:px-7">
          <p className="text-sm font-bold text-tart-muted">
            پنل مدیریت مجتمع نان تارت
            <span className="mr-3 rounded-full bg-tart-red/8 px-3 py-1 text-[11px] font-bold text-tart-red-dark">
              {roleLabels[session.admin.role] ?? session.admin.role} · {session.admin.full_name}
            </span>
          </p>
          <div className="flex items-center gap-2">
            <a href="/" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red">
              سایت ↗
            </a>
            <LogoutButton sessionType="admin" />
          </div>
        </header>
        <nav aria-label="منوی مدیریت" className="flex gap-1.5 overflow-x-auto border-b border-tart-charcoal/8 bg-white px-3 py-2 lg:hidden">
          {visibleAdminNav.map((item) => (
            <a key={item.href} href={item.href} className="shrink-0 rounded-full px-3 py-2 text-xs font-bold text-tart-charcoal transition-colors hover:bg-tart-red/8 hover:text-tart-red-dark">
              {item.label}
            </a>
          ))}
        </nav>
        <main id="admin-main" tabIndex={-1} className="min-w-0 p-4 sm:p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}

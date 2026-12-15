import { getAdminSession } from "@/lib/auth/session";
import LogoutButton from "@/components/auth/LogoutButton";

const adminNav = [
  { href: "/admin", label: "داشبورد", icon: "▣" },
  { href: "/admin/products", label: "محصولات", icon: "◍" },
  { href: "/admin/orders", label: "سفارش‌ها", icon: "▤" },
  { href: "/admin/customers", label: "مشتریان", icon: "◉" },
  { href: "/admin/discounts", label: "تخفیف‌ها", icon: "◈" },
  { href: "/admin/blog", label: "مجله", icon: "✎" },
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

  return (
    <div className="grid min-h-screen lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-1.5 overflow-y-auto bg-tart-charcoal p-4 text-[#efe6d8] lg:flex">
        <div className="mb-4 flex items-center gap-3 border-b border-white/10 pb-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-tart-red font-latin text-[11px] font-bold text-white">TART</span>
          <div>
            <strong className="block text-sm text-white">پنل مدیریت</strong>
            <small className="font-latin text-[9px] tracking-[0.2em] text-[#b7ab9b]">TART BREAD · ADMIN</small>
          </div>
        </div>
        {adminNav.map((item) => (
          <a key={item.href} href={item.href} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-[#cabfb0] transition hover:bg-white/6 hover:text-white">
            <span aria-hidden className="w-5 text-center">{item.icon}</span>
            {item.label}
          </a>
        ))}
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
        <main className="p-5 lg:p-7">{children}</main>
      </div>
    </div>
  );
}

import Link from "next/link";
import { getAdminSession } from "@/lib/auth/session";
import { hasAdminPermission, navPermissionForHref } from "@/lib/auth/permissions";
import { roleCan } from "@/lib/auth/admin";
import LogoutButton from "@/components/auth/LogoutButton";
import AdminNav, { AdminMobileNav, type AdminNavGroup } from "@/components/admin/AdminNav";
import AdminQuickSearch from "@/components/admin/AdminQuickSearch";
import AdminKeyboardShortcuts from "@/components/admin/AdminKeyboardShortcuts";
import AdminConfirmHost from "@/components/admin/AdminConfirm";
import AdminToastHost from "@/components/admin/AdminToast";
import AdminAlertsBell from "@/components/admin/AdminAlertsBell";
import AdminRecentChips from "@/components/admin/AdminRecentChips";
import AdminLiveProvider, { AdminLiveIndicator } from "@/components/admin/AdminLive";
import AdminThemeToggle from "@/components/admin/AdminThemeToggle";

/* آیکن هر بخش یکتاست؛ گروه‌ها مسیر کار روزمره را کوتاه می‌کنند */
const fullNav: { group: string; items: { href: string; label: string; icon: string }[] }[] = [
  {
    group: "نانِ امروز",
    items: [
      { href: "/admin", label: "امروز نانوایی", icon: "▣" },
      { href: "/pos", label: "پیشخوان نانوایی", icon: "▤" },
      { href: "/admin/alerts", label: "کارهای فوری امروز", icon: "⚠" },
      { href: "/admin/bake-board", label: "نان‌های امروز", icon: "◐" },
      { href: "/admin/cash-drawer", label: "صندوق امروز", icon: "◫" }
    ]
  },
  {
    group: "سفارش و پول",
    items: [
      { href: "/admin/orders", label: "سفارش‌ها", icon: "▤" },
      { href: "/admin/orders/calendar", label: "تقویم سفارش‌ها", icon: "▦" },
      { href: "/admin/couriers", label: "پیک‌ها", icon: "⛟" },
      { href: "/admin/subscriptions", label: "اشتراک نان", icon: "↻" },
      { href: "/admin/subscription-calendar", label: "تقویم اشتراک‌ها", icon: "◧" },
      { href: "/admin/customers", label: "مشتری‌ها", icon: "◉" },
      { href: "/admin/sms", label: "پیامک‌های رفته", icon: "➤" },
      { href: "/admin/sms/inbox", label: "پیامک‌های رسیده", icon: "✉" }
    ]
  },
  {
    group: "نان و آرد",
    items: [
      { href: "/admin/products", label: "نان‌ها", icon: "◍" },
      { href: "/admin/inventory", label: "پخت امروز", icon: "▥" },
      { href: "/admin/waste", label: "نان‌های دورریز", icon: "▨" },
      { href: "/admin/flour", label: "آردِ آورده", icon: "◭" },
      { href: "/admin/quality", label: "کیفیت نان", icon: "✓" }
    ]
  },
  {
    group: "عمده و سایت",
    items: [
      { href: "/admin/bakeries", label: "نانوایی‌های کاشمر", icon: "⌂" },
      { href: "/admin/b2b", label: "عمده‌فروشی", icon: "▩" },
      { href: "/admin/discounts", label: "کد تخفیف‌ها", icon: "◈" },
      { href: "/admin/blog", label: "مجله", icon: "✎" },
      { href: "/admin/pages", label: "صفحه‌های سایت", icon: "❑" },
      { href: "/admin/faqs", label: "سؤال‌های پرتکرار", icon: "؟" },
      { href: "/admin/testimonials", label: "حرف مشتری‌ها", icon: "☆" },
      { href: "/admin/reviews", label: "نظرهای روی نان‌ها", icon: "★" }
    ]
  },
  {
    group: "کارهای مدیر",
    items: [
      { href: "/admin/reports", label: "گزارش فروش", icon: "⇗" },
      { href: "/admin/settings", label: "تنظیمات", icon: "⚙" },
      { href: "/admin/users", label: "همکارها و دسترسی‌ها", icon: "◎" },
      { href: "/admin/audit", label: "تاریخچهٔ کارها", icon: "⧉" }
    ]
  }
];

const roleLabels: Record<string, string> = {
  super_admin: "مدیر ارشد",
  admin: "مدیر",
  staff: "کارمند",
  accountant: "حسابدار"
};

/* تم پنل پیش از نخستین رنگ‌آمیزی تعیین می‌شود: ذخیرهٔ کاربر، وگرنه ترجیح سیستم */
const ADMIN_THEME_INIT =
  '(function(){try{var s=localStorage.getItem("tart-admin-theme");var d=s==="light"||s==="dark"?s:(window.matchMedia&&window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-admin-theme",d)}catch(e){document.documentElement.setAttribute("data-admin-theme","light")}})();';

function AdminThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: ADMIN_THEME_INIT }} />;
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession(false);

  // بدون سشن، پنل بدون کروم رندر می‌شود تا صفحهٔ ورود تمیز بماند
  if (!session) {
    return (
      <>
        <AdminThemeScript />
        <main className="admin-shell min-h-screen">{children}</main>
      </>
    );
  }

  /* گروه‌های منو پس از حذف آیتم‌های بدون مجوز برای کامپوننت‌های سمت مرورگر */
  const visibleGroups: AdminNavGroup[] = fullNav
    .map((group) => ({
      label: group.group,
      items: group.items.filter((item) => {
        /* تقویم اشتراک‌ها فقط برای کارمند و بالاتر دیده می‌شود */
        if (item.href === "/admin/subscription-calendar") return roleCan(session.admin.role, "staff");
        const permission = navPermissionForHref(item.href);
        return !permission || hasAdminPermission(session.admin, permission);
      })
    }))
    .filter((group) => group.items.length > 0);
  const flatItems = visibleGroups.flatMap((group) => group.items);

  return (
    <>
      <AdminThemeScript />
      <div className="admin-shell grid min-h-screen overflow-x-clip lg:grid-cols-[260px_1fr]">
      <a href="#admin-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-3 focus:font-bold focus:text-tart-charcoal">رفتن به محتوای اصلی</a>
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto bg-admin-sidebar-bg p-4 text-admin-sidebar-text lg:flex">
        <div className="mb-4 flex items-center gap-3 border-b border-admin-sidebar-border pb-4">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-tart-red font-latin text-[11px] font-bold text-white">TART</span>
          <div>
            <strong className="block text-sm text-admin-sidebar-text">پنل مدیریت</strong>
            <small className="font-latin text-[9px] tracking-[0.2em] text-admin-sidebar-muted">TART BREAD · ADMIN</small>
          </div>
        </div>
        <AdminNav groups={visibleGroups} />
        <div className="mt-auto border-t border-admin-sidebar-border pt-3 text-[11px] text-admin-sidebar-muted">
          <Link href="/" className="text-admin-sidebar-accent">نمایش سایت ↗</Link>
        </div>
      </aside>
      <AdminLiveProvider>
        <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-tart-charcoal/6 bg-tart-cream/90 px-3 backdrop-blur sm:gap-3 sm:px-5 lg:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <AdminMobileNav
              groups={visibleGroups}
              userLabel={`${roleLabels[session.admin.role] ?? session.admin.role} · ${session.admin.full_name}`}
            />
            <p className="hidden truncate text-sm font-bold text-tart-muted md:inline">پنل مدیریت مجتمع نان تارت</p>
            <span className="hidden max-w-[40vw] truncate rounded-full bg-tart-red/8 px-3 py-1 text-[11px] font-bold text-tart-red-dark md:inline-block">
              {roleLabels[session.admin.role] ?? session.admin.role} · {session.admin.full_name}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <AdminAlertsBell enabled={roleCan(session.admin.role, "staff")} />
            <AdminThemeToggle />
            <AdminLiveIndicator />
            <AdminQuickSearch items={flatItems} />
            <span className="hidden sm:block">
              <AdminKeyboardShortcuts hrefs={flatItems.map((item) => item.href)} />
            </span>
            <Link href="/" className="hidden rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red sm:inline">
              سایت ↗
            </Link>
            <LogoutButton sessionType="admin" compactOnMobile />
          </div>
        </header>
        <AdminRecentChips />
        <main id="admin-main" tabIndex={-1} className="min-w-0 px-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-4 sm:px-5 sm:pt-5 lg:px-7 lg:pt-7">{children}</main>
        </div>
      </AdminLiveProvider>
      <AdminConfirmHost />
      <AdminToastHost />
      </div>
    </>
  );
}

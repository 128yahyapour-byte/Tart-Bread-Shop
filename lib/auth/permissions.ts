export type AdminRole = "super_admin" | "admin" | "staff" | "accountant";

export interface PermissionDefinition {
  key: string;
  label: string;
  defaultRole: AdminRole;
}

export interface PermissionGroup {
  id: string;
  label: string;
  description: string;
  permissions: PermissionDefinition[];
}

export const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: "مدیر ارشد",
  admin: "مدیر",
  staff: "کارمند",
  accountant: "حسابدار"
};

const roleRank: Record<AdminRole, number> = {
  accountant: 1,
  staff: 2,
  admin: 3,
  super_admin: 4
};

export const PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "dashboard",
    label: "داشبورد",
    description: "نمای کلی فروش روز، سفارش‌های در انتظار و خلاصهٔ ۳۰ روز اخیر",
    permissions: [
      { key: "dashboard.view", label: "دیدن داشبورد و خلاصهٔ فروش", defaultRole: "accountant" }
    ]
  },
  {
    id: "products",
    label: "محصولات",
    description: "فهرست، ساخت، ویرایش، تصاویر و گونه‌های محصولات نان",
    permissions: [
      { key: "products.view", label: "دیدن فهرست و جزئیات محصولات", defaultRole: "staff" },
      { key: "products.create", label: "افزودن محصول تازه", defaultRole: "staff" },
      { key: "products.edit", label: "ویرایش مشخصات و قیمت محصول", defaultRole: "staff" },
      { key: "products.delete", label: "غیرفعال‌کردن محصول", defaultRole: "admin" },
      { key: "products.images", label: "مدیریت تصاویر محصول", defaultRole: "staff" },
      { key: "products.variants", label: "مدیریت گونه‌های محصول", defaultRole: "staff" }
    ]
  },
  {
    id: "categories",
    label: "دسته‌بندی‌ها",
    description: "دسته‌های فروشگاه و ترتیب نمایش آن‌ها",
    permissions: [
      { key: "categories.view", label: "دیدن دسته‌بندی‌ها", defaultRole: "staff" },
      { key: "categories.create", label: "ساخت دستهٔ تازه", defaultRole: "staff" },
      { key: "categories.edit", label: "ویرایش و ترتیب دسته‌ها", defaultRole: "staff" },
      { key: "categories.delete", label: "حذف دسته", defaultRole: "admin" }
    ]
  },
  {
    id: "inventory",
    label: "موجودی روزانه",
    description: "برنامهٔ تولید روز و باقی‌ماندهٔ موجودی هر محصول",
    permissions: [
      { key: "inventory.view", label: "دیدن موجودی روزانه", defaultRole: "staff" },
      { key: "inventory.edit", label: "تغییر برنامهٔ تولید روزانه", defaultRole: "staff" }
    ]
  },
  {
    id: "waste",
    label: "ضایعات نان",
    description: "ثبت و بررسی ضایعات روزانه به تفکیک محصول و دلیل",
    permissions: [
      { key: "waste.view", label: "دیدن ضایعات نان", defaultRole: "staff" },
      { key: "waste.create", label: "ثبت ضایعات تازه", defaultRole: "staff" },
      { key: "waste.delete", label: "حذف ردیف ضایعات", defaultRole: "staff" }
    ]
  },
  {
    id: "flour",
    label: "دفتر تحویل آرد",
    description: "تحویل‌های آرد با تأمین‌کننده، تعداد کیسه، وزن و شمارهٔ لات",
    permissions: [
      { key: "flour.view", label: "دیدن دفتر تحویل آرد", defaultRole: "staff" },
      { key: "flour.create", label: "ثبت تحویل آرد تازه", defaultRole: "staff" },
      { key: "flour.delete", label: "حذف ردیف تحویل آرد", defaultRole: "staff" }
    ]
  },
  {
    id: "quality",
    label: "کنترل کیفیت نان",
    description: "ثبت نمره‌های پخت و رنگ، نمک، بافت و وزن هر محصول",
    permissions: [
      { key: "quality.view", label: "دیدن کنترل کیفیت نان", defaultRole: "staff" },
      { key: "quality.create", label: "ثبت کنترل کیفیت تازه", defaultRole: "staff" },
      { key: "quality.edit", label: "ویرایش کنترل کیفیت", defaultRole: "staff" },
      { key: "quality.delete", label: "حذف کنترل کیفیت", defaultRole: "staff" }
    ]
  },
  {
    id: "delivery_capacity",
    label: "ظرفیت تحویل",
    description: "سقف سفارش هر روز، روش تحویل و بازهٔ زمانی",
    permissions: [
      { key: "delivery_capacity.view", label: "دیدن ظرفیت بازه‌های تحویل", defaultRole: "admin" },
      { key: "delivery_capacity.edit", label: "تغییر ظرفیت بازه‌های تحویل", defaultRole: "admin" }
    ]
  },
  {
    id: "delivery_blackouts",
    label: "روزهای بدون تحویل",
    description: "بستن روز یا بازه‌های تحویل برای حضوری یا پیک",
    permissions: [
      { key: "delivery_blackouts.view", label: "دیدن روزهای بدون تحویل", defaultRole: "admin" },
      { key: "delivery_blackouts.create", label: "ثبت روز یا بازهٔ بسته", defaultRole: "admin" },
      { key: "delivery_blackouts.edit", label: "ویرایش روز بدون تحویل", defaultRole: "admin" },
      { key: "delivery_blackouts.delete", label: "حذف روز بدون تحویل", defaultRole: "admin" }
    ]
  },
  {
    id: "delivery_zones",
    label: "محدوده‌های ارسال",
    description: "محدوده‌های پیک و فعال‌بودن پرداخت در محل برای هر محدوده",
    permissions: [
      { key: "delivery_zones.view", label: "دیدن محدوده‌های ارسال", defaultRole: "admin" },
      { key: "delivery_zones.edit", label: "تغییر پرداخت در محل محدوده‌ها", defaultRole: "admin" }
    ]
  },
  {
    id: "orders",
    label: "سفارش‌ها",
    description: "فهرست و جزئیات سفارش‌ها، وضعیت، پرداخت، رسید، پیامک و سفارش تلفنی",
    permissions: [
      { key: "orders.view", label: "دیدن سفارش‌ها و جزئیات", defaultRole: "accountant" },
      { key: "orders.create_phone", label: "ثبت سفارش تلفنی", defaultRole: "accountant" },
      { key: "orders.status", label: "تغییر وضعیت سفارش", defaultRole: "accountant" },
      { key: "orders.notes", label: "افزودن یادداشت داخلی سفارش", defaultRole: "accountant" },
      { key: "orders.sms", label: "ارسال پیامک سفارش", defaultRole: "accountant" },
      { key: "orders.receipt", label: "بررسی، تأیید یا رد رسید پرداخت", defaultRole: "accountant" },
      { key: "orders.paid", label: "ثبت پرداخت سفارش", defaultRole: "accountant" },
      { key: "orders.refund", label: "بازپرداخت و برگشت پرداخت", defaultRole: "accountant" }
    ]
  },
  {
    id: "pos",
    label: "فروش حضوری",
    description: "پنل صندوق پیشخوان، ثبت فروش حضوری، رسید، ابطال و بستن شیفت",
    permissions: [
      { key: "pos.sell", label: "فروش حضوری در صندوق", defaultRole: "staff" },
      { key: "pos.void", label: "ابطال و مرجوعی فروش حضوری", defaultRole: "staff" },
      { key: "pos.shift", label: "بازکردن و بستن شیفت صندوق حضوری", defaultRole: "staff" },
      { key: "pos.discount", label: "تخفیف دستی در فروش حضوری", defaultRole: "admin" }
    ]
  },
  {
    id: "cash_drawer",
    label: "صندوق روز",
    description: "نقد دریافت‌شده، تحویل به پیک، بستن و بازگشایی حساب روز",
    permissions: [
      { key: "cash_drawer.view", label: "دیدن صندوق روز", defaultRole: "staff" },
      { key: "cash_drawer.mark", label: "علامت نقد دریافت شد و تحویل به پیک", defaultRole: "staff" },
      { key: "cash_drawer.close", label: "بستن حساب روز", defaultRole: "staff" },
      { key: "cash_drawer.reopen", label: "بازگشایی حساب بسته‌شده", defaultRole: "super_admin" }
    ]
  },
  {
    id: "bake_board",
    label: "تختهٔ پخت امروز",
    description: "سفارش‌های امروز به تفکیک بازهٔ تحویل و تغییر وضعیت پخت",
    permissions: [
      { key: "bake_board.view", label: "دیدن تختهٔ پخت امروز", defaultRole: "staff" },
      { key: "bake_board.status", label: "تغییر وضعیت سفارش روی تختهٔ پخت", defaultRole: "staff" }
    ]
  },
  {
    id: "subscriptions",
    label: "اشتراک نان",
    description: "اشتراک‌های هفتگی و ماهانهٔ مشتریان و پیش‌نویس‌های ساخته‌شده",
    permissions: [
      { key: "subscriptions.view", label: "دیدن اشتراک‌های نان", defaultRole: "accountant" }
    ]
  },
  {
    id: "customers",
    label: "مشتریان",
    description: "فهرست مشتریان، خریدها، امتیاز وفاداری و وضعیت حساب",
    permissions: [
      { key: "customers.view", label: "دیدن مشتریان و جزئیات خرید", defaultRole: "staff" },
      { key: "customers.edit", label: "ویرایش، مسدودسازی و ویژه‌کردن مشتری", defaultRole: "staff" }
    ]
  },
  {
    id: "wholesale",
    label: "حساب‌های عمده",
    description: "تنظیم روش پرداخت، سقف اعتبار و مهلت تسویهٔ خریداران عمده",
    permissions: [
      { key: "wholesale.manage", label: "مدیریت شرایط حساب و اعتبار خریدار عمده", defaultRole: "admin" }
    ]
  },
  {
    id: "discounts",
    label: "تخفیف‌ها",
    description: "کدهای تخفیف فروشگاه و قواعد استفاده از آن‌ها",
    permissions: [
      { key: "discounts.view", label: "دیدن کدهای تخفیف", defaultRole: "admin" },
      { key: "discounts.edit", label: "مدیریت کدهای تخفیف", defaultRole: "admin" }
    ]
  },
  {
    id: "blog",
    label: "مجله",
    description: "نوشته‌های مجله، دسته‌ها و انتشار مقاله‌ها",
    permissions: [
      { key: "blog.view", label: "دیدن نوشته‌های مجله", defaultRole: "admin" },
      { key: "blog.create", label: "نوشتن مقالهٔ تازه", defaultRole: "admin" },
      { key: "blog.edit", label: "ویرایش مقالهٔ مجله", defaultRole: "admin" },
      { key: "blog.delete", label: "حذف مقالهٔ مجله", defaultRole: "admin" }
    ]
  },
  {
    id: "pages",
    label: "صفحه‌های ثابت",
    description: "صفحه‌های معرفی، حقوقی و اطلاعاتی سایت",
    permissions: [
      { key: "pages.view", label: "دیدن صفحه‌های ثابت", defaultRole: "staff" },
      { key: "pages.create", label: "ساخت صفحهٔ ثابت", defaultRole: "admin" },
      { key: "pages.edit", label: "ویرایش صفحه‌های ثابت", defaultRole: "admin" },
      { key: "pages.delete", label: "حذف صفحهٔ ثابت", defaultRole: "admin" }
    ]
  },
  {
    id: "faqs",
    label: "پرسش‌های متداول",
    description: "پرسش و پاسخ‌های صفحهٔ راهنما",
    permissions: [
      { key: "faqs.view", label: "دیدن پرسش‌های متداول", defaultRole: "staff" },
      { key: "faqs.create", label: "افزودن پرسش تازه", defaultRole: "staff" },
      { key: "faqs.edit", label: "ویرایش پرسش‌ها", defaultRole: "staff" },
      { key: "faqs.delete", label: "حذف پرسش", defaultRole: "admin" }
    ]
  },
  {
    id: "testimonials",
    label: "بازخورد مشتریان",
    description: "تأیید، رد و ویرایش بازخوردهای مشتریان",
    permissions: [
      { key: "testimonials.view", label: "دیدن بازخورد مشتریان", defaultRole: "staff" },
      { key: "testimonials.moderate", label: "تأیید، رد و ویرایش بازخوردها", defaultRole: "admin" }
    ]
  },
  {
    id: "reviews",
    label: "نظرهای محصولات",
    description: "بررسی و پاسخ به نظرهای خریداران محصولات",
    permissions: [
      { key: "reviews.view", label: "دیدن نظرهای محصولات", defaultRole: "staff" },
      { key: "reviews.moderate", label: "تأیید، پاسخ و حذف نظرها", defaultRole: "admin" }
    ]
  },
  {
    id: "reports",
    label: "گزارش‌ها",
    description: "گزارش‌های بازهٔ جلالی، نمودارها و خروجی CSV",
    permissions: [
      { key: "reports.view", label: "دیدن گزارش‌ها و دریافت CSV", defaultRole: "accountant" }
    ]
  },
  {
    id: "settings",
    label: "تنظیمات",
    description: "تنظیمات کسب‌وکار، پرداخت، ارسال و شبکه‌های اجتماعی",
    permissions: [
      { key: "settings.view", label: "دیدن تنظیمات", defaultRole: "admin" },
      { key: "settings.edit", label: "ویرایش تنظیمات کسب‌وکار", defaultRole: "admin" }
    ]
  },
  {
    id: "team",
    label: "تیم و مجوزها",
    description: "اعضای پنل، نقش‌ها و مجوزهای دقیق دسترسی",
    permissions: [
      { key: "users.view", label: "دیدن اعضای تیم", defaultRole: "super_admin" },
      { key: "users.manage", label: "ساخت، تغییر نقش و غیرفعال‌سازی اعضا", defaultRole: "super_admin" },
      { key: "permissions.manage", label: "مدیریت مجوزهای دقیق اعضا", defaultRole: "super_admin" }
    ]
  },
  {
    id: "alerts",
    label: "هشدارهای امروز",
    description: "مرکز هشدارهای کاری امروز برای مدیران و کارکنان",
    permissions: [
      { key: "alerts.view", label: "دیدن مرکز هشدارهای امروز", defaultRole: "staff" }
    ]
  },
  {
    id: "bakeries",
    label: "نانوایی‌های کاشمر",
    description: "فهرست نانوایی‌های طرف قرارداد B2B، ساعت کاری، موجودی محصولات و درخواست‌های عمده",
    permissions: [
      { key: "bakeries.view", label: "دیدن نانوایی‌های کاشمر و درخواست‌های B2B", defaultRole: "staff" },
      { key: "bakeries.edit", label: "ویرایش، افزودن و حذف نانوایی و محصولات", defaultRole: "staff" }
    ]
  },
  {
    id: "audit",
    label: "دفتر حسابرسی",
    description: "تاریخچهٔ اقدام‌های مدیران پنل",
    permissions: [
      { key: "audit.view", label: "دیدن دفتر حسابرسی", defaultRole: "admin" }
    ]
  },
  {
    id: "files",
    label: "فایل‌ها و بارگذاری",
    description: "بارگذاری تصاویر محصولات و فایل‌های پنل",
    permissions: [
      { key: "upload.create", label: "بارگذاری تصویر و فایل", defaultRole: "staff" }
    ]
  }
];

export const ALL_PERMISSIONS: PermissionDefinition[] = PERMISSION_GROUPS.flatMap((group) => group.permissions);
export const ALL_PERMISSION_KEYS: string[] = ALL_PERMISSIONS.map((permission) => permission.key);
export const PERMISSION_MAP: Map<string, PermissionDefinition> = new Map(
  ALL_PERMISSIONS.map((permission) => [permission.key, permission])
);

export function permissionLabel(key: string): string {
  return PERMISSION_MAP.get(key)?.label ?? key;
}

export function defaultPermissionsForRole(role: AdminRole): string[] {
  if (role === "super_admin") return [...ALL_PERMISSION_KEYS];
  return ALL_PERMISSIONS
    .filter((permission) => roleRank[permission.defaultRole] <= roleRank[role])
    .map((permission) => permission.key);
}

export function hasAdminPermission(
  admin: { role: AdminRole; permissions?: string[] | null },
  permission: string
): boolean {
  if (admin.role === "super_admin") return true;
  if (!PERMISSION_MAP.has(permission)) return true;
  if (Array.isArray(admin.permissions)) {
    if (admin.permissions.includes("*")) return true;
    const moduleKey = permission.split(".")[0];
    return admin.permissions.includes(permission) || admin.permissions.includes(`${moduleKey}.*`);
  }
  return defaultPermissionsForRole(admin.role).includes(permission);
}

export function normalizeStoredPermissions(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const keys = value.filter((item): item is string => typeof item === "string");
  const known = keys.filter((key) => key === "*" || PERMISSION_MAP.has(key));
  return [...new Set(known)];
}

export function navPermissionForHref(href: string): string | null {
  switch (href) {
    case "/admin": return "dashboard.view";
    case "/pos": return "pos.sell";
    case "/admin/products": return "products.view";
    case "/admin/inventory": return "inventory.view";
    case "/admin/waste": return "waste.view";
    case "/admin/flour": return "flour.view";
    case "/admin/quality": return "quality.view";
    case "/admin/delivery-capacity": return "delivery_capacity.view";
    case "/admin/delivery-blackouts": return "delivery_blackouts.view";
    case "/admin/orders": return "orders.view";
    case "/admin/orders/calendar": return "orders.view";
    case "/admin/couriers": return "orders.view";
    case "/admin/sms/inbox": return "orders.view";
    case "/admin/sms": return "orders.view";
    case "/admin/cash-drawer": return "cash_drawer.view";
    case "/admin/bake-board": return "bake_board.view";
    case "/admin/subscriptions": return "subscriptions.view";
    case "/admin/customers": return "customers.view";
    case "/admin/discounts": return "discounts.view";
    case "/admin/blog": return "blog.view";
    case "/admin/pages": return "pages.view";
    case "/admin/faqs": return "faqs.view";
    case "/admin/testimonials": return "testimonials.view";
    case "/admin/reviews": return "reviews.view";
    case "/admin/reports": return "reports.view";
    case "/admin/settings": return "settings.view";
    case "/admin/users": return "users.view";
    case "/admin/permissions": return "permissions.manage";
    case "/admin/alerts": return "alerts.view";
    case "/admin/bakeries": return "bakeries.view";
    case "/admin/b2b": return "wholesale.manage";
    case "/admin/audit": return "audit.view";
    default: return null;
  }
}

function apiPermission(pathname: string, method: string): string | null {
  const rest = pathname.slice("/api/admin/".length).replace(/\/+$/, "");
  const segments = rest.split("/").filter(Boolean);
  const first = segments[0] ?? "";
  const verb = method.toUpperCase();
  const action = verb === "GET" ? "view" : verb === "DELETE" ? "delete" : verb === "POST" ? "create" : "edit";

  if (first === "phone-orders") return "orders.create_phone";
  if (first === "orders") {
    if (verb === "GET" && segments.length === 1) return "orders.view";
    if (segments.includes("status")) return "orders.status";
    if (segments.includes("cancel")) return "orders.status";
    if (segments.includes("courier")) return "orders.status";
    if (segments.includes("notes")) return "orders.notes";
    if (segments.includes("sms")) return "orders.sms";
    if (segments.includes("reminders")) return "orders.sms";
    if (segments.includes("paid")) return "orders.paid";
    if (segments.includes("receipt")) return "orders.receipt";
    if (segments.includes("refund")) return "orders.refund";
    return "orders.view";
  }
  if (first === "sms") {
    if (segments.includes("delivery") || segments.includes("status") || segments.includes("inbox")) return "orders.view";
    if (segments.includes("keys")) return "orders.sms";
    return "orders.sms";
  }
  if (first === "cash-drawer") {
    if (verb === "GET" && segments.length === 1) return "cash_drawer.view";
    if (segments.includes("close")) return "cash_drawer.close";
    if (segments.includes("reopen")) return "cash_drawer.reopen";
    if (segments.includes("courier-handovers")) return "cash_drawer.mark";
    return "cash_drawer.mark";
  }
  if (first === "bake-board") return verb === "GET" ? "bake_board.view" : "bake_board.status";
  if (first === "reports") return "reports.view";
  if (first === "products") {
    if (segments.includes("images")) return "products.images";
    if (segments.includes("variants")) return "products.variants";
    return `products.${action}`;
  }
  if (first === "categories") return `categories.${action}`;
  if (first === "inventory") return verb === "GET" ? "inventory.view" : "inventory.edit";
  if (first === "waste") return `waste.${action}`;
  if (first === "flour") return `flour.${action}`;
  if (first === "quality") return `quality.${action}`;
  if (first === "delivery-capacity") return verb === "GET" ? "delivery_capacity.view" : "delivery_capacity.edit";
  if (first === "delivery-blackouts") return `delivery_blackouts.${action}`;
  if (first === "bakeries") return verb === "GET" ? "bakeries.view" : "bakeries.edit";
  if (first === "couriers") return verb === "GET" ? "orders.view" : "orders.status";
  if (first === "b2b" || first === "b2b-settings") return "wholesale.manage";
  if (first === "pos") {
    if (verb === "GET") return "pos.sell";
    if (segments.includes("shift")) return "pos.shift";
    if (segments.includes("void")) return "pos.void";
    return "pos.discount";
  }
  if (first === "delivery-zones") return verb === "GET" ? "delivery_zones.view" : "delivery_zones.edit";
  if (first === "discounts") return verb === "GET" ? "discounts.view" : "discounts.edit";
  if (first === "settings") return verb === "GET" ? "settings.view" : "settings.edit";
  if (first === "users") return verb === "GET" ? "users.view" : "users.manage";
  if (first === "permissions") return "permissions.manage";
  if (first === "upload") return "upload.create";
  if (first === "blog") return `blog.${action}`;
  if (first === "pages") return `pages.${action}`;
  if (first === "faqs") return `faqs.${action}`;
  if (first === "testimonials") return verb === "GET" ? "testimonials.view" : "testimonials.moderate";
  if (first === "reviews") return verb === "GET" ? "reviews.view" : "reviews.moderate";
  if (first === "customers") {
    if (segments.includes("wholesale-terms")) return "wholesale.manage";
    return verb === "GET" ? "customers.view" : "customers.edit";
  }
  return null;
}

function pagePermission(pathname: string): string | null {
  if (pathname === "/admin" || pathname === "/admin/") return "dashboard.view";
  if (!pathname.startsWith("/admin/")) return null;
  const segments = pathname.slice("/admin/".length).replace(/\/+$/, "").split("/").filter(Boolean);
  const first = segments[0] ?? "";
  if (first === "login" || first === "no-access") return null;
  if (first === "products") {
    if (segments[1] === "new") return "products.create";
    if (segments[1]) return "products.edit";
    return "products.view";
  }
  if (first === "categories") return "categories.view";
  if (first === "inventory") return "inventory.view";
  if (first === "waste") return "waste.view";
  if (first === "flour") return "flour.view";
  if (first === "quality") return "quality.view";
  if (first === "delivery-capacity") return "delivery_capacity.view";
  if (first === "delivery-blackouts") return "delivery_blackouts.view";
  if (first === "bakeries") return "bakeries.view";
  if (first === "b2b") return "wholesale.manage";
  if (first === "orders") {
    if (segments[1] === "phone") return "orders.create_phone";
    return "orders.view";
  }
  if (first === "couriers") return "orders.view";
  if (first === "cash-drawer") return "cash_drawer.view";
  if (first === "sms") return "orders.view";
  if (first === "bake-board") return "bake_board.view";
  if (first === "subscriptions") return "subscriptions.view";
  if (first === "customers") return "customers.view";
  if (first === "discounts") return "discounts.view";
  if (first === "blog") {
    if (segments[1] === "new") return "blog.create";
    if (segments[1]) return "blog.edit";
    return "blog.view";
  }
  if (first === "pages") return "pages.view";
  if (first === "faqs") return "faqs.view";
  if (first === "testimonials") return "testimonials.view";
  if (first === "reviews") return "reviews.view";
  if (first === "reports") return "reports.view";
  if (first === "settings") return "settings.view";
  if (first === "users") return "users.view";
  if (first === "permissions") return "permissions.manage";
  if (first === "alerts") return "alerts.view";
  if (first === "audit") return "audit.view";
  return null;
}

export function permissionForPath(pathname: string, method = "GET"): string | null {
  if (!pathname) return null;
  if (pathname.startsWith("/api/admin/")) return apiPermission(pathname, method);
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return pagePermission(pathname);
  return null;
}

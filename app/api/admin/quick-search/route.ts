import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export type QuickSearchResult = {
  type: "order" | "customer" | "product";
  id: string;
  title: string;
  subtitle: string;
  href: string;
};

/**
 * جست‌وجوی زندهٔ پنل برای ⌘K: سفارش‌ها، مشتریان و محصولات با همان مجوزهای
 * بخش‌های خودشان؛ حداکثر پنج نتیجه از هر گروه و بدون صفحه یا جدول تازه.
 */
export async function GET(request: Request) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const raw = new URL(request.url).searchParams.get("q") ?? "";
  const q = raw.trim().slice(0, 60);
  if (q.length < 2) {
    return NextResponse.json({ ok: true, groups: { orders: [], customers: [], products: [] } }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const like = `%${q.replace(/[%_]/g, "")}%`;
  const admin = guard.admin;
  const canOrders = hasAdminPermission(admin, "orders.view");
  const canCustomers = hasAdminPermission(admin, "customers.view");
  const canProducts = hasAdminPermission(admin, "products.view");

  const [ordersRes, customersRes, productsRes] = await Promise.all([
    canOrders
      ? supabase
          .from("orders")
          .select("id, order_number, customer_name, customer_phone, status, total")
          .or(`order_number.ilike.${like},customer_phone.ilike.${like},customer_name.ilike.${like}`)
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [], error: null }),
    canCustomers
      ? supabase
          .from("customers")
          .select("id, full_name, phone")
          .or(`full_name.ilike.${like},phone.ilike.${like}`)
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [], error: null }),
    canProducts
      ? supabase
          .from("products")
          .select("id, name, slug")
          .or(`name.ilike.${like},slug.ilike.${like}`)
          .order("name")
          .limit(5)
      : Promise.resolve({ data: [], error: null })
  ]);

  const groups = {
    orders: ((ordersRes.data ?? []) as any[]).map((row) => ({
      type: "order" as const,
      id: String(row.id),
      title: String(row.order_number ?? ""),
      subtitle: `${row.customer_name ?? ""} · ${row.customer_phone ?? ""} · ${Number(row.total || 0).toLocaleString("fa-IR")} تومان`,
      href: `/admin/orders/${row.id}`
    })),
    customers: ((customersRes.data ?? []) as any[]).map((row) => ({
      type: "customer" as const,
      id: String(row.id),
      title: String(row.full_name ?? "مشتری"),
      subtitle: String(row.phone ?? ""),
      href: `/admin/customers/${row.id}`
    })),
    products: ((productsRes.data ?? []) as any[]).map((row) => ({
      type: "product" as const,
      id: String(row.id),
      title: String(row.name ?? ""),
      subtitle: String(row.slug ?? ""),
      href: `/admin/products/${row.id}`
    }))
  };

  return NextResponse.json({ ok: true, groups }, { headers: { "Cache-Control": "private, no-store" } });
}

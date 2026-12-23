import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { tehranToday } from "@/lib/admin/tehran";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import { SUBSCRIPTION_WEEKDAYS } from "@/lib/subscriptions";
import { loadBakeries } from "@/lib/bakeries";
import {
  effectiveB2BWeeklyDraftStatus,
  loadApprovedB2BBuyer,
  parseB2BWeeklyDraftItems,
  type ApprovedB2BBuyer,
  type B2BWeeklyBakeryOption,
  type B2BWeeklyDraftData,
  type B2BWeeklyDraftStatus,
  type B2BWeeklyOrderData,
  type B2BWeeklyOrderStatus
} from "@/lib/b2b-weekly";
import B2BWeeklyOrderManager from "@/components/account/B2BWeeklyOrderManager";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "سفارش هفتگی عمده",
  robots: { index: false, follow: false }
};

export default async function B2BWeeklyOrderPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/b2b/weekly");
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return (
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6">
        <p role="alert" className="rounded-xl bg-tart-gold/12 p-4 text-sm leading-7 text-tart-brown">
          {missingConfigMessage()}
        </p>
      </div>
    );
  }

  let buyer: ApprovedB2BBuyer | null = null;
  let buyerError = "";
  try {
    buyer = await loadApprovedB2BBuyer(supabase, {
      id: session.customer.id,
      phone: session.customer.phone,
      fullName: session.customer.full_name
    });
  } catch (error) {
    buyerError = error instanceof Error ? error.message : "بررسی تأیید خریدار عمده انجام نشد؛ دوباره تلاش کنید.";
  }

  if (buyerError) {
    return (
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6">
        <p role="alert" className="rounded-xl bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">{buyerError}</p>
      </div>
    );
  }

  if (!buyer) {
    return (
      <div className="mx-auto max-w-2xl space-y-5" aria-labelledby="b2b-weekly-title">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">خرید عمده</p>
          <h2 id="b2b-weekly-title" className="mt-1 text-2xl font-extrabold">سفارش هفتگی عمده</h2>
        </div>
        <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h3 className="text-base font-extrabold">این بخش فقط برای خریداران تأییدشدهٔ عمده است.</h3>
          <p className="mt-2 text-sm leading-7 text-tart-muted">
            ابتدا در صفحهٔ عمده‌فروشی، نانوایی و اقلام موردنیاز را ثبت کنید تا نانوایی درخواست شما را بپذیرد؛
            سپس با همان شمارهٔ موبایل وارد حساب شوید و سفارش هفتگی ثابت خود را فعال کنید.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/b2b" className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
              رفتن به نانوایی‌های کاشمر
            </Link>
            <Link href="/account" className="rounded-full border border-tart-charcoal/10 bg-white px-5 py-2.5 text-xs font-bold text-tart-charcoal">
              بازگشت به حساب
            </Link>
          </div>
        </div>
      </div>
    );
  }

  let bakeries: B2BWeeklyBakeryOption[] = [];
  let bakeryError = "";
  try {
    const list = await loadBakeries();
    bakeries = list.map((bakery) => ({
      slug: bakery.slug,
      name: bakery.name,
      products: bakery.products.map((product) => ({
        bread: product.bread,
        name: product.name,
        wholesalePrice: Number(product.wholesalePrice) || 0,
        stock: Number(product.stock) || 0,
        wholesaleCapacity: Number(product.wholesaleCapacity) || 0
      }))
    }));
  } catch (error) {
    bakeryError = error instanceof Error ? error.message : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ دوباره تلاش کنید.";
  }

  const today = tehranToday();
  let weeklyOrder: B2BWeeklyOrderData | null = null;
  let drafts: B2BWeeklyDraftData[] = [];
  let dataError = "";

  if (!bakeryError) {
    const { data: orderRow, error: orderError } = await supabase
      .from("b2b_weekly_orders")
      .select("id, business_name, phone, bakery_slug, bakery_name, status, delivery_method, delivery_time_slot, delivery_address, created_at")
      .eq("customer_id", session.customer.id)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (orderError) {
      dataError = "خواندن سفارش هفتگی عمده انجام نشد؛ دوباره تلاش کنید.";
    } else if (orderRow) {
      const [itemsResult, daysResult, draftsResult] = await Promise.all([
        supabase
          .from("b2b_weekly_order_items")
          .select("id, product_name, bread, qty, wholesale_price")
          .eq("weekly_order_id", orderRow.id)
          .order("created_at"),
        supabase
          .from("b2b_weekly_order_days")
          .select("weekday")
          .eq("weekly_order_id", orderRow.id)
          .order("weekday"),
        supabase
          .from("b2b_weekly_order_drafts")
          .select("id, weekly_order_id, delivery_date, weekday, status, items, total, expires_at, reminder_sent_at, confirmed_at, rejected_at")
          .eq("weekly_order_id", orderRow.id)
          .gte("delivery_date", today)
          .order("delivery_date", { ascending: true })
          .limit(30)
      ]);
      if (itemsResult.error || daysResult.error || draftsResult.error) {
        dataError = "خواندن سفارش هفتگی عمده انجام نشد؛ دوباره تلاش کنید.";
      } else {
        const itemRows = (itemsResult.data ?? []) as any[];
        weeklyOrder = {
          id: String(orderRow.id),
          businessName: String(orderRow.business_name ?? buyer.businessName),
          phone: String(orderRow.phone ?? buyer.phone),
          bakerySlug: String(orderRow.bakery_slug ?? ""),
          bakeryName: String(orderRow.bakery_name ?? ""),
          status: (orderRow.status === "paused" ? "paused" : "active") as B2BWeeklyOrderStatus,
          deliveryMethod: orderRow.delivery_method === "courier" ? "courier" : "pickup",
          deliveryTimeSlot: String(orderRow.delivery_time_slot ?? ""),
          deliveryAddress: orderRow.delivery_address ? String(orderRow.delivery_address) : null,
          weekdays: ((daysResult.data ?? []) as { weekday: number }[]).map((row) => Number(row.weekday)),
          items: itemRows.map((row) => ({
            id: String(row.id),
            productName: String(row.product_name ?? ""),
            bread: String(row.bread ?? "other"),
            qty: Number(row.qty) || 0,
            wholesalePrice: Number(row.wholesale_price) || 0
          })),
          createdAt: String(orderRow.created_at ?? "")
        };

        drafts = ((draftsResult.data ?? []) as any[]).map((row) => {
          const storedStatus = String(row.status ?? "pending") as B2BWeeklyDraftStatus;
          const expiresAt = String(row.expires_at ?? "");
          const status = effectiveB2BWeeklyDraftStatus(storedStatus, expiresAt);
          const items = parseB2BWeeklyDraftItems(row.items);
          return {
            id: String(row.id),
            weeklyOrderId: String(row.weekly_order_id ?? weeklyOrder!.id),
            deliveryDate: String(row.delivery_date ?? ""),
            weekday: Number(row.weekday) || 0,
            status,
            items,
            total: Number(row.total ?? items.reduce((sum: number, item: any) => sum + item.wholesalePrice * item.qty, 0)) || 0,
            expiresAt,
            reminderSentAt: row.reminder_sent_at ? String(row.reminder_sent_at) : null,
            confirmedAt: row.confirmed_at ? String(row.confirmed_at) : null,
            rejectedAt: row.rejected_at ? String(row.rejected_at) : null
          };
        });
      }
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-bold text-tart-red-dark">خرید عمده</p>
        <h2 className="mt-1 text-2xl font-extrabold">سفارش هفتگی عمده</h2>
        <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
          سبد ثابت نان، روزهای هفته و بازهٔ تحویل را با یک نانوایی انتخاب کنید؛ برای هر روز انتخابی، پیش‌نویس سفارش
          ساخته می‌شود تا پیش از مهلت آن را تأیید یا رد کنید و نانوایی برنامهٔ هفتهٔ آینده را ببیند.
        </p>
      </div>

      {(bakeryError || dataError) && (
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">
          {bakeryError || dataError}
        </p>
      )}

      {!bakeryError && !dataError && (
        <B2BWeeklyOrderManager
          buyer={buyer}
          bakeries={bakeries}
          weeklyOrder={weeklyOrder}
          drafts={drafts}
          today={today}
          slots={DELIVERY_SLOTS}
          weekdays={SUBSCRIPTION_WEEKDAYS}
        />
      )}
    </div>
  );
}

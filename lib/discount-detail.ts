import type { DbClient } from "@/lib/db-client";
import { formatJalali } from "@/lib/jalali";

export type DiscountCustomerType = "new" | "returning" | "guest";

export type DiscountUsageRow = {
  id: string;
  order_id: string | null;
  order_number: string;
  customer_name: string;
  customer_type: DiscountCustomerType;
  discount_amount: number;
  order_total: number;
  used_at: string;
  used_at_label: string;
};

export type DiscountDetail = {
  id: string;
  code: string;
  title: string | null;
  type: string;
  value: number;
  max_discount_amount: number | null;
  is_active: boolean;
  used_count: number;
  max_uses: number | null;
  starts_at: string | null;
  expires_at: string | null;
};

export type DiscountDetailData = {
  discount: DiscountDetail;
  usage: DiscountUsageRow[];
  totals: {
    ordersUsed: number;
    totalDiscount: number;
    revenue: number;
    averageOrder: number;
    newCustomers: number;
    returningCustomers: number;
    guestRedemptions: number;
  };
};

type UsageRecord = {
  id: string;
  order_id: string | null;
  customer_id: string | null;
  discount_amount: number;
  used_at: string;
};

type UsageOrder = {
  id: string;
  order_number: string;
  customer_name: string | null;
  total: number;
  customer_id: string | null;
  created_at: string;
};

function chunks<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) result.push(values.slice(index, index + size));
  return result;
}

function tehranTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(parsed);
}

/** جزئیات یک کد تخفیف همراه با همهٔ مصرف‌ها و جمع‌های آن */
export async function loadDiscountDetail(supabase: DbClient, id: string): Promise<DiscountDetailData | null> {
  const { data: discountRow, error: discountError } = await supabase
    .from("discount_codes")
    .select("id, code, title, type, value, max_discount_amount, is_active, used_count, max_uses, starts_at, expires_at")
    .eq("id", id)
    .maybeSingle();
  if (discountError) throw new Error("کد تخفیف بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
  if (!discountRow) return null;

  const discount: DiscountDetail = {
    id: discountRow.id,
    code: discountRow.code,
    title: discountRow.title ?? null,
    type: discountRow.type,
    value: Number(discountRow.value) || 0,
    max_discount_amount: discountRow.max_discount_amount === null || discountRow.max_discount_amount === undefined ? null : Number(discountRow.max_discount_amount),
    is_active: Boolean(discountRow.is_active),
    used_count: Number(discountRow.used_count) || 0,
    max_uses: discountRow.max_uses === null || discountRow.max_uses === undefined ? null : Number(discountRow.max_uses),
    starts_at: discountRow.starts_at ?? null,
    expires_at: discountRow.expires_at ?? null
  };

  const usageRecords: UsageRecord[] = [];
  const PAGE = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("discount_usage")
      .select("id, order_id, customer_id, discount_amount, used_at")
      .eq("discount_id", id)
      .order("used_at", { ascending: false })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error("مصرف‌های این کد تخفیف بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    const page = (data ?? []) as UsageRecord[];
    usageRecords.push(...page);
    if (page.length < PAGE) break;
    offset += PAGE;
    if (offset >= 20000) throw new Error("تعداد مصرف‌های این کد زیاد است؛ تاریخچهٔ کامل بارگذاری نشد.");
  }
  if (!usageRecords.length) {
    return {
      discount,
      usage: [],
      totals: { ordersUsed: 0, totalDiscount: 0, revenue: 0, averageOrder: 0, newCustomers: 0, returningCustomers: 0, guestRedemptions: 0 }
    };
  }

  const orderIds = [...new Set(usageRecords.map((row) => row.order_id).filter((value): value is string => Boolean(value)))];
  const orders = new Map<string, UsageOrder>();
  for (const group of chunks(orderIds, 100)) {
    const { data, error } = await supabase
      .from("orders")
      .select("id, order_number, customer_name, total, customer_id, created_at")
      .in("id", group);
    if (error) throw new Error("سفارش‌های این کد تخفیف بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
    for (const order of (data ?? []) as UsageOrder[]) orders.set(order.id, order);
  }

  const customerIds = [...new Set(
    usageRecords
      .map((row) => (row.order_id ? orders.get(row.order_id)?.customer_id ?? row.customer_id : row.customer_id))
      .filter((value): value is string => Boolean(value))
  )];
  const firstOrderAt = new Map<string, number>();
  for (const group of chunks(customerIds, 100)) {
    let customerOffset = 0;
    while (true) {
      const { data, error } = await supabase
        .from("orders")
        .select("id, customer_id, created_at")
        .in("customer_id", group)
        .order("id", { ascending: true })
        .range(customerOffset, customerOffset + 999);
      if (error) throw new Error("سابقهٔ سفارش مشتریان این کد تخفیف بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.");
      const page = (data ?? []) as { id: string; customer_id: string | null; created_at: string }[];
      for (const row of page) {
        if (!row.customer_id) continue;
        const time = new Date(row.created_at).getTime();
        if (Number.isNaN(time)) continue;
        const current = firstOrderAt.get(row.customer_id);
        if (current === undefined || time < current) firstOrderAt.set(row.customer_id, time);
      }
      if (page.length < 1000) break;
      customerOffset += 1000;
      if (customerOffset >= 5000) break;
    }
  }

  let totalDiscount = 0;
  let revenue = 0;
  let newCustomers = 0;
  let returningCustomers = 0;
  let guestRedemptions = 0;

  const usage: DiscountUsageRow[] = usageRecords.map((row) => {
    const order = row.order_id ? orders.get(row.order_id) : undefined;
    const discountAmount = Number(row.discount_amount) || 0;
    const orderTotal = order ? Number(order.total) || 0 : 0;
    const customerId = order?.customer_id ?? row.customer_id ?? null;
    let customerType: DiscountCustomerType = "guest";
    if (customerId) {
      const first = firstOrderAt.get(customerId);
      const usedTime = new Date(order?.created_at ?? row.used_at).getTime();
      if (first !== undefined && !Number.isNaN(usedTime) && usedTime <= first) customerType = "new";
      else customerType = "returning";
    }
    if (customerType === "new") newCustomers += 1;
    else if (customerType === "returning") returningCustomers += 1;
    else guestRedemptions += 1;
    totalDiscount += discountAmount;
    revenue += orderTotal;
    const dateLabel = formatJalali(row.used_at, true);
    const timeLabel = tehranTime(row.used_at);
    return {
      id: row.id,
      order_id: row.order_id ?? null,
      order_number: order?.order_number ?? "—",
      customer_name: order?.customer_name?.trim() || "مهمان",
      customer_type: customerType,
      discount_amount: discountAmount,
      order_total: orderTotal,
      used_at: row.used_at,
      used_at_label: timeLabel ? `${dateLabel} · ${timeLabel}` : dateLabel
    };
  });

  const ordersUsed = usage.length;
  return {
    discount,
    usage,
    totals: {
      ordersUsed,
      totalDiscount,
      revenue,
      averageOrder: ordersUsed ? Math.round(revenue / ordersUsed) : 0,
      newCustomers,
      returningCustomers,
      guestRedemptions
    }
  };
}

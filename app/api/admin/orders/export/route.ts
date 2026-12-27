import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import { tehranToday } from "@/lib/admin/tehran";
import { isDeliveryDate } from "@/lib/delivery-slots";

export const dynamic = "force-dynamic";

const EXPORT_LIMIT = 15;

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};
const paymentLabels: Record<string, string> = {
  pending: "در انتظار", paid: "پرداخت‌شده", failed: "ناموفق", refunded: "برگشت‌خورده", partially_refunded: "برگشت جزئی"
};
const sourceLabels: Record<string, string> = {
  phone: "تلفنی",
  subscription: "اشتراک نان"
};

type OrderRow = {
  order_number: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  delivery_method: string | null;
  delivery_time_slot: string | null;
  delivery_date: string | null;
  status: string | null;
  payment_status: string | null;
  source: string | null;
  total: number | null;
  created_at: string | null;
};

function csvCell(value: string | number): string {
  const text = String(value ?? "");
  const safe = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

function deliverySummary(order: OrderRow): string {
  const method = order.delivery_method === "pickup" ? "حضوری" : "پیک";
  const slot = order.delivery_time_slot ?? "";
  const date = order.delivery_date ? formatJalali(`${order.delivery_date}T12:00:00+03:30`, true) : "";
  return [method, slot, date].filter(Boolean).join(" · ");
}

export async function GET(request: Request) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const params = new URL(request.url).searchParams;
  const q = (params.get("q") ?? "").trim();
  const status = params.get("status") ?? "";
  const payment = params.get("payment") ?? "";
  const day = params.get("day") === "today" ? "today" : "";
  const date = isDeliveryDate(params.get("date") ?? "") ? (params.get("date") ?? "") : "";
  /* رسیدهای کارت‌به‌کارت در انتظار بررسی، همان فیلتر فهرست سفارش‌ها */
  const receipt = params.get("receipt") === "pending" ? "pending" : "";

  let query = supabase
    .from("orders")
    .select("order_number, customer_name, customer_phone, delivery_method, delivery_time_slot, delivery_date, status, payment_status, source, total, created_at");
  if (q) query = query.or(`order_number.ilike.%${q}%,customer_phone.ilike.%${q}%,customer_name.ilike.%${q}%`);
  if (status) query = query.eq("status", status);
  if (payment) query = query.eq("payment_status", payment);
  if (day === "today") query = query.eq("delivery_date", tehranToday());
  if (date) query = query.eq("delivery_date", date);
  if (receipt === "pending") query = query.in("payment_method", ["card_to_card", "bank_transfer"]).eq("receipt_status", "pending");
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .range(0, EXPORT_LIMIT - 1);
  if (error) return NextResponse.json({ ok: false, message: "گرفتن سفارش‌ها برای خروجی ناموفق بود." }, { status: 500 });

  const orders = (data ?? []) as OrderRow[];
  const rows: (string | number)[][] = [
    ["شماره", "مشتری", "تلفن", "روش و بازهٔ تحویل", "وضعیت", "پرداخت", "منبع", "مبلغ", "تاریخ"],
    ...orders.map((order) => [
      order.order_number ?? "",
      order.customer_name ?? "",
      order.customer_phone ?? "",
      deliverySummary(order),
      statusLabels[order.status ?? ""] ?? order.status ?? "",
      paymentLabels[order.payment_status ?? ""] ?? order.payment_status ?? "",
      sourceLabels[order.source ?? ""] ?? "وب‌سایت",
      formatToman(order.total, false),
      order.created_at ? formatJalali(order.created_at) : "—"
    ])
  ];

  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  const filename = `tart-orders-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store"
    }
  });
}

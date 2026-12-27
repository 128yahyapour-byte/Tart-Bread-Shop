import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { getCourierSession } from "@/lib/courier-panel";
import { tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import { evaluateCourierAvailability, parseZoneIds, workDaysLabel, shiftLabel } from "@/lib/courier-rules";
import CourierLogin from "@/components/courier/CourierLogin";
import CourierPanel, {
  type CourierCashSummary,
  type CourierPanelOrder,
  type CourierPoolOrder,
  type CourierProfile
} from "@/components/courier/CourierPanel";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "پنل پیک موتوری",
  robots: { index: false, follow: false }
};

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده"
};

const paymentLabels: Record<string, string> = {
  online: "پرداخت آنلاین",
  cash_on_delivery: "پرداخت در محل",
  card_to_card: "کارت‌به‌کارت",
  bank_transfer: "حوالهٔ بانکی",
  wholesale_credit: "اعتباری عمده"
};

const SLOT_ORDER: Record<string, number> = {
  "صبح (۶ تا ۱۱)": 0,
  "ظهر (۱۱ تا ۱۶)": 1,
  "عصر (۱۶ تا ۲۱)": 2
};

function dayLabel(date: string | null): string {
  if (!date) return "بدون روز مشخص";
  return formatJalali(`${date}T12:00:00+03:30`, true);
}

export default async function CourierPanelPage() {
  const session = await getCourierSession();
  if (!session) {
    return <CourierLogin />;
  }

  const { courier } = session;
  const supabase = getSupabaseAdmin();
  let todayOrders: CourierPanelOrder[] = [];
  let upcomingOrders: CourierPanelOrder[] = [];
  let doneOrders: CourierPanelOrder[] = [];
  let pool: CourierPoolOrder[] = [];
  let cashSummary: CourierCashSummary = { count: 0, amount: 0, amountLabel: "۰", orders: [] };
  let profile: CourierProfile = {
    fullName: courier.fullName,
    phone: courier.phone,
    vehicle: courier.vehicle,
    statusLabel: "آمادهٔ ارسال",
    reason: null,
    eligible: true,
    workDaysLabel: "همهٔ روزها",
    shiftLabel: "تمام روز",
    maxConcurrent: 3,
    newCount: 0,
    zoneIds: null
  };
  let loadError: string | null = null;

  if (!supabase) {
    loadError = missingConfigMessage();
  } else {
    const today = tehranToday();
    const [ordersResult, courierRowResult, poolResult, cashResult] = await Promise.all([
      supabase
        .from("orders")
        .select(
          "id, order_number, customer_name, customer_phone, delivery_address, delivery_city, delivery_zone_id, delivery_date, delivery_time_slot, delivery_notes, customer_notes, status, payment_method, payment_status, total, is_gift, gift_recipient_name, gift_recipient_phone, courier_assigned_at, courier_delivered_at, delivered_at, created_at, delivery_failed_reason, delivery_failed_at, delivery_proof_path, delivery_proof_note, delivery_recipient_name, courier_cash_handover_id"
        )
        .eq("delivery_person_id", courier.id)
        .eq("delivery_method", "courier")
        .order("delivery_date", { ascending: false })
        .limit(200),
      supabase
        .from("delivery_persons")
        .select("id, full_name, phone, vehicle, is_active, work_days, shift_start, shift_end, zone_ids, max_concurrent, last_seen_at")
        .eq("id", courier.id)
        .maybeSingle(),
      supabase
        .from("orders")
        .select("id, order_number, customer_name, customer_phone, delivery_address, delivery_city, delivery_zone_id, delivery_date, delivery_time_slot, payment_method, total, delivery_notes, created_at")
        .eq("delivery_method", "courier")
        .eq("status", "ready")
        .is("delivery_person_id", null)
        .lte("delivery_date", today)
        .order("delivery_date", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(30),
      supabase
        .from("orders")
        .select("id, order_number, total")
        .eq("delivery_person_id", courier.id)
        .eq("delivery_method", "courier")
        .eq("payment_method", "cash_on_delivery")
        .eq("payment_status", "paid")
        .eq("status", "delivered")
        .is("courier_cash_handover_id", null)
    ]);

    if (ordersResult.error) {
      loadError = "فهرست سفارش‌ها بارگذاری نشد؛ صفحه را تازه کنید یا بعداً دوباره سر بزنید.";
    } else {
      const rows = (ordersResult.data ?? []) as any[];
      const poolRows = (poolResult.data ?? []) as any[];
      const courierRow = (courierRowResult.data ?? null) as any;
      const lastSeenAt = courierRow?.last_seen_at ? new Date(String(courierRow.last_seen_at)).getTime() : 0;

      const zoneIds = [
        ...rows.map((row) => row.delivery_zone_id),
        ...poolRows.map((row) => row.delivery_zone_id)
      ].filter(Boolean);
      const orderIds = [...rows, ...poolRows].map((row) => String(row.id));

      const [itemsResult, zonesResult] = await Promise.all([
        orderIds.length > 0
          ? supabase.from("order_items").select("order_id, product_name, quantity").in("order_id", orderIds).order("id")
          : Promise.resolve({ data: [] as any[] }),
        zoneIds.length > 0
          ? supabase.from("delivery_zones").select("id, name").in("id", zoneIds)
          : Promise.resolve({ data: [] as any[] })
      ]);

      const itemsMap: Record<string, { name: string; quantity: number }[]> = {};
      for (const item of (itemsResult.data ?? []) as any[]) {
        const key = String(item.order_id);
        (itemsMap[key] ??= []).push({
          name: String(item.product_name ?? ""),
          quantity: Number(item.quantity) || 0
        });
      }
      const zoneMap: Record<string, string> = {};
      for (const zone of (zonesResult.data ?? []) as any[]) {
        zoneMap[String(zone.id)] = String(zone.name ?? "");
      }

      const doneCutoff = Date.now() - 3 * 24 * 60 * 60_000;
      const activeLoad = rows.filter((row) => ["new", "confirmed", "baking", "ready", "out_for_delivery"].includes(String(row.status))).length;
      const availability = evaluateCourierAvailability(courierRow ?? {}, { activeLoad });

      const mapped: CourierPanelOrder[] = rows
        .filter((row) => !["cancelled", "returned"].includes(String(row.status)))
        .filter((row) => {
          if (row.status !== "delivered") return true;
          const stamp = row.courier_delivered_at ?? row.delivered_at ?? row.created_at;
          return new Date(String(stamp)).getTime() >= doneCutoff;
        })
        .map((row) => {
          const address = [row.delivery_address, row.delivery_city].filter(Boolean).join("، ");
          const isGift = Boolean(row.is_gift);
          const recipientName = isGift && row.gift_recipient_name ? String(row.gift_recipient_name) : null;
          const recipientPhone = isGift && row.gift_recipient_phone ? String(row.gift_recipient_phone) : null;
          const notes = [row.delivery_notes, row.customer_notes].filter((value) => typeof value === "string" && value.trim());
          const slot = String(row.delivery_time_slot ?? "بدون بازه");
          const assignedAt = row.courier_assigned_at ? new Date(String(row.courier_assigned_at)).getTime() : 0;
          return {
            id: String(row.id),
            orderNumber: String(row.order_number ?? ""),
            customerName: String(row.customer_name ?? ""),
            customerPhone: String(row.customer_phone ?? ""),
            addressLine: address || "نشانی ثبت نشده",
            zoneName: row.delivery_zone_id ? zoneMap[String(row.delivery_zone_id)] ?? null : null,
            mapQuery: `${address || "کاشمر"}، کاشمر`,
            dateLabel: dayLabel(row.delivery_date ? String(row.delivery_date) : null),
            slot,
            status: String(row.status ?? "new"),
            statusLabel: statusLabels[String(row.status)] ?? String(row.status),
            items: itemsMap[String(row.id)] ?? [],
            notes: notes.length > 0 ? notes.join(" · ") : null,
            paymentLabel: paymentLabels[String(row.payment_method)] ?? String(row.payment_method ?? ""),
            cashPending: row.payment_method === "cash_on_delivery" && row.payment_status !== "paid",
            totalLabel: formatToman(Number(row.total) || 0, false),
            isGift,
            giftName: recipientName,
            giftPhone: recipientPhone,
            overdue: Boolean(row.delivery_date && String(row.delivery_date) < today && row.status !== "delivered"),
            recipientPrefill: String(row.gift_recipient_name || row.delivery_recipient_name || row.customer_name || ""),
            assignedAt: row.courier_assigned_at ? String(row.courier_assigned_at) : null,
            isNew: Boolean(assignedAt && assignedAt > lastSeenAt && row.status !== "delivered"),
            hasProof: Boolean(row.delivery_proof_path),
            proofNote: row.delivery_proof_note ? String(row.delivery_proof_note) : null,
            failedReason: row.delivery_failed_reason ? String(row.delivery_failed_reason) : null,
            failedAt: row.delivery_failed_at ? String(row.delivery_failed_at) : null,
            cashHandoverId: row.courier_cash_handover_id ? String(row.courier_cash_handover_id) : null,
            deliveredTo: row.delivery_recipient_name ? String(row.delivery_recipient_name) : null
          };
        });

      const sortBySlot = (a: CourierPanelOrder, b: CourierPanelOrder) =>
        (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9);
      const dateById: Record<string, string> = {};
      for (const row of rows) dateById[String(row.id)] = row.delivery_date ? String(row.delivery_date) : "";

      todayOrders = mapped
        .filter((order) => order.status !== "delivered" && (dateById[order.id] ?? "") <= today)
        .sort(sortBySlot);
      upcomingOrders = mapped
        .filter((order) => order.status !== "delivered" && (dateById[order.id] ?? "") > today)
        .sort(sortBySlot);
      doneOrders = mapped.filter((order) => order.status === "delivered");

      pool = poolRows.map((row) => {
        const address = [row.delivery_address, row.delivery_city].filter(Boolean).join("، ");
        return {
          id: String(row.id),
          orderNumber: String(row.order_number ?? ""),
          customerName: String(row.customer_name ?? ""),
          customerPhone: String(row.customer_phone ?? ""),
          addressLine: address || "نشانی ثبت نشده",
          zoneName: row.delivery_zone_id ? zoneMap[String(row.delivery_zone_id)] ?? null : null,
          zoneId: row.delivery_zone_id ? String(row.delivery_zone_id) : null,
          dateLabel: dayLabel(row.delivery_date ? String(row.delivery_date) : null),
          slot: String(row.delivery_time_slot ?? "بدون بازه"),
          paymentLabel: paymentLabels[String(row.payment_method)] ?? String(row.payment_method ?? ""),
          totalLabel: formatToman(Number(row.total) || 0, false),
          notes: row.delivery_notes ? String(row.delivery_notes) : null,
          overdue: Boolean(row.delivery_date && String(row.delivery_date) < today)
        };
      });

      const cashRows = (cashResult.data ?? []) as { id: string; order_number: string; total: number }[];
      const cashAmount = cashRows.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
      cashSummary = {
        count: cashRows.length,
        amount: cashAmount,
        amountLabel: formatToman(cashAmount, false),
        orders: cashRows.slice(0, 12).map((row) => ({
          id: String(row.id),
          orderNumber: String(row.order_number ?? ""),
          totalLabel: formatToman(Number(row.total) || 0, false)
        }))
      };

      const courierZoneIds = parseZoneIds(courierRow?.zone_ids);
      profile = {
        fullName: courier.fullName,
        phone: courier.phone,
        vehicle: courier.vehicle,
        statusLabel: availability.statusLabel,
        reason: availability.reason,
        eligible: availability.eligible,
        workDaysLabel: workDaysLabel(courierRow?.work_days),
        shiftLabel: shiftLabel(courierRow?.shift_start, courierRow?.shift_end),
        maxConcurrent: Math.max(1, Number(courierRow?.max_concurrent) || 3),
        newCount: mapped.filter((order) => order.isNew).length,
        zoneIds: courierZoneIds.length > 0 ? courierZoneIds : null
      };
    }
  }

  return (
    <CourierPanel
      courier={{ fullName: courier.fullName, phone: courier.phone, vehicle: courier.vehicle }}
      profile={profile}
      todayFa={dayLabel(tehranToday())}
      todayOrders={todayOrders}
      upcomingOrders={upcomingOrders}
      doneOrders={doneOrders}
      pool={pool.filter((order) => !profile.zoneIds || !order.zoneId || profile.zoneIds.includes(order.zoneId))}
      cashSummary={cashSummary}
      loadError={loadError}
    />
  );
}

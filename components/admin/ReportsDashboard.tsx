"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAdminLiveEffect } from "@/components/admin/AdminLive";
import { AdminReportsSkeleton } from "@/components/admin/AdminSkeleton";
import { faNumber, formatToman } from "@/lib/money";

type DailyPoint = { date: string; label: string; orders: number; revenue: number };
type PrepTimeStage = { orders: number; averageMinutes: number | null };
type PrepTimeRow = {
  key: string;
  label: string;
  orders: number;
  confirm: PrepTimeStage;
  ready: PrepTimeStage;
  deliver: PrepTimeStage;
  total: PrepTimeStage;
};
type Report = {
  from: string;
  to: string;
  days: number;
  totals: {
    orders: number;
    paidOrders: number;
    revenue: number;
    averageOrderValue: number;
    previousOrders: number;
    previousRevenue: number;
    ordersChange: number | null;
    revenueChange: number | null;
  };
  daily: DailyPoint[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  topCustomers: { name: string; phone: string; orders: number; revenue: number }[];
  categories: { name: string; revenue: number; quantity: number; orders: number }[];
  heatmap: number[][];
  paymentMethods: { method: string; orders: number; revenue: number }[];
  deliveryMethods: { method: string; orders: number; revenue: number }[];
  orderSources: { source: "web" | "phone" | "subscription"; orders: number; revenue: number; paidOrders: number }[];
  subscriptionSummary: {
    active: number;
    paused: number;
    cancelled: number;
    draftsBuilt: number;
    weeksConfirmed: number;
    weeksSkipped: number;
    paidOrders: number;
    conversionRate: number | null;
  };
  lostDemand: {
    total: number;
    notified: number;
    waiting: number;
    topProducts: { productId: string; name: string; total: number; notified: number; waiting: number }[];
    days: { date: string; label: string; total: number; notified: number; waiting: number }[];
  };
  quality: {
    totalChecks: number;
    overallAverage: number | null;
    products: { productId: string; name: string; checks: number; average: number }[];
    bestProduct: { productId: string; name: string; checks: number; average: number } | null;
    weakestProduct: { productId: string; name: string; checks: number; average: number } | null;
    days: { date: string; label: string; checks: number; average: number }[];
  };
  discounts: {
    totalDiscount: number;
    discountedOrders: number;
    share: number | null;
    codes: { code: string; discount: number; orders: number }[];
    topCodes: { code: string; discount: number; orders: number }[];
    days: { date: string; label: string; discount: number; orders: number }[];
  };
  cancelled: {
    cancelledOrders: number;
    totalOrders: number;
    rate: number | null;
    totalAmount: number;
    reasons: { reason: string; orders: number; amount: number }[];
  };
  newReturning: {
    totalOrders: number;
    newOrders: number;
    returningOrders: number;
    newShare: number | null;
    returningShare: number | null;
    newGroup: { orders: number; paidOrders: number; revenue: number; averageOrderValue: number };
    returningGroup: { orders: number; paidOrders: number; revenue: number; averageOrderValue: number };
    newCustomers: { name: string; phone: string; firstOrderDate: string; firstOrderAt: string }[];
    returnRate: {
      previousMonthLabel: string;
      currentMonthLabel: string;
      previousCustomers: number;
      returningCustomers: number;
      rate: number | null;
    };
  };
  wasteFlour: {
    flourSacks: number;
    flourWeightKg: number;
    wastePieces: number;
    wasteValue: number;
    wasteShare: number | null;
    wasteWeightComplete: boolean;
    wasteProducts: { productId: string; name: string; pieces: number; value: number }[];
    wasteReasons: { reason: string; pieces: number; value: number }[];
  };
  wholesale: {
    totalOrders: number;
    totalSales: number;
    unpaidOrders: number;
    unpaidBalance: number;
    bakerySales: { slug: string; name: string; sales: number; orders: number; quantity: number }[];
    topProducts: { name: string; quantity: number; sales: number }[];
    topBuyers: { businessName: string; phone: string; orders: number; revenue: number }[];
    daily: { date: string; label: string; sales: number; orders: number }[];
  };
  prepTime: {
    measuredOrders: number;
    confirm: PrepTimeStage;
    ready: PrepTimeStage;
    deliver: PrepTimeStage;
    total: PrepTimeStage;
    methods: PrepTimeRow[];
    worstDay: PrepTimeRow | null;
    days: PrepTimeRow[];
  };
  posSales: {
    orders: number;
    revenue: number;
    voidedOrders: number;
    voidedAmount: number;
    discount: number;
    averageOrderValue: number;
    paymentMethods: { method: string; orders: number; revenue: number }[];
    topProducts: { name: string; quantity: number; revenue: number }[];
    days: { date: string; label: string; orders: number; revenue: number }[];
  };
  couriers: {
    deliveries: number;
    failed: number;
    onTime: number;
    late: number;
    cashCollected: number;
    handovers: number;
    handoverAmount: number;
    pendingHandovers: number;
    pendingHandoverAmount: number;
    topCourier: {
      courierId: string;
      name: string;
      deliveries: number;
      avgReadyToPicked: number | null;
      avgPickedToDelivered: number | null;
      onTime: number;
      late: number;
      failed: number;
      cashCollected: number;
      handovers: number;
      handoverAmount: number;
      pendingHandoverAmount: number;
    } | null;
    couriers: {
      courierId: string;
      name: string;
      deliveries: number;
      avgReadyToPicked: number | null;
      avgPickedToDelivered: number | null;
      onTime: number;
      late: number;
      failed: number;
      cashCollected: number;
      handovers: number;
      handoverAmount: number;
      pendingHandoverAmount: number;
    }[];
    days: { date: string; label: string; deliveries: number; failed: number }[];
  };
};

const methodLabels: Record<string, string> = {
  online: "زرین‌پال",
  card_to_card: "کارت‌به‌کارت",
  cash_on_delivery: "پرداخت در محل",
  pickup: "تحویل حضوری",
  courier: "ارسال با پیک"
};
const sourceLabels: Record<string, string> = {
  web: "وب‌سایت",
  phone: "تلفنی",
  subscription: "اشتراک نان"
};
const weekdays = [
  { index: 6, label: "شنبه" }, { index: 0, label: "یکشنبه" }, { index: 1, label: "دوشنبه" },
  { index: 2, label: "سه‌شنبه" }, { index: 3, label: "چهارشنبه" }, { index: 4, label: "پنجشنبه" }, { index: 5, label: "جمعه" }
];
const cardClass = "rounded-2xl border border-tart-charcoal/8 bg-white p-4 sm:p-5";

function Change({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-tart-muted">دورهٔ مبنا ندارد</span>;
  const positive = value >= 0;
  return <span className={`text-xs font-bold ${positive ? "text-tart-green" : "text-tart-red-dark"}`}>{positive ? "▲" : "▼"} {faNumber(Math.abs(value))}٪ نسبت به دورهٔ قبل</span>;
}

function RevenueChart({ points }: { points: DailyPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.revenue));
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
    const y = 208 - (point.revenue / max) * 184;
    return `${x},${y}`;
  });
  const labels = points.length > 1 ? [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]] : points;
  const labelIndexes = points.length > 1 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0];

  return (
    <svg viewBox="0 0 700 250" className="mt-4 h-56 w-full overflow-visible" role="img" aria-labelledby="revenue-chart-title revenue-chart-desc">
      <title id="revenue-chart-title">روند درآمد روزانه</title>
      <desc id="revenue-chart-desc">درآمد سفارش‌های پرداخت‌شده در روزهای انتخاب‌شده؛ مقیاس عمودی تا {formatToman(max, false)}.</desc>
      {[0, 1, 2, 3].map((line) => {
        const y = 24 + line * 61;
        return <line key={line} x1="8" x2="692" y1={y} y2={y} style={{ stroke: "var(--admin-chart-grid)" }} strokeDasharray="3 5" />;
      })}
      {coords.length > 1 && <polyline points={coords.join(" ")} fill="none" style={{ stroke: "var(--admin-chart-line)" }} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {coords.length === 1 && <circle cx="350" cy={208 - (points[0].revenue / max) * 184} r="5" style={{ fill: "var(--admin-chart-line)" }} />}
      {labels.map((point, index) => (
        <text key={`${point.date}-${index}`} x={points.length < 2 ? 350 : 12 + (labelIndexes[index] * 676) / (points.length - 1)} y="240" textAnchor={index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">
          {point.label}
        </text>
      ))}
    </svg>
  );
}

function OrdersChart({ points }: { points: DailyPoint[] }) {
  const max = Math.max(1, ...points.map((point) => point.orders));
  const slot = 676 / Math.max(1, points.length);
  const width = Math.max(1, slot * 0.66);
  return (
    <svg viewBox="0 0 700 250" className="mt-4 h-56 w-full" role="img" aria-labelledby="orders-chart-title orders-chart-desc">
      <title id="orders-chart-title">تعداد سفارش‌های روزانه</title>
      <desc id="orders-chart-desc">تعداد سفارش ثبت‌شده در هر روز؛ بیشترین مقدار روزانه {faNumber(max)} سفارش است.</desc>
      {[0, 1, 2, 3].map((line) => <line key={line} x1="8" x2="692" y1={24 + line * 61} y2={24 + line * 61} style={{ stroke: "var(--admin-chart-grid)" }} strokeDasharray="3 5" />)}
      {points.map((point, index) => {
        const height = (point.orders / max) * 184;
        return <rect key={point.date} x={12 + index * slot + (slot - width) / 2} y={208 - height} width={width} height={Math.max(1, height)} rx={Math.min(3, width / 2)} style={{ fill: "var(--admin-chart-orders)" }}><title>{point.label}: {faNumber(point.orders)} سفارش</title></rect>;
      })}
      {points.length > 0 && <>
        <text x="12" y="240" textAnchor="start" style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">{points[0].label}</text>
        {points.length > 2 && <text x="350" y="240" textAnchor="middle" style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">{points[Math.floor((points.length - 1) / 2)].label}</text>}
        <text x="688" y="240" textAnchor="end" style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">{points[points.length - 1].label}</text>
      </>}
    </svg>
  );
}

function faScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toLocaleString("fa-IR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** نمایش مدت زمان به دقیقه و ساعت؛ برای عدد خالی خط تیره */
function faDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return "—";
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${faNumber(total)} دقیقه`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${faNumber(hours)} ساعت` : `${faNumber(hours)} ساعت و ${faNumber(rest)} دقیقه`;
}

function QualityTrendChart({ points }: { points: { date: string; label: string; average: number }[] }) {
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
    const y = 208 - (Math.max(0, Math.min(5, point.average)) / 5) * 184;
    return `${x},${y}`;
  });
  const labels = points.length > 1 ? [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]] : points;
  const labelIndexes = points.length > 1 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0];

  return (
    <svg viewBox="0 0 700 250" className="mt-4 h-56 w-full overflow-visible" role="img" aria-labelledby="quality-chart-title quality-chart-desc">
      <title id="quality-chart-title">روند میانگین کیفیت روزانه</title>
      <desc id="quality-chart-desc">میانگین امتیاز کنترل‌های کیفیت هر روز از ۱ تا ۵.</desc>
      {[0, 1, 2, 3].map((line) => {
        const y = 24 + line * 61;
        return <line key={line} x1="8" x2="692" y1={y} y2={y} style={{ stroke: "var(--admin-chart-grid)" }} strokeDasharray="3 5" />;
      })}
      {coords.length > 1 && <polyline points={coords.join(" ")} fill="none" style={{ stroke: "var(--admin-chart-line)" }} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {points.map((point, index) => {
        const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
        const y = 208 - (Math.max(0, Math.min(5, point.average)) / 5) * 184;
        return <circle key={point.date} cx={x} cy={y} r="4" style={{ fill: "var(--admin-chart-line)" }}><title>{point.label}: میانگین {faScore(point.average)} از ۵</title></circle>;
      })}
      {labels.map((point, index) => (
        <text key={`${point.date}-${index}`} x={points.length < 2 ? 350 : 12 + (labelIndexes[index] * 676) / (points.length - 1)} y="240" textAnchor={index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">
          {point.label}
        </text>
      ))}
    </svg>
  );
}

function DiscountTrendChart({ points }: { points: { date: string; label: string; discount: number }[] }) {
  const max = Math.max(1, ...points.map((point) => point.discount));
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
    const y = 208 - (point.discount / max) * 184;
    return `${x},${y}`;
  });
  const labels = points.length > 1 ? [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]] : points;
  const labelIndexes = points.length > 1 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0];

  return (
    <svg viewBox="0 0 700 250" className="mt-4 h-56 w-full overflow-visible" role="img" aria-labelledby="discount-chart-title discount-chart-desc">
      <title id="discount-chart-title">روند تخفیف داده‌شده در روزها</title>
      <desc id="discount-chart-desc">مجموع تخفیف سفارش‌های هر روز؛ مقیاس عمودی تا {formatToman(max, false)} تومان.</desc>
      {[0, 1, 2, 3].map((line) => {
        const y = 24 + line * 61;
        return <line key={line} x1="8" x2="692" y1={y} y2={y} style={{ stroke: "var(--admin-chart-grid)" }} strokeDasharray="3 5" />;
      })}
      {coords.length > 1 && <polyline points={coords.join(" ")} fill="none" style={{ stroke: "var(--admin-chart-line)" }} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {points.map((point, index) => {
        const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
        const y = 208 - (point.discount / max) * 184;
        return <circle key={point.date} cx={x} cy={y} r="4" style={{ fill: "var(--admin-chart-line)" }}><title>{point.label}: {formatToman(point.discount, false)} تومان</title></circle>;
      })}
      {labels.map((point, index) => (
        <text key={`${point.date}-${index}`} x={points.length < 2 ? 350 : 12 + (labelIndexes[index] * 676) / (points.length - 1)} y="240" textAnchor={index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">
          {point.label}
        </text>
      ))}
    </svg>
  );
}

function PrepTimeTrendChart({ points }: { points: { date: string; label: string; average: number }[] }) {
  const max = Math.max(1, ...points.map((point) => point.average));
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
    const y = 208 - (point.average / max) * 184;
    return `${x},${y}`;
  });
  const labels = points.length > 1 ? [points[0], points[Math.floor((points.length - 1) / 2)], points[points.length - 1]] : points;
  const labelIndexes = points.length > 1 ? [0, Math.floor((points.length - 1) / 2), points.length - 1] : [0];

  return (
    <svg viewBox="0 0 700 250" className="mt-4 h-56 w-full overflow-visible" role="img" aria-labelledby="prep-time-chart-title prep-time-chart-desc">
      <title id="prep-time-chart-title">روند میانگین روزانهٔ زمان آماده‌سازی سفارش</title>
      <desc id="prep-time-chart-desc">میانگین زمان ثبت تا تحویل سفارش‌های هر روز؛ مقیاس عمودی تا {faDuration(max)}.</desc>
      {[0, 1, 2, 3].map((line) => {
        const y = 24 + line * 61;
        return <line key={line} x1="8" x2="692" y1={y} y2={y} style={{ stroke: "var(--admin-chart-grid)" }} strokeDasharray="3 5" />;
      })}
      {coords.length > 1 && <polyline points={coords.join(" ")} fill="none" style={{ stroke: "var(--admin-chart-line)" }} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {points.map((point, index) => {
        const x = points.length < 2 ? 350 : 12 + (index * 676) / (points.length - 1);
        const y = 208 - (point.average / max) * 184;
        return <circle key={point.date} cx={x} cy={y} r="4" style={{ fill: "var(--admin-chart-line)" }}><title>{point.label}: {faDuration(point.average)}</title></circle>;
      })}
      {labels.map((point, index) => (
        <text key={`${point.date}-${index}`} x={points.length < 2 ? 350 : 12 + (labelIndexes[index] * 676) / (points.length - 1)} y="240" textAnchor={index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"} style={{ fill: "var(--admin-chart-axis)" }} fontSize="11">
          {point.label}
        </text>
      ))}
    </svg>
  );
}

function csvCell(value: string | number): string {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export default function ReportsDashboard({ initialFrom, initialTo }: { initialFrom: string; initialTo: string }) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const reportRef = useRef<Report | null>(null);
  useEffect(() => {
    reportRef.current = report;
  }, [report]);

  async function loadReport(start: string, end: string, silent = false) {
    if (!silent) {
      setBusy(true);
      setError("");
    }
    try {
      const query = new URLSearchParams({ from: start, to: end });
      const response = await fetch(`/api/admin/reports?${query}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        if (!silent) setError(result.message ?? "گزارش بارگذاری نشد.");
        return;
      }
      setReport(result.report as Report);
      if (silent) setError("");
    } catch {
      if (!silent) setError("ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      if (!silent) setBusy(false);
    }
  }

  useEffect(() => {
    void loadReport(initialFrom, initialTo);
    // The first request uses the server-rendered default range.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* تازه‌سازی بی‌صدای گزارشِ در حال نمایش، در هر تازه‌سازی زنده */
  useAdminLiveEffect(() => {
    const current = reportRef.current;
    if (current) {
      void loadReport(current.from, current.to, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadReport(from, to);
  }

  function exportCsv() {
    if (!report) return;
    const wasteFlour = report.wasteFlour;
    const flourEmptyExport = wasteFlour.flourSacks === 0 && wasteFlour.flourWeightKg === 0;
    const wasteEmptyExport = wasteFlour.wastePieces === 0;
    const wasteFlourRows: (string | number)[][] = flourEmptyExport && wasteEmptyExport
      ? [["ضایعات و آرد", "در این بازه نه تحویل آردی و نه ضایعات نانی ثبت نشده است.", "", ""]]
      : [
          ...(flourEmptyExport
            ? [["ضایعات و آرد", "در این بازه تحویل آردی ثبت نشده است.", "", ""] as (string | number)[]]
            : [
                ["ضایعات و آرد", "تعداد کیسه‌های آرد تحویلی", wasteFlour.flourSacks, "کیسه"] as (string | number)[],
                ["ضایعات و آرد", "وزن کل آرد تحویلی", wasteFlour.flourWeightKg, "کیلوگرم"] as (string | number)[]
              ]),
          ...(wasteEmptyExport
            ? [["ضایعات و آرد", "در این بازه ضایعات نانی ثبت نشده است.", "", ""] as (string | number)[]]
            : [
                ["ضایعات و آرد", "تعداد ضایعات", wasteFlour.wastePieces, "عدد"] as (string | number)[],
                ["ضایعات و آرد", "برآورد تومانی ضایعات", wasteFlour.wasteValue, "تومان"] as (string | number)[],
                ...(!flourEmptyExport
                  ? [
                      wasteFlour.wasteShare === null
                        ? ["ضایعات و آرد", "سهم ضایعات از آرد تحویلی", "", wasteFlour.wasteWeightComplete ? "قابل محاسبه نیست" : "وزن محصولات ضایعات ثبت نشده است"] as (string | number)[]
                        : ["ضایعات و آرد", "سهم ضایعات از آرد تحویلی", wasteFlour.wasteShare, "درصد"] as (string | number)[]
                    ]
                  : []),
                ...wasteFlour.wasteProducts.map((product) => [
                  "ضایعات و آرد",
                  `محصول: ${product.name}`,
                  product.pieces,
                  `برآورد ${product.value} تومان`
                ] as (string | number)[]),
                ...wasteFlour.wasteReasons.map((reason) => [
                  "ضایعات و آرد",
                  `دلیل: ${reason.reason}`,
                  reason.pieces,
                  `برآورد ${reason.value} تومان`
                ] as (string | number)[])
              ])
        ];
    const prepTime = report.prepTime;
    const prepStageNote = (stage: PrepTimeStage): string =>
      stage.orders > 0 ? `از ${stage.orders} سفارش — دقیقه` : "سفارش کافی با هر دو زمان ثبت نشده است.";
    const prepTimeRows: (string | number)[][] = prepTime.measuredOrders === 0
      ? [["زمان آماده‌سازی سفارش", "در این بازه سفارشی با تاریخچهٔ وضعیت کافی برای اندازه‌گیری زمان آماده‌سازی ثبت نشده است.", "", ""] as (string | number)[]]
      : [
          ["زمان آماده‌سازی سفارش", "سفارش‌های اندازه‌گیری‌شده", prepTime.measuredOrders, "سفارش"] as (string | number)[],
          ["زمان آماده‌سازی سفارش", "میانگین ثبت تا تأیید", prepTime.confirm.averageMinutes ?? "", prepStageNote(prepTime.confirm)] as (string | number)[],
          ["زمان آماده‌سازی سفارش", "میانگین تأیید تا آماده", prepTime.ready.averageMinutes ?? "", prepStageNote(prepTime.ready)] as (string | number)[],
          ["زمان آماده‌سازی سفارش", "میانگین آماده تا تحویل", prepTime.deliver.averageMinutes ?? "", prepStageNote(prepTime.deliver)] as (string | number)[],
          prepTime.total.orders > 0
            ? ["زمان آماده‌سازی سفارش", "میانگین کل (ثبت تا تحویل)", prepTime.total.averageMinutes ?? "", `از ${prepTime.total.orders} سفارش — دقیقه`] as (string | number)[]
            : ["زمان آماده‌سازی سفارش", "میانگین کل (ثبت تا تحویل)", "", "سفارش با هر سه مرحله (تأیید، آماده و تحویل) ثبت نشده است."] as (string | number)[],
          ...prepTime.methods.map((method) => [
            "زمان آماده‌سازی سفارش",
            `روش تحویل: ${method.label}`,
            method.orders,
            `ثبت تا تأیید ${method.confirm.averageMinutes ?? "—"} · تأیید تا آماده ${method.ready.averageMinutes ?? "—"} · آماده تا تحویل ${method.deliver.averageMinutes ?? "—"} دقیقه · میانگین کل ${method.total.averageMinutes ?? "—"} دقیقه`
          ] as (string | number)[]),
          prepTime.worstDay
            ? ["زمان آماده‌سازی سفارش", `بدترین روز: ${prepTime.worstDay.label}`, prepTime.worstDay.total.averageMinutes ?? "", `از ${prepTime.worstDay.total.orders} سفارش — دقیقه`] as (string | number)[]
            : ["زمان آماده‌سازی سفارش", "بدترین روز", "", "روزی با سفارش دارای هر سه مرحله ثبت نشده است."] as (string | number)[],
          ...prepTime.days.map((day) => [
            "زمان آماده‌سازی سفارش",
            `روز: ${day.label}`,
            day.total.averageMinutes ?? "",
            `ثبت تا تأیید ${day.confirm.averageMinutes ?? "—"} · تأیید تا آماده ${day.ready.averageMinutes ?? "—"} · آماده تا تحویل ${day.deliver.averageMinutes ?? "—"} دقیقه · ${day.orders} سفارش`
          ] as (string | number)[])
        ];
    const rows: (string | number)[][] = [
      ["بخش", "عنوان", "مقدار", "مقدار دوم"],
      ["بازه", report.from, report.to, ""],
      ["خلاصه", "درآمد پرداخت‌شده", report.totals.revenue, "تومان"],
      ["خلاصه", "سفارش‌ها", report.totals.orders, ""],
      ["خلاصه", "میانگین سفارش پرداخت‌شده", report.totals.averageOrderValue, "تومان"],
      ...report.daily.map((point) => ["روزانه", point.label, point.revenue, point.orders]),
      ...report.topProducts.map((product) => ["محصول", product.name, product.quantity, product.revenue]),
      ...report.topCustomers.map((customer) => ["مشتری", customer.name, customer.orders, customer.revenue]),
      ...report.categories.map((category) => ["دسته", category.name, category.revenue, category.orders]),
      ...report.paymentMethods.map((method) => ["روش پرداخت", methodLabels[method.method] ?? method.method, method.orders, method.revenue]),
      ...report.deliveryMethods.map((method) => ["روش تحویل", methodLabels[method.method] ?? method.method, method.orders, method.revenue]),
      ...(report.totals.orders === 0
        ? [["منبع سفارش", "در این بازه سفارشی ثبت نشده است.", "", ""]]
        : report.orderSources.map((source) => ["منبع سفارش", sourceLabels[source.source] ?? source.source, source.orders, source.revenue])),
      ...(report.subscriptionSummary.active === 0 && report.subscriptionSummary.paused === 0 && report.subscriptionSummary.cancelled === 0 && report.subscriptionSummary.draftsBuilt === 0 && report.subscriptionSummary.weeksSkipped === 0
        ? [["اشتراک نان", "در این بازه اشتراک نان یا پیش‌نویسی ثبت نشده است.", "", ""]]
        : [
            ["اشتراک نان", "اشتراک فعال", report.subscriptionSummary.active, "اشتراک"],
            ["اشتراک نان", "اشتراک موقتاً متوقف", report.subscriptionSummary.paused, "اشتراک"],
            ["اشتراک نان", "اشتراک لغوشده", report.subscriptionSummary.cancelled, "اشتراک"],
            ["اشتراک نان", "پیش‌نویس ساخته‌شده", report.subscriptionSummary.draftsBuilt, "پیش‌نویس"],
            ["اشتراک نان", "دورهٔ تأییدشده", report.subscriptionSummary.weeksConfirmed, "دوره"],
            ["اشتراک نان", "دورهٔ ردشده", report.subscriptionSummary.weeksSkipped, "دوره"],
            ["اشتراک نان", "سفارش پرداخت‌شده از پیش‌نویس", report.subscriptionSummary.paidOrders, "سفارش"],
            ["اشتراک نان", "نرخ تبدیل پیش‌نویس به سفارش پرداخت‌شده", report.subscriptionSummary.conversionRate ?? "", report.subscriptionSummary.conversionRate === null ? "بدون پیش‌نویس" : "درصد"]
          ]),
      ...(report.lostDemand.total === 0
        ? [["تقاضای ازدست‌رفته", "در این بازه درخواست «خبرم کن»ی ثبت نشده است.", "", ""]]
        : [
            ["تقاضای ازدست‌رفته", "کل درخواست‌های انتظار", report.lostDemand.total, "درخواست"],
            ["تقاضای ازدست‌رفته", "خبر داده‌شده", report.lostDemand.notified, "درخواست"],
            ["تقاضای ازدست‌رفته", "در انتظار", report.lostDemand.waiting, "درخواست"],
            ...report.lostDemand.topProducts.map((product) => [
              "تقاضای ازدست‌رفته",
              `محصول: ${product.name}`,
              product.total,
              `خبر داده‌شده ${product.notified} · در انتظار ${product.waiting}`
            ]),
            ...report.lostDemand.days.map((day) => [
              "تقاضای ازدست‌رفته",
              `روز: ${day.label}`,
              day.total,
              `خبر داده‌شده ${day.notified} · در انتظار ${day.waiting}`
            ])
          ]),
      ...(report.quality.totalChecks === 0
        ? [["کیفیت نان", "در این بازه کنترل کیفی برای نان‌ها ثبت نشده است.", "", ""]]
        : [
            ["کیفیت نان", "تعداد کنترل‌های کیفیت", report.quality.totalChecks, "کنترل"],
            ["کیفیت نان", "میانگین امتیاز کل", report.quality.overallAverage ?? "", "از ۵"],
            ...(report.quality.bestProduct
              ? [["کیفیت نان", `بهترین محصول: ${report.quality.bestProduct.name}`, report.quality.bestProduct.average, "از ۵"]]
              : []),
            ...(report.quality.weakestProduct
              ? [["کیفیت نان", `ضعیف‌ترین محصول: ${report.quality.weakestProduct.name}`, report.quality.weakestProduct.average, "از ۵"]]
              : []),
            ...report.quality.products.map((product) => [
              "کیفیت نان",
              `محصول: ${product.name}`,
              product.average,
              `میانگین از ۵ · ${product.checks} کنترل`
            ]),
            ...report.quality.days.map((day) => [
              "کیفیت نان",
              `روز: ${day.label}`,
              day.average,
              `میانگین از ۵ · ${day.checks} کنترل`
            ])
          ]),
      ...(report.discounts.discountedOrders === 0
        ? [["تخفیف‌ها", "در این بازه تخفیفی روی سفارش‌ها اعمال نشده است.", "", ""]]
        : [
            ["تخفیف‌ها", "کل تخفیف داده‌شده", report.discounts.totalDiscount, "تومان"],
            ["تخفیف‌ها", "سفارش‌های دارای تخفیف", report.discounts.discountedOrders, "سفارش"],
            ["تخفیف‌ها", "سهم سفارش‌های تخفیف‌دار از کل سفارش‌ها", report.discounts.share ?? "", "درصد"],
            ...report.discounts.codes.map((code) => [
              "تخفیف‌ها",
              `کد: ${code.code}`,
              code.discount,
              `${code.orders} سفارش`
            ]),
            ...report.discounts.days.map((day) => [
              "تخفیف‌ها",
              `روز: ${day.label}`,
              day.discount,
              `${day.orders} سفارش`
            ])
          ]),
      ...(report.cancelled.cancelledOrders === 0
        ? [["لغو سفارش‌ها", "در این بازه سفارشی لغو نشده است.", "", ""]]
        : [
            ["لغو سفارش‌ها", "تعداد سفارش‌های لغوشده", report.cancelled.cancelledOrders, `از ${report.cancelled.totalOrders} سفارش`],
            ["لغو سفارش‌ها", "نرخ سفارش‌های لغوشده", report.cancelled.rate ?? "", "درصد"],
            ["لغو سفارش‌ها", "مبلغ کل لغوشده‌ها", report.cancelled.totalAmount, "تومان"],
            ...report.cancelled.reasons.map((reason) => [
              "لغو سفارش‌ها",
              `دلیل: ${reason.reason}`,
              reason.orders,
              reason.amount
            ])
          ]),
      ...(report.newReturning.totalOrders === 0
        ? [["مشتریان جدید و بازگشتی", "در این بازه سفارشی برای تفکیک مشتریان جدید و بازگشتی ثبت نشده است.", "", ""] as (string | number)[]]
        : [
            ["مشتریان جدید و بازگشتی", "سفارش‌های اول مشتریان جدید", report.newReturning.newOrders, `سهم ${report.newReturning.newShare ?? ""} درصد`] as (string | number)[],
            ["مشتریان جدید و بازگشتی", "سفارش‌های مشتریان بازگشتی", report.newReturning.returningOrders, `سهم ${report.newReturning.returningShare ?? ""} درصد`] as (string | number)[],
            ["مشتریان جدید و بازگشتی", "درآمد پرداخت‌شدهٔ مشتریان جدید", report.newReturning.newGroup.revenue, `میانگین سفارش ${report.newReturning.newGroup.averageOrderValue} تومان`] as (string | number)[],
            ["مشتریان جدید و بازگشتی", "درآمد پرداخت‌شدهٔ مشتریان بازگشتی", report.newReturning.returningGroup.revenue, `میانگین سفارش ${report.newReturning.returningGroup.averageOrderValue} تومان`] as (string | number)[],
            ["مشتریان جدید و بازگشتی", "میانگین ارزش سفارش مشتریان جدید", report.newReturning.newGroup.averageOrderValue, `از ${report.newReturning.newGroup.paidOrders} پرداخت موفق`] as (string | number)[],
            ["مشتریان جدید و بازگشتی", "میانگین ارزش سفارش مشتریان بازگشتی", report.newReturning.returningGroup.averageOrderValue, `از ${report.newReturning.returningGroup.paidOrders} پرداخت موفق`] as (string | number)[],
            ...(report.newReturning.returnRate.rate === null
              ? [[
                  "مشتریان جدید و بازگشتی",
                  `نرخ بازگشت ${report.newReturning.returnRate.previousMonthLabel} به ${report.newReturning.returnRate.currentMonthLabel}`,
                  "",
                  "در ماه قبل مشتری با سفارش ثبت‌شده نبوده است."
                ] as (string | number)[]]
              : [[
                  "مشتریان جدید و بازگشتی",
                  `نرخ بازگشت ${report.newReturning.returnRate.previousMonthLabel} به ${report.newReturning.returnRate.currentMonthLabel}`,
                  report.newReturning.returnRate.rate,
                  `${report.newReturning.returnRate.returningCustomers} از ${report.newReturning.returnRate.previousCustomers} مشتری`
                ] as (string | number)[]]),
            ...report.newReturning.newCustomers.map((customer) => [
              "مشتریان جدید و بازگشتی",
              `مشتری جدید: ${customer.name}`,
              customer.phone,
              `اولین سفارش ${customer.firstOrderDate}`
            ] as (string | number)[])
          ]),
      ...wasteFlourRows,
      ...(report.wholesale.totalOrders === 0
        ? [["عمده‌فروشی", "در این بازه سفارش عمده‌ای ثبت نشده است.", "", ""] as (string | number)[]]
        : [
            ["عمده‌فروشی", "تعداد سفارش عمده", report.wholesale.totalOrders, "سفارش"] as (string | number)[],
            ["عمده‌فروشی", "جمع فروش عمده", report.wholesale.totalSales, "تومان"] as (string | number)[],
            ["عمده‌فروشی", "ماندهٔ پرداخت‌نشده", report.wholesale.unpaidBalance, `${report.wholesale.unpaidOrders} سفارش`] as (string | number)[],
            ...report.wholesale.bakerySales.map((bakery) => [
              "عمده‌فروشی",
              `نانوایی: ${bakery.name}`,
              bakery.sales,
              `${bakery.orders} سفارش · ${bakery.quantity} عدد`
            ] as (string | number)[]),
            ...report.wholesale.topProducts.map((product) => [
              "عمده‌فروشی",
              `محصول: ${product.name}`,
              product.sales,
              `${product.quantity} عدد`
            ] as (string | number)[]),
            ...report.wholesale.topBuyers.map((buyer) => [
              "عمده‌فروشی",
              `خریدار: ${buyer.businessName}`,
              buyer.revenue,
              `${buyer.orders} سفارش · ${buyer.phone}`
            ] as (string | number)[]),
            ...report.wholesale.daily.map((day) => [
              "عمده‌فروشی",
              `روز: ${day.label}`,
              day.sales,
              `${day.orders} سفارش`
            ] as (string | number)[])
          ]),
      ...prepTimeRows,
      ...(report.posSales.orders === 0 && report.posSales.voidedOrders === 0
        ? [["فروش حضوری", "در این بازه فروش حضوری ثبت نشده است.", "", ""] as (string | number)[]]
        : [
            ["فروش حضوری", "تعداد فروش حضوری", report.posSales.orders, "فروش"] as (string | number)[],
            ["فروش حضوری", "جمع فروش حضوری", report.posSales.revenue, "تومان"] as (string | number)[],
            ["فروش حضوری", "میانگین هر فروش", report.posSales.averageOrderValue, "تومان"] as (string | number)[],
            ["فروش حضوری", "تخفیف داده‌شده", report.posSales.discount, "تومان"] as (string | number)[],
            ["فروش حضوری", "ابطال/مرجوعی", report.posSales.voidedOrders, `${report.posSales.voidedAmount} تومان`] as (string | number)[],
            ...report.posSales.paymentMethods.map((method) => [
              "فروش حضوری",
              `روش پرداخت: ${methodLabels[method.method] ?? method.method}`,
              method.revenue,
              `${method.orders} فروش`
            ] as (string | number)[]),
            ...report.posSales.topProducts.map((product) => [
              "فروش حضوری",
              `محصول: ${product.name}`,
              product.revenue,
              `${product.quantity} عدد`
            ] as (string | number)[]),
            ...report.posSales.days.map((day) => [
              "فروش حضوری",
              `روز: ${day.label}`,
              day.revenue,
              `${day.orders} فروش`
            ] as (string | number)[])
          ]),
      ...(report.couriers.deliveries === 0 && report.couriers.failed === 0 && report.couriers.couriers.length === 0
        ? [["عملکرد پیک‌ها", "در این بازه تحویل پیکی ثبت نشده است.", "", ""] as (string | number)[]]
        : [
            ["عملکرد پیک‌ها", "تحویل‌های موفق", report.couriers.deliveries, "سفارش"] as (string | number)[],
            ["عملکرد پیک‌ها", "تحویل به‌موقع", report.couriers.onTime, "سفارش"] as (string | number)[],
            ["عملکرد پیک‌ها", "تحویل دیر", report.couriers.late, "سفارش"] as (string | number)[],
            ["عملکرد پیک‌ها", "تحویل ناموفق", report.couriers.failed, "سفارش"] as (string | number)[],
            ["عملکرد پیک‌ها", "نقد دریافت‌شده توسط پیک", report.couriers.cashCollected, "تومان"] as (string | number)[],
            ["عملکرد پیک‌ها", "تحویل نقد به صندوق", report.couriers.handoverAmount, `در ${report.couriers.handovers} تحویل`] as (string | number)[],
            ["عملکرد پیک‌ها", "نقد در انتظار تأیید صندوق", report.couriers.pendingHandoverAmount, `${report.couriers.pendingHandovers} تحویل`] as (string | number)[],
            ...report.couriers.couriers.map((courier) => [
              "عملکرد پیک‌ها",
              `پیک: ${courier.name}`,
              courier.deliveries,
              `${courier.onTime} به‌موقع · ${courier.late} دیر · ${courier.failed} ناموفق · آماده تا برداشتن ${courier.avgReadyToPicked ?? "—"} دقیقه · برداشتن تا تحویل ${courier.avgPickedToDelivered ?? "—"} دقیقه · نقد ${courier.cashCollected} تومان`
            ] as (string | number)[]),
            ...report.couriers.days.map((day) => [
              "عملکرد پیک‌ها",
              `روز: ${day.label}`,
              day.deliveries,
              `${day.failed} ناموفق`
            ] as (string | number)[])
          ]),
      ...weekdays.flatMap((day) => report.heatmap[day.index].map((count, hour) => ["ساعت اوج", `${day.label} ${faNumber(hour)}:۰۰`, count, "سفارش"]))
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `tart-reports-${report.from.replace(/\//g, "-")}-${report.to.replace(/\//g, "-")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const inputClass = "mt-1 w-full rounded-xl border border-tart-charcoal/12 bg-tart-cream px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red";
  const maxCategoryRevenue = Math.max(1, ...(report?.categories.map((category) => category.revenue) ?? []));
  const maxHeat = Math.max(1, ...(report?.heatmap.flat() ?? []));
  const subscriptionEmpty = !report || (
    report.subscriptionSummary.active === 0 &&
    report.subscriptionSummary.paused === 0 &&
    report.subscriptionSummary.cancelled === 0 &&
    report.subscriptionSummary.draftsBuilt === 0 &&
    report.subscriptionSummary.weeksSkipped === 0
  );
  const wasteFlour = report?.wasteFlour;
  const flourEmpty = !wasteFlour || (wasteFlour.flourSacks === 0 && wasteFlour.flourWeightKg === 0);
  const wasteEmpty = !wasteFlour || wasteFlour.wastePieces === 0;
  /* روند روزانهٔ زمان آماده‌سازی: فقط روزهایی که سفارش با هر سه مرحله دارند */
  const prepTimeTrend = (report?.prepTime.days ?? []).flatMap((day) =>
    day.total.averageMinutes === null ? [] : [{ date: day.key, label: day.label, average: day.total.averageMinutes }]
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">گزارش عملکرد مجتمع</p>
          <h1 className="mt-1 text-2xl font-extrabold text-pretty">فروش و سفارش‌ها</h1>
          <p className="mt-1 text-sm text-tart-muted">روند پرداخت، محصولات پرفروش و ساعت‌های شلوغ را در یک بازه ببینید.</p>
        </div>
        <button type="button" onClick={exportCsv} disabled={!report || busy} className="rounded-full border border-tart-charcoal/12 bg-white px-5 py-2.5 text-sm font-bold transition-colors hover:border-tart-red/50 hover:text-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50">
          دریافت CSV
        </button>
      </header>

      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-tart-charcoal/8 bg-white p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="block text-xs font-bold" htmlFor="report-from">از تاریخ جلالی
          <input id="report-from" name="from" type="text" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="۱۴۰۴/۰۱/۰۱" value={from} onChange={(event) => setFrom(event.target.value)} className={inputClass} required />
        </label>
        <label className="block text-xs font-bold" htmlFor="report-to">تا تاریخ جلالی
          <input id="report-to" name="to" type="text" inputMode="numeric" autoComplete="off" spellCheck={false} placeholder="۱۴۰۴/۰۱/۳۰" value={to} onChange={(event) => setTo(event.target.value)} className={inputClass} required />
        </label>
        <button type="submit" disabled={busy} className="rounded-full bg-tart-charcoal px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-tart-red-dark disabled:opacity-60">{busy ? "در حال ساخت گزارش…" : "اعمال بازه"}</button>
      </form>

      {error && <p role="alert" aria-live="polite" className="rounded-xl border border-tart-red/20 bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">{error}</p>}
      {busy && !report && <AdminReportsSkeleton showHeader={false} showFilters={false} />}

      {report && <>
        <section aria-label="خلاصهٔ بازه" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <article className="rounded-2xl border border-tart-red/15 bg-white p-5">
            <p className="text-xs font-bold text-tart-muted">درآمد پرداخت‌شده</p>
            <p className="mt-2 font-nums text-2xl font-extrabold text-tart-red-dark">{formatToman(report.totals.revenue, false)}</p>
            <div className="mt-2"><Change value={report.totals.revenueChange} /></div>
          </article>
          <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-5">
            <p className="text-xs font-bold text-tart-muted">سفارش‌های ثبت‌شده</p>
            <p className="mt-2 font-nums text-2xl font-extrabold">{faNumber(report.totals.orders)}</p>
            <div className="mt-2"><Change value={report.totals.ordersChange} /></div>
          </article>
          <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-5">
            <p className="text-xs font-bold text-tart-muted">میانگین سفارش پرداخت‌شده</p>
            <p className="mt-2 font-nums text-2xl font-extrabold">{formatToman(report.totals.averageOrderValue, false)}</p>
            <p className="mt-2 text-xs text-tart-muted">از {faNumber(report.totals.paidOrders)} پرداخت موفق</p>
          </article>
          <article className="rounded-2xl border border-tart-charcoal/8 bg-tart-charcoal p-5 text-white">
            <p className="text-xs font-bold text-white/65">دورهٔ پیشین هم‌اندازه</p>
            <p className="mt-2 font-nums text-2xl font-extrabold">{formatToman(report.totals.previousRevenue, false)}</p>
            <p className="mt-2 text-xs text-white/65">{faNumber(report.totals.previousOrders)} سفارش</p>
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <article className={cardClass}>
            <div className="flex items-start justify-between gap-3"><div><h2 className="font-extrabold">روند درآمد</h2><p className="text-xs text-tart-muted">فقط سفارش‌های پرداخت‌شده</p></div><span aria-hidden="true" className="mt-1 h-3 w-3 rounded-full bg-tart-red" /></div>
            {report.daily.length ? <RevenueChart points={report.daily} /> : <p className="py-14 text-center text-sm text-tart-muted">در این بازه داده‌ای نیست.</p>}
          </article>
          <article className={cardClass}>
            <div><h2 className="font-extrabold">تعداد سفارش‌ها</h2><p className="text-xs text-tart-muted">همهٔ سفارش‌های ثبت‌شده در هر روز</p></div>
            {report.daily.length ? <OrdersChart points={report.daily} /> : <p className="py-14 text-center text-sm text-tart-muted">در این بازه داده‌ای نیست.</p>}
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <article className={cardClass}>
            <h2 className="font-extrabold">محصولات پرفروش</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead><tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted"><th scope="col" className="py-2">محصول</th><th scope="col" className="py-2">تعداد</th><th scope="col" className="py-2">درآمد</th></tr></thead>
                <tbody>{report.topProducts.map((product, index) => <tr key={`${product.name}-${index}`} className="border-b border-tart-charcoal/5 last:border-0"><th scope="row" className="max-w-[220px] truncate py-3 text-right font-bold">{product.name}</th><td className="py-3 font-nums">{faNumber(product.quantity)}</td><td className="py-3 font-nums">{formatToman(product.revenue, false)}</td></tr>)}
                  {!report.topProducts.length && <tr><td colSpan={3} className="py-8 text-center text-sm text-tart-muted">فروش پرداخت‌شده‌ای ثبت نشده است.</td></tr>}
                </tbody>
              </table>
            </div>
          </article>
          <article className={cardClass}>
            <h2 className="font-extrabold">مشتریان بر پایهٔ خرید پرداخت‌شده</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead><tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted"><th scope="col" className="py-2">مشتری</th><th scope="col" className="py-2">سفارش</th><th scope="col" className="py-2">مجموع خرید</th></tr></thead>
                <tbody>{report.topCustomers.map((customer, index) => <tr key={`${customer.phone}-${index}`} className="border-b border-tart-charcoal/5 last:border-0"><th scope="row" className="py-3 text-right"><span className="block font-bold">{customer.name}</span><span dir="ltr" className="text-[11px] text-tart-muted">{customer.phone}</span></th><td className="py-3 font-nums">{faNumber(customer.orders)}</td><td className="py-3 font-nums">{formatToman(customer.revenue, false)}</td></tr>)}
                  {!report.topCustomers.length && <tr><td colSpan={3} className="py-8 text-center text-sm text-tart-muted">مشتری پرداخت‌کننده‌ای در این بازه نیست.</td></tr>}
                </tbody>
              </table>
            </div>
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-[1fr_1.35fr]">
          <article className={cardClass}>
            <h2 className="font-extrabold">سهم دسته‌ها از درآمد</h2>
            <div className="mt-4 space-y-4">
              {report.categories.map((category) => {
                const percent = Math.round((category.revenue / maxCategoryRevenue) * 100);
                return <div key={category.name}>
                  <div className="mb-1 flex justify-between gap-3 text-xs"><span className="font-bold">{category.name}</span><span className="font-nums text-tart-muted">{formatToman(category.revenue, false)}</span></div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-tart-wheat" role="progressbar" aria-label={`درآمد دستهٔ ${category.name}`} aria-valuemin={0} aria-valuemax={maxCategoryRevenue} aria-valuenow={category.revenue}><div className="h-full rounded-full bg-tart-red" style={{ width: `${percent}%` }} /></div>
                </div>;
              })}
              {!report.categories.length && <p className="py-8 text-center text-sm text-tart-muted">دادهٔ دسته‌بندی برای این بازه نیست.</p>}
            </div>
          </article>
          <article className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-extrabold">نقشهٔ ساعت‌های شلوغ</h2><p className="text-xs text-tart-muted">تعداد ثبت سفارش بر اساس روز هفته و ساعت کاشمر</p></div><span className="text-[10px] text-tart-muted">کمتر <span aria-hidden="true" className="mx-1 inline-block h-2.5 w-2.5 rounded-sm bg-tart-red/15" /> بیشتر <span aria-hidden="true" className="mx-1 inline-block h-2.5 w-2.5 rounded-sm bg-tart-red" /></span></div>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-[680px] border-separate border-spacing-1 text-center text-[10px]" aria-label="تعداد سفارش‌ها در هر روز و ساعت">
                <thead><tr><th scope="col" className="p-1 text-right">روز</th>{Array.from({ length: 24 }, (_, hour) => <th key={hour} scope="col" className="p-1 font-normal text-tart-muted">{faNumber(hour)}</th>)}</tr></thead>
                <tbody>{weekdays.map((day) => <tr key={day.label}><th scope="row" className="whitespace-nowrap p-1 text-right font-bold">{day.label}</th>{report.heatmap[day.index].map((count, hour) => {
                  const alpha = count ? 0.12 + (count / maxHeat) * 0.78 : 0;
                  return <td key={hour} className="h-5 min-w-4 rounded-sm" aria-label={`${day.label} ساعت ${faNumber(hour)}: ${faNumber(count)} سفارش`} title={`${day.label}، ${faNumber(hour)}:۰۰ — ${faNumber(count)} سفارش`} style={{ backgroundColor: count ? `rgba(var(--admin-heat-rgb), ${alpha})` : "var(--admin-chart-empty)" }} />;
                })}</tr>)}</tbody>
              </table>
            </div>
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <article className={cardClass}>
            <h2 className="font-extrabold">ترکیب روش‌های پرداخت</h2>
            <div className="mt-3 divide-y divide-tart-charcoal/6">{report.paymentMethods.map((method) => <div key={method.method} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{methodLabels[method.method] ?? method.method}</p><p className="text-xs text-tart-muted">{faNumber(method.orders)} سفارش</p></div><strong className="font-nums text-sm">{formatToman(method.revenue, false)}</strong></div>)}
              {!report.paymentMethods.length && <p className="py-8 text-center text-sm text-tart-muted">سفارشی در این بازه ثبت نشده است.</p>}
            </div>
          </article>
          <article className={cardClass}>
            <h2 className="font-extrabold">ترکیب روش‌های تحویل</h2>
            <div className="mt-3 divide-y divide-tart-charcoal/6">{report.deliveryMethods.map((method) => <div key={method.method} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-bold">{methodLabels[method.method] ?? method.method}</p><p className="text-xs text-tart-muted">{faNumber(method.orders)} سفارش</p></div><strong className="font-nums text-sm">{formatToman(method.revenue, false)}</strong></div>)}
              {!report.deliveryMethods.length && <p className="py-8 text-center text-sm text-tart-muted">سفارشی در این بازه ثبت نشده است.</p>}
            </div>
          </article>
        </section>
        <section className="grid gap-4 xl:grid-cols-2">
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">منبع سفارش</h2>
              <p className="text-xs text-tart-muted">تفکیک تعداد سفارش و درآمد پرداخت‌شده بر اساس وب‌سایت، تلفنی و اشتراک نان</p>
            </div>
            {report.totals.orders === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه سفارشی برای تفکیک منبع ثبت نشده است.</p>
            ) : (
              <div className="mt-3 divide-y divide-tart-charcoal/6">
                {report.orderSources.map((source) => {
                  const percent = report.totals.orders > 0 ? Math.round((source.orders / report.totals.orders) * 100) : 0;
                  return (
                    <div key={source.source} className="py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold">{sourceLabels[source.source] ?? source.source}</p>
                          <p className="text-xs text-tart-muted">{faNumber(source.orders)} سفارش · {faNumber(source.paidOrders)} پرداخت‌شده</p>
                        </div>
                        <strong className="font-nums text-sm">{formatToman(source.revenue, false)}</strong>
                      </div>
                      <div
                        className="mt-2 h-2 overflow-hidden rounded-full bg-tart-wheat"
                        role="progressbar"
                        aria-label={`سهم ${sourceLabels[source.source] ?? source.source} از سفارش‌ها`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={percent}
                      >
                        <div className="h-full rounded-full bg-tart-red" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">اشتراک نان</h2>
              <p className="text-xs text-tart-muted">وضعیت اشتراک‌ها تا پایان بازه و پیش‌نویس‌های روزهای همین بازه</p>
            </div>
            {subscriptionEmpty ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه اشتراک نان یا پیش‌نویسی ثبت نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-tart-green/10 p-3">
                    <p className="text-xs text-tart-green">فعال</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-green">{faNumber(report.subscriptionSummary.active)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">موقتاً متوقف</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-brown">{faNumber(report.subscriptionSummary.paused)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-charcoal/6 p-3">
                    <p className="text-xs text-tart-muted">لغوشده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-muted">{faNumber(report.subscriptionSummary.cancelled)}</strong>
                  </div>
                </div>
                <div className="mt-3 divide-y divide-tart-charcoal/6 text-sm">
                  <div className="flex justify-between gap-3 py-2.5"><span className="text-tart-muted">پیش‌نویس ساخته‌شده</span><strong className="font-nums">{faNumber(report.subscriptionSummary.draftsBuilt)}</strong></div>
                  <div className="flex justify-between gap-3 py-2.5"><span className="text-tart-muted">دورهٔ تأییدشده</span><strong className="font-nums">{faNumber(report.subscriptionSummary.weeksConfirmed)}</strong></div>
                  <div className="flex justify-between gap-3 py-2.5"><span className="text-tart-muted">دورهٔ ردشده</span><strong className="font-nums">{faNumber(report.subscriptionSummary.weeksSkipped)}</strong></div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <span className="text-tart-muted">نرخ تبدیل پیش‌نویس به سفارش پرداخت‌شده</span>
                    <strong className="font-nums">{report.subscriptionSummary.conversionRate === null ? "—" : `${faNumber(report.subscriptionSummary.conversionRate)}٪`}</strong>
                  </div>
                </div>
                <p className="mt-2 text-xs leading-6 text-tart-muted">
                  {report.subscriptionSummary.draftsBuilt > 0
                    ? `از ${faNumber(report.subscriptionSummary.draftsBuilt)} پیش‌نویس، ${faNumber(report.subscriptionSummary.paidOrders)} سفارش پرداخت‌شده ثبت شده است.`
                    : "برای سنجش نرخ تبدیل، هنوز پیش‌نویسی در این بازه ساخته نشده است."}
                </p>
              </div>
            )}
          </article>
        </section>
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">تقاضای ازدست‌رفته</h2>
              <p className="text-xs text-tart-muted">درخواست‌های «خبرم کن» برای نان‌های ناموجود در روزهای این بازه؛ تفکیک خبر داده‌شده از در انتظار</p>
            </div>
            {report.lostDemand.total === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه «خبرم کن»ی برای نان‌های ناموجود ثبت نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs text-tart-muted">کل درخواست‌ها</p>
                    <strong className="mt-1 block font-nums text-xl">{faNumber(report.lostDemand.total)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-green/10 p-3">
                    <p className="text-xs text-tart-green">خبر داده‌شده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-green">{faNumber(report.lostDemand.notified)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">در انتظار</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-brown">{faNumber(report.lostDemand.waiting)}</strong>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">بیشترین تقاضا به تفکیک محصول</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">محصول</th>
                        <th scope="col" className="py-2">کل</th>
                        <th scope="col" className="py-2">خبر داده‌شده</th>
                        <th scope="col" className="py-2">در انتظار</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.lostDemand.topProducts.map((product) => (
                        <tr key={product.productId} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="max-w-[220px] truncate py-3 text-right font-bold">{product.name}</th>
                          <td className="py-3 font-nums">{faNumber(product.total)}</td>
                          <td className="py-3 font-nums">{faNumber(product.notified)}</td>
                          <td className="py-3 font-nums">{faNumber(product.waiting)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">شمارش روزانه</h3>
                <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-tart-charcoal/8">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2 pr-3">روز</th>
                        <th scope="col" className="py-2">کل</th>
                        <th scope="col" className="py-2">خبر داده‌شده</th>
                        <th scope="col" className="py-2 pl-3">در انتظار</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.lostDemand.days.map((day) => (
                        <tr key={day.date} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="whitespace-nowrap py-2.5 pr-3 text-right font-bold">{day.label}</th>
                          <td className="py-2.5 font-nums">{faNumber(day.total)}</td>
                          <td className="py-2.5 font-nums">{faNumber(day.notified)}</td>
                          <td className="py-2.5 pl-3 font-nums">{faNumber(day.waiting)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
        </section>
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">کیفیت نان</h2>
              <p className="text-xs text-tart-muted">میانگین امتیاز کنترل‌های کیفیت هر نان، تعداد کنترل‌ها، بهترین و ضعیف‌ترین محصول و روند میانگین روزانه در این بازه</p>
            </div>
            {report.quality.totalChecks === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه کنترل کیفی برای نان‌ها ثبت نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid gap-2 text-center sm:grid-cols-4">
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs text-tart-muted">تعداد کنترل‌ها</p>
                    <strong className="mt-1 block font-nums text-xl">{faNumber(report.quality.totalChecks)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-red/8 p-3">
                    <p className="text-xs text-tart-red-dark">میانگین امتیاز کل</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{faScore(report.quality.overallAverage)} <span className="text-xs font-bold">از ۵</span></strong>
                  </div>
                  <div className="rounded-xl bg-tart-green/10 p-3">
                    <p className="text-xs text-tart-green">بهترین محصول</p>
                    <strong className="mt-1 block truncate text-sm text-tart-green">{report.quality.bestProduct?.name ?? "—"}</strong>
                    <span className="mt-1 block font-nums text-xs text-tart-green">میانگین {faScore(report.quality.bestProduct?.average)} از ۵</span>
                  </div>
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">ضعیف‌ترین محصول</p>
                    <strong className="mt-1 block truncate text-sm text-tart-brown">{report.quality.weakestProduct?.name ?? "—"}</strong>
                    <span className="mt-1 block font-nums text-xs text-tart-brown">میانگین {faScore(report.quality.weakestProduct?.average)} از ۵</span>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">میانگین امتیاز هر نان</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">محصول</th>
                        <th scope="col" className="py-2">تعداد کنترل‌ها</th>
                        <th scope="col" className="py-2">میانگین امتیاز</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.quality.products.map((product) => (
                        <tr key={product.productId} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="max-w-[220px] truncate py-3 text-right font-bold">{product.name}</th>
                          <td className="py-3 font-nums">{faNumber(product.checks)}</td>
                          <td className="py-3 font-nums">{faScore(product.average)} از ۵</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">روند میانگین روزانه</h3>
                <QualityTrendChart points={report.quality.days} />
              </div>
            )}
          </article>
        </section>
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">تخفیف‌ها</h2>
              <p className="text-xs text-tart-muted">کل تخفیف داده‌شده، تخفیف هر کد، کدهای پرتخفیف، سهم سفارش‌های تخفیف‌دار و روند روزانه در این بازه</p>
            </div>
            {report.discounts.discountedOrders === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه تخفیفی روی سفارش‌ها اعمال نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid gap-2 text-center sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl bg-tart-red/8 p-3">
                    <p className="text-xs text-tart-red-dark">کل تخفیف داده‌شده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{formatToman(report.discounts.totalDiscount, false)} <span className="text-xs font-bold">تومان</span></strong>
                  </div>
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs text-tart-muted">سفارش‌های دارای تخفیف</p>
                    <strong className="mt-1 block font-nums text-xl">{faNumber(report.discounts.discountedOrders)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">سهم از کل سفارش‌ها</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-brown">{report.discounts.share === null ? "—" : `${faNumber(report.discounts.share)}٪`}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-green/10 p-3">
                    <p className="text-xs text-tart-green">بیشترین تخفیف یک کد</p>
                    <strong className="mt-1 block truncate font-latin text-sm text-tart-green">{report.discounts.topCodes[0]?.code ?? "—"}</strong>
                    <span className="mt-1 block font-nums text-xs text-tart-green">{formatToman(report.discounts.topCodes[0]?.discount ?? 0, false)} تومان</span>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">تخفیف به تفکیک کد</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">کد</th>
                        <th scope="col" className="py-2">تخفیف داده‌شده</th>
                        <th scope="col" className="py-2">تعداد سفارش</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.discounts.codes.map((code) => (
                        <tr key={code.code} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" dir="ltr" className="py-3 text-right font-latin font-bold">{code.code}</th>
                          <td className="py-3 font-nums">{formatToman(code.discount, false)} تومان</td>
                          <td className="py-3 font-nums">{faNumber(code.orders)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">روند تخفیف روزانه</h3>
                <DiscountTrendChart points={report.discounts.days} />
              </div>
            )}
          </article>
        </section>
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">لغو سفارش‌ها</h2>
              <p className="text-xs text-tart-muted">تعداد و نرخ سفارش‌های لغوشده نسبت به کل سفارش‌های بازه، مبلغ کل لغوشده‌ها و تفکیک دلیل‌های لغو</p>
            </div>
            {report.cancelled.cancelledOrders === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه سفارشی لغو نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid gap-2 text-center sm:grid-cols-3">
                  <div className="rounded-xl bg-tart-red/8 p-3">
                    <p className="text-xs text-tart-red-dark">تعداد سفارش‌های لغوشده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{faNumber(report.cancelled.cancelledOrders)}</strong>
                    <span className="mt-1 block font-nums text-xs text-tart-red-dark">از {faNumber(report.cancelled.totalOrders)} سفارش بازه</span>
                  </div>
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">نرخ سفارش‌های لغوشده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-brown">{report.cancelled.rate === null ? "—" : `${faNumber(report.cancelled.rate)}٪`}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs text-tart-muted">مبلغ کل لغوشده‌ها</p>
                    <strong className="mt-1 block font-nums text-xl">{formatToman(report.cancelled.totalAmount, false)} <span className="text-xs font-bold">تومان</span></strong>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">تفکیک دلیل‌های لغو</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">دلیل لغو</th>
                        <th scope="col" className="py-2">تعداد سفارش</th>
                        <th scope="col" className="py-2">مبلغ سفارش‌ها</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.cancelled.reasons.map((reason) => (
                        <tr key={reason.reason} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="max-w-[260px] py-3 text-right font-bold text-pretty">{reason.reason}</th>
                          <td className="py-3 font-nums">{faNumber(reason.orders)}</td>
                          <td className="py-3 font-nums">{formatToman(reason.amount, false)} تومان</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
        </section>
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">مشتریان جدید و بازگشتی</h2>
              <p className="text-xs text-tart-muted">سهم سفارش‌های اول مشتریان جدید در برابر سفارش‌های مشتریان بازگشتی، درآمد و میانگین ارزش سفارش هر گروه، نرخ بازگشت مشتریان ماه قبل به ماه جاری و مشتریان جدید این بازه</p>
            </div>
            {report.newReturning.totalOrders === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه سفارشی برای تفکیک مشتریان جدید و بازگشتی ثبت نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="rounded-xl bg-tart-green/10 p-3">
                    <p className="text-xs font-bold text-tart-green">مشتریان جدید</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-green">
                      {faNumber(report.newReturning.newOrders)} <span className="text-xs font-bold">سفارش اول</span>
                    </strong>
                    <p className="mt-1 text-xs text-tart-green">
                      {report.newReturning.newShare === null ? "سهم از کل سفارش‌ها —" : `سهم ${faNumber(report.newReturning.newShare)}٪ از ${faNumber(report.newReturning.totalOrders)} سفارش`}
                    </p>
                    <div className="mt-3 space-y-1 border-t border-tart-green/20 pt-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-tart-green">درآمد پرداخت‌شده</span>
                        <strong className="font-nums text-tart-green">{formatToman(report.newReturning.newGroup.revenue, false)} تومان</strong>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-tart-green">میانگین ارزش سفارش</span>
                        <strong className="font-nums text-tart-green">{formatToman(report.newReturning.newGroup.averageOrderValue, false)} تومان</strong>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs font-bold text-tart-charcoal">مشتریان بازگشتی</p>
                    <strong className="mt-1 block font-nums text-xl">
                      {faNumber(report.newReturning.returningOrders)} <span className="text-xs font-bold">سفارش</span>
                    </strong>
                    <p className="mt-1 text-xs text-tart-muted">
                      {report.newReturning.returningShare === null ? "سهم از کل سفارش‌ها —" : `سهم ${faNumber(report.newReturning.returningShare)}٪ از ${faNumber(report.newReturning.totalOrders)} سفارش`}
                    </p>
                    <div className="mt-3 space-y-1 border-t border-tart-charcoal/10 pt-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <span className="text-tart-muted">درآمد پرداخت‌شده</span>
                        <strong className="font-nums">{formatToman(report.newReturning.returningGroup.revenue, false)} تومان</strong>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-tart-muted">میانگین ارزش سفارش</span>
                        <strong className="font-nums">{formatToman(report.newReturning.returningGroup.averageOrderValue, false)} تومان</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-tart-gold/15 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-tart-brown">نرخ بازگشت مشتریان</p>
                      <p className="mt-0.5 text-[11px] leading-6 text-tart-brown">
                        مشتریان {report.newReturning.returnRate.previousMonthLabel} که در {report.newReturning.returnRate.currentMonthLabel} دوباره سفارش دادند
                      </p>
                    </div>
                    <strong className="font-nums text-xl text-tart-brown">
                      {report.newReturning.returnRate.rate === null ? "—" : `${faNumber(report.newReturning.returnRate.rate)}٪`}
                    </strong>
                  </div>
                  <p className="mt-2 text-[11px] leading-6 text-tart-brown">
                    {report.newReturning.returnRate.rate === null
                      ? "در ماه قبل مشتری‌ای با سفارش ثبت‌شده نبوده است."
                      : `${faNumber(report.newReturning.returnRate.returningCustomers)} از ${faNumber(report.newReturning.returnRate.previousCustomers)} مشتری ماه قبل در ماه جاری دوباره سفارش داده‌اند.`}
                  </p>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">مشتریان جدید این بازه</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">مشتری</th>
                        <th scope="col" className="py-2">تلفن</th>
                        <th scope="col" className="py-2">تاریخ اولین سفارش</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.newReturning.newCustomers.map((customer, index) => (
                        <tr key={`${customer.phone}-${customer.firstOrderAt}-${index}`} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="max-w-[220px] truncate py-3 text-right font-bold">{customer.name}</th>
                          <td dir="ltr" className="py-3 text-left font-nums text-xs text-tart-muted">{customer.phone}</td>
                          <td className="whitespace-nowrap py-3 text-xs">{customer.firstOrderDate}</td>
                        </tr>
                      ))}
                      {!report.newReturning.newCustomers.length && (
                        <tr>
                          <td colSpan={3} className="py-8 text-center text-sm text-tart-muted">مشتری جدیدی در این بازه ثبت نشده است.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
        </section>
        {wasteFlour && (
          <section>
            <article className={cardClass}>
              <div>
                <h2 className="font-extrabold">ضایعات و آرد</h2>
                <p className="text-xs text-tart-muted">تعداد کیسه و وزن کل آرد تحویلی، تعداد و برآورد تومانی ضایعات، سهم ضایعات از آرد تحویلی و تفکیک ضایعات به تفکیک محصول و دلیل در این بازه</p>
              </div>
              {flourEmpty && wasteEmpty ? (
                <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه نه تحویل آردی و نه ضایعات نانی ثبت نشده است.</p>
              ) : (
                <div className="mt-3">
                  <div className="grid gap-2 text-center sm:grid-cols-2 xl:grid-cols-5">
                    {flourEmpty ? (
                      <div className="rounded-xl bg-tart-cream p-3 sm:col-span-2 xl:col-span-2">
                        <p className="text-xs text-tart-muted">تحویل آرد</p>
                        <p className="mt-1 text-sm leading-7 text-tart-muted">در این بازه تحویل آردی ثبت نشده است.</p>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-xl bg-tart-cream p-3">
                          <p className="text-xs text-tart-muted">تعداد کیسه‌های آرد</p>
                          <strong className="mt-1 block font-nums text-xl">{faNumber(wasteFlour.flourSacks)}</strong>
                          <span className="mt-1 block text-xs text-tart-muted">کیسه</span>
                        </div>
                        <div className="rounded-xl bg-tart-cream p-3">
                          <p className="text-xs text-tart-muted">وزن کل آرد تحویلی</p>
                          <strong className="mt-1 block font-nums text-xl">{faNumber(wasteFlour.flourWeightKg)}</strong>
                          <span className="mt-1 block text-xs text-tart-muted">کیلوگرم</span>
                        </div>
                      </>
                    )}
                    {wasteEmpty ? (
                      <div className="rounded-xl bg-tart-cream p-3 sm:col-span-2 xl:col-span-2">
                        <p className="text-xs text-tart-muted">ضایعات نان</p>
                        <p className="mt-1 text-sm leading-7 text-tart-muted">در این بازه ضایعات نانی ثبت نشده است.</p>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-xl bg-tart-red/8 p-3">
                          <p className="text-xs text-tart-red-dark">تعداد ضایعات</p>
                          <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{faNumber(wasteFlour.wastePieces)}</strong>
                          <span className="mt-1 block text-xs text-tart-red-dark">عدد</span>
                        </div>
                        <div className="rounded-xl bg-tart-red/8 p-3">
                          <p className="text-xs text-tart-red-dark">برآورد تومانی ضایعات</p>
                          <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{formatToman(wasteFlour.wasteValue, false)}</strong>
                          <span className="mt-1 block text-xs text-tart-red-dark">تومان</span>
                        </div>
                      </>
                    )}
                    {!flourEmpty && !wasteEmpty && (
                      <div className="rounded-xl bg-tart-gold/15 p-3">
                        <p className="text-xs text-tart-brown">سهم ضایعات از آرد تحویلی</p>
                        <strong className="mt-1 block font-nums text-xl text-tart-brown">
                          {wasteFlour.wasteShare === null ? "—" : `${faScore(wasteFlour.wasteShare)}٪`}
                        </strong>
                        <span className="mt-1 block text-[11px] leading-5 text-tart-brown">بر اساس وزن ضایعات و آرد تحویلی</span>
                      </div>
                    )}
                  </div>

                  {!flourEmpty && !wasteEmpty && wasteFlour.wasteShare === null && (
                    <p className="mt-3 rounded-xl bg-tart-gold/12 px-4 py-3 text-xs leading-6 text-tart-brown">
                      {wasteFlour.wasteWeightComplete
                        ? "برای محاسبهٔ سهم ضایعات از آرد تحویلی، وزن آرد تحویلی و وزن محصولات ضایعات باید بزرگ‌تر از صفر باشد."
                        : "وزن همهٔ محصولات ضایعاتی در فهرست محصولات ثبت نشده است؛ سهم ضایعات از آرد تحویلی قابل محاسبه نیست."}
                    </p>
                  )}

                  {!wasteEmpty && (
                    <>
                      <h3 className="mt-4 text-sm font-extrabold">تفکیک ضایعات به تفکیک محصول</h3>
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full min-w-[420px] text-sm">
                          <thead>
                            <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                              <th scope="col" className="py-2">محصول</th>
                              <th scope="col" className="py-2">تعداد</th>
                              <th scope="col" className="py-2">برآورد تومانی</th>
                            </tr>
                          </thead>
                          <tbody>
                            {wasteFlour.wasteProducts.map((product) => (
                              <tr key={product.productId} className="border-b border-tart-charcoal/5 last:border-0">
                                <th scope="row" className="max-w-[220px] truncate py-3 text-right font-bold">{product.name}</th>
                                <td className="py-3 font-nums">{faNumber(product.pieces)}</td>
                                <td className="py-3 font-nums">{formatToman(product.value, false)} تومان</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <h3 className="mt-4 text-sm font-extrabold">تفکیک ضایعات به تفکیک دلیل</h3>
                      <div className="mt-2 overflow-x-auto">
                        <table className="w-full min-w-[420px] text-sm">
                          <thead>
                            <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                              <th scope="col" className="py-2">دلیل</th>
                              <th scope="col" className="py-2">تعداد</th>
                              <th scope="col" className="py-2">برآورد تومانی</th>
                            </tr>
                          </thead>
                          <tbody>
                            {wasteFlour.wasteReasons.map((reason) => (
                              <tr key={reason.reason} className="border-b border-tart-charcoal/5 last:border-0">
                                <th scope="row" className="max-w-[220px] truncate py-3 text-right font-bold">{reason.reason}</th>
                                <td className="py-3 font-nums">{faNumber(reason.pieces)}</td>
                                <td className="py-3 font-nums">{formatToman(reason.value, false)} تومان</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              )}
            </article>
          </section>
        )}
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">عمده‌فروشی</h2>
              <p className="text-xs text-tart-muted">فروش هر نانوایی، محصولات پرفروش، خریداران برتر، بدهی‌های پرداخت‌نشده و روند روزانهٔ سفارش‌های عمده در این بازه</p>
            </div>
            {report.wholesale.totalOrders === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه سفارش عمده‌ای ثبت نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid gap-2 text-center sm:grid-cols-3">
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs text-tart-muted">سفارش‌های عمده</p>
                    <strong className="mt-1 block font-nums text-xl">{faNumber(report.wholesale.totalOrders)}</strong>
                  </div>
                  <div className="rounded-xl bg-tart-red/8 p-3">
                    <p className="text-xs text-tart-red-dark">جمع فروش عمده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{formatToman(report.wholesale.totalSales, false)} <span className="text-xs font-bold">تومان</span></strong>
                  </div>
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">بدهی‌های پرداخت‌نشده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-brown">{formatToman(report.wholesale.unpaidBalance, false)} <span className="text-xs font-bold">تومان</span></strong>
                    <span className="mt-1 block font-nums text-[11px] text-tart-brown">{faNumber(report.wholesale.unpaidOrders)} سفارش</span>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">فروش هر نانوایی</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[460px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">نانوایی</th>
                        <th scope="col" className="py-2">سفارش</th>
                        <th scope="col" className="py-2">تعداد نان</th>
                        <th scope="col" className="py-2">فروش</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.wholesale.bakerySales.map((bakery) => (
                        <tr key={bakery.slug} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="max-w-[240px] truncate py-3 text-right font-bold">{bakery.name}</th>
                          <td className="py-3 font-nums">{faNumber(bakery.orders)}</td>
                          <td className="py-3 font-nums">{faNumber(bakery.quantity)}</td>
                          <td className="py-3 font-nums font-bold">{formatToman(bakery.sales)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 grid gap-4 xl:grid-cols-2">
                  <div>
                    <h3 className="text-sm font-extrabold">محصولات پرفروش عمده</h3>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[340px] text-sm">
                        <thead>
                          <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                            <th scope="col" className="py-2">محصول</th>
                            <th scope="col" className="py-2">تعداد</th>
                            <th scope="col" className="py-2">فروش</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.wholesale.topProducts.map((product, index) => (
                            <tr key={`${product.name}-${index}`} className="border-b border-tart-charcoal/5 last:border-0">
                              <th scope="row" className="max-w-[200px] truncate py-2.5 text-right font-bold">{product.name}</th>
                              <td className="py-2.5 font-nums">{faNumber(product.quantity)}</td>
                              <td className="py-2.5 font-nums">{formatToman(product.sales)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold">خریداران برتر عمده</h3>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[340px] text-sm">
                        <thead>
                          <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                            <th scope="col" className="py-2">خریدار</th>
                            <th scope="col" className="py-2">سفارش</th>
                            <th scope="col" className="py-2">خرید</th>
                          </tr>
                        </thead>
                        <tbody>
                          {report.wholesale.topBuyers.map((buyer, index) => (
                            <tr key={`${buyer.businessName}-${index}`} className="border-b border-tart-charcoal/5 last:border-0">
                              <th scope="row" className="max-w-[200px] py-2.5 text-right">
                                <span className="block truncate font-bold">{buyer.businessName}</span>
                                <span dir="ltr" className="block font-nums text-[10px] text-tart-muted">{buyer.phone}</span>
                              </th>
                              <td className="py-2.5 font-nums">{faNumber(buyer.orders)}</td>
                              <td className="py-2.5 font-nums font-bold">{formatToman(buyer.revenue)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">روند روزانهٔ سفارش‌های عمده</h3>
                <div className="mt-2 max-h-64 overflow-y-auto rounded-xl border border-tart-charcoal/8">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2 pr-3">روز</th>
                        <th scope="col" className="py-2">سفارش</th>
                        <th scope="col" className="py-2 pl-3">فروش</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.wholesale.daily.map((day) => (
                        <tr key={day.date} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="whitespace-nowrap py-2.5 pr-3 text-right font-bold">{day.label}</th>
                          <td className="py-2.5 font-nums">{faNumber(day.orders)}</td>
                          <td className="py-2.5 pl-3 font-nums font-bold">{formatToman(day.sales)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
        </section>
        <section>
          <article className={cardClass}>
            <div>
              <h2 className="font-extrabold">زمان آماده‌سازی سفارش</h2>
              <p className="text-xs text-tart-muted">میانگین زمان از ثبت تا تأیید، از تأیید تا آماده و از آماده تا تحویل از تاریخچهٔ وضعیت سفارش‌ها، میانگین کل ثبت تا تحویل، تفکیک حضوری و پیک، بدترین روز و روند روزانه در این بازه</p>
            </div>
            {report.prepTime.measuredOrders === 0 ? (
              <p className="py-10 text-center text-sm leading-7 text-tart-muted">در این بازه سفارشی با تاریخچهٔ وضعیت کافی برای اندازه‌گیری زمان آماده‌سازی ثبت نشده است.</p>
            ) : (
              <div className="mt-3">
                <div className="grid gap-2 text-center sm:grid-cols-2">
                  <div className="rounded-xl bg-tart-cream p-3">
                    <p className="text-xs text-tart-muted">سفارش‌های اندازه‌گیری‌شده</p>
                    <strong className="mt-1 block font-nums text-xl">{faNumber(report.prepTime.measuredOrders)}</strong>
                    <span className="mt-1 block text-[11px] text-tart-muted">از {faNumber(report.totals.orders)} سفارش بازه</span>
                  </div>
                  <div className="rounded-xl bg-tart-red/8 p-3">
                    <p className="text-xs text-tart-red-dark">میانگین کل (ثبت تا تحویل)</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{faDuration(report.prepTime.total.averageMinutes)}</strong>
                    <span className="mt-1 block text-[11px] text-tart-red-dark">
                      {report.prepTime.total.orders > 0
                        ? `از ${faNumber(report.prepTime.total.orders)} سفارش با هر سه مرحله`
                        : "برای میانگین کل، سفارش با هر سه مرحله ثبت نشده است."}
                    </span>
                  </div>
                </div>

                <div className="mt-2 grid gap-2 text-center sm:grid-cols-3">
                  <div className="rounded-xl bg-tart-gold/15 p-3">
                    <p className="text-xs text-tart-brown">ثبت تا تأیید</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-brown">{faDuration(report.prepTime.confirm.averageMinutes)}</strong>
                    <span className="mt-1 block text-[11px] text-tart-brown">
                      {report.prepTime.confirm.orders > 0 ? `از ${faNumber(report.prepTime.confirm.orders)} سفارش` : "سفارش با هر دو زمان ثبت نشده است."}
                    </span>
                  </div>
                  <div className="rounded-xl bg-tart-green/10 p-3">
                    <p className="text-xs text-tart-green">تأیید تا آماده</p>
                    <strong className="mt-1 block font-nums text-xl text-tart-green">{faDuration(report.prepTime.ready.averageMinutes)}</strong>
                    <span className="mt-1 block text-[11px] text-tart-green">
                      {report.prepTime.ready.orders > 0 ? `از ${faNumber(report.prepTime.ready.orders)} سفارش` : "سفارش با هر دو زمان ثبت نشده است."}
                    </span>
                  </div>
                  <div className="rounded-xl bg-tart-charcoal/6 p-3">
                    <p className="text-xs text-tart-muted">آماده تا تحویل</p>
                    <strong className="mt-1 block font-nums text-xl">{faDuration(report.prepTime.deliver.averageMinutes)}</strong>
                    <span className="mt-1 block text-[11px] text-tart-muted">
                      {report.prepTime.deliver.orders > 0 ? `از ${faNumber(report.prepTime.deliver.orders)} سفارش` : "سفارش با هر دو زمان ثبت نشده است."}
                    </span>
                  </div>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">تفکیک حضوری و پیک</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">روش تحویل</th>
                        <th scope="col" className="py-2">سفارش اندازه‌گیری‌شده</th>
                        <th scope="col" className="py-2">ثبت تا تأیید</th>
                        <th scope="col" className="py-2">تأیید تا آماده</th>
                        <th scope="col" className="py-2">آماده تا تحویل</th>
                        <th scope="col" className="py-2">میانگین کل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.prepTime.methods.map((method) => (
                        <tr key={method.key} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="py-3 text-right font-bold">{method.label}</th>
                          <td className="py-3 font-nums">{faNumber(method.orders)}</td>
                          <td className="py-3 font-nums">{faDuration(method.confirm.averageMinutes)}</td>
                          <td className="py-3 font-nums">{faDuration(method.ready.averageMinutes)}</td>
                          <td className="py-3 font-nums">{faDuration(method.deliver.averageMinutes)}</td>
                          <td className="py-3 font-nums font-bold">{faDuration(method.total.averageMinutes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3 className="mt-4 text-sm font-extrabold">بدترین روز</h3>
                {report.prepTime.worstDay ? (
                  <div className="mt-2 rounded-xl bg-tart-gold/15 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-extrabold text-tart-brown">{report.prepTime.worstDay.label}</p>
                        <p className="mt-1 text-[11px] leading-6 text-tart-brown">
                          {faNumber(report.prepTime.worstDay.total.orders)} سفارش کامل · ثبت تا تأیید {faDuration(report.prepTime.worstDay.confirm.averageMinutes)} · تأیید تا آماده {faDuration(report.prepTime.worstDay.ready.averageMinutes)} · آماده تا تحویل {faDuration(report.prepTime.worstDay.deliver.averageMinutes)}
                        </p>
                      </div>
                      <strong className="font-nums text-xl text-tart-brown">{faDuration(report.prepTime.worstDay.total.averageMinutes)}</strong>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 rounded-xl bg-tart-cream p-3 text-xs leading-6 text-tart-muted">در این بازه روزی با سفارش دارای هر سه مرحله ثبت نشده است؛ بدترین روز قابل محاسبه نیست.</p>
                )}

                <h3 className="mt-4 text-sm font-extrabold">روند روزانه</h3>
                {prepTimeTrend.length ? (
                  <PrepTimeTrendChart points={prepTimeTrend} />
                ) : (
                  <p className="mt-2 rounded-xl bg-tart-cream p-3 text-xs leading-6 text-tart-muted">برای رسم روند روزانه، سفارش دارای هر سه مرحله در روزهای این بازه ثبت نشده است.</p>
                )}
                <div className="mt-2 max-h-72 overflow-y-auto rounded-xl border border-tart-charcoal/8">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2 pr-3">روز</th>
                        <th scope="col" className="py-2">سفارش اندازه‌گیری‌شده</th>
                        <th scope="col" className="py-2">ثبت تا تأیید</th>
                        <th scope="col" className="py-2">تأیید تا آماده</th>
                        <th scope="col" className="py-2">آماده تا تحویل</th>
                        <th scope="col" className="py-2 pl-3">میانگین کل</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.prepTime.days.map((day) => (
                        <tr key={day.key} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="whitespace-nowrap py-2.5 pr-3 text-right font-bold">{day.label}</th>
                          <td className="py-2.5 font-nums">{faNumber(day.orders)}</td>
                          <td className="py-2.5 font-nums">{faDuration(day.confirm.averageMinutes)}</td>
                          <td className="py-2.5 font-nums">{faDuration(day.ready.averageMinutes)}</td>
                          <td className="py-2.5 font-nums">{faDuration(day.deliver.averageMinutes)}</td>
                          <td className="py-2.5 pl-3 font-nums font-bold">{faDuration(day.total.averageMinutes)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </article>
        </section>
        <section aria-labelledby="pos-sales-report-title" className="mt-6 space-y-3">
          <div>
            <h2 id="pos-sales-report-title" className="text-lg font-extrabold">فروش حضوری (صندوق)</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">فروش‌های ثبت‌شده در صندوق حضوری، تفکیک پرداخت، تخفیف و ابطال/مرجوعی.</p>
          </div>
          {report.posSales.orders === 0 && report.posSales.voidedOrders === 0 ? (
            <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white/60 px-4 py-8 text-center text-sm text-tart-muted">
              در این بازه فروش حضوری ثبت نشده است.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">تعداد فروش</span>
                  <strong className="mt-1 block font-nums text-xl">{faNumber(report.posSales.orders)}</strong>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">جمع فروش</span>
                  <strong className="mt-1 block font-nums text-xl text-tart-green">{formatToman(report.posSales.revenue, false)}</strong>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">میانگین هر فروش</span>
                  <strong className="mt-1 block font-nums text-xl">{formatToman(report.posSales.averageOrderValue, false)}</strong>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">تخفیف داده‌شده</span>
                  <strong className="mt-1 block font-nums text-xl text-tart-brown">{formatToman(report.posSales.discount, false)}</strong>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">ابطال / مرجوعی</span>
                  <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{faNumber(report.posSales.voidedOrders)}</strong>
                  <span className="mt-1 block text-[11px] text-tart-muted">{formatToman(report.posSales.voidedAmount, false)} تومان</span>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className={cardClass}>
                  <h3 className="text-sm font-extrabold">تفکیک روش پرداخت</h3>
                  <table className="mt-2 w-full text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2">روش</th>
                        <th scope="col" className="py-2">فروش</th>
                        <th scope="col" className="py-2 pl-3">مبلغ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.posSales.paymentMethods.map((method) => (
                        <tr key={method.method} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="py-2.5 text-right font-bold">{methodLabels[method.method] ?? method.method}</th>
                          <td className="py-2.5 font-nums">{faNumber(method.orders)}</td>
                          <td className="py-2.5 pl-3 font-nums">{formatToman(method.revenue, false)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={cardClass}>
                  <h3 className="text-sm font-extrabold">نان‌های پرفروش حضوری</h3>
                  {report.posSales.topProducts.length === 0 ? (
                    <p className="mt-3 text-xs text-tart-muted">قلمی برای فروش حضوری ثبت نشده است.</p>
                  ) : (
                    <ul className="mt-2 space-y-2 text-sm">
                      {report.posSales.topProducts.map((product) => (
                        <li key={product.name} className="flex items-center justify-between gap-2 border-b border-tart-charcoal/5 pb-2 last:border-0">
                          <span>{product.name}</span>
                          <span className="font-nums text-xs text-tart-muted">{faNumber(product.quantity)} عدد · {formatToman(product.revenue, false)} تومان</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {report.posSales.days.length > 0 && (
                <div className={cardClass}>
                  <h3 className="text-sm font-extrabold">روند روزانهٔ فروش حضوری</h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead>
                        <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                          <th scope="col" className="py-2">روز</th>
                          <th scope="col" className="py-2">فروش</th>
                          <th scope="col" className="py-2 pl-3">مبلغ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.posSales.days.map((day) => (
                          <tr key={day.date} className="border-b border-tart-charcoal/5 last:border-0">
                            <th scope="row" className="py-2.5 text-right font-bold">{day.label}</th>
                            <td className="py-2.5 font-nums">{faNumber(day.orders)}</td>
                            <td className="py-2.5 pl-3 font-nums">{formatToman(day.revenue, false)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <section aria-labelledby="courier-report-title" className="mt-6 space-y-3">
          <div>
            <h2 id="courier-report-title" className="text-lg font-extrabold">عملکرد پیک‌ها</h2>
            <p className="mt-1 text-xs leading-6 text-tart-muted">
              تحویل هر پیک، زمان آماده تا برداشتن و برداشتن تا تحویل، تحویل به‌موقع و دیر، تحویل ناموفق و تسویهٔ نقد با صندوق.
            </p>
          </div>
          {report.couriers.deliveries === 0 && report.couriers.failed === 0 && report.couriers.couriers.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white/60 px-4 py-8 text-center text-sm text-tart-muted">
              در این بازه سفارشی به پیک سپرده نشده است.
            </p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">تحویل موفق</span>
                  <strong className="mt-1 block font-nums text-xl text-tart-green">{faNumber(report.couriers.deliveries)}</strong>
                  <span className="mt-1 block text-[11px] text-tart-muted">
                    {faNumber(report.couriers.onTime)} به‌موقع · {faNumber(report.couriers.late)} دیر
                  </span>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">تحویل ناموفق</span>
                  <strong className="mt-1 block font-nums text-xl text-tart-red-dark">{faNumber(report.couriers.failed)}</strong>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">نقد دریافت‌شده</span>
                  <strong className="mt-1 block font-nums text-xl">{formatToman(report.couriers.cashCollected, false)}</strong>
                  <span className="mt-1 block text-[11px] text-tart-muted">تومان</span>
                </div>
                <div className={cardClass}>
                  <span className="text-xs text-tart-muted">تسویه با صندوق</span>
                  <strong className="mt-1 block font-nums text-xl">{formatToman(report.couriers.handoverAmount, false)}</strong>
                  <span className="mt-1 block text-[11px] text-tart-muted">
                    {faNumber(report.couriers.handovers)} تحویل · در انتظار تأیید {formatToman(report.couriers.pendingHandoverAmount, false)} تومان ({faNumber(report.couriers.pendingHandovers)})
                  </span>
                </div>
              </div>

              {report.couriers.topCourier && (
                <p className="rounded-2xl bg-tart-gold/15 px-4 py-3 text-xs font-bold leading-6 text-tart-brown">
                  بهترین پیک این بازه: {report.couriers.topCourier.name} با {faNumber(report.couriers.topCourier.deliveries)} تحویل موفق
                  {report.couriers.topCourier.onTime > 0 ? ` (${faNumber(report.couriers.topCourier.onTime)} به‌موقع)` : ""}.
                </p>
              )}

              <div className={cardClass}>
                <h3 className="text-sm font-extrabold">جدول عملکرد پیک‌ها</h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[820px] text-sm">
                    <thead>
                      <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                        <th scope="col" className="py-2 pr-1">پیک</th>
                        <th scope="col" className="py-2">تحویل</th>
                        <th scope="col" className="py-2">به‌موقع</th>
                        <th scope="col" className="py-2">دیر</th>
                        <th scope="col" className="py-2">ناموفق</th>
                        <th scope="col" className="py-2">آماده تا برداشتن</th>
                        <th scope="col" className="py-2">برداشتن تا تحویل</th>
                        <th scope="col" className="py-2">نقد دریافت‌شده</th>
                        <th scope="col" className="py-2 pl-1">در انتظار صندوق</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.couriers.couriers.map((courier) => (
                        <tr key={courier.courierId} className="border-b border-tart-charcoal/5 last:border-0">
                          <th scope="row" className="whitespace-nowrap py-2.5 pr-1 text-right font-bold">{courier.name}</th>
                          <td className="py-2.5 font-nums">{faNumber(courier.deliveries)}</td>
                          <td className="py-2.5 font-nums text-tart-green">{faNumber(courier.onTime)}</td>
                          <td className="py-2.5 font-nums text-tart-red-dark">{faNumber(courier.late)}</td>
                          <td className="py-2.5 font-nums">{faNumber(courier.failed)}</td>
                          <td className="py-2.5 font-nums">{faDuration(courier.avgReadyToPicked)}</td>
                          <td className="py-2.5 font-nums">{faDuration(courier.avgPickedToDelivered)}</td>
                          <td className="py-2.5 font-nums">{formatToman(courier.cashCollected, false)}</td>
                          <td className="py-2.5 pl-1 font-nums">{formatToman(courier.pendingHandoverAmount, false)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {report.couriers.days.length > 0 && (
                <div className={cardClass}>
                  <h3 className="text-sm font-extrabold">روند روزانهٔ تحویل پیک</h3>
                  <div className="mt-2 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead>
                        <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                          <th scope="col" className="py-2">روز</th>
                          <th scope="col" className="py-2">تحویل موفق</th>
                          <th scope="col" className="py-2 pl-3">ناموفق</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.couriers.days.map((day) => (
                          <tr key={day.date} className="border-b border-tart-charcoal/5 last:border-0">
                            <th scope="row" className="py-2.5 text-right font-bold">{day.label}</th>
                            <td className="py-2.5 font-nums">{faNumber(day.deliveries)}</td>
                            <td className="py-2.5 pl-3 font-nums text-tart-red-dark">{faNumber(day.failed)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
        <p className="text-[11px] leading-6 text-tart-muted">درآمد و رتبه‌بندی خرید فقط بر اساس پرداخت‌های موفق محاسبه می‌شود؛ تعداد سفارش‌ها شامل همهٔ وضعیت‌هاست. حداکثر {faNumber(5000)} سفارش در هر بازه گزارش می‌شود.</p>
      </>}
      {!busy && !error && report && report.totals.orders === 0 && <p className="sr-only" role="status">در بازهٔ انتخاب‌شده سفارشی ثبت نشده است.</p>}
    </div>
  );
}

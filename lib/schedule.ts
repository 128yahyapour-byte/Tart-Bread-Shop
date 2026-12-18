import { DELIVERY_SLOTS, type DeliverySlot } from "@/lib/delivery-slots";

/**
 * برنامهٔ هفتگی پخت مجتمع نان تارت.
 * محتوای برنامه از سایت استاتیک قدومی به همین سایت منتقل شده است؛
 * ساعات دقیق، تعداد و ظرفیت هر بازه همچنان جای‌خالیِ در انتظار تأیید مجتمع‌اند
 * و ظرفیت واقعی هر روز در صفحهٔ تسویه از جدول ظرفیت تحویل خوانده می‌شود.
 */

export interface ScheduleProduct {
  id: string;
  name: string;
  href: string;
}

export const SCHEDULE_PRODUCTS: Record<string, ScheduleProduct> = {
  tannouri: { id: "tannouri", name: "نان تنوری", href: "/products/tanoori" },
  lavash: { id: "lavash", name: "لواش اتوماتیک", href: "/products/lavash" },
  toast: { id: "toast", name: "نان تست", href: "/products/toast" },
  baguette: { id: "baguette", name: "باگت", href: "/products/baguette" },
  pizza: { id: "pizza", name: "نان پیتزا", href: "/products/pizza" },
  roghani: { id: "roghani", name: "نان روغنی", href: "/products/roghani" },
  feteer: { id: "feteer", name: "فطیر", href: "/products/fateer" },
  other: { id: "other", name: "نان آرد کامل و سایر", href: "/products/wholegrain" }
};

export type ScheduleSlotName = "صبح" | "ظهر" | "عصر";

export interface ScheduleSlot {
  name: ScheduleSlotName;
  deliverySlot: DeliverySlot;
  time: string;
  products: string[];
  capacity: string;
  note: string;
}

export interface ScheduleDay {
  id: string;
  name: string;
  story: string;
  slots: ScheduleSlot[];
}

const slotToDelivery: Record<ScheduleSlotName, DeliverySlot> = {
  صبح: DELIVERY_SLOTS[0],
  ظهر: DELIVERY_SLOTS[1],
  عصر: DELIVERY_SLOTS[2]
};

const slot = (name: ScheduleSlotName, products: string[], extra: Partial<ScheduleSlot> = {}): ScheduleSlot => ({
  name,
  deliverySlot: slotToDelivery[name],
  time: "",
  products,
  capacity: "",
  note: "",
  ...extra
});

export const SCHEDULE_DAYS: ScheduleDay[] = [
  {
    id: "shanbe",
    name: "شنبه",
    story:
      "هفتهٔ تارت با تنور گرم می‌شود. محمد یحیی‌پور هر شنبه پیش از طلوع در مجتمع حاضر است؛ نخستین دست تنوری پیش از آنکه شهر بیدار شود، از تنور بیرون می‌آید و بوی تازهٔ آن تا سرِ کوچه می‌رود. این چیدمان، نمونهٔ پیش‌نمایش برنامهٔ پخت است.",
    slots: [slot("صبح", ["tannouri", "lavash"]), slot("ظهر", ["baguette", "toast"]), slot("عصر", ["pizza"])]
  },
  {
    id: "yekshanbe",
    name: "یکشنبه",
    story: "",
    slots: [slot("صبح", ["tannouri", "roghani"]), slot("ظهر", ["lavash"]), slot("عصر", ["feteer"])]
  },
  {
    id: "doshanbe",
    name: "دوشنبه",
    story: "",
    slots: [slot("صبح", ["tannouri", "toast"]), slot("ظهر", ["baguette"]), slot("عصر", ["pizza", "other"])]
  },
  {
    id: "seshanbe",
    name: "سه‌شنبه",
    story: "",
    slots: [slot("صبح", ["tannouri", "lavash"]), slot("ظهر", ["roghani"]), slot("عصر", ["feteer", "toast"])]
  },
  {
    id: "chaharshanbe",
    name: "چهارشنبه",
    story: "",
    slots: [slot("صبح", ["tannouri"]), slot("ظهر", ["lavash", "baguette"]), slot("عصر", ["pizza"])]
  },
  {
    id: "panjshanbe",
    name: "پنجشنبه",
    story:
      "پنجشنبه شلوغ‌ترین روزِ تنور است؛ سفارش‌ها پیش از تعطیل آخر هفته بیشتر می‌شود و بازه‌های صبح و ظهر زودتر پر می‌شوند.",
    slots: [slot("صبح", ["tannouri", "lavash", "feteer"]), slot("ظهر", ["baguette", "roghani"]), slot("عصر", ["pizza", "toast"])]
  },
  {
    id: "jome",
    name: "جمعه",
    story:
      "جمعه‌ها تنور آرام‌تر می‌گیرد تا تیم استراحت کند و خمیرِ هفتهٔ بعد جا بیفتد؛ چیدمان این روز در نسخهٔ نهایی پس از تأیید مجتمع کامل می‌شود.",
    slots: [
      slot("صبح", ["tannouri"]),
      slot("ظهر", ["lavash"]),
      slot("عصر", [], { note: "در این پیش‌نمایش، پخت عصر جمعه بسته در نظر گرفته شده؛ برنامهٔ نهایی پس از تأیید مجتمع اعلام می‌شود." })
    ]
  }
];

/** شناسهٔ روز جاری هفته به وقت تهران (شنبه تا جمعه) بر اساس همان کلیدهای برنامه. */
export function tehranWeekdayId(now = new Date()): string {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", weekday: "short" }).format(now);
  const map: Record<string, string> = {
    Sat: "shanbe",
    Sun: "yekshanbe",
    Mon: "doshanbe",
    Tue: "seshanbe",
    Wed: "chaharshanbe",
    Thu: "panjshanbe",
    Fri: "jome"
  };
  return map[weekday] ?? "shanbe";
}

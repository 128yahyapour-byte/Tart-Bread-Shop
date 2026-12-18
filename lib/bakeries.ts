import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { tehranToday } from "@/lib/admin/tehran";
import { tehranWeekdayId } from "@/lib/schedule";
import { SITE_ORIGIN } from "@/lib/seo";
import {
  findWholesaleWindow,
  quoteWholesaleOrder,
  wholesaleItemsQuantity,
  wholesaleMinOrderFor,
  wholesaleTierForQuantity,
  wholesaleTierRangeLabel,
  wholesaleTiersFor,
  wholesaleUnitPrice,
  wholesaleWindowTimeLabel,
  wholesaleWindowZoneNames,
  type WholesaleConfig,
  type WholesaleDeliveryWindow,
  type WholesaleDeliveryZone,
  type WholesalePriceTier
} from "@/lib/wholesale-pricing";

export {
  findWholesaleWindow,
  quoteWholesaleOrder,
  wholesaleItemsQuantity,
  wholesaleMinOrderFor,
  wholesaleTierForQuantity,
  wholesaleTierRangeLabel,
  wholesaleTiersFor,
  wholesaleUnitPrice,
  wholesaleWindowTimeLabel,
  wholesaleWindowZoneNames
};
export type { WholesaleConfig, WholesaleDeliveryWindow, WholesaleDeliveryZone, WholesalePriceTier };

/**
 * پروندهٔ نانوایی‌های کاشمر (B2B).
 * فایل data/bakeries.json روی سرور خوانده و اعتبارسنجی می‌شود؛ صفحه‌های /b2b و
 * /b2b/[slug] و API درخواست عمده‌فروشی همه از همین خواننده استفاده می‌کنند.
 * ساعت کاری هر روز به وقت تهران است و وضعیت باز/بستهٔ «همین حالا» از همان
 * ساعت‌ها و ساعت جاری تهران حساب می‌شود.
 */

export const BAKERY_BREAD_IDS = [
  "tannouri",
  "lavash",
  "toast",
  "baguette",
  "pizza",
  "roghani",
  "feteer",
  "other"
] as const;

export type BakeryBread = (typeof BAKERY_BREAD_IDS)[number];

export const BAKERY_BREAD_LABELS: Record<BakeryBread, string> = {
  tannouri: "تنوری",
  lavash: "لواش اتوماتیک",
  toast: "تست",
  baguette: "باگت",
  pizza: "پیتزا",
  roghani: "روغنی",
  feteer: "فطیر",
  other: "سایر"
};

export const BAKERY_BREADS = BAKERY_BREAD_IDS.map((id) => ({ id, label: BAKERY_BREAD_LABELS[id] })) as {
  id: BakeryBread;
  label: string;
}[];

export const BAKERY_DAY_IDS = [
  "shanbe",
  "yekshanbe",
  "doshanbe",
  "seshanbe",
  "chaharshanbe",
  "panjshanbe",
  "jome"
] as const;

export type BakeryDayId = (typeof BAKERY_DAY_IDS)[number];

export const BAKERY_DAY_LABELS: Record<BakeryDayId, string> = {
  shanbe: "شنبه",
  yekshanbe: "یکشنبه",
  doshanbe: "دوشنبه",
  seshanbe: "سه‌شنبه",
  chaharshanbe: "چهارشنبه",
  panjshanbe: "پنجشنبه",
  jome: "جمعه"
};

export const BAKERY_DAYS = BAKERY_DAY_IDS.map((id) => ({ id, label: BAKERY_DAY_LABELS[id] })) as {
  id: BakeryDayId;
  label: string;
}[];

export interface BakeryDayHours {
  open: boolean;
  start: string;
  end: string;
}

export interface BakeryProduct {
  bread: BakeryBread;
  name: string;
  wholesalePrice: number;
  stock: number;
  wholesaleCapacity: number;
  wholesaleTiers?: WholesalePriceTier[];
}

export interface Bakery {
  slug: string;
  name: string;
  owner: string;
  phone: string;
  address: string;
  neighborhood: string;
  healthId: string;
  healthExpiry: string;
  wholesaleMinOrder?: number;
  hours: Record<BakeryDayId, BakeryDayHours>;
  products: BakeryProduct[];
}

export interface BakerySettingsData extends WholesaleConfig {
  bakeries: Bakery[];
}

export type BakeryProductState = "in" | "low" | "out";

export const BAKERY_STOCK_LABELS: Record<BakeryProductState, string> = {
  in: "موجود",
  low: "کم",
  out: "ناموجود"
};

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function clockMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  return hour * 60 + minute;
}

/** تاریخ تهران به شکل YYYY-MM-DD و معتبر */
export function isBakeryDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

/** تاریخ درخواست عمده‌فروشی: امروز یا روزهای بعد به وقت تهران */
export function isB2BRequestDate(value: string): boolean {
  return isBakeryDate(value) && value >= tehranToday();
}

/** نرمال‌سازی شمارهٔ تلفن ایران (ارقام فارسی/عربی، فاصله و خط تیره) */
export function normalizeBakeryPhone(input: string): string {
  const faDigits = "۰۱۲۳۴۵۶۷۸۹";
  const arDigits = "٠١٢٣٤٥٦٧٨٩";
  return String(input ?? "")
    .replace(/[۰-۹]/g, (digit) => String(faDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arDigits.indexOf(digit)))
    .replace(/[\s-()]/g, "")
    .trim()
    .replace(/^\+98/, "0")
    .replace(/^0098/, "0")
    .replace(/^98(?=9)/, "0");
}

/** شمارهٔ تلفن ۱۱ رقمی با ۰ (شمارهٔ ثابت یا موبایل ایران) */
export function isValidBakeryPhone(phone: string): boolean {
  return /^0\d{10}$/.test(phone);
}

const dayHoursSchema = z
  .object({
    open: z.boolean({ invalid_type_error: "وضعیت باز بودن روز باید بله یا خیر باشد." }),
    start: z.string().optional().default(""),
    end: z.string().optional().default("")
  })
  .superRefine((day, ctx) => {
    if (!day.open) return;
    if (!TIME_PATTERN.test(day.start)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["start"],
        message: "ساعت شروع روز باز باید به شکل HH:MM باشد."
      });
    }
    if (!TIME_PATTERN.test(day.end)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end"],
        message: "ساعت پایان روز باز باید به شکل HH:MM باشد."
      });
    }
    if (
      TIME_PATTERN.test(day.start) &&
      TIME_PATTERN.test(day.end) &&
      clockMinutes(day.start) >= clockMinutes(day.end)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end"],
        message: "ساعت پایان باید بعد از ساعت شروع باشد."
      });
    }
  });

const wholesaleTierSchema = z.object({
  minQty: z
    .number({ invalid_type_error: "حداقل تعداد پلکان قیمت عمده باید عدد صحیح باشد.", required_error: "حداقل تعداد پلکان قیمت عمده را وارد کنید." })
    .int("حداقل تعداد پلکان قیمت عمده باید عدد صحیح باشد.")
    .min(1, "حداقل تعداد پلکان قیمت عمده باید دست‌کم ۱ باشد.")
    .max(100_000, "حداقل تعداد پلکان قیمت عمده بیش از حد مجاز است."),
  price: z
    .number({ invalid_type_error: "قیمت پلکان عمده باید عدد صحیح باشد.", required_error: "قیمت پلکان عمده را وارد کنید." })
    .int("قیمت پلکان عمده باید عدد صحیح باشد.")
    .min(1, "قیمت پلکان عمده باید بزرگ‌تر از صفر باشد.")
    .max(100_000_000, "قیمت پلکان عمده بیش از حد مجاز است.")
});

const productSchema = z
  .object({
    bread: z.enum(BAKERY_BREAD_IDS, {
      errorMap: () => ({ message: "نوع نان باید یکی از نان‌های تعریف‌شده باشد." })
    }),
    name: z.string().trim().min(2, "نام نان باید دست‌کم ۲ نویسه باشد.").max(100, "نام نان طولانی است."),
    wholesalePrice: z
      .number({ invalid_type_error: "قیمت عمده باید عدد صحیح باشد.", required_error: "قیمت عمده را وارد کنید." })
      .int("قیمت عمده باید عدد صحیح باشد.")
      .min(1, "قیمت عمده باید بزرگ‌تر از صفر باشد.")
      .max(100_000_000, "قیمت عمده بیش از حد مجاز است."),
    stock: z
      .number({ invalid_type_error: "موجودی روز باید عدد صحیح باشد.", required_error: "موجودی روز را وارد کنید." })
      .int("موجودی روز باید عدد صحیح باشد.")
      .min(0, "موجودی روز نمی‌تواند منفی باشد.")
      .max(100_000, "موجودی روز بیش از حد مجاز است."),
    wholesaleCapacity: z
      .number({
        invalid_type_error: "ظرفیت عمده‌فروشی باید عدد صحیح باشد.",
        required_error: "ظرفیت عمده‌فروشی را وارد کنید."
      })
      .int("ظرفیت عمده‌فروشی باید عدد صحیح باشد.")
      .min(0, "ظرفیت عمده‌فروشی نمی‌تواند منفی باشد.")
      .max(100_000, "ظرفیت عمده‌فروشی بیش از حد مجاز است."),
    wholesaleTiers: z
      .array(wholesaleTierSchema, { invalid_type_error: "پلکان‌های قیمت عمده باید فهرست باشند." })
      .min(1, "هر پلکان قیمت عمده باید دست‌کم یک ردیف داشته باشد.")
      .max(10, "تعداد پلکان‌های قیمت هر محصول بیش از حد مجاز است.")
      .optional()
  })
  .superRefine((product, ctx) => {
    if (product.wholesaleCapacity > 0 && product.stock > product.wholesaleCapacity) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stock"],
        message: `موجودی «${product.name}» نباید از ظرفیت عمده‌فروشی بیشتر باشد.`
      });
    }
    const seen = new Set<number>();
    for (const [index, tier] of (product.wholesaleTiers ?? []).entries()) {
      if (seen.has(tier.minQty)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["wholesaleTiers", index, "minQty"],
          message: `حداقل تعداد پلکان قیمت عمدهٔ «${product.name}» تکراری است.`
        });
      }
      seen.add(tier.minQty);
    }
  });

const bakerySchema = z.object({
  slug: z
    .string({ invalid_type_error: "نامک نانوایی معتبر نیست.", required_error: "نامک نانوایی را وارد کنید." })
    .trim()
    .regex(/^[a-z0-9-]{2,64}$/, "نامک نانوایی باید حروف کوچک انگلیسی، عدد یا خط تیره باشد."),
  name: z
    .string({ invalid_type_error: "نام نانوایی معتبر نیست.", required_error: "نام نانوایی را وارد کنید." })
    .trim()
    .min(2, "نام نانوایی را وارد کنید.")
    .max(150, "نام نانوایی طولانی است."),
  owner: z.string().trim().min(2, "نام صاحب نانوایی را وارد کنید.").max(120, "نام صاحب نانوایی طولانی است."),
  phone: z
    .string({ invalid_type_error: "شمارهٔ تلفن نانوایی معتبر نیست.", required_error: "شمارهٔ تلفن نانوایی را وارد کنید." })
    .trim()
    .refine((value) => isValidBakeryPhone(normalizeBakeryPhone(value)), "شمارهٔ تلفن نانوایی باید ۱۱ رقم و با ۰ شروع شود."),
  address: z.string().trim().min(10, "نشانی نانوایی را کامل وارد کنید.").max(500, "نشانی نانوایی طولانی است."),
  neighborhood: z.string().trim().min(2, "محلهٔ نانوایی را وارد کنید.").max(120, "نام محله طولانی است."),
  healthId: z.string().trim().min(2, "شناسهٔ بهداشتی نانوایی را وارد کنید.").max(40, "شناسهٔ بهداشتی طولانی است."),
  healthExpiry: z
    .string({ invalid_type_error: "تاریخ انقضای مجوز بهداشتی معتبر نیست.", required_error: "تاریخ انقضای مجوز بهداشتی را وارد کنید." })
    .trim()
    .refine(isBakeryDate, "تاریخ انقضای مجوز بهداشتی معتبر نیست."),
  wholesaleMinOrder: z
    .number({ invalid_type_error: "حداقل سفارش عمده باید عدد صحیح باشد." })
    .int("حداقل سفارش عمده باید عدد صحیح باشد.")
    .min(1, "حداقل سفارش عمده باید دست‌کم ۱ عدد باشد.")
    .max(100_000, "حداقل سفارش عمده بیش از حد مجاز است.")
    .optional(),
  hours: z.object({
    shanbe: dayHoursSchema,
    yekshanbe: dayHoursSchema,
    doshanbe: dayHoursSchema,
    seshanbe: dayHoursSchema,
    chaharshanbe: dayHoursSchema,
    panjshanbe: dayHoursSchema,
    jome: dayHoursSchema
  }),
  products: z
    .array(productSchema)
    .min(1, "هر نانوایی باید دست‌کم یک محصول داشته باشد.")
    .max(50, "تعداد محصولات نانوایی بیش از حد مجاز است.")
});

/** اعتبارسنجی ساعت کاری یک روز (برای ویرایش ساعت‌ها از پنل نانوایی) */
export const bakeryDayHoursSchema = dayHoursSchema;

const wholesaleZoneSchema = z.object({
  id: z
    .string({ invalid_type_error: "شناسهٔ محدودهٔ ارسال معتبر نیست.", required_error: "شناسهٔ محدودهٔ ارسال را وارد کنید." })
    .trim()
    .regex(/^[a-z0-9-]{2,64}$/, "شناسهٔ محدودهٔ ارسال باید حروف کوچک انگلیسی، عدد یا خط تیره باشد."),
  name: z.string().trim().min(2, "نام محدودهٔ ارسال را وارد کنید.").max(120, "نام محدودهٔ ارسال طولانی است.")
});

const wholesaleWindowSchema = z
  .object({
    id: z
      .string({ invalid_type_error: "شناسهٔ بازهٔ ارسال معتبر نیست.", required_error: "شناسهٔ بازهٔ ارسال را وارد کنید." })
      .trim()
      .regex(/^[a-z0-9-]{2,64}$/, "شناسهٔ بازهٔ ارسال باید حروف کوچک انگلیسی، عدد یا خط تیره باشد."),
    label: z.string().trim().min(2, "نام بازهٔ ارسال را وارد کنید.").max(100, "نام بازهٔ ارسال طولانی است."),
    start: z.string().trim().regex(TIME_PATTERN, "ساعت شروع بازهٔ ارسال باید به شکل HH:MM باشد."),
    end: z.string().trim().regex(TIME_PATTERN, "ساعت پایان بازهٔ ارسال باید به شکل HH:MM باشد."),
    capacity: z
      .number({ invalid_type_error: "ظرفیت بازهٔ ارسال باید عدد صحیح باشد.", required_error: "ظرفیت بازهٔ ارسال را وارد کنید." })
      .int("ظرفیت بازهٔ ارسال باید عدد صحیح باشد.")
      .min(0, "ظرفیت بازهٔ ارسال نمی‌تواند منفی باشد.")
      .max(100_000, "ظرفیت بازهٔ ارسال بیش از حد مجاز است."),
    zoneIds: z
      .array(z.string().trim().min(1, "محدودهٔ ارسال معتبر نیست."), {
        invalid_type_error: "محدوده‌های بازهٔ ارسال باید فهرست باشند."
      })
      .min(1, "دست‌کم یک محدوده برای هر بازهٔ ارسال انتخاب کنید.")
      .max(100, "تعداد محدوده‌های بازهٔ ارسال بیش از حد مجاز است.")
  })
  .superRefine((window, ctx) => {
    if (
      TIME_PATTERN.test(window.start) &&
      TIME_PATTERN.test(window.end) &&
      clockMinutes(window.start) >= clockMinutes(window.end)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["end"],
        message: "ساعت پایان بازهٔ ارسال باید بعد از ساعت شروع باشد."
      });
    }
    const seen = new Set<string>();
    for (const [index, zoneId] of window.zoneIds.entries()) {
      if (seen.has(zoneId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["zoneIds", index],
          message: "محدودهٔ ارسال در یک بازه تکراری است."
        });
      }
      seen.add(zoneId);
    }
  });

const bakeriesFileSchema = z
  .object({
    bakeries: z
      .array(bakerySchema, { invalid_type_error: "فهرست نانوایی‌ها باید آرایه باشد.", required_error: "فهرست نانوایی‌ها را وارد کنید." })
      .max(500, "تعداد نانوایی‌ها بیش از حد مجاز است."),
    wholesaleDeliveryZones: z
      .array(wholesaleZoneSchema, { invalid_type_error: "محدوده‌های ارسال عمده باید فهرست باشند." })
      .max(100, "تعداد محدوده‌های ارسال عمده بیش از حد مجاز است.")
      .optional()
      .default([]),
    wholesaleDeliveryWindows: z
      .array(wholesaleWindowSchema, { invalid_type_error: "بازه‌های ارسال عمده باید فهرست باشند." })
      .max(50, "تعداد بازه‌های ارسال عمده بیش از حد مجاز است.")
      .optional()
      .default([])
  })
  .superRefine((file, ctx) => {
    const zoneIds = new Set<string>();
    for (const [index, zone] of file.wholesaleDeliveryZones.entries()) {
      if (zoneIds.has(zone.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["wholesaleDeliveryZones", index, "id"],
          message: `شناسهٔ محدودهٔ «${zone.id}» تکراری است.`
        });
      }
      zoneIds.add(zone.id);
    }
    const windowIds = new Set<string>();
    for (const [index, window] of file.wholesaleDeliveryWindows.entries()) {
      if (windowIds.has(window.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["wholesaleDeliveryWindows", index, "id"],
          message: `شناسهٔ بازهٔ ارسال «${window.id}» تکراری است.`
        });
      }
      windowIds.add(window.id);
      for (const [zoneIndex, zoneId] of window.zoneIds.entries()) {
        if (!zoneIds.has(zoneId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["wholesaleDeliveryWindows", index, "zoneIds", zoneIndex],
            message: `محدودهٔ «${zoneId}» در فهرست محدوده‌های کاشمر تعریف نشده است.`
          });
        }
      }
    }
  });

export const BAKERIES_FILE = join(process.cwd(), "data", "bakeries.json");

/**
 * فایل ذخیره‌سازی ویرایش‌های پنل مدیریت روی دیسک اپ: کنار پوشهٔ آپلود روی دیسک
 * لیارا (/data/bakeries.json)؛ در نبود آن، فایل همراه data/bakeries.json پیش‌فرض است.
 */
export function bakeriesStoreFile(): string {
  if (process.env.BAKERIES_FILE) return process.env.BAKERIES_FILE;
  if (process.env.UPLOAD_DIR) return join(dirname(process.env.UPLOAD_DIR), "bakeries.json");
  return BAKERIES_FILE;
}

async function readTextFile(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8");
  } catch {
    return null;
  }
}

type ParsedBakeriesFile = z.infer<typeof bakeriesFileSchema>;

function assertUniqueSlugs(bakeries: Bakery[]): void {
  const slugs = new Set<string>();
  for (const bakery of bakeries) {
    if (slugs.has(bakery.slug)) {
      throw new Error(`فایل data/bakeries.json معتبر نیست: نامک «${bakery.slug}» تکراری است.`);
    }
    slugs.add(bakery.slug);
  }
}

/** خواندن و اعتبارسنجی فایل کامل نانوایی‌ها و تنظیمات ارسال عمده */
async function readBakeriesFile(): Promise<ParsedBakeriesFile> {
  const store = bakeriesStoreFile();
  let raw = await readTextFile(store);
  if (raw === null && store !== BAKERIES_FILE) raw = await readTextFile(BAKERIES_FILE);
  if (raw === null) {
    throw new Error("فهرست نانوایی‌های کاشمر بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.");
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error("فایل data/bakeries.json خوانده نشد؛ قالب JSON آن را بررسی کنید.");
  }

  const parsed = bakeriesFileSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    throw new Error(`فایل data/bakeries.json معتبر نیست${where}: ${issue?.message ?? "اطلاعات نانوایی‌ها را بررسی کنید."}`);
  }

  const file = parsed.data as ParsedBakeriesFile;
  const bakeries = file.bakeries as Bakery[];
  assertUniqueSlugs(bakeries);
  return {
    bakeries,
    wholesaleDeliveryZones: file.wholesaleDeliveryZones as WholesaleDeliveryZone[],
    wholesaleDeliveryWindows: file.wholesaleDeliveryWindows as WholesaleDeliveryWindow[]
  };
}

/** خواندن و اعتبارسنجی فهرست نانوایی‌های کاشمر از دیسک اپ یا فایل همراه پیش‌فرض */
export async function loadBakeries(): Promise<Bakery[]> {
  const file = await readBakeriesFile();
  return file.bakeries;
}

/** بازه‌ها و محدوده‌های ارسال عمدهٔ کاشمر */
export async function loadWholesaleConfig(): Promise<WholesaleConfig> {
  const file = await readBakeriesFile();
  return {
    deliveryZones: file.wholesaleDeliveryZones,
    deliveryWindows: file.wholesaleDeliveryWindows
  };
}

/** همهٔ داده‌های تنظیمات B2B برای پنل مدیریت */
export async function loadBakerySettings(): Promise<BakerySettingsData> {
  const file = await readBakeriesFile();
  return {
    bakeries: file.bakeries,
    deliveryZones: file.wholesaleDeliveryZones,
    deliveryWindows: file.wholesaleDeliveryWindows
  };
}

async function writeBakeriesFile(file: {
  bakeries: Bakery[];
  wholesaleDeliveryZones: WholesaleDeliveryZone[];
  wholesaleDeliveryWindows: WholesaleDeliveryWindow[];
}): Promise<void> {
  const parsed = bakeriesFileSchema.safeParse(file);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join(".")})` : "";
    throw new Error(`اطلاعات نانوایی‌ها معتبر نیست${where}: ${issue?.message ?? "اطلاعات نانوایی‌ها را بررسی کنید."}`);
  }
  const data = parsed.data as ParsedBakeriesFile;
  assertUniqueSlugs(data.bakeries as Bakery[]);
  const store = bakeriesStoreFile();
  const text = `${JSON.stringify(
    {
      bakeries: data.bakeries,
      wholesaleDeliveryZones: data.wholesaleDeliveryZones,
      wholesaleDeliveryWindows: data.wholesaleDeliveryWindows
    },
    null,
    2
  )}\n`;
  const temp = `${store}.${process.pid}-${Date.now()}.tmp`;
  try {
    await mkdir(dirname(store), { recursive: true });
    await writeFile(temp, text, "utf8");
    await rename(temp, store);
  } catch {
    throw new Error("ذخیرهٔ فهرست نانوایی‌ها روی دیسک اپ انجام نشد؛ دسترسی نوشتن دیسک را بررسی کنید.");
  }
}

/** ذخیرهٔ فهرست نانوایی‌ها پس از اعتبارسنجی فارسی در فایل دیسک اپ (نوشتن اتمیک) */
export async function saveBakeries(bakeries: Bakery[]): Promise<void> {
  let wholesaleDeliveryZones: WholesaleDeliveryZone[] = [];
  let wholesaleDeliveryWindows: WholesaleDeliveryWindow[] = [];
  try {
    const current = await readBakeriesFile();
    wholesaleDeliveryZones = current.wholesaleDeliveryZones;
    wholesaleDeliveryWindows = current.wholesaleDeliveryWindows;
  } catch {
    // اگر فایل فعلی خوانده نشد، تنظیمات ارسال عمده خالی ذخیره می‌شود.
  }
  await writeBakeriesFile({ bakeries, wholesaleDeliveryZones, wholesaleDeliveryWindows });
}

/** ذخیرهٔ همهٔ تنظیمات B2B (نانوایی‌ها، پلکان‌ها، حداقل سفارش و بازه‌های ارسال) در یک نوشتن اتمیک */
export async function saveBakerySettings(data: BakerySettingsData): Promise<void> {
  await writeBakeriesFile({
    bakeries: data.bakeries,
    wholesaleDeliveryZones: data.deliveryZones,
    wholesaleDeliveryWindows: data.deliveryWindows
  });
}

/** ذخیرهٔ بازه‌ها و محدوده‌های ارسال عمده بدون دست‌زدن به نانوایی‌ها */
export async function saveWholesaleConfig(config: WholesaleConfig): Promise<void> {
  const current = await readBakeriesFile();
  await writeBakeriesFile({
    bakeries: current.bakeries,
    wholesaleDeliveryZones: config.deliveryZones,
    wholesaleDeliveryWindows: config.deliveryWindows
  });
}

/** یک نانوایی با نامک؛ اگر نباشد null */
export async function loadBakery(slug: string): Promise<Bakery | null> {
  const bakeries = await loadBakeries();
  return bakeries.find((bakery) => bakery.slug === slug) ?? null;
}

export function breadLabel(bread: BakeryBread): string {
  return BAKERY_BREAD_LABELS[bread] ?? "سایر";
}

export function dayLabel(day: BakeryDayId): string {
  return BAKERY_DAY_LABELS[day] ?? "امروز";
}

/** دقیقه‌های گذشته از نیمه‌شب به وقت تهران */
function tehranMinutes(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(now);
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? 0) % 24;
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? 0);
  return hour * 60 + minute;
}

/** روز و ساعت کاری امروز نانوایی به وقت تهران */
export function bakeryTodayHours(
  bakery: Bakery,
  now = new Date()
): { dayId: BakeryDayId; label: string; hours: BakeryDayHours } {
  const dayId = tehranWeekdayId(now) as BakeryDayId;
  return { dayId, label: dayLabel(dayId), hours: bakery.hours[dayId] };
}

/** آیا نانوایی همین حالا (به وقت تهران) باز است؟ */
export function bakeryIsOpenNow(bakery: Bakery, now = new Date()): boolean {
  const { hours } = bakeryTodayHours(bakery, now);
  if (!hours.open) return false;
  const minutes = tehranMinutes(now);
  return minutes >= clockMinutes(hours.start) && minutes < clockMinutes(hours.end);
}

/** وضعیت موجودی محصول: موجود، کم یا ناموجود */
export function productStockState(product: Pick<BakeryProduct, "stock" | "wholesaleCapacity">): BakeryProductState {
  if (product.stock <= 0) return "out";
  if (
    product.wholesaleCapacity > 0 &&
    product.stock <= Math.max(1, Math.ceil(product.wholesaleCapacity * 0.2))
  ) {
    return "low";
  }
  return "in";
}

/** اعتبار مجوز بهداشتی نانوایی بر اساس تاریخ انقضا و امروز تهران */
export function bakeryLicenseValid(bakery: Pick<Bakery, "healthExpiry">, today = tehranToday()): boolean {
  return bakery.healthExpiry >= today;
}

/** تبدیل ارقام انگلیسی به فارسی (برای شمارهٔ تلفن، ساعت و متن‌های نمایشی) */
export function faDigits(value: string | number): string {
  const persian = "۰۱۲۳۴۵۶۷۸۹";
  return String(value).replace(/\d/g, (digit) => persian[Number(digit)]);
}

export function formatBakeryPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (/^09\d{9}$/.test(digits)) {
    return faDigits(`${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`);
  }
  if (/^0\d{10}$/.test(digits)) {
    return faDigits(`${digits.slice(0, 3)}-${digits.slice(3)}`);
  }
  return faDigits(phone);
}

export function bakeryPhoneHref(phone: string): string {
  return `tel:+98${phone.replace(/\D/g, "").replace(/^0/, "")}`;
}

export function formatBakeryHours(hours: BakeryDayHours): string {
  if (!hours.open) return "بسته";
  return `${faDigits(hours.start)} تا ${faDigits(hours.end)}`;
}

const SCHEMA_DAYS: Record<BakeryDayId, string> = {
  shanbe: "Saturday",
  yekshanbe: "Sunday",
  doshanbe: "Monday",
  seshanbe: "Tuesday",
  chaharshanbe: "Wednesday",
  panjshanbe: "Thursday",
  jome: "Friday"
};

/** JSON-LD هر نانوایی از نوع Bakery/LocalBusiness */
export function bakeryJsonLd(bakery: Bakery) {
  return {
    "@type": ["Bakery", "LocalBusiness"],
    "@id": `${SITE_ORIGIN}/b2b/${bakery.slug}#bakery`,
    name: bakery.name,
    url: `${SITE_ORIGIN}/b2b/${bakery.slug}`,
    telephone: `+98${bakery.phone.replace(/\D/g, "").replace(/^0/, "")}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: bakery.address,
      addressLocality: "کاشمر",
      addressRegion: "خراسان رضوی",
      addressCountry: "IR"
    },
    areaServed: { "@type": "City", name: "کاشمر" },
    openingHoursSpecification: BAKERY_DAY_IDS.filter((day) => bakery.hours[day].open).map((day) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${SCHEMA_DAYS[day]}`,
      opens: bakery.hours[day].start,
      closes: bakery.hours[day].end
    }))
  };
}

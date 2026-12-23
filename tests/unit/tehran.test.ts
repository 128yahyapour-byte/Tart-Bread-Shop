import { describe, expect, it } from "vitest";
import {
  dailyStockRemaining,
  dailyStockUsedToday,
  dayEndISO,
  dayStartISO,
  sumByDay,
  tehranToday
} from "@/lib/admin/tehran";

describe("تاریخ تهران", () => {
  it("فرمت YYYY-MM-DD دارد", () => {
    expect(tehranToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("شروع و پایان روز به وقت تهران +۳:۳۰ است", () => {
    expect(dayStartISO("2026-12-22")).toBe("2026-12-22T00:00:00+03:30");
    expect(dayEndISO("2026-12-22")).toBe("2026-12-22T23:59:59.999+03:30");
  });
});

describe("dailyStockUsedToday", () => {
  it("روز دیگر مصرف صفر است", () => {
    expect(dailyStockUsedToday({ daily_stock_date: "2026-01-01", daily_stock_used: 9 }, "2026-12-22")).toBe(0);
  });

  it("همان روز مصرف مثبت را می‌دهد", () => {
    expect(dailyStockUsedToday({ daily_stock_date: "2026-12-22", daily_stock_used: 9 }, "2026-12-22")).toBe(9);
  });

  it("مقدار منفی یا ناقص صفر حساب می‌شود", () => {
    expect(dailyStockUsedToday({ daily_stock_date: "2026-12-22", daily_stock_used: -5 }, "2026-12-22")).toBe(0);
    expect(dailyStockUsedToday({ daily_stock_date: "2026-12-22" }, "2026-12-22")).toBe(0);
  });
});

describe("dailyStockRemaining", () => {
  it("برنامهٔ پخت منهای مصرف", () => {
    expect(dailyStockRemaining(100, 30)).toBe(70);
  });

  it("نمی‌شود منفی", () => {
    expect(dailyStockRemaining(10, 40)).toBe(0);
  });

  it("بدون برنامهٔ پخت معنای «نامشخص» (-۱) دارد", () => {
    expect(dailyStockRemaining(null, 0)).toBe(-1);
    expect(dailyStockRemaining(0, 0)).toBe(-1);
  });
});

describe("sumByDay با مرز روز تهران", () => {
  it("سفارش ساعت ۲۰:۳۰ UTC به فردای تهران می‌رود", () => {
    const map = sumByDay(
      [
        { created_at: "2026-12-22T10:00:00Z", total: 100 },
        { created_at: "2026-12-22T20:30:00Z", total: 200 }
      ],
      ["2026-12-22", "2026-12-23"]
    );
    expect(map.get("2026-12-22")).toBe(100);
    expect(map.get("2026-12-23")).toBe(200);
  });
});

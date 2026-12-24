import { describe, expect, it } from "vitest";
import {
  ANNOUNCEMENT_MAX_ITEMS,
  ANNOUNCEMENT_TEXT_MAX,
  isAnnouncementActive,
  isInternalLink,
  parseAnnouncementItems,
  pickActiveAnnouncement,
  validateAnnouncementItems,
  type AnnouncementItem
} from "@/lib/announcements";

const base = {
  id: "ann-item-1",
  text: "پنجشنبه تعطیل است.",
  type: "info",
  startsOn: "2026-12-22",
  endsOn: "2026-12-25",
  link: ""
};

describe("parseAnnouncementItems", () => {
  it("فهرست معتبر را می‌خواند", () => {
    const items = parseAnnouncementItems({ items: [base] });
    expect(items).toHaveLength(1);
    expect(items[0].text).toBe(base.text);
  });

  it("رشتهٔ JSON و شکل قدیمی تک‌اطلاعیه را هم می‌فهمد", () => {
    expect(parseAnnouncementItems(JSON.stringify([base]))).toHaveLength(1);
    expect(parseAnnouncementItems(base)).toHaveLength(1);
  });

  it("مقدار خراب یا خالی فهرست خالی می‌دهد", () => {
    expect(parseAnnouncementItems(null)).toEqual([]);
    expect(parseAnnouncementItems("not json")).toEqual([]);
    expect(parseAnnouncementItems({ items: [{ text: "" }] })).toEqual([]);
  });
});

describe("بازهٔ نمایش", () => {
  const item = base as AnnouncementItem;

  it("روز شروع و پایان هم شامل نمایش است", () => {
    expect(isAnnouncementActive(item, "2026-12-22")).toBe(true);
    expect(isAnnouncementActive(item, "2026-12-25")).toBe(true);
  });

  it("بیرون بازه پنهان است", () => {
    expect(isAnnouncementActive(item, "2026-12-21")).toBe(false);
    expect(isAnnouncementActive(item, "2026-12-26")).toBe(false);
  });

  it("چند اطلاعیهٔ فعال: آخری در فهرست (تازه‌ترین) نمایش داده می‌شود", () => {
    const older = { ...base, id: "ann-item-old", text: "قدیمی" };
    const newer = { ...base, id: "ann-item-new", text: "تازه" };
    const expired = { ...base, id: "ann-item-expired", text: "منقضی", startsOn: "2026-12-01", endsOn: "2026-12-10" };
    const picked = pickActiveAnnouncement([older, expired, newer], "2026-12-23");
    expect(picked?.text).toBe("تازه");
  });

  it("وقتی هیچ اطلاعیه‌ای فعال نیست null برمی‌گردد", () => {
    expect(pickActiveAnnouncement([base as AnnouncementItem], "2026-12-26")).toBeNull();
  });
});

describe("پیوند داخلی", () => {
  it("مسیر داخلی می‌پذیرد", () => {
    expect(isInternalLink("/schedule")).toBe(true);
    expect(isInternalLink("/products?category=1")).toBe(true);
  });

  it("نشانی بیرونی، فاصله و مسیرهای API و پنل را رد می‌کند", () => {
    expect(isInternalLink("https://example.com")).toBe(false);
    expect(isInternalLink("//evil.example")).toBe(false);
    expect(isInternalLink("/a b")).toBe(false);
    expect(isInternalLink("/api/orders")).toBe(false);
    expect(isInternalLink("/admin/orders")).toBe(false);
    expect(isInternalLink("")).toBe(false);
  });
});

describe("validateAnnouncementItems", () => {
  it("فهرست درست را می‌پذیرد", () => {
    const result = validateAnnouncementItems([{ ...base, type: "warning", link: "/schedule" }]);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.items[0]).toMatchObject({ type: "warning", link: "/schedule" });
  });

  it("متن خالی یا بلندتر از حد را رد می‌کند", () => {
    expect(validateAnnouncementItems([{ ...base, text: "  " }]).ok).toBe(false);
    expect(validateAnnouncementItems([{ ...base, text: "ب".repeat(ANNOUNCEMENT_TEXT_MAX + 1) }]).ok).toBe(false);
    expect(validateAnnouncementItems([{ ...base, text: "ب".repeat(ANNOUNCEMENT_TEXT_MAX) }]).ok).toBe(true);
  });

  it("نوع ناشناخته را رد می‌کند", () => {
    expect(validateAnnouncementItems([{ ...base, type: "danger" }]).ok).toBe(false);
  });

  it("تاریخ نامعتبر یا پایان پیش از شروع را رد می‌کند", () => {
    expect(validateAnnouncementItems([{ ...base, startsOn: "2026-13-40" }]).ok).toBe(false);
    expect(validateAnnouncementItems([{ ...base, startsOn: "2026-12-25", endsOn: "2026-12-22" }]).ok).toBe(false);
  });

  it("پیوند بیرونی را رد می‌کند", () => {
    expect(validateAnnouncementItems([{ ...base, link: "https://example.com" }]).ok).toBe(false);
  });

  it("شناسهٔ تکراری یا نامعتبر را رد می‌کند", () => {
    expect(validateAnnouncementItems([base, { ...base }]).ok).toBe(false);
    expect(validateAnnouncementItems([{ ...base, id: "" }]).ok).toBe(false);
  });

  it("بیش از حد مجاز اطلاعیه را رد می‌کند", () => {
    const many = Array.from({ length: ANNOUNCEMENT_MAX_ITEMS + 1 }, (_, index) => ({
      ...base,
      id: `ann-item-${index}`
    }));
    expect(validateAnnouncementItems(many).ok).toBe(false);
  });

  it("ورودی غیرآرایه را رد می‌کند", () => {
    expect(validateAnnouncementItems({ items: [base] }).ok).toBe(false);
  });
});

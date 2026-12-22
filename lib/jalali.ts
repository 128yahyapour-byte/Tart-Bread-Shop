/**
 * تقویم جلالی — تبدیل میلادی/جلالی بدون وابستگی بیرونی (الگوریتم جلالی استاندارد).
 * منطقهٔ زمانی سایت: Asia/Tehran.
 */

const div = (a: number, b: number): number => ~~(a / b);
const mod = (a: number, b: number): number => a - ~~(a / b) * b;

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324,
  2394, 2456, 3178
];

const J_DAYS = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];
const G_DAYS = (leap: boolean): number[] => [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

interface JalCalResult {
  leap: number;
  gy: number;
  march: number;
}

function jalCal(jy: number): JalCalResult {
  const breaks = BREAKS;
  let leapJ = -14;
  let jp = breaks[0];
  let jumpYear = 0;
  for (let i = 1; i < breaks.length; i += 1) {
    const jm = breaks[i];
    jumpYear = jm - jp;
    if (jy < jm) break;
    leapJ += div(jumpYear, 33) * 8 + div(mod(jumpYear, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jumpYear, 33) === 4 && jumpYear - n === 4) leapJ += 1;
  const leapG = div(jy + 621, 4) - div(jy + 621, 100) + div(jy + 621, 400) - 150;
  const march = 20 + leapJ - leapG;
  if (jumpYear - n < 6) n = n - jumpYear + div(jumpYear + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy: jy + 621, march };
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(r.gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

/** میلادی → جلالی (به وقت تهران) */
export function toJalali(date: Date): { jy: number; jm: number; jd: number } {
  const tehran = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Tehran" }));
  const gy = tehran.getFullYear();
  const gm = tehran.getMonth() + 1;
  const gd = tehran.getDate();
  return d2j(g2d(gy, gm, gd));
}

/** جلالی → میلادی (برای فرم‌ها) */
export function toGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  return d2g(j2d(jy, jm, jd));
}

export function isJalaliLeap(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export const jalaliMonths = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
];

const fa = (n: number): string => n.toLocaleString("fa-IR", { useGrouping: false });

/** نمایش استاندارد: ۱۴۰۳/۰۸/۱۵ یا «۱۵ آبان ۱۴۰۳» */
export function formatJalali(date: Date | string, withMonthName = false): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  const { jy, jm, jd } = toJalali(d);
  if (withMonthName) return `${fa(jd)} ${jalaliMonths[jm - 1]} ${fa(jy)}`;
  return `${fa(jy)}/${fa(jm).padStart(2, "۰")}/${fa(jd).padStart(2, "۰")}`;
}

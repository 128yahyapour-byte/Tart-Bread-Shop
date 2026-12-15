/** پول: تومان با جداکننده و ارقام فارسی */
export function formatToman(amount: number | null | undefined, withUnit = true): string {
  if (amount === null || amount === undefined) return "پس از تأیید مجتمع";
  const faDigits = Number(amount).toLocaleString("fa-IR");
  return withUnit ? `${faDigits} تومان` : faDigits;
}

/** ارقام فارسی برای هر عدد */
export function faNumber(value: number | string): string {
  return Number(value).toLocaleString("fa-IR", { useGrouping: false });
}

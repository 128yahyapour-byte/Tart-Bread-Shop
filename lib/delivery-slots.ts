export const DELIVERY_METHODS = ["pickup", "courier"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export const DELIVERY_SLOTS = ["صبح (۶ تا ۱۱)", "ظهر (۱۱ تا ۱۶)", "عصر (۱۶ تا ۲۱)"] as const;
export type DeliverySlot = (typeof DELIVERY_SLOTS)[number];

export function isDeliveryMethod(value: string | null): value is DeliveryMethod {
  return DELIVERY_METHODS.some((method) => method === value);
}

export function isDeliveryDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00+03:30`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

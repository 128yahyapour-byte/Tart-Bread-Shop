export const WHOLESALE_PAYMENT_METHODS = [
  "cash_on_delivery",
  "card_to_card",
  "bank_transfer",
  "online",
  "wholesale_credit"
] as const;

export type WholesalePaymentMethod = (typeof WHOLESALE_PAYMENT_METHODS)[number];

export const WHOLESALE_METHOD_LABELS: Record<WholesalePaymentMethod, string> = {
  cash_on_delivery: "پرداخت در محل",
  card_to_card: "کارت‌به‌کارت",
  bank_transfer: "حواله / واریز بانکی",
  online: "پرداخت آنلاین با زرین‌پال",
  wholesale_credit: "اعتباری"
};

export type WholesaleTerms = {
  is_active: boolean;
  payment_methods: WholesalePaymentMethod[];
  credit_limit: number;
  payment_due_days: number;
};

export function isWholesaleOutstanding(order: {
  payment_status: string;
  status: string;
}): boolean {
  return !["paid", "refunded"].includes(order.payment_status) && !["cancelled", "returned"].includes(order.status);
}

/** شارژ کیف پول با پرداخت آنلاین: بازهٔ مجاز و مبلغ‌های آماده */
export const WALLET_TOPUP_MIN = 50_000;
export const WALLET_TOPUP_MAX = 5_000_000;
export const WALLET_TOPUP_PRESETS = [50_000, 100_000, 200_000, 500_000, 1_000_000] as const;

export function isWalletTopupAmount(value: number): boolean {
  return Number.isInteger(value) && value >= WALLET_TOPUP_MIN && value <= WALLET_TOPUP_MAX;
}

export type CardPaymentDetails = {
  bankName: string | null;
  cardNumber: string | null;
  cardHolder: string | null;
};

function settingText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized ? normalized.slice(0, 120) : null;
}

export function getCardPaymentDetails(value: unknown): CardPaymentDetails {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { bankName: null, cardNumber: null, cardHolder: null };
  }
  const settings = value as Record<string, unknown>;
  return {
    bankName: settingText(settings.bankName),
    cardNumber: settingText(settings.cardNumber),
    cardHolder: settingText(settings.cardHolder)
  };
}

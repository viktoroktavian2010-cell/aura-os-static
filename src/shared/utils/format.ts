export function formatDate(date: string | Date, locale = 'ru-RU'): string {
  const parsed = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(parsed.getTime())) return 'Дата не указана';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(parsed);
}

export function formatMoneyMinor(amountMinor: number, currency = 'USD', locale = 'ru-RU'): string {
  try {
    const exponent = new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
    const amount = Number.isFinite(amountMinor) ? amountMinor / (10 ** exponent) : 0;
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${(Number.isFinite(amountMinor) ? amountMinor / 100 : 0).toFixed(2)}`;
  }
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

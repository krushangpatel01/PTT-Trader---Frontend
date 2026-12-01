import type { ExchangeRatesMap } from '@/types/trading';

export interface CurrencyMetadata {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
}

export const SUPPORTED_CURRENCIES: CurrencyMetadata[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', decimals: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
];

export function getCurrencyMeta(code: string): CurrencyMetadata {
  const found = SUPPORTED_CURRENCIES.find((c) => c.code === code.toUpperCase());
  return (
    found ?? {
      code: code.toUpperCase(),
      name: code.toUpperCase(),
      symbol: `${code.toUpperCase()} `,
      decimals: 2,
    }
  );
}

export function formatCurrency(
  amount: number | null | undefined,
  currencyCode = 'USD',
  options?: { showPlusSign?: boolean; compact?: boolean }
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '—';
  }
  const meta = getCurrencyMeta(currencyCode);
  const absVal = Math.abs(amount);
  const sign = amount < 0 ? '-' : options?.showPlusSign && amount > 0 ? '+' : '';

  try {
    const formattedNumber = new Intl.NumberFormat(currencyCode === 'INR' ? 'en-IN' : 'en-US', {
      minimumFractionDigits: options?.compact ? 0 : meta.decimals,
      maximumFractionDigits: meta.decimals,
      ...(options?.compact ? { notation: 'compact' as const } : {}),
    }).format(absVal);

    return `${sign}${meta.symbol}${formattedNumber}`;
  } catch {
    return `${sign}${meta.symbol}${absVal.toFixed(meta.decimals)}`;
  }
}

export function formatSignedPnl(amount: number | null | undefined, currencyCode = 'USD'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return '—';
  }
  const meta = getCurrencyMeta(currencyCode);
  const absFormatted = new Intl.NumberFormat(currencyCode === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  }).format(Math.abs(amount));

  if (amount > 0) return `+ ${meta.symbol}${absFormatted}`;
  if (amount < 0) return `- ${meta.symbol}${absFormatted}`;
  return `${meta.symbol}${absFormatted}`;
}

export function convertCurrencyWithExplicitRate(
  amount: number,
  fromCurrency: string,
  toCurrency: string,
  rates: ExchangeRatesMap
): { converted: number | null; rateUsed: number | null } {
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) {
    return { converted: amount, rateUsed: 1 };
  }
  const directKey = `${from}_${to}`;
  if (rates[directKey] && rates[directKey] > 0) {
    return {
      converted: Number((amount * rates[directKey]).toFixed(2)),
      rateUsed: rates[directKey],
    };
  }
  const inverseKey = `${to}_${from}`;
  if (rates[inverseKey] && rates[inverseKey] > 0) {
    const inverseRate = 1 / rates[inverseKey];
    return {
      converted: Number((amount * inverseRate).toFixed(2)),
      rateUsed: inverseRate,
    };
  }
  return { converted: null, rateUsed: null };
}

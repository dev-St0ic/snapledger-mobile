import { CurrencyCode } from '../types/expense';

export function formatMoney(amount: number, currency: CurrencyCode = 'PHP'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const symbol = currency === 'USD' ? '$' : '₱';
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatWholeMoney(amount: number, currency: CurrencyCode = 'PHP'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const symbol = currency === 'USD' ? '$' : '₱';
  return `${symbol}${Math.round(safe).toLocaleString('en-US')}`;
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return 'Today';
  const parsed = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateGroupLabel(isoDate: string): string {
  if (!isoDate) return 'Earlier';
  const clean = isoDate.slice(0, 10);
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const yest = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);

  if (clean === today) return 'Today';
  if (clean === yest) return 'Yesterday';

  const parsed = new Date(`${clean}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return clean;
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function getMerchantInitials(merchant: string): string {
  const words = merchant
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'SL';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function generateExpenseCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `EXP-${num}`;
}

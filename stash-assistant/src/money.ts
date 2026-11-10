// Pence helpers and money formatting. All money in the prototype is integer
// minor units (pence for GBP, kobo for NGN). The engine never needs to know the
// currency; only formatting and parsing do, and they read it from the user being
// served (withCurrency), defaulting to GBP.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { CurrencyCode, Pence } from './types';

const CURRENT = new AsyncLocalStorage<CurrencyCode>();

/** The currency of the user this code is running for (GBP outside any withCurrency). */
export function currentCurrency(): CurrencyCode {
  return CURRENT.getStore() ?? 'GBP';
}

/** Runs fn with every format/parse call inside it (including across awaits) using this currency. */
export function withCurrency<T>(currency: CurrencyCode | undefined, fn: () => T): T {
  return CURRENT.run(currency ?? 'GBP', fn);
}

export const CURRENCY_SYMBOL: Record<CurrencyCode, string> = { GBP: '£', NGN: '₦' };

/** '£' or '₦' for the current user. */
export function sym(): string {
  return CURRENCY_SYMBOL[currentCurrency()];
}

const GROUPED = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

/** Pounds (may be fractional) to integer pence. */
export function toPence(pounds: number): Pence {
  return Math.round(pounds * 100);
}

/** Round down to a whole pound (in pence). floorToPound(23032) === 23000. */
export function floorToPound(p: Pence): Pence {
  return Math.floor(p / 100) * 100;
}

/** Round up to a whole pound (in pence). */
export function ceilToPound(p: Pence): Pence {
  return Math.ceil(p / 100) * 100;
}

/** Round half up to a whole pound (in pence). */
export function roundToPound(p: Pence): Pence {
  return Math.round(p / 100) * 100;
}

/**
 * The house money format (PLAN.md section 9):
 * whole pounds from £10 up ('£260', '£1,234'), pence under £10 ('£4.50', '£5').
 * Negative amounts get a leading minus ('-£4.50'); copy usually words these instead.
 */
export function formatMoney(p: Pence): string {
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(Math.round(p));
  const s = sym();
  if (abs >= 1000) return `${sign}${s}${GROUPED.format(Math.round(abs / 100))}`;
  if (abs % 100 === 0) return `${sign}${s}${abs / 100}`;
  return `${sign}${s}${(abs / 100).toFixed(2)}`;
}

/** Always to the penny when there are pence: '£12.99', '£1,234.50', '£850'. */
export function formatExact(p: Pence): string {
  const sign = p < 0 ? '-' : '';
  const abs = Math.abs(Math.round(p));
  const pounds = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${sign}${sym()}${GROUPED.format(pounds)}${rest ? '.' + String(rest).padStart(2, '0') : ''}`;
}

/**
 * Parse the first money amount in free text ('₦5,000' and '5000 naira' too): '£12', '12.50', '£1,200', '4.50 coffee',
 * '12 quid', '£2k'. Returns positive pence, or null when there is no amount.
 */
export function parseMoney(text: string): Pence | null {
  const m = text.match(/[£₦]\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(k)?\b|(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(k|quid|pounds?|gbp|naira|ngn)\b|\b(\d+)\.(\d{2})\b/i);
  if (!m) return null;
  const whole = (m[1] ?? m[4] ?? m[7] ?? '0').replace(/,/g, '');
  const frac = m[2] ?? m[5] ?? m[8];
  const k = (m[3] ?? m[6] ?? '').toLowerCase() === 'k';
  let p = Number(whole) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0);
  if (k) p *= 1000;
  return Number.isFinite(p) && p > 0 ? p : null;
}

// lib/parseMoneyInput.ts
//
// Locale-aware money-string parser. The `decimal-pad` keyboard shows a COMMA
// decimal key in de/fr/es/it/nl/tr locales, but the two ad-hoc approaches used
// across the app both corrupt those amounts:
//
//   parseFloat("12,50")               === 12      // cents silently dropped
//   Number("12,50".replace(/,/g,''))  === 1250    // 100x inflated
//
// This single helper resolves the decimal separator from the *shape* of the
// string so "12,50", "12.50", "1.234,56" and "1,234.56" all parse to the right
// number. Use it for every user-entered money TextInput. See audit 2026-06-10.
//
// A lone comma with 1-2 digits after it is a decimal mark, with 3 a thousands
// separator. That is wrong for a 3-decimal currency (OMR: 1 rial = 1000 baisa),
// where "1,234" typed on a comma-decimal keyboard means 1.234 rials, not 1234.
// Pass the field's currency so the parser can tell: see parseMoneyInput below.

import { currencyFractionDigits } from '../constants/Currencies';

/**
 * The decimal mark of the device's number format ("," in de/fr/es/it/nl/tr) —
 * the key a `decimal-pad` keyboard shows. Null when it can't be read.
 */
function deviceDecimalSeparator(): string | null {
  try {
    // Required here, not at the top: nearly every screen imports this parser,
    // and a native module at import time would load in all of them. It is only
    // reached for a 3-decimal currency, so every other amount never touches it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Localization = require('expo-localization') as typeof import('expo-localization');
    return Localization.getLocales()[0]?.decimalSeparator ?? null;
  } catch {
    return null;
  }
}

/**
 * Parse a user-entered money string into a Number, tolerant of both
 * comma-decimal (EU) and dot-decimal (UK/US) conventions plus thousands
 * separators. Returns `NaN` for empty/invalid input — callers already guard on
 * `isNaN` / `<= 0`, matching the previous `parseFloat` behaviour.
 *
 * `currency` is the ISO code the field is typed in. It only matters for a
 * currency with more than 2 decimals: there, a lone comma followed by exactly
 * that many digits ("1,234" for OMR) is a decimal mark when the device's
 * decimal key is a comma, and a thousands separator otherwise. With no
 * currency, or a 2-decimal one, the result is the same as without the argument.
 */
export function parseMoneyInput(
  raw: string | number | null | undefined,
  currency?: string | null,
): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (raw == null) return NaN;

  const trimmed = String(raw).trim();
  if (!trimmed) return NaN;

  const negative = /^-/.test(trimmed);
  // Strip everything except digits and separators.
  let s = trimmed.replace(/[^0-9.,]/g, '');
  if (!s) return NaN;

  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    // Both separators present: the right-most one is the decimal mark, the
    // other is a thousands separator. e.g. "1.234,56" (de) or "1,234.56" (en).
    if (lastComma > lastDot) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    // Only comma(s). Treat a single comma with 1-2 trailing digits as a decimal
    // mark ("12,5" / "12,50"); otherwise it is a thousands separator
    // ("1,250" / "1,000,000"). A 3-decimal currency adds one case: exactly 3
    // digits ("1,234") is a decimal mark too, but only when the device's own
    // decimal key is a comma. On a dot-decimal device it stays thousands, and
    // an unreadable device locale also keeps the old reading.
    const parts = s.split(',');
    const decimals = parts.length === 2 ? parts[1].length : 0;
    const minorDigits = currency ? currencyFractionDigits(currency) : 2;
    const looksDecimal = decimals > 0
      && (decimals <= 2 || (minorDigits > 2 && decimals === minorDigits && deviceDecimalSeparator() === ','));
    s = looksDecimal ? `${parts[0]}.${parts[1]}` : parts.join('');
  }
  // else: only dots (or no separator) — already dot-decimal; leave as-is.

  const n = parseFloat(s);
  if (!Number.isFinite(n)) return NaN;
  return negative ? -n : n;
}

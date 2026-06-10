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

/**
 * Parse a user-entered money string into a Number, tolerant of both
 * comma-decimal (EU) and dot-decimal (UK/US) conventions plus thousands
 * separators. Returns `NaN` for empty/invalid input — callers already guard on
 * `isNaN` / `<= 0`, matching the previous `parseFloat` behaviour.
 */
export function parseMoneyInput(raw: string | number | null | undefined): number {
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
    // ("1,250" / "1,000,000").
    const parts = s.split(',');
    const looksDecimal = parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2;
    s = looksDecimal ? `${parts[0]}.${parts[1]}` : parts.join('');
  }
  // else: only dots (or no separator) — already dot-decimal; leave as-is.

  const n = parseFloat(s);
  if (!Number.isFinite(n)) return NaN;
  return negative ? -n : n;
}

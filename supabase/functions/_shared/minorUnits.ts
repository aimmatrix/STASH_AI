// supabase/functions/_shared/minorUnits.ts
//
// Currency-aware minor-unit (ISO 4217) conversion for Deno edge functions.
//
// `minorUnitFactor(code)` is the integer scale between a currency's MAJOR unit
// (what banks / FX APIs report, e.g. 12.34 GBP) and the MINOR unit stored in the
// DB's `*_minor` integer columns (e.g. 1234 pence). Most currencies use 100 (2
// decimals). A documented minority differ:
//   • 1000 — 3-decimal currencies: OMR, BHD, KWD, JOD, TND
//   • 1    — 0-decimal currencies:  JPY, KRW, VND
//   • 100  — everything else (default)
// The set is intentionally minimal — extend only with a real ISO 4217 minor unit.
//
// For every 2-decimal currency this returns 100, i.e. byte-identical to the old
// hardcoded `* 100` / `/ 100`, so existing GBP/EUR/USD data is unchanged.
//
// This mirrors constants/Currencies.ts::currencyMinorUnitFactor for the currency
// that actually matters to the app (OMR, the only supported 3-decimal currency).
// CAUTION: the extra entries (BHD/KWD/JOD/TND/JPY/KRW/VND) exist ONLY here —
// the client special-cases OMR alone. They're unreachable today (not selectable
// currencies, TrueLayer is UK/EU), but if any ever becomes selectable, add it
// to currencyMinorUnitFactor on the client FIRST or reads/writes will disagree
// on scale.
//
// Pure: no IO, no Deno globals, no imports — so jest can import it directly
// (see __tests__/minorUnitsServerParity.test.ts) as well as the Deno runtime.

const THREE_DECIMAL = new Set(['OMR', 'BHD', 'KWD', 'JOD', 'TND']);
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND']);

export function minorUnitFactor(currency: string | null | undefined): number {
    const code = (currency ?? '').trim().toUpperCase();
    if (THREE_DECIMAL.has(code)) return 1000;
    if (ZERO_DECIMAL.has(code)) return 1;
    return 100;
}

/**
 * Convert an integer minor-unit amount from one currency to another at `rate`
 * (major `from` → major `to`). Routed through MAJOR units so currencies with
 * different minor-unit digit counts convert correctly:
 *   major           = minor / factor(from)
 *   converted_major = major * rate
 *   converted_minor = round(converted_major * factor(to))
 * With `from === to` and `rate === 1` this is an exact identity for integer
 * minor amounts (round(minor / f * f) === minor).
 */
export function convertMinor(
    minor: number,
    from: string | null | undefined,
    to: string | null | undefined,
    rate: number,
): number {
    const major = minor / minorUnitFactor(from);
    const convertedMajor = major * rate;
    return Math.round(convertedMajor * minorUnitFactor(to));
}

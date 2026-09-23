// supabase/functions/_shared/moneyFormat.ts
//
// Deterministic money formatting for text the server hands to the model
// (PURCHASE CHECK, USER SIGNALS). The model is told to repeat these numbers
// exactly, so they must render the same in Deno and in Node/jest: no
// Intl.NumberFormat (its output depends on the ICU build), just a symbol, a
// thousands separator and a fixed number of decimals.
//
// Pure: no IO, no Deno globals, no remote imports — jest imports it directly.

import { minorUnitFactor } from './minorUnits.ts';

// Symbols mirror constants/Currencies.ts. OMR and AED use the ISO code instead
// of their Arabic-script symbols so an English prompt stays left-to-right.
const SYMBOLS: Record<string, string> = {
    GBP: '£',
    EUR: '€',
    USD: '$',
    CAD: 'CA$',
    AUD: 'A$',
    NGN: '₦',
    TRY: '₺',
    EGP: 'E£',
    GMD: 'D',
};

// Currencies whose minor unit exists on paper but never in practice: nobody
// prices suya in kobo, so their display drops the fraction entirely.
const WHOLE_UNIT_DISPLAY = new Set(['NGN']);

function normalizeCode(code: string | null | undefined): string {
    const c = (code ?? '').trim().toUpperCase();
    return /^[A-Z]{3}$/.test(c) ? c : 'GBP';
}

/** ISO 4217 minor-unit digits: OMR 3, JPY 0, everything else 2. */
export function currencyDecimals(code: string | null | undefined): number {
    const factor = minorUnitFactor(code);
    return factor === 1000 ? 3 : factor === 1 ? 0 : 2;
}

/**
 * Digits a user-facing amount is rounded to. NGN shows whole naira; every
 * other currency shows its ISO minor digits.
 */
export function displayDecimals(code: string | null | undefined): number {
    return WHOLE_UNIT_DISPLAY.has(normalizeCode(code)) ? 0 : currencyDecimals(code);
}

/** Round to the currency's display precision (never returns -0). */
export function roundMoney(amount: number, code: string | null | undefined): number {
    const f = 10 ** displayDecimals(code);
    const r = Math.round(amount * f) / f;
    return Object.is(r, -0) ? 0 : r;
}

export function currencySymbol(code: string | null | undefined): string {
    const c = normalizeCode(code);
    return SYMBOLS[c] ?? `${c} `;
}

function groupThousands(intDigits: string): string {
    return intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * "£2,204", "£20.41", "₦28,000", "OMR 1.250", "-£5".
 * Whole amounts drop the fraction ("£700", not "£700.00"); a non-whole amount
 * shows the currency's full display precision. 3-decimal currencies (OMR)
 * always show 3 places, the way their prices are written.
 */
export function formatMoney(amount: number, code: string | null | undefined): string {
    if (!Number.isFinite(amount)) return '';
    const decimals = displayDecimals(code);
    const rounded = roundMoney(amount, code);
    const negative = rounded < 0;
    const abs = Math.abs(rounded);
    const isWhole = Math.abs(abs - Math.round(abs)) < 1e-9;
    const fixed = abs.toFixed(isWhole && decimals < 3 ? 0 : decimals);
    const [intPart, fracPart] = fixed.split('.');
    const body = groupThousands(intPart) + (fracPart ? `.${fracPart}` : '');
    return `${negative ? '-' : ''}${currencySymbol(code)}${body}`;
}

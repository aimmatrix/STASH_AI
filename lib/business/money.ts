// Money for Stash for Business: integer pence, one explicit currency.
//
// Pure — no React, no supabase, no react-native. Shared by the cash engine,
// the template explainer and the business website (business-web/).

export const BUSINESS_CURRENCY = 'GBP' as const;
export type BusinessCurrency = typeof BUSINESS_CURRENCY;

/** An integer number of pence. Never a float of pounds. */
export type Pence = number;

export function isPence(value: unknown): value is Pence {
    return typeof value === 'number' && Number.isSafeInteger(value);
}

/**
 * What the owner typed ("1,800", "£1800.50", "1800.5") as pence. null for
 * anything that is not a plain amount — callers say what to fix rather than
 * guess. Negative amounts are refused: direction lives on the record.
 */
export function parsePoundsToPence(input: string): Pence | null {
    const cleaned = input.trim().replace(/^£/, '').replace(/,/g, '').trim();
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(cleaned);
    if (!m) return null;
    const pounds = Number(m[1]);
    const pence = m[2] ? Number(m[2].padEnd(2, '0')) : 0;
    const total = pounds * 100 + pence;
    return Number.isSafeInteger(total) ? total : null;
}

/** £8,000 / £8,000.50 / −£200. Whole pounds drop the pence. */
export function formatPence(pence: Pence, opts: { always2dp?: boolean } = {}): string {
    const negative = pence < 0;
    const abs = Math.abs(pence);
    const pounds = Math.floor(abs / 100);
    const rem = abs % 100;
    const whole = pounds.toLocaleString('en-GB');
    const body = rem === 0 && !opts.always2dp ? whole : `${whole}.${String(rem).padStart(2, '0')}`;
    return `${negative ? '−' : ''}£${body}`;
}

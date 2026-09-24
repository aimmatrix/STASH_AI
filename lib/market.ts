/**
 * Which market a user is in, for analytics segmentation only (never gating).
 * Pure. scripts/metrics/uk_activation_week1.sql implements the same table in
 * SQL — change both together.
 *
 *   1. A known timezone decides: one of UK_TIMEZONES → 'uk', any other → 'other'.
 *   2. Else a known region: 'GB' → 'uk', any other → 'other'.
 *   3. Else a currency other than GBP → 'other'.
 *   4. Else 'unknown'. GBP alone never means UK.
 *
 * Blank strings count as missing.
 */
export type Market = 'uk' | 'other' | 'unknown';

export const UK_TIMEZONES: readonly string[] = [
    'Europe/London',
    'Europe/Belfast',
    'Europe/Jersey',
    'Europe/Guernsey',
    'Europe/Isle_of_Man',
];

function known(v: string | null | undefined): string | null {
    if (typeof v !== 'string') return null;
    const t = v.trim();
    return t === '' ? null : t;
}

export function isUkTimezone(tz: string | null | undefined): boolean {
    const t = known(tz);
    return t !== null && UK_TIMEZONES.includes(t);
}

export function marketFor(i: { timezone?: string | null; regionCode?: string | null; currencyCode?: string | null }): Market {
    const tz = known(i.timezone);
    if (tz !== null) return UK_TIMEZONES.includes(tz) ? 'uk' : 'other';
    const region = known(i.regionCode);
    if (region !== null) return region.toUpperCase() === 'GB' ? 'uk' : 'other';
    const currency = known(i.currencyCode);
    if (currency !== null && currency.toUpperCase() !== 'GBP') return 'other';
    return 'unknown';
}

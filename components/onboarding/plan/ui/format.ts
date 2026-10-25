// components/onboarding/plan/ui/format.ts
//
// Money + interpolation helpers shared by every plan-onboarding screen.
//
// Two rules this file exists to enforce:
//  1. Amounts are wrapped in a bidi isolate (lib/currencyBidi) so Arabic never
//     reorders "£1,200" into "200,1£" — see the Arabic currency bidi gotcha.
//  2. No template literal ever reaches a visible label. Source-keyed i18n
//     matches on the EXACT English string, so `${a} of ${b}` can never be
//     translated. Every interpolated line goes through `tf()`: translate the
//     template (which IS a fixed English key), then substitute. Render the
//     result with <Text translate={false}> — it has already been translated.

import { formatIsolatedAmount } from '../../../../lib/currencyBidi';
import { fillTokens, translateUiString } from '../../../../lib/i18n/translationStore';

/** Em-dash placeholder shown wherever an amount is not known yet. */
export const NO_VALUE = '—';

/** UI languages whose decimal mark is a comma, with their thousands mark. */
const COMMA_DECIMAL_GROUPING: Readonly<Record<string, string>> = {
    nl: '.', de: '.', es: '.', it: '.', tr: '.',
    fr: '\u202F', // narrow no-break space, as French writes "1 234,50"
};

/**
 * Format an amount for display: whole numbers lose their decimals, everything
 * else keeps two, and the whole token is bidi-isolated with its symbol.
 *
 * `language` (the plan's UI language) is opt-in: a comma-decimal language gets
 * "€25,99" / "€1.234,50". Without it the device default applies, as before.
 * Display only — never parse what this returns.
 */
export function formatMoney(amount: number | null | undefined, symbol: string, language?: string): string {
    if (amount === null || amount === undefined || !Number.isFinite(amount)) return NO_VALUE;
    const negative = amount < 0;
    const abs = Math.abs(amount);
    const digits = Number.isInteger(abs) ? 0 : 2;
    const group = language ? COMMA_DECIMAL_GROUPING[language.toLowerCase().split(/[-_]/)[0]] : undefined;
    const body = group === undefined
        ? abs.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: 2 })
        // Built from a fixed en-US form so it never depends on the device's ICU data.
        : abs.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: 2 })
            .replace(/[,.]/g, mark => (mark === '.' ? ',' : group));
    // U+2212 MINUS SIGN, not a hyphen — it lines up with the digits in the
    // monospace money face. Kept inside the isolate with the symbol.
    return formatIsolatedAmount(negative ? `−${symbol}` : symbol, body);
}

/** `formatMoney` with an explicit leading minus, for "−£680" breakdown rows. */
export function formatNegativeMoney(amount: number, symbol: string): string {
    return formatMoney(-Math.abs(amount), symbol);
}

/**
 * Thousands separators for typed money, DISPLAY ONLY: "1200" → "1,200",
 * "1200.5" → "1,200.5", and "1200,5" (a comma-decimal keyboard) → "1.200,5".
 * The draft keeps what was typed, so nothing that parses it ever sees a group
 * mark. Anything it cannot read as one number comes back unchanged.
 */
export function groupMoneyInput(raw: string): string {
    const match = /^(\d+)(?:([.,])(\d*))?$/.exec(raw.trim());
    if (!match) return raw;
    const [, whole, mark, fraction] = match;
    if (whole.length <= 3) return raw;
    const group = mark === ',' ? '.' : ',';
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
    return mark === undefined ? grouped : `${grouped}${mark}${fraction ?? ''}`;
}

/**
 * Translate a fixed English string for a slot that renders with
 * `translate={false}` (timeline labels, interpolated rows).
 */
export function t(key: string): string {
    return translateUiString(key);
}

/**
 * Translate a fixed English template, then fill its {tokens}. Tokens keep their
 * braces, matching `fillTokens`. The caller must render the result with
 * `translate={false}`.
 */
export function tf(template: string, vars: Record<string, string>): string {
    return fillTokens(translateUiString(template), vars);
}

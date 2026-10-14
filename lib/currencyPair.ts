// lib/currencyPair.ts
// Kept out of constants/Currencies.ts on purpose: that file is bundled into the
// marketing site (scripts/site/build-site-bundles.js), which never needs this.

import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';

/**
 * Resolve a (symbol, code) pair read from two independently-nullable profile
 * columns into one consistent pair. A supported code wins and its registry
 * symbol is used; otherwise a symbol that maps to exactly one supported code
 * yields that code; otherwise the currency is UNKNOWN and both fields are ''.
 * Never defaults to USD or '$': unknown must stay unknown so the server can
 * resolve the profile itself instead of speaking the wrong currency.
 */
export function resolveCurrencyPair(
    symbol: string | null | undefined,
    code: string | null | undefined,
): { code: CurrencyCode | ''; symbol: string } {
    const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
    if (c && Object.prototype.hasOwnProperty.call(SUPPORTED_CURRENCIES, c)) {
        const k = c as CurrencyCode;
        return { code: k, symbol: SUPPORTED_CURRENCIES[k].symbol };
    }
    const s = typeof symbol === 'string' ? symbol.trim() : '';
    if (s) {
        const matches = (Object.keys(SUPPORTED_CURRENCIES) as CurrencyCode[])
            .filter(k => SUPPORTED_CURRENCIES[k].symbol === s);
        if (matches.length === 1) {
            return { code: matches[0], symbol: SUPPORTED_CURRENCIES[matches[0]].symbol };
        }
    }
    return { code: '', symbol: '' };
}

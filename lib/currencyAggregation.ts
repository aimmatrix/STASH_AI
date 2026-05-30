// lib/currencyAggregation.ts
//
// Helpers for summarising balances across accounts that may be in different
// currencies. The previous code summed `balance_minor` directly across rows
// regardless of currency, then formatted the result with one currency symbol
// — silently producing wrong numbers (e.g. £100 + $100 + €100 displayed as
// "£300"). These helpers fix that by:
//
//   1. Bucketing balances by currency code.
//   2. Either rendering each currency separately, or — when the caller
//      provides exchange rates — converting everything into a base currency
//      and surfacing the result with a "≈" prefix to flag the conversion.
//
// FX rates come from `lib/exchangeRates.ts` via the `useExchangeRates` hook
// below. Rates are async and cached for 15 minutes; the hook surfaces a
// "loading" state so the UI can render a graceful placeholder while the
// rates resolve.

import { useEffect, useMemo, useState } from 'react';
import { getExchangeRate } from './exchangeRates';
import { formatBalance } from './banking/trueLayer';

export interface AccountLike {
    balance_minor: number | null;
    currency: string | null;
}

/**
 * Bucket account balances by currency. Returns a Map keyed by currency code
 * (e.g. 'GBP') with values in minor units. Empty / nullish balances are
 * skipped so they don't pollute the bucket count.
 */
export function bucketByCurrency<T extends AccountLike>(accounts: T[]): Map<string, number> {
    const buckets = new Map<string, number>();
    for (const a of accounts) {
        if (a.balance_minor == null) continue;
        const code = (a.currency || 'GBP').toUpperCase();
        buckets.set(code, (buckets.get(code) ?? 0) + a.balance_minor);
    }
    return buckets;
}

/**
 * Format a multi-currency total. Behaviour:
 *   - Empty bucket map → '—'
 *   - Single currency → straight formatBalance(sum, currency) (no caveat)
 *   - Multiple currencies, rates known → "≈ £200" (converted into base)
 *   - Multiple currencies, rates missing → "Mixed (3)" so the UI can render
 *     per-currency rows separately without ever lying about a sum.
 */
export function formatMultiCurrencyTotal(
    byCurrency: Map<string, number>,
    baseCurrency: string,
    fxRates: Map<string, number> | null,
): string {
    if (byCurrency.size === 0) return '—';
    if (byCurrency.size === 1) {
        const [code, totalMinor] = [...byCurrency.entries()][0];
        return formatBalance(totalMinor, code);
    }

    if (!fxRates) {
        return `Mixed (${byCurrency.size})`;
    }

    const base = baseCurrency.toUpperCase();
    let totalMinorInBase = 0;
    let unconvertible = false;
    for (const [code, totalMinor] of byCurrency) {
        if (code === base) {
            totalMinorInBase += totalMinor;
            continue;
        }
        const rate = fxRates.get(code);
        if (rate == null || !Number.isFinite(rate) || rate === 0) {
            unconvertible = true;
            continue;
        }
        // We use a `from → base` rate: amount_in_base = amount_in_from * rate(from,base)
        totalMinorInBase += Math.round(totalMinor * rate);
    }

    if (unconvertible) {
        // At least one currency couldn't be converted — don't show a partial
        // sum, that would be misleading. Surface the count instead.
        return `Mixed (${byCurrency.size})`;
    }

    return `≈ ${formatBalance(totalMinorInBase, base)}`;
}

/**
 * Return true if the bucket contains balances in more than one currency code.
 * Use this to decide whether to render the conversion caveat or a per-row
 * breakdown.
 */
export function hasMixedCurrencies(byCurrency: Map<string, number>): boolean {
    return byCurrency.size > 1;
}

/**
 * Fetch FX rates from a set of source currencies into a single base currency.
 * Returns a Map<sourceCurrency, rate> once every rate resolves, or null while
 * loading / on any failure. Each rate is fetched in parallel and cached
 * upstream by `lib/exchangeRates.ts` so repeated calls are cheap.
 *
 * The hook re-runs whenever the set of currencies or the base changes
 * (memoised on a stable join key so identity differences don't thrash).
 */
export function useExchangeRates(
    fromCurrencies: string[],
    baseCurrency: string,
): { rates: Map<string, number> | null; loading: boolean } {
    const base = baseCurrency.toUpperCase();
    const fromKey = useMemo(
        () => [...new Set(fromCurrencies.map(c => (c || '').toUpperCase()).filter(Boolean))]
            .sort()
            .join('|'),
        [fromCurrencies],
    );

    const [rates, setRates] = useState<Map<string, number> | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!fromKey) {
            setRates(new Map());
            setLoading(false);
            return;
        }

        const codes = fromKey.split('|');
        // If every code is already the base, no FX work to do.
        if (codes.every(c => c === base)) {
            const m = new Map<string, number>();
            for (const c of codes) m.set(c, 1);
            setRates(m);
            setLoading(false);
            return;
        }

        let cancelled = false;
        setLoading(true);

        Promise.all(
            codes.map(async code => {
                if (code === base) return [code, 1] as const;
                const rate = await getExchangeRate(code, base);
                return [code, rate] as const;
            }),
        ).then(pairs => {
            if (cancelled) return;
            // If ANY rate failed, surface null so callers fall back to the
            // "Mixed (n)" treatment rather than a half-converted total.
            if (pairs.some(([, r]) => r == null)) {
                setRates(null);
                setLoading(false);
                return;
            }
            const m = new Map<string, number>();
            for (const [code, rate] of pairs) {
                m.set(code, rate as number);
            }
            setRates(m);
            setLoading(false);
        }).catch(() => {
            if (cancelled) return;
            setRates(null);
            setLoading(false);
        });

        return () => {
            cancelled = true;
        };
    }, [fromKey, base]);

    return { rates, loading };
}

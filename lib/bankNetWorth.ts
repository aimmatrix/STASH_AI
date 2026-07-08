// lib/bankNetWorth.ts
//
// Currency-aware net-worth aggregation for bank_accounts rows, extracted from
// hooks/useDashboardData.ts so it can be unit-tested in isolation (the hook
// itself drags in supabase / expo native modules that crash under jest).
//
// Each account's balance_minor is in that account's OWN `currency` at that
// currency's minor unit — so OMR is /1000, not /100 (see
// currencyMinorUnitFactor). We bucket by currency, convert every bucket into
// the profile (base) currency, and return liquid vs credit-card totals in base
// MAJOR units. FX rates come from lib/exchangeRates via the useExchangeRates
// hook; this function takes the resolved Map (or null) directly and stays pure.

import { currencyMinorUnitFactor } from '../constants/Currencies';
import { bucketByCurrency } from './currencyAggregation';

/** A bank_accounts row, reduced to what net-worth aggregation needs. */
export interface BankNetWorthRow {
    account_type: string;
    balance_minor: number | null;
    /** ISO currency code of THIS account's balance (bank_accounts.currency). */
    currency?: string | null;
}

export interface BankNetWorthResult {
    /** Liquid balance (TRANSACTION/SAVINGS/DEBIT_CARD) in base-currency MAJOR units. */
    liquidMajor: number;
    /** Credit-card debt (CREDIT_CARD balance_minor) in base-currency MAJOR units. */
    creditDebtMajor: number;
    /** True when at least one account is in a currency other than base — i.e. FX
     *  rates are needed for a correct total. When false the result is exact and
     *  synchronous; the common single-currency case. */
    needsFx: boolean;
    /** True when every non-base bucket was converted with a real FX rate. When
     *  false AND needsFx is true, foreign balances were folded in raw (their
     *  major amount treated as if already in base) — the pre-fix blended
     *  fallback, used only until rates resolve or when rates fail entirely. */
    fullyConverted: boolean;
}

const LIQUID_ACCOUNT_TYPES = new Set(['TRANSACTION', 'SAVINGS', 'DEBIT_CARD']);

/**
 * Currency-aware net-worth aggregation.
 *
 *   - base-currency buckets convert directly (no FX).
 *   - foreign buckets multiply by their `from → base` rate.
 *   - a foreign bucket with no usable rate falls back to its raw major amount
 *     (the historical blended behaviour) and flags fullyConverted = false,
 *     rather than dropping the balance and understating net worth.
 *
 * Pure and synchronous: pass rates = null for the same-currency fast path, or a
 * resolved Map once useExchangeRates has loaded to fold in foreign accounts.
 */
export function computeBankNetWorth(
    rows: BankNetWorthRow[],
    baseCurrency: string,
    rates: Map<string, number> | null,
): BankNetWorthResult {
    const base = (baseCurrency || 'GBP').toUpperCase();

    let needsFx = false;
    let fullyConverted = true;

    const bucketsToMajor = (buckets: Map<string, number>): number => {
        let majorInBase = 0;
        for (const [code, minor] of buckets) {
            // Minor → major at THIS currency's factor (OMR /1000, GBP /100, …).
            const major = minor / currencyMinorUnitFactor(code);
            if (code === base) {
                majorInBase += major;
                continue;
            }
            needsFx = true;
            const rate = rates?.get(code);
            if (rate != null && Number.isFinite(rate) && rate !== 0) {
                majorInBase += major * rate;
            } else {
                // No rate yet (async, still loading) or FX lookup failed — fold
                // in the raw major amount so the total never silently drops a
                // balance. Honest caveat: this blends currencies at par until
                // rates resolve; fullyConverted flags that it's approximate.
                fullyConverted = false;
                majorInBase += major;
            }
        }
        return majorInBase;
    };

    const toBucketInput = (a: BankNetWorthRow) => ({
        balance_minor: a.balance_minor,
        currency: a.currency ?? null,
    });

    const liquidBuckets = bucketByCurrency(
        rows.filter(a => LIQUID_ACCOUNT_TYPES.has(a.account_type)).map(toBucketInput),
    );
    const creditBuckets = bucketByCurrency(
        rows.filter(a => a.account_type === 'CREDIT_CARD').map(toBucketInput),
    );

    return {
        liquidMajor: bucketsToMajor(liquidBuckets),
        creditDebtMajor: bucketsToMajor(creditBuckets),
        needsFx,
        fullyConverted,
    };
}

// __tests__/familyLimitsServer.test.ts
//
// Coverage for supabase/functions/_shared/familyLimits.ts — the SERVER copy
// that drives the notify-family-limits sweep and produces the alert-dedup
// period keys (family_limit_alerts.period_start). This file is pure
// TypeScript with no Deno/URL imports, so jest loads it directly like
// __tests__/serverLocalDay.test.ts does for the other _shared modules.
//
//  - getPeriodWindow: UTC weekly (Monday-start) / monthly window +
//    periodStartISO — UNLIKE the (deleted) client-side lib/familyLimits.ts
//    getPeriodWindow, this copy is deliberately UTC, not local time, because
//    the cron runs on server time and a limit period must mean the same
//    window for every family in every timezone. periodStartISO is asserted
//    as an exact string since it IS the dedup key.
//  - isCountableSpend: negative-amount gate, internal-transfer exclusion
//    ('Manual Stash' / 'Goal'), 'Adjustment' exclusion, linked
//    credit-card-repayment exclusion, and the NEW foreign-currency rule
//    (mirrors lib/transactionFilters.ts isLinkedCreditCardRepayment /
//    isCountableSpend, plus a homeCurrency param that copy doesn't have).
//  - computeLimitSpend: sums -amount over countable rows, category
//    canonicalization on both sides, overall (null category) sums
//    everything, and foreign-currency exclusion when homeCurrency is passed.
//
// Category fixtures use REAL aliases from lib/budgetCategories.ts /
// supabase/functions/_shared/familyLimits.ts canonicalizeTransactionCategory:
//   'Groceries'   → matches /grocer/  → canonical 'Food'
//   'Coffee Shop' → matches /coffee/  → canonical 'Food'
//   'Transport'   → exact canonical-name match → canonical 'Transport'

import {
    getPeriodWindow,
    isCountableSpend,
    computeLimitSpend,
    type SpendTransaction,
} from '../supabase/functions/_shared/familyLimits';

// ── getPeriodWindow — weekly (UTC) ───────────────────────────────────────
//
// Calendar reference (2026, verified against the real Gregorian calendar):
//   Mon 2026-08-10, Tue 08-11, Wed 08-12, ... Sun 2026-08-16 (all UTC dates).

describe('getPeriodWindow — weekly (UTC)', () => {
    it('a mid-week UTC date resolves start to the preceding Monday 00:00:00 UTC', () => {
        const now = new Date(Date.UTC(2026, 7, 12, 15, 30, 0)); // Wed 2026-08-12 UTC
        const { start, end, periodStartISO } = getPeriodWindow('weekly', now);

        expect(start.getUTCFullYear()).toBe(2026);
        expect(start.getUTCMonth()).toBe(7); // August (0-indexed)
        expect(start.getUTCDate()).toBe(10); // Monday
        expect(start.getUTCHours()).toBe(0);
        expect(start.getUTCMinutes()).toBe(0);
        expect(start.getUTCSeconds()).toBe(0);
        expect(start.getUTCMilliseconds()).toBe(0);

        expect(end.getTime()).toBeGreaterThan(start.getTime());
        expect(now.getTime()).toBeGreaterThanOrEqual(start.getTime());
        expect(now.getTime()).toBeLessThanOrEqual(end.getTime());

        expect(periodStartISO).toBe('2026-08-10');
    });

    it('a Monday UTC date maps to itself', () => {
        const now = new Date(Date.UTC(2026, 7, 10, 9, 0, 0)); // Mon 2026-08-10 UTC
        const { start, periodStartISO } = getPeriodWindow('weekly', now);

        expect(start.getUTCFullYear()).toBe(2026);
        expect(start.getUTCMonth()).toBe(7);
        expect(start.getUTCDate()).toBe(10);
        expect(start.getUTCHours()).toBe(0);

        expect(periodStartISO).toBe('2026-08-10');
    });

    it('a Sunday UTC date maps 6 days back to the preceding Monday', () => {
        const now = new Date(Date.UTC(2026, 7, 16, 23, 59, 59)); // Sun 2026-08-16 UTC
        const { start, periodStartISO } = getPeriodWindow('weekly', now);

        expect(start.getUTCFullYear()).toBe(2026);
        expect(start.getUTCMonth()).toBe(7);
        expect(start.getUTCDate()).toBe(10); // Monday, 6 days before Sunday 16th
        expect(start.getUTCHours()).toBe(0);

        expect(periodStartISO).toBe('2026-08-10');
    });
});

// ── getPeriodWindow — monthly (UTC) ──────────────────────────────────────

describe('getPeriodWindow — monthly (UTC)', () => {
    it('resolves start to the 1st of the month 00:00:00 UTC', () => {
        const now = new Date(Date.UTC(2026, 7, 12, 15, 30, 0)); // 2026-08-12 UTC
        const { start, end, periodStartISO } = getPeriodWindow('monthly', now);

        expect(start.getUTCFullYear()).toBe(2026);
        expect(start.getUTCMonth()).toBe(7);
        expect(start.getUTCDate()).toBe(1);
        expect(start.getUTCHours()).toBe(0);
        expect(start.getUTCMinutes()).toBe(0);
        expect(start.getUTCSeconds()).toBe(0);

        expect(end.getTime()).toBeGreaterThan(start.getTime());
        expect(now.getTime()).toBeGreaterThanOrEqual(start.getTime());
        expect(now.getTime()).toBeLessThanOrEqual(end.getTime());

        expect(periodStartISO).toBe('2026-08-01');
    });

    it('a December UTC date resolves periodStartISO with the correct year', () => {
        const now = new Date(Date.UTC(2026, 11, 25, 12, 0, 0)); // 2026-12-25 UTC
        const { start, end, periodStartISO } = getPeriodWindow('monthly', now);

        expect(start.getUTCFullYear()).toBe(2026);
        expect(start.getUTCMonth()).toBe(11); // December
        expect(start.getUTCDate()).toBe(1);

        // The following January 1st, UTC.
        expect(end.getUTCFullYear()).toBe(2027);
        expect(end.getUTCMonth()).toBe(0);
        expect(end.getUTCDate()).toBe(1);

        expect(periodStartISO).toBe('2026-12-01');
    });
});

// ── isCountableSpend ──────────────────────────────────────────────────────

describe('isCountableSpend', () => {
    it('requires a negative amount — zero and positive amounts are not spend', () => {
        expect(isCountableSpend({ amount: -10 })).toBe(true);
        expect(isCountableSpend({ amount: 0 })).toBe(false);
        expect(isCountableSpend({ amount: 10 })).toBe(false);
        expect(isCountableSpend({ amount: 'not-a-number' as any })).toBe(false);
    });

    it('excludes internal-transfer categories: "Manual Stash" and "Goal"', () => {
        expect(isCountableSpend({ amount: -10, category: 'Manual Stash' })).toBe(false);
        expect(isCountableSpend({ amount: -10, category: 'Goal' })).toBe(false);
        expect(isCountableSpend({ amount: -10, category: 'Groceries' })).toBe(true);
    });

    it('excludes "Adjustment" rows (manual wallet reconciliations)', () => {
        expect(isCountableSpend({ amount: -10, category: 'Adjustment' })).toBe(false);
    });

    it('excludes a linked credit-card repayment (bank_account_id set + repayment phrasing)', () => {
        const cases: SpendTransaction[] = [
            { amount: -50, bank_account_id: 'acc-1', category: 'Credit Card Payment' },
            { amount: -50, bank_account_id: 'acc-1', merchant: 'card repayment' },
            { amount: -50, bank_account_id: 'acc-1', description: 'payment to my credit-card' },
        ];
        for (const tx of cases) {
            expect(isCountableSpend(tx)).toBe(false);
        }
    });

    it('the SAME repayment text WITHOUT bank_account_id counts as spend', () => {
        expect(
            isCountableSpend({ amount: -50, category: 'Credit Card Payment' }),
        ).toBe(true);
        expect(
            isCountableSpend({ amount: -50, description: 'payment to my credit-card' }),
        ).toBe(true);
    });

    // ── foreign-currency rule (NEW — third optional param homeCurrency) ────

    it('excludes a linked (bank_account_id set) foreign-currency row when homeCurrency is passed', () => {
        const tx: SpendTransaction = {
            amount: -20,
            bank_account_id: 'acc-1',
            currency_code: 'EUR',
        };
        expect(isCountableSpend(tx, 'GBP')).toBe(false);
    });

    it('counts the same foreign currency_code when bank_account_id is NOT set', () => {
        const tx: SpendTransaction = {
            amount: -20,
            currency_code: 'EUR',
        };
        expect(isCountableSpend(tx, 'GBP')).toBe(true);
    });

    it('counts a linked row whenever homeCurrency is undefined (legacy-safe — no regression for existing callers)', () => {
        const tx: SpendTransaction = {
            amount: -20,
            bank_account_id: 'acc-1',
            currency_code: 'EUR',
        };
        expect(isCountableSpend(tx)).toBe(true);
        expect(isCountableSpend(tx, undefined)).toBe(true);
    });

    it('counts a linked row whose currency_code matches homeCurrency', () => {
        const tx: SpendTransaction = {
            amount: -20,
            bank_account_id: 'acc-1',
            currency_code: 'GBP',
        };
        expect(isCountableSpend(tx, 'GBP')).toBe(true);
    });
});

// ── computeLimitSpend ─────────────────────────────────────────────────────

describe('computeLimitSpend', () => {
    it('sums -amount over countable rows only', () => {
        const transactions: SpendTransaction[] = [
            { amount: -10, category: 'Groceries' },
            { amount: -5, category: 'Manual Stash' }, // excluded: internal transfer
            { amount: 20, category: 'Groceries' }, // excluded: positive (income)
            { amount: -8, category: 'Adjustment' }, // excluded: adjustment
        ];

        expect(computeLimitSpend({ category: null }, transactions)).toBe(10);
    });

    it('a category limit matches via canonicalization on both sides', () => {
        // limit.category stored as the non-canonical alias 'Groceries';
        // transactions keyed under a DIFFERENT alias of the same canonical
        // bucket ('Coffee Shop'), both → 'Food'.
        const transactions: SpendTransaction[] = [
            { amount: -30, category: 'Coffee Shop' },
            { amount: -15, category: 'Transport' }, // excluded: different canonical bucket
        ];

        expect(computeLimitSpend({ category: 'Groceries' }, transactions)).toBe(30);
    });

    it('an overall (null category) limit sums everything countable, ignoring category', () => {
        const transactions: SpendTransaction[] = [
            { amount: -30, category: 'Coffee Shop' },
            { amount: -15, category: 'Transport' },
            { amount: -5, category: 'Manual Stash' }, // excluded
        ];

        expect(computeLimitSpend({ category: null }, transactions)).toBe(45);
    });

    it('excludes foreign-currency rows when homeCurrency is passed', () => {
        const transactions: SpendTransaction[] = [
            { amount: -10, category: 'Groceries', bank_account_id: 'acc-1', currency_code: 'GBP' },
            { amount: -25, category: 'Groceries', bank_account_id: 'acc-1', currency_code: 'EUR' }, // excluded
            { amount: -5, category: 'Groceries', currency_code: 'EUR' }, // no bank_account_id → still counts
        ];

        expect(computeLimitSpend({ category: null }, transactions, 'GBP')).toBe(15);
        // Without homeCurrency, the EUR-linked row counts too (legacy-safe).
        expect(computeLimitSpend({ category: null }, transactions)).toBe(40);
    });

    it('returns 0 for an empty transaction list', () => {
        expect(computeLimitSpend({ category: null }, [])).toBe(0);
        expect(computeLimitSpend({ category: 'Food' }, [])).toBe(0);
    });
});

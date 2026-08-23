// __tests__/familyLimits.test.ts
//
// Coverage for the pure functions in lib/familyLimits.ts:
//  - mapLimitRow: snake_case DB row → camelCase FamilySpendingLimit,
//    including normalization of an unknown/missing period to 'monthly'.
//  - computeLimitSpend: picks week vs month map by period; category null sums
//    everything; a set category sums only entries whose
//    canonicalizeTransactionCategory(key) matches, via lib/budgetCategories.ts
//    — canonicalized on BOTH sides, so a limit stored under a non-canonical
//    alias (e.g. 'Groceries') still matches sums keyed under a different
//    alias of the same canonical bucket (e.g. 'Coffee Shop', both → 'Food').
//  - limitStatus: ok / approaching (>=0.8) / over (>=1) thresholds, and the
//    limitAmount <= 0 → 'ok' guard.
//
// getPeriodWindow (local-time weekly/monthly window) is intentionally NOT
// tested here — it is being deleted from lib/familyLimits.ts. The
// alert-dedup period window lives server-side and is covered in
// __tests__/familyLimitsServer.test.ts against
// supabase/functions/_shared/familyLimits.ts, which is UTC (not local).
//
// fetchFamilyLimits is intentionally NOT tested here — it needs a mocked
// supabase client and is out of scope for this pure-function suite.
//
// lib/familyLimits.ts is expected to import lib/supabase (for
// fetchFamilyLimits), which transitively loads expo-secure-store's native
// module and crashes under jest — stub it the way __tests__/dashboardLayout.test.ts
// and __tests__/family.test.ts do. None of the functions under test here ever
// touch supabase, so an empty stub is sufficient.
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import {
    mapLimitRow,
    computeLimitSpend,
    limitStatus,
    pickHeadlineLimit,
} from '../lib/familyLimits';

// ── mapLimitRow ───────────────────────────────────────────────────────────

describe('mapLimitRow', () => {
    it('maps a full snake_case row to camelCase', () => {
        const row = {
            id: 'limit-1',
            link_id: 'link-1',
            category: 'Food',
            period: 'weekly',
            limit_amount: 50,
            currency_code: 'GBP',
            created_by: 'user-1',
            created_at: '2026-08-01T00:00:00.000Z',
        };

        expect(mapLimitRow(row)).toEqual({
            id: 'limit-1',
            linkId: 'link-1',
            category: 'Food',
            period: 'weekly',
            limitAmount: 50,
            currencyCode: 'GBP',
            createdBy: 'user-1',
            createdAt: '2026-08-01T00:00:00.000Z',
        });
    });

    it('preserves a null category (an overall limit, not per-category)', () => {
        const row = {
            id: 'limit-2',
            link_id: 'link-2',
            category: null,
            period: 'monthly',
            limit_amount: 200,
            currency_code: 'USD',
            created_by: 'user-2',
            created_at: '2026-08-05T00:00:00.000Z',
        };

        const result = mapLimitRow(row);
        expect(result.category).toBeNull();
        expect(result.period).toBe('monthly');
        expect(result.limitAmount).toBe(200);
    });

    it('normalizes an unknown/missing period to "monthly"', () => {
        const base = {
            id: 'limit-3',
            link_id: 'link-3',
            category: 'Food',
            limit_amount: 75,
            currency_code: 'GBP',
            created_by: 'user-3',
            created_at: '2026-08-06T00:00:00.000Z',
        };

        expect(mapLimitRow({ ...base, period: undefined }).period).toBe('monthly');
        expect(mapLimitRow({ ...base, period: null }).period).toBe('monthly');
        expect(mapLimitRow({ ...base, period: 'yearly' }).period).toBe('monthly');
        expect(mapLimitRow({ ...base }).period).toBe('monthly'); // no `period` key at all

        // The two known values still map to themselves, not just to 'monthly'.
        expect(mapLimitRow({ ...base, period: 'weekly' }).period).toBe('weekly');
        expect(mapLimitRow({ ...base, period: 'monthly' }).period).toBe('monthly');
    });
});

// ── computeLimitSpend ─────────────────────────────────────────────────────
//
// Category fixtures use REAL aliases from lib/budgetCategories.ts
// canonicalizeTransactionCategory:
//   'Groceries'   → matches /grocer/            → canonical 'Food'
//   'Coffee Shop' → matches /coffee/             → canonical 'Food'
//   'Transport'   → exact canonical-name match   → canonical 'Transport'
// So 'Groceries' and 'Coffee Shop' both fold into the same 'Food' limit,
// while 'Transport' must be excluded from it.

describe('computeLimitSpend', () => {
    it('an overall (category null) weekly limit sums every value in the week map', () => {
        const limit = { category: null, period: 'weekly' as const };
        const categorySums = {
            week: { Groceries: 10, 'Coffee Shop': 20, Transport: 5 },
            month: { Groceries: 999 }, // must be ignored for a weekly limit
        };

        expect(computeLimitSpend(limit, categorySums)).toBe(35);
    });

    it('a per-category weekly limit sums only entries that canonicalize to that category', () => {
        const limit = { category: 'Food', period: 'weekly' as const };
        const categorySums = {
            week: { Groceries: 50, 'Coffee Shop': 20, Transport: 30 },
            month: {},
        };

        // Groceries (50) + Coffee Shop (20) both canonicalize to Food; Transport excluded.
        expect(computeLimitSpend(limit, categorySums)).toBe(70);
    });

    it('a monthly limit reads the month map, not the week map', () => {
        const limit = { category: null, period: 'monthly' as const };
        const categorySums = {
            week: { Groceries: 999 }, // must be ignored for a monthly limit
            month: { Groceries: 40, 'Coffee Shop': 15 },
        };

        expect(computeLimitSpend(limit, categorySums)).toBe(55);
    });

    it('a per-category monthly limit sums only matching canonicalized keys from the month map', () => {
        const limit = { category: 'Food', period: 'monthly' as const };
        const categorySums = {
            week: {},
            month: { Groceries: 100, 'Coffee Shop': 25, Transport: 60 },
        };

        expect(computeLimitSpend(limit, categorySums)).toBe(125);
    });

    it('canonicalizes BOTH sides of the category comparison — a limit stored under a non-canonical alias still matches sums keyed under a different alias of the same canonical bucket', () => {
        // limit.category is stored as 'Groceries' (not the canonical 'Food'
        // name); the sums are keyed 'Coffee Shop'. Both canonicalize to
        // 'Food', so they must match even though limit.category itself was
        // never canonicalized at write time.
        const limit = { category: 'Groceries', period: 'weekly' as const };
        const categorySums = {
            week: { 'Coffee Shop': 20, Transport: 30 },
            month: {},
        };

        expect(computeLimitSpend(limit, categorySums)).toBe(20);
    });

    it('returns 0 for empty week/month maps regardless of period or category', () => {
        const categorySums = { week: {}, month: {} };

        expect(computeLimitSpend({ category: null, period: 'weekly' }, categorySums)).toBe(0);
        expect(computeLimitSpend({ category: 'Food', period: 'weekly' }, categorySums)).toBe(0);
        expect(computeLimitSpend({ category: null, period: 'monthly' }, categorySums)).toBe(0);
        expect(computeLimitSpend({ category: 'Food', period: 'monthly' }, categorySums)).toBe(0);
    });
});

// ── limitStatus ───────────────────────────────────────────────────────────

describe('limitStatus', () => {
    it('returns "ok" when spend is well under the limit', () => {
        expect(limitStatus(0, 100)).toBe('ok');
        expect(limitStatus(79.99, 100)).toBe('ok');
    });

    it('returns "approaching" at and above the 0.8 ratio, below 1.0', () => {
        expect(limitStatus(80, 100)).toBe('approaching');
        expect(limitStatus(99, 100)).toBe('approaching');
    });

    it('returns "over" at and above the 1.0 ratio', () => {
        expect(limitStatus(100, 100)).toBe('over');
        expect(limitStatus(150, 100)).toBe('over');
    });

    it('returns "ok" whenever limitAmount is zero or negative, regardless of spend', () => {
        expect(limitStatus(0, 0)).toBe('ok');
        expect(limitStatus(50, 0)).toBe('ok');
        expect(limitStatus(50, -10)).toBe('ok');
    });
});

// ── pickHeadlineLimit ─────────────────────────────────────────────────────

describe('pickHeadlineLimit', () => {
    const base = {
        id: 'x',
        linkId: 'l',
        currencyCode: 'GBP',
        createdBy: 'u',
        createdAt: '2026-08-01T00:00:00Z',
    };
    const mk = (id: string, category: string | null, period: 'weekly' | 'monthly', amount: number) =>
        ({ ...base, id, category, period, limitAmount: amount });

    it('returns null for an empty list', () => {
        expect(pickHeadlineLimit([])).toBeNull();
    });

    it('prefers an overall weekly cap over everything else', () => {
        const picked = pickHeadlineLimit([
            mk('cat-w', 'Food', 'weekly', 5),
            mk('all-m', null, 'monthly', 200),
            mk('all-w', null, 'weekly', 50),
        ]);
        expect(picked?.id).toBe('all-w');
    });

    it('falls back to overall monthly, then tightest weekly category', () => {
        expect(pickHeadlineLimit([
            mk('cat-w', 'Food', 'weekly', 5),
            mk('all-m', null, 'monthly', 200),
        ])?.id).toBe('all-m');
        expect(pickHeadlineLimit([
            mk('cat-w-loose', 'Transport', 'weekly', 40),
            mk('cat-w-tight', 'Food', 'weekly', 5),
            mk('cat-m', 'Shopping', 'monthly', 10),
        ])?.id).toBe('cat-w-tight');
    });

    it('breaks same-rank ties by the tighter ceiling', () => {
        expect(pickHeadlineLimit([
            mk('m-loose', 'Fun', 'monthly', 90),
            mk('m-tight', 'Food', 'monthly', 30),
        ])?.id).toBe('m-tight');
    });

    it('does not mutate the input array', () => {
        const limits = [mk('b', null, 'monthly', 100), mk('a', null, 'weekly', 10)];
        const before = limits.map((l) => l.id);
        pickHeadlineLimit(limits);
        expect(limits.map((l) => l.id)).toEqual(before);
    });
});

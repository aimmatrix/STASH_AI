/**
 * __tests__/merchantInsights.test.ts
 * Pure unit tests for lib/merchantInsights.ts — ≥10 assertions.
 */

import {
    computeMerchantStats,
    findMerchantNudges,
    MERCHANT_NUDGE_DEFAULTS,
} from '../lib/merchantInsights';
import type { MerchantTxn } from '../lib/merchantInsights';

// ── Helpers ────────────────────────────────────────────────────────────────────

function makeTxn(
    merchant: string,
    amount: number,
    category: string,
    daysAgo: number,
    now: Date,
): MerchantTxn {
    const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    return { merchant, amount, category, date: d.toISOString() };
}

const NOW = new Date('2026-06-21T12:00:00Z');

function buildGroceryTxns(): MerchantTxn[] {
    // Waitrose: 5 visits × £45 avg → pricier
    // Aldi:     5 visits × £22 avg → cheaper
    // Gap: (45-22)/22 = ~104% > 15%, abs gap 23 > 5
    // Monthly saving ≈ (45-22) × (5/3) ≈ 38.33
    return [
        ...Array.from({ length: 5 }, (_, i) => makeTxn('WAITROSE', 45, 'Groceries', i * 5 + 1, NOW)),
        ...Array.from({ length: 5 }, (_, i) => makeTxn('ALDI', 22, 'Groceries', i * 5 + 2, NOW)),
    ];
}

// ── computeMerchantStats tests ────────────────────────────────────────────────

describe('computeMerchantStats', () => {
    it('groups transactions by (category, merchant) and computes avgBasket', () => {
        const txns = buildGroceryTxns();
        const stats = computeMerchantStats(txns, { now: NOW });
        const waitrose = stats.find((s) => s.merchant === 'Waitrose' && s.category === 'Groceries');
        expect(waitrose).toBeDefined();
        expect(waitrose!.visits).toBe(5);
        expect(waitrose!.avgBasket).toBe(45);
    });

    it('treats amount as absolute (ignores sign)', () => {
        const txns = [makeTxn('TESCO', -30, 'Groceries', 1, NOW)];
        const stats = computeMerchantStats(txns, { now: NOW });
        expect(stats[0].avgBasket).toBe(30);
    });

    it('excludes transactions outside the window', () => {
        // One recent (5 days ago) + one old (100 days ago, outside 90-day default)
        const txns = [
            makeTxn('WAITROSE', 45, 'Groceries', 5, NOW),
            makeTxn('WAITROSE', 45, 'Groceries', 100, NOW),
        ];
        const stats = computeMerchantStats(txns, { now: NOW });
        const w = stats.find((s) => s.merchant === 'Waitrose');
        expect(w!.visits).toBe(1);
    });

    it('uses custom windowDays option', () => {
        const txns = [
            makeTxn('TESCO', 30, 'Groceries', 10, NOW),
            makeTxn('TESCO', 30, 'Groceries', 40, NOW),
        ];
        // With 30-day window, only the first txn is included
        const stats = computeMerchantStats(txns, { windowDays: 30, now: NOW });
        const t = stats.find((s) => s.merchant === 'Tesco');
        expect(t!.visits).toBe(1);
    });

    it('returns an entry for every distinct (category, merchant) group', () => {
        const txns = [
            makeTxn('WAITROSE', 45, 'Groceries', 1, NOW),
            makeTxn('ALDI', 22, 'Groceries', 2, NOW),
            makeTxn('STARBUCKS', 5, 'Coffee', 3, NOW),
        ];
        const stats = computeMerchantStats(txns, { now: NOW });
        expect(stats.length).toBe(3);
    });
});

// ── findMerchantNudges tests ──────────────────────────────────────────────────

describe('findMerchantNudges', () => {
    it('emits a candidate when gap ≥15% AND abs ≥£5 AND each merchant ≥3 visits', () => {
        const txns = buildGroceryTxns();
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges.length).toBeGreaterThan(0);
        // category is now the human GROUP LABEL, not the raw auto-category 'Groceries'
        expect(nudges[0].category).toBe('supermarket');
        expect(nudges[0].pricier).toBe('Waitrose');
        expect(nudges[0].cheaper).toBe('Aldi');
    });

    it('computes estMonthlySaving correctly', () => {
        const txns = buildGroceryTxns();
        const nudges = findMerchantNudges(txns, { now: NOW, windowDays: 90 });
        const n = nudges[0];
        // monthlyVisitsPricier = 5 / (90/30) = 5/3 ≈ 1.6667
        // estMonthlySaving = (45-22) * 1.6667 ≈ 38.33
        expect(n.estMonthlySaving).toBeCloseTo(38.33, 1);
    });

    it('emits NO candidate when only one merchant in a category', () => {
        const txns = Array.from({ length: 5 }, (_, i) =>
            makeTxn('WAITROSE', 45, 'Groceries', i + 1, NOW),
        );
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges.length).toBe(0);
    });

    it('emits NO candidate when each merchant has <3 visits', () => {
        const txns = [
            makeTxn('WAITROSE', 50, 'Groceries', 1, NOW),
            makeTxn('WAITROSE', 50, 'Groceries', 2, NOW),
            makeTxn('ALDI', 20, 'Groceries', 3, NOW),
            makeTxn('ALDI', 20, 'Groceries', 4, NOW),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges.length).toBe(0);
    });

    it('emits NO candidate when pct gap <15%', () => {
        // £30 vs £27 → gap ≈ 11% (< 15%)
        const txns = [
            ...Array.from({ length: 5 }, (_, i) => makeTxn('WAITROSE', 30, 'Groceries', i + 1, NOW)),
            ...Array.from({ length: 5 }, (_, i) => makeTxn('ALDI', 27, 'Groceries', i + 6, NOW)),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges.length).toBe(0);
    });

    it('emits NO candidate when abs gap <£5', () => {
        // £22 vs £18 → gap 22.2% but abs only £4
        const txns = [
            ...Array.from({ length: 5 }, (_, i) => makeTxn('WAITROSE', 22, 'Groceries', i + 1, NOW)),
            ...Array.from({ length: 5 }, (_, i) => makeTxn('ALDI', 18, 'Groceries', i + 6, NOW)),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW, minAbsGap: 5 });
        expect(nudges.length).toBe(0);
    });

    it('emits NO candidate when estMonthlySaving < minMonthlySaving', () => {
        // 3 visits each, gap is big but infrequent → small monthly saving
        const txns = [
            ...Array.from({ length: 3 }, (_, i) => makeTxn('WAITROSE', 40, 'Groceries', i + 1, NOW)),
            ...Array.from({ length: 3 }, (_, i) => makeTxn('ALDI', 10, 'Groceries', i + 4, NOW)),
        ];
        // monthlyVisitsPricier = 3/(90/30) = 1, saving = (40-10)*1 = 30 — this SHOULD emit
        // Use minMonthlySaving=50 to force no-emit
        const nudges = findMerchantNudges(txns, { now: NOW, minMonthlySaving: 50 });
        expect(nudges.length).toBe(0);
    });

    it('window filter excludes old transactions from nudge computation', () => {
        // All Waitrose txns are old (91 days ago), all Aldi are recent
        const txns = [
            ...Array.from({ length: 5 }, (_, i) =>
                makeTxn('WAITROSE', 50, 'Groceries', 91 + i, NOW),
            ),
            ...Array.from({ length: 5 }, (_, i) =>
                makeTxn('ALDI', 20, 'Groceries', i + 1, NOW),
            ),
        ];
        // Waitrose is outside 90-day window → only Aldi remains → no 2nd merchant → no candidate
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges.length).toBe(0);
    });

    it('correctly identifies cheaper and pricier merchants', () => {
        const txns = [
            ...Array.from({ length: 4 }, (_, i) => makeTxn('ALDI', 20, 'Groceries', i + 1, NOW)),
            ...Array.from({ length: 4 }, (_, i) => makeTxn('WAITROSE', 55, 'Groceries', i + 5, NOW)),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        const n = nudges[0];
        expect(n.pricier).toBe('Waitrose');
        expect(n.cheaper).toBe('Aldi');
        expect(n.avgPricier).toBe(55);
        expect(n.avgCheaper).toBe(20);
    });

    it('sorts candidates by estMonthlySaving descending', () => {
        // Groceries: big saving. Coffee: smaller saving but still qualifies.
        // Coffee: £18 vs £10 → gap 80%, abs £8 > £5.
        // monthly coffee saving = (18-10) * (5/3) ≈ 13.33 — qualifies (≥5).
        const txns = [
            ...Array.from({ length: 5 }, (_, i) => makeTxn('WAITROSE', 60, 'Groceries', i + 1, NOW)),
            ...Array.from({ length: 5 }, (_, i) => makeTxn('ALDI', 20, 'Groceries', i + 6, NOW)),
            ...Array.from({ length: 5 }, (_, i) => makeTxn('STARBUCKS', 18, 'Coffee', i + 11, NOW)),
            ...Array.from({ length: 5 }, (_, i) => makeTxn('COSTA', 10, 'Coffee', i + 16, NOW)),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges.length).toBe(2);
        expect(nudges[0].estMonthlySaving).toBeGreaterThanOrEqual(nudges[1].estMonthlySaving);
        // supermarket saving is the larger one, so it sorts first; label not raw bucket
        expect(nudges[0].category).toBe('supermarket');
        expect(nudges[1].category).toBe('coffee');
    });

    it('softerHint is always false for own-data nudges', () => {
        const txns = buildGroceryTxns();
        const nudges = findMerchantNudges(txns, { now: NOW });
        nudges.forEach((n) => expect(n.softerHint).toBe(false));
    });

    it('MERCHANT_NUDGE_DEFAULTS has expected shape', () => {
        expect(MERCHANT_NUDGE_DEFAULTS.windowDays).toBe(90);
        expect(MERCHANT_NUDGE_DEFAULTS.minVisits).toBe(3);
        expect(MERCHANT_NUDGE_DEFAULTS.minPctGap).toBe(0.15);
        expect(MERCHANT_NUDGE_DEFAULTS.minAbsGap).toBe(5);
        expect(MERCHANT_NUDGE_DEFAULTS.minMonthlySaving).toBe(5);
    });

    it('excludes internal savings/transfer rows (pot locks, withdrawals) from merchant stats', () => {
        const txns: MerchantTxn[] = [
            // Internal money movements stored as expenses — must be ignored
            makeTxn('Locked', 34.59, 'Manual Stash', 5, NOW),
            makeTxn('Locked', 34.59, 'Manual Stash', 15, NOW),
            makeTxn('Locked', 34.59, 'Manual Stash', 25, NOW),
            makeTxn('Withdrawn From Saving', 6.55, 'Manual Stash', 6, NOW),
            makeTxn('Withdrawn From Saving', 6.55, 'Manual Stash', 16, NOW),
            makeTxn('Withdrawn From Saving', 6.55, 'Manual Stash', 26, NOW),
            makeTxn('Emergency Fund', 100, 'Savings', 3, NOW),
            makeTxn('Emergency Fund', 100, 'Savings', 13, NOW),
            makeTxn('Emergency Fund', 100, 'Savings', 23, NOW),
        ];
        const stats = computeMerchantStats(txns, { now: NOW });
        expect(stats).toHaveLength(0); // every row is an internal transfer
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges).toHaveLength(0); // no nonsensical "Locked vs Withdrawn" nudge
    });

    it('keeps real spend even when internal transfers are interleaved', () => {
        const txns: MerchantTxn[] = [
            makeTxn('Locked', 50, 'Manual Stash', 4, NOW),
            makeTxn('Locked', 50, 'Manual Stash', 14, NOW),
            makeTxn('Locked', 50, 'Manual Stash', 24, NOW),
            makeTxn('WAITROSE', 45, 'Food', 5, NOW),
            makeTxn('WAITROSE', 45, 'Food', 15, NOW),
            makeTxn('WAITROSE', 45, 'Food', 25, NOW),
            makeTxn('ALDI', 22, 'Food', 6, NOW),
            makeTxn('ALDI', 22, 'Food', 16, NOW),
            makeTxn('ALDI', 22, 'Food', 26, NOW),
        ];
        const stats = computeMerchantStats(txns, { now: NOW });
        // Only Waitrose + Aldi survive (Locked excluded)
        expect(stats.map((s) => s.merchant).sort()).toEqual(['Aldi', 'Waitrose']);
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges).toHaveLength(1);
        expect(nudges[0].pricier).toBe('Waitrose');
        expect(nudges[0].cheaper).toBe('Aldi');
    });
});

// ── Comparability-group gating (spec canonical test cases) ─────────────────────
// A nudge is valid ONLY when pricier & cheaper share a hand-curated comparability
// group. Sharing an auto-category is NOT sufficient. Default-deny: ungrouped
// merchants are dropped before grouping.
describe('findMerchantNudges — comparability-group gating', () => {
    function buildN(merchant: string, amount: number, category: string, visits: number, startDay: number): MerchantTxn[] {
        return Array.from({ length: visits }, (_, i) =>
            makeTxn(merchant, amount, category, startDay + i, NOW),
        );
    }

    it('REGRESSION LOCK: gym "Vg Trading No 1 Lt" vs "Amazon Prime" (both auto "Subscriptions") => suppressed', () => {
        // The live bug: a gym and Amazon Prime shared the 'Subscriptions' bucket and
        // got paired into "switch to the cheaper gym to save £87/mo". Neither
        // normalizes to a curated brand with a group => both dropped => no nudge.
        const txns = [
            ...buildN('Vg Trading No 1 Lt', 35, 'Subscriptions', 5, 1),
            ...buildN('Amazon Prime', 9, 'Subscriptions', 5, 30),
        ];
        expect(findMerchantNudges(txns, { now: NOW })).toHaveLength(0);
    });

    it('CANONICAL VALID: Waitrose vs Aldi ("Groceries") => one supermarket-shop candidate', () => {
        const txns = [
            ...buildN('WAITROSE', 45, 'Groceries', 5, 1),
            ...buildN('ALDI', 22, 'Groceries', 5, 30),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges).toHaveLength(1);
        expect(nudges[0].pricier).toBe('Waitrose');
        expect(nudges[0].cheaper).toBe('Aldi');
        expect(nudges[0].category).toBe('supermarket');
    });

    it('CANONICAL VALID: same group across DIFFERENT auto-categories (Groceries + Food) still pairs', () => {
        // Waitrose under 'Food', Aldi under 'Groceries' — different auto-buckets,
        // same 'supermarket' comparability group => still one candidate.
        const txns = [
            ...buildN('WAITROSE', 45, 'Food', 5, 1),
            ...buildN('ALDI', 22, 'Groceries', 5, 30),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges).toHaveLength(1);
        expect(nudges[0].pricier).toBe('Waitrose');
        expect(nudges[0].cheaper).toBe('Aldi');
        expect(nudges[0].category).toBe('supermarket');
    });

    it('COFFEE VALID: Starbucks vs Costa ("Coffee") => one coffee-run candidate', () => {
        const txns = [
            ...buildN('STARBUCKS', 18, 'Coffee', 5, 1),
            ...buildN('COSTA', 10, 'Coffee', 5, 30),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges).toHaveLength(1);
        expect(nudges[0].pricier).toBe('Starbucks');
        expect(nudges[0].cheaper).toBe('Costa');
        expect(nudges[0].category).toBe('coffee');
    });

    it('FOOD DELIVERY VALID: Deliveroo vs Just Eat => one takeaway-delivery candidate', () => {
        const txns = [
            ...buildN('DELIVEROO', 32, 'Food', 4, 1),
            ...buildN('JUST EAT', 20, 'Food', 4, 30),
        ];
        const nudges = findMerchantNudges(txns, { now: NOW });
        expect(nudges).toHaveLength(1);
        expect(nudges[0].pricier).toBe('Deliveroo');
        expect(nudges[0].cheaper).toBe('Just Eat');
        expect(nudges[0].category).toBe('takeaway');
    });

    it('NO-GROUP suppression: Whole Foods Market vs Vue Cinema (shared "Shopping") => suppressed', () => {
        // Neither title-cases to a curated brand => both dropped => no group forms.
        const txns = [
            ...buildN('Whole Foods Market', 40, 'Shopping', 4, 1),
            ...buildN('Vue Cinema', 12, 'Shopping', 4, 30),
        ];
        expect(findMerchantNudges(txns, { now: NOW })).toHaveLength(0);
    });

    it('CROSS-GROUP suppression: Tesco vs Costa (both auto "Shopping") never pair', () => {
        // Both curated, but Tesco='supermarket' and Costa='coffee' are DIFFERENT
        // groups => they never form a 2-merchant group => suppressed. Proves the
        // auto-category is no longer the comparability key.
        const txns = [
            ...buildN('TESCO', 40, 'Shopping', 4, 1),
            ...buildN('COSTA', 8, 'Shopping', 4, 30),
        ];
        expect(findMerchantNudges(txns, { now: NOW })).toHaveLength(0);
    });

    it('RIDE-HAIL vs DELIVERY suppression: Uber (rides) vs Just Eat => suppressed', () => {
        // 'Uber' is canonical but intentionally NOT in any group (rides != delivery);
        // only 'Uber Eats' is in food_delivery. Uber row dropped => no pair.
        const txns = [
            ...buildN('UBER', 18, 'Transport', 4, 1),
            ...buildN('JUST EAT', 12, 'Food', 4, 30),
        ];
        expect(findMerchantNudges(txns, { now: NOW })).toHaveLength(0);
    });

    it('AMAZON suppression: Amazon vs Tesco => suppressed (Amazon has no group)', () => {
        // Amazon is in CANONICAL_MAP but deliberately has NO group (multi-category
        // marketplace), so the Amazon row is dropped regardless of the other merchant.
        const txns = [
            ...buildN('AMAZON', 55, 'Shopping', 4, 1),
            ...buildN('TESCO', 30, 'Shopping', 4, 30),
        ];
        expect(findMerchantNudges(txns, { now: NOW })).toHaveLength(0);
    });

    it('INTERNAL-TRANSFER pre-gate still wins before group lookup', () => {
        // 'Locked' vs 'Withdrawn From Saving' are excluded inside computeMerchantStats
        // by EXCLUDED_CATEGORIES + INTERNAL_NAME_RE, before any group lookup runs.
        const txns = [
            ...buildN('Locked', 34.59, 'Manual Stash', 4, 1),
            ...buildN('Withdrawn From Saving', 6.55, 'Manual Stash', 4, 30),
        ];
        expect(computeMerchantStats(txns, { now: NOW })).toHaveLength(0);
        expect(findMerchantNudges(txns, { now: NOW })).toHaveLength(0);
    });
});

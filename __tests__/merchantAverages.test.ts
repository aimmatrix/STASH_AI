import { computeMerchantAverages } from '../lib/merchantAverages';

const NOW = new Date('2026-07-21T12:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

describe('computeMerchantAverages', () => {
    it('aggregates a normal repeat merchant (visits, avg, total)', () => {
        const txs = [
            { merchant: 'Tesco', amount: -10, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Tesco', amount: -20, category: 'Food', created_at: daysAgo(2) },
            { merchant: 'Tesco', amount: -30, category: 'Food', created_at: daysAgo(3) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result).toEqual([
            { merchant: 'Tesco', visits: 3, avg_amount: 20, total: 60 },
        ]);
    });

    it('excludes transactions older than the window (windowing)', () => {
        const txs = [
            { merchant: 'Pret', amount: -5, category: 'Food', created_at: daysAgo(10) },
            { merchant: 'Pret', amount: -5, category: 'Food', created_at: daysAgo(20) },
            // Outside the default 90-day window — must not count toward Pret's visits.
            { merchant: 'Pret', amount: -5, category: 'Food', created_at: daysAgo(200) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result).toEqual([
            { merchant: 'Pret', visits: 2, avg_amount: 5, total: 10 },
        ]);
    });

    it('respects a custom sinceDays window', () => {
        const txs = [
            { merchant: 'Pret', amount: -5, category: 'Food', created_at: daysAgo(10) },
            { merchant: 'Pret', amount: -5, category: 'Food', created_at: daysAgo(40) },
        ];
        expect(computeMerchantAverages(txs, { now: NOW, sinceDays: 30 })).toEqual([]);
        expect(computeMerchantAverages(txs, { now: NOW, sinceDays: 60 })[0].visits).toBe(2);
    });

    it('drops merchants below minVisits (default 2 — a single visit never appears)', () => {
        const txs = [
            { merchant: 'One-off Cafe', amount: -8, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Regular Cafe', amount: -8, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Regular Cafe', amount: -8, category: 'Food', created_at: daysAgo(2) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result.map(r => r.merchant)).toEqual(['Regular Cafe']);
    });

    it('honors a custom minVisits threshold', () => {
        const txs = [
            { merchant: 'Costa', amount: -4, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Costa', amount: -4, category: 'Food', created_at: daysAgo(2) },
        ];
        expect(computeMerchantAverages(txs, { now: NOW, minVisits: 3 })).toEqual([]);
        expect(computeMerchantAverages(txs, { now: NOW, minVisits: 2 })).toHaveLength(1);
    });

    it('normalizes merchant casing and returns the most common display casing', () => {
        const txs = [
            { merchant: 'tesco', amount: -10, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'TESCO', amount: -10, category: 'Food', created_at: daysAgo(2) },
            { merchant: 'Tesco', amount: -10, category: 'Food', created_at: daysAgo(3) },
            { merchant: 'Tesco', amount: -10, category: 'Food', created_at: daysAgo(4) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result).toHaveLength(1);
        expect(result[0].merchant).toBe('Tesco'); // most common casing (2 of 4)
        expect(result[0].visits).toBe(4);
    });

    it('excludes non-expense rows (income, internal transfers, adjustments)', () => {
        const txs = [
            // Income — positive amount, not an expense.
            { merchant: 'Employer', amount: 2000, category: 'Salary', created_at: daysAgo(1) },
            { merchant: 'Employer', amount: 2000, category: 'Salary', created_at: daysAgo(30) },
            // Internal transfer categories.
            { merchant: 'Wallet', amount: -50, category: 'Manual Stash', created_at: daysAgo(1) },
            { merchant: 'Wallet', amount: -50, category: 'Manual Stash', created_at: daysAgo(2) },
            // Manual balance adjustment.
            { merchant: 'Balance Fix', amount: -20, category: 'Adjustment', created_at: daysAgo(1) },
            { merchant: 'Balance Fix', amount: -20, category: 'Adjustment', created_at: daysAgo(2) },
            // A genuine expense to prove the filter isn't dropping everything.
            { merchant: 'Nando\'s', amount: -15, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Nando\'s', amount: -15, category: 'Food', created_at: daysAgo(2) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result.map(r => r.merchant)).toEqual(["Nando's"]);
    });

    it('skips rows with an empty or null merchant', () => {
        const txs = [
            { merchant: null, amount: -10, category: 'Food', created_at: daysAgo(1) },
            { merchant: '', amount: -10, category: 'Food', created_at: daysAgo(1) },
            { merchant: '   ', amount: -10, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Greggs', amount: -3, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Greggs', amount: -3, category: 'Food', created_at: daysAgo(2) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result).toEqual([{ merchant: 'Greggs', visits: 2, avg_amount: 3, total: 6 }]);
    });

    it('rounds avg_amount and total to 2dp', () => {
        const txs = [
            { merchant: 'Coffee Co', amount: -3.333, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'Coffee Co', amount: -3.334, category: 'Food', created_at: daysAgo(2) },
            { merchant: 'Coffee Co', amount: -3.333, category: 'Food', created_at: daysAgo(3) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result[0].total).toBe(10);
        expect(result[0].avg_amount).toBe(3.33);
    });

    it('caps the result at max (default 8), keeping the highest-visit merchants', () => {
        const txs: { merchant: string; amount: number; category: string; created_at: string }[] = [];
        for (let m = 0; m < 10; m++) {
            const visits = 10 - m; // merchant0 has 10 visits, merchant9 has 1
            for (let v = 0; v < visits; v++) {
                txs.push({ merchant: `Merchant${m}`, amount: -1, category: 'Food', created_at: daysAgo(1) });
            }
        }
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result).toHaveLength(8);
        expect(result[0].merchant).toBe('Merchant0');
        expect(result[0].visits).toBe(10);
    });

    it('honors a custom max cap', () => {
        const txs = [
            { merchant: 'A', amount: -1, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'A', amount: -1, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'B', amount: -1, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'B', amount: -1, category: 'Food', created_at: daysAgo(1) },
        ];
        expect(computeMerchantAverages(txs, { now: NOW, max: 1 })).toHaveLength(1);
    });

    it('sorts by visits desc, then total desc as a tiebreaker', () => {
        const txs = [
            { merchant: 'LowSpend', amount: -1, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'LowSpend', amount: -1, category: 'Food', created_at: daysAgo(2) },
            { merchant: 'HighSpend', amount: -50, category: 'Food', created_at: daysAgo(1) },
            { merchant: 'HighSpend', amount: -50, category: 'Food', created_at: daysAgo(2) },
        ];
        const result = computeMerchantAverages(txs, { now: NOW });
        expect(result.map(r => r.merchant)).toEqual(['HighSpend', 'LowSpend']);
    });

    it('returns an empty array for no input', () => {
        expect(computeMerchantAverages([], { now: NOW })).toEqual([]);
    });
});

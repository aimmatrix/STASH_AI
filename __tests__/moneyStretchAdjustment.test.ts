import { suggestAdjustment } from '../lib/moneyStretch';
import type { RunwayTxn } from '../lib/runway';

const today = new Date(2026, 11, 1, 12);
const row = (daysAgo: number, amount: number, category: string, merchant = ''): RunwayTxn => ({
    amount: -amount,
    category,
    merchant,
    created_at: new Date(2026, 11, 1 - daysAgo, 12).toISOString(),
});
const takeaways = (n: number, amount = 14) => Array.from({ length: n }, (_, i) => row(3 + i * 6, amount, 'Food', 'Deliveroo'));

describe('suggestAdjustment', () => {
    it('one fewer £14 takeaway a week fully covers a £14 gap', () => {
        const s = suggestAdjustment(takeaways(4), 14, today, { currencyCode: 'GBP' });
        expect(s).toEqual({ category: 'Food', group: 'eating_out', typicalAmount: 14, perWeek: 1, covers: 'full', coveredAmount: 14 });
    });

    it('is honest when it only partly covers the gap', () => {
        const s = suggestAdjustment(takeaways(4), 20, today, { currencyCode: 'GBP' });
        expect(s).toMatchObject({ covers: 'partial', coveredAmount: 14 });
    });

    it('drops a saving that is noise against the gap', () => {
        expect(suggestAdjustment(takeaways(4), 100, today)).toBeNull(); // 14 < 25% of 100
    });

    it('sizes the saving by how often they buy: 3 in 28 days is 0.75 a week', () => {
        const s = suggestAdjustment(takeaways(3, 20), 15, today, { currencyCode: 'GBP' });
        expect(s).toMatchObject({ perWeek: 0.75, covers: 'full', coveredAmount: 15, typicalAmount: 20 });
        const partial = suggestAdjustment(takeaways(3, 20), 30, today, { currencyCode: 'GBP' });
        expect(partial).toMatchObject({ covers: 'partial', coveredAmount: 15 });
    });

    it('uses the median, not the mean, as the typical purchase', () => {
        const rows = [row(2, 10, 'Entertainment'), row(8, 10, 'Entertainment'), row(15, 10, 'Entertainment'), row(20, 100, 'Entertainment')];
        expect(suggestAdjustment(rows, 5, today)?.typicalAmount).toBe(10);
    });

    it('never suggests groceries, bill-like or essentials categories', () => {
        const groceries = Array.from({ length: 8 }, (_, i) => row(2 + i * 3, 40, 'Food', 'Tesco'));
        const bills = Array.from({ length: 8 }, (_, i) => row(2 + i * 3, 40, 'Bills', 'Octopus'));
        const subs = Array.from({ length: 8 }, (_, i) => row(2 + i * 3, 10, 'Subscriptions', 'Netflix'));
        const transport = Array.from({ length: 8 }, (_, i) => row(2 + i * 3, 10, 'Transport', 'TfL'));
        const health = Array.from({ length: 8 }, (_, i) => row(2 + i * 3, 10, 'Health', 'Boots'));
        expect(suggestAdjustment([...groceries, ...bills, ...subs, ...transport, ...health], 10, today)).toBeNull();
    });

    it('needs at least 3 purchases and only looks at the last 28 complete days', () => {
        expect(suggestAdjustment(takeaways(2), 5, today)).toBeNull();
        const old = Array.from({ length: 6 }, (_, i) => row(30 + i, 14, 'Food', 'Deliveroo'));
        const todayOnly = [row(0, 14, 'Food', 'Deliveroo'), row(0, 14, 'Food', 'Deliveroo'), row(0, 14, 'Food', 'Deliveroo')];
        expect(suggestAdjustment([...old, ...todayOnly], 5, today)).toBeNull();
    });

    it('prefers a full cover over a partial one', () => {
        const rows = [...takeaways(4, 5), ...Array.from({ length: 4 }, (_, i) => row(2 + i * 6, 30, 'Shopping', 'ASOS'))];
        expect(suggestAdjustment(rows, 20, today)).toMatchObject({ category: 'Shopping', covers: 'full', coveredAmount: 20 });
    });

    it('returns null for no gap, and excludes transfers and foreign linked rows', () => {
        expect(suggestAdjustment(takeaways(4), 0, today)).toBeNull();
        expect(suggestAdjustment(takeaways(4), NaN, today)).toBeNull();
        const foreign = takeaways(4).map((r) => ({ ...r, bank_account_id: 'b', currency_code: 'EUR' }));
        expect(suggestAdjustment(foreign, 10, today, { currencyCode: 'GBP' })).toBeNull();
    });

    it('works in minor units for a 3-decimal currency (KWD)', () => {
        const rows = [row(2, 3.3336, 'Entertainment'), row(9, 3.3336, 'Entertainment'), row(16, 3.3336, 'Entertainment'), row(23, 3.3336, 'Entertainment')];
        const s = suggestAdjustment(rows, 1, today, { currencyCode: 'KWD', minorUnitFactor: 1000 });
        expect(s).toMatchObject({ covers: 'full', coveredAmount: 1, typicalAmount: 3.334 });
    });
});

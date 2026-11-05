import { observedDailyPace, type PaceTransaction } from '../lib/moneyStretch';

const today = new Date(2026, 10, 15, 12, 0);

function tx(offset: number, amount: number, extra: Partial<PaceTransaction> = {}): PaceTransaction {
    return {
        amount: -Math.abs(amount),
        category: 'Food',
        created_at: new Date(2026, 10, 15 + offset, 12, 0).toISOString(),
        ...extra,
    };
}
const everyDay = (amount: number, from = -14, to = -1) =>
    Array.from({ length: to - from + 1 }, (_, i) => tx(from + i, amount));

describe('observedDailyPace', () => {
    it('averages every covered day including zero-spend days', () => {
        // Logged on alternate days (14 on -14,-12,...,-2); the single quiet days between are frugal days, not gaps.
        const rows = [-14, -12, -10, -8, -6, -4, -2].map((o) => tx(o, 14));
        const pace = observedDailyPace(rows, today, { currencyCode: 'GBP' });
        expect(pace.known).toBe(true);
        if (!pace.known) return;
        expect(pace.coveredDays).toBe(14);
        expect(pace.totalSpent).toBe(98);
        expect(pace.perDay).toBe(7); // NOT 14: zero days are in the average
    });

    it('is unknown with fewer than 7 consecutive covered days', () => {
        const pace = observedDailyPace([tx(-3, 10), tx(-2, 10), tx(-1, 10)], today, { currencyCode: 'GBP' });
        expect(pace).toMatchObject({ known: false, reason: 'not_enough_coverage' });
    });

    it('is unknown with no spending at all', () => {
        expect(observedDailyPace([], today, { currencyCode: 'GBP' })).toMatchObject({ known: false, reason: 'no_spending_logged' });
        expect(observedDailyPace(null, today)).toMatchObject({ known: false });
    });

    it('a trailing quiet run of 3+ days is unlogged, not frugal', () => {
        const rows = everyDay(10, -14, -5); // quiet -4..-1
        const pace = observedDailyPace(rows, today, { currencyCode: 'GBP' });
        expect(pace.known).toBe(true);
        if (!pace.known) return;
        expect(pace.coveredDays).toBe(10);
        expect(pace.perDay).toBe(10);
    });

    it('exactly 7 consecutive covered days is enough; 6 is not', () => {
        expect(observedDailyPace(everyDay(5, -7, -1), today, { currencyCode: 'GBP' }).known).toBe(true);
        expect(observedDailyPace(everyDay(5, -6, -1), today, { currencyCode: 'GBP' }).known).toBe(false);
    });

    it('excludes today and anything older than the 14-day window', () => {
        const rows = [...everyDay(10), tx(0, 500), tx(-15, 500)];
        const pace = observedDailyPace(rows, today, { currencyCode: 'GBP' });
        expect(pace.known && pace.perDay).toBe(10);
    });

    it('ignores transfers, income, excluded, bill-like, adjustments and foreign linked rows', () => {
        const noise: PaceTransaction[] = [
            tx(-3, 99, { category: 'Goal' }),
            tx(-3, 99, { category: 'Manual Stash' }),
            tx(-3, 99, { category: 'Adjustment' }),
            tx(-3, 99, { exclude_from_budget: true }),
            tx(-3, 99, { category: 'Housing' }),
            tx(-3, 99, { category: 'Bills' }),
            tx(-3, 99, { category: 'Subscriptions' }),
            tx(-3, 99, { description: 'Netflix – auto-billed subscription' }),
            tx(-3, 99, { bank_account_id: 'b1', currency_code: 'EUR' }),
            { amount: 2000, category: 'Income', created_at: new Date(2026, 10, 12, 12).toISOString() },
        ];
        const pace = observedDailyPace([...everyDay(10), ...noise], today, { currencyCode: 'GBP' });
        expect(pace.known && pace.perDay).toBe(10);
    });

    it('bill-like rows alone do not count as logging', () => {
        const rows = Array.from({ length: 14 }, (_, i) => tx(-14 + i, 50, { category: 'Housing' }));
        expect(observedDailyPace(rows, today, { currencyCode: 'GBP' }).known).toBe(false);
    });

    it('a refund reduces that day but never below zero', () => {
        const rows = [...everyDay(10), { ...tx(-3, 15), amount: 15 }];
        // day -3: spend 10 - refund 15 => 0, not -5
        const pace = observedDailyPace(rows, today, { currencyCode: 'GBP' });
        expect(pace.known).toBe(true);
        if (!pace.known) return;
        expect(pace.totalSpent).toBe(130);
        expect(pace.perDay).toBe(9.29);
    });

    it('a positive row in Other/Income is income, not a refund', () => {
        const rows = [...everyDay(10), { amount: 15, category: 'Other', created_at: new Date(2026, 10, 12, 12).toISOString() }];
        const pace = observedDailyPace(rows, today, { currencyCode: 'GBP' });
        expect(pace.known && pace.totalSpent).toBe(140);
    });
});

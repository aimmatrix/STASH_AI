/**
 * The freshness line: balance date and spending date, separately, never implying the
 * records are complete (brief §11, §12D).
 */
import { freshnessDays, isUserLoggedSpend, spendDayKeys } from '../lib/catchUpFreshness';

const row = (over: Partial<Parameters<typeof isUserLoggedSpend>[0]> = {}) => ({
    amount: -5, type: 'expense', description: 'Coffee', created_at: '2026-11-02T10:00:00', ...over,
});

describe('which rows count as logged spending', () => {
    it('counts a real expense', () => expect(isUserLoggedSpend(row())).toBe(true));
    it.each([
        ['income', { amount: 5, type: 'income' }],
        ['a balance check-in (a transfer)', { type: 'transfer' }],
        ['our own biller', { description: 'Netflix – auto-billed subscription' }],
        ['an account opening line', { description: 'Starting Balance' }],
    ])('does not count %s', (_n, over) => expect(isUserLoggedSpend(row(over))).toBe(false));
});

describe('the two dates', () => {
    const spend = spendDayKeys([row({ created_at: '2026-11-01T09:00:00' }), row({ created_at: '2026-11-02T18:00:00' })]);

    it('shows the balance date and the spending date separately', () => {
        expect(freshnessDays({ balanceAt: '2026-10-30T08:00:00', spendDays: spend, noSpendDays: [], todayKey: '2026-11-04' }))
            .toEqual({ balanceDay: '2026-10-30', spendDay: '2026-11-02' });
    });

    it('a no-spend declaration moves the spending date, never the balance date', () => {
        expect(freshnessDays({ balanceAt: '2026-10-30T08:00:00', spendDays: spend, noSpendDays: ['2026-11-04'], todayKey: '2026-11-04' }))
            .toEqual({ balanceDay: '2026-10-30', spendDay: '2026-11-04' });
    });

    it('a balance never checked leaves that part out; nothing at all leaves no line', () => {
        expect(freshnessDays({ balanceAt: null, spendDays: spend, noSpendDays: [], todayKey: '2026-11-04' }).balanceDay).toBeNull();
        expect(freshnessDays({ balanceAt: null, spendDays: [], noSpendDays: [], todayKey: '2026-11-04' })).toEqual({ balanceDay: null, spendDay: null });
    });

    it('uses the transaction day, so an upload of old history does not make today look current', () => {
        // Statement rows dated October, added today: the spending date is October's, not today's.
        const old = spendDayKeys([row({ created_at: '2026-10-12T12:00:00' })]);
        expect(freshnessDays({ balanceAt: null, spendDays: old, noSpendDays: [], todayKey: '2026-11-04' }).spendDay).toBe('2026-10-12');
    });

    it('a future date is not "logged to"', () => {
        expect(freshnessDays({ balanceAt: null, spendDays: ['2026-11-09'], noSpendDays: [], todayKey: '2026-11-04' }).spendDay).toBeNull();
    });
});

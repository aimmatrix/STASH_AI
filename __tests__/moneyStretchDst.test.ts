// UK clocks go back on Sunday 25 Oct 2026 (a 25-hour day). Subtracting local midnights and
// dividing by 86 400 000 misreads spans across it; every Money Stretch day count must not.
process.env.TZ = 'Europe/London';

import {
    assessBudgetPace,
    assessCashRisk,
    buildStretchPreview,
    observedDailyPace,
    suggestAdjustment,
    type PaceTransaction,
} from '../lib/moneyStretch';

describe('Money Stretch across the 25 Oct 2026 clock change (Europe/London)', () => {
    it('the test environment is really London with a 25-hour day on 25 Oct', () => {
        expect(new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime()).toBe(25 * 3600 * 1000);
    });

    it('covers exactly 14 days from 20 Oct to 3 Nov (ms/86400000 + ceil would say 15)', () => {
        const today = new Date(2026, 9, 20, 12);
        const arrives = new Date(2026, 10, 3);
        const startOfToday = new Date(2026, 9, 20).getTime();
        expect(Math.ceil((arrives.getTime() - startOfToday) / 86_400_000)).toBe(15); // the trap
        const p = buildStretchPreview({ cash: 140, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: arrives, currencyCode: 'GBP' });
        expect(p.kind).toBe('plan');
        if (p.kind !== 'plan') return;
        expect(p.days).toBe(14);
        expect(p.perDay).toBe(10);
        expect(p.lastCoveredDayKey).toBe('2026-11-02');
    });

    it('run-out dates land on local midnights across the change', () => {
        const today = new Date(2026, 9, 22, 12);
        const preview = buildStretchPreview({ cash: 140, billsBeforeEnd: 0, keptAside: 0, today, moneyArrives: '2026-11-05', currencyCode: 'GBP' });
        const r = assessCashRisk({
            preview,
            pace: { known: true, perDay: 20, perDayMinor: 2000, coveredDays: 14, windowDays: 14, longestCoveredRun: 14, totalSpent: 280 },
            cashFresh: true, today, moneyArrives: '2026-11-05', bills: [],
        });
        expect(r.kind).toBe('at_risk');
        if (r.kind !== 'at_risk') return;
        // 140 / 20 = 7 days: 22..28 Oct covered, out on 29 Oct (offset 7, past the clock change)
        expect(r.runOutDateKey).toBe('2026-10-29');
        expect(r.runOutDate.getHours()).toBe(0);
        expect(r.daysShort).toBe(7); // 29 Oct .. 4 Nov
    });

    it('the 14-day pace window spans the change and still averages 14 covered days', () => {
        const today = new Date(2026, 10, 2, 12);
        const rows: PaceTransaction[] = Array.from({ length: 14 }, (_, i) => ({
            amount: -10, category: 'Food',
            // 00:30 local: on 25 Oct that is 00:30 BST = 23:30 UTC the day before
            created_at: new Date(2026, 9, 19 + i, 0, 30).toISOString(),
        }));
        const pace = observedDailyPace(rows, today, { currencyCode: 'GBP' });
        expect(pace.known).toBe(true);
        if (!pace.known) return;
        expect(pace.coveredDays).toBe(14);
        expect(pace.perDay).toBe(10);
    });

    it('the budget week containing 25 Oct counts days by calendar', () => {
        const thu = assessBudgetPace([{ category: 'Food', weeklyLimit: 50, weeklySpent: 45 }], new Date(2026, 9, 22, 12));
        expect(thu.top).toMatchObject({ daysLeft: 3 });
        const sat = assessBudgetPace([{ category: 'Food', weeklyLimit: 50, weeklySpent: 45 }], new Date(2026, 9, 24, 12));
        expect(sat.top).toBeNull(); // 1 day left
        const sun = assessBudgetPace([{ category: 'Food', weeklyLimit: 50, weeklySpent: 55 }], new Date(2026, 9, 25, 12));
        expect(sun.top).toBeNull(); // week's last day
    });

    it('the 28-day adjustment window is calendar days across the change', () => {
        const today = new Date(2026, 10, 22, 12);
        // 28 complete days before 22 Nov starts on 25 Oct (inclusive).
        const at = (m: number, d: number): PaceTransaction => ({ amount: -14, category: 'Food', merchant: 'Deliveroo', created_at: new Date(2026, m, d, 12).toISOString() });
        const inWindow = suggestAdjustment([at(9, 25), at(10, 1), at(10, 8)], 5, today);
        const outside = suggestAdjustment([at(9, 24), at(10, 1), at(10, 8)], 5, today);
        expect(inWindow).not.toBeNull();
        expect(outside).toBeNull();
    });
});

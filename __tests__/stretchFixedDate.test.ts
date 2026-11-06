/**
 * Money Stretch Phase A: a stretch allowance counts DOWN to the date the next
 * money arrives (profile.next_payday) instead of dividing by a horizon measured
 * from today every day. Jest runs in UTC, so the time zone is set in-file to one
 * that has a clock change inside the window.
 */
process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import { resolveStretchEnd, stretchDateKey } from '../lib/stretchHorizon';

const profile = (over: Partial<SafeToSpendProfile> = {}): SafeToSpendProfile => ({
    pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30, ...over,
});

const derive = (
    p: SafeToSpendProfile,
    cash: number,
    now: Date,
    extra: { transactions?: SafeToSpendTxn[]; subscriptions?: any[]; keptAside?: number } = {},
) => deriveSafeToSpend({
    profile: p,
    transactions: extra.transactions ?? [],
    totalLocked: 0,
    walletBalance: cash,
    liquidCash: cash,
    homeCurrency: 'GBP',
    now,
    subscriptions: extra.subscriptions,
    ...(extra.keptAside != null ? { keptAside: extra.keptAside } : {}),
} as any);

describe('resolveStretchEnd', () => {
    const now = new Date(2026, 10, 5, 15, 30, 0);

    it('counts the days from today up to (not including) the day the money arrives', () => {
        const r = resolveStretchEnd({ next_payday: '2026-11-19' }, now);
        expect(r.source).toBe('next_payday');
        expect(r.needsDate).toBe(false);
        expect(r.daysLeft).toBe(14);
        expect(r.endDate && stretchDateKey(r.endDate)).toBe('2026-11-19');
    });

    it('tomorrow is one day left', () => {
        expect(resolveStretchEnd({ next_payday: '2026-11-06' }, now).daysLeft).toBe(1);
    });

    it.each([
        ['missing', null],
        ['undefined', undefined],
        ['today', '2026-11-05'],
        ['past', '2026-11-01'],
        ['garbage', 'soon'],
        ['impossible date', '2026-02-30'],
    ])('falls back to the legacy horizon and asks for a date when next_payday is %s', (_label, value) => {
        const r = resolveStretchEnd({ next_payday: value as any, stretch_horizon_days: 21 }, now);
        expect(r).toEqual({ endDate: null, daysLeft: 21, source: 'legacy_horizon', needsDate: true });
    });

    it('defaults the legacy horizon to 30 when none is saved', () => {
        expect(resolveStretchEnd({ next_payday: null }, now).daysLeft).toBe(30);
        expect(resolveStretchEnd({ next_payday: null, stretch_horizon_days: 0 }, now).daysLeft).toBe(30);
        expect(resolveStretchEnd(null, now).daysLeft).toBe(30);
    });

    it('never mutates the profile or rolls a past date forward', () => {
        const p = { next_payday: '2026-11-01', stretch_horizon_days: 30 };
        resolveStretchEnd(p, now);
        expect(p).toEqual({ next_payday: '2026-11-01', stretch_horizon_days: 30 });
    });

    it('is exact across the UK autumn clock change (25-hour day)', () => {
        // 20 Oct to 3 Nov crosses 25 Oct; elapsed ms / 86400000 would ceil to 15.
        const r = resolveStretchEnd({ next_payday: '2026-11-03' }, new Date(2026, 9, 20, 9, 0, 0));
        expect(r.daysLeft).toBe(14);
        expect(resolveStretchEnd({ next_payday: '2026-11-03' }, new Date(2026, 9, 20, 23, 59, 0)).daysLeft).toBe(14);
    });

    it('is exact across the spring clock change too', () => {
        const r = resolveStretchEnd({ next_payday: '2027-04-05' }, new Date(2027, 2, 20, 0, 5, 0));
        expect(r.daysLeft).toBe(16);
    });

    it('accepts a timestamptz midnight like the profile column can hold', () => {
        const r = resolveStretchEnd({ next_payday: '2026-11-19T00:00:00+00:00' }, now);
        expect(r.daysLeft).toBe(14);
    });
});

describe('deriveSafeToSpend: stretch counts down to a fixed date', () => {
    const start = new Date(2026, 9, 20, 12, 0, 0); // 20 Oct 2026, London (BST)
    const p = profile({ next_payday: '2026-11-03' }); // 14 days, across the 25 Oct clock change

    it('£140 with 14 days to go is £10 a day', () => {
        const r = derive(p, 140, start);
        expect(r.isStretchMode).toBe(true);
        expect(r.stretchHorizonDays).toBe(14);
        expect(r.stretchEndDate).toBe('2026-11-03');
        expect(r.stretchNeedsDate).toBe(false);
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        expect(r.safeToSpend).toBeCloseTo(10, 6);
    });

    it('spending exactly the allowance every day keeps it at £10 for all 14 days', () => {
        let cash = 140;
        for (let i = 0; i < 14; i += 1) {
            const day = new Date(2026, 9, 20 + i, 12, 0, 0);
            const r = derive(p, cash, day);
            expect(r.stretchHorizonDays).toBe(14 - i);
            expect(Math.abs(r.dailyAllowance - 10)).toBeLessThanOrEqual(0.01);
            // Spend exactly the allowance today (a manual expense already out of the wallet).
            const spent = Math.round(r.dailyAllowance * 100) / 100;
            cash = Math.round((cash - spent) * 100) / 100;
            const after = derive(p, cash, day, {
                transactions: [{ amount: -spent, category: 'Food', created_at: new Date(2026, 9, 20 + i, 9, 0, 0).toISOString() }],
            });
            expect(Math.abs(after.dailyAllowance - 10)).toBeLessThanOrEqual(0.01);
            expect(after.safeToSpend).toBeLessThanOrEqual(0.01);
            // With nothing spent beyond today's allowance, tomorrow's figure is the same £10.
            if (i < 13) expect(Math.abs((after.projectedTomorrowAllowance ?? NaN) - 10)).toBeLessThanOrEqual(0.01);
        }
        expect(cash).toBeCloseTo(0, 1);
    });

    it('spending £4 today leaves £6 of today, and the allowance itself stays £10', () => {
        const r = derive(p, 136, start, {
            transactions: [{ amount: -4, category: 'Food', created_at: new Date(2026, 9, 20, 9, 0, 0).toISOString() }],
        });
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        expect(r.safeToSpend).toBeCloseTo(6, 6);
        // Underspending raises tomorrow: 136 over the 13 days that remain.
        expect(r.projectedTomorrowAllowance).toBeCloseTo(136 / 13, 6);
    });

    it('the old rolling horizon decayed; the fixed date does not (day 7 of 14)', () => {
        const day7 = new Date(2026, 9, 27, 12, 0, 0);
        const r = derive(p, 70, day7); // £10 a day for 7 days has been spent
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        // The legacy path (no date) on the same cash would be 70 / 30.
        const legacy = derive(profile({ next_payday: null }), 70, day7);
        expect(legacy.dailyAllowance).toBeCloseTo(70 / 30, 6);
    });

    it('reserves a bill due before the money arrives', () => {
        const subs = [{ amount: 28, cycle: 'monthly', billing_day: 30, next_billing_date: '2026-10-30' }];
        const r = derive(p, 168, start, { subscriptions: subs });
        expect(r.upcomingBillsReserve).toBeCloseTo(28, 6);
        expect(r.dailyAllowance).toBeCloseTo((168 - 28) / 14, 6);
    });

    it('does not reserve a bill due ON the day the money arrives', () => {
        const subs = [{ amount: 28, cycle: 'monthly', billing_day: 3, next_billing_date: '2026-11-03' }];
        const r = derive(p, 140, start, { subscriptions: subs });
        expect(r.upcomingBillsReserve).toBe(0);
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
    });

    it('takes kept-aside money off before dividing', () => {
        const r = derive(p, 150, start, { keptAside: 10 });
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
    });

    it('still honours the monthly budget ceiling', () => {
        const r = derive(profile({ next_payday: '2026-11-03', monthly_budget: 300 }), 1400, start);
        expect(r.dailyAllowance).toBeCloseTo((300 * 12) / 365, 6);
        expect(r.limitingConstraint).toBe('budget');
    });

    it('the day before the money arrives: one day left, no tomorrow to project', () => {
        const eve = new Date(2026, 10, 2, 12, 0, 0);
        const r = derive(p, 10, eve);
        expect(r.stretchHorizonDays).toBe(1);
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        expect(r.projectedTomorrowAllowance).toBeNull();
    });

    it('missing or past next_payday: legacy horizon, asks for a date', () => {
        for (const next_payday of [null, '2026-10-01']) {
            const r = derive(profile({ next_payday, stretch_horizon_days: 28 }), 280, start);
            expect(r.stretchNeedsDate).toBe(true);
            expect(r.stretchEndDate).toBeNull();
            expect(r.stretchHorizonDays).toBe(28);
            expect(r.dailyAllowance).toBeCloseTo(10, 6);
        }
    });

    it('the weekly figure never reaches past the day the money arrives', () => {
        // Mon 2 Nov: 2 days left in the stretch but 7 left in the week.
        const mon = new Date(2026, 10, 2, 12, 0, 0);
        const r = derive(profile({ next_payday: '2026-11-04' }), 20, mon);
        expect(r.dailyAllowance).toBeCloseTo(10, 6);
        expect(r.weekly?.daysLeft).toBe(2);
        expect(r.weekly?.left).toBeCloseTo(20, 6);
    });

    it('is not stretch mode for a user with a monthly estimate (fields stay neutral)', () => {
        const r = derive({ pay_frequency: 'monthly', monthly_income: 2000, monthly_budget: 1000, pay_day: 28, next_payday: '2026-10-28' }, 500, start);
        expect(r.isStretchMode).toBe(false);
        expect(r.stretchEndDate).toBeNull();
        expect(r.stretchNeedsDate).toBe(false);
    });
});

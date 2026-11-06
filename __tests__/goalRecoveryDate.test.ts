/**
 * lib/goalCoach/recoveryDate: the suggested date for a goal whose date passed.
 *
 * A date is only suggested from evidence: an agreed plan, or a documented
 * recent-pace window (3+ distinct saving days, 28+ days apart, last 90 days).
 * Anything thinner is 'none', and a suggestion is always after today.
 *
 * The zone is set before anything is imported so the DST cases are real: the UK
 * clocks went back on Sunday 25 October 2026, making that local day 25 hours.
 */
process.env.TZ = 'Europe/London';

import { dayKeyFromNumber, dayNumberFromKey } from '../utils/calendarDays';
import {
    MAX_SUGGESTED_HORIZON_DAYS,
    suggestRecoveryDate,
    type RecoveryContribution,
    type RecoveryInput,
} from '../lib/goalCoach/recoveryDate';

const TODAY = '2026-11-05';
const goal = { target: 1000, saved: 400, currency: 'GBP' }; // £600 left

/** A contribution on a local calendar day (timestamptz as the DB returns it). */
const on = (key: string, amount = 50, extra: Partial<RecoveryContribution> = {}): RecoveryContribution => ({
    amount,
    createdAt: `${key}T10:00:00+00:00`,
    ...extra,
});

const run = (over: Partial<RecoveryInput>) => suggestRecoveryDate({ goal, todayKey: TODAY, ...over });
const daysFromToday = (key: string) => (dayNumberFromKey(key) as number) - (dayNumberFromKey(TODAY) as number);

describe('the test zone', () => {
    it('has the 25-hour clock-change day this file depends on', () => {
        expect(new Date(2026, 9, 26).getTime() - new Date(2026, 9, 25).getTime()).toBe(25 * 3600 * 1000);
    });
});

describe('plan basis', () => {
    it('weekly: £600 at £60 a week is ten payments from the next due date', () => {
        // Due Fridays; first due 2026-10-16, so the next on/after today is Fri 6 Nov.
        const r = run({ plan: { amount: 60, cadence: 'weekly', firstDueDate: '2026-10-16' } });
        expect(r).toEqual({ basis: 'plan', dateKey: '2027-01-08', amount: 60, cadence: 'weekly' });
        // 6 Nov + 9 weeks
        expect(dayKeyFromNumber((dayNumberFromKey('2026-11-06') as number) + 63)).toBe('2027-01-08');
    });

    it('weekly: a payment due today counts, so the next one is today', () => {
        const r = run({ plan: { amount: 60, cadence: 'weekly', firstDueDate: '2026-10-29' } }); // due 5 Nov
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2027-01-07' }); // 5 Nov + 9 weeks
    });

    it('fortnightly: £600 at £100 is six payments', () => {
        const r = run({ plan: { amount: 100, cadence: 'fortnightly', firstDueDate: '2026-11-12' } });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2027-01-21', cadence: 'fortnightly' }); // 12 Nov + 10 weeks
    });

    it('monthly: stays on the same day of the month and clamps to a short month', () => {
        // £600 at £100 a month from 31 Aug: 30 Nov is the next due, then Dec 31, Jan 31, Feb 28, Mar 31, Apr 30.
        const r = run({ plan: { amount: 100, cadence: 'monthly', firstDueDate: '2026-08-31' } });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2027-04-30', cadence: 'monthly' });
    });

    it('a smaller final payment still lands on its own date (not a raised amount)', () => {
        // £600 at £250: 250 + 250 + 100 = three payments.
        const r = run({ plan: { amount: 250, cadence: 'weekly', firstDueDate: '2026-11-10' } });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2026-11-24', amount: 250 });
    });

    it('when the last payment would be today, the date is the next scheduled day (never today)', () => {
        const r = run({
            goal: { target: 1000, saved: 950, currency: 'GBP' },
            plan: { amount: 100, cadence: 'weekly', firstDueDate: TODAY },
        });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2026-11-12' });
    });

    it('prefers the plan over a recent pace', () => {
        const history = [on('2026-09-10'), on('2026-09-25'), on('2026-10-12'), on('2026-10-30')];
        const r = run({
            plan: { amount: 60, cadence: 'weekly', firstDueDate: '2026-10-15' },
            contributions: history,
        });
        expect(r.basis).toBe('plan');
    });

    it('a "when paid" plan has no schedule: it does not claim one', () => {
        expect(run({ plan: { amount: 60, cadence: 'when_paid', firstDueDate: null } })).toEqual({ basis: 'none', dateKey: null });
    });

    it('a "when paid" plan falls back to a documented pace when there is one', () => {
        const history = [on('2026-09-10'), on('2026-09-25'), on('2026-10-12'), on('2026-10-30')];
        const r = run({ plan: { amount: 60, cadence: 'when_paid', firstDueDate: null }, contributions: history });
        expect(r.basis).toBe('recent_pace');
    });

    it('a zero-amount plan is not a plan', () => {
        expect(run({ plan: { amount: 0, cadence: 'weekly', firstDueDate: '2026-11-10' } }).basis).toBe('none');
    });

    it('an unreadable first due date is not a plan', () => {
        expect(run({ plan: { amount: 60, cadence: 'weekly', firstDueDate: '2026-02-30' } }).basis).toBe('none');
    });

    it('is exact in minor units (no 5.9999 payments)', () => {
        const r = run({
            goal: { target: 360.1, saved: 0.1, currency: 'GBP' },
            plan: { amount: 60, cadence: 'weekly', firstDueDate: '2026-11-10' },
        });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2026-12-15' }); // six payments from 10 Nov
    });
});

describe('recent pace evidence window', () => {
    // Three saving days 28 days apart, all inside the last 90 days.
    const window3 = [on('2026-09-20'), on('2026-10-04'), on('2026-10-18')];

    it('three distinct days spanning 28 days: pace = net total over the window to today', () => {
        // First day 2026-09-20 .. today 2026-11-05 inclusive = 47 days. £150 / 47 days.
        // £600 left => ceil(600 * 47 / 150) = 188 days from today.
        const r = run({ contributions: window3 });
        expect(r).toMatchObject({ basis: 'recent_pace', windowDays: 47, savingDays: 3 });
        expect(daysFromToday((r as { dateKey: string }).dateKey)).toBe(188);
    });

    it('two contributions are not a pace', () => {
        expect(run({ contributions: [on('2026-09-20'), on('2026-10-18')] })).toEqual({ basis: 'none', dateKey: null });
    });

    it('a single large deposit is not a pace', () => {
        expect(run({ contributions: [on('2026-10-18', 900)] }).basis).toBe('none');
    });

    it('same-day duplicates count as one day', () => {
        const dupes = [on('2026-09-20'), on('2026-09-20'), on('2026-09-20'), on('2026-10-18')];
        expect(run({ contributions: dupes }).basis).toBe('none');
    });

    it('same-day duplicates still add to the amount once the evidence is met', () => {
        const r = run({ contributions: [...window3, on('2026-10-18', 50)] });
        // £200 over 47 days => ceil(600 * 47 / 200) = 141 days.
        expect(daysFromToday((r as { dateKey: string }).dateKey)).toBe(141);
    });

    it('a 27-day span is not enough; 28 is', () => {
        const short = [on('2026-09-20'), on('2026-10-01'), on('2026-10-17')]; // 27 days
        expect(run({ contributions: short }).basis).toBe('none');
        const exact = [on('2026-09-20'), on('2026-10-01'), on('2026-10-18')]; // 28 days
        expect(run({ contributions: exact }).basis).toBe('recent_pace');
    });

    it('only the last 90 days count', () => {
        // 2026-08-07 is exactly 90 days before today: in. One day earlier: out.
        const inside = [on('2026-08-07'), on('2026-09-10'), on('2026-10-20')];
        expect(run({ contributions: inside }).basis).toBe('recent_pace');
        const outside = [on('2026-08-06'), on('2026-09-10'), on('2026-10-20')];
        expect(run({ contributions: outside }).basis).toBe('none');
    });

    it('contributions dated after today are ignored', () => {
        expect(run({ contributions: [on('2026-09-20'), on('2026-10-18'), on('2026-11-20')] }).basis).toBe('none');
    });

    it('a fully withdrawn contribution never counts', () => {
        const withdrawn = [on('2026-09-20'), on('2026-10-04', 50, { fullyWithdrawnAt: '2026-10-05T09:00:00Z' }), on('2026-10-18')];
        expect(run({ contributions: withdrawn }).basis).toBe('none');
    });

    it('a partly withdrawn contribution counts for what is left of it', () => {
        const partly = [on('2026-09-20'), on('2026-10-04', 50, { withdrawnAmount: 30 }), on('2026-10-18')];
        // 50 + 20 + 50 = £120 over 47 days => ceil(600 * 47 / 120) = 235.
        expect(daysFromToday((run({ contributions: partly }) as { dateKey: string }).dateKey)).toBe(235);
    });

    it('a contribution that is entirely withdrawn by amount is dropped', () => {
        const gone = [on('2026-09-20'), on('2026-10-04', 50, { withdrawnAmount: 50 }), on('2026-10-18')];
        expect(run({ contributions: gone }).basis).toBe('none');
    });

    it('unknown history (null) and empty history give none', () => {
        expect(run({ contributions: null }).basis).toBe('none');
        expect(run({ contributions: [] }).basis).toBe('none');
        expect(run({}).basis).toBe('none');
    });

    it('reads a contribution as its LOCAL day, not its UTC day', () => {
        // 2026-10-24T23:30Z is 00:30 BST on the 25th; it must count on the 25th, not the 24th.
        const around = [
            { amount: 50, createdAt: '2026-09-20T12:00:00Z' },
            { amount: 50, createdAt: '2026-10-24T23:30:00Z' }, // 25 Oct local (BST)
            { amount: 50, createdAt: '2026-10-25T23:30:00Z' }, // 25 Oct local (GMT, after the change): same day
        ];
        const r = run({ contributions: around });
        // 20 Sep and 25 Oct (x2, the same local day) = 2 days. Read as UTC they would be
        // 24 and 25 Oct: three days, 35 days wide, and a pace would be claimed.
        expect(r.basis).toBe('none');
    });

    it('window arithmetic is exact across the 25 Oct clock change', () => {
        // 18 Oct -> 5 Nov spans the change; a ms/86400000 count would be off by a day.
        const r = run({ contributions: [on('2026-09-20'), on('2026-10-04'), on('2026-10-18')] });
        expect((r as { windowDays: number }).windowDays).toBe(47);
    });
});

describe('guards', () => {
    it('never suggests today or a past day', () => {
        const cases: RecoveryInput[] = [
            { goal, todayKey: TODAY, plan: { amount: 5000, cadence: 'weekly', firstDueDate: '2026-01-01' } },
            { goal: { target: 1000, saved: 999.99, currency: 'GBP' }, todayKey: TODAY, plan: { amount: 100, cadence: 'monthly', firstDueDate: '2026-11-05' } },
            { goal: { target: 1000, saved: 999.99, currency: 'GBP' }, todayKey: TODAY, contributions: [on('2026-09-20', 500), on('2026-10-04', 500), on('2026-10-18', 500)] },
        ];
        for (const c of cases) {
            const r = suggestRecoveryDate(c);
            expect(r.basis).not.toBe('none');
            expect(daysFromToday(r.dateKey as string)).toBeGreaterThanOrEqual(1);
        }
    });

    it('is always strictly after today across the 25 Oct clock change', () => {
        const today = '2026-10-25';
        const r = suggestRecoveryDate({
            goal: { target: 100, saved: 0, currency: 'GBP' },
            todayKey: today,
            plan: { amount: 100, cadence: 'weekly', firstDueDate: today },
        });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2026-11-01' });
    });

    it('a weekly plan ending across the clock change lands on the same weekday', () => {
        const r = suggestRecoveryDate({
            goal: { target: 300, saved: 0, currency: 'GBP' },
            todayKey: '2026-10-20',
            plan: { amount: 100, cadence: 'weekly', firstDueDate: '2026-10-22' }, // Thursdays
        });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2026-11-05' });
        expect(new Date(2026, 10, 5).getDay()).toBe(4);
    });

    it('caps at 5 years: just inside is a date, just beyond is none (plan)', () => {
        // £1 a week toward £X: choose X so the finish is exactly at the boundary.
        const weeks = Math.floor(MAX_SUGGESTED_HORIZON_DAYS / 7);
        const inside = suggestRecoveryDate({
            goal: { target: weeks, saved: 0, currency: 'GBP' }, todayKey: TODAY,
            plan: { amount: 1, cadence: 'weekly', firstDueDate: TODAY },
        });
        expect(inside.basis).toBe('plan');
        expect(daysFromToday(inside.dateKey as string)).toBeLessThanOrEqual(MAX_SUGGESTED_HORIZON_DAYS);
        const beyond = suggestRecoveryDate({
            goal: { target: weeks + 5, saved: 0, currency: 'GBP' }, todayKey: TODAY,
            plan: { amount: 1, cadence: 'weekly', firstDueDate: TODAY },
        });
        expect(beyond).toEqual({ basis: 'none', dateKey: null });
    });

    it('caps at 5 years (recent pace): a trickle is none, not a far date', () => {
        const trickle = [on('2026-09-20', 1), on('2026-10-04', 1), on('2026-10-18', 1)];
        expect(run({ goal: { target: 100000, saved: 0, currency: 'GBP' }, contributions: trickle })).toEqual({ basis: 'none', dateKey: null });
    });

    it('a reached goal gets nothing, whatever the plan or history', () => {
        const reached = { target: 1000, saved: 1000, currency: 'GBP' };
        const over = { target: 1000, saved: 1200, currency: 'GBP' };
        for (const g of [reached, over]) {
            expect(run({
                goal: g,
                plan: { amount: 60, cadence: 'weekly', firstDueDate: '2026-10-15' },
                contributions: [on('2026-09-20'), on('2026-10-04'), on('2026-10-18')],
            })).toEqual({ basis: 'none', dateKey: null });
        }
    });

    it('a bad today key gives none instead of throwing', () => {
        expect(suggestRecoveryDate({ goal, todayKey: 'nonsense' })).toEqual({ basis: 'none', dateKey: null });
    });

    it('works in a zero-decimal-style currency scale without drifting (OMR 3 decimals)', () => {
        const r = suggestRecoveryDate({
            goal: { target: 10.5, saved: 0, currency: 'OMR' }, todayKey: TODAY,
            plan: { amount: 3.5, cadence: 'weekly', firstDueDate: '2026-11-10' },
        });
        expect(r).toMatchObject({ basis: 'plan', dateKey: '2026-11-24' }); // three payments
    });
});

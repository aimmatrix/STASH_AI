// Server-side day boundaries: the fix for the UTC-vs-local gap that kept
// notify-runway-daily and challenge-daily-eval unscheduled.
//
// The rule these tests defend: a day belongs to the calendar the USER lives in.
// Getting it wrong means a push quoting yesterday's number, or — far worse — a ❌
// written against someone's challenge day while they are still living it, in
// front of their friends.

import {
    localDateString as challengeLocalDay,
    evaluateChallengeDay,
    runwayPctRemaining,
    shiftIsoDay,
    type SpendRow as ChallengeSpendRow,
} from '../supabase/functions/_shared/challengeEval';
import {
    localDateString as runwayLocalDay,
    runwayDailyFigure,
    type RunwayRow,
    type SpendRow as RunwaySpendRow,
} from '../supabase/functions/_shared/runwayMath';

const LA = 'America/Los_Angeles';

describe('localDateString', () => {
    it('agrees with UTC when no timezone is stored', () => {
        // Null → UTC is the pre-timezone behaviour, which is what makes the
        // whole change strictly additive for users who have not launched yet.
        const t = new Date('2026-03-15T23:30:00.000Z');
        expect(runwayLocalDay(t, null)).toBe('2026-03-15');
        expect(runwayLocalDay(t, 'UTC')).toBe('2026-03-15');
        expect(runwayLocalDay(t, '')).toBe('2026-03-15');
    });

    it('rolls the day at local midnight, not UTC midnight', () => {
        // 2026-03-16T06:30Z is 23:30 on the 15th in Los Angeles.
        const beforeLocalMidnight = new Date('2026-03-16T06:30:00.000Z');
        expect(runwayLocalDay(beforeLocalMidnight, 'UTC')).toBe('2026-03-16');
        expect(runwayLocalDay(beforeLocalMidnight, LA)).toBe('2026-03-15');

        // 30 minutes past LA midnight — now both agree on the 16th.
        const afterLocalMidnight = new Date('2026-03-16T07:30:00.000Z');
        expect(runwayLocalDay(afterLocalMidnight, LA)).toBe('2026-03-16');
    });

    it('handles the far side of the line too', () => {
        // Auckland is ahead of UTC: their tomorrow starts while UTC is still on
        // the previous day.
        const t = new Date('2026-03-15T13:00:00.000Z');
        expect(runwayLocalDay(t, 'Pacific/Auckland')).toBe('2026-03-16');
        expect(runwayLocalDay(t, 'UTC')).toBe('2026-03-15');
    });

    it('gets the spring-forward day right (LA loses an hour on 2026-03-08)', () => {
        // 09:59Z is 01:59 PST; 10:00Z is 03:00 PDT — same local day, no 02:00.
        expect(runwayLocalDay(new Date('2026-03-08T09:59:00.000Z'), LA)).toBe('2026-03-08');
        expect(runwayLocalDay(new Date('2026-03-08T10:00:00.000Z'), LA)).toBe('2026-03-08');
        // The short day still ends at local midnight: 06:59Z on the 9th is
        // 23:59 PDT on the 8th.
        expect(runwayLocalDay(new Date('2026-03-09T06:59:00.000Z'), LA)).toBe('2026-03-08');
        expect(runwayLocalDay(new Date('2026-03-09T07:00:00.000Z'), LA)).toBe('2026-03-09');
    });

    it('falls back to UTC for a junk timezone instead of throwing', () => {
        // A cron must not die because one profile row holds nonsense.
        const t = new Date('2026-03-16T06:30:00.000Z');
        expect(runwayLocalDay(t, 'Not/AZone')).toBe('2026-03-16');
        expect(runwayLocalDay(t, '🙂')).toBe('2026-03-16');
        expect(challengeLocalDay(t, 'Not/AZone')).toBe('2026-03-16');
    });

    it('returns an empty string for an unparseable date rather than throwing', () => {
        expect(runwayLocalDay(new Date('nonsense'), LA)).toBe('');
        expect(challengeLocalDay(new Date('nonsense'), LA)).toBe('');
    });

    it('is identical in both server copies', () => {
        // The two files are deliberate copies (edge functions bundle only what
        // lives under supabase/functions). Drift here means the push and the
        // challenge verdict disagree about what day it is.
        const zones = [null, 'UTC', LA, 'Pacific/Auckland', 'Asia/Kolkata', 'Europe/London', 'Junk/Zone'];
        const instants = [
            '2026-01-01T00:00:00.000Z',
            '2026-03-08T10:00:00.000Z',
            '2026-03-16T06:30:00.000Z',
            '2026-07-28T18:45:00.000Z',
            '2026-12-31T23:59:59.000Z',
        ];
        for (const zone of zones) {
            for (const iso of instants) {
                const d = new Date(iso);
                expect(challengeLocalDay(d, zone)).toBe(runwayLocalDay(d, zone));
            }
        }
    });
});

describe('shiftIsoDay', () => {
    it('walks calendar days, including across a DST boundary', () => {
        expect(shiftIsoDay('2026-03-09', -1)).toBe('2026-03-08');
        expect(shiftIsoDay('2026-03-08', -1)).toBe('2026-03-07');
        expect(shiftIsoDay('2026-12-31', 1)).toBe('2027-01-01');
    });

    it('leaves junk alone rather than inventing a day', () => {
        expect(shiftIsoDay('not-a-day', -1)).toBe('not-a-day');
    });
});

// ─── The one that actually matters ───────────────────────────────────────────

describe('challenge day evaluation respects the member timezone', () => {
    const spend = (createdAt: string, amount: number): ChallengeSpendRow => ({
        user_id: 'u1',
        amount: -amount,
        category: 'Food',
        created_at: createdAt,
    });

    it('does not evaluate an LA member’s day while it is still 23:30 for them', () => {
        // It is 2026-03-16T06:30Z: 23:30 on the 15th in LA, but already the 16th
        // in UTC. The evaluator's window ends at the member's LOCAL yesterday,
        // so the 15th must NOT be in it — the day is still in progress and a
        // provisional ❌ would be visible to the whole group.
        const now = new Date('2026-03-16T06:30:00.000Z');

        const utcYesterday = shiftIsoDay(runwayLocalDay(now, 'UTC'), -1);
        const laYesterday = shiftIsoDay(runwayLocalDay(now, LA), -1);

        expect(utcYesterday).toBe('2026-03-15'); // the old, wrong answer
        expect(laYesterday).toBe('2026-03-14'); // the day that is genuinely over
    });

    it('counts a 23:30 local purchase against the day the member made it', () => {
        // £40 at 23:30 on the 15th in LA = 06:30Z on the 16th.
        const rows = [spend('2026-03-16T06:30:00.000Z', 40)];

        const local = evaluateChallengeDay({
            template: 'daily_cap',
            capAmount: 20,
            currency: 'GBP',
            spendRows: rows,
            day: '2026-03-15',
            timezone: LA,
        });
        expect(local).toEqual({ passed: false, spent: 40 });

        // The 16th is clean for them, even though UTC filed it there.
        const nextDay = evaluateChallengeDay({
            template: 'daily_cap',
            capAmount: 20,
            currency: 'GBP',
            spendRows: rows,
            day: '2026-03-16',
            timezone: LA,
        });
        expect(nextDay).toEqual({ passed: true, spent: 0 });

        // And with no timezone it behaves exactly as it did before: UTC.
        expect(evaluateChallengeDay({
            template: 'daily_cap',
            capAmount: 20,
            currency: 'GBP',
            spendRows: rows,
            day: '2026-03-16',
            timezone: null,
        })).toEqual({ passed: false, spent: 40 });
    });

    it('keeps a no_spend day passing when the spend belongs to tomorrow locally', () => {
        // 2026-03-15T22:00Z is already the 15th 15:00 in LA — same day. But
        // 2026-03-16T02:00Z is still the 15th for them: it must not break the
        // 16th.
        const rows = [spend('2026-03-16T02:00:00.000Z', 12)];
        expect(evaluateChallengeDay({
            template: 'no_spend',
            currency: 'GBP',
            spendRows: rows,
            day: '2026-03-16',
            timezone: LA,
        }).passed).toBe(true);
        expect(evaluateChallengeDay({
            template: 'no_spend',
            currency: 'GBP',
            spendRows: rows,
            day: '2026-03-16',
            timezone: null,
        }).passed).toBe(false);
    });

    it('measures make_it_last percentages against the member’s own day end', () => {
        const runway = {
            id: 'r1',
            user_id: 'u1',
            starting_amount: 100,
            currency: 'GBP',
            start_date: '2026-03-14',
            end_date: '2026-03-20',
            topups: null,
        };
        const rows = [spend('2026-03-16T06:30:00.000Z', 50)];

        // Their 15th is not over until 07:00Z on the 16th, so this £50 counts.
        expect(runwayPctRemaining(runway, rows, '2026-03-15', LA)).toBe(50);
        // In UTC it lands on the 16th, so the 15th still looks untouched.
        expect(runwayPctRemaining(runway, rows, '2026-03-15', null)).toBe(100);
    });
});

describe('runwayDailyFigure respects the user timezone', () => {
    const runway: RunwayRow = {
        id: 'r1',
        user_id: 'u1',
        starting_amount: 100,
        currency: 'GBP',
        start_date: '2026-03-14',
        end_date: '2026-03-17',
        reason: null,
        status: 'active',
        topups: null,
    };
    const rows: RunwaySpendRow[] = [
        { amount: -20, category: 'Food', created_at: '2026-03-16T06:30:00.000Z' },
    ];

    it('picks the user’s day, and drains today’s allowance with today’s spend', () => {
        const now = new Date('2026-03-16T06:30:00.000Z'); // 23:30 on the 15th in LA

        // LA: still day 2 (the 15th), with £20 already spent today.
        // £100 over the 15th–17th = £33.33/day, minus the £20 → £13.33.
        const la = runwayDailyFigure(runway, rows, now, LA);
        expect(la?.dayIndex).toBe(2);
        expect(la?.daysLeft).toBe(3);
        expect(la?.todaySafeToSpend).toBe(13.33);

        // UTC (the old behaviour): day 3, and that £20 is "today" there too, but
        // the allowance is spread over two remaining days instead of three —
        // £100 start-of-day / 2 = £50, minus the £20 already spent.
        const utc = runwayDailyFigure(runway, rows, now, null);
        expect(utc?.dayIndex).toBe(3);
        expect(utc?.daysLeft).toBe(2);
        expect(utc?.todaySafeToSpend).toBe(30);
    });

    it('stops once the window is over in the user’s own calendar', () => {
        // 2026-03-18T04:00Z is still the 17th in LA — the last day — but already
        // the 18th in UTC, where the runway is finished.
        const now = new Date('2026-03-18T04:00:00.000Z');
        expect(runwayDailyFigure(runway, [], now, LA)?.dayIndex).toBe(4);
        expect(runwayDailyFigure(runway, [], now, null)).toBeNull();
    });

    it('falls back to UTC for a junk timezone', () => {
        const now = new Date('2026-03-16T06:30:00.000Z');
        expect(runwayDailyFigure(runway, rows, now, 'Junk/Zone'))
            .toEqual(runwayDailyFigure(runway, rows, now, null));
    });
});

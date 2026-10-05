// Stress C: time zones. Run once per zone from the shell (nothing is pinned here):
//   for tz in Europe/London America/New_York America/Los_Angeles Asia/Kolkata Australia/Sydney \
//             Pacific/Auckland Pacific/Kiritimati Pacific/Pago_Pago; do TZ=$tz npx jest __tests__/stress; done
//
// Every local day from 1 Sep to 31 Dec 2026 is visited at 00:00, 00:30, 12:00, 23:30 and
// 23:59:59.999 LOCAL (so across every clock change of the zone, and with the UTC date
// different from the local date for part of every day in most zones). The expected values
// come from plain Y/M/D arithmetic on the Date's LOCAL parts, never from the helpers
// under test: localDayNumber / dayNumberFromKey / dayKeyFromNumber, the plan window and
// the loaders' lookback, previews, the plan label's weekday, the engine's plannedToday,
// the discretionary-spend buckets and the comeback replay.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { dayKeyFromNumber, dayNumberFromKey, localDayNumber } from '../../utils/calendarDays';
import { localDayKey } from '../../lib/localDay';
import { planDayLabel, dayAfterKey } from '../../lib/planCopy';
import { deriveSafeToSpend } from '../../lib/safeToSpend';
import {
    comebackProgress, discretionarySpendByDay, planHistoryNeedFrom, planWindowDayKeys, previewPlannedDay, spendPlansSinceKey, yesterdayBigDayRow,
    type SpendPlanRow,
} from '../../lib/spendPlans';
import { baseInputs, check, expense, keyFromNumber, localAt, numberFromKey, ymdNumber, localNumber, runProperty } from './plansStressKit';

const FIRST = ymdNumber(2026, 9, 1);
const LAST = ymdNumber(2026, 12, 31);
const TIMES: [number, number, number, number][] = [[0, 0, 0, 0], [0, 30, 0, 0], [12, 0, 0, 0], [23, 30, 0, 0], [23, 59, 59, 999]];
const WEEKDAYS = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });
const stats = { instants: 0, utcDiffers: 0, zoneOffsets: new Set<number>() };

const at = (dayNum: number, [h, m, s, ms]: [number, number, number, number]): Date => {
    const d = new Date(dayNum * 86_400_000);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m, s, ms);
};

describe('C. local-day maths in this zone', () => {
    it('every instant of every day: day numbers, keys, window, lookback, weekday labels', () => {
        for (let dayNum = FIRST; dayNum <= LAST; dayNum++) {
            for (const time of TIMES) {
                const now = at(dayNum, time);
                stats.instants++;
                stats.zoneOffsets.add(now.getTimezoneOffset());
                // The instant is on the intended LOCAL day (the constructor can only shift it across a gap, never a day).
                const independent = ymdNumber(now.getFullYear(), now.getMonth() + 1, now.getDate());
                check(independent === dayNum, 'the test instant left its local day', { dayNum, now: now.toString() });
                if (now.toISOString().slice(0, 10) !== keyFromNumber(dayNum)) stats.utcDiffers++;
                const ctxInfo = { now: now.toString(), iso: now.toISOString() };

                check(localDayNumber(now) === dayNum, 'localDayNumber != local Y/M/D', ctxInfo);
                check(localDayKey(now) === keyFromNumber(dayNum), 'localDayKey != local Y/M/D', ctxInfo);
                check(dayNumberFromKey(keyFromNumber(dayNum)) === dayNum, 'dayNumberFromKey(key) != the day number', ctxInfo);
                check(dayKeyFromNumber(dayNum) === keyFromNumber(dayNum), 'dayKeyFromNumber', ctxInfo);
                check(spendPlansSinceKey(now) === keyFromNumber(dayNum - 40), 'spendPlansSinceKey is not today - 40 calendar days', ctxInfo);
                check(dayAfterKey(keyFromNumber(dayNum)) === keyFromNumber(dayNum + 1), 'dayAfterKey', ctxInfo);

                const n = 1 + (dayNum % 31);
                const window = planWindowDayKeys(now, n);
                check(window.length === n && window.every((k, i) => k === keyFromNumber(dayNum + i)), 'planWindowDayKeys is not n consecutive local days from today', { ...ctxInfo, window });

                // The weekday label of a day within the coming week is that calendar day's weekday, whatever the zone.
                for (const ahead of [0, 1, 6]) {
                    const key = keyFromNumber(dayNum + ahead);
                    const [y, m, d] = key.split('-').map(Number);
                    check(planDayLabel(key, now) === WEEKDAYS.format(new Date(Date.UTC(y, m - 1, d, 12))).replace(/\./g, ''), 'weekday label is for the wrong day', { ...ctxInfo, key, got: planDayLabel(key, now) });
                }
            }
        }
        check(stats.zoneOffsets.size >= 1, 'no zone offsets seen');
    });

    it('the same local day, any time of day: the engine, the previews and the offer agree', () => {
        const profile = { monthly_budget: 900, monthly_income: 2000, pay_frequency: 'monthly', pay_day: 1, working_days_only: false, next_payday: '2026-11-01' };
        for (let dayNum = ymdNumber(2026, 10, 1); dayNum <= ymdNumber(2026, 10, 31); dayNum++) {
            const plans = [{ date: keyFromNumber(dayNum), amount: 77, id: 'today' }, { date: keyFromNumber(dayNum + 1), amount: 12, id: 'tomorrow' }];
            const readings = TIMES.map(time => {
                const now = at(dayNum, time);
                const r = deriveSafeToSpend(baseInputs(profile, now, { plannedDays: plans }));
                const base = deriveSafeToSpend(baseInputs(profile, now));
                return { now, r, base };
            });
            const n = ymdNumber(2026, 11, 1) - dayNum;
            for (const { now, r, base } of readings) {
                check(r.payCycle.daysRemaining === n, 'daysRemaining changed within one local day', { now: now.toString(), got: r.payCycle.daysRemaining, n });
                check(r.plannedToday?.id === 'today' && r.plansAhead.map(p => p.id).join() === (n > 1 ? 'tomorrow' : ''), 'plannedToday / plansAhead are for the wrong local day', { now: now.toString(), plannedToday: r.plannedToday, ahead: r.plansAhead });
                check(Math.abs(r.dailyAllowance - Math.min(77, base.dailyAllowance * n)) < 1e-9, 'planned today must read min(amount, pool) at every time of day', { now: now.toString() });
                const p = previewPlannedDay(base, localDayKey(now), 50, [], { now });
                check(p.inWindow, 'today is not plannable', { now: now.toString() });
                check(previewPlannedDay(base, keyFromNumber(dayNum - 1), 50, [], { now }).inWindow === false, 'yesterday is plannable', { now: now.toString() });
                check(previewPlannedDay(base, keyFromNumber(dayNum + n - 1), 1, [], { now }).inWindow === true, 'the day before payday is not plannable', { now: now.toString() });
                check(previewPlannedDay(base, keyFromNumber(dayNum + n), 1, [], { now }).inWindow === false, 'payday is plannable', { now: now.toString() });
            }
            const values = readings.map(x => x.r.dailyAllowance.toFixed(9));
            check(new Set(values).size === 1, 'the day\'s number moved between 00:00 and 23:59 with nothing logged', { dayNum, values });
        }
    });

    it('yesterday\'s big day, the comeback replay and the spend buckets use the local day', () => {
        for (let dayNum = ymdNumber(2026, 10, 20); dayNum <= ymdNumber(2026, 11, 10); dayNum++) {
            for (const time of TIMES) {
                const now = at(dayNum, time);
                const row = (over: Partial<SpendPlanRow>): SpendPlanRow => ({
                    id: 'x', kind: 'big_day', day: keyFromNumber(dayNum - 1), ends_on: null, amount: 30, daily_amount: null, normal_daily: null, label: null, currency_code: 'GBP', source: 'manual', status: 'active', ...over,
                });
                const rows = [row({ id: 'y' }), row({ id: 'today', day: keyFromNumber(dayNum) }), row({ id: 'cb', kind: 'comeback', day: keyFromNumber(dayNum - 5), ends_on: keyFromNumber(dayNum + 4), daily_amount: 10 })];
                check(yesterdayBigDayRow(rows, now)?.id === 'y', 'yesterdayBigDayRow picked the wrong local day', { now: now.toString() });
                const from = planHistoryNeedFrom(rows, now);
                check(from !== null && localNumber(from) === dayNum - 5 && from.getHours() === 0, 'planHistoryNeedFrom is not the comeback\'s first local midnight', { now: now.toString(), from: from?.toString() });

                // A purchase at 00:00:00.000 and one at 23:59:59.999 of the local day land in that day's bucket.
                const first = expense(at(dayNum - 1, [0, 0, 0, 0]), 3);
                const lastTick = expense(at(dayNum - 1, [23, 59, 59, 999]), 4);
                const buckets = discretionarySpendByDay([first, lastTick], [], 'GBP', at(dayNum - 3, [12, 0, 0, 0]), now);
                check(JSON.stringify(buckets) === JSON.stringify({ [keyFromNumber(dayNum - 1)]: 7 }), 'a purchase at either end of the day is in the wrong bucket', { now: now.toString(), buckets });

                const prog = comebackProgress({ day: keyFromNumber(dayNum - 5), ends_on: keyFromNumber(dayNum + 4), daily_amount: 10 }, {}, localDayKey(now), 10, []);
                check(prog.dayIndex === 6 && prog.totalDays === 10 && prog.kept === 5 && !prog.finished, 'comebackProgress is on the wrong local day', { now: now.toString(), prog });
                const last = comebackProgress({ day: keyFromNumber(dayNum - 9), ends_on: keyFromNumber(dayNum - 1), daily_amount: 10 }, {}, localDayKey(now), 10, []);
                check(last.finished && last.finishedYesterday, 'finishedYesterday must read true the whole local day after the last day', { now: now.toString(), last });
            }
        }
    });

    it('the clock changes themselves: consecutive local days differ by exactly one, whatever the hours', () => {
        let previous = localDayNumber(new Date(2026, 8, 1, 12));
        for (let d = 1; d <= 122; d++) {
            const noon = new Date(2026, 8, 1 + d, 12);
            const n = localDayNumber(noon);
            check(n === previous + 1, 'a local day was skipped or repeated', { d, noon: noon.toString() });
            previous = n;
            // Hours between consecutive local midnights may be 23, 24 or 25 (or odd zones): the day count never is.
            const midnight = new Date(2026, 8, 1 + d, 0, 0, 0);
            check(localDayNumber(midnight) === n && localDayNumber(new Date(midnight.getTime() - 1)) === n - 1, 'the last millisecond before local midnight is the previous day', { d });
        }
    });

    it('seeded: a user at 23:30 and 00:30 local gets the number of THEIR day, not the UTC date', () => {
        runProperty('tzNearMidnight', 130_000_000, 2000, ({ rng, repro }) => {
            const dayNum = rng.int(ymdNumber(2026, 9, 15), ymdNumber(2026, 11, 20));
            const now = rng.pick([localAt(dayNum, 23, 30), localAt(dayNum, 0, 30), localAt(dayNum, 0, 0), localAt(dayNum, 23, 59)]);
            const key = keyFromNumber(dayNum);
            const profile = { monthly_budget: rng.money(100, 3000), monthly_income: 2000, pay_frequency: 'monthly', pay_day: rng.int(1, 28), working_days_only: false };
            repro({ now: now.toString(), key, profile });
            const planned = deriveSafeToSpend(baseInputs(profile, now, { plannedDays: [{ date: key, amount: 55 }] }));
            check(planned.plannedToday?.date === key, 'a plan for the local date is not "today"', { planned: planned.plannedToday });
            // A plan for the UTC date, when it differs, is NOT today's.
            const utcKey = now.toISOString().slice(0, 10);
            if (utcKey !== key) {
                const other = deriveSafeToSpend(baseInputs(profile, now, { plannedDays: [{ date: utcKey, amount: 55 }] }));
                check(numberFromKey(utcKey) === dayNum + (numberFromKey(utcKey) > dayNum ? 1 : -1), 'utc date differs by a day');
                check((other.plannedToday === null) === true, 'the UTC date was treated as today', { utcKey, key });
            }
        });
    });
});

it('the zone exercised the cases it claims to (coverage floor)', () => {
    console.log('plansStressTimezone', JSON.stringify({ tz: process.env.TZ ?? '(machine)', instants: stats.instants, utcDiffers: stats.utcDiffers, offsets: [...stats.zoneOffsets].sort((a, b) => a - b) }));
    expect(stats.instants).toBe((LAST - FIRST + 1) * TIMES.length);
    // In any zone away from UTC, part of every day has a different UTC date.
    if ([...stats.zoneOffsets].some(o => o !== 0)) expect(stats.utcDiffers).toBeGreaterThan(100);
});

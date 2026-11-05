/**
 * goal-saving-reminders is cron'd HOURLY and pushes a phone reminder for goal plans. These pin
 * the pure rules (cadence, local hour gate, eligibility, suppression, bundling, copy, outcome
 * classification) and the structural guarantees in the migration and function source (claim
 * before send, unique per user per local day, old clients cannot corrupt the push preference).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import {
    DEFAULT_REMINDER_TIME_ZONE,
    GOAL_REMINDER_LANGUAGES,
    GOAL_REMINDER_PUSH_TYPE,
    MAX_GOALS_IN_PAYLOAD,
    addMonthsClamped,
    buildReminderPayload,
    bundleDueGoals,
    classifySendOutcome,
    dayKeyFromNumber,
    dayNumberFromKey,
    decideGoalReminder,
    dueToday,
    goalReminderCopy,
    isGoalReminderHour,
    isPaydayToday,
    isPeriodRecorded,
    localClock,
    reminderPeriodKey,
    resolveTimeZone,
    storedDateKey,
    type GoalInput,
    type PlanInput,
} from '../supabase/functions/_shared/goalSavingReminders';
import {
    dayKeyFromNumber as appDayKey,
    dayNumberFromKey as appDayNumber,
} from '../utils/calendarDays';
import { nextDueOnOrAfter, nthContributionDate } from '../lib/goalCoach/schedule';

const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

const goal = (over: Partial<GoalInput> = {}): GoalInput => ({
    archived_at: null,
    completed_at: null,
    current_amount: 50,
    target_amount: 500,
    ...over,
});
const plan = (over: Partial<PlanInput> = {}): PlanInput => ({
    amount: 20,
    cadence: 'weekly',
    first_due_date: '2026-11-06',
    snoozed_until: null,
    status: 'active',
    reminders: 'in_app',
    push_reminders: true,
    ...over,
});
const decide = (over: {
    plan?: Partial<PlanInput>;
    goal?: GoalInput | null;
    isMember?: boolean;
    todayKey?: string;
    paydayToday?: boolean;
    contributions?: { amount: number; created_at: string }[];
    tz?: string;
} = {}) =>
    decideGoalReminder({
        plan: plan(over.plan),
        goal: over.goal === undefined ? goal() : over.goal,
        isMember: over.isMember ?? true,
        todayKey: over.todayKey ?? '2026-11-06',
        paydayToday: over.paydayToday ?? false,
        contributions: over.contributions ?? [],
        tz: over.tz ?? 'Europe/London',
    });

describe('local clock and the 09:00 send window', () => {
    it('reads the user local date and hour, defaulting to Europe/London', () => {
        const t = new Date('2026-07-01T08:10:00.000Z');
        expect(localClock(t, 'Europe/London')).toEqual({ dateKey: '2026-07-01', hour: 9 }); // BST
        expect(localClock(t, null)).toEqual({ dateKey: '2026-07-01', hour: 9 });
        expect(localClock(t, 'America/Los_Angeles')).toEqual({ dateKey: '2026-07-01', hour: 1 });
        expect(localClock(t, 'Asia/Kolkata')?.hour).toBe(13); // +5:30
        expect(resolveTimeZone('Not/AZone')).toBe(DEFAULT_REMINDER_TIME_ZONE);
        expect(resolveTimeZone('  ')).toBe(DEFAULT_REMINDER_TIME_ZONE);
    });

    it('a late-evening UTC run is already tomorrow for a user far east, never today', () => {
        const t = new Date('2026-11-05T23:05:00.000Z');
        expect(reminderPeriodKey(t, 'Pacific/Auckland')).toBe('2026-11-06'); // NZDT +13
        expect(reminderPeriodKey(t, 'Europe/London')).toBe('2026-11-05');
    });

    it('only the 09:xx local hour is in the window; never 24, never throws on junk', () => {
        expect(isGoalReminderHour(new Date('2026-11-06T09:05:00.000Z'), 'Europe/London')).toBe(true);
        expect(isGoalReminderHour(new Date('2026-11-06T09:59:00.000Z'), 'Europe/London')).toBe(true);
        expect(isGoalReminderHour(new Date('2026-11-06T08:59:00.000Z'), 'Europe/London')).toBe(false);
        expect(isGoalReminderHour(new Date('2026-11-06T10:00:00.000Z'), 'Europe/London')).toBe(false);
        expect(isGoalReminderHour(new Date('2026-11-06T00:05:00.000Z'), 'UTC')).toBe(false);
        expect(isGoalReminderHour(new Date('nope'), 'UTC')).toBe(false);
        expect(isGoalReminderHour(new Date('2026-11-06T09:05:00.000Z'), 'Bad/Zone')).toBe(true); // falls back to London (GMT)
    });

    it('half-hour and 45-minute zones still get exactly one :05 run in their 09:xx hour', () => {
        for (const tz of ['Asia/Kolkata', 'Asia/Kathmandu', 'Australia/Adelaide']) {
            let hits = 0;
            for (let h = 0; h < 24; h++) {
                if (isGoalReminderHour(new Date(Date.UTC(2026, 10, 6, h, 5)), tz)) hits++;
            }
            expect(hits).toBe(1);
        }
    });

    it('DST: hourly :05 runs hit each local day exactly once across both clock changes', () => {
        for (const [from, to] of [[2026, 9], [2026, 2]] as const) {
            // 25 Oct 2026 (UK back) and 29 Mar 2026 (UK forward), plus a day either side.
            const start = Date.UTC(from, to, to === 9 ? 23 : 27, 0, 5);
            const hitsByLocalDate = new Map<string, number>();
            for (let i = 0; i < 24 * 5; i++) {
                const at = new Date(start + i * 3600_000);
                if (isGoalReminderHour(at, 'Europe/London')) {
                    const key = reminderPeriodKey(at, 'Europe/London') as string;
                    hitsByLocalDate.set(key, (hitsByLocalDate.get(key) ?? 0) + 1);
                }
            }
            expect(hitsByLocalDate.size).toBeGreaterThanOrEqual(4);
            for (const n of hitsByLocalDate.values()) expect(n).toBe(1);
        }
    });

    it('the period key is the plain local date, so it is the once-a-day cap', () => {
        expect(reminderPeriodKey(new Date('2026-11-06T09:05:00.000Z'), 'Europe/London')).toBe('2026-11-06');
        expect(reminderPeriodKey(new Date('2026-11-06T09:55:00.000Z'), 'Europe/London')).toBe('2026-11-06');
    });
});

describe('calendar helpers match the app', () => {
    it('day numbers and month clamping agree with utils/calendarDays and lib/goalCoach/schedule', () => {
        for (const key of ['2026-02-28', '2026-10-25', '2026-03-29', '2028-02-29', '2026-12-31']) {
            expect(dayNumberFromKey(key)).toBe(appDayNumber(key));
            expect(dayKeyFromNumber(dayNumberFromKey(key) as number)).toBe(appDayKey(appDayNumber(key) as number));
        }
        expect(dayNumberFromKey('2026-02-30')).toBeNull();
        for (let k = 0; k < 14; k++) {
            expect(addMonthsClamped('2026-01-31', k)).toBe(nthContributionDate('2026-01-31', 'monthly', k));
        }
    });

    it('every scheduled date the app computes is due on the server, and no other day in between is', () => {
        for (const cadence of ['weekly', 'fortnightly', 'monthly'] as const) {
            const first = '2026-01-31';
            const due = new Set<string>();
            for (let d = dayNumberFromKey('2026-01-01') as number; d < (dayNumberFromKey('2027-03-01') as number); d++) {
                const key = dayKeyFromNumber(d);
                if (dueToday({ cadence, first_due_date: first }, key, false).due) due.add(key);
            }
            // Same set as walking the app's schedule.
            const expected = new Set<string>();
            for (let k = 0; k < 80; k++) {
                const key = nthContributionDate(first, cadence, k);
                if (key >= '2026-01-01' && key < '2027-03-01') expected.add(key);
            }
            expect([...due].sort()).toEqual([...expected].sort());
            expect(nextDueOnOrAfter(first, cadence, '2026-11-06')).not.toBeNull();
        }
    });
});

describe('cadence: dueToday', () => {
    it('weekly and fortnightly step from first_due_date, never before it', () => {
        const w = { cadence: 'weekly', first_due_date: '2026-11-06' };
        expect(dueToday(w, '2026-11-05', false).due).toBe(false); // before the first date
        expect(dueToday(w, '2026-11-06', false)).toEqual({ due: true, periodStartKey: '2026-11-06' });
        expect(dueToday(w, '2026-11-12', false).due).toBe(false);
        expect(dueToday(w, '2026-11-13', false)).toEqual({ due: true, periodStartKey: '2026-11-07' });
        const f = { cadence: 'fortnightly', first_due_date: '2026-11-06' };
        expect(dueToday(f, '2026-11-13', false).due).toBe(false);
        expect(dueToday(f, '2026-11-20', false)).toEqual({ due: true, periodStartKey: '2026-11-07' });
    });

    it('weekly is not shifted by the UK clock change (an exact 7-day step across 25 Oct)', () => {
        const w = { cadence: 'weekly', first_due_date: '2026-10-16' };
        expect(dueToday(w, '2026-10-23', false).due).toBe(true);
        expect(dueToday(w, '2026-10-30', false).due).toBe(true); // after the clock change
        expect(dueToday(w, '2026-10-31', false).due).toBe(false);
        expect(dueToday(w, '2026-11-06', false).due).toBe(true);
    });

    it('monthly keeps the anchor day and falls on the last day of shorter months', () => {
        const m = { cadence: 'monthly', first_due_date: '2026-01-31' };
        expect(dueToday(m, '2026-01-31', false).due).toBe(true);
        expect(dueToday(m, '2026-02-27', false).due).toBe(false);
        expect(dueToday(m, '2026-02-28', false).due).toBe(true); // 2026 is not a leap year
        expect(dueToday(m, '2026-03-28', false).due).toBe(false);
        expect(dueToday(m, '2026-03-31', false).due).toBe(true); // re-anchored, not 28 forever
        expect(dueToday(m, '2026-04-30', false).due).toBe(true);
        expect(dueToday(m, '2028-02-29', false).due).toBe(true); // leap year
        const p = dueToday(m, '2026-03-31', false);
        expect(p.periodStartKey).toBe('2026-03-01'); // the day after 28 Feb
    });

    it('monthly on the 15th is due only on the 15th', () => {
        const m = { cadence: 'monthly', first_due_date: '2026-11-15' };
        expect(dueToday(m, '2026-11-14', false).due).toBe(false);
        expect(dueToday(m, '2026-11-15', false).due).toBe(true);
        expect(dueToday(m, '2026-12-15', false).due).toBe(true);
        expect(dueToday(m, '2026-12-16', false).due).toBe(false);
        expect(dueToday(m, '2026-10-15', false).due).toBe(false);
    });

    it('when_paid is due only on a known payday and never invents one', () => {
        const p = { cadence: 'when_paid', first_due_date: null };
        expect(dueToday(p, '2026-11-06', false).due).toBe(false);
        expect(dueToday(p, '2026-11-06', true)).toEqual({ due: true, periodStartKey: '2026-11-06' });
    });

    it('bad dates and unknown cadences are never due', () => {
        expect(dueToday({ cadence: 'weekly', first_due_date: null }, '2026-11-06', false).due).toBe(false);
        expect(dueToday({ cadence: 'weekly', first_due_date: '2026-11-06' }, 'nonsense', false).due).toBe(false);
        expect(dueToday({ cadence: 'daily', first_due_date: '2026-11-06' }, '2026-11-06', false).due).toBe(false);
    });
});

describe('known payday (when_paid)', () => {
    it('weekly and biweekly count whole steps from the anchor, even when it is stale', () => {
        expect(isPaydayToday({ pay_frequency: 'weekly', next_payday: '2026-10-02' }, '2026-11-06', 'Europe/London')).toBe(true); // 5 weeks on
        expect(isPaydayToday({ pay_frequency: 'weekly', next_payday: '2026-10-02' }, '2026-11-07', 'Europe/London')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'bi_weekly', next_payday: '2026-10-23' }, '2026-11-06', 'Europe/London')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'bi_weekly', next_payday: '2026-10-30' }, '2026-11-06', 'Europe/London')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'weekly', next_payday: null }, '2026-11-06', 'UTC')).toBe(false); // no anchor, no guess
    });

    it('monthly uses pay_day clamped to the month end', () => {
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 25 }, '2026-11-25', 'UTC')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 25 }, '2026-11-24', 'UTC')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 31 }, '2026-02-28', 'UTC')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 31 }, '2026-04-30', 'UTC')).toBe(true);
        expect(isPaydayToday({ pay_frequency: null, pay_day: 6 }, '2026-11-06', 'UTC')).toBe(true);
    });

    it('working_days_only moves a weekend payday to the preceding Friday, including across a month end', () => {
        // 1 Nov 2026 is a Sunday: November payday is paid Friday 30 Oct.
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 1, working_days_only: true }, '2026-10-30', 'UTC')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 1, working_days_only: true }, '2026-11-01', 'UTC')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 1, working_days_only: false }, '2026-11-01', 'UTC')).toBe(true);
        // 28 Nov 2026 is a Saturday: paid Friday 27th.
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 28, working_days_only: true }, '2026-11-27', 'UTC')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'monthly', pay_day: 28, working_days_only: true }, '2026-11-28', 'UTC')).toBe(false);
    });

    it('an exact next_payday today counts for monthly; irregular or unknown income never does', () => {
        expect(isPaydayToday({ pay_frequency: 'monthly', next_payday: '2026-11-06' }, '2026-11-06', 'UTC')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'irregular', next_payday: '2026-11-06', pay_day: 6 }, '2026-11-06', 'UTC')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'other', pay_day: 6 }, '2026-11-06', 'UTC')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'monthly' }, '2026-11-06', 'UTC')).toBe(false);
        expect(isPaydayToday(null, '2026-11-06', 'UTC')).toBe(false);
    });

    it('a stored timestamptz is read in the user zone, a UTC midnight is the date it spells', () => {
        expect(storedDateKey('2026-07-19T23:00:00+00:00', 'Europe/London')).toBe('2026-07-20'); // BST midnight
        expect(storedDateKey('2026-07-20T00:00:00+00:00', 'Europe/London')).toBe('2026-07-20');
        expect(storedDateKey('2026-07-20', 'Asia/Tokyo')).toBe('2026-07-20');
        expect(storedDateKey('garbage', 'UTC')).toBeNull();
        const stamp = '2026-11-05T23:00:00+00:00'; // 12:00 on the 6th in Auckland, 23:00 on the 5th in London
        expect(isPaydayToday({ pay_frequency: 'monthly', next_payday: stamp }, '2026-11-06', 'Pacific/Auckland')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'monthly', next_payday: stamp }, '2026-11-05', 'Pacific/Auckland')).toBe(false);
        expect(isPaydayToday({ pay_frequency: 'monthly', next_payday: stamp }, '2026-11-05', 'Europe/London')).toBe(true);
        expect(isPaydayToday({ pay_frequency: 'monthly', next_payday: stamp }, '2026-11-06', 'Europe/London')).toBe(false);
    });
});

describe('eligibility', () => {
    it('sends for an active, unfinished, owned, due plan', () => {
        expect(decide()).toEqual({ send: true });
    });

    it('skips cleared plans, reminders off (old client) and push off (new preference)', () => {
        expect(decide({ plan: { status: 'cleared' } })).toEqual({ send: false, reason: 'plan_inactive' });
        expect(decide({ plan: { reminders: 'off' } })).toEqual({ send: false, reason: 'reminders_off' });
        expect(decide({ plan: { push_reminders: false } })).toEqual({ send: false, reason: 'push_off' });
        // An old client writing in_app does not override a push-off choice.
        expect(decide({ plan: { reminders: 'in_app', push_reminders: false } })).toEqual({ send: false, reason: 'push_off' });
        // A not-yet-selected column (null) is treated as the default (on); only false is off.
        expect(decide({ plan: { push_reminders: null } })).toEqual({ send: true });
    });

    it('skips archived, completed and fully funded goals, and a missing goal', () => {
        expect(decide({ goal: goal({ archived_at: '2026-11-01T00:00:00Z' }) })).toEqual({ send: false, reason: 'goal_archived' });
        expect(decide({ goal: goal({ completed_at: '2026-11-01T00:00:00Z' }) })).toEqual({ send: false, reason: 'goal_complete' });
        expect(decide({ goal: goal({ current_amount: 500, target_amount: 500 }) })).toEqual({ send: false, reason: 'goal_complete' });
        expect(decide({ goal: goal({ current_amount: 501, target_amount: 500 }) })).toEqual({ send: false, reason: 'goal_complete' });
        expect(decide({ goal: null })).toEqual({ send: false, reason: 'goal_missing' });
    });

    it('never pushes on the local day the plan was accepted, and is due as normal from the next date', () => {
        const today = decide().send === true;
        expect(today).toBe(true);
        // decide() runs on the default due day, in the default zone.
        const dueDay = '2026-11-06';
        expect(decide({ plan: { accepted_at: `${dueDay}T08:58:00Z` } })).toEqual({ send: false, reason: 'accepted_today' });
        expect(decide({ plan: { accepted_at: '2026-10-30T08:58:00Z' } })).toEqual({ send: true });
        expect(decide({ plan: { accepted_at: null } })).toEqual({ send: true });
    });

    it('skips after membership loss', () => {
        expect(decide({ isMember: false })).toEqual({ send: false, reason: 'not_member' });
    });

    it('snooze hides the reminder through the snoozed_until day, inclusive', () => {
        expect(decide({ plan: { snoozed_until: '2026-11-06' } })).toEqual({ send: false, reason: 'snoozed' });
        expect(decide({ plan: { snoozed_until: '2026-11-07' } })).toEqual({ send: false, reason: 'snoozed' });
        expect(decide({ plan: { snoozed_until: '2026-11-05' } })).toEqual({ send: true });
        expect(decide({ plan: { snoozed_until: '2026-11-06T00:00:00+00:00' } })).toEqual({ send: false, reason: 'snoozed' });
    });

    it('skips on a day that is not due and on when_paid with no known payday', () => {
        expect(decide({ todayKey: '2026-11-07' })).toEqual({ send: false, reason: 'not_due' });
        expect(decide({ plan: { cadence: 'when_paid', first_due_date: null }, paydayToday: false })).toEqual({ send: false, reason: 'not_due' });
        expect(decide({ plan: { cadence: 'when_paid', first_due_date: null }, paydayToday: true })).toEqual({ send: true });
    });
});

describe('suppress when the period is already recorded', () => {
    const at = (iso: string, amount: number) => ({ amount, created_at: iso });

    it('a sufficient contribution today suppresses the reminder', () => {
        expect(decide({ contributions: [at('2026-11-06T07:30:00Z', 20)] })).toEqual({ send: false, reason: 'already_recorded' });
        expect(decide({ contributions: [at('2026-11-06T07:30:00Z', 25)] })).toEqual({ send: false, reason: 'already_recorded' });
    });

    it('several small contributions in the period add up', () => {
        expect(decide({ contributions: [at('2026-11-06T06:00:00Z', 8), at('2026-11-06T07:00:00Z', 12)] })).toEqual({ send: false, reason: 'already_recorded' });
        expect(decide({ contributions: [at('2026-11-06T06:00:00Z', 8), at('2026-11-06T07:00:00Z', 11)] })).toEqual({ send: true });
    });

    it('an insufficient contribution does not suppress', () => {
        expect(decide({ contributions: [at('2026-11-06T07:30:00Z', 5)] })).toEqual({ send: true });
    });

    it('saving ahead counts: a contribution the day after the previous due date covers the next one', () => {
        // Due 13 Nov (previous 6 Nov, so the period starts 7 Nov).
        expect(decide({ todayKey: '2026-11-13', contributions: [at('2026-11-10T12:00:00Z', 20)] })).toEqual({ send: false, reason: 'already_recorded' });
        // Recorded ON the previous due date belongs to that period, not this one.
        expect(decide({ todayKey: '2026-11-13', contributions: [at('2026-11-06T12:00:00Z', 20)] })).toEqual({ send: true });
    });

    it('ignores negative rows (withdrawals) and other periods', () => {
        expect(decide({ contributions: [at('2026-11-06T07:30:00Z', -20)] })).toEqual({ send: true });
        expect(decide({ contributions: [at('2026-10-30T07:30:00Z', 20)] })).toEqual({ send: true });
    });

    it('buckets contributions by the user LOCAL date, not UTC', () => {
        // 23:30 UTC on 5 Nov is already 6 Nov 12:30 in Auckland: counts today there, not in London.
        const c = [at('2026-11-05T23:30:00Z', 20)];
        expect(isPeriodRecorded({ planAmount: 20, contributions: c, periodStartKey: '2026-11-06', todayKey: '2026-11-06', tz: 'Pacific/Auckland' })).toBe(true);
        expect(isPeriodRecorded({ planAmount: 20, contributions: c, periodStartKey: '2026-11-06', todayKey: '2026-11-06', tz: 'Europe/London' })).toBe(false);
    });

    it('tolerates numeric(14,3) rounding', () => {
        expect(isPeriodRecorded({ planAmount: 20, contributions: [at('2026-11-06T07:00:00Z', 19.9996)], periodStartKey: '2026-11-06', todayKey: '2026-11-06', tz: 'UTC' })).toBe(true);
    });
});

describe('bundling, payload and copy', () => {
    it('bundles all due goals into one stable, de-duplicated, capped list', () => {
        expect(bundleDueGoals([])).toBeNull();
        expect(bundleDueGoals(['b', 'a', 'b'])).toEqual({ goalIds: ['a', 'b'], count: 2 });
        const many = Array.from({ length: MAX_GOALS_IN_PAYLOAD + 5 }, (_, i) => `g${String(i).padStart(3, '0')}`);
        const bundle = bundleDueGoals(many);
        expect(bundle?.goalIds).toHaveLength(MAX_GOALS_IN_PAYLOAD);
        expect(bundle?.count).toBe(MAX_GOALS_IN_PAYLOAD + 5);
    });

    it('the payload is exactly type, goalIds, periodKey', () => {
        expect(buildReminderPayload(['a'], '2026-11-06')).toEqual({ type: 'goal_saving_reminder', goalIds: ['a'], periodKey: '2026-11-06' });
        expect(GOAL_REMINDER_PUSH_TYPE).toBe('goal_saving_reminder');
    });

    it('English copy: singular and plural, no names, no amounts, Record not Save', () => {
        expect(goalReminderCopy('en', 1)).toEqual({
            title: 'Time to record your savings',
            body: 'You have a saving planned today. Tap to record it.',
        });
        expect(goalReminderCopy('en', 2).body).toBe('You have 2 savings planned today. Tap to record them.');
        expect(goalReminderCopy(undefined, 1).title).toBe('Time to record your savings');
        expect(goalReminderCopy('xx', 3).body).toContain('3');
        expect(goalReminderCopy('en-GB', 1).title).toBe('Time to record your savings');
    });

    it('every language has copy with no placeholder left, no currency symbol and no digits for one goal', () => {
        expect(GOAL_REMINDER_LANGUAGES.sort()).toEqual(['ar', 'de', 'en', 'es', 'fr', 'it', 'nl', 'tr']);
        for (const lang of GOAL_REMINDER_LANGUAGES) {
            const one = goalReminderCopy(lang, 1);
            const many = goalReminderCopy(lang, 4);
            for (const text of [one.title, one.body, many.title, many.body]) {
                expect(text).not.toMatch(/\{\w+\}/);
                expect(text).not.toMatch(/[£$€]/);
            }
            expect(one.body).not.toMatch(/\d/);
            expect(many.body).toContain('4');
        }
    });

    it('copy takes no name or amount input at all', () => {
        // The signature is (language, count). A goal name cannot reach it.
        expect(goalReminderCopy.length).toBe(2);
        const src = read('supabase/functions/goal-saving-reminders/index.ts');
        const sendBlock = src.slice(src.indexOf('const copy = goalReminderCopy'), src.indexOf('let status: DeliveryStatus'));
        expect(sendBlock).not.toMatch(/\.name|goal\.name|amount/);
    });
});

describe('send outcome', () => {
    it('classifies sent, failed and uncertain', () => {
        expect(classifySendOutcome({ threw: false, okCount: 1, errorCount: 0 })).toBe('sent');
        expect(classifySendOutcome({ threw: false, okCount: 1, errorCount: 1 })).toBe('sent');
        expect(classifySendOutcome({ threw: false, okCount: 0, errorCount: 2 })).toBe('failed');
        expect(classifySendOutcome({ threw: true, okCount: 0, errorCount: 0 })).toBe('uncertain');
        expect(classifySendOutcome({ threw: false, okCount: 0, errorCount: 0 })).toBe('uncertain');
    });
});

describe('migration 20261105120000_goal_saving_reminders.sql', () => {
    const sql = read('supabase/migrations/20261105120000_goal_saving_reminders.sql');
    const code = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

    it('adds a separate push column, backfills existing explicit offs, and never redefines save_goal_plan', () => {
        expect(code).toMatch(/ADD COLUMN push_reminders boolean NOT NULL DEFAULT true/);
        // The backfill sits inside the column-missing branch, so a re-run can never undo a later choice.
        expect(code).toMatch(/IF NOT EXISTS \([\s\S]*column_name = 'push_reminders'[\s\S]*\) THEN[\s\S]*ADD COLUMN push_reminders[\s\S]*UPDATE public\.goal_plans SET push_reminders = false WHERE reminders = 'off';[\s\S]*END IF/);
        expect((code.match(/UPDATE public\.goal_plans SET push_reminders/g) ?? []).length).toBe(1);
        expect(code).not.toMatch(/FUNCTION public\.save_goal_plan/i);
        expect(code).not.toMatch(/DROP COLUMN|ALTER COLUMN/i);
    });

    it('the existing save_goal_plan never lists push_reminders, so an old-client save cannot change it', () => {
        const live = read('supabase/migrations/20261009233341_shared_goal_commitments.sql');
        const body = live.slice(live.indexOf('FUNCTION public.save_goal_plan('), live.indexOf('FUNCTION public.clear_goal_plan('));
        expect(body.length).toBeGreaterThan(500);
        expect(body).not.toMatch(/push_reminders/);
    });

    it('the toggle RPC is owner-only, does not touch revision, and is not callable by anon', () => {
        const fn = code.slice(code.indexOf('FUNCTION public.set_goal_plan_push_reminders'), code.indexOf('$function$;', code.indexOf('FUNCTION public.set_goal_plan_push_reminders') + 200));
        expect(fn).toMatch(/SECURITY DEFINER/);
        expect(fn).toMatch(/auth\.uid\(\)/);
        expect(fn).toMatch(/user_id = v_uid/);
        expect(fn).not.toMatch(/revision/);
        expect(code).toMatch(/REVOKE ALL ON FUNCTION public\.set_goal_plan_push_reminders\(uuid, boolean\) FROM PUBLIC, anon/);
        expect(code).toMatch(/GRANT EXECUTE ON FUNCTION public\.set_goal_plan_push_reminders\(uuid, boolean\) TO authenticated, service_role/);
    });

    it('the delivery log is unique per user and period, status-checked, RLS on with no client access', () => {
        expect(code).toMatch(/UNIQUE \(user_id, period_key\)/);
        expect(code).toMatch(/CHECK \(status IN \('claimed', 'sent', 'failed', 'uncertain'\)\)/);
        expect(code).toMatch(/ALTER TABLE public\.goal_reminder_deliveries ENABLE ROW LEVEL SECURITY/);
        expect(code).toMatch(/REVOKE ALL ON public\.goal_reminder_deliveries FROM PUBLIC, anon, authenticated/);
        expect(code).not.toMatch(/CREATE POLICY/i);
        const table = code.slice(code.indexOf('CREATE TABLE IF NOT EXISTS public.goal_reminder_deliveries'), code.indexOf(');', code.indexOf('goal_reminder_deliveries_user_period_key')));
        expect(table).not.toMatch(/\bname\b|\bamount\b/i); // the log holds goal ids only, never names or amounts
        expect(code).toMatch(/created_at < now\(\) - interval '60 days'/);
    });

    it('registers an hourly cron through cron_http_post and the master switch column', () => {
        const cron = read('supabase/migrations/20261105120100_goal_saving_reminders_cron.sql');
        expect(cron).toMatch(/'goal-saving-reminders',\s*'5 \* \* \* \*'/);
        expect(cron).toMatch(/cron_http_post\('goal-saving-reminders', 'goal-saving-reminders', 30000\)/);
        expect(code).toMatch(/notify_goal_reminders boolean NOT NULL DEFAULT true/);
    });

    it('never schedules the sender in the schema migration: a job calling an undeployed function alerts hourly', () => {
        expect(code).not.toMatch(/cron_http_post\('goal-saving-reminders'/);
    });
});

describe('edge function source guarantees', () => {
    const src = read('supabase/functions/goal-saving-reminders/index.ts');

    it('is auth-gated and dormant behind an exact flag', () => {
        expect(src).toMatch(/assertCronAuth\(req, 'GOAL_SAVING_REMINDERS_CRON_SECRET', FN_NAME\)/);
        expect(src.indexOf('assertCronAuth(')).toBeLessThan(src.indexOf("GOAL_SAVING_REMINDERS_ENABLED') !== 'true'"));
    });

    it('gates on the local hour before any per-user query, and claims before it sends', () => {
        expect(src.indexOf('isGoalReminderHour(now, tz)')).toBeLessThan(src.indexOf("from('user_notification_prefs')"));
        const claim = src.indexOf("from('goal_reminder_deliveries')\n                .upsert(");
        const send = src.indexOf('sendPushAndReconcile(service, messages');
        expect(claim).toBeGreaterThan(0);
        expect(send).toBeGreaterThan(claim);
        expect(src).toMatch(/ignoreDuplicates: true/);
        expect(src).toMatch(/onConflict: 'user_id,period_key'/);
    });

    it('only sends when the claim inserted, and fails closed on a missing log table', () => {
        expect(src).toMatch(/if \(!claimId\) \{\s*summary\.duplicates \+= 1;\s*continue;/);
        expect(src).toMatch(/if \(isMissingSchema\(claimErr\)\) return json\(\{ ok: true, skipped: 'schema'/);
        expect(src).toMatch(/continue; \/\/ could not claim: do not send/);
    });

    it('never deletes a claim and never re-claims an uncertain row', () => {
        expect(src).not.toMatch(/\.delete\(\)/);
        expect(src).not.toMatch(/status['"]?\s*[:=]\s*['"]claimed['"][\s\S]{0,40}update/);
        expect(src).toMatch(/threw: true/);
    });

    it('records tickets under its own source_fn and one message per token with the typed payload', () => {
        expect(src).toMatch(/const FN_NAME = 'goal-saving-reminders'/);
        expect(src).toMatch(/sendPushAndReconcile\(service, messages, FN_NAME\)/);
        expect(src).toMatch(/buildReminderPayload\(bundle\.goalIds, ctx\.todayKey\)/);
    });

    it('is declared verify_jwt=false in config.toml', () => {
        const cfg = read('supabase/config.toml');
        expect(cfg).toMatch(/\[functions\.goal-saving-reminders\]\s+enabled = true\s+verify_jwt = false\s+entrypoint = "\.\/functions\/goal-saving-reminders\/index\.ts"/);
    });
});

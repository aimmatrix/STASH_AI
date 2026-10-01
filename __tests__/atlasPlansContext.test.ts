/**
 * Atlas's plan context (lib/atlasPlansContext.ts): the five fields the server's
 * readPlansContext reads off the atlas_chat context, built ONCE for text Atlas and
 * voice Solon from the engine result the hero shows.
 *
 *   planned_days     the days planned from today on
 *   plan_room_today  the most they can plan for today
 *   usual_daily      their number with no plan in it
 *   comeback         the comeback they started, while it is running
 *   plans_supported  false for stretch mode / an active runway
 *
 * Unknown is OMITTED, never 0 / false: the server reads a missing field as "not sent".
 * The numbers are hand-computed from the same £900-a-month user as
 * __tests__/spendPlansEngine.test.ts (nothing logged: £30 a day; 13 days from 18 Sep
 * to a 1 Oct payday, pool £390).
 */

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { readFileSync } from 'fs';
import { join } from 'path';

import { buildAtlasPlansContext } from '../lib/atlasPlansContext';
import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendTxn } from '../lib/safeToSpend';
import type { LoadedSafeToSpendInputs } from '../lib/safeToSpendInputs';
import {
    latestActiveComeback,
    plannedDaysFromRows,
    previewPlannedDay,
    type SpendPlanRow,
} from '../lib/spendPlans';
import { dayKeyFromNumber, localDayNumber } from '../utils/calendarDays';
import { readPlansContext } from '../supabase/functions/_shared/purchaseCheck';

const profile: SafeToSpendProfile = {
    monthly_budget: 900,
    monthly_income: 2000,
    pay_frequency: 'monthly',
    pay_day: 1,
    next_payday: '2026-10-01',
    working_days_only: false,
};
const stretchProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 20 } as SafeToSpendProfile;

/** Local time on 1 Sep 2026 + k days (k = 17 is Friday 18 Sep, 13 days to payday). */
const day = (k: number, hour = 12) => new Date(2026, 8, 1 + k, hour, 0, 0);
const key = (k: number) => dayKeyFromNumber(localDayNumber(day(k)));

const row = (over: Partial<SpendPlanRow>): SpendPlanRow => ({
    id: 'r', kind: 'big_day', day: key(20), ends_on: null, amount: 60, daily_amount: null, normal_daily: null,
    label: null, currency_code: 'GBP', source: 'manual', status: 'active', ...over,
});
const spendOn = (k: number, amount: number, hour = 12): SafeToSpendTxn =>
    ({ amount: -amount, category: 'Other', created_at: day(k, hour) });

function build(k: number, opts: {
    rows?: SpendPlanRow[];
    transactions?: SafeToSpendTxn[];
    profile?: SafeToSpendProfile;
    activeRunway?: boolean;
    runwayUnknown?: boolean;
    hour?: number;
    extra?: Partial<LoadedSafeToSpendInputs>;
} = {}) {
    const rows = opts.rows ?? [];
    const now = day(k, opts.hour ?? 12);
    const inputs: LoadedSafeToSpendInputs = {
        profile: opts.profile ?? profile,
        transactions: opts.transactions ?? [],
        totalLocked: 0,
        walletBalance: opts.profile === stretchProfile ? 400 : 0,
        liquidCash: opts.profile === stretchProfile ? 400 : undefined,
        homeCurrency: 'GBP',
        subscriptions: [],
        plannedDays: plannedDaysFromRows(rows, 'GBP'),
        spendPlans: rows,
        activeComeback: latestActiveComeback(rows),
        yesterdayBigDay: null,
        hasLinkedCashAccount: false,
        ...opts.extra,
    };
    const result = deriveSafeToSpend({ ...inputs, now });
    return {
        result, inputs, now,
        fields: buildAtlasPlansContext({
            result, inputs, now, currencyCode: 'GBP',
            activeRunway: opts.activeRunway === true, runwayUnknown: opts.runwayUnknown,
        }),
    };
}

describe('a budget-mode user with nothing planned', () => {
    it('is supported, plans nothing, and has room for £210 today (390 − 12 × 15)', () => {
        const { fields } = build(17);
        expect(fields).toEqual({
            plans_supported: true,
            planned_days: [],
            usual_daily: 30,
            plan_room_today: 210,
        });
        // No comeback key at all (not null: absent), so the server reads "not sent".
        expect(fields).not.toHaveProperty('comeback');
    });

    it('the room is previewPlannedDay\'s own maxAmount, the figure the card will print', () => {
        const { result, now, fields } = build(17);
        expect(fields.plan_room_today).toBe(previewPlannedDay(result, key(17), 1, [], { now }).maxAmount);
    });
});

describe('planned days', () => {
    const rows = [
        row({ id: 'a', day: key(17), amount: 60, label: 'Night out' }),
        row({ id: 'b', day: key(24), amount: 90, label: null }),
    ];

    it('lists today\'s and the coming plans in date order, with the plan-less usual number', () => {
        const { fields, result } = build(17, { rows });
        expect(fields.planned_days).toEqual([
            { date: key(17), label: 'Night out', amount: 60 },
            { date: key(24), label: null, amount: 90 },
        ]);
        // The plans moved today's headline, not the "usual" number Atlas quotes as the baseline.
        expect(result.dailyAllowance).toBeCloseTo(60, 8);
        expect(fields.usual_daily).toBe(30);
    });

    it('re-planning today never shrinks today\'s room: it is worked out without today\'s own plan', () => {
        // Friday £90 is the only OTHER plan: 390 − 90 − (13 − 1 − 1) × 15 = £135.
        expect(build(17, { rows }).fields.plan_room_today).toBe(135);
        // With no plan today at all the answer is the same.
        expect(build(17, { rows: [rows[1]] }).fields.plan_room_today).toBe(135);
    });

    it('leaves out a day that has passed and a plan in another currency', () => {
        const stale = [
            row({ id: 'old', day: key(15), amount: 80 }),
            row({ id: 'usd', day: key(19), amount: 50, currency_code: 'USD' }),
            row({ id: 'fri', day: key(24), amount: 90 }),
        ];
        expect(build(17, { rows: stale }).fields.planned_days).toEqual([{ date: key(24), label: null, amount: 90 }]);
    });

    it('what the server reads back is exactly what was built', () => {
        const { fields } = build(17, { rows });
        const read = readPlansContext({ ...fields });
        expect(read).toMatchObject({
            planned_days: [
                { date: key(17), label: 'Night out', amount: 60 },
                { date: key(24), label: null, amount: 90 },
            ],
            plan_room_today: 135,
            usual_daily: 30,
            plans_supported: true,
            comeback: null,
        });
    });
});

describe('no plan entry', () => {
    it('stretch mode (no payday cadence): unsupported, and nothing else is claimed', () => {
        const { fields, result } = build(17, { profile: stretchProfile });
        expect(result.isStretchMode).toBe(true);
        expect(fields).toEqual({ plans_supported: false });
    });

    it('an active runway: unsupported, whatever the engine would say', () => {
        expect(build(17, { activeRunway: true }).fields).toEqual({ plans_supported: false });
    });

    it('a runway read that failed is UNKNOWN: nothing is sent, not "supported" and not "unsupported"', () => {
        expect(build(17, { runwayUnknown: true }).fields).toEqual({});
    });

    it('no engine result (the loader failed): nothing is sent', () => {
        const { inputs, now } = build(17);
        expect(buildAtlasPlansContext({ result: null, inputs, now, activeRunway: false })).toEqual({});
        expect(buildAtlasPlansContext({ result: null, inputs: null, now, activeRunway: false })).toEqual({});
        const { result } = build(17);
        expect(buildAtlasPlansContext({ result, inputs: null, now, activeRunway: false })).toEqual({});
    });
});

describe('the comeback', () => {
    // A £28.75-a-day comeback that started on 19 Sep (day k = 18) and runs to 30 Sep:
    // 12 days. £20 spent on the 19th keeps that day.
    const comebackRow = (over: Partial<SpendPlanRow> = {}) =>
        row({ id: 'cb', kind: 'comeback', day: key(18), ends_on: key(29), amount: 15, daily_amount: 28.75, ...over });

    it('while it is running: day 2 of 12, 1 kept, and the daily number', () => {
        const { fields } = build(19, { rows: [comebackRow()], transactions: [spendOn(18, 20)] });
        expect(fields.comeback).toEqual({ day: 2, of: 12, kept: 1, daily_amount: 28.75 });
        expect(readPlansContext({ ...fields })?.comeback).toEqual({ day: 2, of: 12, kept: 1, daily_amount: 28.75 });
    });

    it('a day over is not kept', () => {
        const { fields } = build(19, { rows: [comebackRow()], transactions: [spendOn(18, 60)] });
        expect(fields.comeback).toMatchObject({ day: 2, of: 12, kept: 0 });
    });

    it('is not mentioned before its first day, once it has finished, or when none was started', () => {
        // Started tomorrow: there is no "day 0 of 12".
        expect(build(17, { rows: [comebackRow()] }).fields).not.toHaveProperty('comeback');
        // Ended 30 Sep; on the payday itself (1 Oct) a new cycle has begun.
        const after = build(30, { rows: [comebackRow()], extra: { profile: { ...profile, next_payday: '2026-11-01' } } });
        expect(after.fields).not.toHaveProperty('comeback');
        expect(build(19).fields).not.toHaveProperty('comeback');
    });

    it('omits the daily number rather than send 0 when the row has none', () => {
        // (A row with no deal has nothing to keep days against: kept reads 0, and no daily key is sent.)
        const { fields } = build(19, { rows: [comebackRow({ daily_amount: null })], transactions: [spendOn(18, 20)] });
        expect(fields.comeback).toEqual({ day: 2, of: 12, kept: 0 });
        expect(fields.comeback).not.toHaveProperty('daily_amount');
    });

    // The loader's window can start after the comeback did (payday or the 1st is today): the days
    // before it ride in `planHistory`, so Atlas counts the SAME days the comeback sheet does.
    it('counts the comeback\'s days from before the loader\'s window (planHistory), like the sheet', () => {
        const base = build(19, { rows: [comebackRow()], transactions: [] });
        expect(base.fields.comeback).toMatchObject({ day: 2, of: 12, kept: 1 });          // 19 Sep's £0 is kept
        // The same inputs plus the earlier day's £60 (over its £28.75): that day is missed, not read as £0.
        const withHistory = build(19, {
            rows: [comebackRow()],
            transactions: [],
            extra: { planHistory: { transactions: [spendOn(18, 60)], complete: true } },
        });
        expect(withHistory.fields.comeback).toMatchObject({ day: 2, of: 12, kept: 0 });
    });

    it('a comeback whose earlier days could not be read is not mentioned (unknown is omitted, never a guessed tally)', () => {
        const { fields } = build(19, {
            rows: [comebackRow()],
            transactions: [],
            extra: { planHistory: { transactions: [], complete: false } },
        });
        expect(fields).not.toHaveProperty('comeback');
        // Everything else about the plans is still sent.
        expect(fields.plans_supported).toBe(true);
        expect(fields.usual_daily).toBeGreaterThan(0);
    });

    it('every comeback it sends passes the server\'s own validity rules (1 ≤ day ≤ of, 0 ≤ kept ≤ day)', () => {
        for (let k = 18; k <= 29; k++) {
            const { fields } = build(k, { rows: [comebackRow()], transactions: [spendOn(18, 20)] });
            const cb = fields.comeback;
            expect(cb).toBeDefined();
            expect(readPlansContext({ ...fields })?.comeback).not.toBeNull();
            expect(cb!.day).toBeGreaterThanOrEqual(1);
            expect(cb!.day).toBeLessThanOrEqual(cb!.of);
            expect(cb!.kept).toBeLessThanOrEqual(cb!.day);
        }
    });
});

describe('text and voice build the plan fields with the SAME builder', () => {
    const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');

    it('the text chat (app/assistant/[id].tsx) builds them from its engine result and sends them', () => {
        const src = read('app/assistant/[id].tsx');
        expect(src).toContain("import { buildAtlasPlansContext, type AtlasPlansContextFields } from '../../lib/atlasPlansContext';");
        expect(src).toMatch(/const plansContext = buildAtlasPlansContext\(\{\s*result: derivedSafe,\s*inputs: stsInputs,\s*activeRunway: !!activeRunway,/);
        // Stored on the context after the goal hold (goalHeldPerDay.test.ts pins that order)...
        expect(src).toMatch(/reserveForTargets,\s*goalHoldPerDay,\s*plansContext,/);
        // ...and spread into the model payload, where an unknown field is simply absent.
        expect(src).toContain('...(context!.plansContext ?? {}),');
    });

    it('voice Solon (lib/atlasContext.ts) builds them from its engine result and sends them', () => {
        const src = read('lib/atlasContext.ts');
        expect(src).toContain("import { buildAtlasPlansContext } from './atlasPlansContext';");
        expect(src).toMatch(/const plansContext = buildAtlasPlansContext\(\{\s*result: derivedSafe,\s*inputs: stsInputs,\s*activeRunway: !!activeRunway,\s*runwayUnknown: runwayUnavailable,/);
        expect(src).toContain('...plansContext,');
    });

    it('gemini_v2 is the one place both are written into the payload', () => {
        const src = read('lib/gemini_v2.ts');
        expect(src).toContain('...plansPayload(context, moneyDp),');
        for (const field of ['planned_days', 'plan_room_today', 'usual_daily', 'comeback', 'plans_supported']) {
            expect(src).toMatch(new RegExp(`${field}\\?:`));
        }
    });
});

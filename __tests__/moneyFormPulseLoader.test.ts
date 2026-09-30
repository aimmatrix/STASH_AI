/**
 * Audit 2026-09-29 (P2): the Money Profile pulse and the PDF export quoted the
 * BUDGET engine's figure while the hero, Atlas, Solon and the audit quote the
 * Runway's when one is active. Both now apply lib/heroFigure.ts's precedence:
 * runway > engine; a failed Runway read → unavailable (never the budget number).
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/goalReserveLoader', () => ({ loadGoalReserveInputs: jest.fn() }));
jest.mock('../lib/runwayStore', () => ({ loadActiveRunwayState: jest.fn() }));

import fs from 'fs';
import path from 'path';

const mockLoadInputs = jest.fn();
jest.mock('../lib/safeToSpendInputs', () => ({
    ...jest.requireActual('../lib/safeToSpendInputs'),
    loadSafeToSpendInputs: (...a: unknown[]) => mockLoadInputs(...a),
}));

import { buildSafeToSpendInputs, computeSafeToSpend } from '../lib/safeToSpendInputs';
import { loadActiveRunwayState } from '../lib/runwayStore';
import { loadDayPulseInputs } from '../lib/moneyFormPulseLoader';
import { loadHeroFigure } from '../lib/heroFigureLoader';
import { goalHoldToday } from '../lib/heroGoalHold';

const runwayMock = loadActiveRunwayState as jest.Mock;

const profile: any = {
    monthly_budget: 900, monthly_income: 2000, currency_code: 'GBP', pay_frequency: 'monthly',
    pay_day: 1, next_payday: '2026-10-01', working_days_only: false, manual_wallet_balance: 5000, wallet_balance: 5000,
};
const RUNWAY = { todaySafeToSpend: 4, dailyAllowance: 9, tomorrowAllowance: 8, everydaySpentToday: 5, reservedForBills: 0 };

let inputs: ReturnType<typeof buildSafeToSpendInputs>;
beforeEach(() => {
    jest.useFakeTimers({ now: new Date(2026, 8, 10, 12, 0, 0), doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'] });
    inputs = buildSafeToSpendInputs({
        profile, subscriptions: [], bankAccounts: [],
        transactions: [{ amount: -12, category: 'Food', created_at: new Date(2026, 8, 10, 9).toISOString(), bank_account_id: null } as any],
        goals: [{ id: 'g', name: 'Trip', target_amount: 3650, current_amount: 0, target_date: '2027-09-01', priority: 'high', is_shared: false, created_at: new Date(2026, 7, 1).toISOString() } as any],
    });
    mockLoadInputs.mockReset().mockResolvedValue(inputs);
    runwayMock.mockReset().mockResolvedValue(null);
});
afterEach(() => jest.useRealTimers());

describe('loadDayPulseInputs — the hero\'s precedence', () => {
    it('no runway: the engine\'s allowance and spend, source budget', async () => {
        const engine = computeSafeToSpend(inputs, new Date());
        const r = (await loadDayPulseInputs('u1'))!;
        expect(r.source).toBe('budget');
        expect(r.dailyAllowance).toBe(engine.dailyAllowance);
        expect(r.todaySpending).toBe(engine.todaySpending);
        expect(r.engineDailyAllowance).toBe(engine.dailyAllowance);
    });

    it('an active runway wins: its allowance and everyday spend, not the budget figure the hero would not show', async () => {
        runwayMock.mockResolvedValue(RUNWAY);
        const engine = computeSafeToSpend(inputs, new Date());
        const r = (await loadDayPulseInputs('u1'))!;
        expect(r.source).toBe('runway');
        expect(r.dailyAllowance).toBe(9);
        expect(r.todaySpending).toBe(5);
        expect(r.dailyAllowance).not.toBe(engine.dailyAllowance);
        // The engine's own figure stays available for the goal-creation maths.
        expect(r.engineDailyAllowance).toBe(engine.dailyAllowance);
        expect(runwayMock).toHaveBeenCalledWith('u1', true); // strict: a failed read must throw
    });

    it('a FAILED runway read is unavailable (null), never the budget figure', async () => {
        runwayMock.mockRejectedValue(new Error('network'));
        expect(await loadDayPulseInputs('u1')).toBeNull();
    });

    it('goals: what TODAY loses (goalHoldToday) is separate from the stable pace (goalReservePerDay)', async () => {
        const engine = computeSafeToSpend(inputs, new Date());
        const r = (await loadDayPulseInputs('u1'))!;
        expect(r.goalHoldToday).toBeCloseTo(goalHoldToday(engine), 9);
        expect(r.existingHoldPerDay).toBeCloseTo(engine.allowanceBeforeGoalHold - engine.dailyAllowance, 9);
        expect(r.goalReservePerDay).toBe(engine.goalReservePerDay);
    });

    it('the engine inputs read failing still fails closed', async () => {
        mockLoadInputs.mockRejectedValue(new Error('boom'));
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        expect(await loadDayPulseInputs('u1')).toBeNull();
        warn.mockRestore();
    });
});

describe('loadHeroFigure (used by the pulse and the PDF)', () => {
    const data = { safeToSpend: 30, dailyAllowance: 33, monthlyBudget: 900, payCycleDaysRemaining: 20, projectedTomorrowAllowance: 31 };

    it('budget → runway → unavailable, exactly resolveHeroFigure\'s precedence', async () => {
        expect((await loadHeroFigure('u', data)).figure).toMatchObject({ source: 'budget', safeToSpend: 30 });
        runwayMock.mockResolvedValue(RUNWAY);
        expect((await loadHeroFigure('u', data)).figure).toMatchObject({ source: 'runway', safeToSpend: 4, dailyAllowance: 9 });
        runwayMock.mockRejectedValue(new Error('x'));
        expect((await loadHeroFigure('u', data)).figure).toMatchObject({ source: 'unavailable', safeToSpend: 0 });
    });
});

describe('PDF export wiring', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'ExportModal.tsx'), 'utf8');
    it('prints the hero-precedence figure, and null (a dash) when the runway read failed', () => {
        expect(src).toContain('loadHeroFigure(user.id');
        expect(src).toMatch(/heroFigure\.source === 'unavailable'\s*\?\s*null\s*:\s*heroFigure\.safeToSpend/);
        // Per-account balance ÷ days figures are budget-basis: none under a Runway / unavailable hero.
        expect(src).toContain("isCard || heroFigure.source !== 'budget'");
        // no direct engine figure as the headline any more
        expect(src).not.toMatch(/const dailySafeToSpend = computeSafeToSpend\(stsInputs, now\)\.safeToSpend/);
    });
});

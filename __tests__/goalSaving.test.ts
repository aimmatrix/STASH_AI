/**
 * __tests__/goalSaving.test.ts
 *
 * lib/goalSaving.ts is the one place a personal-goal saving is recorded (the
 * goals list "+", Home "+", the goal screen and useGoals.addSavings all call it).
 * Pinned here:
 *   - one request id per draft, REUSED after an uncertain answer, new after success;
 *   - the typed result: ok | refused (with the reason) | uncertain;
 *   - the after-effects, including "the goal crossed its target";
 *   - the review prefill (plan period remaining, partial contributions, cap at the
 *     remainder, nothing on a finished goal);
 *   - quick chips scaled per currency, the plan amount first;
 *   - the i18n module (all 7 non-English languages, no generic re-translation).
 */
import { setAccessGateRegistry } from '../lib/access/accessGateRegistry';

const mockRpc = jest.fn();
const tables: Record<string, { data: unknown; error: unknown }> = {};
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: (table: string) => {
            const c: any = {};
            for (const m of ['select', 'eq']) c[m] = () => c;
            c.maybeSingle = async () => tables[table] ?? { data: null, error: null };
            return c;
        },
    },
}));
const mockUser = jest.fn();
jest.mock('../lib/sessionUser', () => ({ getSessionUser: () => mockUser() }));
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ Analytics: { goalSavingsAdded: (...a: unknown[]) => mockTrack(...a), goalSavingNotRecorded: jest.fn() } }));
const mockNotify = jest.fn(async () => {});
jest.mock('../lib/notificationService', () => ({ scheduleGoalReachedNotification: (...a: unknown[]) => (mockNotify as any)(...a) }));
const mockConvert = jest.fn();
jest.mock('../lib/exchangeRates', () => ({ convertAmount: (...a: unknown[]) => mockConvert(...a), getExchangeRate: jest.fn() }));
const mockGoalsChanged = jest.fn();
jest.mock('../lib/goals', () => ({ emitGoalsChanged: (...a: unknown[]) => mockGoalsChanged(...a) }));
const mockInvalidate = jest.fn();
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (...a: unknown[]) => mockInvalidate(...a) }));
let mockIdSeq = 0;
jest.mock('../lib/goalPlans', () => ({
    newRequestId: () => `req-${++mockIdSeq}`,
    fetchGoalPlan: jest.fn(async () => ({ status: 'ok', plan: null })),
}));

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { GOAL_SAVING_TRANSLATIONS, GOAL_SAVING_UI_STRINGS } from '../constants/i18n/goalSavingStrings';
import { SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import type { GoalPlan } from '../lib/goalCoach/types';
import {
    UNCERTAIN_SAVING_MESSAGE,
    chipStepsFor,
    createSavingDraftKeeper,
    crossedTarget,
    isDefiniteRpcError,
    quickChipAmounts,
    recordPersonalGoalSaving,
    subscribeGoalSaved,
    suggestSavingAmount,
} from '../lib/goalSaving';
import { USER_FACING_MESSAGES } from '../lib/userFacingError';

const GOAL = { id: 'g1', user_id: 'u1', name: 'Trip', emoji: '🏖️', current_amount: 100, target_amount: 500, currency_code: 'GBP', is_shared: false, archived_at: null };

function setGoal(over: Record<string, unknown> = {}) {
    tables.goals = { data: { ...GOAL, ...over }, error: null };
}
function setProfile(over: Record<string, unknown> = {}) {
    tables.profiles = { data: { currency_code: 'GBP', manual_wallet_balance: 1000, wallet_balance: 0, ...over }, error: null };
}
const okRpc = (over: Record<string, unknown> = {}) => ({
    data: { success: true, duplicate: false, contribution_id: 'c1', recorded_amount: 20, new_total: 120, ...over },
    error: null,
});

beforeEach(() => {
    jest.clearAllMocks();
    mockIdSeq = 0;
    for (const k of Object.keys(tables)) delete tables[k];
    mockUser.mockResolvedValue({ id: 'u1' });
    setGoal();
    setProfile();
    mockRpc.mockResolvedValue(okRpc());
    jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
    setAccessGateRegistry(null);
    (console.error as jest.Mock).mockRestore?.();
});

const record = (keeper = createSavingDraftKeeper(), amount = 20, extra: Record<string, unknown> = {}) =>
    recordPersonalGoalSaving({ goalId: 'g1', amount, keeper, ...extra });

describe('the draft keeper (one request id per review)', () => {
    it('hands out the same id for the same goal until a saving is confirmed, then a new one', () => {
        const k = createSavingDraftKeeper(() => `id-${++mockIdSeq}`);
        const first = k.idFor('g1', 20);
        expect(k.idFor('g1', 20)).toBe(first);
        k.settle({ status: 'uncertain', message: 'x' });
        k.settle({ status: 'refused', reason: 'unavailable', message: 'x' });
        expect(k.idFor('g1', 20)).toBe(first);
        k.settle({ status: 'ok' } as never);
        expect(k.idFor('g1', 20)).not.toBe(first);
    });

    it('a different goal never reuses the id; reset() starts over', () => {
        const k = createSavingDraftKeeper(() => `id-${++mockIdSeq}`);
        const a = k.idFor('g1', 20);
        expect(k.idFor('g2', 20)).not.toBe(a);
        const b = k.idFor('g2', 20);
        k.reset();
        expect(k.idFor('g2', 20)).not.toBe(b);
    });
});

describe('one request id only ever means one amount', () => {
    it('a different amount gets a new id when nothing is outstanding', () => {
        const k = createSavingDraftKeeper(() => `id-${++mockIdSeq}`);
        expect(k.idFor('g1', 80)).not.toBe(k.idFor('g1', 20));
    });

    it('after a lost answer the retry repeats what was sent, even if the write landed and the checks would now refuse', async () => {
        const keeper = createSavingDraftKeeper();
        setProfile({ manual_wallet_balance: 100 });
        mockRpc.mockRejectedValueOnce(new Error('Network request failed'));
        expect((await record(keeper, 80, { expectedTotal: 100 })).status).toBe('uncertain');

        // The write landed: the total moved and the balance fell, so a fresh check would refuse.
        setGoal({ current_amount: 180 });
        setProfile({ manual_wallet_balance: 20 });
        mockRpc.mockResolvedValueOnce(okRpc({ duplicate: true, recorded_amount: 80, new_total: 180 }));
        const retried = await record(keeper, 20, { expectedTotal: 180 });

        expect(retried.status).toBe('ok');
        expect(retried.status === 'ok' && retried.recordedAmount).toBe(80);
        const [first, second] = mockRpc.mock.calls.map((c) => c[1]);
        expect(second).toEqual(first);
    });

    it('a server answer to the retry ends the hold, and the next amount is checked and sent afresh', async () => {
        const keeper = createSavingDraftKeeper();
        mockRpc.mockRejectedValueOnce(new Error('Network request failed'));
        await record(keeper, 80);
        mockRpc.mockResolvedValueOnce({ data: { error: 'goal_archived', message: 'This goal is archived.' }, error: null });
        expect((await record(keeper, 80)).status).toBe('refused');
        expect(keeper.pending('g1')).toBeNull();

        mockRpc.mockResolvedValueOnce(okRpc());
        await record(keeper, 20);
        const calls = mockRpc.mock.calls.map((c) => c[1]);
        expect(calls[2].p_source_amount).toBe(20);
        expect(calls[2].p_request_id).not.toBe(calls[0].p_request_id);
    });
});

describe('recordPersonalGoalSaving: request id across retries', () => {
    it('sends the SAME request id on retry after a lost response, then a new id for the next saving', async () => {
        const keeper = createSavingDraftKeeper();
        mockRpc.mockRejectedValueOnce(new Error('Network request failed'));
        const lost = await record(keeper);
        expect(lost.status).toBe('uncertain');
        expect(lost.status === 'uncertain' && lost.message).toBe(UNCERTAIN_SAVING_MESSAGE);

        mockRpc.mockResolvedValueOnce({ data: null, error: { code: '', message: 'TypeError: Network request failed' } });
        expect((await record(keeper)).status).toBe('uncertain');

        mockRpc.mockResolvedValueOnce(okRpc({ duplicate: true }));
        const retried = await record(keeper);
        expect(retried.status).toBe('ok');

        const ids = mockRpc.mock.calls.map((c) => c[1].p_request_id);
        expect(ids).toHaveLength(3);
        expect(new Set(ids).size).toBe(1);

        mockRpc.mockResolvedValueOnce(okRpc());
        await record(keeper);
        expect(mockRpc.mock.calls[3][1].p_request_id).not.toBe(ids[0]);
    });

    it('a timeout is uncertain too, and keeps the id', async () => {
        jest.useFakeTimers();
        try {
            const keeper = createSavingDraftKeeper();
            mockRpc.mockReturnValueOnce(new Promise(() => {}));
            const pending = record(keeper);
            await jest.advanceTimersByTimeAsync(25_000);
            expect((await pending).status).toBe('uncertain');
            expect(keeper.peek()).toBe(mockRpc.mock.calls[0][1].p_request_id);
        } finally {
            jest.useRealTimers();
        }
    });

    it('sends goal amount, typed amount and currency to the RPC', async () => {
        await record(createSavingDraftKeeper(), 20);
        expect(mockRpc).toHaveBeenCalledWith('record_personal_goal_saving', expect.objectContaining({
            p_goal_id: 'g1', p_goal_amount: 20, p_source_amount: 20, p_source_currency: 'GBP', p_exchange_rate: 1,
        }));
    });

    it('converts when the wallet currency differs from the goal currency', async () => {
        setGoal({ currency_code: 'EUR' });
        mockConvert.mockResolvedValueOnce({ converted: 23.456, rate: 1.17282 });
        await record(createSavingDraftKeeper(), 20);
        expect(mockRpc.mock.calls[0][1]).toMatchObject({ p_goal_amount: 23.46, p_source_amount: 20, p_source_currency: 'GBP', p_exchange_rate: 1.17282 });
    });
});

describe('recordPersonalGoalSaving: refused mapping (nothing recorded)', () => {
    const reasonOf = async (setup?: () => void, amount = 20) => {
        setup?.();
        const r = await record(createSavingDraftKeeper(), amount);
        return r.status === 'refused' ? r.reason : r.status;
    };

    it('access: refused before anything is read or written', async () => {
        setAccessGateRegistry({ door: () => 'subscribe', redirectsPaywall: () => true, openFor: () => {} });
        expect(await reasonOf()).toBe('access');
        expect(mockUser).not.toHaveBeenCalled();
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('insufficient balance', async () => {
        expect(await reasonOf(() => setProfile({ manual_wallet_balance: 5 }))).toBe('insufficient_balance');
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('goal complete / archived / not found / shared', async () => {
        expect(await reasonOf(() => setGoal({ current_amount: 500 }))).toBe('goal_complete');
        expect(await reasonOf(() => setGoal({ archived_at: '2026-01-01' }))).toBe('goal_archived');
        expect(await reasonOf(() => { tables.goals = { data: null, error: null }; })).toBe('goal_not_found');
        expect(await reasonOf(() => setGoal({ is_shared: true }))).toBe('shared_goal');
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('invalid amount, not signed in, unreadable data', async () => {
        expect(await reasonOf(undefined, 0)).toBe('invalid_amount');
        expect(await reasonOf(() => mockUser.mockResolvedValueOnce(null))).toBe('not_signed_in');
        expect(await reasonOf(() => { tables.profiles = { data: null, error: { code: '' } }; })).toBe('unavailable');
    });

    it('exchange rate unavailable', async () => {
        setGoal({ currency_code: 'EUR' });
        mockConvert.mockResolvedValueOnce(null);
        expect(await reasonOf()).toBe('rate_unavailable');
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('stale total: carries the fresh figure and sends nothing', async () => {
        const r = await record(createSavingDraftKeeper(), 20, { expectedTotal: 80 });
        expect(r).toMatchObject({ status: 'refused', reason: 'stale_total', freshTotal: 100 });
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it("maps the RPC's own errors", async () => {
        const cases: [string, string][] = [
            ['goal_not_found', 'goal_not_found'], ['goal_archived', 'goal_archived'],
            ['currency_mismatch', 'currency_changed'], ['invalid_amount', 'invalid_amount'],
            ['not_authenticated', 'not_signed_in'], ['something_new', 'unavailable'],
        ];
        for (const [error, reason] of cases) {
            mockRpc.mockResolvedValueOnce({ data: { error, message: 'm' }, error: null });
            expect(await reasonOf()).toBe(reason);
        }
    });

    it('a Postgres error with a code is a definite refusal, not uncertain', async () => {
        mockRpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'denied' } });
        expect(await reasonOf()).toBe('access');
        mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'missing' } });
        expect(await reasonOf()).toBe('unavailable');
        expect(isDefiniteRpcError({ code: '23514' })).toBe(true);
        expect(isDefiniteRpcError({ code: '' })).toBe(false);
        expect(isDefiniteRpcError({})).toBe(false);
    });
});

describe('recordPersonalGoalSaving: refusals only the server can see', () => {
    const run = () => recordPersonalGoalSaving({ goalId: 'g1', amount: 20, keeper: createSavingDraftKeeper(), analytics: { source: 'list' } } as never);

    it('the access pilot refusal (PT402) reads as access, not "try again"', async () => {
        mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PT402', message: 'access_required' } });
        expect(await run()).toMatchObject({ status: 'refused', reason: 'access', message: USER_FACING_MESSAGES.accessRequired });
    });

    it('a balance that moved since the read names what is really there', async () => {
        mockRpc.mockResolvedValueOnce({ data: { error: 'insufficient_balance', available: 7.5 }, error: null });
        const res = await run();
        expect(res).toMatchObject({ status: 'refused', reason: 'insufficient_balance' });
        expect((res as { message: string }).message).toContain('7.50');
    });

    it('a goal reached on another device is refused as complete', async () => {
        mockRpc.mockResolvedValueOnce({ data: { error: 'goal_complete' }, error: null });
        expect(await run()).toMatchObject({ status: 'refused', reason: 'goal_complete' });
    });
});

describe('recordPersonalGoalSaving: after-effects on ok', () => {
    it('refreshes dashboard + goals, tells listeners, tracks, and stays quiet when the target is not crossed', async () => {
        const heard: unknown[] = [];
        const off = subscribeGoalSaved((e) => heard.push(e));
        const r = await record(createSavingDraftKeeper(), 20, { analytics: { source: 'custom', priority: 'high' } });
        off();
        expect(r).toMatchObject({ status: 'ok', recordedAmount: 20, previousTotal: 100, newTotal: 120, goalReached: false, duplicate: false, contributionId: 'c1' });
        expect(mockInvalidate).toHaveBeenCalledWith('goal-savings');
        expect(mockGoalsChanged).toHaveBeenCalledWith({ reason: 'contribution_changed', goalId: 'g1' });
        expect(mockTrack).toHaveBeenCalledWith(expect.objectContaining({ is_shared: false, source: 'custom', amount_bucket: '10_49', priority: 'high' }));
        expect(mockNotify).not.toHaveBeenCalled();
        expect(heard).toHaveLength(1);
    });

    it('fires the Goal Reached notification once, when the contribution crosses the target', async () => {
        setGoal({ current_amount: 480 });
        mockRpc.mockResolvedValueOnce(okRpc({ recorded_amount: 20, new_total: 500 }));
        const r = await record();
        expect(r).toMatchObject({ status: 'ok', goalReached: true, previousTotal: 480, newTotal: 500 });
        expect(mockNotify).toHaveBeenCalledTimes(1);
        expect(mockNotify).toHaveBeenCalledWith('Trip', '🏖️', 'g1');
    });

    it('a replay does not double-count analytics, and still reports the crossing it never saw', async () => {
        setGoal({ current_amount: 490 });
        mockRpc.mockResolvedValueOnce(okRpc({ duplicate: true, recorded_amount: 20, new_total: 510 }));
        const r = await record();
        expect(r).toMatchObject({ status: 'ok', duplicate: true, goalReached: true });
        expect(mockTrack).not.toHaveBeenCalled();
    });

    it('nothing runs for a refused or uncertain result', async () => {
        mockRpc.mockRejectedValueOnce(new Error('offline'));
        await record();
        setProfile({ manual_wallet_balance: 1 });
        await record();
        expect(mockInvalidate).not.toHaveBeenCalled();
        expect(mockGoalsChanged).not.toHaveBeenCalled();
        expect(mockNotify).not.toHaveBeenCalled();
    });

    it('crossedTarget', () => {
        expect(crossedTarget(480, 500, 500)).toBe(true);
        expect(crossedTarget(500, 520, 500)).toBe(false);
        expect(crossedTarget(10, 20, 500)).toBe(false);
        expect(crossedTarget(0, 10, 0)).toBe(false);
    });
});

describe('suggestSavingAmount (review prefill)', () => {
    const plan = (over: Partial<GoalPlan> = {}): GoalPlan => ({
        id: 'p1', goalId: 'g1', userId: 'u1', amount: 50, currency: 'GBP', cadence: 'weekly', firstDueDate: '2026-11-02',
        checkpointAmount: null, reason: null, constraintNote: null, reminders: 'in_app', snoozedUntil: null, revision: 1,
        acceptedAt: '2026-10-20T12:00:00.000Z', updatedAt: '2026-10-20T12:00:00.000Z', ...over,
    });
    const goal = { target_amount: 500, current_amount: 100, currency: 'GBP' };
    const today = '2026-11-05'; // the period began on Monday 2 Nov
    const at = (day: string, amount: number) => ({ amount, created_at: `${day}T12:00:00.000Z` });

    it('no plan: nothing to prefill and no plan chip', () => {
        expect(suggestSavingAmount({ plan: null, goal, activity: [], todayKey: today })).toEqual({ planAmount: null, dueAmount: 0 });
    });

    it('a plan with nothing recorded this period: the whole plan amount', () => {
        expect(suggestSavingAmount({ plan: plan(), goal, activity: [], todayKey: today })).toEqual({ planAmount: 50, dueAmount: 50 });
    });

    it('a partial contribution in the period is taken off', () => {
        const s = suggestSavingAmount({ plan: plan(), goal, activity: [at('2026-11-03', 20)], todayKey: today });
        expect(s).toEqual({ planAmount: 50, dueAmount: 30 });
    });

    it('contributions before the period began do not count', () => {
        const s = suggestSavingAmount({ plan: plan(), goal, activity: [at('2026-10-30', 50)], todayKey: today });
        expect(s.dueAmount).toBe(50);
    });

    it('a period already covered suggests nothing, but the plan chip stays', () => {
        const s = suggestSavingAmount({ plan: plan(), goal, activity: [at('2026-11-02', 30), at('2026-11-04', 25)], todayKey: today });
        expect(s).toEqual({ planAmount: 50, dueAmount: 0 });
    });

    it('is capped at what the goal still needs', () => {
        const s = suggestSavingAmount({ plan: plan(), goal: { ...goal, current_amount: 480 }, activity: [], todayKey: today });
        expect(s).toEqual({ planAmount: 20, dueAmount: 20 });
        const partial = suggestSavingAmount({ plan: plan(), goal: { ...goal, current_amount: 480 }, activity: [at('2026-11-03', 5)], todayKey: today });
        expect(partial.dueAmount).toBe(20);
    });

    it('a completed goal never gets a positive suggestion', () => {
        expect(suggestSavingAmount({ plan: plan(), goal: { ...goal, current_amount: 500 }, activity: [], todayKey: today })).toEqual({ planAmount: null, dueAmount: 0 });
        expect(suggestSavingAmount({ plan: plan(), goal: { ...goal, current_amount: 650 }, activity: [], todayKey: today }).dueAmount).toBe(0);
    });

    it('before the first due date, contributions since the plan was accepted count', () => {
        const p = plan({ firstDueDate: '2026-11-20' });
        expect(suggestSavingAmount({ plan: p, goal, activity: [at('2026-10-25', 15)], todayKey: today }).dueAmount).toBe(35);
        expect(suggestSavingAmount({ plan: p, goal, activity: [at('2026-10-10', 15)], todayKey: today }).dueAmount).toBe(50);
    });

    it('"when money comes in" plans count only today', () => {
        const p = plan({ cadence: 'when_paid', firstDueDate: null });
        expect(suggestSavingAmount({ plan: p, goal, activity: [at('2026-11-03', 50)], todayKey: today }).dueAmount).toBe(50);
        expect(suggestSavingAmount({ plan: p, goal, activity: [at('2026-11-05', 20)], todayKey: today }).dueAmount).toBe(30);
    });

    it('unreadable contributions still suggest the plan amount', () => {
        expect(suggestSavingAmount({ plan: plan(), goal, activity: null, todayKey: today }).dueAmount).toBe(50);
    });

    it('uses the currency minor unit (OMR has 3 decimals)', () => {
        const s = suggestSavingAmount({ plan: plan({ amount: 12.345, currency: 'OMR' }), goal: { target_amount: 100, current_amount: 0, currency: 'OMR' }, activity: [], todayKey: today });
        expect(s.dueAmount).toBe(12.345);
    });
});

describe('quickChipAmounts (scaled per currency)', () => {
    it('keeps 10 / 25 / 50 for GBP, EUR and USD', () => {
        for (const currency of ['GBP', 'EUR', 'USD']) {
            expect(quickChipAmounts({ currency }).map((c) => c.amount)).toEqual([10, 25, 50]);
        }
    });

    it('scales with the currency instead of a fixed 10 / 25 / 50', () => {
        expect(quickChipAmounts({ currency: 'NGN' }).map((c) => c.amount)).toEqual([10000, 25000, 50000]);
        expect(quickChipAmounts({ currency: 'OMR' }).map((c) => c.amount)).toEqual([5, 10, 25]);
        expect(quickChipAmounts({ currency: 'TRY' }).map((c) => c.amount)).toEqual([500, 1000, 2500]);
        expect(quickChipAmounts({ currency: 'AED' }).map((c) => c.amount)).toEqual([50, 100, 250]);
    });

    it('every supported currency has ascending steps (unknown ones fall back to 10 / 25 / 50)', () => {
        for (const code of Object.keys(SUPPORTED_CURRENCIES)) {
            const steps = chipStepsFor(code);
            expect(steps).toHaveLength(3);
            expect(steps[0]).toBeLessThan(steps[1]);
            expect(steps[1]).toBeLessThan(steps[2]);
        }
        expect(chipStepsFor('XYZ')).toEqual([10, 25, 50]);
    });

    it('the first chip is the plan amount; the rest follow, de-duplicated and capped at three', () => {
        const chips = quickChipAmounts({ currency: 'GBP', planAmount: 18 });
        expect(chips).toEqual([{ amount: 18, isPlan: true }, { amount: 10, isPlan: false }, { amount: 25, isPlan: false }]);
        expect(quickChipAmounts({ currency: 'GBP', planAmount: 25 }).map((c) => c.amount)).toEqual([25, 10, 50]);
        expect(quickChipAmounts({ currency: 'GBP', planAmount: 25 })[0].isPlan).toBe(true);
    });

    it('drops steps that would overshoot the remainder, and offers the remainder when nothing else fits', () => {
        expect(quickChipAmounts({ currency: 'GBP', remaining: 30 }).map((c) => c.amount)).toEqual([10, 25]);
        expect(quickChipAmounts({ currency: 'GBP', remaining: 8 }).map((c) => c.amount)).toEqual([8]);
        expect(quickChipAmounts({ currency: 'GBP', remaining: 8, planAmount: 20 })[0]).toEqual({ amount: 8, isPlan: true });
    });

    it('a completed goal has no chips', () => {
        expect(quickChipAmounts({ currency: 'GBP', remaining: 0, planAmount: 20 })).toEqual([]);
    });
});

describe('goal saving copy (i18n)', () => {
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

    it('declares each source once', () => {
        expect(new Set(GOAL_SAVING_UI_STRINGS).size).toBe(GOAL_SAVING_UI_STRINGS.length);
    });

    it.each(NON_ENGLISH)('is translated in %s, keeps its {tokens}, and reaches the rendered table', (lang) => {
        const dict = GOAL_SAVING_TRANSLATIONS[lang] ?? {};
        const rendered = getAutoTranslations(lang);
        for (const source of GOAL_SAVING_UI_STRINGS) {
            const translated = dict[source];
            expect(typeof translated).toBe('string');
            expect(translated).not.toBe(source);
            expect(rendered[source]).toBe(translated);
            const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
            expect(tokens(translated)).toBe(tokens(source));
        }
        expect(Object.keys(dict).filter((k) => !(GOAL_SAVING_UI_STRINGS as readonly string[]).includes(k))).toEqual([]);
    });

    it('never says save or move money in the confirm copy', () => {
        expect(GOAL_SAVING_UI_STRINGS).toContain('Record savings');
        expect(GOAL_SAVING_UI_STRINGS).toContain("Record money you've already set aside. Stash doesn't move money.");
    });
});

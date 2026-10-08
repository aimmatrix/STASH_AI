/**
 * lib/goalPlans.ts + lib/goalCoach/atlasFacts.ts — plan reads never cross
 * accounts, writes map conflicts and missing backends honestly, and a shared
 * goal's private reason never reaches Atlas facts.
 */
jest.mock('expo-calendar', () => ({ requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn() }));
const mockRpc = jest.fn();
let mockRows: unknown[] = [];
let mockReadError: { code: string } | null = null;
jest.mock('../lib/supabase', () => {
    const chain: Record<string, unknown> = {};
    const thenable = () => Promise.resolve({ data: mockRows, error: mockReadError });
    for (const k of ['select', 'eq', 'in']) chain[k] = () => chain;
    chain.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => thenable().then(res, rej);
    chain.maybeSingle = async () => ({ data: (mockRows as unknown[])[0] ?? null, error: mockReadError });
    return { supabase: { from: () => chain, rpc: (...a: unknown[]) => mockRpc(...a) } };
});

import { fetchGoalPlan, fetchGoalPlans, mapPlanRow, saveGoalPlan } from '../lib/goalPlans';
import { goalPlanFactsForAtlas } from '../lib/goalCoach/atlasFacts';

const row = (over: Record<string, unknown> = {}) => ({
    id: 'p1', goal_id: 'g1', user_id: 'u1', amount: '20.000', currency_code: 'GBP', cadence: 'weekly',
    first_due_date: '2026-10-08', checkpoint_amount: null, reason: 'Trip with my sister', constraint_note: null,
    reminders: 'in_app', snoozed_until: null, status: 'active', revision: 2,
    accepted_at: '2026-10-08T09:00:00Z', updated_at: '2026-10-08T09:00:00Z', ...over,
});

beforeEach(() => { mockRows = []; mockReadError = null; mockRpc.mockReset(); });

describe('reads', () => {
    it('maps an active row and drops cleared or malformed ones', () => {
        expect(mapPlanRow(row())?.amount).toBe(20);
        expect(mapPlanRow(row({ status: 'cleared' }))).toBeNull();
        expect(mapPlanRow(row({ cadence: 'daily' }))).toBeNull();
        expect(mapPlanRow(row({ amount: '0' }))).toBeNull();
    });

    it('never returns another account\'s row', async () => {
        mockRows = [row({ user_id: 'someone-else' })];
        expect(await fetchGoalPlan('u1', 'g1')).toEqual({ status: 'ok', plan: null });
        expect((await fetchGoalPlans('u1'))?.size).toBe(0);
    });

    it('distinguishes a missing backend from a failed read', async () => {
        mockReadError = { code: '42P01' };
        expect(await fetchGoalPlan('u1', 'g1')).toEqual({ status: 'unavailable' });
        mockReadError = { code: '500' };
        expect(await fetchGoalPlan('u1', 'g1')).toEqual({ status: 'error' });
        expect(await fetchGoalPlans('u1')).toBeNull();
    });
});

describe('writes', () => {
    const draft = { amount: 20, cadence: 'weekly' as const, firstDueDate: '2026-10-08', checkpointAmount: null, reason: null, constraintNote: null, reminders: 'in_app' as const };

    it('sends the reviewed revision and the request id', async () => {
        mockRpc.mockResolvedValueOnce({ data: { success: true, duplicate: false, plan: row({ revision: 3 }) }, error: null });
        const res = await saveGoalPlan({ goalId: 'g1', draft, expectedRevision: 2, requestId: 'r1' });
        expect(mockRpc).toHaveBeenCalledWith('save_goal_plan', expect.objectContaining({ p_expected_revision: 2, p_request_id: 'r1', p_first_due_date: '2026-10-08' }));
        expect(res).toMatchObject({ status: 'saved', duplicate: false });
    });

    it('a when-paid plan never sends a date', async () => {
        mockRpc.mockResolvedValueOnce({ data: { success: true, plan: row({ cadence: 'when_paid', first_due_date: null }) }, error: null });
        await saveGoalPlan({ goalId: 'g1', draft: { ...draft, cadence: 'when_paid' }, expectedRevision: null, requestId: 'r2' });
        expect(mockRpc.mock.calls[0][1].p_first_due_date).toBeNull();
    });

    it('maps a revision conflict (with the newer plan) and a missing RPC', async () => {
        mockRpc.mockResolvedValueOnce({ data: { error: 'revision_conflict', plan: row({ revision: 5 }) }, error: null });
        expect(await saveGoalPlan({ goalId: 'g1', draft, expectedRevision: 2, requestId: 'r3' })).toMatchObject({ status: 'conflict', plan: { revision: 5 } });
        mockRpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } });
        expect(await saveGoalPlan({ goalId: 'g1', draft, expectedRevision: 2, requestId: 'r4' })).toEqual({ status: 'unavailable' });
    });
});

describe('goalPlanFactsForAtlas', () => {
    const plan = mapPlanRow(row())!;

    it('keeps required / affordable / agreed / recorded apart and marks capacity unknown without inputs', () => {
        const facts = goalPlanFactsForAtlas({
            goals: [{ id: 'g1', target_amount: 300, current_amount: 120, target_date: null, is_shared: false, currency_code: 'GBP' }],
            plans: new Map([['g1', plan]]),
            stsInputs: null,
            homeCurrency: 'GBP',
            todayKey: '2026-10-09',
        })!;
        expect(facts.g1).toMatchObject({ required: null, affordable: null, capacity: 'unknown', agreed: 20, agreed_cadence: 'weekly', recorded: 120, looking_forward_to: 'Trip with my sister' });
    });

    it('never includes a shared goal\'s private reason', () => {
        const facts = goalPlanFactsForAtlas({
            goals: [{ id: 'g1', target_amount: 300, current_amount: 120, is_shared: true, currency_code: 'GBP' }],
            plans: new Map([['g1', plan]]),
            stsInputs: null,
            homeCurrency: 'GBP',
            todayKey: '2026-10-09',
        })!;
        expect(facts.g1.looking_forward_to).toBeUndefined();
    });

    it('omits finished goals', () => {
        expect(goalPlanFactsForAtlas({
            goals: [{ id: 'g1', target_amount: 300, current_amount: 300 }],
            plans: null, stsInputs: null, homeCurrency: 'GBP', todayKey: '2026-10-09',
        })).toBeUndefined();
    });
});

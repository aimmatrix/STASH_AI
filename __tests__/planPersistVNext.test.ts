/**
 * savePlan for a vNext draft (lib/plan/planPersist.ts + lib/plan/planBills.ts)
 * and the weekly_plans adapter it writes through (lib/plan/planRecovery.ts).
 *
 * What must hold: the ledger nets to the typed balance (overdrawn included);
 * money kept outside the plan is the saved reserve, never a budget; the budget
 * step's split becomes category limits only while it fits what is left; confirmed
 * bills are dated commitments and estimates/assumed dates are estimate rows;
 * an existing account is never touched; the optional vNext columns are written
 * only for vNext and dropped (not the save) when the table does not have them.
 */

process.env.TZ = 'Europe/London';

type Row = Record<string, unknown>;
const mockDb = {
    completed: false,
    profileExists: true,
    transactions: [] as Row[],
    planned: [] as Row[],
    weeklyUpserts: [] as Row[],
    profileUpdates: [] as Row[],
    categoryUpserts: [] as Row[],
    /** The live weekly_plans table has no vNext columns yet (migration not applied). */
    weeklyMissingColumns: true,
};

jest.mock('../lib/supabase', () => {
    const chain = (table: string) => {
        const eqs: Record<string, unknown> = {};
        let op: 'select' | 'update' | 'delete' = 'select';
        let patch: Row = {};
        const b: Record<string, unknown> = {
            select: () => b,
            eq: (k: string, v: unknown) => { eqs[k] = v; return b; },
            like: () => b,
            in: () => b,
            limit: async () => ({ data: table === 'transactions' ? mockDb.transactions.filter((r) => r.merchant === eqs.merchant) : [], error: null }),
            maybeSingle: async () => ({ data: mockDb.profileExists ? { has_completed_onboarding: mockDb.completed } : null, error: null }),
            delete: () => { op = 'delete'; return b; },
            update: (row: Row) => { op = 'update'; patch = row; if (table === 'profiles') mockDb.profileUpdates.push(row); return b; },
            insert: async (row: Row | Row[]) => { (Array.isArray(row) ? row : [row]).forEach((r) => mockDb.transactions.push(r)); return { error: null }; },
            upsert: async (rows: Row | Row[]) => {
                if (table === 'planned_cashflows') mockDb.planned = rows as Row[];
                if (table === 'category_budgets') mockDb.categoryUpserts = rows as Row[];
                if (table === 'weekly_plans') {
                    const row = rows as Row;
                    if (mockDb.weeklyMissingColumns && ('onboarding_flow' in row || 'bills_unknown' in row)) {
                        return { error: { code: 'PGRST204', message: "Could not find the 'bills_unknown' column of 'weekly_plans' in the schema cache" } };
                    }
                    mockDb.weeklyUpserts.push(row);
                }
                return { error: null };
            },
            then: (resolve: (v: unknown) => void) => {
                if (op === 'update' && table === 'transactions') mockDb.transactions.forEach((r) => Object.assign(r, patch));
                resolve({ data: [], error: null });
            },
        };
        return b;
    };
    return { supabase: { from: (t: string) => chain(t) } };
});

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PlanDraft } from '../components/onboarding/plan/types';
import { emptyBill, type PlanBill } from '../lib/plan/planBills';
import { emptyDraft } from '../lib/plan/planDraft';
import { readPlanHome } from '../lib/plan/planHome';
import { savePlan } from '../lib/plan/planPersist';
import { addDaysIso } from '../lib/plan/planMath';

const TODAY = '2026-10-23';
const END = addDaysIso(TODAY, 10);

const bill = (over: Partial<PlanBill>): PlanBill => ({ ...emptyBill('rent', 'b-rent'), amount: 200, amountBasis: 'entered', due: '2026-10-28', dueBasis: 'entered', ...over });
const draft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
    ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
    variant: 'vnext', vnextVersion: 1, screen: 'save', balanceText: '500', reserveText: '100',
    endDate: END, dateMode: 'date', dateAnswered: true, bills: [bill({})], billsAnswer: 'listed',
    ...over,
});

beforeEach(async () => {
    Object.assign(mockDb, {
        completed: false, profileExists: true, transactions: [], planned: [], weeklyUpserts: [],
        profileUpdates: [], categoryUpserts: [], weeklyMissingColumns: true,
    });
    await AsyncStorage.clear();
});

describe('savePlan for vNext', () => {
    it('writes the typed balance, the reserve and dated bills, then the profile', async () => {
        expect(await savePlan('u1', draft(), { today: TODAY })).toBe(true);
        expect(mockDb.transactions).toEqual([expect.objectContaining({ merchant: 'Starting Balance', amount: 500, type: 'income' })]);
        expect(mockDb.planned).toEqual([expect.objectContaining({
            origin_key: 'weekly-plan:bill-row:b-rent:0', amount: 200, due_date: '2026-10-28', source: 'rent', status: 'planned',
        })]);
        expect(mockDb.weeklyUpserts[0]).toMatchObject({ protected_amount: 100, payments_mode: 'added', date_mode: 'date', end_date: END });
        const profile = mockDb.profileUpdates[mockDb.profileUpdates.length - 1];
        expect(profile).toMatchObject({ manual_wallet_balance: 500, monthly_budget: 0, next_payday: END, has_completed_onboarding: true, income_mode: 'irregular' });
    });

    // The budget step (VNextBudgetScreen, owner 27 Oct): £500 − £100 kept aside − £200 rent = £200 to split.
    it('writes the budget step\'s split as category limits and a monthly budget, with the rent under Housing', async () => {
        const split = { Food: 90, Transport: 40, Entertainment: 40, Other: 30 };
        expect(await savePlan('u1', draft({ categoryBudget: split }), { today: TODAY })).toBe(true);
        const limit = (name: string) => Number(mockDb.categoryUpserts.find((r) => r.category_name === name)?.monthly_limit);
        for (const name of ['Food', 'Transport', 'Entertainment', 'Other', 'Housing']) expect(limit(name)).toBeGreaterThan(0);
        expect(limit('Food')).toBeGreaterThan(limit('Transport'));
        const profile = mockDb.profileUpdates[mockDb.profileUpdates.length - 1];
        expect(Number(profile.monthly_budget)).toBeGreaterThan(0);
    });

    it('accepts a split that plans less than is left', async () => {
        expect(await savePlan('u1', draft({ categoryBudget: { Food: 50, Transport: 0, Entertainment: 0, Other: 0 } }), { today: TODAY })).toBe(true);
        expect(Number(mockDb.profileUpdates[mockDb.profileUpdates.length - 1].monthly_budget)).toBeGreaterThan(0);
    });

    it('drops a split that no longer fits the plan instead of failing the save', async () => {
        expect(await savePlan('u1', draft({ categoryBudget: { Food: 150, Transport: 50, Entertainment: 50, Other: 0 } }), { today: TODAY })).toBe(true);
        expect(mockDb.categoryUpserts.every((r) => Number(r.monthly_limit) === 0)).toBe(true);
        expect(mockDb.profileUpdates[mockDb.profileUpdates.length - 1]).toMatchObject({ monthly_budget: 0 });
    });

    it('saves estimates and undated bills as estimate rows, keeping a known date', async () => {
        await savePlan('u1', draft({ bills: [
            bill({ id: 'b-est', amountBasis: 'estimate' }),
            bill({ id: 'b-nodate', kind: 'bills', due: null, dueBasis: null }),
        ] }), { today: TODAY });
        expect(mockDb.planned).toEqual(expect.arrayContaining([
            expect.objectContaining({ origin_key: 'weekly-plan:estimate:bill-est:b-est:0', due_date: '2026-10-28' }),
            expect.objectContaining({ origin_key: 'weekly-plan:estimate:bill-est:b-nodate:0', due_date: END, source: 'bill' }),
        ]));
    });

    it('an estimate already past its date (a resumed draft) is saved as due today, so Home still reserves it', async () => {
        await savePlan('u1', draft({ bills: [bill({ amountBasis: 'estimate', due: addDaysIso(TODAY, -2) })] }), { today: TODAY });
        expect(mockDb.planned).toEqual([expect.objectContaining({ origin_key: expect.stringMatching(/^weekly-plan:estimate:/), due_date: TODAY })]);
    });

    it('an overdrawn balance is written as it is, never clamped to zero', async () => {
        await savePlan('u1', draft({ balanceText: '-50', reserveText: '', bills: [], billsAnswer: 'none' }), { today: TODAY });
        expect(mockDb.transactions).toEqual([expect.objectContaining({ merchant: 'Starting Balance', amount: -50, type: 'expense' })]);
        expect(mockDb.profileUpdates[mockDb.profileUpdates.length - 1]).toMatchObject({ manual_wallet_balance: -50 });
    });

    it('a chosen planning period is not saved as a payday', async () => {
        await savePlan('u1', draft({ dateMode: 'target' }), { today: TODAY });
        expect(mockDb.profileUpdates[mockDb.profileUpdates.length - 1]).toMatchObject({ next_payday: null, stretch_horizon_days: 10 });
        expect(mockDb.weeklyUpserts[0]).toMatchObject({ date_mode: 'target', end_date: END });
    });

    it('refuses what the reveal never offers to save', async () => {
        await expect(savePlan('u1', draft({ billsAnswer: null }), { today: TODAY })).rejects.toThrow('plan_save_failed');
        await expect(savePlan('u1', draft({ reserveText: '900' }), { today: TODAY })).rejects.toThrow('plan_save_failed');
        await expect(savePlan('u1', draft({ dateAnswered: false }), { today: TODAY })).rejects.toThrow('plan_save_failed');
        expect(mockDb.transactions).toEqual([]);
    });

    it('never writes over an account that already finished onboarding', async () => {
        mockDb.completed = true;
        expect(await savePlan('u1', draft(), { today: TODAY })).toBe(false);
        expect(mockDb.transactions).toEqual([]);
        expect(mockDb.profileUpdates).toEqual([]);
    });

    it('a retry does not add a second Starting Balance', async () => {
        await savePlan('u1', draft(), { today: TODAY });
        await savePlan('u1', draft({ balanceText: '480' }), { today: TODAY });
        const starts = mockDb.transactions.filter((r) => r.merchant === 'Starting Balance');
        expect(starts).toHaveLength(1);
        expect(starts[0]).toMatchObject({ amount: 480 });
    });
});

describe('the weekly_plans adapter', () => {
    it('drops only the vNext columns while the table lacks them, and keeps them on the device', async () => {
        await savePlan('u1', draft({ bills: [bill({}), emptyBill('bills', 'b-unknown')] }), { today: TODAY });
        expect(mockDb.weeklyUpserts).toHaveLength(1);
        expect(mockDb.weeklyUpserts[0]).not.toHaveProperty('bills_unknown');
        expect(await readPlanHome()).toMatchObject({ userId: 'u1', flow: 'vnext', billsUnknown: true, openingBalance: 500, protectedAmount: 100 });
    });

    it('keeps when the balance was stated on the device, never later than the save', async () => {
        await savePlan('u1', draft({ balanceAt: '2026-10-20T08:00:00.000Z' }), { today: TODAY });
        expect(await readPlanHome()).toMatchObject({ openingBalance: 500, openingBalanceAt: '2026-10-20T08:00:00.000Z' });
        await AsyncStorage.clear();
        mockDb.weeklyUpserts.length = 0;
        await savePlan('u1', draft({ balanceAt: '2999-01-01T00:00:00.000Z' }), { today: TODAY });
        const saved = await readPlanHome();
        expect(saved?.openingBalanceAt).toBe(saved?.savedAt);
    });

    it('writes them once the migration is applied', async () => {
        mockDb.weeklyMissingColumns = false;
        await savePlan('u1', draft(), { today: TODAY });
        expect(mockDb.weeklyUpserts[0]).toMatchObject({ onboarding_flow: 'vnext', bills_unknown: false });
    });
});

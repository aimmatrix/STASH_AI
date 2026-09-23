/**
 * __tests__/planPersist.test.ts
 *
 * savePlan parses the balance with lib/parseMoneyInput, not parseFloat: a
 * comma-decimal locale types "1.234,56" for £1,234.56, and parseFloat would
 * have flushed £1 onto the wallet. An unparseable non-empty balance is a
 * corrupt draft and must fail loudly rather than seed a guessed number.
 */

const inserted: Record<string, unknown>[] = [];
const updated: Record<string, unknown>[] = [];
const mockState = { categoryFailure: false, savedCategories: [] as Record<string, unknown>[], paymentFailure: false, profileFailure: false, readFailure: false, completed: false, savedPayments: [] as Record<string, unknown>[] };

jest.mock('../lib/supabase', () => {
    const chain = (table: string): Record<string, unknown> => {
        const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            like: () => builder,
            in: () => builder,
            delete: () => builder,
            limit: async () => ({ data: [], error: mockState.readFailure ? new Error('offline') : null }),
            maybeSingle: async () => ({ data: { has_completed_onboarding: mockState.completed }, error: mockState.readFailure ? new Error('offline') : null }),
            upsert: async (rows: unknown) => {
                if (table === 'category_budgets') {
                    if (mockState.categoryFailure) return { error: new Error('category write failed') };
                    mockState.savedCategories = rows as Record<string, unknown>[];
                }
                if (table === 'planned_cashflows') {
                    if (mockState.paymentFailure) return { error: new Error('payment write failed') };
                    mockState.savedPayments = rows as Record<string, unknown>[];
                }
                return { error: null };
            },
            insert: async (row: Record<string, unknown>) => {
                inserted.push({ table, ...row });
                return { error: null };
            },
            update: (row: Record<string, unknown>) => {
                if (table === 'profiles' && mockState.profileFailure) {
                    return { eq: async () => ({ error: new Error('profile write failed') }) };
                }
                updated.push({ table, ...row });
                if (row.has_completed_onboarding) mockState.completed = true;
                return builder;
            },
            then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
        };
        return builder;
    };
    return { supabase: { from: (table: string) => chain(table) } };
});

import { suggestCategoryBudget } from '../lib/plan/planBudgetBuilder';
import { savePlan } from '../lib/plan/planPersist';
import { subscribeToProfileChanges } from '../lib/profileEvents';
import type { PlanDraft } from '../components/onboarding/plan/types';

const TODAY = '2026-09-07';

const draftWith = (balanceText: string): PlanDraft => ({
    version: 1,
    screen: 'save',
    currencyCode: 'EUR',
    currencySymbol: '€',
    languageCode: 'de',
    balanceText,
    endDate: '2026-10-05',
    dateMode: 'date',
    incomeContext: [],
    payments: [],
    paymentsMode: 'none',
    statement: null,
    signupAwaitingConfirm: false,
    signupEmail: '',
    updatedAt: `${TODAY}T00:00:00.000Z`,
});

beforeEach(() => {
    inserted.length = 0;
    updated.length = 0;
    mockState.paymentFailure = false;
    mockState.profileFailure = false;
    mockState.categoryFailure = false;
    mockState.savedCategories = [];
    mockState.readFailure = false;
    mockState.completed = false;
    mockState.savedPayments = [];
});

describe('savePlan balance parsing', () => {
    it('reads a comma-decimal amount as 1234.56, not 1', async () => {
        await savePlan('user-1', draftWith('1.234,56'), { today: TODAY });

        expect(inserted[0]).toMatchObject({ table: 'transactions', amount: 1234.56, type: 'income' });
        expect(updated[0]).toMatchObject({ table: 'profiles', manual_wallet_balance: 1234.56 });
    });

    it('rejects a missing balance instead of inventing zero', async () => {
        await expect(savePlan('user-1', draftWith(''), { today: TODAY })).rejects.toThrow('plan_save_failed');

        expect(inserted).toHaveLength(0);
        expect(updated).toHaveLength(0);
    });

    it('refuses a corrupt balance rather than seeding a guess', async () => {
        await expect(savePlan('user-1', draftWith('abc'), { today: TODAY }))
            .rejects.toThrow('plan_save_failed');
        expect(inserted).toHaveLength(0);
        expect(updated).toHaveLength(0);
    });
});

const rentDraft = (): PlanDraft => ({ ...draftWith('1200'), paymentsMode: 'added', payments: [
    { id: 'rent-1', name: 'Rent', amount: 600, due: '2026-09-15', kind: 'rent', source: 'manual' },
    { id: 'rent-2', name: 'Rent', amount: 300, due: '2026-10-01', kind: 'rent', source: 'manual' },
] });

test('payment failure leaves onboarding incomplete and retry saves both dated rent instalments', async () => {
    mockState.paymentFailure = true;
    await expect(savePlan('user-1', rentDraft(), { today: TODAY })).rejects.toThrow();
    expect(mockState.completed).toBe(false);
    mockState.paymentFailure = false;
    await savePlan('user-1', rentDraft(), { today: TODAY });
    expect(mockState.completed).toBe(true);
    expect(mockState.savedPayments).toHaveLength(2);
    expect(mockState.savedPayments[0]).toMatchObject({ origin_key: 'weekly-plan:rent-1', due_date: '2026-09-15', source: 'rent' });
    expect(mockState.savedPayments[1]).toMatchObject({ origin_key: 'weekly-plan:rent-2', due_date: '2026-10-01' });
    expect(inserted.every(row => row.table === 'transactions')).toBe(true);
});

test('an unreadable profile fails before any writes', async () => {
    mockState.readFailure = true;
    await expect(savePlan('user-1', rentDraft(), { today: TODAY })).rejects.toThrow();
    expect(inserted).toHaveLength(0);
    expect(updated).toHaveLength(0);
});

test('skipped payments are not silently persisted as commitments', async () => {
    await savePlan('user-1', { ...rentDraft(), paymentsMode: 'later' }, { today: TODAY });
    expect(mockState.savedPayments).toHaveLength(0);
});

test('expired dates fail before writes', async () => {
    await expect(savePlan('user-1', { ...rentDraft(), endDate: TODAY }, { today: TODAY })).rejects.toThrow();
    expect(inserted).toHaveLength(0);
});

test('zero is a valid explicit balance', async () => {
    await savePlan('user-1', draftWith('0'), { today: TODAY });
    expect(inserted).toHaveLength(0);
    expect(updated[0]).toMatchObject({ manual_wallet_balance: 0 });
});

test('a negative balance preserves the signed starting ledger entry', async () => {
    await savePlan('user-1', draftWith('-50'), { today: TODAY });
    expect(inserted[0]).toMatchObject({ amount: -50, type: 'expense' });
    expect(updated[0]).toMatchObject({ manual_wallet_balance: -50 });
});

test('an existing completed account is untouched and does not claim to save this draft', async () => {
    mockState.completed = true;
    expect(await savePlan('user-1', rentDraft(), { today: TODAY })).toBe(false);
    expect(inserted).toHaveLength(0);
    expect(updated).toHaveLength(0);
});

test('a chosen budget never replaces the real wallet balance', async () => {
    await savePlan('user-1', { ...draftWith('1000'), budgetText: '400' }, { today: TODAY });
    expect(inserted[0]).toMatchObject({ amount: 1000 });
    expect(updated[0]).toMatchObject({ manual_wallet_balance: 1000 });
});

test('refuses a chosen budget exceeding available money before any writes', async () => {
    await expect(savePlan('user-1', { ...draftWith('1000'), budgetText: '1001' }, { today: TODAY }))
        .rejects.toThrow('plan_save_failed');
    expect(inserted).toHaveLength(0);
    expect(updated).toHaveLength(0);
});


const generatedDraft = (): PlanDraft => ({ ...draftWith('1000'), buildBudget: true, budgetText: '400',
    endDate: '2026-09-21', categoryBudget: suggestCategoryBudget(400), paymentsMode: 'added',
    payments: [{ id: 'future', name: 'Subscription', kind: 'bill', source: 'manual', amount: 30, due: '2026-09-28' }],
});

test('accepted category budgets reach tracking without spending the money kept aside or counting future bills', async () => {
    await savePlan('user-1', generatedDraft(), { today: TODAY });
    expect(mockState.savedCategories.find(row => row.category_name === 'Food')).toMatchObject({ monthly_limit: 360 });
    expect(mockState.savedCategories.find(row => row.category_name === 'Subscriptions')).toMatchObject({ monthly_limit: 0 });
    expect(updated[0]).toMatchObject({ manual_wallet_balance: 1000, monthly_budget: 800 });
});

test('an unreviewed or stale generated budget cannot finish onboarding', async () => {
    await expect(savePlan('user-1', { ...generatedDraft(), categoryBudget: undefined }, { today: TODAY })).rejects.toThrow();
    await expect(savePlan('user-1', { ...generatedDraft(), budgetText: '300' }, { today: TODAY })).rejects.toThrow();
    expect(mockState.completed).toBe(false);
    expect(inserted).toHaveLength(0);
});

test('category write failure keeps signup incomplete and retry saves the reviewed budget', async () => {
    mockState.categoryFailure = true;
    await expect(savePlan('user-1', generatedDraft(), { today: TODAY })).rejects.toThrow();
    expect(mockState.completed).toBe(false);
    mockState.categoryFailure = false;
    await savePlan('user-1', generatedDraft(), { today: TODAY });
    expect(mockState.completed).toBe(true);
    expect(mockState.savedCategories.filter(row => Number(row.monthly_limit) > 0)).toHaveLength(4);
});

test('a total-only retry clears leftover category limits from unfinished onboarding', async () => {
    mockState.savedCategories = [{ category_name: 'Food', monthly_limit: 360 }];
    await savePlan('user-1', draftWith('1000'), { today: TODAY });
    expect(mockState.savedCategories.every(row => row.monthly_limit === 0)).toBe(true);
});

test('tells the root providers to re-read once the profile write has landed, never before', async () => {
    // CurrencyProvider and IncomeModeProvider read the profile at sign-in, before
    // this save set its currency and income mode (__tests__/currencyProviderRefresh).
    const heard = jest.fn();
    const unsubscribe = subscribeToProfileChanges(heard);
    try {
        mockState.categoryFailure = true;
        await expect(savePlan('user-1', draftWith('1000'), { today: TODAY })).rejects.toThrow();
        mockState.categoryFailure = false;
        mockState.profileFailure = true;
        await expect(savePlan('user-1', draftWith('1000'), { today: TODAY })).rejects.toThrow();
        mockState.profileFailure = false;
        expect(heard).not.toHaveBeenCalled();

        await savePlan('user-1', draftWith('1000'), { today: TODAY });
        expect(heard).toHaveBeenCalledTimes(1);

        // A finished account is left untouched, but the providers still re-read:
        // a retry lands here when the first write committed and its response was lost.
        await expect(savePlan('user-1', draftWith('1000'), { today: TODAY })).resolves.toBe(false);
        expect(heard).toHaveBeenCalledTimes(2);
    } finally {
        unsubscribe();
    }
});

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
const mockState = { paymentFailure: false, readFailure: false, completed: false, savedPayments: [] as Record<string, unknown>[] };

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

import { savePlan } from '../lib/plan/planPersist';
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

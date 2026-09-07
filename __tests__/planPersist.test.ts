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

jest.mock('../lib/supabase', () => {
    const chain = (table: string): Record<string, unknown> => {
        const builder: Record<string, unknown> = {
            select: () => builder,
            eq: () => builder,
            limit: async () => ({ data: [], error: null }),
            single: async () => ({ data: null, error: null }),
            upsert: async () => ({ error: null }),
            insert: async (row: Record<string, unknown>) => {
                inserted.push({ table, ...row });
                return { error: null };
            },
            update: (row: Record<string, unknown>) => {
                updated.push({ table, ...row });
                return { eq: async () => ({ error: null }) };
            },
            then: undefined,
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
});

describe('savePlan balance parsing', () => {
    it('reads a comma-decimal amount as 1234.56, not 1', async () => {
        await savePlan('user-1', draftWith('1.234,56'), { today: TODAY });

        expect(inserted[0]).toMatchObject({ table: 'transactions', amount: 1234.56, type: 'income' });
        expect(updated[0]).toMatchObject({ table: 'profiles', manual_wallet_balance: 1234.56 });
    });

    it('treats an empty balance as 0 and writes no starting-balance row', async () => {
        await savePlan('user-1', draftWith(''), { today: TODAY });

        expect(inserted).toHaveLength(0);
        expect(updated[0]).toMatchObject({ manual_wallet_balance: 0 });
    });

    it('refuses a corrupt balance rather than seeding a guess', async () => {
        await expect(savePlan('user-1', draftWith('abc'), { today: TODAY }))
            .rejects.toThrow('plan_save_failed');
        expect(inserted).toHaveLength(0);
        expect(updated).toHaveLength(0);
    });
});

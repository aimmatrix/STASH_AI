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
const deleted: { table: string; filters: Record<string, unknown> }[] = [];
/** Every write and read, in order, as `table:op` — the profile update must be last. */
const calls: string[] = [];
type TxnRow = Record<string, unknown> & { id: string };
const mockState = {
    categoryFailure: false, savedCategories: [] as Record<string, unknown>[], paymentFailure: false, profileFailure: false, readFailure: false,
    completed: false, savedPayments: [] as Record<string, unknown>[],
    /** The live transactions table, for check-before-insert and the dedup index. */
    transactions: [] as TxnRow[],
    /** external_ids a read can't see yet (the row landed after the read), so only the insert trips the dedup index. */
    hiddenFromRead: new Set<string>(),
    spendInsertFailure: false,
    insertCalls: 0,
};

const DUP = { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' };

jest.mock('../lib/supabase', () => {
    const chain = (table: string): Record<string, unknown> => {
        const eqs: Record<string, unknown> = {};
        const ins: Record<string, unknown[]> = {};
        let op: 'select' | 'delete' | 'update' = 'select';
        let patch: Record<string, unknown> = {};
        const matches = (row: Record<string, unknown>) =>
            Object.entries(eqs).every(([k, v]) => row[k] === v) &&
            Object.entries(ins).every(([k, vs]) => vs.includes(row[k]));
        const settle = () => {
            if (mockState.readFailure) return { data: null, error: new Error('offline') };
            if (table === 'transactions' && op === 'delete') {
                deleted.push({ table, filters: { ...eqs, ...ins } });
                mockState.transactions = mockState.transactions.filter(row => !matches(row));
                return { data: null, error: null };
            }
            if (table === 'transactions' && op === 'update') {
                mockState.transactions.filter(matches).forEach(row => Object.assign(row, patch));
                return { data: null, error: null };
            }
            if (table === 'transactions') {
                return { data: mockState.transactions.filter(row => matches(row) &&
                    !mockState.hiddenFromRead.has(String(row.external_id))), error: null };
            }
            return { data: [], error: null };
        };
        const builder: Record<string, unknown> = {
            select: () => { calls.push(`${table}:select`); return builder; },
            eq: (k: string, v: unknown) => { eqs[k] = v; return builder; },
            like: () => builder,
            in: (k: string, vs: unknown[]) => { ins[k] = vs; return builder; },
            delete: () => { calls.push(`${table}:delete`); op = 'delete'; return builder; },
            limit: async () => settle(),
            maybeSingle: async () => ({ data: { has_completed_onboarding: mockState.completed }, error: mockState.readFailure ? new Error('offline') : null }),
            upsert: async (rows: unknown) => {
                calls.push(`${table}:upsert`);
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
            insert: async (payload: Record<string, unknown> | Record<string, unknown>[]) => {
                calls.push(`${table}:insert`);
                mockState.insertCalls += 1;
                const rows = Array.isArray(payload) ? payload : [payload];
                if (table === 'transactions') {
                    const isSpend = rows.some(r => typeof r.external_id === 'string');
                    if (isSpend && mockState.spendInsertFailure) return { error: new Error('insert failed') };
                    const clash = rows.some(r => typeof r.external_id === 'string' && mockState.transactions.some(t =>
                        t.user_id === r.user_id && t.external_id === r.external_id));
                    // The batch is one statement: a single clash inserts nothing.
                    if (clash) return { error: DUP };
                    rows.forEach((r, i) => mockState.transactions.push({ id: `txn-${mockState.transactions.length + i}`, ...r }));
                }
                rows.forEach(r => inserted.push({ table, ...r }));
                return { error: null };
            },
            update: (row: Record<string, unknown>) => {
                calls.push(`${table}:update`);
                if (table === 'profiles' && mockState.profileFailure) {
                    return { eq: async () => ({ error: new Error('profile write failed') }) };
                }
                updated.push({ table, ...row });
                op = 'update';
                patch = row;
                if (row.has_completed_onboarding) mockState.completed = true;
                return builder;
            },
            then: (resolve: (v: unknown) => void) => resolve(settle()),
        };
        return builder;
    };
    return { supabase: { from: (table: string) => chain(table) } };
});

import { suggestCategoryBudget } from '../lib/plan/planBudgetBuilder';
import { savePlan } from '../lib/plan/planPersist';
import { typedSpend } from '../lib/plan/planSpend';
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
    deleted.length = 0;
    calls.length = 0;
    mockState.transactions = [];
    mockState.hiddenFromRead = new Set();
    mockState.spendInsertFailure = false;
    mockState.insertCalls = 0;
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

// ── Spends from the spend step (D1 = A) ───────────────────────────────────
const SCAN_ID = 'local:5ca9e1d0-0000-4000-a000-000000000001';
const TYPED_ID = 'local:7e7ed000-0000-4000-a000-000000000002';

const spendDraft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
    ...draftWith('100'),
    currencyCode: 'GBP',
    currencySymbol: '£',
    spends: [
        { id: SCAN_ID, merchant: 'Pret A Manger', amount: 4.5, category: 'Food', dateISO: '2026-09-06', source: 'scan' },
        { id: TYPED_ID, merchant: 'Food & groceries', amount: 7.5, category: 'Food', dateISO: TODAY, source: 'typed' },
    ],
    spendIdsSent: [SCAN_ID, TYPED_ID],
    ...over,
});

const spendRowsIn = (rows: Record<string, unknown>[]) => rows.filter(r => typeof r.external_id === 'string');
const startingRowIn = (rows: Record<string, unknown>[]) => rows.find(r => r.merchant === 'Starting Balance');
const ledgerTotal = () => mockState.transactions.reduce((sum, r) => sum + Math.round(Number(r.amount) * 100), 0) / 100;

describe('savePlan spends', () => {
    it('inserts each spend once as a signed expense with its idempotency key and currency', async () => {
        expect(await savePlan('user-1', spendDraft(), { today: TODAY })).toBe(true);
        const spends = spendRowsIn(inserted);
        expect(spends).toHaveLength(2);
        expect(spends[0]).toEqual({
            table: 'transactions',
            user_id: 'user-1',
            amount: -4.5,
            type: 'expense',
            merchant: 'Pret A Manger',
            category: 'Food',
            created_at: new Date('2026-09-06T12:00:00').toISOString(),
            source: 'statement_scan',
            external_id: SCAN_ID,
            is_verified: true,
            currency_code: 'GBP',
        });
        expect(spends[1]).toMatchObject({ amount: -7.5, merchant: 'Food & groceries', source: 'manual',
            external_id: TYPED_ID, currency_code: 'GBP', created_at: new Date(`${TODAY}T12:00:00`).toISOString() });
        // One batch insert for the spends, plus the Starting Balance row.
        expect(calls.filter(c => c === 'transactions:insert')).toHaveLength(2);
    });

    it('writes a Starting Balance of balance + spends, backdated before the earliest spend', async () => {
        await savePlan('user-1', spendDraft(), { today: TODAY });
        expect(startingRowIn(inserted)).toMatchObject({
            amount: 112, type: 'income', category: 'Initial Setup', currency_code: 'GBP',
            created_at: new Date('2026-09-06T00:00:00').toISOString(),
        });
        // The ledger nets back to what the student typed.
        expect(ledgerTotal()).toBe(100);
    });

    it('a zero balance with £12 of spends gets a +£12 Starting Balance and nets to 0', async () => {
        await savePlan('user-1', spendDraft({ balanceText: '0' }), { today: TODAY });
        expect(startingRowIn(inserted)).toMatchObject({ amount: 12, type: 'income' });
        expect(ledgerTotal()).toBe(0);
        expect(updated.find(u => u.table === 'profiles')).toMatchObject({ manual_wallet_balance: 0 });
    });

    it('a retry with everything present inserts nothing', async () => {
        await savePlan('user-1', spendDraft(), { today: TODAY });
        mockState.completed = false; // as if the final profile write was lost
        inserted.length = 0;
        await savePlan('user-1', spendDraft(), { today: TODAY });
        expect(inserted).toHaveLength(0);
        expect(spendRowsIn(mockState.transactions)).toHaveLength(2);
        expect(ledgerTotal()).toBe(100);
    });

    it('falls back to row-by-row inserts when the batch hits the dedup index', async () => {
        // The scanned row landed on an earlier attempt whose response was lost,
        // and the check-before-insert read raced it, so the batch includes it.
        mockState.transactions.push({ id: 'txn-landed', user_id: 'user-1', external_id: SCAN_ID, amount: -4.5, merchant: 'Pret A Manger' });
        mockState.hiddenFromRead.add(SCAN_ID);
        expect(await savePlan('user-1', spendDraft(), { today: TODAY })).toBe(true);
        // Starting Balance, the refused batch, then one insert per row.
        expect(calls.filter(c => c === 'transactions:insert')).toHaveLength(4);
        expect(spendRowsIn(mockState.transactions).map(r => r.external_id)).toEqual([SCAN_ID, TYPED_ID]);
        expect(mockState.completed).toBe(true);
    });

    it('a spend insert failure keeps onboarding incomplete', async () => {
        mockState.spendInsertFailure = true;
        await expect(savePlan('user-1', spendDraft(), { today: TODAY })).rejects.toThrow('plan_save_failed');
        expect(mockState.completed).toBe(false);
        expect(updated.filter(u => u.table === 'profiles')).toHaveLength(0);
    });

    it('deletes a spend the student removed after a failed first save', async () => {
        mockState.categoryFailure = true;
        await expect(savePlan('user-1', spendDraft(), { today: TODAY })).rejects.toThrow();
        expect(spendRowsIn(mockState.transactions)).toHaveLength(2);
        mockState.categoryFailure = false;

        const withoutTyped = spendDraft({ spends: spendDraft().spends!.slice(0, 1) });
        await savePlan('user-1', withoutTyped, { today: TODAY });
        expect(deleted).toEqual([{ table: 'transactions', filters: { user_id: 'user-1', external_id: [TYPED_ID] } }]);
        expect(spendRowsIn(mockState.transactions).map(r => r.external_id)).toEqual([SCAN_ID]);
        // The retried Starting Balance follows the edit: 100 + 4.50.
        expect(startingRowIn(mockState.transactions)).toMatchObject({ amount: 104.5 });
        expect(ledgerTotal()).toBe(100);
    });

    it('never deletes ids this draft did not mint, and nothing on a completed account', async () => {
        await savePlan('user-1', spendDraft({ spends: [], spendIdsSent: ['split:abc', 'tl_123', `${SCAN_ID}`] }), { today: TODAY });
        expect(deleted).toEqual([{ table: 'transactions', filters: { user_id: 'user-1', external_id: [SCAN_ID] } }]);

        deleted.length = 0;
        mockState.completed = true;
        expect(await savePlan('user-1', spendDraft({ spends: [] }), { today: TODAY })).toBe(false);
        expect(deleted).toHaveLength(0);
    });

    it('drops an invalid spend with a warning and still saves', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const draft = spendDraft({ spends: [
            ...spendDraft().spends!,
            { id: 'local:bad-1', merchant: 'Starting Balance', amount: 5, category: 'Food', dateISO: TODAY, source: 'typed' },
            { id: 'local:bad-2', merchant: 'Tomorrow', amount: 5, category: 'Food', dateISO: '2026-09-08', source: 'typed' },
            { id: 'not-local', merchant: 'Odd', amount: 5, category: 'Food', dateISO: TODAY, source: 'typed' },
        ] });
        expect(await savePlan('user-1', draft, { today: TODAY })).toBe(true);
        expect(spendRowsIn(inserted).map(r => r.external_id)).toEqual([SCAN_ID, TYPED_ID]);
        expect(startingRowIn(inserted)).toMatchObject({ amount: 112 });
        expect(warn).toHaveBeenCalledWith('[planPersist] dropped invalid spends', { dropped: 3 });
        warn.mockRestore();
    });

    it('finishes with the profile update, whose wallet is the typed balance', async () => {
        await savePlan('user-1', spendDraft(), { today: TODAY });
        expect(calls[calls.length - 1]).toBe('profiles:update');
        expect(updated.filter(u => u.table === 'profiles')).toHaveLength(1);
        expect(updated.find(u => u.table === 'profiles')).toMatchObject({ manual_wallet_balance: 100, has_completed_onboarding: true });
        // Spends are written after the Starting Balance and before the plan's commitments.
        const firstSpendInsert = calls.indexOf('transactions:insert', calls.indexOf('transactions:insert') + 1);
        expect(firstSpendInsert).toBeGreaterThan(-1);
        expect(firstSpendInsert).toBeLessThan(calls.indexOf('planned_cashflows:select'));
    });

    it('with no spends keeps the old Starting Balance: the typed amount, not backdated', async () => {
        await savePlan('user-1', spendDraft({ spends: [], spendIdsSent: [] }), { today: TODAY });
        const start = startingRowIn(inserted);
        expect(start).toMatchObject({ amount: 100 });
        expect(start).not.toHaveProperty('created_at');
        expect(spendRowsIn(inserted)).toHaveLength(0);
        expect(deleted).toHaveLength(0);
    });

    it('a spend listed twice counts once: Starting Balance = balance + one copy', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
        const [scan, typed] = spendDraft().spends!;
        const draft = spendDraft({ spends: [scan, typed, { ...scan, amount: 9.99 }] });
        expect(await savePlan('user-1', draft, { today: TODAY })).toBe(true);
        // The first copy wins; the repeat never reaches the batch (no 23505 fallback).
        expect(spendRowsIn(inserted).map(r => [r.external_id, r.amount])).toEqual([[SCAN_ID, -4.5], [TYPED_ID, -7.5]]);
        expect(calls.filter(c => c === 'transactions:insert')).toHaveLength(2);
        expect(startingRowIn(inserted)).toMatchObject({ amount: 112 });
        expect(ledgerTotal()).toBe(100);
        warn.mockRestore();
    });

    it('a spend dated today is stamped now when saved before noon, never in the future', async () => {
        const now = jest.spyOn(Date, 'now').mockReturnValue(new Date(`${TODAY}T09:30:00`).getTime());
        try {
            await savePlan('user-1', spendDraft(), { today: TODAY });
            const [scanned, typed] = spendRowsIn(inserted);
            expect(typed.created_at).toBe(new Date(`${TODAY}T09:30:00`).toISOString());
            // Yesterday's spend keeps its noon; the Starting Balance still sorts first.
            expect(scanned.created_at).toBe(new Date('2026-09-06T12:00:00').toISOString());
            expect(startingRowIn(inserted)).toMatchObject({ created_at: new Date('2026-09-06T00:00:00').toISOString() });

            // A fresh account saving the same draft at 3pm.
            inserted.length = 0;
            mockState.transactions = [];
            mockState.completed = false;
            now.mockReturnValue(new Date(`${TODAY}T15:00:00`).getTime());
            await savePlan('user-1', spendDraft(), { today: TODAY });
            expect(spendRowsIn(inserted)[1].created_at).toBe(new Date(`${TODAY}T12:00:00`).toISOString());
        } finally {
            now.mockRestore();
        }
    });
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

describe('savePlan in the plan currency\'s minor unit', () => {
    const spendDraft = (currencyCode: string, spendAmount: number): PlanDraft => ({
        ...draftWith('5.5'),
        currencyCode,
        spends: [typedSpend({ amount: spendAmount, category: 'Food', label: 'Food & groceries', today: TODAY, currency: currencyCode })],
    });

    it('OMR: the Starting Balance and the spend keep the baisa (5.5 + 1.234 = 6.734)', async () => {
        await savePlan('user-1', spendDraft('OMR', 1.234), { today: TODAY });
        expect(inserted[0]).toMatchObject({ category: 'Initial Setup', amount: 6.734 });
        expect(inserted.find(r => r.category === 'Food')).toMatchObject({ amount: -1.234 });
    });

    it('a 2-decimal currency is unchanged: the spend was pennied to 1.23, so 5.5 + 1.23 = 6.73', async () => {
        await savePlan('user-1', spendDraft('EUR', 1.234), { today: TODAY });
        expect(inserted[0]).toMatchObject({ category: 'Initial Setup', amount: 6.73 });
        expect(inserted.find(r => r.category === 'Food')).toMatchObject({ amount: -1.23 });
    });
});

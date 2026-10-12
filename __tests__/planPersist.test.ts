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

// The device's decimal key decides "1,234" for a 3-decimal currency (OMR). The real module will not
// load here, so the device locale is supplied; it defaults to a dot-decimal device.
let mockDecimalKey: string | null = '.';
jest.mock('expo-localization', () => ({ getLocales: () => [{ decimalSeparator: mockDecimalKey }] }));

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

import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { suggestCategoryBudget } from '../lib/plan/planBudgetBuilder';
import { savePlan } from '../lib/plan/planPersist';
import { typedSpend } from '../lib/plan/planSpend';
import { subscribeToProfileChanges } from '../lib/profileEvents';
import { computePlan } from '../lib/plan/planMath';
import { syncSwipePayments } from '../lib/plan/swipeCards';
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
    expect(mockState.savedCategories.find(row => row.category_name === 'Food')).toMatchObject({ monthly_limit: 390 });
    expect(mockState.savedCategories.find(row => row.category_name === 'Subscriptions')).toMatchObject({ monthly_limit: 0 });
    expect(updated[0]).toMatchObject({ manual_wallet_balance: 1000, monthly_budget: 866.66 });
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

// ── The swipe variant (lib/plan/swipeCards.ts) ───────────────────────────
describe('savePlan swipe variant', () => {
    const swipeDraft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
        ...draftWith('1000'),
        currencyCode: 'GBP',
        currencySymbol: '£',
        languageCode: 'en',
        variant: 'swipe',
        endDate: '2026-10-05',
        paymentsMode: 'added',
        payments: [
            { id: 'swipe-rent-0', name: 'Rent', amount: 529, due: '2026-10-05', kind: 'rent', source: 'manual' },
            { id: 'swipe-bills-0', name: 'Bills & phone', amount: 84, due: '2026-10-05', kind: 'bill', source: 'manual' },
        ],
        swipeAnswers: {
            rent: { yes: true, amount: 529 },
            bills: { yes: true, amount: 84 },
            groceries: { yes: true, amount: 136 },
            transport: { yes: false },
            going_out: { yes: true, amount: 103 },
        },
        swipeFor: { endDate: '2026-10-05', currencyCode: 'GBP' },
        ...over,
    });
    const limit = (name: string) => Number(mockState.savedCategories.find(row => row.category_name === name)?.monthly_limit);

    it('saves the yes lines as category budgets even though they do not add up to what is left', async () => {
        // 1000 - 613 = 387 left; the lines total 239. A live draft with that mismatch is refused.
        expect(await savePlan('user-1', swipeDraft(), { today: TODAY })).toBe(true);
        expect(mockState.completed).toBe(true);
        // Everyday spending converts to the tracker's annualised monthly rate (x 52 / 12). Payments due in
        // the period are counted on their own lines (rent -> Housing, bills -> Bills); a no stays 0.
        expect(mockState.savedCategories.map(row => [row.category_name, row.monthly_limit]).filter(([, v]) => v !== 0))
            .toEqual([['Food', 147.33], ['Housing', 529], ['Bills', 84], ['Entertainment', 111.58]]);
        expect(limit('Transport')).toBe(0);
        expect(updated[0]).toMatchObject({ monthly_budget: 871.91 });
    });

    it('does not change the number: the wallet is the typed balance and the rows are the payments', async () => {
        await savePlan('user-1', swipeDraft(), { today: TODAY });
        expect(inserted[0]).toMatchObject({ amount: 1000, merchant: 'Starting Balance' });
        expect(updated[0]).toMatchObject({ manual_wallet_balance: 1000, stretch_horizon_days: 28 });
        expect(mockState.savedPayments.map(row => row.origin_key).sort())
            .toEqual(['weekly-plan:swipe-bills-0', 'weekly-plan:swipe-rent-0']);
        // No spends were logged on this variant: nothing but the starting balance is written.
        expect(inserted.filter(row => row.merchant !== 'Starting Balance')).toEqual([]);
    });

    it('with no spending yes the lines are all zero but rent and bills still land on their own lines', async () => {
        await savePlan('user-1', swipeDraft({ swipeAnswers: { rent: { yes: true, amount: 529 }, bills: { yes: true, amount: 84 } } }), { today: TODAY });
        expect(limit('Food')).toBe(0);
        expect(limit('Housing')).toBe(529);
        expect(limit('Bills')).toBe(84);
    });

    it('a shortfall saves with no category plan, as the live flow does', async () => {
        expect(await savePlan('user-1', swipeDraft({ balanceText: '300' }), { today: TODAY })).toBe(true);
        expect(mockState.savedCategories.every(row => row.monthly_limit === 0)).toBe(true);
    });

    it('a retry writes the same thing again without doubling rows', async () => {
        await savePlan('user-1', swipeDraft(), { today: TODAY });
        const first = mockState.savedCategories.map(row => ({ ...row }));
        mockState.completed = false;
        await savePlan('user-1', swipeDraft(), { today: TODAY });
        expect(mockState.savedCategories).toEqual(first);
    });

    it('the live flow keeps its rule: a category budget that does not add up to what is left is refused', async () => {
        const live = swipeDraft({ variant: undefined, categoryBudget: { Food: 136, Transport: 0, Entertainment: 103, Other: 0 } });
        await expect(savePlan('user-1', live, { today: TODAY })).rejects.toThrow('plan_save_failed');
        expect(mockState.completed).toBe(false);
    });
});

// ── Multi-month series and statement scans, end to end ───────────────────
// The rows the reveal subtracts and the rows savePlan writes as planned_cashflows
// must be the same rows, with the same amounts and dates.
describe('savePlan swipe series', () => {
    const END = '2026-12-06'; // 90 days from TODAY
    const base = (over: Partial<PlanDraft> = {}): PlanDraft => {
        const d: PlanDraft = {
            ...draftWith('5000'),
            currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en',
            variant: 'swipe', endDate: END, paymentsMode: 'added',
            swipeAnswers: { rent: { yes: true, amount: 529, first: '2026-10-06' }, bills: { yes: true, amount: 84, first: '2026-10-06' } },
            swipeFor: { endDate: END, currencyCode: 'GBP' },
            ...over,
        };
        return { ...d, payments: syncSwipePayments(d, TODAY) };
    };
    const reveal = (d: PlanDraft) => computePlan({
        today: TODAY, balance: 5000, endDate: d.endDate, dateMode: d.dateMode, payments: d.payments, paymentsMode: d.paymentsMode,
    });
    const saved = () => mockState.savedPayments
        .map(row => [row.label, row.amount, row.due_date, row.source])
        .sort((a, b) => (String(a[2]) + String(a[0]) < String(b[2]) + String(b[0]) ? -1 : 1));
    const stmtRow = (id: string, kind: 'rent' | 'bill' | 'other', amount: number, due: string) =>
        ({ id: `stmt-${id}`, name: id, amount, due, kind, source: 'statement' as const });

    it('default dates: a row per month, the same rows the reveal subtracts', async () => {
        const d = base();
        await savePlan('user-1', d, { today: TODAY });
        expect(saved()).toEqual([
            ['Bills & phone', 84, '2026-10-06', 'bill'], ['Rent', 529, '2026-10-06', 'rent'],
            ['Bills & phone', 84, '2026-11-06', 'bill'], ['Rent', 529, '2026-11-06', 'rent'],
            ['Bills & phone', 84, '2026-12-06', 'bill'], ['Rent', 529, '2026-12-06', 'rent'],
        ]);
        const total = mockState.savedPayments.reduce((sum, row) => sum + Number(row.amount), 0);
        expect(reveal(d).dueCounted).toBe(total);
        expect(reveal(d).left).toBe(5000 - 1839);
    });

    it('a chosen date of 20 Sep with the end on 6 Dec saves 20 Sep, 20 Oct and 20 Nov', async () => {
        const d = base({ swipeAnswers: { rent: { yes: true, amount: 529, first: '2026-09-20' } } });
        await savePlan('user-1', d, { today: TODAY });
        expect(saved()).toEqual([
            ['Rent', 529, '2026-09-20', 'rent'], ['Rent', 529, '2026-10-20', 'rent'], ['Rent', 529, '2026-11-20', 'rent'],
        ]);
        expect(reveal(d).dueCounted).toBe(1587);
    });

    it('a statement rent row lowers only its own month and is not projected; a rescan without it restores the estimate', async () => {
        const first = base();
        const withRent: PlanDraft = { ...first, payments: [...first.payments, stmtRow('Weekly room', 'rent', 130, '2026-10-03')] };
        withRent.payments = syncSwipePayments(withRent, TODAY);
        await savePlan('user-1', withRent, { today: TODAY });
        expect(saved().filter(r => r[3] === 'rent')).toEqual([
            ['Weekly room', 130, '2026-10-03', 'rent'],
            ['Rent', 399, '2026-10-06', 'rent'],
            ['Rent', 529, '2026-11-06', 'rent'],
            ['Rent', 529, '2026-12-06', 'rent'],
        ]);
        expect(reveal(withRent).dueCounted).toBe(130 + 399 + 529 + 529 + 84 * 3);

        // Rescan: the statement rows are replaced by a subscription only.
        mockState.savedPayments = [];
        mockState.completed = false;
        const rescanned: PlanDraft = { ...withRent, payments: [...withRent.payments.filter(p => p.source !== 'statement'), stmtRow('Netflix', 'other', 11, '2026-09-30')] };
        rescanned.payments = syncSwipePayments(rescanned, TODAY);
        await savePlan('user-1', rescanned, { today: TODAY });
        expect(saved().filter(r => r[3] === 'rent')).toEqual([
            ['Rent', 529, '2026-10-06', 'rent'], ['Rent', 529, '2026-11-06', 'rent'], ['Rent', 529, '2026-12-06', 'rent'],
        ]);
        expect(reveal(rescanned).dueCounted).toBe(529 * 3 + 84 * 3 + 11);
    });

    it('rebuilt on a later day the series keeps its anchor: 8 Sep (overdue) and 8 Oct, both reserved and both saved', async () => {
        const later = '2026-09-09';
        const d0: PlanDraft = base({
            endDate: '2026-10-08',
            swipeFor: { endDate: '2026-10-08', currencyCode: 'GBP' },
            swipeAnswers: { rent: { yes: true, amount: 529, first: '2026-09-08' } },
        });
        const d: PlanDraft = { ...d0, payments: syncSwipePayments(d0, later) };
        expect(d.payments.map(p => p.due)).toEqual(['2026-09-08', '2026-10-08']);
        const r = computePlan({ today: later, balance: 5000, endDate: d.endDate, dateMode: d.dateMode, payments: d.payments, paymentsMode: 'added' });
        expect(r.dueCounted).toBe(1058);
        expect(r.left).toBe(5000 - 1058);
        await savePlan('user-1', d, { today: later });
        expect(saved()).toEqual([['Rent', 529, '2026-09-08', 'rent'], ['Rent', 529, '2026-10-08', 'rent']]);
    });

    it('one in-period statement bill lowers only its own month: 90 days of £84 bills and a £30 bill reserve £252 in total', async () => {
        const first = base({ swipeAnswers: { bills: { yes: true, amount: 84, first: '2026-09-14' } } });
        const d: PlanDraft = { ...first, payments: [...first.payments, stmtRow('O2', 'bill', 30, '2026-10-12')] };
        d.payments = syncSwipePayments(d, TODAY);
        await savePlan('user-1', d, { today: TODAY });
        expect(saved()).toEqual([
            ['Bills & phone', 84, '2026-09-14', 'bill'],
            ['O2', 30, '2026-10-12', 'bill'],
            ['Other bills (estimate)', 54, '2026-10-14', 'bill'],
            ['Bills & phone', 84, '2026-11-14', 'bill'],
        ]);
        expect(mockState.savedPayments.reduce((sum, row) => sum + Number(row.amount), 0)).toBe(252);
        expect(reveal(d).dueCounted).toBe(252);
    });

    it('a statement bill outside the period changes nothing that is saved', async () => {
        const first = base({ swipeAnswers: { bills: { yes: true, amount: 84, first: '2026-09-14' } } });
        const d: PlanDraft = { ...first, payments: [...first.payments, stmtRow('Late', 'bill', 30, '2027-01-05')] };
        d.payments = syncSwipePayments(d, TODAY);
        await savePlan('user-1', d, { today: TODAY });
        expect(saved().filter(r => r[0] === 'Bills & phone')).toHaveLength(3);
        expect(saved().some(r => r[0] === 'Other bills (estimate)')).toBe(false);
    });

    it('a phone-only statement lowers the bills estimate instead of removing it', async () => {
        const first = base({
            endDate: '2026-10-05',
            swipeFor: { endDate: '2026-10-05', currencyCode: 'GBP' },
            swipeAnswers: { rent: { yes: true, amount: 529, first: '2026-10-05' }, bills: { yes: true, amount: 84, first: '2026-10-05' } },
        });
        const withPhone: PlanDraft = { ...first, payments: [...first.payments, stmtRow('O2', 'bill', 30, '2026-09-25')] };
        withPhone.payments = syncSwipePayments(withPhone, TODAY);
        await savePlan('user-1', withPhone, { today: TODAY });
        expect(saved().filter(r => r[3] === 'bill')).toEqual([
            ['O2', 30, '2026-09-25', 'bill'], ['Other bills (estimate)', 54, '2026-10-05', 'bill'],
        ]);
        expect(reveal(withPhone).dueCounted).toBe(529 + 30 + 54);
    });
});


describe('six-habit plan persistence', () => {
    const v3 = (changes: Partial<PlanDraft> = {}): PlanDraft => ({
        ...draftWith('5000'), variant: 'swipe', swipeVersion: 3, currencyCode: 'GBP', currencySymbol: '£',
        currencyConfirmed: true, swipeStartDate: TODAY, paymentsMode: 'added',
        swipeAnswers: Object.fromEntries(['going_out', 'groceries', 'transport', 'subscriptions', 'bills', 'rent'].map(id => [id, { yes: true }])), ...changes,
    });
    it('derives subscription and bill estimates and spending budgets at save', async () => {
        expect(await savePlan('user-v3', v3(), { today: TODAY })).toBe(true);
        expect(mockState.savedPayments).toHaveLength(3);
        // An estimate says so in its key (nothing asked a due day), and is dated at the payday that ends the window.
        expect(mockState.savedPayments.some(row => row.origin_key === 'weekly-plan:estimate:swipe-subscriptions-0')).toBe(true);
        expect(mockState.savedCategories.find(row => row.category_name === 'Food')?.monthly_limit).toBe(145.16);
        expect(calls.at(-1)).toBe('profiles:update');
        expect(calls).not.toContain('profiles:upsert');
    });
    it.each(['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const)('saves canonical bill and subscription budgets with %s labels', async language => {
        setActiveTranslationLanguage(language);
        try {
            await savePlan('user-v3', v3({ languageCode: language }), { today: TODAY });
            const limit = (category: string) => mockState.savedCategories.find(row => row.category_name === category)?.monthly_limit;
            expect(limit('Housing')).toBe(529);
            expect(limit('Bills')).toBe(84);
            expect(limit('Subscriptions')).toBe(13);
            expect(limit('Other')).toBe(0);
        } finally {
            setActiveTranslationLanguage('en');
        }
    });
    it.each([
        { currencyConfirmed: false },
        { currencyCode: 'EUR', currencySymbol: '€' },
        { swipeAnswers: { groceries: { yes: true } } },
        { balanceText: '-1' },
        { balanceText: '10000001' },
        { endDate: '2027-09-07' },
    ])('rejects incomplete or out-of-range draft %p before writing', async changes => {
        await expect(savePlan('user-v3', v3(changes), { today: TODAY })).rejects.toThrow('plan_save_failed');
        expect(inserted).toEqual([]);
        expect(updated).toEqual([]);
    });
    it('accepts a fully entered EUR zero plan and repeated save does not double the wallet', async () => {
        const d = v3({ balanceText: '0', currencyCode: 'EUR', currencySymbol: '€',
            swipeAnswers: Object.fromEntries(['going_out', 'groceries', 'transport', 'subscriptions', 'bills', 'rent'].map(id => [id, { yes: true, amount: 0 }])) });
        expect(await savePlan('user-v3', d, { today: TODAY })).toBe(true);
        expect(await savePlan('user-v3', d, { today: TODAY })).toBe(false);
        expect(inserted.filter(row => row.merchant === 'Starting Balance')).toHaveLength(0);
        expect(updated.find(row => row.table === 'profiles')).toMatchObject({ manual_wallet_balance: 0 });
        expect(updated.find(row => row.table === 'profiles')).toMatchObject({ currency_code: 'EUR' });
    });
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


describe('the six-habit plan reads money in the plan\'s own currency (OMR)', () => {
    const v3Omr = (balanceText: string): PlanDraft => ({
        ...draftWith(balanceText), variant: 'swipe', swipeVersion: 3, currencyCode: 'OMR', currencySymbol: 'OMR', currencyConfirmed: true,
        swipeStartDate: TODAY, paymentsMode: 'added',
        swipeAnswers: Object.fromEntries(['going_out', 'groceries', 'transport', 'subscriptions', 'bills', 'rent'].map(id => [id, { yes: true, amount: 1 }])),
    });
    afterEach(() => { mockDecimalKey = '.'; });

    it('a comma-decimal keyboard\'s 1,234 is 1.234 rials: the Starting Balance and the wallet keep the baisa', async () => {
        mockDecimalKey = ',';
        expect(await savePlan('user-omr', v3Omr('1,234'), { today: TODAY })).toBe(true);
        expect(updated.find(row => row.table === 'profiles')).toMatchObject({ manual_wallet_balance: 1.234, currency_code: 'OMR' });
        expect(inserted.find(row => row.merchant === 'Starting Balance')).toMatchObject({ amount: 1.234 });
    });

    it('on a dot-decimal device the same text is a thousands separator, as before', async () => {
        mockDecimalKey = '.';
        expect(await savePlan('user-omr', v3Omr('1,234'), { today: TODAY })).toBe(true);
        expect(updated.find(row => row.table === 'profiles')).toMatchObject({ manual_wallet_balance: 1234 });
    });

    it('the save-time range check reads the balance in the same currency: 10000,001 is 10000.001 rials on a comma device, 10000001 is over the top', async () => {
        mockDecimalKey = ',';
        await expect(savePlan('user-omr', v3Omr('10000,001'), { today: TODAY })).resolves.toBe(true);
        mockDecimalKey = '.';
        await expect(savePlan('user-omr2', v3Omr('10000001'), { today: TODAY })).rejects.toThrow('plan_save_failed');
    });
});

describe('the six-habit plan saves an amount typed above the slider range', () => {
    const v3Rent = (rent: number): PlanDraft => ({
        ...draftWith('9000'), variant: 'swipe', swipeVersion: 3, currencyCode: 'GBP', currencySymbol: '£', currencyConfirmed: true,
        swipeStartDate: TODAY, endDate: '2026-10-05', paymentsMode: 'added',
        swipeAnswers: Object.fromEntries(['going_out', 'groceries', 'transport', 'subscriptions', 'bills', 'rent']
            .map(id => [id, id === 'rent' ? { yes: true, amount: rent } : { yes: false }])),
    });

    it('£2,400 rent (above 3x the typical £529) is saved as the plan row and the Housing limit', async () => {
        expect(await savePlan('user-big-rent', v3Rent(2400), { today: TODAY })).toBe(true);
        expect(mockState.savedPayments.map(row => row.amount)).toEqual([2400]);
        expect(mockState.savedCategories.find(row => row.category_name === 'Housing')?.monthly_limit).toBe(2400);
    });

    it('the plan ceiling is 10,000,000: that saves, one more is refused before anything is written', async () => {
        expect(await savePlan('user-top', { ...v3Rent(10_000_000), balanceText: '10000000' }, { today: TODAY })).toBe(true);
        inserted.length = 0; updated.length = 0;
        await expect(savePlan('user-over', v3Rent(10_000_001), { today: TODAY })).rejects.toThrow('plan_save_failed');
        expect(inserted).toEqual([]);
        expect(updated).toEqual([]);
    });
});

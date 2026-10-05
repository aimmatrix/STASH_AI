/**
 * Release 2.3.1 regression (see atlasChatSpendUnknown.test.ts): when the shared
 * safe-to-spend loader fails on a read that has nothing to do with spending —
 * here bank_accounts — the Atlas text chat must not claim the user spent £0
 * this month. This file runs the REAL loader against a failing client and
 * follows its outcome through the helpers the chat screen uses, into the
 * payload getAtlasResponse sends.
 */

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
// The goals loader uses the app's singleton supabase client, not the injected one.
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));
jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn(async () => null),
}));
// Same native edges atlasDataIncomplete.test.ts stubs so gemini_v2 loads in Node.
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        functions: { invoke: jest.fn() },
        from: jest.fn(() => { throw new Error('db down'); }),
        auth: { getUser: jest.fn() },
        rpc: jest.fn(),
    },
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, type AtlasFinancialContext } from '../lib/gemini_v2';
import { loadSafeToSpendInputs, type LoadedSafeToSpendInputs } from '../lib/safeToSpendInputs';
import { chatMonthSpend, chatSpendForModel } from '../lib/atlasChatSpend';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

// 22 June 2026, local noon; the month started 1 June.
const NOW = new Date(2026, 5, 22, 12, 0, 0);
const START_OF_MONTH = new Date(2026, 5, 1);
const inMonth = new Date(2026, 5, 10, 9, 0, 0).toISOString();
const lastMonth = new Date(2026, 4, 28, 9, 0, 0).toISOString();

type Result = { data?: unknown; error?: { message: string; code?: string } | null };

/** Chainable, awaitable supabase query stub: awaiting it yields the table's result. */
function makeClient(results: Record<string, Result>) {
    return {
        from: jest.fn((table: string) => {
            const chain: any = {};
            for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or']) chain[m] = jest.fn(() => chain);
            const result = results[table] ?? { data: [], error: null };
            chain.single = jest.fn(() => Promise.resolve(result));
            chain.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }));
            chain.then = (res: any, rej: any) => Promise.resolve(result).then(res, rej);
            return chain;
        }),
    };
}

const profile = {
    monthly_income: 2000,
    monthly_budget: 900,
    currency_code: 'GBP',
    pay_frequency: 'monthly',
    pay_day: 25,
    next_payday: null,
    working_days_only: false,
    stretch_horizon_days: 30,
    manual_wallet_balance: 5000,
    wallet_balance: 5000,
};

const okResults = (over: Record<string, Result> = {}): Record<string, Result> => ({
    profiles: { data: profile, error: null },
    subscriptions: { data: [], error: null },
    bank_accounts: { data: [], error: null },
    transactions: { data: [], error: null },
    ...over,
});

/** What the chat screen does: try the loader, swallow a throw into `null`. */
async function loadLikeTheScreen(results: Record<string, Result>): Promise<LoadedSafeToSpendInputs | null> {
    try {
        return await loadSafeToSpendInputs(makeClient(results) as any, 'user-1', { now: NOW });
    } catch {
        return null;
    }
}

function contextFor(fields: ReturnType<typeof chatSpendForModel>, over: Partial<AtlasFinancialContext> = {}): AtlasFinancialContext {
    return {
        user_name: 'Amina',
        wallet_balance: 1200,
        monthly_income: 3000,
        currency_symbol: '£',
        currency_code: 'GBP',
        region: 'GB',
        true_safe_to_spend: 42,
        total_locked_in_pots: 0,
        upcoming_obligations_total: 0,
        pots: [],
        goals: [],
        upcoming_obligations: [],
        all_obligations: [],
        financial_personality: null,
        safe_to_spend_today: 42,
        ...fields,
        ...over,
    } as AtlasFinancialContext;
}

async function sentContext(context: AtlasFinancialContext): Promise<any> {
    invokeMock.mockResolvedValue({
        data: { result: JSON.stringify({ type: 'chat', text_reply: 'ok' }) },
        error: null,
    } as any);
    await getAtlasResponse([], context, 'how much have I spent this month?');
    const payload = (invokeMock.mock.calls.at(-1)?.[1] as any)?.body?.payload;
    return JSON.parse(payload.contextJSON);
}

describe('chatMonthSpend', () => {
    it('is unknown, not £0, when the loader gave nothing', () => {
        expect(chatMonthSpend(null, 'GBP', START_OF_MONTH)).toEqual({ spent: 0, known: false });
    });

    it('sums this month\'s real spend and skips last month, internal transfers and foreign-currency rows', () => {
        const txn = (over: Record<string, unknown>) => ({
            amount: -10, category: 'Food', created_at: inMonth, bank_account_id: null, ...over,
        });
        const inputs = {
            transactions: [
                txn({ amount: -12.5 }),
                txn({ amount: -7.5, category: 'Transport' }),
                txn({ amount: -40, created_at: lastMonth }),
                txn({ amount: -99, category: 'Manual Stash' }),
                txn({ amount: -50, currency_code: 'EUR', bank_account_id: 'linked-1' }),
            ],
        } as unknown as LoadedSafeToSpendInputs;
        const out = chatMonthSpend(inputs, 'GBP', START_OF_MONTH);
        expect(out.known).toBe(true);
        expect(out.spent).toBeCloseTo(20, 5);
    });

    it('a loaded month with no spending is a KNOWN zero', () => {
        expect(chatMonthSpend({ transactions: [] } as unknown as LoadedSafeToSpendInputs, 'GBP', START_OF_MONTH))
            .toEqual({ spent: 0, known: true });
    });
});

describe('a failed non-transaction read must not become "you spent £0 this month"', () => {
    beforeEach(() => invokeMock.mockReset());

    it('control: the loader with every read healthy yields a KNOWN month', async () => {
        const inputs = await loadLikeTheScreen(okResults({
            transactions: { data: [{ amount: -12.5, category: 'Food', created_at: inMonth }], error: null },
        }));
        expect(inputs).not.toBeNull();
        const spend = chatMonthSpend(inputs, 'GBP', START_OF_MONTH);
        expect(spend.known).toBe(true);
        const parsed = await sentContext(contextFor(chatSpendForModel({
            totalSpentThisMonth: spend.spent, spentThisMonthKnown: spend.known, safeToSpendKnown: true,
        })));
        expect(parsed.spent_this_month).toBe('£12.50');
        expect(parsed.data_incomplete).toBe(false);
    });

    it('bank_accounts fails: spent_this_month is absent and named, with the voice builder\'s field names', async () => {
        const inputs = await loadLikeTheScreen(okResults({
            bank_accounts: { data: null, error: { message: 'boom' } },
            // Real spending exists — it just could not be read this time.
            transactions: { data: [{ amount: -300, category: 'Food', created_at: inMonth }], error: null },
        }));
        expect(inputs).toBeNull();

        const spend = chatMonthSpend(inputs, 'GBP', START_OF_MONTH);
        const fields = chatSpendForModel({
            totalSpentThisMonth: spend.spent,
            spentThisMonthKnown: spend.known,
            safeToSpendKnown: false,
        });
        expect(fields.spent_this_month).toBeNull();

        const parsed = await sentContext(contextFor(fields, { safe_to_spend_today: null }));
        expect(parsed).not.toHaveProperty('spent_this_month');
        expect(parsed).not.toHaveProperty('safe_to_spend_today');
        expect(parsed.data_incomplete).toBe(true);
        expect(parsed.data_incomplete_fields).toEqual(
            expect.arrayContaining(['spent_this_month', 'transactions', 'safe_to_spend_today']),
        );
    });

    it('an active runway keeps safe-to-spend known but a failed loader still hides the month', () => {
        const fields = chatSpendForModel({ totalSpentThisMonth: 0, spentThisMonthKnown: false, safeToSpendKnown: true });
        expect(fields.spent_this_month).toBeNull();
        expect(fields.data_incomplete_fields).toEqual(['transactions']);
    });

    it('a known month names nothing', () => {
        const fields = chatSpendForModel({ totalSpentThisMonth: 12.5, spentThisMonthKnown: true, safeToSpendKnown: true });
        expect(fields).toEqual({ spent_this_month: 12.5, data_incomplete_fields: [] });
    });

    it('a context that predates the flag reads as known (no behaviour change for old callers)', () => {
        expect(chatSpendForModel({ totalSpentThisMonth: 3 }))
            .toEqual({ spent_this_month: 3, data_incomplete_fields: [] });
    });
});

/**
 * Release 2.3.1 regression: the Atlas text chat told the model "you spent
 * £0.00 this month" whenever an UNRELATED read inside the shared safe-to-spend
 * loader failed.
 *
 * app/assistant/[id].tsx loads its transactions through loadSafeToSpendInputs,
 * which throws if ANY of its reads fails (profile, transactions, subscriptions,
 * bank_accounts, goals). The screen swallowed that throw, the transactions
 * fell back to [], and `spent_this_month` became 0 — sent to the model as a
 * fact with `data_incomplete_fields` silent about it.
 *
 * The contract pinned here: an unknown month's spend is OMITTED from the model
 * payload (never 0) and NAMED in `data_incomplete_fields`, using the same
 * names lib/atlasContext.ts (voice) uses.
 */

import { readFileSync } from 'fs';
import { join } from 'path';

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
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, type AtlasFinancialContext } from '../lib/gemini_v2';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

function baseContext(overrides: Partial<AtlasFinancialContext> = {}): AtlasFinancialContext {
    return {
        user_name: 'Amina',
        wallet_balance: 1200,
        monthly_income: 3000,
        currency_symbol: '£',
        currency_code: 'GBP',
        region: 'GB',
        safe_to_spend_today: 42,
        true_safe_to_spend: 42,
        spent_this_month: 800,
        total_locked_in_pots: 250,
        upcoming_obligations_total: 0,
        pots: [],
        goals: [],
        upcoming_obligations: [],
        all_obligations: [],
        financial_personality: null,
        ...overrides,
    } as AtlasFinancialContext;
}

/** The contextJSON string the proxy was called with, parsed back to an object. */
async function capturedContext(context: AtlasFinancialContext): Promise<any> {
    invokeMock.mockResolvedValue({
        data: { result: JSON.stringify({ type: 'chat', text_reply: 'ok' }) },
        error: null,
    } as any);
    await getAtlasResponse([], context, 'how much have I spent this month?');
    const payload = (invokeMock.mock.calls.at(-1)?.[1] as any)?.body?.payload;
    return JSON.parse(payload.contextJSON);
}

describe('getAtlasResponse — an unknown month of spending is omitted and named, never £0', () => {
    beforeEach(() => invokeMock.mockReset());

    it('omits spent_this_month and lists it as missing when it is null', async () => {
        const parsed = await capturedContext(baseContext({ spent_this_month: null }));
        expect(parsed).not.toHaveProperty('spent_this_month');
        expect(parsed.data_incomplete).toBe(true);
        expect(parsed.data_incomplete_fields).toContain('spent_this_month');
    });

    it('keeps the names the caller already declared alongside its own', async () => {
        const parsed = await capturedContext(baseContext({
            spent_this_month: null,
            data_incomplete_fields: ['transactions', 'safe_to_spend_today'],
        }));
        expect(parsed.data_incomplete_fields).toEqual(
            expect.arrayContaining(['transactions', 'safe_to_spend_today', 'spent_this_month']),
        );
        // Listed once, even when the caller named it too.
        const twice = await capturedContext(baseContext({
            spent_this_month: null,
            data_incomplete_fields: ['spent_this_month'],
        }));
        expect(twice.data_incomplete_fields.filter((f: string) => f === 'spent_this_month')).toHaveLength(1);
    });

    it('still sends a REAL £0 spent as £0.00, and a real figure unchanged', async () => {
        const zero = await capturedContext(baseContext({ spent_this_month: 0 }));
        expect(zero.spent_this_month).toBe('£0.00');
        expect(zero.data_incomplete).toBe(false);
        expect(zero.data_incomplete_fields).toEqual([]);
        const some = await capturedContext(baseContext({ spent_this_month: 800 }));
        expect(some.spent_this_month).toBe('£800.00');
    });
});

// The chat screen cannot be rendered in jest, so its wiring is pinned by source,
// like __tests__/assistantUnknownSafeToSpend.test.ts. The behaviour under it is
// covered against the real loader in __tests__/atlasChatSpend.test.ts.
describe('app/assistant/[id].tsx wiring', () => {
    const src = readFileSync(join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');

    it('carries a "monthly spend known" flag in the screen context', () => {
        expect(src).toContain('spentThisMonthKnown?: boolean;');
        expect(src).toContain('spentThisMonthKnown,');
    });

    it('sends null (key omitted by getAtlasResponse) for an unknown month, not the 0 placeholder', () => {
        expect(src).toContain('spent_this_month: spendForModel.spent_this_month,');
        expect(src).not.toContain('spent_this_month: context!.totalSpentThisMonth,');
    });

    it('names the failed spend inputs in data_incomplete_fields', () => {
        expect(src).toContain('data_incomplete_fields: spendForModel.data_incomplete_fields,');
    });

    it('no longer sums the month from a raw `stsInputs?.transactions ?? []` fallback', () => {
        expect(src).not.toContain('stsInputs?.transactions ?? []');
    });
});

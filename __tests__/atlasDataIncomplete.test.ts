/**
 * The honesty contract: a swallowed read must never reach the model disguised
 * as a fact.
 *
 * Every lookup that builds the Atlas context fails soft — a failed goals query
 * degrades to `[]`, a failed profile read to a zero balance. Those are
 * indistinguishable, at the prompt, from a user who genuinely has no goals and
 * no money. `data_incomplete` + `data_incomplete_fields` are what let the
 * server tell the model "you cannot see this" instead of letting it confidently
 * quote a swallowed zero.
 *
 * These tests pin both halves: the builder NAMES what failed
 * (lib/atlasContext.ts), and getAtlasResponse puts the flags at the TOP LEVEL
 * of the context JSON the server reads (lib/gemini_v2.ts).
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));

jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn(async () => null),
}));

// formatBalance lives in the TrueLayer module, whose unused auth helpers pull
// Expo native linking modules at import time. Keep the real formatter while
// replacing only those native edges for this Node test.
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
// lib/atlasContext → lib/wallet drags in the offline queue, NetInfo and the
// PostHog/expo-constants native chain. None of it is reachable here — the DB
// mock above fails every read first — so stub the one helper atlasContext
// actually calls rather than booting the native edge.
jest.mock('../lib/wallet', () => ({
    manualWalletFromProfile: jest.fn(() => 0),
}));

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, type AtlasFinancialContext } from '../lib/gemini_v2';
import { buildAtlasContext } from '../lib/atlasContext';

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
    await getAtlasResponse([], context, 'how am I doing?');
    const payload = (invokeMock.mock.calls.at(-1)?.[1] as any)?.body?.payload;
    return JSON.parse(payload.contextJSON);
}

describe('getAtlasResponse — data_incomplete threading', () => {
    beforeEach(() => invokeMock.mockReset());

    it('declares a complete context as complete', async () => {
        const parsed = await capturedContext(baseContext());
        expect(parsed.data_incomplete).toBe(false);
        expect(parsed.data_incomplete_fields).toEqual([]);
    });

    it('forwards the builder\'s missing-field list to the top level of contextJSON', async () => {
        const parsed = await capturedContext(baseContext({
            data_incomplete: true,
            data_incomplete_fields: ['goals', 'net_worth'],
        }));
        expect(parsed.data_incomplete).toBe(true);
        expect(parsed.data_incomplete_fields).toEqual(['goals', 'net_worth']);
    });

    it('keeps the flags at the TOP level, where the server prompt reads them', async () => {
        const parsed = await capturedContext(baseContext({
            data_incomplete: true,
            data_incomplete_fields: ['profile'],
        }));
        expect(Object.keys(parsed)).toEqual(
            expect.arrayContaining(['data_incomplete', 'data_incomplete_fields']),
        );
    });
});

describe('buildAtlasContext — names what it could not read', () => {
    it('flags an unusable context rather than returning silent zeros', async () => {
        // supabase.from throws for every table (see the mock above), so the
        // whole gather collapses into the minimal-context fallback.
        const ctx = await buildAtlasContext('user-1');
        expect(ctx.wallet_balance).toBe(0);
        expect(ctx.data_incomplete).toBe(true);
        expect(ctx.data_incomplete_fields).toContain('all');
        // Unknown safe-to-spend is null (omitted from the payload), never a fake £0.
        expect(ctx.safe_to_spend_today).toBeNull();
        // ...and so is the month's spend: never a fake "£0 spent".
        expect(ctx.spent_this_month).toBeNull();
    });

    it('flags a missing user id too — there is nothing real behind those zeros', async () => {
        const ctx = await buildAtlasContext('');
        expect(ctx.data_incomplete).toBe(true);
        expect(ctx.data_incomplete_fields).toContain('all');
    });
});

it('forwards the exact spending-review breakdown and merchant evidence to Atlas', async () => {
    const review = { period: 'trailing 30 days', start: '2026-08-08', end: '2026-09-07', currency: 'GBP', total: 30, excludedForeignCount: 0, categories: [{ category: 'Other', total: 30, transactionCount: 1, sharePercent: 100, merchants: [{ merchant: 'Cafe', total: 30 }] }] };
    const parsed = await capturedContext(baseContext({ spending_review: review }));
    expect(parsed.spending_review).toEqual(review);
});

it('replaces a breakdown introduction with the actual category and merchant amounts', async () => {
    invokeMock.mockResolvedValue({ data: { result: JSON.stringify({ type: 'chat', text_reply: "Other is 74%. Here's how it breaks down:" }) }, error: null } as any);
    const reply = await getAtlasResponse([], baseContext({ spending_review: {
        period: 'trailing 30 days', start: '2026-08-08', end: '2026-09-07', currency: 'GBP', total: 500, excludedForeignCount: 0,
        categories: [
            { category: 'Other', total: 370, transactionCount: 3, sharePercent: 74, merchants: [{ merchant: 'ABC', total: 200 }, { merchant: 'Amarillo', total: 100 }, { merchant: 'Prisma', total: 70 }] },
            { category: 'Food', total: 130, transactionCount: 2, sharePercent: 26, merchants: [] },
        ],
    } }), 'Break down my last 30 days by category');
    if (!('text_reply' in reply)) throw new Error('Expected a spending breakdown');
    expect(reply.text_reply).toContain('Other: £370.00 (74.0%)');
    expect(reply.text_reply).toContain('Food: £130.00 (26.0%)');
    expect(reply.text_reply).toContain('ABC: £200.00');
    expect(reply.text_reply).toContain('Next step:');
    expect(reply.text_reply).not.toMatch(/:\s*$/);
});

// Review MM-1 / MM-3 / MM-4: what the server needs to count the days ahead.
describe('getAtlasResponse — allowance, irregular pay and runway fields', () => {
    beforeEach(() => invokeMock.mockReset());

    it('sends the whole daily allowance next to what is left today', async () => {
        const parsed = await capturedContext(baseContext({ safe_to_spend_today: 0, daily_allowance: 20 }));
        expect(parsed.safe_to_spend_today).toBe('£0.00');
        expect(parsed.daily_allowance).toBe('£20.00');
    });

    it('sends today\'s discretionary spend beside the allowance, and omits it when unknown', async () => {
        const parsed = await capturedContext(baseContext({ safe_to_spend_today: 0, daily_allowance: 100, spent_today_discretionary: 100 }));
        expect(parsed.spent_today_discretionary).toBe('£100.00');
        const unknown = await capturedContext(baseContext({ daily_allowance: 100, spent_today_discretionary: null }));
        expect(unknown).not.toHaveProperty('spent_today_discretionary');
    });

    it('OMITS safe_to_spend_today when it is unknown (null) — never sends a fake £0 left', async () => {
        const parsed = await capturedContext(baseContext({
            safe_to_spend_today: null,
            daily_allowance: null,
            data_incomplete: true,
            data_incomplete_fields: ['safe_to_spend_today'],
        }));
        expect(parsed).not.toHaveProperty('safe_to_spend_today');
        expect(parsed).not.toHaveProperty('daily_allowance');
        expect(parsed.data_incomplete_fields).toEqual(['safe_to_spend_today']);
        // A REAL £0 left is still sent as £0.00.
        const real = await capturedContext(baseContext({ safe_to_spend_today: 0 }));
        expect(real.safe_to_spend_today).toBe('£0.00');
    });

    it('leaves salaried users\' context without the new keys', async () => {
        const parsed = await capturedContext(baseContext());
        expect(parsed).not.toHaveProperty('daily_allowance');
        expect(parsed).not.toHaveProperty('pay_frequency');
        expect(parsed).not.toHaveProperty('stretch_horizon_days');
    });

    it('marks irregular pay, and the stretch horizon only without an income estimate', async () => {
        const stretch = await capturedContext(baseContext({ is_irregular_income: true, has_income_estimate: false, stretch_horizon_days: 45 }));
        expect(stretch.pay_frequency).toBe('irregular');
        expect(stretch.stretch_horizon_days).toBe(45);
        const estimate = await capturedContext(baseContext({ is_irregular_income: true, has_income_estimate: true, stretch_horizon_days: 45 }));
        expect(estimate.pay_frequency).toBe('irregular');
        expect(estimate).not.toHaveProperty('stretch_horizon_days');
    });

    it('passes the runway line through as runway_instruction', async () => {
        const parsed = await capturedContext(baseContext({ runway_note: 'User is on day 10/117 of making GBP 2400.00 last' }));
        expect(parsed.runway_instruction).toMatch(/day 10\/117/);
    });
});

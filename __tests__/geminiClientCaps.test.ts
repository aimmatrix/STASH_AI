/**
 * lib/gemini_v2.ts, the client half of the brain-v2 contract
 * (client-contract.md §CAPABILITY GATING):
 *   - the FX detector only fires on a real two-currency exchange question
 *     (the loose one-currency fallback is gone, and "brand" is not "rand")
 *   - atlas_chat TEXT turns declare client_caps; voice turns declare none
 *   - client_build rides along for telemetry
 *   - the envelope's affordability_result is passed through untouched
 *   - only a caller that asks for it (the Whisper) sends whisper.v2 on chat
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));
jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn(async () => null),
}));
// formatBalance's module pulls Expo linking/browser at import time.
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        functions: { invoke: jest.fn() },
        from: jest.fn(),
        auth: { getUser: jest.fn(), getSession: jest.fn() },
        rpc: jest.fn(),
    },
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('expo-application', () => ({
    nativeApplicationVersion: '2.2.7',
    nativeBuildVersion: '136',
}));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { localDayKey } from '../lib/localDay';
import { readPlansContext, readPurchaseContext } from '../supabase/functions/_shared/purchaseCheck';
import {
    ATLAS_CLIENT_CAPS,
    SOLON_PROPOSALS_CAP,
    WHISPER_CLIENT_CAPS,
    clientCapsFor,
    currentClientBuild,
    detectCurrencyQuery,
    getAtlasResponse,
    getFinancialAdvice,
    isAtlasErrorReply,
    type AtlasFinancialContext,
} from '../lib/gemini_v2';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

const CONTEXT = {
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
} as unknown as AtlasFinancialContext;

const CAP_GRAMMAR = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/;

function lastBody(): { action: string; payload: Record<string, unknown> } {
    const call = invokeMock.mock.calls[invokeMock.mock.calls.length - 1];
    return (call[1] as { body: { action: string; payload: Record<string, unknown> } }).body;
}

function atlasChatBody(): Record<string, unknown> {
    const call = invokeMock.mock.calls.find(
        (c) => (c[1] as { body: { action: string } }).body.action === 'atlas_chat',
    );
    if (!call) throw new Error('atlas_chat was never called');
    return (call[1] as { body: { payload: Record<string, unknown> } }).body.payload;
}

function reply(envelope: object) {
    return { data: { result: JSON.stringify(envelope) }, error: null } as never;
}

beforeEach(() => {
    invokeMock.mockReset();
});

describe('detectCurrencyQuery', () => {
    it.each([
        ['How much is 50 dollars in euros?', { from: 'USD', to: 'EUR', amount: 50 }],
        ['Convert £20 to naira', { from: 'GBP', to: 'NGN', amount: 20 }],
        ['convert 1,500 USD to NGN', { from: 'USD', to: 'NGN', amount: 1500 }],
        ['Convert 5k naira to pounds', { from: 'NGN', to: 'GBP', amount: 5000 }],
        ['exchange 2.5k NGN to GBP', { from: 'NGN', to: 'GBP', amount: 2500 }],
        ['What is 100 rand worth in dollars?', { from: 'ZAR', to: 'USD', amount: 100 }],
        ['Convert 30 brazilian real to euros', { from: 'BRL', to: 'EUR', amount: 30 }],
        ['convert 10000 korean won to pounds', { from: 'KRW', to: 'GBP', amount: 10000 }],
        ['convert 100 TRY to EUR', { from: 'TRY', to: 'EUR', amount: 100 }],
    ])('detects %s', (msg, expected) => {
        expect(detectCurrencyQuery(msg)).toEqual(expected);
    });

    it('never grabs a stray comma as the amount', () => {
        // The old /[\d,]+/ matched the comma after "Hi" first and fell back to 1.
        expect(detectCurrencyQuery('Hi, convert 50 dollars to euros')).toEqual({ from: 'USD', to: 'EUR', amount: 50 });
        expect(detectCurrencyQuery('Convert 50, dollars to euros please')?.amount).toBe(50);
        expect(detectCurrencyQuery('convert dollars to euros')?.amount).toBe(1);
    });

    it.each([
        // "brand" contains "rand", "really" contains "real": whole words only.
        'How much is this brand new jacket for £50? Really want it',
        // "won't" / "I won" is not the Korean won; "try" is not the Turkish lira.
        "How much is £40 in total? I won't overspend",
        'I won £30, how much is that worth?',
        'Can I try to convert £20 into savings?',
        'Is that a real deal, how much is £15 a week?',
        // One currency is never an FX question (the deleted fallback said it was).
        "What's my savings rate?",
        'How much is £120 for concert tickets?',
        'convert 50 dollars',
        'How many £ did I spend on food?',
        // No intent.
        'I spent £5 and $10 today',
    ])('does not fire on %s', (msg) => {
        expect(detectCurrencyQuery(msg)).toBeNull();
    });
});

describe('atlas_chat request', () => {
    it('declares the main_v2 caps and the build on a text turn', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Hi' }));

        await getAtlasResponse([], CONTEXT, 'How am I doing?', 'atlas');

        const payload = atlasChatBody();
        expect(payload.client_caps).toEqual([...ATLAS_CLIENT_CAPS]);
        expect(payload.client_build).toEqual({ app_version: '2.2.7', build: '136', platform: expect.any(String) });
    });

    it('declares caps on a Solon text turn too (the server keeps its proposals null)', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Wait.' }));

        await getAtlasResponse([], CONTEXT, 'Should I buy it?', 'solon');

        // Everything but memory.v1 / memory.v2 (Solon never writes Atlas memory), plus the
        // read-only Solon memory cap (audit 28 Oct; the server still decides each turn).
        expect(atlasChatBody().client_caps).toEqual([...ATLAS_CLIENT_CAPS.filter((cap) => cap !== 'memory.v1' && cap !== 'memory.v2'), 'memory.solon_read.v1', 'proposal.solon.v1']);
        expect(atlasChatBody().client_caps).toEqual(clientCapsFor({ persona: 'solon' }));
    });

    it('declares proposal.solon.v1 on Solon text turns only, with the server\'s own name (review 29 Oct)', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const server = require('../supabase/functions/_shared/clientCaps');
        expect(SOLON_PROPOSALS_CAP).toBe(server.SOLON_PROPOSALS_CAP);
        expect(clientCapsFor({ persona: 'solon' })).toContain(SOLON_PROPOSALS_CAP);
        expect(clientCapsFor({ persona: 'atlas' })).not.toContain(SOLON_PROPOSALS_CAP);
        expect(ATLAS_CLIENT_CAPS).not.toContain(SOLON_PROPOSALS_CAP);
    });

    it('the final evaluation harness declares exactly what a Solon text build declares', () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { SOLON_TEXT_CAPS } = require('../scripts/bench/solon-final-eval.cjs');
        expect(SOLON_TEXT_CAPS).toEqual(clientCapsFor({ persona: 'solon' }));
    });

    it('declares no caps on a voice turn', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Go for it.' }));

        await getAtlasResponse([], CONTEXT, 'Can I get a coffee?', 'solon', { voiceCall: true });

        const payload = atlasChatBody();
        expect(payload).not.toHaveProperty('client_caps');
        expect(payload.voice_call).toBe(true);
    });

    it('sends only well-formed, unique cap names from the DECISIONS main_v2 list', () => {
        expect(new Set(ATLAS_CLIENT_CAPS).size).toBe(ATLAS_CLIENT_CAPS.length);
        for (const cap of [...ATLAS_CLIENT_CAPS, ...WHISPER_CLIENT_CAPS]) {
            expect(cap).toMatch(CAP_GRAMMAR);
            expect(cap.length).toBeLessThanOrEqual(48);
        }
        expect(ATLAS_CLIENT_CAPS).toEqual(expect.arrayContaining([
            'proposal.log_transactions', 'proposal.delete_transaction', 'proposal.edit_transaction',
            'proposal.set_category_budget', 'proposal.plan_day', 'affordability_result.v1',
        ]));
        // Internal-only kinds are never declared.
        expect(ATLAS_CLIENT_CAPS).not.toContain('proposal.set_balance');
    });

    it('does not fetch an FX rate for a one-currency or substring false positive', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Sure.' }));

        await getAtlasResponse([], CONTEXT, 'Can I afford this brand new £50 jacket? Really want it', 'atlas');

        const actions = invokeMock.mock.calls.map((c) => (c[1] as { body: { action: string } }).body.action);
        expect(actions).not.toContain('fetch_exchange_rate');
        const payload = atlasChatBody();
        expect(payload.exchangeRateNote).toBeNull();
        expect(JSON.parse(payload.contextJSON as string).data_incomplete_fields).not.toContain('exchange_rate');
    });
});

describe('atlas_chat payload carries no style flag (the choice lives in profiles.coach_intensity)', () => {
    // "Roast me" is its own stored value, read by the server from the profile.
    // A per-request `roast_me_ui` flag described the BUILD, not the user's
    // choice, and was removed; this pins that it stays gone on every turn shape.
    it.each([
        ['a Solon text turn', 'solon', undefined],
        ['a Solon voice call', 'solon', { voiceCall: true }],
        ['a Solon turn with Atlas roast options', 'solon', { roastMode: true, roastLevel: 4 }],
        ['an Atlas text turn', 'atlas', undefined],
        ['an Atlas default-persona turn', undefined, undefined],
        ['an Atlas Roast Me turn', 'atlas', { roastMode: true, roastLevel: 3 }],
    ] as const)('never sends roast_me_ui on %s', async (_label, persona, opts) => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Hi' }));

        await getAtlasResponse([], CONTEXT, 'roast me', persona as 'solon' | 'atlas' | undefined, opts as never);

        const payload = atlasChatBody();
        expect(payload).not.toHaveProperty('roast_me_ui');
        expect(JSON.stringify(payload)).not.toContain('roast_me_ui');
    });

    it('does not put it in client_caps either', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Wait.' }));

        await getAtlasResponse([], CONTEXT, 'Should I buy it?', 'solon');

        expect(atlasChatBody().client_caps).toEqual(clientCapsFor({ persona: 'solon' }));
        expect(atlasChatBody().client_caps).not.toContain('roast_me_ui');
    });

    it('keeps the Atlas-only roast fields off a Solon turn and on an Atlas Roast Me turn', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Oof.' }));

        await getAtlasResponse([], CONTEXT, 'roast me', 'solon', { roastMode: true, roastLevel: 4 });
        expect(atlasChatBody()).not.toHaveProperty('roast_mode');
        expect(atlasChatBody()).not.toHaveProperty('roast_level');

        invokeMock.mockClear();
        await getAtlasResponse([], CONTEXT, 'roast me', 'atlas', { roastMode: true, roastLevel: 3 });
        expect(atlasChatBody().roast_mode).toBe(true);
        expect(atlasChatBody().roast_level).toBe(3);
    });
});

describe('atlas_chat context: safe-to-spend plans', () => {
    const PLAN_KEYS = ['planned_days', 'plan_room_today', 'usual_daily', 'comeback', 'plans_supported'];
    const withPlans = {
        ...CONTEXT,
        planned_days: [{ date: '2026-10-03', label: 'Night out', amount: 30 }, { date: '2026-10-09', label: null, amount: 45.5 }],
        plan_room_today: 75,
        usual_daily: 10,
        comeback: { day: 3, of: 13, kept: 2, daily_amount: 8.85 },
        plans_supported: true,
    } as unknown as AtlasFinancialContext;

    async function contextJSONFor(context: AtlasFinancialContext, opts?: { voiceCall?: boolean }) {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Hi' }));
        await getAtlasResponse([], context, "I'm going out tonight", 'atlas', opts);
        return atlasChatBody().contextJSON as string;
    }

    it('declares the plan_day cap, so the server may offer the card', () => {
        expect(ATLAS_CLIENT_CAPS).toContain('proposal.plan_day');
    });

    it('sends every field the app knows, as plain numbers, and the server reads them back exactly', async () => {
        const json = await contextJSONFor(withPlans);
        const sent = JSON.parse(json);
        expect(sent.planned_days).toEqual([
            { date: '2026-10-03', label: 'Night out', amount: 30 },
            { date: '2026-10-09', label: null, amount: 45.5 },
        ]);
        expect(sent).toMatchObject({ plan_room_today: 75, usual_daily: 10, plans_supported: true, comeback: { day: 3, of: 13, kept: 2, daily_amount: 8.85 } });
        expect(readPlansContext(json)).toEqual({
            planned_days: [
                { date: '2026-10-03', label: 'Night out', amount: 30 },
                { date: '2026-10-09', label: null, amount: 45.5 },
            ],
            plan_room_today: 75,
            usual_daily: 10,
            comeback: { day: 3, of: 13, kept: 2, daily_amount: 8.85 },
            plans_supported: true,
        });
    });

    it('sends the USER\'s local calendar day as current_date, and the server reads it as that day', async () => {
        const json = await contextJSONFor(withPlans);
        expect(readPurchaseContext(json).today).toBe(localDayKey(new Date()));
    });

    it('leaves every field OUT when the app does not know it: never 0, false or []', async () => {
        const sent = JSON.parse(await contextJSONFor(CONTEXT));
        for (const key of PLAN_KEYS) expect(sent).not.toHaveProperty(key);
        // The server then has nothing to render: an old payload's prompt is unchanged.
        expect(readPlansContext(JSON.stringify(sent))).toBeNull();
    });

    it('an unsupported user sends plans_supported:false and nothing it cannot stand behind', async () => {
        const sent = JSON.parse(await contextJSONFor({ ...CONTEXT, plans_supported: false } as unknown as AtlasFinancialContext));
        expect(sent.plans_supported).toBe(false);
        for (const key of PLAN_KEYS.filter((k) => k !== 'plans_supported')) expect(sent).not.toHaveProperty(key);
    });

    it('drops a comeback the server would refuse, and a planned day with no real amount', async () => {
        const bad = {
            ...CONTEXT,
            planned_days: [
                { date: '2026-10-03', label: 'ok', amount: 20 },
                { date: '2026-10-04', label: 'zero', amount: 0 },
                { date: '2026-10-05', label: 'nan', amount: Number.NaN },
                { label: 'no date', amount: 10 },
            ],
            comeback: { day: 5, of: 3, kept: 0 },
        } as unknown as AtlasFinancialContext;
        const sent = JSON.parse(await contextJSONFor(bad));
        expect(sent.planned_days).toEqual([{ date: '2026-10-03', label: 'ok', amount: 20 }]);
        expect(sent).not.toHaveProperty('comeback');
        for (const comeback of [{ day: 0, of: 3, kept: 0 }, { day: 2, of: 3, kept: 3 }, { day: 1.5, of: 3, kept: 0 }, { day: 1, of: 3, kept: -1 }]) {
            expect(JSON.parse(await contextJSONFor({ ...CONTEXT, comeback } as unknown as AtlasFinancialContext))).not.toHaveProperty('comeback');
        }
    });

    it('rounds money to the currency\'s decimals (OMR keeps the baisa)', async () => {
        const omr = { ...CONTEXT, currency_code: 'OMR', plan_room_today: 12.3456, usual_daily: 1.23449, planned_days: [{ date: '2026-10-03', label: null, amount: 4.5678 }] } as unknown as AtlasFinancialContext;
        const sent = JSON.parse(await contextJSONFor(omr));
        expect(sent).toMatchObject({ plan_room_today: 12.346, usual_daily: 1.234 });
        expect(sent.planned_days[0].amount).toBe(4.568);
    });

    it('text and voice send the same plan fields for the same context', async () => {
        const text = JSON.parse(await contextJSONFor(withPlans));
        const voice = JSON.parse(await contextJSONFor(withPlans, { voiceCall: true }));
        for (const key of PLAN_KEYS) expect(voice[key]).toEqual(text[key]);
    });
});

describe('atlas_chat response', () => {
    it('passes the envelope affordability_result through untouched', async () => {
        const affordability = {
            version: 1, verdict: 'yes_if', currency: 'NGN', item: 'shoes', price: 25000,
            per: 'once', split_ways: null, your_share: null, window: 'weekend', window_days: 2,
            window_budget: 18000, left_after: null, per_day_after: null, ceiling: 30000,
            next_money_date: '2026-09-28', wait_until: null, daily_impact: null, yearly_cost: null,
            reason_code: 'fits_if_low_spend',
        };
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Yes, if you keep it low.', affordability_result: affordability }));

        const res = await getAtlasResponse([], CONTEXT, 'Can I afford ₦25k shoes this weekend?', 'atlas');

        expect(isAtlasErrorReply(res)).toBe(false);
        if (isAtlasErrorReply(res)) return;
        expect(res.affordability_result).toEqual(affordability);
        expect(res.type).toBe('chat');
        expect(res.text_reply).toBe('Yes, if you keep it low.');
    });

    it('passes a malformed affordability_result through raw too (the render site validates)', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Hm.', affordability_result: 'yes' }));

        const res = await getAtlasResponse([], CONTEXT, 'Can I afford it?', 'atlas');

        if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
        expect(res.affordability_result).toBe('yes');
    });

    it('is null when the envelope has none', async () => {
        invokeMock.mockResolvedValue(reply({ type: 'chat', text_reply: 'Hi' }));

        const res = await getAtlasResponse([], CONTEXT, 'Hi', 'atlas');

        if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
        expect(res.affordability_result).toBeNull();
    });
});

describe('chat (Whisper) request', () => {
    it('sends whisper.v2 and the build only when the caller declares it', async () => {
        invokeMock.mockResolvedValue({ data: { result: '{"text":"Hi","action":null}' }, error: null } as never);

        const raw = await getFinancialAdvice([], 'Weekly Total Limit: £10', 'prompt', { clientCaps: WHISPER_CLIENT_CAPS });

        expect(raw).toBe('{"text":"Hi","action":null}');
        const body = lastBody();
        expect(body.action).toBe('chat');
        expect(body.payload.client_caps).toEqual(['whisper.v2']);
        expect(body.payload.client_build).toEqual(currentClientBuild());
    });

    it('adds the resolved language to the payday payload (no caps, no build)', async () => {
        invokeMock.mockResolvedValue({ data: { result: 'Nice payday.' }, error: null } as never);

        await getFinancialAdvice([], '', 'The user just received their payday of £500');

        expect(Object.keys(lastBody().payload).sort()).toEqual(['history', 'language', 'userContext', 'userMessage']);
    });
});

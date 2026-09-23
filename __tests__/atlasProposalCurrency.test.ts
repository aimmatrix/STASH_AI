/**
 * getAtlasResponse re-validates the envelope's action_proposal with the
 * WALLET currency, so the amount cap is the currency's own: a naira proposal
 * above 1,000,000 (an ordinary rent or salary in NGN) survives, while the same
 * number in pounds is still refused.
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));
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
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2.2.7', nativeBuildVersion: '136' }));

import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, isAtlasErrorReply, type AtlasFinancialContext } from '../lib/gemini_v2';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

function context(currency_code: string, currency_symbol: string): AtlasFinancialContext {
    return {
        user_name: 'Amina',
        wallet_balance: 4_000_000,
        monthly_income: 3_000_000,
        currency_symbol,
        currency_code,
        region: currency_code === 'NGN' ? 'NG' : 'GB',
        safe_to_spend_today: 42_000,
        true_safe_to_spend: 42_000,
        spent_this_month: 800_000,
        total_locked_in_pots: 0,
        upcoming_obligations_total: 0,
        pots: [],
        goals: [],
        upcoming_obligations: [],
        all_obligations: [],
        financial_personality: null,
    } as unknown as AtlasFinancialContext;
}

const SALARY = { kind: 'log_transaction', amount: 2_500_000, type: 'income', description: 'September salary', category: 'Other' };

function replyWith(proposal: object) {
    invokeMock.mockResolvedValue({
        data: { result: JSON.stringify({ type: 'chat', text_reply: 'Tap below to log it.', action_proposal: proposal }) },
        error: null,
    } as never);
}

beforeEach(() => invokeMock.mockReset());

it('keeps a naira proposal above 1,000,000 for an NGN wallet', async () => {
    replyWith(SALARY);
    const res = await getAtlasResponse([], context('NGN', '₦'), 'Log my salary of 2.5m', 'atlas');
    if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
    expect(res.action_proposal).toEqual(SALARY);
});

it('still refuses the same number for a GBP wallet', async () => {
    replyWith(SALARY);
    const res = await getAtlasResponse([], context('GBP', '£'), 'Log my salary', 'atlas');
    if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
    expect(res.action_proposal).toBeNull();
});

it('an ordinary amount is accepted in either currency', async () => {
    const lunch = { kind: 'log_transaction', amount: 12.5, type: 'expense', description: 'Lunch', category: 'Food' };
    for (const [code, symbol] of [['GBP', '£'], ['NGN', '₦']]) {
        replyWith(lunch);
        const res = await getAtlasResponse([], context(code, symbol), 'Log lunch', 'atlas');
        if (isAtlasErrorReply(res)) throw new Error('unexpected error reply');
        expect(res.action_proposal).toEqual(lunch);
    }
});

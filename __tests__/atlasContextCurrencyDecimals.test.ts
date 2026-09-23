/**
 * contextJSON money keeps each currency's decimals (review MM-10). OMR has 3:
 * sending OMR 1.235 as "1.24" made the server quote a fake "OMR 1.240" back
 * and judge prices against the wrong allowance. 2-decimal currencies are
 * unchanged.
 */

jest.mock('../lib/functionAuth', () => ({
    invokeAuthedFunction: jest.fn(),
}));
jest.mock('../lib/financialPersonality', () => ({
    getAtlasPersonalityContext: jest.fn(async () => null),
}));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() }, from: jest.fn() },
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

function context(currency_code: string, currency_symbol: string): AtlasFinancialContext {
    return {
        user_name: 'Salim',
        wallet_balance: 120.5,
        monthly_income: 800,
        currency_symbol,
        currency_code,
        region: 'OM',
        safe_to_spend_today: 1.235,
        true_safe_to_spend: 37.125,
        spent_this_month: 45.005,
        total_locked_in_pots: 0,
        upcoming_obligations_total: 0,
        pots: [],
        goals: [],
        upcoming_obligations: [],
        all_obligations: [],
        financial_personality: null,
    };
}

async function contextSentToModel(ctx: AtlasFinancialContext) {
    await getAtlasResponse([], ctx, 'can I afford a karak?');
    const request = invokeMock.mock.calls[0][1] as { body: { payload: { contextJSON: string } } };
    return JSON.parse(request.body.payload.contextJSON);
}

beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ data: { result: '{"type":"chat","text_reply":"ok"}' }, error: null } as any);
});

it('OMR money carries 3 decimals', async () => {
    const sent = await contextSentToModel(context('OMR', 'OMR '));
    expect(sent.safe_to_spend_today).toBe('OMR 1.235');
    expect(sent.true_safe_to_spend).toBe('OMR 37.125');
    expect(sent.spent_this_month).toBe('OMR 45.005');
    expect(sent.wallet_balance).toBe('OMR 120.500');
});

it('GBP money keeps 2 decimals', async () => {
    const sent = await contextSentToModel({ ...context('GBP', '£'), safe_to_spend_today: 20.41, region: 'GB' });
    expect(sent.safe_to_spend_today).toBe('£20.41');
    expect(sent.wallet_balance).toBe('£120.50');
});

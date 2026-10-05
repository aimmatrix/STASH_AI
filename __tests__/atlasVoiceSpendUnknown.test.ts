/**
 * Voice Solon shares the payload builder (lib/gemini_v2.ts) with the text chat,
 * and the same shared loader: when it throws on ANY read (here bank_accounts),
 * lib/atlasContext.ts named `transactions` as missing but still handed the model
 * `spent_this_month: 0`. The month's spend must be null (omitted), not 0.
 */

jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    maybeCompleteAuthSession: jest.fn(),
}));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
jest.mock('../lib/wallet', () => ({
    manualWalletFromProfile: jest.fn(() => 1200),
}));

const mockProfile = {
    monthly_income: 2000,
    monthly_budget: 900,
    manual_wallet_balance: 1200,
    wallet_balance: 1200,
    currency_symbol: '£',
    currency_code: 'GBP',
    region: 'GB',
    full_name: 'Amina Test',
    pay_day: 25,
    next_payday: null,
    working_days_only: false,
    pay_frequency: 'monthly',
    stretch_horizon_days: 30,
    income_mode: null,
};

let mockBankAccountsFail = false;

jest.mock('../lib/supabase', () => {
    const makeChain = (table: string) => {
        const result = () => (
            table === 'profiles'
                ? { data: mockProfile, error: null }
                : table === 'bank_accounts' && mockBankAccountsFail
                    ? { data: null, error: { message: 'boom' } }
                    : { data: [], error: null }
        );
        const chain: any = {};
        for (const m of ['select', 'eq', 'gte', 'lt', 'lte', 'gt', 'order', 'neq', 'is', 'or', 'in', 'not', 'limit', 'filter']) {
            chain[m] = jest.fn(() => chain);
        }
        chain.single = jest.fn(() => Promise.resolve(result()));
        chain.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }));
        chain.then = (res: any, rej: any) => Promise.resolve(result()).then(res, rej);
        return chain;
    };
    return {
        supabase: {
            functions: { invoke: jest.fn() },
            from: jest.fn((table: string) => makeChain(table)),
            auth: { getUser: jest.fn(), getSession: jest.fn(async () => ({ data: { session: null } })) },
            rpc: jest.fn(async () => ({ data: null, error: null })),
        },
    };
});

import { buildAtlasContext } from '../lib/atlasContext';

describe('buildAtlasContext — a failed safe-to-spend read is not "£0 spent this month"', () => {
    beforeEach(() => { mockBankAccountsFail = false; });

    it('sends spent_this_month as null (never 0) and names it, when bank_accounts fails', async () => {
        mockBankAccountsFail = true;
        const ctx = await buildAtlasContext('user-1');
        expect(ctx.data_incomplete).toBe(true);
        expect(ctx.spent_this_month).toBeNull();
        expect(ctx.safe_to_spend_today).toBeNull();
    });

    it('control: with every read healthy an empty month is a KNOWN £0', async () => {
        const ctx = await buildAtlasContext('user-1');
        expect(ctx.spent_this_month).toBe(0);
    });
});

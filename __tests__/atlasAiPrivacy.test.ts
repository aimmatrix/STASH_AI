/**
 * Privacy boundary for Atlas: the rich local domain context may contain bank
 * record IDs and printed last-four values, but the JSON handed to Gemini must
 * not. Human-readable names remain because they are necessary for questions
 * such as "what is on my Amex?" and are disclosed in the privacy notice.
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

function contextWithBankIdentifiers(): AtlasFinancialContext {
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
        cards: [{
            id: 'credit-row-stable-id',
            name: 'Gold Amex',
            network: 'amex',
            is_manual: false,
            last4: '4242',
            balance_minor: 12500,
            credit_limit_minor: 200000,
            available_credit_minor: 187500,
            utilization_pct: 6,
            apr: 24.9,
            last_statement_balance_minor: 10000,
            last_statement_date: '2026-08-01',
            minimum_payment_minor: 2500,
            payment_due_date: '2026-08-25',
            spend_30d_minor: 5000,
            top_category_30d: 'Food',
            currency: 'GBP',
        }],
        cash_accounts: [{
            id: 'cash-row-stable-id',
            name: 'Monzo Current',
            account_type: 'TRANSACTION',
            institution: 'Monzo',
            is_manual: false,
            last4: '9876',
            balance_minor: 120000,
            currency: 'GBP',
        }],
        debit_cards: [{
            id: 'debit-row-stable-id',
            name: 'Everyday Debit',
            network: 'mastercard',
            institution: 'Monzo',
            is_manual: false,
            last4: '1357',
            balance_minor: 120000,
            available_balance_minor: 115000,
            currency: 'GBP',
            spend_30d_minor: 25000,
            top_category_30d: 'Groceries',
        }],
    };
}

describe('Atlas AI privacy boundary', () => {
    beforeEach(() => {
        invokeMock.mockReset();
        invokeMock.mockResolvedValue({
            data: { result: '{"type":"chat","text_reply":"All good."}' },
            error: null,
        } as never);
    });

    it('keeps useful display names but strips stable row IDs and last-four values', async () => {
        await getAtlasResponse([], contextWithBankIdentifiers(), 'Summarise my accounts');

        expect(invokeMock).toHaveBeenCalledTimes(1);
        const request = invokeMock.mock.calls[0][1] as {
            body: { action: string; payload: { contextJSON: string } };
        };
        expect(request.body.action).toBe('atlas_chat');

        const modelContext = JSON.parse(request.body.payload.contextJSON);
        expect(modelContext.user_name).toBe('Amina');
        expect(modelContext.credit_cards.cards[0]).toMatchObject({
            name: 'Gold Amex',
            network: 'amex',
        });
        expect(modelContext.cash_accounts[0]).toMatchObject({
            name: 'Monzo Current',
            institution: 'Monzo',
        });
        expect(modelContext.debit_cards[0]).toMatchObject({
            name: 'Everyday Debit',
            institution: 'Monzo',
        });

        const serialized = request.body.payload.contextJSON;
        expect(serialized).not.toContain('credit-row-stable-id');
        expect(serialized).not.toContain('cash-row-stable-id');
        expect(serialized).not.toContain('debit-row-stable-id');
        expect(serialized).not.toContain('4242');
        expect(serialized).not.toContain('9876');
        expect(serialized).not.toContain('1357');
        expect(modelContext.credit_cards.cards[0]).not.toHaveProperty('last4');
        expect(modelContext.cash_accounts[0]).not.toHaveProperty('last4');
        expect(modelContext.debit_cards[0]).not.toHaveProperty('last4');
    });
});

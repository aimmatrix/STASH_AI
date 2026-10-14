/**
 * Solon currency lineage: unknown currency never becomes $/USD, and every
 * subscription row keeps its own currency (Stash AI Pro is billed by the app
 * store in the storefront currency, not the home currency). Synthetic data.
 */
jest.mock('../lib/functionAuth', () => ({ invokeAuthedFunction: jest.fn() }));
jest.mock('../lib/financialPersonality', () => ({ getAtlasPersonalityContext: jest.fn(async () => null) }));
jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'stashai://') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), maybeCompleteAuthSession: jest.fn() }));

// Every query resolves to an empty result, so the profile read yields null.
jest.mock('../lib/supabase', () => {
    const chain: any = new Proxy(function () {}, {
        get: (_t, prop) => {
            if (prop === 'then') return (res: (v: unknown) => void) => res({ data: null, error: null });
            return () => chain;
        },
        apply: () => chain,
    });
    return {
        supabase: {
            functions: { invoke: jest.fn() },
            from: jest.fn(() => chain),
            auth: { getUser: jest.fn(), getSession: jest.fn(async () => ({ data: { session: null } })) },
            rpc: jest.fn(() => chain),
        },
    };
});
jest.mock('../lib/wallet', () => ({ manualWalletFromProfile: jest.fn(() => 0) }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { resolveCurrencyPair } from '../lib/currencyPair';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { getAtlasResponse, describeSubscriptionRow, type AtlasFinancialContext } from '../lib/gemini_v2';
import { buildAtlasContext } from '../lib/atlasContext';

const invokeMock = invokeAuthedFunction as jest.MockedFunction<typeof invokeAuthedFunction>;

describe('resolveCurrencyPair', () => {
    it.each([
        ['GBP', '£'], ['EUR', '€'], ['USD', '$'], ['OMR', 'ر.ع.'],
    ])('supported code %s uses its registry symbol', (code, symbol) => {
        expect(resolveCurrencyPair(null, code)).toEqual({ code, symbol });
    });
    it('null code + euro symbol resolves to EUR', () => {
        expect(resolveCurrencyPair('€', null)).toEqual({ code: 'EUR', symbol: '€' });
    });
    it('null both is unknown, never USD or $', () => {
        expect(resolveCurrencyPair(null, null)).toEqual({ code: '', symbol: '' });
        expect(resolveCurrencyPair(undefined, undefined)).toEqual({ code: '', symbol: '' });
    });
    it('mismatched $ + EUR: the code wins', () => {
        expect(resolveCurrencyPair('$', 'EUR')).toEqual({ code: 'EUR', symbol: '€' });
    });
    it('invalid code with no usable symbol is unknown', () => {
        expect(resolveCurrencyPair(null, 'XYZ')).toEqual({ code: '', symbol: '' });
        expect(resolveCurrencyPair('?', 'XYZ')).toEqual({ code: '', symbol: '' });
    });
    it('CA$ and A$ stay distinct from $', () => {
        expect(resolveCurrencyPair('CA$', null).code).toBe('CAD');
        expect(resolveCurrencyPair('A$', null).code).toBe('AUD');
    });
});

describe('describeSubscriptionRow', () => {
    it('home GBP row stays plain', () => {
        const r = describeSubscriptionRow({ merchant: 'Netflix', amount: 10.99, cycle: 'monthly', currency_code: 'GBP' }, 'GBP', '£');
        expect(r).toEqual({ merchant: 'Netflix', amount: '£10.99/monthly' });
    });
    it('EUR Stash AI Pro row is labelled in euros and as the store subscription', () => {
        const r = describeSubscriptionRow({ merchant: 'Stash AI Pro', amount: 5.99, cycle: 'monthly', currency_code: 'EUR' }, 'GBP', '£');
        expect(r.amount).toBe('€5.99/monthly');
        expect(r.currency).toBe('EUR');
        expect(r.what).toBe('Stash AI Pro subscription, billed by the app store in EUR');
    });
    it('null-currency row uses the home display currency; a null-currency Pro row gets no home symbol', () => {
        expect(describeSubscriptionRow({ merchant: 'Gym', amount: 20, cycle: 'monthly', currency_code: null }, 'GBP', '£'))
            .toEqual({ merchant: 'Gym', amount: '£20.00/monthly' });
        const pro = describeSubscriptionRow({ merchant: 'Stash AI Pro', amount: 3.99, cycle: 'monthly' }, 'GBP', '£');
        expect(pro.what).toBe('Stash AI Pro subscription, billed by the app store; its currency was not recorded');
        // A placeholder store price must never read as a charge in the budgeting currency.
        expect(pro.amount).toBe('3.99/monthly');
        expect(pro.currency).toBeUndefined();
    });
    it('OMR row keeps 3 decimals', () => {
        const r = describeSubscriptionRow({ merchant: 'Telco', amount: 1.5, cycle: 'monthly', currency_code: 'OMR' }, 'GBP', '£');
        expect(r.amount).toBe('ر.ع.1.500/monthly');
        expect(r.currency).toBe('OMR');
    });
});

function ctx(over: Partial<AtlasFinancialContext>): AtlasFinancialContext {
    return {
        user_name: 'Test', wallet_balance: 100, monthly_income: 1000,
        currency_symbol: '£', currency_code: 'GBP', region: 'GB',
        safe_to_spend_today: 10, true_safe_to_spend: 10, spent_this_month: 5,
        total_locked_in_pots: 0, upcoming_obligations_total: 0,
        pots: [], goals: [], upcoming_obligations: [], all_obligations: [],
        financial_personality: null, ...over,
    } as AtlasFinancialContext;
}

describe('request context', () => {
    beforeEach(() => {
        invokeMock.mockReset();
        invokeMock.mockResolvedValue({ data: { result: '{"type":"chat","text_reply":"ok"}' }, error: null } as any);
    });

    it('active_subscriptions reaches the model with per-row currency', async () => {
        await getAtlasResponse([], ctx({
            subscriptions: [
                { merchant: 'Netflix', amount: 10.99, cycle: 'monthly', currency_code: 'GBP' },
                { merchant: 'Stash AI Pro', amount: 5.99, cycle: 'monthly', currency_code: 'EUR' },
                { merchant: 'Gym', amount: 20, cycle: 'monthly', currency_code: null },
            ],
        }), 'what do I pay for?');
        const payload = (invokeMock.mock.calls[0][1] as any).body.payload;
        const subs = JSON.parse(payload.contextJSON).active_subscriptions;
        expect(subs[0].amount).toBe('£10.99/monthly');
        expect(subs[1].amount).toBe('€5.99/monthly');
        expect(subs[1].currency).toBe('EUR');
        expect(subs[2].amount).toBe('£20.00/monthly');
    });

    it('unknown currency: no code sent, empty symbol, card balance is not relabelled GBP, no throw', async () => {
        await getAtlasResponse([], ctx({
            currency_symbol: '', currency_code: '',
            debit_cards: [{ name: 'Main', network: 'visa', institution: 'X', is_manual: true, currency: '', balance_minor: 1250, available_balance_minor: 1250, spend_30d_minor: 0, top_category_30d: null } as any],
        }), 'hi');
        const payload = (invokeMock.mock.calls[0][1] as any).body.payload;
        expect(payload.currency_code).toBeUndefined();
        expect(payload.currencySymbol).toBe('');
        const sent = JSON.parse(payload.contextJSON);
        expect(sent.debit_cards[0].balance).toBe('12.50');
        expect(payload.contextJSON).not.toMatch(/\$|USD|£|GBP/);
    });
});

describe('buildAtlasContext with null profile currency', () => {
    it('never emits $ or USD', async () => {
        const c = await buildAtlasContext('user-1');
        expect(c.currency_code).toBe('');
        expect(c.currency_symbol).toBe('');
        expect(JSON.stringify(c)).not.toMatch(/\$|USD/);
    });
});

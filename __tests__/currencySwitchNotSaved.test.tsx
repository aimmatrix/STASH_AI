/**
 * Regression guard: a currency switch that doesn't reach the profile must not
 * leave the screen showing it (context/CurrencyContext.tsx setCurrency).
 *
 * The bug this locks down: setCurrency switched the on-screen currency first
 * and only console.error'd when the profiles update failed. The app then showed
 * a currency the database never saved, until the next launch put the old one
 * back without a word. Worse after an accepted Convert: every balance was
 * already in the new currency, so re-choosing it offered the conversion again.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert, Text } from 'react-native';

const profileRow: Record<string, any> = {
    currency_code: 'GBP',
    manual_wallet_balance: 100,
    monthly_income: null,
    income_amount: null,
    monthly_budget: 0,
    budget_limits: null,
};

/** Outcome of each currency write (a profiles update carrying currency_code), in order. */
const mockCurrencyWrites: ('ok' | 'fail' | 'lost')[] = [];
const mockCurrencyWriteCalls: Record<string, any>[] = [];

function mockMakeBuilder(table: string) {
    const builder: any = {
        select: jest.fn(() => builder),
        eq: jest.fn(() => builder),
        is: jest.fn(() => builder),
        gt: jest.fn(() => builder),
        order: jest.fn(() => builder),
        limit: jest.fn(() => builder),
        single: jest.fn(async () => ({ data: table === 'profiles' ? { ...profileRow } : null, error: null })),
        update: jest.fn((payload: Record<string, any>) => {
            if (table !== 'profiles' || !('currency_code' in payload)) return builder;
            mockCurrencyWriteCalls.push(payload);
            const outcome = mockCurrencyWrites.shift() ?? 'ok';
            return {
                eq: jest.fn(async () => {
                    if (outcome === 'fail') return { data: null, error: { message: 'network request failed' } };
                    profileRow.currency_code = payload.currency_code;
                    // 'lost': the write committed but the response never came back.
                    return outcome === 'lost'
                        ? { data: null, error: { message: 'network request failed' } }
                        : { data: null, error: null };
                }),
            };
        }),
        // Every other read comes back empty, so the converters have nothing to do.
        then: (resolve: (v: any) => void) => resolve({ data: [], error: null }),
    };
    return builder;
}

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({ data: { session: { user: { id: 'user-1' } } } })),
            onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
        },
        from: jest.fn((table: string) => mockMakeBuilder(table)),
    },
}));
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => 2000) }));
jest.mock('../lib/regionService', () => ({ resolveRegion: jest.fn(async () => undefined) }));

import { CurrencyProvider, useCurrency } from '../context/CurrencyContext';
import { knownWalletCurrency } from '../lib/walletCurrency';

type SetCurrency = ReturnType<typeof useCurrency>['setCurrency'];

async function mountProvider() {
    let setCurrency: SetCurrency | null = null;
    const Probe = () => {
        const ctx = useCurrency();
        setCurrency = ctx.setCurrency;
        return <Text testID="code">{ctx.currencyCode}</Text>;
    };
    const ui = render(
        <CurrencyProvider>
            <Probe />
        </CurrencyProvider>,
    );
    // The mount read has landed once the remembered currency is primed.
    await waitFor(() => expect(knownWalletCurrency('user-1')).toBe('GBP'));
    return { shown: () => ui.getByTestId('code').props.children as string, setCurrency: () => setCurrency! };
}

/** Answers the conversion prompt with `choice` and records every other alert's title. */
function answerConvertPrompt(choice: 'Convert' | 'Keep Original') {
    const titles: string[] = [];
    jest.spyOn(Alert, 'alert').mockImplementation((title, _msg, buttons) => {
        const match = (buttons as any[] | undefined)?.find((b) => b.text === choice);
        if (match) match.onPress?.();
        else titles.push(title);
    });
    return titles;
}

beforeEach(() => {
    jest.restoreAllMocks();
    profileRow.currency_code = 'GBP';
    mockCurrencyWrites.length = 0;
    mockCurrencyWriteCalls.length = 0;
});

describe('setCurrency when the currency write fails', () => {
    it('puts the saved currency back on screen and says nothing changed', async () => {
        const alerts = answerConvertPrompt('Keep Original');
        mockCurrencyWrites.push('fail', 'fail');
        const { shown, setCurrency } = await mountProvider();

        await act(async () => { await setCurrency()('NGN'); });

        expect(mockCurrencyWriteCalls).toHaveLength(2);
        await waitFor(() => expect(shown()).toBe('GBP'));
        expect(alerts).toEqual(['Currency not changed']);
        expect(knownWalletCurrency('user-1')).toBe('GBP');
    });

    it('a write that landed with its response lost ends up showing what the profile holds', async () => {
        answerConvertPrompt('Keep Original');
        mockCurrencyWrites.push('lost', 'lost');
        const { shown, setCurrency } = await mountProvider();

        await act(async () => { await setCurrency()('NGN'); });

        // It can't know the write landed, so it says so and asks the profile.
        await waitFor(() => expect(shown()).toBe('NGN'));
        expect(knownWalletCurrency('user-1')).toBe('NGN');
    });

    it('after a conversion, retries once, keeps the converted currency shown and warns against converting twice', async () => {
        const alerts = answerConvertPrompt('Convert');
        mockCurrencyWrites.push('fail', 'fail');
        const { shown, setCurrency } = await mountProvider();

        await act(async () => { await setCurrency()('NGN'); });

        expect(mockCurrencyWriteCalls).toHaveLength(2);
        // The balances are in naira now; showing £ would be wrong as well.
        expect(shown()).toBe('NGN');
        expect(alerts).toEqual(['Currency not saved']);
    });

    it('a retry that lands after a conversion finishes the switch quietly', async () => {
        const alerts = answerConvertPrompt('Convert');
        mockCurrencyWrites.push('fail', 'ok');
        const { shown, setCurrency } = await mountProvider();

        await act(async () => { await setCurrency()('NGN'); });

        expect(shown()).toBe('NGN');
        expect(alerts).toEqual([]);
        expect(profileRow.currency_code).toBe('NGN');
        expect(knownWalletCurrency('user-1')).toBe('NGN');
    });
});

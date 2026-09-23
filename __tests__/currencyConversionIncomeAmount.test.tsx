/**
 * Regression guard for the profiles half of `convertAllBalances`
 * (context/CurrencyContext.tsx).
 *
 * The bug this locks down: `profiles.income_amount` — the RAW per-paycheck
 * figure the user typed — was missing from the conversion, so a GBP→NGN switch
 * left "10" sitting under a ₦ symbol. That single omission had three teeth:
 *  1. the Settings income input showed the stale number,
 *  2. the next income save re-derived `monthly_income` from that stale raw
 *     amount and silently reverted the converted value in the DB,
 *  3. `lib/paydayTrigger.ts` credited weekly/biweekly paychecks at the old
 *     magnitude (₦10 instead of the converted amount).
 * So `income_amount` must convert in LOCKSTEP with `monthly_income` — and must
 * stay untouched when the user declines the conversion offer.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

const profileRow: Record<string, any> = {
    currency_code: 'GBP',
    manual_wallet_balance: 100,
    monthly_income: 43.33,
    income_amount: 10,
    monthly_budget: 0,
    budget_limits: null,
};

/** Every `.update()` the conversion issues, in call order. */
const mockUpdates: { table: string; payload: Record<string, any> }[] = [];

function mockMakeBuilder(table: string) {
    const builder: any = {
        select: jest.fn(() => builder),
        eq: jest.fn(() => builder),
        is: jest.fn(() => builder),
        gt: jest.fn(() => builder),
        order: jest.fn(() => builder),
        limit: jest.fn(() => builder),
        single: jest.fn(async () => ({
            data: table === 'profiles' ? profileRow : null,
            error: null,
        })),
        update: jest.fn((payload: Record<string, any>) => {
            mockUpdates.push({ table, payload });
            return builder;
        }),
        upsert: jest.fn(() => builder),
        // Thenable so `await supabase.from(t).select(...).eq(...)` resolves.
        // Non-profile tables return no rows, which short-circuits their
        // converters — this test is only about the profiles update shape.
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

jest.mock('../lib/exchangeRates', () => ({
    // 1 GBP = 2000 NGN — a rate big enough that a missed conversion is obvious.
    getExchangeRate: jest.fn(async () => 2000),
}));
jest.mock('../lib/regionService', () => ({ resolveRegion: jest.fn(async () => undefined) }));

import { CurrencyProvider, useCurrency } from '../context/CurrencyContext';

type SetCurrency = ReturnType<typeof useCurrency>['setCurrency'];

/** Renders the provider and hands back its `setCurrency`. */
function mountProvider(): Promise<SetCurrency> {
    let captured: SetCurrency | null = null;
    const Probe = () => {
        captured = useCurrency().setCurrency;
        return null;
    };
    render(
        <CurrencyProvider>
            <Probe />
        </CurrencyProvider>,
    );
    return waitFor(() => {
        if (!captured) throw new Error('provider not mounted');
        return captured;
    });
}

/** Answers the "Convert balances?" prompt with the given button label. */
function answerConvertPrompt(button: 'Convert' | 'Keep Original') {
    return jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
        const match = (buttons as any[] | undefined)?.find((b) => b.text === button);
        match?.onPress?.();
    });
}

const profileUpdate = () => mockUpdates.find((u) => u.table === 'profiles' && 'income_amount' in u.payload)
    ?? mockUpdates.find((u) => u.table === 'profiles' && 'monthly_income' in u.payload);

beforeEach(() => {
    mockUpdates.length = 0;
    jest.restoreAllMocks();
});

describe('convertAllBalances — profiles update shape', () => {
    it('converts income_amount alongside monthly_income when the user accepts', async () => {
        answerConvertPrompt('Convert');
        const setCurrency = await mountProvider();

        await act(async () => { await setCurrency('NGN'); });

        const update = profileUpdate();
        expect(update).toBeDefined();
        // The raw per-paycheck figure must be re-denominated, not left at 10.
        expect(update!.payload.income_amount).toBe(20000);
        // ...and in lockstep with the normalized monthly it derives.
        expect(update!.payload.monthly_income).toBe(86660);
        expect(update!.payload.manual_wallet_balance).toBe(200000);
        expect(update!.payload.wallet_balance).toBe(200000);
    });

    it('leaves income_amount untouched when the user declines the conversion', async () => {
        answerConvertPrompt('Keep Original');
        const setCurrency = await mountProvider();

        await act(async () => { await setCurrency('NGN'); });

        // Declining must skip the whole re-denomination — income_amount and
        // monthly_income stay consistent with each other and with the pots,
        // goals and transactions that were also left alone.
        const converted = mockUpdates.find(
            (u) => u.table === 'profiles' && ('income_amount' in u.payload || 'monthly_income' in u.payload),
        );
        expect(converted).toBeUndefined();
        // The currency switch itself still lands.
        expect(mockUpdates.some((u) => u.table === 'profiles' && u.payload.currency_code === 'NGN')).toBe(true);
    });

    it('omits income_amount from the update when the profile has none', async () => {
        answerConvertPrompt('Convert');
        profileRow.income_amount = null;
        const setCurrency = await mountProvider();

        await act(async () => { await setCurrency('NGN'); });

        const update = profileUpdate();
        expect(update).toBeDefined();
        expect(update!.payload).not.toHaveProperty('income_amount');
        profileRow.income_amount = 10;
    });
});

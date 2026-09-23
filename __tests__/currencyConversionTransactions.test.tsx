/**
 * How a wallet-currency change treats transactions.currency_code
 * (context/CurrencyContext.tsx).
 *
 * The bug: Convert multiplied every row's `amount` by the rate and never
 * touched `currency_code` — so converted rows kept a stale tag, linked-account
 * rows (already in the provider's currency) were converted too, and a retry
 * after a partial failure converted the rows that had succeeded a second time.
 *
 * Now Convert re-denominates only rows whose money is in the old wallet
 * currency (lib/walletCurrency.ts isWalletCurrencyTxn), moving amount and tag
 * in the same write. Keep Original leaves both alone — the tag keeps saying
 * what the amount is in, as goals and the runway keep their own currency.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';
import { CurrencyProvider, useCurrency } from '../context/CurrencyContext';
import { knownWalletCurrency } from '../lib/walletCurrency';

const mockProfile: Record<string, any> = {
    currency_code: 'NGN',
    manual_wallet_balance: 0,
    monthly_income: 0,
    income_amount: 0,
    monthly_budget: 0,
    budget_limits: null,
};

type MockTxn = { id: string; amount: number; currency_code: string | null; bank_account_id: string | null; external_id: string | null };
const mockTxns: MockTxn[] = [
    // Logged before inserts stamped a currency: NGN money under the GBP default.
    { id: 't-legacy', amount: -1500, currency_code: 'GBP', bank_account_id: null, external_id: null },
    { id: 't-stamped', amount: -200, currency_code: 'NGN', bank_account_id: null, external_id: 'local:x' },
    // Linked account: the provider's EUR, untouched by a wallet switch.
    { id: 't-linked', amount: -20, currency_code: 'EUR', bank_account_id: 'acct-linked', external_id: 'eb:1' },
    // Split ledger stamps its currency on purpose.
    { id: 't-split', amount: -10, currency_code: 'GBP', bank_account_id: null, external_id: 'split:p1:payer' },
    // Already in USD (e.g. moved by an earlier, partly failed Convert).
    { id: 't-usd', amount: -5, currency_code: 'USD', bank_account_id: null, external_id: null },
];

type Call = {
    table: string;
    op: 'select' | 'update';
    payload?: Record<string, any>;
    filters: [string, string, any][];
    limit?: number;
};
const mockCalls: Call[] = [];
const mockTxnSelects: Call[] = [];

function mockResult(table: string, call: Call) {
    if (call.op === 'update') return { data: null, error: null };
    if (table === 'transactions') {
        // Keyset paging like PostgREST: id > after, ordered by id, capped by limit.
        const after = call.filters.find((f) => f[0] === 'gt' && f[1] === 'id')?.[2];
        const page = [...mockTxns]
            .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
            .filter((t) => after === undefined || t.id > after)
            .slice(0, call.limit ?? Infinity);
        return { data: page, error: null };
    }
    if (table === 'bank_accounts') {
        const manual = call.filters.find((f) => f[1] === 'is_manual')?.[2];
        return { data: manual === false ? [{ id: 'acct-linked' }] : [], error: null };
    }
    return { data: [], error: null };
}

function mockMakeBuilder(table: string) {
    const call: Call = { table, op: 'select', filters: [] };
    const builder: any = {
        select: jest.fn(() => builder),
        eq: jest.fn((c: string, v: any) => { call.filters.push(['eq', c, v]); return builder; }),
        is: jest.fn((c: string, v: any) => { call.filters.push(['is', c, v]); return builder; }),
        gt: jest.fn((c: string, v: any) => { call.filters.push(['gt', c, v]); return builder; }),
        order: jest.fn(() => builder),
        limit: jest.fn((n: number) => { call.limit = n; return builder; }),
        single: jest.fn(async () => ({ data: table === 'profiles' ? mockProfile : null, error: null })),
        update: jest.fn((payload: Record<string, any>) => {
            call.op = 'update';
            call.payload = payload;
            mockCalls.push(call);
            return builder;
        }),
        then: (resolve: (v: any) => void) => {
            if (table === 'transactions' && call.op === 'select') mockTxnSelects.push(call);
            return resolve(mockResult(table, call));
        },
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
    // 1 NGN = 0.0007 USD.
    getExchangeRate: jest.fn(async () => 0.0007),
}));
jest.mock('../lib/regionService', () => ({ resolveRegion: jest.fn(async () => undefined) }));

type SetCurrency = ReturnType<typeof useCurrency>['setCurrency'];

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

const txnUpdates = () => mockCalls.filter((c) => c.table === 'transactions');
const idOf = (c: Call) => c.filters.find((f) => f[0] === 'eq' && f[1] === 'id')?.[2];
const profileSwitch = () => mockCalls.find((c) => c.table === 'profiles' && c.payload?.currency_code === 'USD');

beforeEach(() => {
    mockCalls.length = 0;
    mockTxnSelects.length = 0;
    jest.restoreAllMocks();
});

describe('wallet-currency change → transactions.currency_code', () => {
    it('remembers the wallet currency the profile holds, for inserts to stamp', async () => {
        await mountProvider();
        await waitFor(() => expect(knownWalletCurrency('user-1')).toBe('NGN'));
    });

    it('Convert: re-denominates only wallet-currency rows, moving amount and tag together', async () => {
        answerConvertPrompt('Convert');
        const setCurrency = await mountProvider();

        await act(async () => { await setCurrency('USD'); });

        const updates = txnUpdates();
        expect(updates.map(idOf).sort()).toEqual(['t-legacy', 't-stamped']);
        const byId = Object.fromEntries(updates.map((c) => [idOf(c), c.payload]));
        expect(byId['t-legacy']).toEqual({ amount: -1.05, currency_code: 'USD' });
        expect(byId['t-stamped']).toEqual({ amount: -0.14, currency_code: 'USD' });
        expect(profileSwitch()).toBeDefined();
        expect(knownWalletCurrency('user-1')).toBe('USD');
    });

    it('Keep Original: transactions keep their amounts and their tags', async () => {
        answerConvertPrompt('Keep Original');
        const setCurrency = await mountProvider();

        await act(async () => { await setCurrency('USD'); });

        expect(txnUpdates()).toEqual([]);
        expect(profileSwitch()).toBeDefined();
        expect(knownWalletCurrency('user-1')).toBe('USD');
    });

    it('Convert pages past the 1000-row read cap', async () => {
        const bulk = Array.from({ length: 1500 }, (_, i) => ({
            id: `bulk-${String(i).padStart(4, '0')}`, amount: -1, currency_code: 'GBP', bank_account_id: null, external_id: null,
        }));
        mockTxns.push(...bulk);
        try {
            answerConvertPrompt('Convert');
            const setCurrency = await mountProvider();

            await act(async () => { await setCurrency('USD'); });

            const converted = txnUpdates().map(idOf);
            expect(converted).toHaveLength(1502); // 1500 bulk + t-legacy + t-stamped
            expect(new Set(converted).size).toBe(1502);
            // 1505 rows at 1000 a page: two full reads and the empty one that ends it.
            expect(mockTxnSelects).toHaveLength(3);
        } finally {
            mockTxns.splice(5);
        }
    });
});

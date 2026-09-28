/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories can't reach the file's imports */
/**
 * Manual banks on Your accounts. bank_connections is read-only to clients
 * (migration 20260827120000), so a client delete there always fails with
 * "permission denied for table bank_connections": "Remove manual cards" did,
 * from that migration until 2026-09-24. The screen now deletes the account rows
 * (which clients may) and hides a manual bank with nothing left under it.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import ConnectedAccountsScreen from '../app/connected-accounts';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: { featureFlags: { openBanking: false } } } } }));
jest.mock('expo-router', () => {
    const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
    return { router: mockRouter, useRouter: () => mockRouter, useLocalSearchParams: () => ({}), Stack: { Screen: () => null } };
});
jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) };
});
const mockDeletes: { table: string; filters: [string, unknown][] }[] = [];
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn(async () => ({ data: { user: null } })) },
        from: (table: string) => ({
            // Reads (the cards' 30-day spend) come back empty through any chain of filters.
            select: () => {
                const query: object = new Proxy({}, {
                    get: (_target, prop) => prop === 'then'
                        ? (resolve: (r: { data: never[]; error: null }) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve)
                        : () => query,
                });
                return query;
            },
            delete: () => {
                const entry = { table, filters: [] as [string, unknown][] };
                mockDeletes.push(entry);
                const chain = {
                    eq: (column: string, value: unknown) => { entry.filters.push([column, value]); return chain; },
                    in: (column: string, values: unknown) => { entry.filters.push([column, values]); return chain; },
                    then: (resolve: (r: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve),
                };
                return chain;
            },
        }),
    },
}));
jest.mock('../lib/banking/trueLayer', () => ({
    BankConnectError: class MockBankConnectError extends Error {},
    syncBankConnections: jest.fn(),
    connectTrueLayer: jest.fn(),
    disconnectBankConnection: jest.fn(),
    creditUtilization: () => null,
    formatBalance: () => '£0.00',
    humanizeAccountType: (type: string | null) => type ?? '',
    isCreditCard: (a: { account_type: string | null }) => a.account_type === 'CREDIT_CARD',
    isDebitCard: (a: { account_type: string | null }) => a.account_type === 'DEBIT_CARD',
}));
jest.mock('../lib/banking/enableBanking', () => ({ syncEnableBanking: jest.fn() }));
jest.mock('../lib/banking/plaid', () => ({}));
let mockConnections: unknown[] = [];
let mockAccounts: unknown[] = [];
let mockAccountsFailed = false;
let mockConnectionsError: string | null = null;
const mockRefresh = jest.fn(async () => {});
jest.mock('../hooks/useBankConnections', () => ({
    useBankConnections: () => ({ connections: mockConnections, accounts: mockAccounts, accountsFailed: mockAccountsFailed, error: mockConnectionsError, loading: false, refreshing: false, refresh: mockRefresh }),
}));
jest.mock('../lib/currencyAggregation', () => ({
    bucketByCurrency: () => ({}),
    formatMultiCurrencyTotal: () => '£0.00',
    hasMixedCurrencies: () => false,
    useExchangeRates: () => ({ rates: {} }),
}));
jest.mock('../components/MainAccountCard', () => ({ MainAccountCard: () => null }));
jest.mock('../components/MainAccountDuplicateNotice', () => ({ MainAccountDuplicateNotice: () => null }));
jest.mock('../components/BankNameSheet', () => ({ BankNameSheet: () => null }));
jest.mock('../components/ui/ActionButtons', () => ({
    DeleteButton: ({ label, onPress }: { label: string; onPress: () => void }) => {
        const { Pressable, Text } = require('react-native');
        return require('react').createElement(Pressable, { accessibilityRole: 'button', onPress }, require('react').createElement(Text, null, label));
    },
}));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
const mockConfirm = jest.fn();
jest.mock('../lib/webConfirm', () => ({ confirmAction: (...args: unknown[]) => mockConfirm(...args) }));
const mockEmit = jest.fn();
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (...args: unknown[]) => mockEmit(...args) }));

const manualBank = (id: string, institution_name: string) => ({
    id, user_id: 'user-1', provider: 'manual', institution_id: null, institution_name, institution_logo_url: null, status: 'active',
    last_error: null, last_error_at: null, last_synced_at: null, consent_expires_at: null, sync_in_progress: false, created_at: '', updated_at: '',
});
const account = (id: string, connection_id: string, account_name: string, account_type = 'TRANSACTION') => ({
    id, connection_id, user_id: 'user-1', external_account_id: `manual-${id}`, account_name, account_type, currency: 'GBP',
    balance_minor: 10000, is_hidden: false, is_manual: true,
});

beforeEach(() => {
    mockDeletes.length = 0;
    mockConfirm.mockReset();
    mockRefresh.mockClear();
    mockEmit.mockReset();
    mockConnections = [];
    mockAccounts = [];
    mockAccountsFailed = false;
    mockConnectionsError = null;
});

it('hides a manual bank with nothing left under it', () => {
    mockConnections = [manualBank('c-revolut', 'Revolut'), manualBank('c-chase', 'Chase')];
    mockAccounts = [account('a1', 'c-chase', 'Chase · Current')];
    const ui = render(<ConnectedAccountsScreen />);
    expect(ui.getByText('Chase')).toBeTruthy();
    expect(ui.queryByText('Revolut')).toBeNull();
    expect(ui.getByText('Other accounts')).toBeTruthy();
});

it('drops the "Other accounts" heading when every manual bank is empty', () => {
    mockConnections = [manualBank('c-revolut', 'Revolut')];
    const ui = render(<ConnectedAccountsScreen />);
    expect(ui.queryByText('Revolut')).toBeNull();
    expect(ui.queryByText('Other accounts')).toBeNull();
});

it('keeps every manual bank on screen when the accounts failed to load', () => {
    mockConnections = [manualBank('c-revolut', 'Revolut')];
    mockAccountsFailed = true;
    const ui = render(<ConnectedAccountsScreen />);
    expect(ui.getByText('Revolut')).toBeTruthy();
});

// A failed load looked like "no accounts" and invited adding them all again.
it('says when the accounts could not be loaded', () => {
    mockConnections = [manualBank('c-revolut', 'Revolut')];
    mockAccountsFailed = true;
    expect(render(<ConnectedAccountsScreen />).getByText("Couldn't load your accounts. Pull to refresh.")).toBeTruthy();
    mockAccountsFailed = false;
    mockConnectionsError = 'network';
    mockConnections = [];
    expect(render(<ConnectedAccountsScreen />).getByText("Couldn't load your accounts. Pull to refresh.")).toBeTruthy();
});

it('shows no load error when everything loaded', () => {
    mockConnections = [manualBank('c-chase', 'Chase')];
    mockAccounts = [account('a1', 'c-chase', 'Chase · Current')];
    expect(render(<ConnectedAccountsScreen />).queryByText("Couldn't load your accounts. Pull to refresh.")).toBeNull();
});

it('marks an account that is hidden from the totals', () => {
    mockConnections = [manualBank('c-chase', 'Chase')];
    mockAccounts = [
        account('a1', 'c-chase', 'Chase · Current'),
        { ...account('a2', 'c-chase', 'Chase · Business'), is_hidden: true },
    ];
    const ui = render(<ConnectedAccountsScreen />);
    expect(ui.getAllByText('Hidden from totals')).toHaveLength(1);
});

it('offers "Remove manual cards" only where there are cards to remove', () => {
    mockConnections = [manualBank('c-chase', 'Chase')];
    mockAccounts = [account('a1', 'c-chase', 'Chase · Current')];
    const ui = render(<ConnectedAccountsScreen />);
    expect(ui.getByText('Chase')).toBeTruthy();
    expect(ui.queryByText('Remove manual cards')).toBeNull();
});

it('"Remove manual cards" deletes only the card rows, never the bank or its other accounts', async () => {
    mockConnections = [manualBank('c-chase', 'Chase')];
    mockAccounts = [account('a1', 'c-chase', 'Chase · Current'), account('card-1', 'c-chase', 'Amex', 'CREDIT_CARD')];
    const ui = render(<ConnectedAccountsScreen />);
    fireEvent.press(ui.getByText('Remove manual cards'));
    expect(mockDeletes).toHaveLength(0);
    const options = mockConfirm.mock.calls[0][2] as { text: string; onPress?: () => Promise<void> }[];
    await act(async () => { await options.find(o => o.text === 'Remove')?.onPress?.(); });
    expect(mockDeletes).toEqual([{ table: 'bank_accounts', filters: [['connection_id', 'c-chase'], ['account_type', ['CREDIT_CARD', 'DEBIT_CARD']]] }]);
    expect(mockEmit).toHaveBeenCalledWith('manual-cards-removed');
    expect(mockRefresh).toHaveBeenCalledTimes(1);
});

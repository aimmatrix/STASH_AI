import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { MainAccountDuplicateNotice } from '../components/MainAccountDuplicateNotice';
import type { BankAccount, BankConnection } from '../lib/banking/trueLayer';

let mockMainName: string | null = 'Chase';
const mockDeletes: { table: string; filters: [string, unknown][] }[] = [];
const mockConfirm = jest.fn();
const mockEmit = jest.fn();

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/walletName', () => ({ useWalletDisplayName: () => mockMainName }));
jest.mock('../lib/webConfirm', () => ({ confirmAction: (...args: unknown[]) => mockConfirm(...args) }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: (...args: unknown[]) => mockEmit(...args) }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => ({
            delete: () => {
                const entry = { table, filters: [] as [string, unknown][] };
                mockDeletes.push(entry);
                const chain = {
                    eq: (column: string, value: unknown) => { entry.filters.push([column, value]); return chain; },
                    then: (resolve: (r: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve),
                };
                return chain;
            },
        }),
    },
}));

const connection = (id: string, institution_name: string): BankConnection => ({
    id, user_id: 'user-1', provider: 'manual', institution_id: null, institution_name, institution_logo_url: null, status: 'active',
    last_error: null, last_error_at: null, last_synced_at: null, consent_expires_at: null, sync_in_progress: false, created_at: '', updated_at: '',
} as BankConnection);
const account = (id: string, connection_id: string, account_name: string, balance_minor = 315000): BankAccount => ({
    id, connection_id, user_id: 'user-1', external_account_id: `manual-${id}`, account_name, account_type: 'TRANSACTION', currency: 'GBP',
    balance_minor, available_balance_minor: null, overdraft_minor: null, credit_limit_minor: null, available_credit_minor: null,
    last_statement_balance_minor: null, last_statement_date: null, minimum_payment_minor: null, payment_due_date: null, apr: null,
    card_network: null, card_name: null, account_number_last4: null, sort_code_last2: null, last_balance_at: null, last_transaction_at: null,
    is_hidden: false, is_manual: true,
});

const QUESTION = 'Chase · Current may be your main account counted twice. It adds £3,150.00 to your total.';

beforeEach(async () => {
    mockMainName = 'Chase';
    mockDeletes.length = 0;
    mockConfirm.mockReset();
    mockEmit.mockReset();
    await AsyncStorage.clear();
});

it('asks about the reported copy: main account "Chase" plus a manual "Chase · Current"', async () => {
    const ui = render(<MainAccountDuplicateNotice accounts={[account('a1', 'c1', 'Chase · Current')]} connections={[connection('c1', 'Chase')]} />);
    expect(await ui.findByText(QUESTION)).toBeTruthy();
    expect(ui.getByText('Remove it')).toBeTruthy();
    expect(ui.getByText("It's a different account")).toBeTruthy();
});

it('stays quiet for an account at another bank, or while the main account has no name', async () => {
    const other = render(<MainAccountDuplicateNotice accounts={[account('a1', 'c1', 'Monzo · Current')]} connections={[connection('c1', 'Monzo')]} />);
    await act(async () => {});
    expect(other.queryByText(/counted twice/)).toBeNull();
    other.unmount();
    mockMainName = null;
    const unnamed = render(<MainAccountDuplicateNotice accounts={[account('a1', 'c1', 'Chase · Current')]} connections={[connection('c1', 'Chase')]} />);
    await act(async () => {});
    expect(unnamed.queryByText(/counted twice/)).toBeNull();
});

it('remembers "It\'s a different account" for that account', async () => {
    const props = { accounts: [account('a1', 'c1', 'Chase · Current')], connections: [connection('c1', 'Chase')] };
    const ui = render(<MainAccountDuplicateNotice {...props} />);
    fireEvent.press(await ui.findByText("It's a different account"));
    expect(ui.queryByText(QUESTION)).toBeNull();
    await waitFor(async () => expect(await AsyncStorage.getItem('main_account_copy_dismissed_user-1')).toBe('["a1"]'));
    ui.unmount();
    const again = render(<MainAccountDuplicateNotice {...props} />);
    await act(async () => {});
    expect(again.queryByText(QUESTION)).toBeNull();
    expect(mockDeletes).toHaveLength(0);
});

it('removes only the account row, and only after the confirmation', async () => {
    const ui = render(<MainAccountDuplicateNotice accounts={[account('a1', 'c1', 'Chase · Current')]} connections={[connection('c1', 'Chase')]} />);
    fireEvent.press(await ui.findByText('Remove it'));
    expect(mockDeletes).toHaveLength(0);
    expect(mockEmit).not.toHaveBeenCalled();
    const [title, message, options] = mockConfirm.mock.calls[0];
    expect(title).toBe('Remove Chase · Current?');
    expect(message).toBe('Your main account stays as it is. Your total goes down by £3,150.00.');
    expect(options.map((o: { text: string }) => o.text)).toEqual(['Keep it', 'Remove']);
    await act(async () => { await options[1].onPress(); });
    // Never the connection: clients can't delete bank_connections (20260827120000).
    expect(mockDeletes).toEqual([{ table: 'bank_accounts', filters: [['id', 'a1'], ['user_id', 'user-1']] }]);
    // A DELETE never reaches the user_id-filtered realtime channels: the dashboard total reloads on this.
    expect(mockEmit).toHaveBeenCalledWith('main-account-copy-removed');
});

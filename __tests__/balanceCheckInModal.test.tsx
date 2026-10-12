/**
 * components/BalanceCheckInModal.tsx, the balance check-in sheet
 * (docs/audits/logging-deep-dive-2026-09-27, option A). The writes it calls
 * are mocked here and tested in balanceCheckIn.test.ts.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

// ── Supabase: rpc + a chainable, thenable query builder that records calls ──
const mockRpc = jest.fn();
const mockCalls: unknown[][] = [];
let mockResult: { data: unknown; error: unknown } = { data: null, error: null };
/** Per-table overrides of mockResult (the sheet reads profiles and bank_accounts). */
const mockTableResult: Record<string, { data: unknown; error: unknown }> = {};
function mockBuilder(table = '') {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order', 'limit', 'update', 'lt']) {
        b[m] = (...args: unknown[]) => { mockCalls.push([m, ...args]); return b; };
    }
    const result = () => mockTableResult[table] ?? mockResult;
    b.maybeSingle = async () => result();
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(result()).then(res, rej);
    return b;
}
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        from: (table: string) => { mockCalls.push(['from', table]); return mockBuilder(table); },
    },
}));

jest.mock('../lib/analytics', () => ({
    Analytics: { balanceCheckInOpened: jest.fn() },
    track: jest.fn(),
}));
import { Analytics, track } from '../lib/analytics';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

/** Every captured balance_checkin_failed passes the canonical catalogue on its own (RULE 7). */
function expectCanonical(name: string, props: Record<string, unknown>) {
    const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
    expect(validateCanonical(name, props).edits).toBe(0);
    expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
}

// ── The sheet ────────────────────────────────────────────────────────────────

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }) }));
jest.mock('../lib/singleFlight', () => ({ useSingleFlight: () => (fn: () => unknown) => fn() }));
const mockQuickAdd = jest.fn();
jest.mock('../lib/quickExpenseEvents', () => ({ requestQuickExpenseOpen: (...args: unknown[]) => mockQuickAdd(...args) }));
const mockPlan = { current: { status: 'none' } as Record<string, unknown> };
const mockUsePlanWeek = jest.fn((..._args: unknown[]) => mockPlan.current);
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: (...args: unknown[]) => mockUsePlanWeek(...args) }));
const mockSave = jest.fn();
const mockLabel = jest.fn();
jest.mock('../lib/balanceCheckInSave', () => {
    class PendingSpendsError extends Error {}
    return {
        PendingSpendsError,
        saveBalanceCheckIn: (...args: unknown[]) => mockSave(...args),
        labelCheckInSpend: (...args: unknown[]) => mockLabel(...args),
    };
});
jest.mock('../lib/walletName', () => ({ getWalletDisplayName: (n: string | null) => n ?? 'Wallet', useWalletDisplayName: () => 'Monzo' }));

import { BalanceCheckInModal } from '../components/BalanceCheckInModal';
import type { CheckInSource } from '../lib/balanceCheckIn';

/** The text a host Text draws, nested Texts included (styled amounts). */
function textOf(node: { props: { children?: unknown } }): string {
    const walk = (child: unknown): string => {
        if (child == null || typeof child === 'boolean') return '';
        if (typeof child === 'string' || typeof child === 'number') return String(child);
        if (Array.isArray(child)) return child.map(walk).join('');
        return walk((child as { props?: { children?: unknown } }).props?.children);
    };
    return walk(node.props.children);
}

describe('BalanceCheckInModal', () => {
    const onClose = jest.fn();
    const open = (source: CheckInSource = 'reminder', suspended = false) =>
        render(<BalanceCheckInModal visible source={source} onClose={onClose} suspended={suspended} />);

    beforeEach(() => {
        onClose.mockClear();
        mockQuickAdd.mockClear();
        mockSave.mockReset();
        mockLabel.mockReset();
        mockPlan.current = { status: 'none' };
        mockUsePlanWeek.mockClear();
        mockResult = { data: { manual_wallet_balance: 230, wallet_balance: 230 }, error: null };
        for (const k of Object.keys(mockTableResult)) delete mockTableResult[k];
        (Analytics.balanceCheckInOpened as jest.Mock).mockClear();
        (track as jest.Mock).mockReset();
        resetPolicyViolations();
    });

    it('asks one question with one button, disabled until a balance is typed', async () => {
        open();
        expect(screen.getByText('What’s in your account now?')).toBeTruthy();
        await waitFor(() => expect(screen.getByText(/Last time: .*230/)).toBeTruthy());
        expect(screen.getByTestId('balance-checkin-save').props.accessibilityState?.disabled).toBe(true);
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '212.40');
        expect(screen.getByTestId('balance-checkin-save').props.accessibilityState?.disabled).toBe(false);
        expect(Analytics.balanceCheckInOpened).toHaveBeenCalledWith({ source: 'reminder' });
    });

    it('says how to fix a malformed number instead of saving it', () => {
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '2424.382424.38');
        expect(screen.getByTestId('balance-checkin-invalid')).toBeTruthy();
        expect(screen.getByTestId('balance-checkin-save').props.accessibilityState?.disabled).toBe(true);
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '2424.38');
        expect(screen.queryByTestId('balance-checkin-invalid')).toBeNull();
    });

    it('does not read the plan until a balance is saved', () => {
        open();
        expect(mockUsePlanWeek).toHaveBeenLastCalledWith(null, null);
        expect(mockUsePlanWeek).not.toHaveBeenCalledWith('u1', expect.anything());
    });

    it('saves, shows the drop and the new daily number, then labels it from a chip', async () => {
        mockSave.mockResolvedValue({ direction: 'down', amount: 17.6, transactionId: 'tx1' });
        mockLabel.mockResolvedValue(undefined);
        mockPlan.current = { status: 'ready', kind: 'estimate', daily: 12.5, endDate: '2027-01-06', shortBy: 0, currencySymbol: '£' };
        open('plan_card');
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '212.40');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByText('Spent since last time')).toBeTruthy());
        // The wallet currency rides along for the analytics band only.
        expect(mockSave).toHaveBeenCalledWith('u1', 212.4, 'plan_card', 'GBP');
        expect(screen.getByTestId('balance-checkin-change').props.children).toMatch(/17\.60/);
        expect(textOf(screen.getByTestId('balance-checkin-plan-line'))).toMatch(/You can spend .*12\.50.* a day until/);
        // Measured from what the save found, not a re-read: 212.40 + 17.60.
        expect(screen.getByTestId('balance-checkin-from-to').props.children).toMatch(/230.*→.*212\.40/);
        expect(screen.getByText('What was it on?')).toBeTruthy();
        fireEvent.press(screen.getByTestId('balance-checkin-chip-Food'));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(mockLabel).toHaveBeenCalledWith('u1', 'tx1', 'Food');
    });

    it('lets the user skip saying what it was on', async () => {
        mockSave.mockResolvedValue({ direction: 'down', amount: 5, transactionId: 'tx1' });
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '225');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByTestId('balance-checkin-skip')).toBeTruthy());
        fireEvent.press(screen.getByTestId('balance-checkin-skip'));
        expect(onClose).toHaveBeenCalled();
        expect(mockLabel).not.toHaveBeenCalled();
    });

    it('keeps the chips and says so when labelling fails', async () => {
        mockSave.mockResolvedValue({ direction: 'down', amount: 5, transactionId: 'tx1' });
        mockLabel.mockRejectedValue(new Error('offline'));
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '225');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByTestId('balance-checkin-chip-Transport')).toBeTruthy());
        fireEvent.press(screen.getByTestId('balance-checkin-chip-Transport'));
        await waitFor(() => expect(screen.getByText('Couldn’t save that. Try again, or tap Skip.')).toBeTruthy());
        expect(onClose).not.toHaveBeenCalled();
    });

    it('asks nothing more when money came in; one button closes', async () => {
        mockSave.mockResolvedValue({ direction: 'up', amount: 50, transactionId: 'tx2' });
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '280');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByText('Came in since last time')).toBeTruthy());
        expect(screen.queryByText('What was it on?')).toBeNull();
        fireEvent.press(screen.getByTestId('balance-checkin-finish'));
        expect(onClose).toHaveBeenCalled();
    });

    it('stays on the form with a plain error when the save fails', async () => {
        mockSave.mockRejectedValue(new Error('network'));
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '100');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByText('Couldn’t save your balance. Check your connection and try again.')).toBeTruthy());
        expect(screen.getByTestId('balance-checkin-input')).toBeTruthy();
        expect(track).toHaveBeenCalledWith('balance_checkin_failed', { source: 'reminder', error_code: 'unknown' });
        expectCanonical('balance_checkin_failed', (track as jest.Mock).mock.calls[0][1]);
    });

    it('a throwing analytics call never changes what the failed save shows', async () => {
        (track as jest.Mock).mockImplementation(() => { throw new Error('analytics down'); });
        mockSave.mockRejectedValue(new Error('network'));
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '100');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByText('Couldn’t save your balance. Check your connection and try again.')).toBeTruthy());
        expect(screen.getByTestId('balance-checkin-save')).toBeTruthy();
    });

    it('hands over to quick add for someone who wants to log one spend', () => {
        open();
        fireEvent.press(screen.getByTestId('balance-checkin-quick-add'));
        expect(onClose).toHaveBeenCalled();
        expect(mockQuickAdd).toHaveBeenCalledWith({ entry: 'check_in', entryPoint: 'check_in_link' });
    });

    it('draws nothing while the vault is locked', () => {
        open('reminder', true);
        expect(screen.queryByText('What’s in your account now?')).toBeNull();
    });

    it('keeps what was typed across a trip to the bank app (vault re-lock, then unlock)', async () => {
        const view = open('reminder');
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '212.40');
        view.rerender(<BalanceCheckInModal visible source="reminder" onClose={onClose} suspended />);
        expect(screen.queryByTestId('balance-checkin-input')).toBeNull();
        view.rerender(<BalanceCheckInModal visible source="reminder" onClose={onClose} suspended={false} />);
        await waitFor(() => expect(screen.getByTestId('balance-checkin-input').props.value).toBe('212.40'));
        expect(Analytics.balanceCheckInOpened).toHaveBeenCalledTimes(1);
    });

    it('hands over to quick add when the money lives in bank accounts and the main account is empty', async () => {
        mockTableResult.profiles = { data: { manual_wallet_balance: 0, wallet_balance: 0 }, error: null };
        mockTableResult.bank_accounts = { data: [{ id: 'b1' }], error: null };
        open();
        await waitFor(() => expect(mockQuickAdd).toHaveBeenCalled());
        expect(onClose).toHaveBeenCalled();
        // The automatic redirect is its own entry point (start_kind system_redirect in Quick Expense).
        expect(mockQuickAdd).toHaveBeenCalledWith({ entry: 'check_in', entryPoint: 'check_in_redirect' });
    });

    it('sets the main account when opened from its own card on Accounts, even with it empty', async () => {
        mockTableResult.profiles = { data: { manual_wallet_balance: 0, wallet_balance: 0 }, error: null };
        mockTableResult.bank_accounts = { data: [{ id: 'b1' }], error: null };
        open('accounts');
        await waitFor(() => expect(screen.getByTestId('balance-checkin-account')).toBeTruthy());
        expect(mockQuickAdd).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('shows how far the balance moved while the user types, before saving', async () => {
        open();
        await waitFor(() => expect(screen.getByText(/Last time: .*230/)).toBeTruthy());
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '212.40');
        expect(textOf(screen.getByTestId('balance-checkin-live-change'))).toMatch(/17\.60\S* less than last time/);
        expect(screen.queryByText(/Last time: /)).toBeNull();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '250');
        expect(textOf(screen.getByTestId('balance-checkin-live-change'))).toMatch(/20\S* more than last time/);
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '230');
        expect(textOf(screen.getByTestId('balance-checkin-live-change'))).toBe('Same as last time');
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '2424.382424.38');
        expect(screen.queryByTestId('balance-checkin-live-change')).toBeNull();
        expect(mockSave).not.toHaveBeenCalled();
    });

    it('greys last time\'s balance into the empty field', async () => {
        open();
        await waitFor(() => expect(screen.getByTestId('balance-checkin-input').props.placeholder).toBe('230'));
    });

    it('is also what Accounts opens: the old Update balance sheet is gone', () => {
        const card = fs.readFileSync(path.join(__dirname, '../components/MainAccountCard.tsx'), 'utf8');
        expect(card).toContain("requestBalanceCheckInOpen('accounts')");
        expect(card).not.toContain('EditWalletModal');
        expect(fs.existsSync(path.join(__dirname, '../components/EditWalletModal.tsx'))).toBe(false);
    });

    it('names the account it updates when the user also has bank accounts', async () => {
        mockTableResult.profiles = { data: { manual_wallet_balance: 230, wallet_balance: 230 }, error: null };
        mockTableResult.bank_accounts = { data: [{ id: 'b1' }], error: null };
        open();
        await waitFor(() => expect(screen.getByTestId('balance-checkin-account').props.children).toBe('Monzo'));
        expect(mockQuickAdd).not.toHaveBeenCalled();
    });

    it('tells an overdrawn user what to type (no minus key, and the RPC refuses a negative balance)', () => {
        open();
        expect(screen.getByText('In your overdraft? Type 0.')).toBeTruthy();
    });

    it('says why when offline spends are still saving', async () => {
        const { PendingSpendsError } = jest.requireMock('../lib/balanceCheckInSave') as { PendingSpendsError: new () => Error };
        mockSave.mockRejectedValue(new PendingSpendsError());
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '100');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByText('Some spends are still saving. Try again in a moment.')).toBeTruthy());
        expect(track).toHaveBeenCalledWith('balance_checkin_failed', { source: 'reminder', error_code: 'pending_spends' });
        expectCanonical('balance_checkin_failed', (track as jest.Mock).mock.calls[0][1]);
    });

    it('cannot be closed while the save is running', async () => {
        let finish!: (v: unknown) => void;
        mockSave.mockReturnValue(new Promise((r) => { finish = r; }));
        open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '100');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        fireEvent.press(screen.getByTestId('balance-checkin-close'));
        fireEvent.press(screen.getByTestId('balance-checkin-backdrop'));
        expect(onClose).not.toHaveBeenCalled();
        finish({ direction: 'up', amount: 10, transactionId: 'tx9' });
        await waitFor(() => expect(screen.getByText('Came in since last time')).toBeTruthy());
        fireEvent.press(screen.getByTestId('balance-checkin-close'));
        expect(onClose).toHaveBeenCalled();
    });

    it('counts an open only once it is drawn (not behind a Face ID lock)', () => {
        const view = open('reminder', true);
        expect(Analytics.balanceCheckInOpened).not.toHaveBeenCalled();
        view.rerender(<BalanceCheckInModal visible source="reminder" onClose={onClose} suspended={false} />);
        expect(Analytics.balanceCheckInOpened).toHaveBeenCalledTimes(1);
    });

    it('keeps the saved result across a vault re-lock', async () => {
        mockSave.mockResolvedValue({ direction: 'down', amount: 5, transactionId: 'tx1' });
        const view = open();
        fireEvent.changeText(screen.getByTestId('balance-checkin-input'), '225');
        fireEvent.press(screen.getByTestId('balance-checkin-save'));
        await waitFor(() => expect(screen.getByText('What was it on?')).toBeTruthy());
        view.rerender(<BalanceCheckInModal visible source="reminder" onClose={onClose} suspended />);
        view.rerender(<BalanceCheckInModal visible source="reminder" onClose={onClose} suspended={false} />);
        expect(screen.getByText('What was it on?')).toBeTruthy();
        // The plan is only read while the sheet is drawn.
        expect(mockUsePlanWeek).toHaveBeenCalledWith('u1', expect.anything());
    });

    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'BalanceCheckInModal.tsx'), 'utf8');
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        expect(src).not.toMatch(/<Modal\b/);
    });

    it('never labels a button "Done" (TextInput accessory collision)', () => {
        const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'BalanceCheckInModal.tsx'), 'utf8');
        expect(src).not.toMatch(/>\s*Done\s*</);
        expect(src).not.toMatch(/t\('Done'\)/);
    });
});

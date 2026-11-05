// Credit for a saved expense (logging habit plan, section 2): a durable expense save records an
// `expense_saved` check-in keyed by the transaction id; Undo of the toast takes it back; a failed
// check-in write never affects the saved expense or its Undo; with the flag on the toast is factual
// ("Expense saved"), with it off it is exactly "{amount} logged". Also afterExpenseLogged (Siri,
// dictation, Atlas) credits through the same function and a failure there reaches no caller.

import React from 'react';
import { DeviceEventEmitter } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExpenseLoggedToast } from '../components/ExpenseLoggedToast';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { deleteTransaction } from '../lib/transactionEdit';
import { formatMoney, tf } from '../components/onboarding/plan/ui/format';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../lib/transactionEdit', () => ({ deleteTransaction: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/analytics', () => ({
    Analytics: { transactionLogUndone: jest.fn(), transactionLogged: jest.fn() },
    markActivatedOnce: jest.fn(async () => undefined),
}));
jest.mock('../components/BiometricVault', () => ({ useVaultUnlocked: () => true }));
jest.mock('../lib/notificationService', () => ({
    clearSolonFlagNotification: jest.fn(async () => undefined),
    cancelDailyCheckInReminder: jest.fn(async () => undefined),
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => ({
            update: () => {
                const chain: any = { eq: () => chain, then: (r: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(r) };
                return chain;
            },
        }),
    },
}));
jest.mock('../lib/planSheetState', () => ({ loadPlanSheetSnapshot: jest.fn(async () => ({ supported: true, currencyCode: 'GBP', state: { comebackOffer: null } })) }));
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: () => ({ status: 'loading' }) }));
const mockEnabled = { on: true };
const mockRecord = jest.fn();
const mockUndo = jest.fn();
jest.mock('../lib/catchUp', () => ({
    catchUpEnabled: () => mockEnabled.on,
    recordExpenseSavedCheckIn: (...a: unknown[]) => mockRecord(...a),
    undoExpenseSavedCheckIn: (...a: unknown[]) => mockUndo(...a),
}));
// afterExpenseLogged's other steps are covered by afterExpenseLogged.test.ts.
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => undefined) }));
jest.mock('../lib/merchantCategoryCache', () => ({ cacheCategory: jest.fn(async () => undefined) }));
jest.mock('../lib/recentMerchants', () => ({ rememberRecentMerchant: jest.fn(async () => undefined) }));
jest.mock('../lib/referral', () => ({ claimReferrerRewardOnce: jest.fn(async () => undefined) }));
jest.mock('../lib/reviewMoments', () => ({
    noteExpenseLoggedForReview: jest.fn(),
    cancelPendingExpenseAskForReview: jest.fn(),
    undoExpenseLoggedForReview: jest.fn(),
}));
jest.mock('../lib/solonTrigger', () => ({ evaluateTransactionForSolon: jest.fn(async () => undefined) }));
jest.mock('../lib/analyticsPolicy', () => ({ safeEmit: (fn: () => void) => { try { fn(); } catch { /* as in prod */ } } }));

import { afterExpenseLogged } from '../lib/afterExpenseLogged';

const EVENT = { id: 'txn-9', userId: 'u1', amount: 3.2, currencySymbol: '£', entry: 'home' as const };
const emit = () => act(() => { DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, EVENT); });

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockEnabled.on = true;
    mockRecord.mockResolvedValue(undefined);
    mockUndo.mockResolvedValue(undefined);
    (deleteTransaction as jest.Mock).mockResolvedValue({});
});
afterEach(() => jest.useRealTimers());

describe('ExpenseLoggedToast credit', () => {
    it('credits the durable save by its transaction id, and the toast is factual with the flag on', () => {
        render(<ExpenseLoggedToast />);
        emit();
        expect(mockRecord).toHaveBeenCalledWith('u1', 'txn-9');
        expect(screen.getByTestId('expense-logged-title').props.children).toBe('Expense saved');
        expect(screen.getByTestId('expense-logged-undo')).toBeTruthy();
    });

    it('flag off keeps today\'s toast exactly: "{amount} logged"', () => {
        mockEnabled.on = false;
        render(<ExpenseLoggedToast />);
        emit();
        expect(screen.getByText(tf('{amount} logged', { '{amount}': formatMoney(3.2, '£') }))).toBeTruthy();
    });

    it('Undo deletes the expense and takes the linked credit back', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        await act(async () => {
            fireEvent.press(screen.getByTestId('expense-logged-undo'));
            await Promise.resolve();
        });
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalled());
        await waitFor(() => expect(mockUndo).toHaveBeenCalledWith('u1', 'txn-9'));
    });

    it('a check-in write that rejects never touches the saved expense or its Undo', async () => {
        mockRecord.mockRejectedValue(new Error('storage full'));
        mockUndo.mockRejectedValue(new Error('storage full'));
        render(<ExpenseLoggedToast />);
        emit();
        expect(screen.getByTestId('expense-logged-undo')).toBeTruthy();
        await act(async () => {
            fireEvent.press(screen.getByTestId('expense-logged-undo'));
            await Promise.resolve();
        });
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalled());
    });
});

describe('afterExpenseLogged credit', () => {
    const expense = { id: 'txn-7', amount: 4, currency: 'GBP', merchant: 'Cafe', category: 'Food' };

    it('credits an expense logged anywhere else with the same call', () => {
        afterExpenseLogged('u1', expense, 'siri');
        expect(mockRecord).toHaveBeenCalledWith('u1', 'txn-7');
    });

    it('a rejecting or throwing credit never reaches the caller', () => {
        mockRecord.mockRejectedValue(new Error('x'));
        expect(() => afterExpenseLogged('u1', expense, 'dictation')).not.toThrow();
        mockRecord.mockImplementation(() => { throw new Error('sync'); });
        expect(() => afterExpenseLogged('u1', expense, 'dictation')).not.toThrow();
    });
});

// __tests__/expenseLoggedToast.test.tsx
//
// The confirmation after a Quick Expense save (launch review 2026-09-27,
// 5.2): the sheet closes on Save, so this root-mounted toast is the only
// place the user sees the amount land and the only way back (Undo). It is
// inert until EXPENSE_LOGGED_EVENT fires, shows "{amount} logged" plus an
// optional plan line, and Undo reverses the balance through
// lib/transactionEdit's deleteTransaction before telling the dashboard.

import React from 'react';
import { Alert, DeviceEventEmitter } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExpenseLoggedToast, LOGGED_TOAST_MS } from '../components/ExpenseLoggedToast';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { deleteTransaction } from '../lib/transactionEdit';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { formatDayMonth } from '../lib/plan/planMath';
import { formatMoney, tf } from '../components/onboarding/plan/ui/format';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../lib/transactionEdit', () => ({ deleteTransaction: jest.fn() }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: { transactionLogUndone: jest.fn() } }));
let mockUnlocked = true;
jest.mock('../components/BiometricVault', () => ({ useVaultUnlocked: () => mockUnlocked }));
const mockClearSolonNotification = jest.fn(async (_id: string) => {});
jest.mock('../lib/notificationService', () => ({ clearSolonFlagNotification: (id: string) => mockClearSolonNotification(id) }));
const mockFlagEq = jest.fn();
const mockFlagUpdate = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: (table: string) => {
            if (table !== 'solon_flags') throw new Error(`unexpected table ${table}`);
            return {
                update: (values: unknown) => {
                    mockFlagUpdate(values);
                    const chain = {
                        eq: (col: string, val: unknown) => { mockFlagEq(col, val); return chain; },
                        then: (resolve: (v: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve),
                    };
                    return chain;
                },
            };
        },
    },
}));

const mockUsePlanWeek = jest.fn();
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: (...args: unknown[]) => mockUsePlanWeek(...args) }));

const { Analytics } = jest.requireMock('../lib/analytics');

const EVENT = {
    id: 'txn-1',
    userId: 'u1',
    amount: 3.2,
    currencySymbol: '£',
    entry: 'home' as const,
};

const emit = (overrides: Partial<typeof EVENT> = {}) => {
    act(() => {
        DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, { ...EVENT, ...overrides });
    });
};

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockUsePlanWeek.mockReturnValue({ status: 'loading' });
    mockUnlocked = true;
    (deleteTransaction as jest.Mock).mockResolvedValue({});
});

afterEach(() => {
    jest.useRealTimers();
});

describe('ExpenseLoggedToast', () => {
    it('renders nothing until an expense is logged', () => {
        const { toJSON } = render(<ExpenseLoggedToast />);
        expect(toJSON()).toBeNull();
    });

    it('shows "{amount} logged" once the event fires', () => {
        render(<ExpenseLoggedToast />);
        emit();
        const expectedTitle = tf('{amount} logged', { '{amount}': formatMoney(3.2, '£') });
        expect(screen.getByText(expectedTitle)).toBeTruthy();
    });

    it('renders the plan line when usePlanWeek is ready, and none when it is not', () => {
        mockUsePlanWeek.mockReturnValue({
            status: 'ready',
            kind: 'estimate',
            daily: 14,
            shortBy: 0,
            currencySymbol: '£',
            endDate: '2026-10-05',
        });
        render(<ExpenseLoggedToast />);
        emit();
        const expectedLine = tf('You can spend {amount} a day until {date}.', {
            '{amount}': formatMoney(14, '£'),
            '{date}': formatDayMonth('2026-10-05'),
        });
        expect(screen.getByTestId('expense-logged-plan-line').props.children).toBe(expectedLine);
    });

    it('shows no plan line while usePlanWeek is not ready', () => {
        mockUsePlanWeek.mockReturnValue({ status: 'loading' });
        render(<ExpenseLoggedToast />);
        emit();
        expect(screen.queryByTestId('expense-logged-plan-line')).toBeNull();
    });

    it('re-reads usePlanWeek keyed on the logged event, not the user alone', () => {
        render(<ExpenseLoggedToast />);
        emit();
        expect(mockUsePlanWeek).toHaveBeenLastCalledWith('u1', 1);
    });

    it('Undo deletes the transaction, logs the undo, and tells the dashboard to invalidate', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        await act(async () => {
            fireEvent.press(screen.getByTestId('expense-logged-undo'));
            await Promise.resolve();
        });
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith({ userId: 'u1', id: 'txn-1' }));
        expect(Analytics.transactionLogUndone).toHaveBeenCalledWith({ entry: 'home' });
        expect(emitDashboardInvalidate).toHaveBeenCalledWith('quick-expense-undo');
    });

    it('an Undo failure alerts instead of logging the undo', async () => {
        (deleteTransaction as jest.Mock).mockResolvedValueOnce({ error: new Error('nope') });
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        render(<ExpenseLoggedToast />);
        emit();
        await act(async () => {
            fireEvent.press(screen.getByTestId('expense-logged-undo'));
            await Promise.resolve();
        });
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Could not undo that. Open Activity to remove it.'));
        expect(Analytics.transactionLogUndone).not.toHaveBeenCalled();
        expect(emitDashboardInvalidate).not.toHaveBeenCalled();
        alertSpy.mockRestore();
    });

    it('hides itself LOGGED_TOAST_MS after it lands', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        expect(screen.getByTestId('expense-logged-toast')).toBeTruthy();
        await act(async () => {
            jest.advanceTimersByTime(LOGGED_TOAST_MS + 500);
            await Promise.resolve();
        });
        expect(screen.queryByTestId('expense-logged-toast')).toBeNull();
    });
});

describe('ExpenseLoggedToast: review fixes (2026-09-28)', () => {
    it('sits at the top, never over the bottom "Add expense" button', () => {
        render(<ExpenseLoggedToast />);
        emit();
        const parts = [screen.getByTestId('expense-logged-toast').props.style].flat(3) as Record<string, unknown>[];
        const style = Object.assign({}, ...parts.filter(Boolean));
        expect(style.top).toBeDefined();
        expect(style.bottom).toBeUndefined();
    });

    it('a double tap on Undo reverses the spend once', async () => {
        let resolveDelete: (v: { error?: unknown }) => void = () => {};
        (deleteTransaction as jest.Mock).mockImplementation(() => new Promise((r) => { resolveDelete = r; }));
        render(<ExpenseLoggedToast />);
        emit();
        const undo = screen.getByTestId('expense-logged-undo');
        fireEvent.press(undo);
        fireEvent.press(undo);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        await act(async () => { resolveDelete({}); await Promise.resolve(); });
        expect(deleteTransaction).toHaveBeenCalledTimes(1);
    });

    it('dismisses the impulse flag and its push before deleting the spend', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        fireEvent.press(screen.getByTestId('expense-logged-undo'));
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalled());
        expect(mockFlagUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: 'dismissed' }));
        expect(mockFlagEq).toHaveBeenCalledWith('transaction_id', 'txn-1');
        expect(mockFlagEq).toHaveBeenCalledWith('user_id', 'u1');
        expect(mockClearSolonNotification).toHaveBeenCalledWith('txn-1');
    });

    it('shows nothing while the Face ID vault is locked', () => {
        mockUnlocked = false;
        const view = render(<ExpenseLoggedToast />);
        emit();
        expect(view.queryByTestId('expense-logged-toast')).toBeNull();
    });

    it('a tap on the card (not Undo) just dismisses it', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        fireEvent.press(screen.getByTestId('expense-logged-card'));
        await act(async () => { jest.advanceTimersByTime(400); });
        expect(deleteTransaction).not.toHaveBeenCalled();
    });
});


/**
 * __tests__/accessAllowanceToast.test.tsx
 *
 * The toast after a free expense of an expired member's weekly allowance (DECISIONS D26,
 * components/ExpenseLoggedToast.tsx): the amount, and how many free expenses are left this week; the last one says so.
 * A save that did not use the allowance is exactly the old "£3.20 logged".
 *
 * Undo of a free expense (A5): the server gives the slot back for a delete within 10 minutes, so the access state is
 * read again (past any read under way); an Undo that fails, or of an ordinary expense, reads nothing.
 */
import React from 'react';
import { AccessibilityInfo, Alert, DeviceEventEmitter } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ExpenseLoggedToast } from '../components/ExpenseLoggedToast';
import { deleteTransaction } from '../lib/transactionEdit';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { formatMoney } from '../components/onboarding/plan/ui/format';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/transactionEdit', () => ({ deleteTransaction: jest.fn() }));
const mockRefreshAfterChange = jest.fn(async () => {});
jest.mock('../context/accessValue', () => ({ useAccess: () => ({ refreshAfterChange: mockRefreshAfterChange }) }));
jest.mock('../lib/offlineEvents', () => ({ emitDashboardInvalidate: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: { transactionLogUndone: jest.fn() } }));
jest.mock('../components/BiometricVault', () => ({ useVaultUnlocked: () => true }));
jest.mock('../lib/notificationService', () => ({ clearSolonFlagNotification: jest.fn(async () => {}) }));
jest.mock('../lib/supabase', () => ({ supabase: { from: () => ({ update: () => ({ eq: () => ({ eq: () => ({ eq: async () => ({}) }) }) }) }) } }));
jest.mock('../lib/planSheetState', () => ({ loadPlanSheetSnapshot: jest.fn(async () => ({ supported: true, currencyCode: 'GBP', state: { comebackOffer: null } })) }));
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: () => ({ status: 'loading' }) }));

const emit = (extra: Record<string, unknown> = {}) => act(() => {
    DeviceEventEmitter.emit(EXPENSE_LOGGED_EVENT, { id: 'txn-1', userId: 'u1', amount: 3.2, currencySymbol: '£', entry: 'home', ...extra });
});
const amount = formatMoney(3.2, '£');
const title = () => screen.getByTestId('expense-logged-title');

beforeEach(() => {
    jest.useFakeTimers();
    mockRefreshAfterChange.mockClear();
    (deleteTransaction as jest.Mock).mockReset();
    (deleteTransaction as jest.Mock).mockResolvedValue({ error: null });
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
});
afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    setActiveTranslationLanguage('en');
});

it('several left: the amount and how many are left this week', () => {
    render(<ExpenseLoggedToast />);
    emit({ allowanceRemaining: 4 });
    expect(title().props.children).toBe(`${amount} logged · 4 free expenses left this week`);
});

it('exactly one left is singular', () => {
    render(<ExpenseLoggedToast />);
    emit({ allowanceRemaining: 1 });
    expect(title().props.children).toBe(`${amount} logged · 1 free expense left this week`);
});

it('the last one says so', () => {
    render(<ExpenseLoggedToast />);
    emit({ allowanceRemaining: 0 });
    expect(title().props.children).toBe(`${amount} logged · that was this week's last free expense`);
});

it('the longer line may take two lines, the plain one stays on one', () => {
    render(<ExpenseLoggedToast />);
    emit({ allowanceRemaining: 3 });
    expect(title().props.numberOfLines).toBe(2);
    emit({ allowanceRemaining: undefined });
    expect(title().props.numberOfLines).toBe(1);
});

it('a save that did not use the allowance is the old toast, word for word', () => {
    render(<ExpenseLoggedToast />);
    emit();
    expect(title().props.children).toBe(`${amount} logged`);
});

it('a screen reader hears the same words', () => {
    render(<ExpenseLoggedToast />);
    emit({ allowanceRemaining: 2 });
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(`${amount} logged · 2 free expenses left this week`);
});

it('it is translated, with the count filled in', () => {
    setActiveTranslationLanguage('fr');
    render(<ExpenseLoggedToast />);
    emit({ allowanceRemaining: 4 });
    expect(title().props.children).toBe(`${amount} enregistré · 4 dépenses gratuites restantes cette semaine`);
    emit({ allowanceRemaining: 1 });
    expect(title().props.children).toBe(`${amount} enregistré · 1 dépense gratuite restante cette semaine`);
});

describe('Undo of a free expense gives the slot back (A5)', () => {
    const undo = async () => {
        await act(async () => {
            fireEvent.press(screen.getByTestId('expense-logged-undo'));
            await Promise.resolve();
        });
    };

    it('reads the access state again, past a read under way, once the delete has gone through', async () => {
        render(<ExpenseLoggedToast />);
        emit({ allowanceRemaining: 2 });
        await undo();
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(mockRefreshAfterChange).toHaveBeenCalledTimes(1));
    });

    it('after the delete, not before it: the read would otherwise still count the slot', async () => {
        let finishDelete: (v: { error: null }) => void = () => {};
        (deleteTransaction as jest.Mock).mockReturnValue(new Promise(resolve => { finishDelete = resolve; }));
        render(<ExpenseLoggedToast />);
        emit({ allowanceRemaining: 2 });
        await undo();
        expect(mockRefreshAfterChange).not.toHaveBeenCalled();
        await act(async () => { finishDelete({ error: null }); });
        await waitFor(() => expect(mockRefreshAfterChange).toHaveBeenCalledTimes(1));
    });

    it('also when that was the last free one (0 left is still a free expense)', async () => {
        render(<ExpenseLoggedToast />);
        emit({ allowanceRemaining: 0 });
        await undo();
        await waitFor(() => expect(mockRefreshAfterChange).toHaveBeenCalledTimes(1));
    });

    it('an ordinary expense reads nothing: the Undo is exactly what it was', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        await undo();
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalledTimes(1));
        await act(async () => {});
        expect(mockRefreshAfterChange).not.toHaveBeenCalled();
    });

    it('an Undo that failed took nothing back, so nothing is read', async () => {
        (deleteTransaction as jest.Mock).mockResolvedValue({ error: new Error('nope') });
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        render(<ExpenseLoggedToast />);
        emit({ allowanceRemaining: 2 });
        await undo();
        await waitFor(() => expect(alertSpy).toHaveBeenCalled());
        expect(mockRefreshAfterChange).not.toHaveBeenCalled();
        alertSpy.mockRestore();
    });
});

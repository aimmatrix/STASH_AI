// __tests__/expenseLoggedToast.test.tsx
//
// The confirmation after a Quick Expense save (launch review 2026-09-27,
// 5.2): the sheet closes on Save, so this root-mounted toast is the only
// place the user sees the amount land and the only way back (Undo). It is
// inert until EXPENSE_LOGGED_EVENT fires, shows "{amount} logged" plus an
// optional plan line, and Undo reverses the balance through
// lib/transactionEdit's deleteTransaction before telling the dashboard.

import React from 'react';
import { Alert, DeviceEventEmitter, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import { rememberHomeAllowance, resetHomeAllowanceMemo } from '../lib/homeAllowanceMemo';
import { ExpenseLoggedToast, LOGGED_TOAST_MS } from '../components/ExpenseLoggedToast';
import { EXPENSE_LOGGED_EVENT } from '../lib/expenseLoggedEvents';
import { deleteTransaction } from '../lib/transactionEdit';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { formatDayMonth } from '../lib/plan/planMath';
import { formatMoney, tf } from '../components/onboarding/plan/ui/format';
import { stripIsolates } from '../lib/currencyBidi';
import { subscribeToComebackSheetRequests, takeComebackSheetRequest } from '../lib/comebackSheetEvents';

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

// The post-log "is today over?" read goes through the shared guarded loader; the real one
// pulls in the engine and the calendar module, so it is replaced here (planSheetState.test
// covers it). Default: not over, so every existing test sees no extra line.
const mockLoadSnapshot = jest.fn();
jest.mock('../lib/planSheetState', () => ({ loadPlanSheetSnapshot: (...args: unknown[]) => mockLoadSnapshot(...args) }));

const mockUsePlanWeek = jest.fn();
jest.mock('../hooks/usePlanWeek', () => ({ usePlanWeek: (...args: unknown[]) => mockUsePlanWeek(...args) }));

const { Analytics } = jest.requireMock('../lib/analytics');

const EVENT: {
    id: string;
    userId: string;
    amount: number;
    currencySymbol: string;
    entry: 'home';
    journeyId?: string;
} = {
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

const snapshot = (over: Record<string, unknown> = {}) => ({
    supported: true,
    currencyCode: 'GBP',
    state: { comebackOffer: null, plannedToday: null, planShortfall: 0, ...over },
});
const OVER_OFFER = { over: 15, unplannedDaily: 8.85, normalDaily: 10, cut: null };

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    resetHomeAllowanceMemo();
    mockLoadSnapshot.mockResolvedValue(snapshot());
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

    it('is one line for a plan on track: no daily figure (the ring says the week), and a short plan says so', () => {
        mockUsePlanWeek.mockReturnValue({
            status: 'ready',
            kind: 'estimate',
            daily: 14,
            shortBy: 0,
            currencySymbol: '£',
            endDate: '2026-10-05',
        });
        const ui = render(<ExpenseLoggedToast />);
        emit();
        expect(screen.queryByTestId('expense-logged-plan-line')).toBeNull();
        expect(JSON.stringify(ui.toJSON())).not.toContain('a day until');
        ui.unmount();

        mockUsePlanWeek.mockReturnValue({
            status: 'ready',
            kind: 'shortfall',
            daily: null,
            shortBy: 40,
            currencySymbol: '£',
            endDate: '2026-10-05',
        });
        render(<ExpenseLoggedToast />);
        emit();
        expect(screen.getByTestId('expense-logged-plan-line').props.children).toBe(tf('Short by {amount} until {date}.', {
            '{amount}': formatMoney(40, '£'),
            '{date}': formatDayMonth('2026-10-05'),
        }));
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
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith({
            userId: 'u1', id: 'txn-1', analytics: { surface: 'toast_undo', journeyId: undefined },
        }));
        expect(Analytics.transactionLogUndone).toHaveBeenCalledWith({ entry: 'home' }, { journey_id: undefined });
        expect(emitDashboardInvalidate).toHaveBeenCalledWith('quick-expense-undo');
    });

    it('Undo carries the journey that saved the expense (analytics only)', async () => {
        const journeyId = '3f2b1c0d-9e8f-4a7b-8c6d-5e4f3a2b1c0d';
        render(<ExpenseLoggedToast />);
        emit({ journeyId });
        await act(async () => {
            fireEvent.press(screen.getByTestId('expense-logged-undo'));
            await Promise.resolve();
        });
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith({
            userId: 'u1', id: 'txn-1', analytics: { surface: 'toast_undo', journeyId },
        }));
        expect(Analytics.transactionLogUndone).toHaveBeenCalledWith({ entry: 'home' }, { journey_id: journeyId });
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


// Over today (2026-10-01): when the spend just logged takes today past its number, the
// toast's second line says so and a tap on it opens the comeback sheet. The state is read
// once per logged expense, fresh, and a line is left out rather than guessed.
describe('ExpenseLoggedToast: over today', () => {
    const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

    it('replaces the plan line with "{amount} over today. Tap for your comeback plan." when today is over', async () => {
        mockUsePlanWeek.mockReturnValue({ status: 'ready', kind: 'estimate', daily: 14, shortBy: 0, currencySymbol: '£', endDate: '2026-10-05' });
        mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
        render(<ExpenseLoggedToast />);
        emit();
        await settle();
        const row = screen.getByTestId('expense-logged-comeback-line');
        expect(stripIsolates(screen.getByText(/over today/).props.children)).toBe('£15 over today. Tap for your comeback plan.');
        expect(row).toBeTruthy();
        expect(screen.queryByTestId('expense-logged-plan-line')).toBeNull();
        expect(mockLoadSnapshot).toHaveBeenCalledWith('u1');
    });

    it('a tap on that line opens the comeback sheet from the toast and dismisses the toast', async () => {
        mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
        const opened = jest.fn();
        const unsubscribe = subscribeToComebackSheetRequests(opened);
        render(<ExpenseLoggedToast />);
        emit();
        await settle();
        fireEvent.press(screen.getByTestId('expense-logged-comeback-line'));
        expect(opened).toHaveBeenCalledTimes(1);
        expect(takeComebackSheetRequest()).toEqual({ source: 'toast', view: 'offer' });
        expect(screen.queryByTestId('expense-logged-toast')).toBeNull();
        expect(deleteTransaction).not.toHaveBeenCalled();
        unsubscribe();
    });

    // A comeback already RUNNING: going over again never offers a second one. The line says where
    // to look, and a tap opens the tracker (today reads over there).
    describe('while a comeback is running', () => {
        const running = () => snapshot({
            comebackOffer: OVER_OFFER, activeComeback: { id: 'cb' }, comebackProgress: { started: true, finished: false },
        });

        it('the line becomes "{amount} over today. Tap to see your comeback." (not the offer wording)', async () => {
            mockLoadSnapshot.mockResolvedValue(running());
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            expect(screen.getByTestId('expense-logged-comeback-line')).toBeTruthy();
            expect(stripIsolates(screen.getByText(/over today/).props.children)).toBe('£15 over today. Tap to see your comeback.');
            expect(screen.queryByText(/comeback plan/)).toBeNull();
        });

        it('a tap opens the TRACKER from the toast, never the offer, and dismisses the toast', async () => {
            mockLoadSnapshot.mockResolvedValue(running());
            const opened = jest.fn();
            const unsubscribe = subscribeToComebackSheetRequests(opened);
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            fireEvent.press(screen.getByTestId('expense-logged-comeback-line'));
            expect(opened).toHaveBeenCalledTimes(1);
            expect(takeComebackSheetRequest()).toEqual({ source: 'toast', view: 'tracker' });
            expect(screen.queryByTestId('expense-logged-toast')).toBeNull();
            unsubscribe();
        });

        it('a finished (not yet closed) comeback does not count as running: the offer is back', async () => {
            mockLoadSnapshot.mockResolvedValue(snapshot({
                comebackOffer: OVER_OFFER, activeComeback: { id: 'cb' }, comebackProgress: { started: true, finished: true },
            }));
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            expect(stripIsolates(screen.getByText(/over today/).props.children)).toBe('£15 over today. Tap for your comeback plan.');
        });
    });

    // D1 (simulator QA 2026-10-01): the comeback line used to live INSIDE the card's own
    // Pressable (tap-to-dismiss). Nested Pressables race for the touch, so a quick tap on the
    // line could dismiss the toast instead of opening the sheet. fireEvent.press calls the
    // deepest handler directly and can never see that race, so the guard is structural: no
    // pressable of any kind may sit above the line (or Undo), and the words and icon must
    // let touches fall through to the dismiss layer behind them.
    describe('the comeback line is never inside another pressable', () => {
        type TestNode = { parent: TestNode | null; props: Record<string, unknown> };
        /** Every ancestor of `node` (above the node's own Pressable) that has an onPress. */
        const pressableAncestors = (node: TestNode, ownTestID: string): string[] => {
            const found: string[] = [];
            for (let at = node.parent; at; at = at.parent) {
                if (typeof at.props.onPress === 'function' && at.props.testID !== ownTestID) {
                    found.push(String(at.props.testID ?? '(no testID)'));
                }
            }
            return found;
        };

        it('has no pressable ancestor, and neither does Undo', async () => {
            mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            expect(pressableAncestors(screen.getByTestId('expense-logged-comeback-line') as unknown as TestNode,
                'expense-logged-comeback-line')).toEqual([]);
            expect(pressableAncestors(screen.getByTestId('expense-logged-undo') as unknown as TestNode,
                'expense-logged-undo')).toEqual([]);
        });

        it('the dismiss layer is a sibling BEHIND the content, and the words and icon let touches through to it', async () => {
            mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            const layer = screen.getByTestId('expense-logged-card') as unknown as TestNode;
            const flat = StyleSheet.flatten(layer.props.style as object) as Record<string, unknown>;
            expect(flat).toMatchObject({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 });
            // The title must reach the layer behind it: some ancestor below the card surface says
            // pointerEvents "none" (a Text with no handler would otherwise swallow the tap).
            const passesThrough = (node: TestNode): boolean => {
                for (let at: TestNode | null = node; at && at.props.testID !== 'expense-logged-toast'; at = at.parent) {
                    if (at.props.pointerEvents === 'none') return true;
                }
                return false;
            };
            expect(passesThrough(screen.getByText(/logged/) as unknown as TestNode)).toBe(true);
            // ...and the line itself must NOT be under any such wrapper, or it could never be tapped.
            expect(passesThrough(screen.getByTestId('expense-logged-comeback-line') as unknown as TestNode)).toBe(false);
            expect(passesThrough(screen.getByTestId('expense-logged-undo') as unknown as TestNode)).toBe(false);
        });

        it('a real press (pointer events honoured, press-in then press-out then press) on the line opens the sheet and dismisses the toast', async () => {
            mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
            const opened = jest.fn();
            const unsubscribe = subscribeToComebackSheetRequests(opened);
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
            await user.press(screen.getByTestId('expense-logged-comeback-line'));
            expect(opened).toHaveBeenCalledTimes(1);
            expect(takeComebackSheetRequest()).toEqual({ source: 'toast', view: 'offer' });
            expect(screen.queryByTestId('expense-logged-toast')).toBeNull();
            expect(deleteTransaction).not.toHaveBeenCalled();
            unsubscribe();
        });

        it('a press on the dismiss layer dismisses and opens nothing', async () => {
            mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
            const opened = jest.fn();
            const unsubscribe = subscribeToComebackSheetRequests(opened);
            render(<ExpenseLoggedToast />);
            emit();
            await settle();
            fireEvent.press(screen.getByTestId('expense-logged-card'));
            await act(async () => { jest.advanceTimersByTime(400); });
            expect(screen.queryByTestId('expense-logged-toast')).toBeNull();
            expect(opened).not.toHaveBeenCalled();
            expect(deleteTransaction).not.toHaveBeenCalled();
            unsubscribe();
        });
    });

    it('Undo still works with the line showing, and never opens the sheet', async () => {
        mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
        const opened = jest.fn();
        const unsubscribe = subscribeToComebackSheetRequests(opened);
        render(<ExpenseLoggedToast />);
        emit();
        await settle();
        await act(async () => { fireEvent.press(screen.getByTestId('expense-logged-undo')); await Promise.resolve(); });
        await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith(expect.objectContaining({ userId: 'u1', id: 'txn-1' })));
        expect(opened).not.toHaveBeenCalled();
        unsubscribe();
    });

    it.each([
        ['today is not over', snapshot()],
        ['today is a planned day (the plan sheet is where the amount is raised)', snapshot({ comebackOffer: OVER_OFFER, plannedToday: { date: '2026-10-01', amount: 30, id: 'p' } })],
        ['the plans themselves are the problem', snapshot({ comebackOffer: OVER_OFFER, planShortfall: 12 })],
        ['it is a few pence', snapshot({ comebackOffer: { over: 0.04, unplannedDaily: 9.997, normalDaily: 10, cut: null } })],
        ['plans are not available for this user', { ...snapshot({ comebackOffer: OVER_OFFER }), supported: false }],
        ['a comeback was already started today (it begins tomorrow)', snapshot({
            comebackOffer: OVER_OFFER, activeComeback: { id: 'cb' }, comebackProgress: { started: false, finished: false },
        })],
    ])('shows no comeback line when %s', async (_name, snap) => {
        mockLoadSnapshot.mockResolvedValue(snap);
        render(<ExpenseLoggedToast />);
        emit();
        await settle();
        expect(screen.queryByTestId('expense-logged-comeback-line')).toBeNull();
    });

    it('a failed read leaves the plan line alone instead of guessing', async () => {
        mockUsePlanWeek.mockReturnValue({ status: 'ready', kind: 'shortfall', daily: null, shortBy: 40, currencySymbol: '£', endDate: '2026-10-05' });
        mockLoadSnapshot.mockRejectedValue(new Error('offline'));
        render(<ExpenseLoggedToast />);
        emit();
        await settle();
        expect(screen.queryByTestId('expense-logged-comeback-line')).toBeNull();
        expect(screen.getByTestId('expense-logged-plan-line')).toBeTruthy();
    });

    it('a late answer for an earlier log never lands on a newer toast', async () => {
        let resolveFirst: (v: unknown) => void = () => {};
        mockLoadSnapshot.mockImplementationOnce(() => new Promise((r) => { resolveFirst = r; }));
        mockLoadSnapshot.mockResolvedValueOnce(snapshot());
        render(<ExpenseLoggedToast />);
        emit({ amount: 50 });
        emit({ amount: 4 });
        await settle();
        await act(async () => { resolveFirst(snapshot({ comebackOffer: OVER_OFFER })); await Promise.resolve(); });
        expect(screen.queryByTestId('expense-logged-comeback-line')).toBeNull();
    });

    it('reads the state once per logged expense, keyed to the user who logged it', async () => {
        render(<ExpenseLoggedToast />);
        emit({ userId: 'u7' });
        await settle();
        expect(mockLoadSnapshot).toHaveBeenCalledTimes(1);
        expect(mockLoadSnapshot).toHaveBeenCalledWith('u7');
    });
});

describe('ExpenseLoggedToast: the plan snapshot is only read when it can matter', () => {
    // A fixed midday, so "a minute ago" can never straddle local midnight.
    beforeEach(() => { jest.setSystemTime(new Date(2026, 9, 5, 12, 0, 0)); });
    const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
    // Home's own figures for the user, from a fetch that started a minute ago: £5 spent of a £20 day.
    const homeFigures = (over: Partial<Parameters<typeof rememberHomeAllowance>[0]> = {}) =>
        rememberHomeAllowance({
            userId: 'u1', startedAt: Date.now() - 60_000, dailyAllowance: 20, todaySpending: 5,
            currencySymbol: '£', isStretchMode: false, ...over,
        });

    it('does not read it when the expense cannot take today over its number', async () => {
        homeFigures();
        render(<ExpenseLoggedToast />);
        emit({ amount: 3.2 }); // 5 + 3.2 < 20
        await settle();
        expect(mockLoadSnapshot).not.toHaveBeenCalled();
        expect(screen.queryByTestId('expense-logged-comeback-line')).toBeNull();
    });

    it('reads it, and shows the comeback line, when the expense takes today over (unchanged)', async () => {
        homeFigures({ todaySpending: 18 }); // 18 + 3.2 >= 20
        mockLoadSnapshot.mockResolvedValue(snapshot({ comebackOffer: OVER_OFFER }));
        render(<ExpenseLoggedToast />);
        emit({ amount: 3.2 });
        await settle();
        expect(mockLoadSnapshot).toHaveBeenCalledWith('u1');
        expect(stripIsolates(screen.getByText(/over today/).props.children)).toBe('£15 over today. Tap for your comeback plan.');
    });

    it('reads it when Home has no figures yet (nothing proves it cannot matter)', async () => {
        render(<ExpenseLoggedToast />);
        emit();
        await settle();
        expect(mockLoadSnapshot).toHaveBeenCalledTimes(1);
    });

    it('reads it when the figures are another account\'s', async () => {
        homeFigures({ userId: 'someone-else' });
        render(<ExpenseLoggedToast />);
        emit({ amount: 1 });
        await settle();
        expect(mockLoadSnapshot).toHaveBeenCalledTimes(1);
    });

    it('reads it for a second quick log, whose figures predate the first', async () => {
        homeFigures();
        render(<ExpenseLoggedToast />);
        emit({ amount: 1 });
        await settle();
        expect(mockLoadSnapshot).not.toHaveBeenCalled();
        emit({ id: 'txn-2', amount: 1 });
        await settle();
        expect(mockLoadSnapshot).toHaveBeenCalledTimes(1);
    });
});

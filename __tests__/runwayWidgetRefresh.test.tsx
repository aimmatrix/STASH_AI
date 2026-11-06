/**
 * RunwayWidget — the dashboard's runway card holds still across refreshes.
 *
 * The bug this pins: useRunway raised `loading` on EVERY refresh, and the card
 * renders nothing while `loading && !state`. For a user with no runway (the
 * "Loan just landed?" empty state) `state` is always null, so every pull,
 * focus and dashboard data change unmounted the card for the whole fetch, and
 * the Home Screen widget tip under it jumped into its slot until it came back.
 *
 * Real hook, fake data layer: the hook and the card's render guard only broke
 * in combination, so neither is mocked away.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import RunwayWidget from '../components/RunwayWidget';

const mockFetchActiveRunway = jest.fn();

jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: (cb: () => void) => {
        const ReactLocal = require('react');
        ReactLocal.useEffect(() => cb(), [cb]);
    },
}));
jest.mock('../lib/runwayStore', () => ({
    fetchActiveRunway: (...args: unknown[]) => mockFetchActiveRunway(...args),
    addRunwayTopup: jest.fn(),
    closeRunway: jest.fn(),
    createRunway: jest.fn(),
    getDeclinedTopupIds: jest.fn(),
    markTopupDeclined: jest.fn(),
    resolveExpiredRunway: jest.fn(),
    fetchUnseenEndedRunway: jest.fn(() => Promise.resolve(null)),
    markFinaleSeen: jest.fn(),
    recordEndedOutcome: jest.fn(),
    updateRunwayEndDate: jest.fn(),
}));
jest.mock('../lib/billScheduleStore', () => ({ fetchBillSchedule: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('../lib/withDeadline', () => ({ withDeadline: (p: Promise<unknown>) => p }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        runwayWidgetViewed: jest.fn(),
        runwayCreated: jest.fn(),
        runwayCompleted: jest.fn(),
        runwayTopup: jest.fn(),
        runwayAbandoned: jest.fn(),
    },
}));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencyCode: 'GBP', conversionVersion: 0 }),
}));
jest.mock('../context/LanguageContext', () => ({
    useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ incomeMode: 'student' }) }));
jest.mock('../components/RunwaySetupSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/RunwayFinaleModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/Pressable', () => ({
    Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('../components/Text', () => ({
    Text: jest.requireActual('react-native').Text,
}));

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
}

let warnSpy: jest.SpyInstance;
beforeEach(() => {
    mockFetchActiveRunway.mockReset();
    // The hook logs a failed read; the error-state case below fails one on purpose.
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { });
});
afterEach(() => warnSpy.mockRestore());

describe('RunwayWidget across refreshes', () => {
    it('renders nothing during the FIRST load (no empty-state flash)', () => {
        mockFetchActiveRunway.mockReturnValue(new Promise(() => { /* never settles */ }));
        const { queryByTestId } = render(<RunwayWidget userId="u1" compact />);
        expect(queryByTestId('runway-widget-empty')).toBeNull();
        expect(queryByTestId('runway-widget-error')).toBeNull();
    });

    it.each([
        ['dashboard data change', { refreshToken: 2 }],
        ['pull-to-refresh', { refreshing: true }],
    ])('keeps the empty card on screen while a %s refresh is in flight', async (_label, trigger) => {
        mockFetchActiveRunway.mockResolvedValueOnce(null);
        const { getByTestId, queryByTestId, rerender } = render(
            <RunwayWidget userId="u1" refreshToken={1} refreshing={false} compact />,
        );
        await waitFor(() => expect(getByTestId('runway-widget-empty')).toBeTruthy());

        const pending = deferred<null>();
        mockFetchActiveRunway.mockReturnValueOnce(pending.promise);
        rerender(<RunwayWidget userId="u1" refreshToken={1} refreshing={false} compact {...trigger} />);

        // The refresh is really in flight, and the card never left.
        expect(mockFetchActiveRunway).toHaveBeenCalledTimes(2);
        expect(queryByTestId('runway-widget-empty')).not.toBeNull();

        await act(async () => { pending.resolve(null); });
        expect(getByTestId('runway-widget-empty')).toBeTruthy();
    });

    it('tells the host when the first read settles, and never un-settles on a refresh', async () => {
        const onStateChange = jest.fn();
        mockFetchActiveRunway.mockResolvedValueOnce(null);
        const { rerender } = render(
            <RunwayWidget userId="u1" refreshToken={1} onStateChange={onStateChange} compact />,
        );
        expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'u1', loading: true }));
        await waitFor(() =>
            expect(onStateChange).toHaveBeenLastCalledWith(expect.objectContaining({ userId: 'u1', loading: false })),
        );

        onStateChange.mockClear();
        const pending = deferred<null>();
        mockFetchActiveRunway.mockReturnValueOnce(pending.promise);
        rerender(<RunwayWidget userId="u1" refreshToken={2} onStateChange={onStateChange} compact />);
        await act(async () => { pending.resolve(null); });
        expect(onStateChange).not.toHaveBeenCalledWith(expect.objectContaining({ loading: true }));
    });

    it('a retry keeps the error card up and marks the button busy until the read lands', async () => {
        mockFetchActiveRunway.mockRejectedValueOnce(new Error('offline'));
        const { findByTestId, getByTestId } = render(<RunwayWidget userId="u1" compact />);
        const retry = await findByTestId('runway-error-retry');

        const pending = deferred<null>();
        mockFetchActiveRunway.mockReturnValueOnce(pending.promise);
        fireEvent.press(retry);

        expect(getByTestId('runway-widget-error')).toBeTruthy();
        expect(getByTestId('runway-error-retry').props.accessibilityState).toEqual(
            expect.objectContaining({ busy: true }),
        );

        await act(async () => { pending.resolve(null); });
        expect(getByTestId('runway-widget-empty')).toBeTruthy();
    });
});

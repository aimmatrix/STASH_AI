/**
 * The runway finale (components/RunwayFinaleModal.tsx), in its three honest
 * states. One filled button in every state ("Plan my next stretch"); "Check my
 * balance" (unknown) and "Put it in a goal" (made_it) are quiet secondaries that
 * only OPEN something. Nothing moves automatically.
 */
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import RunwayFinaleModal from '../components/RunwayFinaleModal';
import { __resetAnalyticsBusForTests, isAnyBusySurfaceVisible } from '../lib/analyticsBus';
import { computeRunwayState, type RunwayRecord, type RunwayTxn } from '../lib/runway';
import type { RunwayFinale } from '../hooks/useRunway';

const mockPush = jest.fn();
const mockRequestCheckIn = jest.fn();

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('../lib/balanceCheckInEvents', () => ({
    requestBalanceCheckInOpen: (...args: unknown[]) => mockRequestCheckIn(...args),
}));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(() => Promise.resolve()) }));
jest.mock('../context/LanguageContext', () => ({
    useTranslation: () => {
        const strings = jest.requireActual('../constants/i18n/strings').EN_STRINGS as Record<string, string>;
        return { t: (key: string) => strings[key] ?? key };
    },
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('react-native-safe-area-context', () => ({
    SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const at = (d: number, h = 12) => new Date(2026, 6, d, h, 0, 0, 0);

function makeRunway(overrides: Partial<RunwayRecord> = {}): RunwayRecord {
    return {
        id: 'rw-f', user_id: 'u-1', starting_amount: 100, currency: 'GBP',
        start_date: '2026-07-05', end_date: '2026-07-09', status: 'active', outcome: null, topups: [],
        ...overrides,
    };
}
const everyDay = (perDay: number): RunwayTxn[] =>
    [5, 6, 7, 8, 9].map(d => ({ id: `t${d}`, amount: -perDay, category: d === 7 ? 'Eating out' : 'Food', created_at: at(d).toISOString() }));

function finaleFor(
    runway: RunwayRecord,
    txns: RunwayTxn[],
    checkIns: string[],
    over: Partial<RunwayFinale> = {},
): RunwayFinale {
    const state = computeRunwayState({ runway, transactions: txns, now: at(12), balanceCheckIns: checkIns });
    return {
        runway, outcome: state.pendingOutcome ?? 'unknown', evidence: state.endEvidence, state,
        canCheckBalance: (state.pendingOutcome ?? 'unknown') === 'unknown',
        ranOutOnDay: null, leak: null, tighterPerDay: 0,
        leftOver: state.pendingOutcome === 'made_it' ? Math.max(0, state.remaining) : 0,
        ...over,
    };
}

const CHECK_IN = [at(9, 20).toISOString()];
const onDismiss = jest.fn();
const onStartAnother = jest.fn();
beforeEach(() => { jest.clearAllMocks(); __resetAnalyticsBusForTests(); });

describe('unknown', () => {
    it('offers no balance check once a check-in can no longer settle it', () => {
        const finale = finaleFor(makeRunway(), [], [], { canCheckBalance: false });
        const { queryByTestId, queryByText, getByTestId } = render(
            <RunwayFinaleModal finale={finale} onDismiss={onDismiss} onStartAnother={onStartAnother} />,
        );
        expect(getByTestId('runway-finale-title')).toBeTruthy();
        expect(queryByTestId('runway-finale-check-balance')).toBeNull();
        expect(queryByText(/check your balance/i)).toBeNull();
    });

    const finale = () => finaleFor(makeRunway(), [], []); // nothing logged, no check-in

    it('says the stretch ended and asks to check the balance, with no verdict', () => {
        const { getByText, queryByText } = render(<RunwayFinaleModal finale={finale()} onDismiss={onDismiss} onStartAnother={onStartAnother} />);
        expect(finale().outcome).toBe('unknown');
        expect(getByText('Your stretch ended')).toBeTruthy();
        expect(getByText('Check your balance to see how it went.')).toBeTruthy();
        expect(queryByText('You made it 🎉')).toBeNull();
        expect(queryByText(/ran out/i)).toBeNull();
    });

    it('"Check my balance" defers (does NOT dismiss, which would mark the summary seen) and opens the check-in', () => {
        const onCheckBalance = jest.fn();
        const { getByTestId } = render(
            <RunwayFinaleModal finale={finale()} onDismiss={onDismiss} onCheckBalance={onCheckBalance} onStartAnother={onStartAnother} />,
        );
        fireEvent.press(getByTestId('runway-finale-check-balance'));
        expect(onCheckBalance).toHaveBeenCalledTimes(1);
        expect(onDismiss).not.toHaveBeenCalled();
        expect(mockRequestCheckIn).toHaveBeenCalledWith('link');
    });

    it('"Check my balance" without a deferral handler falls back to closing the moment', () => {
        const { getByTestId } = render(<RunwayFinaleModal finale={finale()} onDismiss={onDismiss} onStartAnother={onStartAnother} />);
        fireEvent.press(getByTestId('runway-finale-check-balance'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(mockRequestCheckIn).toHaveBeenCalledWith('link');
        expect(onStartAnother).not.toHaveBeenCalled();
    });

    it('the one filled action is "Plan my next stretch", which opens the runway setup', () => {
        const { getByTestId, getByText } = render(<RunwayFinaleModal finale={finale()} onDismiss={onDismiss} onStartAnother={onStartAnother} />);
        expect(getByText('Plan my next stretch')).toBeTruthy();
        fireEvent.press(getByTestId('runway-finale-plan-next'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onStartAnother).toHaveBeenCalledTimes(1);
        expect(mockRequestCheckIn).not.toHaveBeenCalled();
    });

    it('never moves money or opens goals', () => {
        const { queryByTestId } = render(<RunwayFinaleModal finale={finale()} onDismiss={onDismiss} />);
        expect(queryByTestId('runway-finale-goal')).toBeNull();
        expect(mockPush).not.toHaveBeenCalled();
    });
});

describe('made_it', () => {
    it('states the starting amount, with top-ups noted separately', () => {
        const runway = makeRunway({ topups: [{ amount: 40, date: '2026-07-07' }] });
        const f = finaleFor(runway, everyDay(10), CHECK_IN);
        expect(f.outcome).toBe('made_it');
        const { getByText, getByTestId } = render(<RunwayFinaleModal finale={f} onDismiss={onDismiss} />);
        // 100 started with, NOT 140 (which would fold the 40 in).
        expect(getByText('You made £100.00 last 5 days.')).toBeTruthy();
        expect(getByTestId('runway-finale-topups').props.children).toBe('plus £40.00 added along the way');
    });

    it('shows no top-up line when nothing was added', () => {
        const f = finaleFor(makeRunway(), everyDay(10), CHECK_IN);
        const { queryByTestId } = render(<RunwayFinaleModal finale={f} onDismiss={onDismiss} />);
        expect(queryByTestId('runway-finale-topups')).toBeNull();
    });

    it('"Put it in a goal" is a quiet secondary that only navigates', () => {
        const f = finaleFor(makeRunway(), everyDay(10), CHECK_IN);
        const { getByTestId } = render(<RunwayFinaleModal finale={f} onDismiss={onDismiss} onStartAnother={onStartAnother} />);
        fireEvent.press(getByTestId('runway-finale-goal'));
        expect(mockPush).toHaveBeenCalledWith('/goals');
        expect(onStartAnother).not.toHaveBeenCalled();
    });
});

describe('ran_out (complete evidence only)', () => {
    const f = () => finaleFor(makeRunway(), everyDay(25), CHECK_IN, {
        ranOutOnDay: 4, leak: { category: 'Eating out', amount: 25 }, tighterPerDay: 5,
    });

    it('names the biggest category, not a "leak"', () => {
        const { getByText, queryByText } = render(<RunwayFinaleModal finale={f()} onDismiss={onDismiss} />);
        expect(f().outcome).toBe('ran_out');
        expect(getByText('Biggest category: £25.00 Eating out')).toBeTruthy();
        expect(queryByText(/leak/i)).toBeNull();
        expect(getByText('It ran out on day 4 of 5')).toBeTruthy();
    });

    it('does not invent a run-out day the history does not establish', () => {
        const { getByText, queryByText } = render(
            <RunwayFinaleModal finale={{ ...f(), ranOutOnDay: null }} onDismiss={onDismiss} />,
        );
        expect(getByText('Your money did not last to the end')).toBeTruthy();
        expect(queryByText(/day 5 of 5/)).toBeNull();
    });

    it('still has Plan my next stretch as its single primary', () => {
        const { getByTestId, queryByTestId } = render(<RunwayFinaleModal finale={f()} onDismiss={onDismiss} onStartAnother={onStartAnother} />);
        expect(queryByTestId('runway-finale-check-balance')).toBeNull();
        fireEvent.press(getByTestId('runway-finale-plan-next'));
        expect(onStartAnother).toHaveBeenCalledTimes(1);
    });
});

describe('busy surface', () => {
    it('an open finale is a busy surface, cleared when it closes or unmounts', () => {
        const finale = finaleFor(makeRunway(), [], []);
        expect(isAnyBusySurfaceVisible()).toBe(false);
        const view = render(<RunwayFinaleModal finale={finale} onDismiss={onDismiss} />);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        view.rerender(<RunwayFinaleModal finale={null} onDismiss={onDismiss} />);
        expect(isAnyBusySurfaceVisible()).toBe(false);
        view.rerender(<RunwayFinaleModal finale={finale} onDismiss={onDismiss} />);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        view.unmount();
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });

    it('two overlays stay busy until both close (shares the bus ScreenOverlay uses)', () => {
        const finale = finaleFor(makeRunway(), [], []);
        const first = render(<RunwayFinaleModal finale={finale} onDismiss={onDismiss} />);
        const second = render(<RunwayFinaleModal finale={finale} onDismiss={onDismiss} />);
        first.unmount();
        expect(isAnyBusySurfaceVisible()).toBe(true);
        second.unmount();
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });
});

it('renders nothing without a finale', () => {
    const { toJSON } = render(<RunwayFinaleModal finale={null} onDismiss={onDismiss} />);
    expect(toJSON()).toBeNull();
});

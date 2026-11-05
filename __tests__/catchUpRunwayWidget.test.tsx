// components/RunwayWidget.tsx with the logging habit pilot (plan sections 11 and 12D):
//  - a declared "Nothing today" replaces the unlogged-day status with the normal day status, while a
//    day that is merely unlogged still shows it (flag-off / undeclared behaviour unchanged);
//  - the one quiet freshness line ("Balance checked {date}") only when the host asks for it and the
//    balance is a week old, opens the catch-up with entry freshness_line, and never claims
//    everything is up to date.

import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import RunwayWidget from '../components/RunwayWidget';
import { requestCatchUpOpen } from '../lib/catchUpEvents';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn(() => Promise.resolve()),
    impactAsync: jest.fn(() => Promise.resolve()),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
    useFocusEffect: () => undefined,
}));
let mockState: Record<string, unknown> | null = null;
jest.mock('../hooks/useRunway', () => ({
    useRunway: () => ({
        runway: mockState ? {} : null,
        state: mockState,
        transactions: [],
        loading: false,
        error: null,
        pendingTopup: null,
        finale: null,
        refresh: jest.fn(async () => undefined),
        start: jest.fn(),
        acceptTopup: jest.fn(),
        declineTopup: jest.fn(),
        setEndDate: jest.fn(),
        abandon: jest.fn(),
        dismissFinale: jest.fn(),
    }),
}));
let mockCheckedOn: Date | null = null;
const mockFreshnessArgs: unknown[][] = [];
jest.mock('../hooks/useBalanceFreshness', () => ({
    useBalanceFreshness: (...args: unknown[]) => { mockFreshnessArgs.push(args); return mockCheckedOn; },
}));
jest.mock('../lib/catchUpEvents', () => ({ requestCatchUpOpen: jest.fn() }));
jest.mock('../lib/analytics', () => ({ Analytics: { runwayWidgetViewed: jest.fn() } }));
jest.mock('../context/CurrencyContext', () => ({ useCurrency: () => ({ currencyCode: 'GBP', conversionVersion: 0 }) }));
jest.mock('../context/LanguageContext', () => ({ useTranslation: () => ({ t: (key: string) => key, language: 'en' }) }));
jest.mock('../hooks/useIncomeMode', () => ({ useIncomeMode: () => ({ incomeMode: 'student' }) }));
jest.mock('../components/RunwaySetupSheet', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/RunwayFinaleModal', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));

const baseState = {
    currency: 'GBP',
    isBust: false,
    pace: 'on_track',
    paceDelta: 0,
    tomorrowAllowance: 10,
    hasLoggedToday: false,
    spentToday: 0,
    declaredNoSpendToday: false,
    dayIndex: 4,
    totalDays: 10,
    daysLeft: 6,
    todaySafeToSpend: 12,
    spendableRemaining: 70,
};

beforeEach(() => {
    mockState = { ...baseState };
    mockCheckedOn = null;
    mockFreshnessArgs.length = 0;
    jest.clearAllMocks();
});

const statusText = (r: ReturnType<typeof render>) => {
    const node = r.getByTestId('runway-status-line');
    return [node.props.children].flat().join('');
};

describe('RunwayWidget: declared "Nothing today"', () => {
    it('an unlogged day still shows the unlogged-day status', () => {
        const r = render(<RunwayWidget userId="u1" compact />);
        expect(statusText(r)).toBe('runway_pace_unlogged');
    });

    it('a declared no-spend day shows the normal day status instead', () => {
        mockState = { ...baseState, declaredNoSpendToday: true };
        const r = render(<RunwayWidget userId="u1" compact />);
        expect(statusText(r)).toBe('runway_day_of');
    });

    it('real spending still shows its own pace line (the declaration never hides a warning)', () => {
        mockState = { ...baseState, declaredNoSpendToday: false, hasLoggedToday: true, spentToday: 5, pace: 'behind', paceDelta: -4 };
        const r = render(<RunwayWidget userId="u1" compact />);
        expect(statusText(r)).toBe('runway_pace_behind');
    });
});

describe('RunwayWidget: the freshness line', () => {
    it('is absent unless the host (Home) asks for it, and the hook is told not to read', () => {
        mockCheckedOn = new Date(2026, 9, 28);
        const r = render(<RunwayWidget userId="u1" compact />);
        expect(r.queryByTestId('runway-balance-freshness')).toBeNull();
        expect(mockFreshnessArgs[0].slice(0, 2)).toEqual(['u1', false]);
    });

    it('is absent when the balance is recent (the hook returns null)', () => {
        const r = render(<RunwayWidget userId="u1" compact freshnessLine />);
        expect(r.queryByTestId('runway-balance-freshness')).toBeNull();
    });

    it('names the balance date, one quiet line, and opens the catch-up as freshness_line', () => {
        mockCheckedOn = new Date(2026, 9, 28);
        const r = render(<RunwayWidget userId="u1" compact freshnessLine />);
        const line = r.getByTestId('runway-balance-freshness');
        expect([r.getByText(/^Balance checked/).props.children].flat().join('')).toBe('Balance checked 28 October');
        expect(JSON.stringify(r.toJSON())).not.toMatch(/up to date/i);
        fireEvent.press(line);
        expect(requestCatchUpOpen).toHaveBeenCalledWith({ entry: 'freshness_line' });
    });

    it('is not drawn without an active runway', () => {
        mockState = null;
        mockCheckedOn = new Date(2026, 9, 28);
        const r = render(<RunwayWidget userId="u1" compact freshnessLine />);
        expect(r.queryByTestId('runway-balance-freshness')).toBeNull();
        expect(mockFreshnessArgs[0].slice(0, 2)).toEqual(['u1', false]);
    });
});

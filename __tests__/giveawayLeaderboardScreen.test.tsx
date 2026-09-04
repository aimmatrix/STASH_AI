// __tests__/giveawayLeaderboardScreen.test.tsx
//
// The full giveaway board (app/giveaway/leaderboard.tsx). Pins the states that
// carry meaning: flag/server inactive, a loaded board with podium + rows, the
// pinned "You" row appearing only when the caller sits outside the visible
// rows, and the error + retry path.

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn(), navigate: jest.fn() }),
    useLocalSearchParams: () => ({}),
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: { createAnimatedComponent: () => View, View },
        useReducedMotion: () => true,
        useSharedValue: (v: number) => ({ value: v }),
        useAnimatedStyle: () => ({}),
        useAnimatedProps: () => ({}),
        withTiming: (v: number) => v,
        withSpring: (v: number) => v,
        Easing: { bezier: () => () => 0, out: (f: unknown) => f, ease: () => 0 },
    };
});
jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn(),
    selectionAsync: jest.fn(),
    notificationAsync: jest.fn(),
    ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('react-native-svg', () => {
    const { View } = require('react-native');
    return {
        __esModule: true, default: View,
        Circle: View, Defs: View, G: View, Path: View, Rect: View,
        RadialGradient: View, Stop: View, Svg: View,
    };
});
jest.mock('@shopify/react-native-skia', () => {
    const { View } = require('react-native');
    return { __esModule: true, Canvas: View, Circle: View, Blur: () => null };
});
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// lib/giveaway.ts's real module (spread via requireActual below) imports these
// native modules — same crash-avoidance recipe as the hub suite.
jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    setItemAsync: jest.fn(() => Promise.resolve()),
    AFTER_FIRST_UNLOCK: 'afterFirstUnlock',
}));
jest.mock('expo-localization', () => ({
    getLocales: () => [{ languageTag: 'en-GB' }],
    getCalendars: () => [{ timeZone: 'Europe/London' }],
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '2.1.10' } } }));
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: jest.fn() } } }));

const mockFlag = jest.fn(() => true);
jest.mock('../lib/featureFlags', () => ({ isGiveawayEnabled: () => mockFlag() }));
jest.mock('../lib/analytics', () => ({
    Analytics: { giveawayLeaderboardViewed: jest.fn() },
    track: jest.fn(),
}));

const mockFetchGiveawayStatus = jest.fn();
const mockFetchGiveawayLeaderboard = jest.fn();
jest.mock('../lib/giveaway', () => ({
    ...jest.requireActual('../lib/giveaway'),
    fetchGiveawayStatus: () => mockFetchGiveawayStatus(),
    fetchGiveawayLeaderboard: () => mockFetchGiveawayLeaderboard(),
}));

import GiveawayLeaderboardScreen from '../app/giveaway/leaderboard';
import { Analytics } from '../lib/analytics';
import type { GiveawayLeaderboard, GiveawayLeaderboardRow, GiveawayStatus } from '../lib/giveaway';

function statusFixture(over: Partial<GiveawayStatus> = {}): GiveawayStatus {
    return {
        active: true,
        starts_at: '2026-09-04T23:00:00Z',
        ends_at: '2026-09-30T23:00:00Z',
        prize: 'MacBook Neo',
        colours: ['silver', 'blush', 'indigo', 'citrus'],
        entered: true,
        colour: 'blush',
        entered_at: '2026-09-15T00:00:00Z',
        points: { total: 19, entry: 2, daily: 14, referral: 3, quests: 0, streak: 0 },
        day_key: '2026-09-20',
        today_logged: true,
        rank: 12,
        participants: 132,
        referral: { code: 'ABC123', friends_credited: 1, points_per_friend: 1, points_cap: 50 },
        age_eligible: true,
        min_age: 16,
        entry_points: 2,
        daily_points: 1,
        phase: 'main',
        quests: [],
        streak: { current: 0, bonuses: {}, earned: [] },
        retention: { ends_at: null, prize: null, points: 0 },
        ...over,
    };
}

function row(rank: number, name: string, points: number, is_you = false): GiveawayLeaderboardRow {
    return {
        rank,
        user_id: `u${rank}`,
        display_name: name,
        avatar_url: null,
        colour: (['silver', 'blush', 'indigo', 'citrus'] as const)[rank % 4],
        points,
        is_you,
    };
}

function boardFixture(over: Partial<GiveawayLeaderboard> = {}): GiveawayLeaderboard {
    return {
        active: true,
        generated_at: '2026-09-20T12:00:00Z',
        participants: 132,
        top: [
            row(1, 'Maya', 31),
            row(2, 'Tomasz', 29),
            row(3, 'Aisha', 27),
            row(4, 'Leo', 25),
            row(5, 'Priya', 23),
        ],
        you: { rank: 12, points: 19 },
        ...over,
    };
}

beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
    mockFlag.mockReturnValue(true);
    mockFetchGiveawayStatus.mockReset();
    mockFetchGiveawayLeaderboard.mockReset();
    (Analytics.giveawayLeaderboardViewed as jest.Mock).mockClear();
    mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
    mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
});
afterEach(() => {
    jest.useRealTimers();
});

describe('giveaway leaderboard — flag off', () => {
    it('renders the deep-link shell, never the board', async () => {
        mockFlag.mockReturnValue(false);
        const screen = render(<GiveawayLeaderboardScreen />);

        expect(screen.getByText('Coming soon.')).toBeTruthy();
        expect(screen.queryByText('Maya')).toBeNull();
        expect(mockFetchGiveawayLeaderboard).not.toHaveBeenCalled();
    });
});

describe('giveaway leaderboard — loaded', () => {
    it('shows the draw line, the podium, the rows and the pinned You row', async () => {
        const screen = render(<GiveawayLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('Maya')).toBeTruthy());
        expect(screen.getByText('132 in the draw')).toBeTruthy();
        // 20 Sep 12:00Z → 30 Sep 23:00Z rounds up to 11 days; inside the window the start date drops.
        expect(screen.getByText('11 days left · Ends 1st October at 12am UK time')).toBeTruthy();
        // Podium (1–3) and the rows beneath it (4+).
        expect(screen.getByText('Tomasz')).toBeTruthy();
        expect(screen.getByText('Aisha')).toBeTruthy();
        expect(screen.getByText('Leo')).toBeTruthy();
        expect(screen.getByText('Priya')).toBeTruthy();
        // Caller ranks 12 — outside the visible rows, so they get pinned.
        expect(screen.getByTestId('giveaway-you-pinned')).toBeTruthy();
        expect(screen.getByText('You')).toBeTruthy();
        expect(screen.getByText('19')).toBeTruthy();
    });

    it('fires the viewed event once with the caller rank', async () => {
        const screen = render(<GiveawayLeaderboardScreen />);

        await waitFor(() => expect(Analytics.giveawayLeaderboardViewed).toHaveBeenCalledTimes(1));
        expect(Analytics.giveawayLeaderboardViewed).toHaveBeenCalledWith({ rank: 12, participants: 132 });
        screen.rerender(<GiveawayLeaderboardScreen />);
        expect(Analytics.giveawayLeaderboardViewed).toHaveBeenCalledTimes(1);
    });

    it('omits the pinned row when the caller is already in the visible rows', async () => {
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture({
            top: [row(1, 'Maya', 31), row(2, 'Tomasz', 29), row(3, 'Aisha', 27), row(4, 'You', 25, true)],
            you: { rank: 4, points: 25 },
        }));
        const screen = render(<GiveawayLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('Maya')).toBeTruthy());
        expect(screen.queryByTestId('giveaway-you-pinned')).toBeNull();
    });

    it('shows the empty copy when nobody has entered', async () => {
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture({ top: [], you: null }));
        const screen = render(<GiveawayLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('No entries yet — be the first.')).toBeTruthy());
    });
});

describe('giveaway leaderboard — error', () => {
    it('surfaces the failure and refetches on retry', async () => {
        mockFetchGiveawayLeaderboard.mockRejectedValueOnce(new Error('board unavailable'));
        mockFetchGiveawayStatus.mockRejectedValueOnce(new Error('board unavailable'));
        const screen = render(<GiveawayLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('board unavailable')).toBeTruthy());
        expect(screen.queryByText('Maya')).toBeNull();

        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        fireEvent.press(screen.getByText('Retry'));

        await waitFor(() => expect(screen.getByText('Maya')).toBeTruthy());
    });
});

// __tests__/giveawayHubScreen.test.tsx
//
// Hub + leaderboard in one screen (app/giveaway/index.tsx). Covers the four
// states that matter: the giveaway not running, the not-entered colour
// picker, an entered participant's points/rank/today copy, and the board's
// top rows plus the pinned "you" row when the caller sits outside the top.

import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockSearchParams: { source?: string } = {};

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
    useLocalSearchParams: () => mockSearchParams,
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

// Not used by this screen, but kept aligned with the summer test header so
// this suite survives if the screen ever grows motion/icons.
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
    return { __esModule: true, default: View, Circle: View, Defs: View, RadialGradient: View, Stop: View };
});
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// lib/giveaway.ts's real module (spread via requireActual below) imports
// these native modules — same crash-avoidance recipe as
// __tests__/giveawayHelpers.test.ts.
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

jest.mock('../lib/featureFlags', () => ({ isGiveawayEnabled: () => true }));
jest.mock('../lib/referral', () => ({ shareGiveawayInvite: jest.fn() }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        giveawayHubOpened: jest.fn(),
        giveawayInviteTapped: jest.fn(),
        giveawayLeaderboardViewed: jest.fn(),
    },
    track: jest.fn(),
}));

const mockFetchGiveawayStatus = jest.fn();
const mockFetchGiveawayLeaderboard = jest.fn();
const mockEnterGiveaway = jest.fn();
jest.mock('../lib/giveaway', () => ({
    ...jest.requireActual('../lib/giveaway'),
    fetchGiveawayStatus: () => mockFetchGiveawayStatus(),
    fetchGiveawayLeaderboard: () => mockFetchGiveawayLeaderboard(),
    enterGiveaway: (colour: string) => mockEnterGiveaway(colour),
}));

import GiveawayHubScreen from '../app/giveaway/index';
import type { GiveawayLeaderboard, GiveawayStatus } from '../lib/giveaway';

function statusFixture(over: Partial<GiveawayStatus> = {}): GiveawayStatus {
    return {
        active: true,
        starts_at: '2026-09-14T00:00:00Z',
        ends_at: '2026-10-12T00:00:00Z',
        prize: 'MacBook Neo',
        colours: ['silver', 'blush', 'indigo', 'citrus'],
        entered: true,
        colour: 'indigo',
        entered_at: '2026-09-15T00:00:00Z',
        points: { total: 143, entry: 21, daily: 88, referral: 34 },
        day_key: '2026-09-20',
        today_logged: true,
        rank: 5,
        participants: 240,
        referral: { code: 'ABC123', friends_credited: 2, points_per_friend: 1, points_cap: 50 },
        age_eligible: true,
        min_age: 16,
        entry_points: 2,
        daily_points: 1,
        ...over,
    };
}

function boardFixture(over: Partial<GiveawayLeaderboard> = {}): GiveawayLeaderboard {
    return {
        active: true,
        generated_at: '2026-09-20T12:00:00Z',
        participants: 240,
        top: [
            { rank: 1, user_id: 'u1', display_name: 'Amara', avatar_url: null, colour: 'silver', points: 90, is_you: false },
            { rank: 2, user_id: 'u2', display_name: 'Ben', avatar_url: null, colour: 'blush', points: 80, is_you: false },
            { rank: 3, user_id: 'u3', display_name: 'Chidi', avatar_url: null, colour: 'indigo', points: 70, is_you: false },
            { rank: 4, user_id: 'u4', display_name: 'Dev', avatar_url: null, colour: 'citrus', points: 60, is_you: false },
        ],
        you: { rank: 12, points: 12 },
        ...over,
    };
}

beforeEach(() => {
    mockFetchGiveawayStatus.mockReset();
    mockFetchGiveawayLeaderboard.mockReset();
    mockEnterGiveaway.mockReset();
    mockPush.mockReset();
    mockSearchParams.source = undefined;
    mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
});

describe('hub — inactive', () => {
    it('shows the calm empty state, not the entry flow', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ active: false }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText("The giveaway isn't running right now.")).toBeTruthy());
        expect(screen.queryByText('Pick your colour')).toBeNull();
    });
});

describe('hub — not entered', () => {
    it('shows all four colour swatches and a disabled entry button', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({
            entered: false,
            colour: null,
            rank: null,
            points: { total: 0, entry: 0, daily: 0, referral: 0 },
            today_logged: false,
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Pick your colour')).toBeTruthy());
        expect(screen.getByText('Silver')).toBeTruthy();
        expect(screen.getByText('Blush')).toBeTruthy();
        expect(screen.getByText('Indigo')).toBeTruthy();
        expect(screen.getByText('Citrus')).toBeTruthy();
        expect(screen.getByText('Enter the giveaway')).toBeTruthy();
        // Entered-only sections stay hidden until the caller has a ticket.
        expect(screen.queryByText("Today's ticket earned ✓")).toBeNull();
    });
});

describe('hub — entered', () => {
    beforeEach(() => {
        jest.useFakeTimers().setSystemTime(new Date('2026-09-20T12:00:00Z'));
    });
    afterEach(() => {
        jest.useRealTimers();
    });

    it('shows the points total, breakdown, rank, days left and today copy', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('143')).toBeTruthy());
        expect(screen.getByText('points')).toBeTruthy();
        expect(screen.getByText('21')).toBeTruthy(); // Entry
        expect(screen.getByText('88')).toBeTruthy(); // Daily
        expect(screen.getByText('34')).toBeTruthy(); // Friends
        expect(screen.getByText('#5 of 240')).toBeTruthy();
        // 20 Sep 12:00 → 12 Oct 00:00 rounds up to 22 days.
        expect(screen.getByText('22 days left')).toBeTruthy();
        expect(screen.getByText("Today's ticket earned ✓")).toBeTruthy();
        expect(screen.getByText('Your pick: Indigo')).toBeTruthy();
    });

    it('shows the log-a-spend prompt when today has not been logged', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture({ today_logged: false }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Log a spend today for +1')).toBeTruthy());
        expect(screen.queryByText("Today's ticket earned ✓")).toBeNull();
    });
});

describe('hub — leaderboard', () => {
    it('renders the top rows and pins the caller when they rank outside the top', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture());
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Leaderboard')).toBeTruthy());
        expect(screen.getByText('Amara')).toBeTruthy();
        expect(screen.getByText('Chidi')).toBeTruthy();
        expect(screen.getByText('Dev')).toBeTruthy();
        expect(screen.getByText('You · #12 · 12')).toBeTruthy();
    });

    it('omits the pinned row when the caller is already in the visible top', async () => {
        mockFetchGiveawayStatus.mockResolvedValue(statusFixture());
        mockFetchGiveawayLeaderboard.mockResolvedValue(boardFixture({
            top: [
                { rank: 1, user_id: 'me', display_name: 'Me', avatar_url: null, colour: 'silver', points: 90, is_you: true },
                { rank: 2, user_id: 'u2', display_name: 'Ben', avatar_url: null, colour: 'blush', points: 80, is_you: false },
            ],
            you: { rank: 1, points: 90 },
        }));
        const screen = render(<GiveawayHubScreen />);

        await waitFor(() => expect(screen.getByText('Leaderboard')).toBeTruthy());
        expect(screen.queryByText(/^You ·/)).toBeNull();
    });
});

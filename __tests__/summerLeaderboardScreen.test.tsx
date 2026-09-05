// __tests__/summerLeaderboardScreen.test.tsx
//
// The leaderboard's data-bearing states cannot be reached in the simulator
// while summer_config.active is off in prod — the function short-circuits to
// {active:false} and every branch below the toggles is dead. These render the
// podium, the ranked rows, the pinned "you" card, the winners strip and the
// empty state from fixtures so the redesign is covered without a prod flip.

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush, back: mockBack }),
    // The real hook only fires on navigation focus; here the screen is always
    // "focused", so run the effect once like a mount.
    useFocusEffect: (cb: () => void) => {
        const React = require('react');
        React.useEffect(cb, [cb]);
    },
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

// Reduce Motion on: entrance animations are skipped, so rows are present and
// fully opaque on first paint rather than mid-transition.
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => true }));

// Skeleton reads Reduce Motion through AccessibilityInfo, not reanimated, so
// it starts its pulse loop during the brief pre-fetch render and every frame
// lands outside act() as console noise. These tests all assert on resolved
// data, so a static stand-in loses nothing.
jest.mock('../components/Skeleton', () => {
    const { View } = require('react-native');
    return { Skeleton: View, SkeletonText: View, SkeletonCircle: View, SkeletonCard: View };
});

// The podium's gold bloom pulls expo-linear-gradient in, and its real module
// drags expo-modules-core into the graph, which explodes on load under jest.
jest.mock('expo-linear-gradient', () => {
    const { View } = require('react-native');
    return { LinearGradient: View };
});

jest.mock('../lib/featureFlags', () => ({
    isSummerChallengeEnabled: () => true,
    areOffThesisFeaturesEnabled: () => true,
    isUnprovenNavEnabled: () => true,
}));
jest.mock('expo-file-system/legacy', () => ({
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

const mockFetchLeaderboard = jest.fn();
jest.mock('../lib/summerChallenge', () => ({
    ...jest.requireActual('../lib/summerChallenge'),
    fetchLeaderboard: (scope: 'week' | 'season') => mockFetchLeaderboard(scope),
}));

import SummerLeaderboardScreen from '../app/summer/leaderboard';
import type { LeaderboardResponse } from '../lib/summerChallenge';

const TOP = [
    { rank: 1, name: '@mayah', points: 512, is_you: false },
    { rank: 2, name: '@tobi', points: 486, is_you: false },
    { rank: 3, name: 'Priya N.', points: 461, is_you: false },
    { rank: 4, name: 'Jordan K.', points: 449, is_you: false },
    { rank: 5, name: 'Alfie W.', points: 437, is_you: true },
];

function response(over: Partial<LeaderboardResponse> = {}): LeaderboardResponse {
    return {
        active: true,
        scope: 'week',
        week_key: '2026-08-10',
        week_no: 3,
        weeks_total: 5,
        solo: { top: TOP, total: 480, you: null },
        squads: { top: [], total: 0, you: null },
        winners: [],
        mode: 'solo',
        ...over,
    };
}

beforeEach(() => {
    mockFetchLeaderboard.mockReset();
    mockPush.mockClear();
});

describe('leaderboard — ready', () => {
    it('puts the top three on the podium and the rest in ranked rows', async () => {
        mockFetchLeaderboard.mockResolvedValue(response());
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('@mayah')).toBeTruthy());

        // Podium: names shown without a rank number beside them (the plinth
        // carries the place), so 1/2/3 appear exactly once each.
        expect(screen.getByText('@tobi')).toBeTruthy();
        expect(screen.getByText('Priya N.')).toBeTruthy();
        expect(screen.getByText('512')).toBeTruthy();

        // Rows 4+ carry an explicit rank.
        expect(screen.getByText('4')).toBeTruthy();
        expect(screen.getByText('Jordan K.')).toBeTruthy();
        expect(screen.getByText('449')).toBeTruthy();
    });

    it('marks the caller inline when they are inside the top list', async () => {
        mockFetchLeaderboard.mockResolvedValue(response());
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('Alfie W.')).toBeTruthy());
        // One "you" tag only — the inline row, no duplicate pinned card.
        expect(screen.getAllByText('you')).toHaveLength(1);
    });

    it('pins a "you" card when the caller ranks outside the top list', async () => {
        mockFetchLeaderboard.mockResolvedValue(
            response({
                solo: {
                    top: TOP.map((r) => ({ ...r, is_you: false })),
                    total: 1204,
                    you: { rank: 37, name: 'Leo B.', points: 1286 },
                },
            }),
        );
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('Leo B.')).toBeTruthy());
        expect(screen.getByText('37')).toBeTruthy();
        expect(screen.getByText('1286')).toBeTruthy();
        expect(screen.getAllByText('you')).toHaveLength(1);
    });

    it('drops the rank heading when the board is only a podium', async () => {
        mockFetchLeaderboard.mockResolvedValue(
            response({ solo: { top: TOP.slice(0, 3), total: 3, you: null } }),
        );
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('@mayah')).toBeTruthy());
        // Not "Ranks 4 – 4" — there is no range to name.
        expect(screen.queryByText(/^Ranks/)).toBeNull();
        expect(screen.getByText('Only the podium so far — plenty of room below.')).toBeTruthy();
    });

    it('names the real range once there are rows below the podium', async () => {
        mockFetchLeaderboard.mockResolvedValue(response());
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('Ranks 4 – 5')).toBeTruthy());
    });

    it('blooms gold on the winner\'s plinth only', async () => {
        mockFetchLeaderboard.mockResolvedValue(response());
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('@mayah')).toBeTruthy());
        // Second and third place land without it — gold marks the winner.
        expect(screen.getAllByTestId('podium-gold-bloom')).toHaveLength(1);
    });

    it('captions the week with its real date range, not the raw key', async () => {
        mockFetchLeaderboard.mockResolvedValue(response());
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('Week 3 · Mon 10 – Sun 16 Aug')).toBeTruthy());
    });
});

describe('leaderboard — past winners strip', () => {
    const WINNERS = [
        {
            week_key: '2026-07-27',
            week_no: 1,
            solo: { name: '@mayah', points: 412 },
            squad: { name: 'Peckham Crew', points: 1790 },
            paid_at: '2026-08-04T10:00:00Z',
        },
        {
            week_key: '2026-08-03',
            week_no: 2,
            solo: null, // audit overturned this week's winner
            squad: null,
            paid_at: null,
        },
    ];

    it('shows paid weeks, the open week and an overturned week on Season', async () => {
        mockFetchLeaderboard.mockResolvedValue(response({ winners: WINNERS }));
        const screen = render(<SummerLeaderboardScreen />);
        await waitFor(() => expect(screen.getByText('@mayah')).toBeTruthy());

        fireEvent.press(screen.getByText('Season'));

        await waitFor(() => expect(screen.getByText('Past winners')).toBeTruthy());
        expect(screen.getByText('£25 paid · 4 Aug')).toBeTruthy();
        expect(screen.getByText('412')).toBeTruthy();
        // An overturned week names no one and claims no payment.
        expect(screen.getByText('No winner')).toBeTruthy();
        expect(screen.getByText('Awaiting audit')).toBeTruthy();
        // Only one week has actually been paid.
        expect(screen.getByText('1 weeks paid')).toBeTruthy();
        // The current week is shown as still open, never as a winner.
        expect(screen.getByText('In progress')).toBeTruthy();
    });

    it('stays hidden on the weekly board', async () => {
        mockFetchLeaderboard.mockResolvedValue(response({ winners: WINNERS }));
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('@mayah')).toBeTruthy());
        expect(screen.queryByText('Past winners')).toBeNull();
    });

    it('degrades to no strip when the function predates the winners field', async () => {
        mockFetchLeaderboard.mockResolvedValue(response({ winners: undefined }));
        const screen = render(<SummerLeaderboardScreen />);
        await waitFor(() => expect(screen.getByText('@mayah')).toBeTruthy());

        fireEvent.press(screen.getByText('Season'));

        await waitFor(() => expect(screen.getByText('Season to date · weeks 1–3 of 5')).toBeTruthy());
        expect(screen.queryByText('Past winners')).toBeNull();
    });
});

describe('leaderboard — empty', () => {
    it('offers today\'s challenges instead of an empty card', async () => {
        mockFetchLeaderboard.mockResolvedValue(
            response({ solo: { top: [], total: 0, you: null } }),
        );
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() =>
            expect(screen.getByText('No scores yet this week — be the first')).toBeTruthy(),
        );
        expect(screen.queryByText('Ranks 4 – 4')).toBeNull();
    });
});

describe('leaderboard — inactive', () => {
    it('says the challenge is off rather than showing an empty board', async () => {
        mockFetchLeaderboard.mockResolvedValue({
            active: false,
            scope: 'week',
            week_key: '',
            solo: { top: [], you: null },
            squads: { top: [], you: null },
            mode: null,
        });
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() =>
            expect(screen.getByText('The challenge is not running right now.')).toBeTruthy(),
        );
        expect(screen.queryByText('No scores yet this week — be the first')).toBeNull();
    });
});

describe('leaderboard — failure', () => {
    it('surfaces the error instead of rendering a silently empty board', async () => {
        mockFetchLeaderboard.mockRejectedValue(new Error('summer-leaderboard unreachable'));
        const screen = render(<SummerLeaderboardScreen />);

        await waitFor(() => expect(screen.getByText('summer-leaderboard unreachable')).toBeTruthy());
    });
});

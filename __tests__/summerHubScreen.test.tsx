// __tests__/summerHubScreen.test.tsx
//
// The hub's Today view needs an active season, a joined participant and
// generated tasks before it renders anything — unreachable in the simulator
// while summer_config.active is off. These drive it from fixtures.
//
// The degradation cases matter most: the hero card's season total, week number
// and days-left all come from fields added to summer-day alongside this
// redesign. Until that function is redeployed the client sees the old shape,
// and it must drop those elements rather than render a confident zero.

import React from 'react';
import { render, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: mockPush, back: mockBack }),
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

// Reduce Motion on, so the ring sweep and the count-up settle immediately and
// assertions see final values rather than a frame mid-animation. The ring also
// needs the animated-SVG surface of the API, not just the hook.
jest.mock('react-native-reanimated', () => {
    const { View } = require('react-native');
    return {
        __esModule: true,
        default: { createAnimatedComponent: () => View, View },
        useReducedMotion: () => true,
        useSharedValue: (v: number) => ({ value: v }),
        useAnimatedProps: () => ({}),
        withTiming: (v: number) => v,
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

jest.mock('../lib/featureFlags', () => ({
    isSummerChallengeEnabled: () => true,
    areOffThesisFeaturesEnabled: () => true,
    isUnprovenNavEnabled: () => true,
}));
jest.mock('../lib/referral', () => ({ shareSummerInvite: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

const mockFetchSummerDay = jest.fn();
const mockFetchLeaderboard = jest.fn();
jest.mock('../lib/summerChallenge', () => ({
    ...jest.requireActual('../lib/summerChallenge'),
    fetchSummerDay: () => mockFetchSummerDay(),
    fetchLeaderboard: (scope: 'week' | 'season') => mockFetchLeaderboard(scope),
    claimSummerTask: jest.fn(),
}));

import SummerHubScreen from '../app/summer/index';
import type { SummerDayResponse } from '../lib/summerChallenge';

const TASKS = [
    {
        id: 't1', title: 'Best dessert under £3', emoji: '🍦', kind: 'photo' as const,
        difficulty: 2 as const, max_points: 25, area_hint: 'high street',
        budget_band_minor: null, meta: null,
        progress: { attempts: 1, best_points: 23, last_status: 'approved' as const },
    },
    {
        id: 't2', title: 'Golden-hour selfie', emoji: '🌅', kind: 'selfie' as const,
        difficulty: 2 as const, max_points: 20, area_hint: null,
        budget_band_minor: null, meta: null,
        progress: { attempts: 0, best_points: 0, last_status: 'none' as const },
    },
];

function dayResponse(over: Partial<SummerDayResponse> = {}): SummerDayResponse {
    return {
        active: true,
        in_season: true,
        joined: true,
        mode: 'solo',
        season_start: '2026-08-03',
        season_end: '2026-09-06',
        week_no: 3,
        weeks_total: 5,
        day: {
            day_key: '2026-08-15', week_key: '2026-08-10', budget_minor: 750,
            free_day: false, redos_used: 1, redos_left: 2, daily_max: 60,
        },
        tasks: TASKS,
        points_today: 23,
        points_week: 371,
        points_season: 1286,
        referral: { code: 'ABC', points_each: 25, week_cap: 100, week_earned: 50 },
        ...over,
    };
}

beforeEach(() => {
    mockFetchSummerDay.mockReset();
    mockFetchLeaderboard.mockReset();
    // Distinct ranks per scope — the week and season lines must not be fed
    // from the same call, which an identical fixture would hide.
    mockFetchLeaderboard.mockImplementation((scope: 'week' | 'season') => Promise.resolve({
        active: true, scope, week_key: '2026-08-10',
        solo: scope === 'week'
            ? { top: [], total: 480, you: { rank: 12, name: 'Leo B.', points: 371 } }
            : { top: [], total: 1204, you: { rank: 37, name: 'Leo B.', points: 1286 } },
        squads: { top: [], total: 0, you: null },
        mode: 'solo',
    }));
});

describe('hub — hero points card', () => {
    it('shows today over the daily cap, plus week and season totals', async () => {
        mockFetchSummerDay.mockResolvedValue(dayResponse());
        const screen = render(<SummerHubScreen />);

        await waitFor(() => expect(screen.getByText('371')).toBeTruthy());
        expect(screen.getByText('23')).toBeTruthy();
        expect(screen.getByText('/ 60')).toBeTruthy();
        expect(screen.getByText('1,286')).toBeTruthy();
    });

    it('fills in ranks from the leaderboard once it answers', async () => {
        mockFetchSummerDay.mockResolvedValue(dayResponse());
        const screen = render(<SummerHubScreen />);

        await waitFor(() => expect(screen.getByText('rank 12 of 480')).toBeTruthy());
        expect(screen.getByText('rank 37 of 1,204')).toBeTruthy();
    });

    it('omits the rank line entirely when the board call fails', async () => {
        mockFetchSummerDay.mockResolvedValue(dayResponse());
        mockFetchLeaderboard.mockRejectedValue(new Error('down'));
        const screen = render(<SummerHubScreen />);

        await waitFor(() => expect(screen.getByText('371')).toBeTruthy());
        expect(screen.queryByText(/^rank /)).toBeNull();
    });

    it('drops the season column rather than showing 0 on an un-redeployed function', async () => {
        mockFetchSummerDay.mockResolvedValue(
            dayResponse({ points_season: undefined, week_no: undefined, weeks_total: undefined, season_end: undefined }),
        );
        const screen = render(<SummerHubScreen />);

        await waitFor(() => expect(screen.getByText('371')).toBeTruthy());
        expect(screen.queryByText('Season')).toBeNull();
        // ...and the header drops the week/days-left framing with it.
        expect(screen.queryByText('WEEK')).toBeNull();
        expect(screen.queryByText('days left')).toBeNull();
    });
});

describe('hub — season header', () => {
    it('states the week and the days left in the season', async () => {
        jest.useFakeTimers().setSystemTime(new Date('2026-08-15T09:00:00Z'));
        mockFetchSummerDay.mockResolvedValue(dayResponse());
        const screen = render(<SummerHubScreen />);

        // Each of these is one Text node, so assert on the composed string.
        await waitFor(() => expect(screen.getByText('WEEK 3')).toBeTruthy());
        expect(screen.getByText('of 5')).toBeTruthy();
        // 15 Aug → 6 Sep inclusive of today.
        expect(screen.getByText('22')).toBeTruthy();
        expect(screen.getByText('days left')).toBeTruthy();
        jest.useRealTimers();
    });
});

describe('hub — today\'s challenges', () => {
    it('counts completed tasks and marks the approved one done', async () => {
        // Frozen (not just for determinism): the header's "days left" figure
        // is date-driven and can coincidentally equal a task's max_points,
        // making getByText ambiguous. Freezing pins days-left to 22, clear
        // of both fixture tasks' points (25, 20).
        jest.useFakeTimers().setSystemTime(new Date('2026-08-15T09:00:00Z'));
        mockFetchSummerDay.mockResolvedValue(dayResponse());
        const screen = render(<SummerHubScreen />);

        await waitFor(() => expect(screen.getByText('Best dessert under £3')).toBeTruthy());
        expect(screen.getByText('1 of 2 done')).toBeTruthy();
        // Approved task shows earned/max; the open one shows only its max.
        expect(screen.getByText('23/25')).toBeTruthy();
        expect(screen.getByText('20')).toBeTruthy();
        jest.useRealTimers();
    });

    it('falls back to the landing view when the caller has not joined', async () => {
        mockFetchSummerDay.mockResolvedValue({ active: true, in_season: true, joined: false });
        const screen = render(<SummerHubScreen />);

        await waitFor(() => expect(screen.getByText('Join solo')).toBeTruthy());
        expect(screen.queryByText("Today's challenges")).toBeNull();
    });
});

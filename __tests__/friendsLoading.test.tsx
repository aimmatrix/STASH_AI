import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';

jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

const mockFriendsState = {
    data: {
        friends: [] as any[],
        incoming_pending: [] as any[],
        outgoing_pending: [] as any[],
    },
    loading: true,
    error: null as string | null,
    refresh: jest.fn(),
};

const mockNetworkState = { isOnline: true };

// Feature gates read expo-constants; mock the gate module so this suite keeps
// exercising the full deck / full action list regardless of the OTA flags.
jest.mock('../lib/featureGates', () => ({
    isFeatureAvailable: () => true,
    isFeatureInNav: () => true,
    shouldShowEntryPoint: () => true,
}));

jest.mock('../hooks/useFriends', () => ({
    useFriends: () => mockFriendsState,
    searchUsers: jest.fn().mockResolvedValue({ ok: true, hits: [] }),
    searchUsersByPrefix: jest.fn().mockResolvedValue([]),
    sendFriendRequest: jest.fn(),
    respondToFriendRequest: jest.fn(),
    isFriendRequestGone: (code?: string) => code === 'not_pending' || code === 'not_found',
    cancelFriendRequest: jest.fn(),
    removeFriend: jest.fn(),
}));

const mockSharedGoals = { current: {} as Record<string, number> };
jest.mock('../hooks/useSharedGoalCounts', () => ({
    useSharedGoalCounts: () => ({ counts: mockSharedGoals.current, refresh: jest.fn() }),
}));

const mockBalances = { current: {} as Record<string, any> };
jest.mock('../hooks/useFriendBalances', () => ({
    useFriendBalances: () => ({ balances: mockBalances.current, refresh: jest.fn() }),
}));

// The screen only needs the formatter; the real module drags supabase in.
jest.mock('../lib/splitBill', () => ({
    formatSplitAmountIsolated: (amount: number, currency: string) =>
        `${currency === 'GBP' ? '\u00a3' : ''}${amount.toFixed(2)}`,
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ username: 'testuser', nickname: null, user: { id: 'user-1' } }),
}));

jest.mock('../context/NetworkContext', () => ({
    useNetwork: () => mockNetworkState,
}));

jest.mock('../lib/referral', () => ({ shareInvite: jest.fn() }));
jest.mock('../lib/webConfirm', () => ({ confirmAction: jest.fn() }));
jest.mock('../lib/userDisplay', () => ({ resolveDisplayName: () => '' }));
jest.mock('../lib/avatarColor', () => ({
    avatarColor: () => '#10B981',
    avatarInitial: (s: string) => (s ? s.charAt(0).toUpperCase() : '?'),
}));
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn(), rpc: jest.fn(), functions: { invoke: jest.fn() } } }));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
const mockRouteParams: { from?: string } = {};
const mockSetParams = jest.fn();
const mockTrackFriendsOpened = jest.fn();
jest.mock('../lib/friendsTracking', () => ({
    ...jest.requireActual('../lib/friendsTracking'),
    trackFriendsOpened: (...args: unknown[]) => mockTrackFriendsOpened(...args),
}));
jest.mock('expo-router', () => {
    const ReactModule = require('react');
    return {
        router: { push: jest.fn(), setParams: (...args: unknown[]) => mockSetParams(...args) },
        useLocalSearchParams: () => mockRouteParams,
        // The screen refreshes balances on focus so a settled bill stops
        // showing as owed; in tests a plain effect is the right stand-in.
        useFocusEffect: (cb: () => void) => ReactModule.useEffect(cb, [cb]),
    };
});
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn().mockResolvedValue(undefined),
    impactAsync: jest.fn().mockResolvedValue(undefined),
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

// The sheets are gorhom-based and irrelevant to these assertions; stubbing the
// library keeps it out of the transform pipeline.
jest.mock('@gorhom/bottom-sheet', () => {
    // Requiring react-native inside a jest.mock factory pulls in Nativewind's
    // babel-injected helper, which the hoisted factory isn't allowed to touch.
    // These stubs render nothing, which is all these assertions need.
    const ReactModule = require('react');
    const Sheet = ReactModule.forwardRef((_props: unknown, ref: unknown) => {
        ReactModule.useImperativeHandle(ref, () => ({ expand: jest.fn(), close: jest.fn() }));
        return null;
    });
    return {
        __esModule: true,
        default: Sheet,
        BottomSheetBackdrop: () => null,
        BottomSheetView: () => null,
        BottomSheetScrollView: () => null,
    };
});

// Any icon the screen reaches for resolves to a no-op component, so adding or
// swapping a lucide glyph never breaks this suite.
jest.mock('lucide-react-native', () => new Proxy({}, {
    get: () => () => null,
}));

import FriendsScreen from '../app/(tabs)/friends';

describe('FriendsScreen arrival', () => {
    beforeEach(() => {
        mockFriendsState.loading = false;
        mockFriendsState.data = { friends: [], incoming_pending: [], outgoing_pending: [] };
        mockFriendsState.error = null;
        mockNetworkState.isOnline = true;
        mockTrackFriendsOpened.mockClear();
        mockSetParams.mockClear();
    });
    afterEach(() => { delete mockRouteParams.from; });

    it('records where Friends was opened from, once, then clears it', () => {
        mockRouteParams.from = 'home';
        render(<FriendsScreen />);
        expect(mockTrackFriendsOpened).toHaveBeenCalledTimes(1);
        expect(mockTrackFriendsOpened).toHaveBeenCalledWith('home');
        expect(mockSetParams).toHaveBeenCalledWith({ from: undefined });
    });

    it('records nothing for an arrival with no known source', () => {
        mockRouteParams.from = 'somewhere';
        render(<FriendsScreen />);
        delete mockRouteParams.from;
        render(<FriendsScreen />);
        expect(mockTrackFriendsOpened).not.toHaveBeenCalled();
    });
});

describe('FriendsScreen initial loading', () => {
    beforeEach(() => {
        mockFriendsState.loading = true;
        mockFriendsState.data = { friends: [], incoming_pending: [], outgoing_pending: [] };
        mockFriendsState.error = null;
        mockNetworkState.isOnline = true;
    });

    it('shows layout skeleton instead of empty state during initial load', () => {
        const { getByTestId, queryByText } = render(<FriendsScreen />);
        expect(getByTestId('friends-loading-skeleton')).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
    });

    it('shows empty state after the first load resolves with no friends', async () => {
        mockFriendsState.loading = false;
        const { getByText, queryByTestId, rerender } = render(<FriendsScreen />);
        rerender(<FriendsScreen />);
        await waitFor(() => {
            expect(getByText('No friends yet')).toBeTruthy();
        });
        expect(queryByTestId('friends-loading-skeleton')).toBeNull();
    });

    it('returns to the layout skeleton when refreshing an empty list', () => {
        mockFriendsState.loading = false;
        const { getByTestId, queryByText, rerender } = render(<FriendsScreen />);
        expect(queryByText('No friends yet')).toBeTruthy();

        mockFriendsState.loading = true;
        rerender(<FriendsScreen />);

        expect(getByTestId('friends-loading-skeleton')).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
    });
});

describe('FriendsScreen redesigned states', () => {
    beforeEach(() => {
        mockFriendsState.loading = false;
        mockFriendsState.data = { friends: [], incoming_pending: [], outgoing_pending: [] };
        mockFriendsState.error = null;
        mockNetworkState.isOnline = true;
        mockBalances.current = {};
        mockSharedGoals.current = {};
    });

    const friend = (id: string, username: string, name: string) => ({
        request_id: `r-${id}`, user_id: id, username, full_name: name,
    });
    const request = (id: string, username: string, name: string) => ({
        request_id: `r-${id}`, user_id: id, username, full_name: name,
        created_at: new Date().toISOString(),
    });

    it('shows the offline state instead of the empty state when disconnected', () => {
        mockNetworkState.isOnline = false;
        const { getByText, queryByText } = render(<FriendsScreen />);
        expect(getByText("You're offline")).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
    });

    // The accordion is gone. With nothing pending, requests must cost zero
    // pixels rather than render an empty shell saying "None".
    it('renders no requests chrome at all when there are none', () => {
        const { queryByText } = render(<FriendsScreen />);
        expect(queryByText('Requests')).toBeNull();
        expect(queryByText('None')).toBeNull();
        expect(queryByText('Wants to be friends')).toBeNull();
    });

    // The whole point of the redesign: an incoming request is actionable on
    // sight, with no disclosure step in the way.
    it('shows incoming requests inline, already open, with both actions', () => {
        mockFriendsState.data = {
            friends: [],
            incoming_pending: [request('u1', 'ava', 'Ava')],
            outgoing_pending: [],
        };
        const { getByText } = render(<FriendsScreen />);
        expect(getByText('Wants to be friends')).toBeTruthy();
        expect(getByText('Accept')).toBeTruthy();
        expect(getByText('Ignore')).toBeTruthy();
    });

    // Outgoing requests moved to /add-friend, where they were sent from.
    it('does not show outgoing requests on the friends tab', () => {
        mockFriendsState.data = {
            friends: [],
            incoming_pending: [],
            outgoing_pending: [request('u3', 'grace', 'Grace')],
        };
        const { queryByText } = render(<FriendsScreen />);
        expect(queryByText('grace')).toBeNull();
        expect(queryByText('@grace')).toBeNull();
    });

    it('renders friends with no section heading and no count above them', () => {
        mockFriendsState.data = {
            friends: [friend('u1', 'ava', 'Ava'), friend('u2', 'leo', 'Leo')],
            incoming_pending: [],
            outgoing_pending: [],
        };
        const { queryByText } = render(<FriendsScreen />);
        expect(queryByText('Your friends')).toBeNull();
        expect(queryByText('YOUR FRIENDS')).toBeNull();
        expect(queryByText('No friends yet')).toBeNull();
    });

    // A search box over a list you can already see is furniture — rule 5.
    it('hides the filter field until the list is long enough to need one', () => {
        mockFriendsState.data = {
            friends: Array.from({ length: 7 }, (_, i) => friend(`u${i}`, `friend${i}`, `Friend ${i}`)),
            incoming_pending: [],
            outgoing_pending: [],
        };
        const { queryByPlaceholderText } = render(<FriendsScreen />);
        expect(queryByPlaceholderText('Filter your friends')).toBeNull();
    });

    it('shows the filter field once the list passes the threshold', () => {
        mockFriendsState.data = {
            friends: Array.from({ length: 8 }, (_, i) => friend(`u${i}`, `friend${i}`, `Friend ${i}`)),
            incoming_pending: [],
            outgoing_pending: [],
        };
        const { getByPlaceholderText } = render(<FriendsScreen />);
        expect(getByPlaceholderText('Filter your friends')).toBeTruthy();
    });

    it('renders the money line, and lets it beat the shared-goal line', () => {
        mockFriendsState.data = {
            friends: [friend('u1', 'ava', 'Ava')],
            incoming_pending: [],
            outgoing_pending: [],
        };
        mockBalances.current = {
            u1: { netMinor: 1250, currencyCode: 'GBP', owesYou: true, soleLeg: null },
        };
        // This friend has BOTH. Money wins — it is the thing that changes what
        // you do next.
        mockSharedGoals.current = { u1: 3 };
        const { getByText, queryByText } = render(<FriendsScreen />);
        expect(getByText('Owes you \u00a312.50')).toBeTruthy();
        expect(queryByText('3 shared goals')).toBeNull();
    });

    it('falls back to the shared-goal line when there is no money', () => {
        mockFriendsState.data = {
            friends: [friend('u1', 'ava', 'Ava')],
            incoming_pending: [],
            outgoing_pending: [],
        };
        mockSharedGoals.current = { u1: 3 };
        const { getByText } = render(<FriendsScreen />);
        expect(getByText('3 shared goals')).toBeTruthy();
    });

    it('words the money line by direction', () => {
        mockFriendsState.data = {
            friends: [friend('u1', 'ava', 'Ava')],
            incoming_pending: [],
            outgoing_pending: [],
        };
        mockBalances.current = {
            u1: { netMinor: -800, currencyCode: 'GBP', owesYou: false, soleLeg: null },
        };
        const { getByText } = render(<FriendsScreen />);
        expect(getByText('You owe \u00a38.00')).toBeTruthy();
    });

    // A friend the balances hook omitted (all square, or an FX rate we could
    // not fetch) must show no money line rather than a placeholder.
    it('shows no money line for a friend with no balance', () => {
        mockFriendsState.data = {
            friends: [friend('u1', 'ava', 'Ava')],
            incoming_pending: [],
            outgoing_pending: [],
        };
        const { queryByText } = render(<FriendsScreen />);
        expect(queryByText('\u2014')).toBeNull();
        expect(queryByText('Owes you')).toBeNull();
    });
});

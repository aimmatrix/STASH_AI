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
    cancelFriendRequest: jest.fn(),
    removeFriend: jest.fn(),
}));

jest.mock('../hooks/useSharedGoalCounts', () => ({
    useSharedGoalCounts: () => ({ counts: {}, refresh: jest.fn() }),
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
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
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
    });

    it('shows the offline state instead of the empty state when disconnected', () => {
        mockNetworkState.isOnline = false;
        const { getByText, queryByText } = render(<FriendsScreen />);
        expect(getByText("You're offline")).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
    });

    it('summarises requests as None when there are none', () => {
        const { getByText } = render(<FriendsScreen />);
        expect(getByText('Requests')).toBeTruthy();
        expect(getByText('None')).toBeTruthy();
    });

    it('summarises incoming and outgoing request counts', () => {
        mockFriendsState.data = {
            friends: [],
            incoming_pending: [
                { request_id: 'r1', user_id: 'u1', username: 'ava', full_name: 'Ava', created_at: new Date().toISOString() },
                { request_id: 'r2', user_id: 'u2', username: 'leo', full_name: 'Leo', created_at: new Date().toISOString() },
            ],
            outgoing_pending: [
                { request_id: 'r3', user_id: 'u3', username: 'grace', full_name: 'Grace', created_at: new Date().toISOString() },
            ],
        };
        const { getByText } = render(<FriendsScreen />);
        expect(getByText('2 in · 1 out')).toBeTruthy();
    });

    it('renders the friends heading with a count once friends load', () => {
        mockFriendsState.data = {
            friends: [
                { request_id: 'r1', user_id: 'u1', username: 'ava', full_name: 'Ava' },
                { request_id: 'r2', user_id: 'u2', username: 'leo', full_name: 'Leo' },
            ],
            incoming_pending: [],
            outgoing_pending: [],
        };
        const { getByText, queryByText } = render(<FriendsScreen />);
        expect(getByText('Your friends')).toBeTruthy();
        expect(getByText('2')).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
    });
});

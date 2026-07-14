import React from 'react';
import { AccessibilityInfo } from 'react-native';
import { render, waitFor } from '@testing-library/react-native';

jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

const mockFriendsState = {
    data: { friends: [], incoming_pending: [], outgoing_pending: [] },
    loading: true,
    error: null as string | null,
    refresh: jest.fn(),
};

jest.mock('../hooks/useFriends', () => ({
    useFriends: () => mockFriendsState,
    searchUsersByPrefix: jest.fn().mockResolvedValue([]),
    sendFriendRequest: jest.fn(),
    respondToFriendRequest: jest.fn(),
    cancelFriendRequest: jest.fn(),
    removeFriend: jest.fn(),
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ username: 'testuser', nickname: null, user: { id: 'user-1' } }),
}));

jest.mock('../lib/referral', () => ({ shareInvite: jest.fn() }));
jest.mock('../lib/webConfirm', () => ({ confirmAction: jest.fn() }));
jest.mock('../lib/userDisplay', () => ({ resolveDisplayName: () => '' }));
jest.mock('../lib/avatarColor', () => ({ avatarColor: () => '#10B981' }));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
jest.mock('lucide-react-native', () => ({
    Check: () => null,
    ChevronDown: () => null,
    ChevronUp: () => null,
    Search: () => null,
    Share2: () => null,
    UserMinus: () => null,
    UserPlus: () => null,
    Users: () => null,
    X: () => null,
}));

import FriendsScreen from '../app/(tabs)/friends';

describe('FriendsScreen initial loading', () => {
    beforeEach(() => {
        mockFriendsState.loading = true;
        mockFriendsState.data = { friends: [], incoming_pending: [], outgoing_pending: [] };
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

/* eslint-disable import/first */
/**
 * The Home friend-request card (components/dashboard/FriendRequestHomeCard.tsx)
 * and the measurement that decides whether it stays.
 *
 * Pins: it shows only while a request waits and goes once answered; the
 * longest-waiting request goes first; an answer from Home is recorded with
 * source 'home_card' (the Friends screen's with 'friends_screen'); "shown" is
 * counted once per request, not per render; and the pending count's realtime
 * channel is per mount, because the tab bar, Profile and Home all hold one.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockRespond = jest.fn();
const mockRefreshFriends = jest.fn();
const mockRefreshCount = jest.fn();
const mockCardShown = jest.fn();
const mockResponded = jest.fn();
const mockRpc = jest.fn();
const mockChannel = jest.fn();
let mockCount = 0;
let mockIncoming: any[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        from: () => {
            const query: any = {
                select: () => query,
                eq: () => query,
                then: (resolve: (v: unknown) => unknown) => resolve({ count: 0, error: null }),
            };
            return query;
        },
        functions: { invoke: jest.fn().mockResolvedValue({}) },
        channel: (topic: string) => mockChannel(topic),
        removeChannel: jest.fn(),
    },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        friendRequestCardShown: (...args: unknown[]) => mockCardShown(...args),
        friendRequestResponded: (...args: unknown[]) => mockResponded(...args),
    },
}));
jest.mock('../hooks/usePendingFriendRequestCount', () => {
    const actual = jest.requireActual('../hooks/usePendingFriendRequestCount');
    return {
        ...actual,
        usePendingFriendRequestCount: () => ({ count: mockCount, refresh: mockRefreshCount }),
        realUsePendingFriendRequestCount: actual.usePendingFriendRequestCount,
    };
});
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (s: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), s),
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => { },
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));
jest.mock('../components/friends/FriendAvatar', () => ({ FriendAvatar: () => null }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-haptics', () => ({
    selectionAsync: jest.fn().mockResolvedValue(undefined),
    notificationAsync: jest.fn().mockResolvedValue(undefined),
    NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

import {
    FRIEND_REQUEST_CONFIRM_MS,
    FriendRequestHomeCard,
    oldestPendingRequest,
    resetFriendRequestCardShownForTests,
} from '../components/dashboard/FriendRequestHomeCard';
import * as friendsModule from '../hooks/useFriends';
import * as sharedOverview from '../hooks/useSharedFriendsOverview';

const HOUR = 3_600_000;
const request = (id: string, name: string, hoursAgo: number) => ({
    request_id: id,
    user_id: `user-${id}`,
    // Differs from the nickname, so the card leads with the nickname.
    username: `${name.toLowerCase()}_99`,
    full_name: `${name} Lastname`,
    nickname: name,
    avatar_url: null,
    created_at: new Date(Date.now() - hoursAgo * HOUR).toISOString(),
});

beforeEach(() => {
    jest.clearAllMocks();
    resetFriendRequestCardShownForTests();
    mockCount = 0;
    mockIncoming = [];
    jest.spyOn(sharedOverview, 'useSharedFriendsOverview').mockImplementation(() => ({
        data: { friends: [], incoming_pending: mockIncoming, outgoing_pending: [] },
        loading: false,
        error: null,
        loaded: true,
        refresh: mockRefreshFriends,
    }));
    jest.spyOn(friendsModule, 'respondToFriendRequest').mockImplementation(
        (...args: Parameters<typeof friendsModule.respondToFriendRequest>) => mockRespond(...args),
    );
});

afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
});

describe('FriendRequestHomeCard', () => {
    it('shows nothing when no request is waiting', () => {
        const { toJSON } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        expect(toJSON()).toBeNull();
        expect(mockCardShown).not.toHaveBeenCalled();
    });

    it('shows the request that has waited longest, with Accept and Ignore', () => {
        mockCount = 2;
        mockIncoming = [request('new', 'Sam', 1), request('old', 'Priya', 30)];
        const { getByText, queryByText } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        expect(getByText('Priya')).toBeTruthy();
        expect(queryByText('Sam')).toBeNull();
        expect(getByText('Wants to be friends')).toBeTruthy();
        expect(getByText('Accept')).toBeTruthy();
        expect(getByText('Ignore')).toBeTruthy();
    });

    it('counts a request as shown once, however often Home re-renders', () => {
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 5)];
        const { rerender, unmount } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        rerender(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        unmount();
        render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        expect(mockCardShown).toHaveBeenCalledTimes(1);
        expect(mockCardShown).toHaveBeenCalledWith({ request_id: 'r1', request_age_hours: 5 });
    });

    it('does not count the card as shown while Home is covered or unfocused', () => {
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 5)];
        const { rerender } = render(<FriendRequestHomeCard visible={false} count={mockCount} refreshCount={mockRefreshCount} />);
        expect(mockCardShown).not.toHaveBeenCalled();
        rerender(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        expect(mockCardShown).toHaveBeenCalledTimes(1);
    });

    it('accepts from Home, says so, then goes', async () => {
        jest.useFakeTimers();
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 2)];
        mockRespond.mockResolvedValue({ ok: true });
        const { getByText, queryByTestId, rerender } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        // Let the answer settle inside act: waiting on a timer raced slow
        // re-renders under a loaded test run and failed at random.
        await act(async () => { fireEvent.press(getByText('Accept')); });
        await waitFor(() => expect(getByText("You're now friends with Sam")).toBeTruthy());
        expect(mockRespond).toHaveBeenCalledWith('r1', true, {
            source: 'home_card',
            createdAt: mockIncoming[0].created_at,
        });
        expect(mockRefreshCount).toHaveBeenCalled();

        mockCount = 0;
        act(() => { jest.advanceTimersByTime(FRIEND_REQUEST_CONFIRM_MS); });
        rerender(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        expect(queryByTestId('home-friend-request-confirmation')).toBeNull();
        expect(queryByTestId('home-friend-request-card')).toBeNull();
    });

    it('ignores from Home and the card goes at once, before the refetch lands', async () => {
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 2)];
        mockRespond.mockResolvedValue({ ok: true });
        const { getByText, queryByTestId } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        // Let the answer settle inside act: waiting on a timer raced slow
        // re-renders under a loaded test run and failed at random.
        await act(async () => { fireEvent.press(getByText('Ignore')); });
        await waitFor(() => expect(queryByTestId('home-friend-request-card')).toBeNull(), { timeout: 3000 });
        expect(mockRespond).toHaveBeenCalledWith('r1', false, expect.objectContaining({ source: 'home_card' }));
        expect(queryByTestId('home-friend-request-confirmation')).toBeNull();
    });

    it('keeps the card and says so when answering fails', async () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => { });
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 2)];
        mockRespond.mockResolvedValue({ ok: false, code: 'network_error' });
        const { getByText, getByTestId } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        // Let the answer settle inside act: waiting on a timer raced slow
        // re-renders under a loaded test run and failed at random.
        await act(async () => { fireEvent.press(getByText('Accept')); });
        await waitFor(() => expect(alertSpy).toHaveBeenCalledWith('Action failed', 'Please try again.'));
        expect(getByTestId('home-friend-request-card')).toBeTruthy();
        // The badge count is refetched on failure too, not only on success.
        expect(mockRefreshCount).toHaveBeenCalled();
    });

    it('lets a request go quietly when the sender withdrew it', async () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => { });
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 2)];
        mockRespond.mockResolvedValue({ ok: false, code: 'not_found' });
        const { getByText, queryByTestId } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        // Let the answer settle inside act: waiting on a timer raced slow
        // re-renders under a loaded test run and failed at random.
        await act(async () => { fireEvent.press(getByText('Accept')); });
        await waitFor(() => expect(queryByTestId('home-friend-request-card')).toBeNull(), { timeout: 3000 });
        expect(alertSpy).not.toHaveBeenCalled();
        expect(mockRefreshCount).toHaveBeenCalled();
    });

    it('lets a request go quietly when it was already answered elsewhere', async () => {
        const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => { });
        mockCount = 1;
        mockIncoming = [request('r1', 'Sam', 2)];
        mockRespond.mockResolvedValue({ ok: false, code: 'not_pending' });
        const { getByText, queryByTestId } = render(<FriendRequestHomeCard visible count={mockCount} refreshCount={mockRefreshCount} />);
        // Let the answer settle inside act: waiting on a timer raced slow
        // re-renders under a loaded test run and failed at random.
        await act(async () => { fireEvent.press(getByText('Accept')); });
        await waitFor(() => expect(queryByTestId('home-friend-request-card')).toBeNull(), { timeout: 3000 });
        expect(alertSpy).not.toHaveBeenCalled();
        expect(queryByTestId('home-friend-request-confirmation')).toBeNull();
    });
});

describe('oldestPendingRequest', () => {
    it('skips answered requests', () => {
        const rows = [request('a', 'A', 10), request('b', 'B', 20)];
        expect(oldestPendingRequest(rows as any, new Set(['b']))?.request_id).toBe('a');
        expect(oldestPendingRequest(rows as any, new Set(['a', 'b']))).toBeNull();
    });
});

describe('respondToFriendRequest measurement', () => {
    beforeEach(() => {
        jest.restoreAllMocks();
    });

    it('records where a request was answered and how long it waited', async () => {
        mockRpc.mockResolvedValue({ data: { ok: true, result: 'accepted' }, error: null });
        const createdAt = new Date(Date.now() - 3 * HOUR).toISOString();
        await friendsModule.respondToFriendRequest('r1', true, { source: 'friends_screen', createdAt });
        expect(mockResponded).toHaveBeenCalledWith({
            request_id: 'r1',
            accepted: true,
            source: 'friends_screen',
            request_age_hours: 3,
        });
    });

    it('records nothing when the answer did not go through', async () => {
        mockRpc.mockResolvedValue({ data: { ok: false, code: 'not_pending' }, error: null });
        await friendsModule.respondToFriendRequest('r1', false, { source: 'home_card' });
        mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
        await friendsModule.respondToFriendRequest('r1', false, { source: 'home_card' });
        expect(mockResponded).not.toHaveBeenCalled();
    });

    it('gives a request age of null for a missing or bad date', () => {
        expect(friendsModule.friendRequestAgeHours(undefined)).toBeNull();
        expect(friendsModule.friendRequestAgeHours('not a date')).toBeNull();
        expect(friendsModule.friendRequestAgeHours('2026-09-28T10:00:00Z', Date.parse('2026-09-28T11:30:00Z'))).toBe(1.5);
    });
});

describe('pending friend request count', () => {
    it('opens its own realtime channel per mount', () => {
        const topics: string[] = [];
        mockChannel.mockImplementation((topic: string) => {
            topics.push(topic);
            const channel: any = { on: () => channel, subscribe: () => channel };
            return channel;
        });
        const { realUsePendingFriendRequestCount } = jest.requireMock('../hooks/usePendingFriendRequestCount');
        const Probe = () => { realUsePendingFriendRequestCount(); return null; };
        render(<><Probe /><Probe /><Probe /></>);
        expect(topics).toHaveLength(3);
        expect(new Set(topics).size).toBe(3);
    });

    it('badges Profile, not the hidden Friends tab, and counts on the Friends row', () => {
        const root = path.join(__dirname, '..');
        const layout = fs.readFileSync(path.join(root, 'app/(tabs)/_layout.tsx'), 'utf8');
        const screens = layout.split('<Tabs.Screen');
        const friends = screens.find((block) => block.includes('name="friends"')) ?? '';
        const profile = screens.find((block) => block.includes('name="profile"')) ?? '';
        expect(friends).toContain('href: null');
        expect(friends).not.toContain('pendingFriendRequests');
        expect(profile).toContain('tabBarBadge: pendingFriendRequests');

        const profileScreen = fs.readFileSync(path.join(root, 'app/(tabs)/profile.tsx'), 'utf8');
        expect(profileScreen).toContain('usePendingFriendRequestCount()');
        expect(profileScreen).toContain('profile-row-friends-pending');
    });
});

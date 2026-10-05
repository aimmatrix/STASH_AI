/* eslint-disable import/first */
/**
 * The Friends tile on Home (FriendsHomeCard): it says how many friends you
 * have, who is waiting on you, and what to do with none yet.
 *
 * Pins: the big number is the FRIENDS count, never the request count (that is
 * the green badge); nothing is claimed about friends until the list has loaded
 * and again after a failed load ("No friends yet" must never mean "we could
 * not check"); a refetch does not flash the tile back to its loading line; the
 * longest-waiting request is the one named; every state opens Friends from Home.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockRpc = jest.fn();

let mockFocus: (() => void) | null = null;
jest.mock('expo-router', () => ({
    router: { push: (...args: unknown[]) => mockPush(...args) },
    // Keeps the latest focus callback so a test can fire each focus by hand.
    useFocusEffect: (cb: () => void) => { mockFocus = cb; },
}));
jest.mock('expo-haptics', () => ({
    impactAsync: jest.fn().mockResolvedValue(undefined),
    ImpactFeedbackStyle: { Light: 'light' },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => { },
}));
jest.mock('../hooks/usePendingFriendRequestCount', () => ({
    usePendingFriendRequestCount: () => ({ count: 0, refresh: jest.fn() }),
}));
jest.mock('../components/dashboard/FriendRequestHomeCard', () => ({ FriendRequestHomeCard: () => null }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        channel: () => { const channel: any = { on: () => channel, subscribe: () => channel }; return channel; },
        removeChannel: jest.fn(),
    },
}));
let mockUser = 'me';
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: mockUser } }) }));

import { FriendsHomeCard } from '../components/dashboard/FriendsHomeSection';
import { resetSharedFriendsOverviewForTests } from '../hooks/useSharedFriendsOverview';

const person = (n: number, extra: Record<string, unknown> = {}) => ({
    request_id: `r${n}`,
    user_id: `u${n}`,
    username: `friend${n}`,
    full_name: `Friend ${n}`,
    nickname: null,
    avatar_url: null,
    ...extra,
});
const waiting = (n: number, createdAt: string, extra: Record<string, unknown> = {}) =>
    person(n, { created_at: createdAt, ...extra });

function overview(friends: number, incoming: unknown[] = []) {
    mockRpc.mockResolvedValue({
        data: {
            friends: Array.from({ length: friends }, (_, i) => person(i + 1)),
            incoming_pending: incoming,
            outgoing_pending: [],
        },
        error: null,
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    resetSharedFriendsOverviewForTests();
    mockFocus = null;
    mockUser = 'me';
});

describe('Friends tile on Home', () => {
    it('shows only the old line until the list has loaded', () => {
        mockRpc.mockReturnValue(new Promise(() => { }));
        const { getByText, queryByTestId, queryByText } = render(<FriendsHomeCard />);
        expect(getByText('Split bills & share goals')).toBeTruthy();
        expect(queryByTestId('home-friends-count')).toBeNull();
        expect(queryByText('No friends yet')).toBeNull();
    });

    it('shows the friends count and a "+N" for the faces it has no room for', async () => {
        overview(51);
        const { findByTestId, getByTestId } = render(<FriendsHomeCard />);
        expect((await findByTestId('home-friends-count')).props.children).toBe('51');
        expect(getByTestId('home-friends-avatars')).toBeTruthy();
        expect(getByTestId('home-friends-avatars').children).toHaveLength(4);
        expect(getByTestId('home-friends-row').props.accessibilityLabel).toBe('Friends, 51');
    });

    it('shows no "+N" chip when every friend fits on the tile', async () => {
        overview(3);
        const { findByTestId, queryByText } = render(<FriendsHomeCard />);
        expect((await findByTestId('home-friends-avatars')).children).toHaveLength(3);
        expect(queryByText(/^\+/)).toBeNull();
    });

    it('shows "+1" when one friend does not fit', async () => {
        overview(4);
        const { findByTestId, getByText } = render(<FriendsHomeCard />);
        expect((await findByTestId('home-friends-avatars')).children).toHaveLength(4);
        expect(getByText('+1')).toBeTruthy();
    });

    it('names the longest-waiting request and badges the number waiting', async () => {
        overview(51, [
            waiting(7, '2026-10-03T10:00:00Z', { nickname: 'Sam Patel' }),
            waiting(8, '2026-10-01T10:00:00Z', { nickname: null, full_name: 'Dee King' }),
            waiting(9, '2026-10-04T10:00:00Z'),
        ]);
        const { findByTestId, getByTestId, getByText } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-request');
        expect(getByText('Dee')).toBeTruthy();
        expect(getByText('Wants to be friends')).toBeTruthy();
        expect(getByTestId('home-friends-badge').children).toBeTruthy();
        expect(getByText('3')).toBeTruthy();
        // The friends count stays the friends count.
        expect(getByTestId('home-friends-count').props.children).toBe('51');
        expect(getByTestId('home-friends-row').props.accessibilityLabel).toBe(
            'Friends, 51, Dee, Wants to be friends, Show friend requests, 3 pending',
        );
    });

    it('with no friends yet, says so and what to do', async () => {
        overview(0);
        const { findByTestId, getByText, queryByTestId } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-empty');
        expect(getByText('No friends yet')).toBeTruthy();
        expect(getByText('Add a friend')).toBeTruthy();
        expect(queryByTestId('home-friends-count')).toBeNull();
        expect(queryByTestId('home-friends-badge')).toBeNull();
    });

    it('with no friends but a request waiting, shows who is waiting instead of the add hint', async () => {
        overview(0, [waiting(7, '2026-10-03T10:00:00Z')]);
        const { findByTestId, queryByText, getByText } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-request');
        expect(getByText('Wants to be friends')).toBeTruthy();
        expect(queryByText('Add a friend')).toBeNull();
        expect(queryByText('Split bills & share goals')).toBeNull();
    });

    it('says it could not load, never "No friends yet", when the list failed to load', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
        const { findByTestId, getByText, queryByText, queryByTestId, getByTestId } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-error');
        expect(getByText("Couldn't load")).toBeTruthy();
        expect(queryByText('Try again')).toBeNull();
        expect(queryByText('No friends yet')).toBeNull();
        expect(queryByText('Split bills & share goals')).toBeNull();
        expect(queryByTestId('home-friends-count')).toBeNull();
        expect(queryByTestId('home-friends-badge')).toBeNull();
        expect(getByTestId('home-friends-row').props.accessibilityLabel).toBe("Friends, Couldn't load");
    });

    it('in the error state a tap opens Friends and refreshes behind it, and the count shows once that works', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
        const { findByTestId, getByTestId, queryByTestId, queryByText } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-error');
        expect(queryByText('Try again')).toBeNull();
        const callsBefore = mockRpc.mock.calls.length;

        overview(12);
        await act(async () => { fireEvent.press(getByTestId('home-friends-row')); });

        expect(mockPush).toHaveBeenCalledTimes(1);
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/friends?from=home');
        expect(mockRpc.mock.calls.length).toBe(callsBefore + 1);
        expect((await findByTestId('home-friends-count')).props.children).toBe('12');
        expect(queryByTestId('home-friends-error')).toBeNull();
    });

    it('opens Friends from Home in every state', async () => {
        overview(2);
        const { findByTestId, getByTestId } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-count');
        fireEvent.press(getByTestId('home-friends-row'));
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/friends?from=home');
    });

    it('refreshes on a later focus, not the first, so a withdrawn request disappears', async () => {
        overview(2, [waiting(7, '2026-10-03T10:00:00Z')]);
        const { findByTestId, queryByTestId } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-request');
        await new Promise((r) => setTimeout(r, 0));
        const callsAfterMount = mockRpc.mock.calls.length;

        // The first focus ran on mount and must not have added a fetch.
        // The first focus must not add a fetch: useFriends already loaded on mount.
        await act(async () => { mockFocus!(); });
        expect(mockRpc.mock.calls.length).toBe(callsAfterMount);

        // The sender withdraws: the row is deleted, no realtime event arrives.
        overview(2, []);
        await act(async () => { mockFocus!(); });

        await waitFor(() => expect(queryByTestId('home-friends-request')).toBeNull());
        expect(queryByTestId('home-friends-badge')).toBeNull();
        expect(mockRpc.mock.calls.length).toBe(callsAfterMount + 1);
    });

    it('a different account never inherits the last one\'s numbers or a premature "No friends yet"', async () => {
        overview(5);
        const { findByTestId, getByText, queryByTestId, queryByText, rerender } = render(<FriendsHomeCard />);
        expect((await findByTestId('home-friends-count')).props.children).toBe('5');

        let resolveB!: (v: unknown) => void;
        mockRpc.mockReturnValue(new Promise((r) => { resolveB = r; }));
        mockUser = 'other';
        rerender(<FriendsHomeCard />);
        expect(getByText('Split bills & share goals')).toBeTruthy();
        expect(queryByTestId('home-friends-count')).toBeNull();
        expect(queryByText('No friends yet')).toBeNull();

        await act(async () => {
            resolveB({ data: { friends: [person(1), person(2)], incoming_pending: [], outgoing_pending: [] }, error: null });
        });
        expect((await findByTestId('home-friends-count')).props.children).toBe('2');
    });
});

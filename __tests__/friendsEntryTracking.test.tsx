/* eslint-disable import/first */
/**
 * Friends on Home and the measurement around it (lib/friendsTracking.ts):
 * where people open Friends from, where they add friends, and where they use
 * them. The weekly Monday report and the 2 Nov review read these events, so a
 * new way into Friends that forgets to say where it came from is a hole in the
 * numbers: the guard at the bottom fails the build instead.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockTrackOpened = jest.fn();
const mockFriendsUsed = jest.fn();
const mockTrackSent = jest.fn();
const mockRpc = jest.fn();
const mockCardProps = jest.fn();
let mockCount = 0;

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
    usePendingFriendRequestCount: () => ({ count: mockCount, refresh: jest.fn() }),
}));
jest.mock('../components/dashboard/FriendRequestHomeCard', () => ({
    FriendRequestHomeCard: (props: unknown) => { mockCardProps(props); return null; },
}));
jest.mock('../lib/friendsTracking', () => ({
    ...jest.requireActual('../lib/friendsTracking'),
    trackFriendsOpened: (...args: unknown[]) => mockTrackOpened(...args),
    trackFriendRequestSent: (...args: unknown[]) => mockTrackSent(...args),
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { friendsUsed: (...args: unknown[]) => mockFriendsUsed(...args) },
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...args: unknown[]) => mockRpc(...args),
        functions: { invoke: jest.fn().mockResolvedValue({}) },
        // The Home tile loads the friends list, which listens for changes.
        channel: () => { const channel: any = { on: () => channel, subscribe: () => channel }; return channel; },
        removeChannel: jest.fn(),
    },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));
jest.mock('../lib/userDisplay', () => ({ resolveDisplayName: (f: any) => f?.full_name ?? '' }));
jest.mock('../components/ProBadge', () => ({ ProBadge: () => null }));
jest.mock('../components/VerifiedBadge', () => ({ VerifiedBadge: () => null }));

import { FriendsHomeCard, FriendsHomeSection } from '../components/dashboard/FriendsHomeSection';
import * as friendsHooks from '../hooks/useFriends';
import { resetSharedFriendsOverviewForTests } from '../hooks/useSharedFriendsOverview';
import { FRIENDS_OPEN_SOURCES, friendsRoute, friendsUseArea, parseFriendsOpenSource } from '../lib/friendsTracking';

const { trackFriendsUsed } = jest.requireActual('../lib/friendsTracking') as typeof import('../lib/friendsTracking');

beforeEach(() => {
    jest.clearAllMocks();
    resetSharedFriendsOverviewForTests();
    mockCount = 0;
    mockFocus = null;
});

describe('Friends on Home', () => {
    it('is always there, and opens Friends saying it came from Home', async () => {
        mockRpc.mockResolvedValue({ data: { friends: [], incoming_pending: [], outgoing_pending: [] }, error: null });
        const { getByTestId, getByText, findByTestId } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-empty');
        expect(getByText('Friends')).toBeTruthy();
        fireEvent.press(getByTestId('home-friends-row'));
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/friends?from=home');
    });

    it('leaves the waiting count to the request card, which gets the same number', () => {
        const refresh = jest.fn();
        jest.spyOn(require('../hooks/usePendingFriendRequestCount'), 'usePendingFriendRequestCount')
            .mockReturnValue({ count: 2, refresh });
        const { queryByText } = render(<FriendsHomeSection visible={false} />);
        // "Friends 2" would read as "you have 2 friends".
        expect(queryByText('2')).toBeNull();
        expect(mockCardProps).toHaveBeenLastCalledWith({ visible: false, count: 2, refreshCount: refresh });
    });
});

const person = (n: number, extra: Record<string, unknown> = {}) => ({
    request_id: `r${n}`, user_id: `u${n}`, username: `friend${n}`, full_name: `Friend ${n}`, nickname: null, avatar_url: null, ...extra,
});
const overview = (friends: number, incoming: unknown[] = []) => ({
    data: {
        friends: Array.from({ length: friends }, (_, i) => person(i + 1)),
        incoming_pending: incoming,
        outgoing_pending: [],
    },
    error: null,
});
const waiting = (n: number, createdAt: string) => person(n, { created_at: createdAt });

describe('Friends tile on Home: what it says', () => {
    it('says how many friends you have as a number, and opens Friends from Home', async () => {
        mockRpc.mockResolvedValue(overview(3));
        const { findByTestId, getByTestId } = render(<FriendsHomeCard />);
        expect((await findByTestId('home-friends-count')).props.children).toBe('3');
        expect(getByTestId('home-friends-row').props.accessibilityLabel).toBe('Friends, 3');
        fireEvent.press(getByTestId('home-friends-row'));
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/friends?from=home');
    });

    it('shows one friend as "1", never a plural word', async () => {
        mockRpc.mockResolvedValue(overview(1));
        const { findByTestId, getByTestId, queryByText } = render(<FriendsHomeCard />);
        expect((await findByTestId('home-friends-count')).props.children).toBe('1');
        expect(getByTestId('home-friends-row').props.accessibilityLabel).toBe('Friends, 1');
        expect(queryByText(/friends?$/)).toBeNull();
    });

    it('re-reads friends on a later focus (a removed friend or withdrawn request is a DELETE, no realtime), not the first', async () => {
        mockRpc.mockResolvedValue(overview(3, [waiting(7, '2026-10-03T10:00:00Z')]));
        const { findByTestId, getByTestId, queryByTestId } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-request');
        expect(getByTestId('home-friends-count').props.children).toBe('3');
        expect(mockRpc).toHaveBeenCalledTimes(1);

        // Home first takes focus: the mount fetch is enough.
        await act(async () => { mockFocus!(); });
        expect(mockRpc).toHaveBeenCalledTimes(1);

        // Then a friend is removed and the request withdrawn; Home refocuses.
        mockRpc.mockResolvedValue(overview(2));
        await act(async () => { mockFocus!(); });
        expect(mockRpc).toHaveBeenCalledTimes(2);
        await findByTestId('home-friends-avatars');
        expect(getByTestId('home-friends-count').props.children).toBe('2');
        expect(queryByTestId('home-friends-request')).toBeNull();
        expect(queryByTestId('home-friends-badge')).toBeNull();
    });

    it('keeps the old line, and never says "No friends yet", while loading', () => {
        mockRpc.mockReturnValue(new Promise(() => { }));
        const { getByText, queryByText, queryByTestId } = render(<FriendsHomeCard />);
        expect(getByText('Split bills & share goals')).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
        expect(queryByTestId('home-friends-count')).toBeNull();
    });

    it('says it could not load after a failed load, still opens Friends, and never reads as "No friends yet"', async () => {
        mockRpc.mockResolvedValue({ data: null, error: { message: 'offline' } });
        const { findByTestId, getByTestId, getByText, queryByText } = render(<FriendsHomeCard />);
        await findByTestId('home-friends-error');
        expect(getByText("Couldn't load")).toBeTruthy();
        expect(queryByText('No friends yet')).toBeNull();
        expect(queryByText('Split bills & share goals')).toBeNull();
        // The tap also refreshes behind the navigation, so let that settle.
        await act(async () => { fireEvent.press(getByTestId('home-friends-row')); });
        expect(mockPush).toHaveBeenCalledWith('/(tabs)/friends?from=home');
        expect(mockRpc).toHaveBeenCalledTimes(2);
    });

    it('with none yet, says so; with a request waiting, shows a green count badge and who is waiting, only then', async () => {
        mockRpc.mockResolvedValue(overview(0));
        const none = render(<FriendsHomeCard />);
        await none.findByTestId('home-friends-empty');
        expect(none.getByText('No friends yet')).toBeTruthy();
        expect(none.queryByTestId('home-friends-badge')).toBeNull();
        expect(none.queryByTestId('home-friends-request')).toBeNull();
        none.unmount();

        resetSharedFriendsOverviewForTests();
        mockRpc.mockResolvedValue(overview(2, [waiting(7, '2026-10-03T10:00:00Z')]));
        const one = render(<FriendsHomeCard />);
        await one.findByTestId('home-friends-request');
        expect(one.getByTestId('home-friends-badge')).toBeTruthy();
        expect(one.getByText('Friend')).toBeTruthy();
        expect(one.getByText('Wants to be friends')).toBeTruthy();
        expect(one.getByTestId('home-friends-row').props.accessibilityLabel)
            .toBe('Friends, 2, Friend, Wants to be friends');
        one.unmount();

        resetSharedFriendsOverviewForTests();
        mockRpc.mockResolvedValue(overview(2, [1, 2, 3, 4].map((n) => waiting(n, `2026-10-0${n}T10:00:00Z`))));
        const many = render(<FriendsHomeCard />);
        await many.findByTestId('home-friends-request');
        expect(many.getByText('4')).toBeTruthy();
        // The friends count stays the friends count.
        expect(many.getByTestId('home-friends-count').props.children).toBe('2');
    });
});

describe('where friends get used', () => {
    it('records a save or send with how many friends were in it', () => {
        trackFriendsUsed('split_bill_scan', 2);
        expect(mockFriendsUsed).toHaveBeenCalledWith({ area: 'split_bill', screen: 'split_bill_scan', friends: 2 });
    });

    it('records nothing when no friend was involved', () => {
        trackFriendsUsed('split_bill_create', 0);
        expect(mockFriendsUsed).not.toHaveBeenCalled();
    });

    it('groups every screen into split bill, goals, challenges or family', () => {
        expect(friendsUseArea('split_bill_iou')).toBe('split_bill');
        expect(friendsUseArea('goal_share')).toBe('goals');
        expect(friendsUseArea('goal_create')).toBe('goals');
        expect(friendsUseArea('challenge_invite')).toBe('challenges');
        expect(friendsUseArea('family_add')).toBe('family');
    });

    it('is recorded where things are saved or sent, not on picker taps', () => {
        const root = path.join(__dirname, '..');
        const commits: [string, string][] = [
            ['app/split-bill/create.tsx', "trackFriendsUsed('split_bill_create'"],
            ['app/split-bill/edit/[id].tsx', "trackFriendsUsed('split_bill_edit'"],
            ['app/split-bill/iou.tsx', "trackFriendsUsed('split_bill_iou'"],
            ['app/split-bill/scan.tsx', "trackFriendsUsed('split_bill_scan'"],
            ['components/GoalBottomSheet.tsx', "trackFriendsUsed('goal_create'"],
            ['components/InviteFriendsToGoalSheet.tsx', "trackFriendsUsed('goal_invite'"],
            ['components/friends/ShareGoalSheet.tsx', "trackFriendsUsed('goal_share'"],
            ['app/challenges/new.tsx', "trackFriendsUsed('challenge_create'"],
            ['components/InviteFriendsToChallengeSheet.tsx', "trackFriendsUsed('challenge_invite'"],
            ['components/friends/AddFamilySheet.tsx', "trackFriendsUsed('family_add'"],
        ];
        for (const [file, call] of commits) {
            expect([file, fs.readFileSync(path.join(root, file), 'utf8').includes(call)]).toEqual([file, true]);
        }
        expect(fs.readFileSync(path.join(root, 'components/FriendPicker.tsx'), 'utf8')).not.toContain('trackFriends');
    });
});

describe('where friends get added', () => {
    it('records where a request was sent from, only when it went through', async () => {
        mockRpc.mockResolvedValueOnce({ data: { ok: true, request_id: 'r9', result: 'sent' }, error: null });
        await friendsHooks.sendFriendRequest('sam', { source: 'goal_chat' });
        expect(mockTrackSent).toHaveBeenCalledWith('goal_chat', 'sent');

        mockTrackSent.mockClear();
        mockRpc.mockResolvedValueOnce({ data: { ok: true, request_id: 'r8', result: 'accepted_reciprocal' }, error: null });
        await friendsHooks.sendFriendRequest('jo', { source: 'shared_link' });
        expect(mockTrackSent).toHaveBeenCalledWith('shared_link', 'accepted_reciprocal');

        mockTrackSent.mockClear();
        mockRpc.mockResolvedValueOnce({ data: { ok: false, code: 'not_found' }, error: null });
        await friendsHooks.sendFriendRequest('nobody', { source: 'friends_search' });
        expect(mockTrackSent).not.toHaveBeenCalled();
    });
});

describe('where Friends is opened from', () => {
    it('reads only known sources from the route', () => {
        expect(parseFriendsOpenSource('home')).toBe('home');
        expect(parseFriendsOpenSource(['push'])).toBe('push');
        expect(parseFriendsOpenSource('elsewhere')).toBeNull();
        expect(parseFriendsOpenSource(undefined)).toBeNull();
        expect(friendsRoute('profile')).toBe('/(tabs)/friends?from=profile');
    });

    it('every way into Friends says where it came from, with a source we record', () => {
        const root = path.join(__dirname, '..');
        const walk = (dir: string): string[] =>
            fs.existsSync(dir)
                ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
                    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])
                : [];
        const files = ['app', 'components', 'hooks', 'lib', 'context', 'constants', 'utils']
            .flatMap((d) => walk(path.join(root, d)))
            .filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('friendsTracking.ts'));
        const problems: string[] = [];
        for (const file of files) {
            const lines = fs.readFileSync(file, 'utf8').split('\n');
            lines.forEach((text, i) => {
                const trimmed = text.trim();
                if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('{/*')) return;
                // A route string into Friends: '/(tabs)/friends' or '/friends',
                // with or without a query.
                for (const m of text.matchAll(/['"`](?:\/\(tabs\))?\/friends(\?[^'"`]*)?['"`]/g)) {
                    const from = /[?&]from=([a-z_]+)/.exec(m[1] ?? '')?.[1];
                    if (!from || !(FRIENDS_OPEN_SOURCES as readonly string[]).includes(from)) {
                        problems.push(`${path.relative(root, file)}:${i + 1} ${m[0]}`);
                    }
                }
            });
        }
        expect(problems).toEqual([]);
    });

    it('sends people who came from a friend-request email to Friends, where the request is', () => {
        const src = fs.readFileSync(path.join(__dirname, '../app/add-friend/index.tsx'), 'utf8');
        expect(src).toContain("if (from === 'email') router.replace(friendsRoute('email')");
    });
});

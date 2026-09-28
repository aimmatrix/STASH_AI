// lib/friendsTracking.ts
//
// Where people reach Friends, where they add friends, and where they use them.
// Friends left the tab bar on 2026-09-28 and got a permanent row on Home;
// these events are how we tell whether that row (and Friends at all) earns
// its place:
//
//   friends_opened        { source }                    how they reached the Friends screen
//   friend_request_sent   { source, result }            where a friend was added
//   friends_used          { area, screen, friends }     a bill, goal, challenge or family
//                                                        link actually saved or sent with
//                                                        friends in it (not picker taps)
//
// Read by the weekly Monday report (scheduled task friends-weekly-report), the
// PostHog dashboard 981044, and the 2 Nov keep-or-remove review
// (friend-request-home-card-review), which carries the row's decision rule.
//
// Lazy require, not a static import: lib/analytics pulls in
// posthog-react-native, and the friends screens and sheets are imported by
// tests that keep native modules out. Analytics must never break a friends
// action, so every call is best-effort.

export type FriendsOpenSource = 'home' | 'profile' | 'push' | 'tour' | 'shared_link' | 'email';
export type FriendRequestSendSource = 'friends_search' | 'shared_link' | 'goal_chat';
export type FriendsUseArea = 'split_bill' | 'goals' | 'challenges' | 'family';
export type FriendsUseScreen =
    | 'split_bill_create'
    | 'split_bill_edit'
    | 'split_bill_iou'
    | 'split_bill_scan'
    | 'goal_create'
    | 'goal_invite'
    | 'goal_share'
    | 'challenge_create'
    | 'challenge_invite'
    | 'family_add';

const AREA_BY_SCREEN: Record<FriendsUseScreen, FriendsUseArea> = {
    split_bill_create: 'split_bill',
    split_bill_edit: 'split_bill',
    split_bill_iou: 'split_bill',
    split_bill_scan: 'split_bill',
    goal_create: 'goals',
    goal_invite: 'goals',
    goal_share: 'goals',
    challenge_create: 'challenges',
    challenge_invite: 'challenges',
    family_add: 'family',
};

export const FRIENDS_OPEN_SOURCES: readonly FriendsOpenSource[] = ['home', 'profile', 'push', 'tour', 'shared_link', 'email'];

/** The `from` route param, narrowed; anything unknown is not recorded. */
export function parseFriendsOpenSource(value: unknown): FriendsOpenSource | null {
    const raw = Array.isArray(value) ? value[0] : value;
    return (FRIENDS_OPEN_SOURCES as readonly unknown[]).includes(raw) ? (raw as FriendsOpenSource) : null;
}

/** The Friends screen route, tagged with where the tap came from. */
export function friendsRoute(source: FriendsOpenSource): string {
    return `/(tabs)/friends?from=${source}`;
}

export function friendsUseArea(screen: FriendsUseScreen): FriendsUseArea {
    return AREA_BY_SCREEN[screen];
}

function withAnalytics(fn: (analytics: typeof import('./analytics').Analytics) => void): void {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { Analytics } = require('./analytics') as typeof import('./analytics');
        fn(Analytics);
    } catch {
        // best-effort
    }
}

export function trackFriendsOpened(source: FriendsOpenSource): void {
    withAnalytics((a) => a.friendsOpened({ source }));
}

export function trackFriendRequestSent(source: FriendRequestSendSource, result: 'sent' | 'accepted_reciprocal'): void {
    withAnalytics((a) => a.friendRequestSent({ source, result }));
}

/** A save or send that involved `friends` friends; nothing when there were none. */
export function trackFriendsUsed(screen: FriendsUseScreen, friends: number): void {
    if (!(friends > 0)) return;
    withAnalytics((a) => a.friendsUsed({ area: friendsUseArea(screen), screen, friends }));
}

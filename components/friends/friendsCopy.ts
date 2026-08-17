/**
 * components/friends/friendsCopy.ts
 *
 * Every user-facing string on the Friends surface, in one place.
 *
 * Why this exists: the app translates <Text> children by matching the exact
 * English source string, so a template literal like `Request sent to ${name}`
 * can never match a key and ships untranslated. The repo's convention is to
 * keep the whole sentence as one translatable key containing a {token}, run it
 * through translateUiString(), then substitute — which also keeps word order
 * correct in languages that don't put the name last.
 *
 * Consequence: every literal below must exist verbatim in
 * constants/i18n/supplementalStrings.ts (or dialogStrings.ts for Alerts) for
 * all seven non-English languages, with the {tokens} preserved.
 */

import { useMemo, useSyncExternalStore } from 'react';
import {
    getActiveTranslationLanguage,
    subscribeActiveLanguage,
    translateUiString,
} from '../../lib/i18n/translationStore';

/**
 * Translate a source string, then substitute {token} placeholders.
 * Mirrors fillTemplate in lib/moneyMetricInsight.ts — note the keys include
 * their braces.
 */
export function fill(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [token, value]) => acc.split(token).join(value),
        translateUiString(template),
    );
}

const t = translateUiString;

export function friendsScreenCopy() {
    return {
        searchPlaceholder: t('Search username or nickname'),
        searchAccessibilityLabel: t('Search by username or nickname'),
        clearSearch: t('Clear search'),
        searching: t('Searching…'),
        results: t('Results'),

        noMatchTitle: (query: string) => fill('No one found for “{query}”', { '{query}': query }),
        noMatchBody: t('Double-check the spelling, or invite them to STASH AI to save together.'),
        sendInvite: t('Send an invite'),

        searchFailedTitle: t("Search didn't go through"),
        searchFailedBody: t('Something interrupted the connection.'),
        tryAgain: t('Try again'),

        offlineTitle: t("You're offline"),
        offlineBody: t('Your friends list will refresh as soon as you’re back online.'),
        retry: t('Retry'),

        emptyTitle: t('No friends yet'),
        emptyBody: t('Add your first friend to share goals and split bills side by side.'),
        inviteFriend: t('Invite a friend'),
        inviteFriendAccessibility: t('Invite a friend to Stash AI'),

        yourFriends: t('Your friends'),

        // Group challenges entry row. Lives here rather than reading a
        // constants/i18n/strings.ts key through useTranslation() because that
        // hook pulls LanguageContext → lib/analytics → expo-modules-core into
        // this screen's module graph, which is exactly the load crash
        // __tests__/friendsLoading.test.tsx exists to keep out.
        groupChallenges: t('Group challenges'),
        groupChallengesDesc: t('No-spend weekends, daily caps, make-it-last races'),
        moreOptionsFor: (username: string) =>
            fill('More options for {username}', { '{username}': username }),

        // Context line. No plural engine in this app — two keys plus a ternary
        // is the established pattern.
        sharedGoals: (n: number) =>
            n === 1
                ? fill('{n} shared goal', { '{n}': String(n) })
                : fill('{n} shared goals', { '{n}': String(n) }),

        // Toasts.
        requestSentTo: (username: string) =>
            fill('Request sent to @{username}', { '{username}': username }),
        nowFriendsWith: (name: string) =>
            fill("You're now friends with {name}", { '{name}': name }),
        reciprocalFriends: t("They had already requested you — now you're friends."),
        requestDeclined: t('Request declined'),
        requestCanceled: t('Request canceled'),
        removedFriend: (name: string) => fill('Removed {name}', { '{name}': name }),
        couldNotCancel: t('Could not cancel that request.'),
        couldNotRemove: t('Could not remove that friend.'),
    };
}

export function friendsRequestsCopy() {
    return {
        title: t('Requests'),
        summaryNone: t('None'),
        summary: (incoming: number, outgoing: number) =>
            fill('{in} in · {out} out', { '{in}': String(incoming), '{out}': String(outgoing) }),
        sentByYou: t('Sent by you'),
        accept: t('Accept'),
        decline: t('Decline'),
        pending: t('Pending'),
        inlineEmpty: t('No pending requests. New ones show up here.'),
        requestedAgo: (ago: string) => fill('Requested {ago} ago', { '{ago}': ago }),
        toggleAccessibilityLabel: (open: boolean, incoming: number) =>
            incoming > 0
                ? fill(
                    open ? 'Hide friend requests, {n} pending' : 'Show friend requests, {n} pending',
                    { '{n}': String(incoming) },
                )
                : t(open ? 'Hide friend requests' : 'Show friend requests'),
        acceptAccessibilityLabel: (username: string) =>
            fill('Accept request from {username}', { '{username}': username }),
        declineAccessibilityLabel: (username: string) =>
            fill('Decline request from {username}', { '{username}': username }),
        cancelAccessibilityLabel: (username: string) =>
            fill('Cancel request to {username}', { '{username}': username }),
    };
}

export function friendsSearchCopy() {
    return {
        add: t('Add'),
        sent: t('Sent'),
        friends: t('Friends'),
        requestedYou: t('Requested you'),
        addAccessibilityLabel: (username: string) =>
            fill('Send friend request to {username}', { '{username}': username }),
    };
}

export function friendsActionCopy() {
    return {
        shareGoal: t('Share a goal'),
        splitBill: t('Split a bill'),
        addFamily: t('Add as family'),
        removeFriend: t('Remove friend'),
    };
}

/** Add-as-family sheet (components/friends/AddFamilySheet.tsx). */
export function friendsAddFamilyCopy() {
    return {
        title: (name: string) => fill('Add {name} as family', { '{name}': name }),
        subtitle: t('Family can set up chores, send money, and share spending summaries.'),
        relationshipLabel: t('They are my…'),
        relationships: {
            parent: t('Parent'),
            guardian: t('Guardian'),
            grandparent: t('Grandparent'),
            child: t('Child'),
            sibling: t('Sibling'),
            partner: t('Partner'),
            other: t('Other'),
        },
        moneyRoleLabel: t('Who looks after the money?'),
        moneyRoleThem: t('They do'),
        moneyRoleMe: t('I do'),
        consentSwitch: t('They can set spending limits for me'),
        consentHint: t("They'd see weekly totals and categories — never individual transactions."),
        requestSwitch: t('Ask to set spending limits for them'),
        requestHint: t('They choose whether to share their spending summary with you.'),
        send: t('Send family request'),
        sent: (name: string) => fill('Family request sent to {name}', { '{name}': name }),
        // Error toasts — worded for THIS flow, not the friend-request one.
        alreadyLinked: t('You are already family.'),
        alreadyPending: t('There is already a pending family request between you.'),
        notFriends: t('You can only add friends as family.'),
        memberLimit: t('That family already has 2 members linked.'),
        needsUpdate: t('Family requests need an app update.'),
        failed: t('Could not send the family request.'),
    };
}

export function friendsShareGoalCopy() {
    return {
        title: (name: string) => fill('Share a goal with {name}', { '{name}': name }),
        subtitle: t('Pick a goal to invite them to.'),
        emptyTitle: t('No goals to share'),
        emptyBody: t('Create a goal first, then invite friends to save towards it together.'),
        alreadyIn: t('Already in'),
        invited: (goalName: string) => fill('Invited to {goal}', { '{goal}': goalName }),
        failed: t('Could not send that invite.'),
    };
}

export function friendsRemoveDialogCopy(name: string) {
    return {
        title: fill('Remove {name}?', { '{name}': name }),
        body: t("You'll no longer share goals or split bills together. This can't be undone."),
        cancel: t('Cancel'),
        confirm: t('Remove'),
    };
}

/**
 * All Friends copy, rebuilt only when the active language changes.
 *
 * Memoising on the language keeps the objects referentially stable between
 * renders — which matters because renderItem closes over them, and a fresh
 * identity every render would defeat the friend list's memoised rows.
 */
export function useFriendsCopy() {
    const language = useSyncExternalStore(
        subscribeActiveLanguage,
        getActiveTranslationLanguage,
        getActiveTranslationLanguage,
    );

    return useMemo(
        () => ({
            screen: friendsScreenCopy(),
            requests: friendsRequestsCopy(),
            search: friendsSearchCopy(),
            actions: friendsActionCopy(),
            addFamily: friendsAddFamilyCopy(),
            shareGoal: friendsShareGoalCopy(),
            alerts: friendsAlertCopy(),
        }),
        // Language is the only input; every builder reads the same table.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [language],
    );
}

/** Alert copy — these live in constants/i18n/dialogStrings.ts. */
export function friendsAlertCopy() {
    return {
        friendRequestTitle: t('Friend request'),
        actionFailedTitle: t('Action failed'),
        pleaseTryAgain: t('Please try again.'),
        alreadyFriends: t('You are already friends.'),
        alreadyPending: t('A request is already pending.'),
        notFound: t('No user with that username.'),
        self: t("You can't add yourself."),
        couldNotSend: t('Could not send the request.'),
        cancelRequestTitle: t('Cancel friend request'),
        cancelRequestBody: (username: string) =>
            fill('Cancel the request to @{username}?', { '{username}': username }),
        keep: t('Keep'),
        cancelRequest: t('Cancel request'),
    };
}

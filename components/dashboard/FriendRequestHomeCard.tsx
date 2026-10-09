/**
 * components/dashboard/FriendRequestHomeCard.tsx
 *
 * A friend request waiting on you, answered on Home: who it is, Accept,
 * Ignore. It shows only while a request is pending and goes once it is
 * answered. It sits under the always-on Friends row (FriendsHomeSection),
 * which owns the pending count.
 *
 * On trial. `friend_request_card_shown` and `friend_request_responded` with
 * source 'home_card' say whether it earns its place, against the rule in
 * scripts/metrics/friend_request_home_card.sql. Removing it is this file and
 * its one use in FriendsHomeSection.tsx.
 *
 * The card body is the Friends screen's own RequestCard on the dashboard's
 * surface, so a request looks and reads the same in both places, and every
 * string on it is already translated.
 */

import * as Haptics from 'expo-haptics';
import { UserCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { RequestCard } from '../friends/PendingRequests';
import { friendShortName } from '../friends/friendName';
import { useFriendsCopy } from '../friends/friendsCopy';
import {
    friendRequestAgeHours,
    isFriendRequestGone,
    respondToFriendRequest,
    type PendingRow,
} from '../../hooks/useFriends';
import { useSharedFriendsOverview } from '../../hooks/useSharedFriendsOverview';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import { QUIET } from './QuietCard';
import { SlotCard } from './SlotCard';

/** How long "You're now friends with Sam" stays before the card goes. */
export const FRIEND_REQUEST_CONFIRM_MS = 2500;

// Counted once per request per app launch, however often Home re-renders.
const shownThisLaunch = new Set<string>();

/** Test-only: forget which requests were counted as shown. */
export function resetFriendRequestCardShownForTests() {
    shownThisLaunch.clear();
}

/** The request that has waited longest goes first. */
export function oldestPendingRequest(rows: PendingRow[], skip: ReadonlySet<string>): PendingRow | null {
    let oldest: PendingRow | null = null;
    for (const row of rows) {
        if (skip.has(row.request_id)) continue;
        if (!oldest || Date.parse(row.created_at) < Date.parse(oldest.created_at)) oldest = row;
    }
    return oldest;
}

export function FriendRequestHomeCard({ visible, count, refreshCount, focused = false, onDismiss }: {
    /** Home is the focused tab and no blocking prompt covers it. "Shown" is
     *  recorded only then: Home also mounts under a push that opens Friends. */
    visible: boolean;
    /** Pending incoming requests (FriendsHomeSection's head-only count query).
     *  The card itself mounts only while this is above zero; the overview it
     *  reads is shared with the Friends tile (hooks/useSharedFriendsOverview),
     *  so showing it costs no extra fetch or realtime channel. */
    count: number;
    refreshCount: () => Promise<void> | void;
    /** Focused Home: draw the next-step slot card (outlined buttons, X). */
    focused?: boolean;
    /** Focused Home: the X. Empties the slot for this visit; the request itself stays pending. */
    onDismiss?: () => void;
}) {
    const [confirmation, setConfirmation] = useState<string | null>(null);

    useEffect(() => {
        if (!confirmation) return;
        AccessibilityInfo.announceForAccessibility(confirmation);
        const timer = setTimeout(() => setConfirmation(null), FRIEND_REQUEST_CONFIRM_MS);
        return () => clearTimeout(timer);
    }, [confirmation]);

    const handleSettled = useCallback((message: string | null) => {
        if (message) setConfirmation(message);
        // Every outcome, failures included: the count is what keeps the
        // Profile badge and this card honest.
        void refreshCount();
    }, [refreshCount]);

    if (confirmation) {
        return (
            <View style={[styles.surface, styles.confirmation]} testID="home-friend-request-confirmation">
                <UserCheck size={20} color={QUIET.accent} strokeWidth={2} />
                <Text style={styles.confirmationText} translate={false}>{confirmation}</Text>
            </View>
        );
    }
    if (count <= 0) return null;
    return <PendingFriendRequest visible={visible} onSettled={handleSettled} focused={focused} onDismiss={onDismiss} />;
}

function PendingFriendRequest({ visible, onSettled, focused = false, onDismiss }: {
    visible: boolean;
    onSettled: (message: string | null) => void;
    focused?: boolean;
    onDismiss?: () => void;
}) {
    const { data, refresh } = useSharedFriendsOverview();
    const c = useFriendsCopy();
    const [busyId, setBusyId] = useState<string | null>(null);
    // Hidden the moment they're answered, before the refetch lands, so a
    // second tap can never hit a request that is already gone.
    const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());

    const row = oldestPendingRequest(data.incoming_pending, answered);
    const rowId = row?.request_id ?? null;
    const rowCreatedAt = row?.created_at ?? null;

    useEffect(() => {
        if (!visible || !rowId || shownThisLaunch.has(rowId)) return;
        shownThisLaunch.add(rowId);
        Analytics.friendRequestCardShown({
            request_id: rowId,
            request_age_hours: friendRequestAgeHours(rowCreatedAt),
        });
    }, [visible, rowId, rowCreatedAt]);

    const handleRespond = useCallback(async (target: PendingRow, accept: boolean) => {
        setBusyId(target.request_id);
        const res = await respondToFriendRequest(target.request_id, accept, {
            source: 'home_card',
            createdAt: target.created_at,
        });
        setBusyId(null);

        // Already gone: answered somewhere else first (not_pending), or the
        // sender withdrew it (not_found; a withdrawal deletes the row, and
        // realtime never delivers a filtered DELETE, so a stale card here is
        // normal). Nothing to say, just let it go.
        const gone = !res.ok && isFriendRequestGone(res.code);
        if (!res.ok && !gone) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
            Alert.alert(c.alerts.actionFailedTitle, c.alerts.pleaseTryAgain);
            onSettled(null);
            await refresh();
            return;
        }

        setAnswered((prev) => new Set(prev).add(target.request_id));
        onSettled(res.ok && accept ? c.screen.nowFriendsWith(friendShortName(target)) : null);
        void refresh();
    }, [c, onSettled, refresh]);

    if (!row) return null;
    if (focused) {
        const nickname = row.nickname?.trim();
        const lead = nickname && nickname.toLowerCase() !== row.username.toLowerCase()
            ? nickname
            : `@${row.username}`;
        const busy = busyId === row.request_id;
        return (
            <SlotCard
                title={lead}
                translateTitle={false}
                detail={c.requests.wantsToBeFriends}
                actions={[
                    {
                        label: c.requests.accept,
                        onPress: () => { void handleRespond(row, true); },
                        phLabel: 'home.slot-friend-request',
                        busy,
                    },
                    {
                        label: c.requests.ignore,
                        onPress: () => { void handleRespond(row, false); },
                        phLabel: 'home.slot-friend-request-ignore',
                        busy,
                        quiet: true,
                    },
                ]}
                onDismiss={() => onDismiss?.()}
                dismissLabel={translateUiString('Dismiss')}
                dismissPhLabel="home.slot-friend-request-dismiss"
                testID="home-friend-request-card"
            />
        );
    }
    return (
        <RequestCard
            row={row}
            busy={busyId === row.request_id}
            onRespond={handleRespond}
            copy={c.requests}
            style={styles.surface}
            testID="home-friend-request-card"
        />
    );
}

const styles = StyleSheet.create({
    // The dashboard stack's surface (components/dashboard/QuietCard.tsx):
    // #1F2937, radius 16, no border, 20 below like every other stack card.
    surface: {
        backgroundColor: QUIET.surface,
        borderWidth: 0,
        borderRadius: 16,
        marginBottom: 20,
    },
    confirmation: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 56,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    confirmationText: {
        flex: 1,
        color: QUIET.text,
        fontSize: 15,
        lineHeight: 20,
        fontFamily: 'Inter_600SemiBold',
    },
});

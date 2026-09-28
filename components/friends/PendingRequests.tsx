/**
 * components/friends/PendingRequests.tsx
 *
 * Always-visible cards for INCOMING friend requests, replacing the collapsed
 * "Requests" accordion (components/friends/RequestsSection.tsx). Outgoing
 * requests are not this component's job — they move to a separate screen.
 *
 * Structure, badge placement and `translate={false}` discipline are lifted
 * from RequestsSection's IncomingCard, minus the accordion wrapper, header,
 * count pill, summary line and outgoing section it used to sit inside.
 */

import React, { memo } from 'react';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { VerifiedBadge } from '../VerifiedBadge';
import type { PendingRow } from '../../hooks/useFriends';
import { FriendAvatar } from './FriendAvatar';
import { F, HIT, PRESS_SCALE, RADIUS, SPACING } from './friendsTokens';

export interface PendingRequestsCopy {
    /** e.g. "Wants to be friends" — the card's second line, as-is. */
    wantsToBeFriends: string;
    accept: string;
    ignore: string;
}

function PendingRequestsBase({
    incoming,
    busyId,
    onRespond,
    copy,
}: {
    incoming: PendingRow[];
    /** request_id currently being actioned. */
    busyId: string | null;
    onRespond: (row: PendingRow, accept: boolean) => void;
    copy: PendingRequestsCopy;
}): React.JSX.Element | null {
    if (incoming.length === 0) return null;

    return (
        <View style={styles.list}>
            {incoming.map((row) => (
                <RequestCard
                    key={row.request_id}
                    row={row}
                    busy={busyId === row.request_id}
                    onRespond={onRespond}
                    copy={copy}
                />
            ))}
        </View>
    );
}

/** One incoming request: who, Accept, Ignore. Also the Home card's body, with
 *  the dashboard's surface passed in as `style`. */
export function RequestCard({
    row,
    busy,
    onRespond,
    copy,
    style,
    testID,
}: {
    row: PendingRow;
    busy: boolean;
    onRespond: (row: PendingRow, accept: boolean) => void;
    copy: PendingRequestsCopy;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}) {
    // Same naming rule as the accordion's IncomingCard — nickname when it says
    // something @username doesn't, otherwise the handle itself.
    const nickname = row.nickname?.trim();
    const lead = nickname && nickname.toLowerCase() !== row.username.toLowerCase()
        ? nickname
        : `@${row.username}`;

    const handleAccept = () => {
        void Haptics.selectionAsync().catch(() => { });
        onRespond(row, true);
    };
    const handleIgnore = () => {
        void Haptics.selectionAsync().catch(() => { });
        onRespond(row, false);
    };

    return (
        <View style={[styles.card, style]} testID={testID}>
            <View style={styles.head}>
                <FriendAvatar username={row.username} avatarUrl={row.avatar_url} size={44} />
                <View style={styles.body}>
                    <View style={styles.nameLine}>
                        <Text style={styles.name} numberOfLines={1} translate={false}>
                            {lead}
                        </Text>
                        <VerifiedBadge isVerified={row.is_verified} size="sm" style={styles.badge} />
                        <ProBadge isPro={row.is_pro} size="sm" style={styles.badge} />
                    </View>
                    <Text style={styles.sub} numberOfLines={1}>
                        {copy.wantsToBeFriends}
                    </Text>
                </View>
            </View>

            <View style={styles.actions}>
                <Pressable
                    onPress={handleAccept}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy, busy }}
                    style={({ pressed }) => [
                        styles.accept,
                        busy && styles.btnOff,
                        pressed && !busy && { transform: [{ scale: PRESS_SCALE.button }] },
                    ]}
                >
                    {busy ? (
                        <ActivityIndicator size="small" color={F.onAccent} />
                    ) : (
                        <Text style={styles.acceptLabel} numberOfLines={1}>
                            {copy.accept}
                        </Text>
                    )}
                </Pressable>

                <Pressable
                    onPress={handleIgnore}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: busy, busy }}
                    style={({ pressed }) => [
                        styles.ignore,
                        busy && styles.btnOff,
                        pressed && !busy && { transform: [{ scale: PRESS_SCALE.button }] },
                    ]}
                >
                    <Text style={styles.ignoreLabel} numberOfLines={1}>
                        {copy.ignore}
                    </Text>
                </Pressable>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    list: {
        gap: SPACING.rowGap,
    },
    card: {
        backgroundColor: F.surfaceRaised,
        borderWidth: 1,
        borderColor: F.borderSubtle,
        borderRadius: RADIUS.card,
        padding: SPACING.cardPad,
        gap: SPACING.cardPad,
    },
    head: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    body: { flex: 1, minWidth: 0 },
    nameLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    name: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15.5,
        flexShrink: 1,
    },
    badge: { flexShrink: 0 },
    sub: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        marginTop: 2,
    },
    actions: {
        flexDirection: 'row',
        gap: 9,
    },
    accept: {
        flexGrow: 1,
        height: HIT,
        borderRadius: RADIUS.button,
        backgroundColor: F.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    acceptLabel: {
        color: F.onAccent,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15,
    },
    ignore: {
        width: 104,
        height: HIT,
        borderRadius: RADIUS.button,
        borderWidth: 1,
        borderColor: F.borderStrong,
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
    },
    ignoreLabel: {
        color: F.textSecondary,
        fontFamily: 'Inter_500Medium',
        fontSize: 15,
    },
    btnOff: { opacity: 0.55 },
});

export const PendingRequests = memo(PendingRequestsBase);

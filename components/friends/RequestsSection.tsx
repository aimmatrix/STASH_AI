/**
 * components/friends/RequestsSection.tsx
 *
 * The collapsible "Requests" panel: incoming requests with Accept/Decline,
 * outgoing requests with a Pending chip and a cancel affordance, and an inline
 * empty line when there are none of either.
 *
 * The design animates the expand/collapse via max-height. RN has no
 * max-height transition, so this uses LayoutAnimation-free explicit mounting
 * plus an animated chevron — the panel content mounts/unmounts and the height
 * change is driven by the parent list's own layout. That avoids measuring
 * children (which is unreliable inside a FlatList header) while keeping the
 * chevron rotation the design specifies.
 */

import { memo, useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { ChevronDown, UserRound, X } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { VerifiedBadge } from '../VerifiedBadge';
import type { PendingRow } from '../../hooks/useFriends';
import { FriendAvatar } from './FriendAvatar';
import { FriendsButton } from './FriendsButton';
import { F, PRESS_SCALE, RADIUS, relativeShort } from './friendsTokens';

export interface RequestsCopy {
    title: string;
    /** "None" when there are no requests at all. */
    summaryNone: string;
    /** e.g. (2, 1) => "2 in · 1 out" */
    summary: (incoming: number, outgoing: number) => string;
    sentByYou: string;
    accept: string;
    decline: string;
    pending: string;
    inlineEmpty: string;
    /** e.g. "Requested 2d ago"; receives the bare quantity like "2d". */
    requestedAgo: (ago: string) => string;
    toggleAccessibilityLabel: (open: boolean, incoming: number) => string;
    acceptAccessibilityLabel: (username: string) => string;
    declineAccessibilityLabel: (username: string) => string;
    cancelAccessibilityLabel: (username: string) => string;
}

function RequestsSectionBase({
    incoming,
    outgoing,
    open,
    onToggle,
    busyId,
    onRespond,
    onCancel,
    copy,
}: {
    incoming: PendingRow[];
    outgoing: PendingRow[];
    open: boolean;
    onToggle: () => void;
    busyId: string | null;
    onRespond: (requestId: string, accept: boolean) => void;
    onCancel: (requestId: string, username: string) => void;
    copy: RequestsCopy;
}) {
    const total = incoming.length + outgoing.length;
    const chevron = useRef(new Animated.Value(open ? 1 : 0)).current;

    useEffect(() => {
        Animated.timing(chevron, {
            toValue: open ? 1 : 0,
            duration: 300,
            useNativeDriver: true,
        }).start();
    }, [open, chevron]);

    return (
        <View style={styles.panel}>
            <Pressable
                onPress={onToggle}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={copy.toggleAccessibilityLabel(open, incoming.length)}
                style={styles.header}
            >
                <Text style={styles.title}>{copy.title}</Text>

                {incoming.length > 0 ? (
                    <View style={styles.count}>
                        <Text style={styles.countText} translate={false}>
                            {incoming.length > 9 ? '9+' : String(incoming.length)}
                        </Text>
                    </View>
                ) : null}

                <View style={styles.spacer} />

                <Text style={styles.summary} translate={false}>
                    {total === 0 ? copy.summaryNone : copy.summary(incoming.length, outgoing.length)}
                </Text>

                <Animated.View
                    style={{
                        transform: [
                            {
                                rotate: chevron.interpolate({
                                    inputRange: [0, 1],
                                    outputRange: ['0deg', '180deg'],
                                }),
                            },
                        ],
                    }}
                >
                    <ChevronDown size={20} color={F.textSecondary} />
                </Animated.View>
            </Pressable>

            {open ? (
                <View style={styles.content}>
                    {incoming.map((row) => (
                        <IncomingCard
                            key={row.request_id}
                            row={row}
                            busy={busyId === row.request_id}
                            onRespond={onRespond}
                            copy={copy}
                        />
                    ))}

                    {outgoing.length > 0 ? (
                        <>
                            <Text style={styles.eyebrow}>{copy.sentByYou}</Text>
                            {outgoing.map((row) => (
                                <OutgoingRow
                                    key={row.request_id}
                                    row={row}
                                    busy={busyId === row.request_id}
                                    onCancel={onCancel}
                                    copy={copy}
                                />
                            ))}
                        </>
                    ) : null}

                    {total === 0 ? (
                        <View style={styles.inlineEmpty}>
                            <View style={styles.inlineEmptyIcon}>
                                <UserRound size={17} color={F.textQuaternary} />
                            </View>
                            <Text style={styles.inlineEmptyText}>{copy.inlineEmpty}</Text>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

function IncomingCard({
    row,
    busy,
    onRespond,
    copy,
}: {
    row: PendingRow;
    busy: boolean;
    onRespond: (requestId: string, accept: boolean) => void;
    copy: RequestsCopy;
}) {
    const ago = relativeShort(row.created_at);
    const nickname = row.nickname?.trim();
    const lead = nickname && nickname.toLowerCase() !== row.username.toLowerCase()
        ? nickname
        : `@${row.username}`;

    return (
        <View style={styles.incoming}>
            <View style={styles.incomingHead}>
                <FriendAvatar username={row.username} avatarUrl={row.avatar_url} size={42} />
                <View style={styles.body}>
                    <View style={styles.nameLine}>
                        <Text style={styles.incomingName} numberOfLines={1} translate={false}>
                            {lead}
                        </Text>
                        <VerifiedBadge isVerified={row.is_verified} size="sm" style={styles.badge} />
                        <ProBadge isPro={row.is_pro} size="sm" style={styles.badge} />
                    </View>
                    <Text style={styles.incomingMeta} numberOfLines={1} translate={false}>
                        {ago ? `@${row.username} · ${copy.requestedAgo(ago)}` : `@${row.username}`}
                    </Text>
                </View>
            </View>

            <View style={styles.actions}>
                <FriendsButton
                    label={copy.accept}
                    onPress={() => onRespond(row.request_id, true)}
                    disabled={busy}
                    height={42}
                    fullWidth
                    accessibilityLabel={copy.acceptAccessibilityLabel(row.username)}
                />
                <FriendsButton
                    label={copy.decline}
                    onPress={() => onRespond(row.request_id, false)}
                    variant="outline"
                    disabled={busy}
                    height={42}
                    fullWidth
                    accessibilityLabel={copy.declineAccessibilityLabel(row.username)}
                />
            </View>
        </View>
    );
}

function OutgoingRow({
    row,
    busy,
    onCancel,
    copy,
}: {
    row: PendingRow;
    busy: boolean;
    onCancel: (requestId: string, username: string) => void;
    copy: RequestsCopy;
}) {
    const ago = relativeShort(row.created_at);

    return (
        <View style={styles.outgoing}>
            <FriendAvatar username={row.username} avatarUrl={row.avatar_url} size={40} />
            <View style={styles.body}>
                <Text style={styles.outgoingName} numberOfLines={1} translate={false}>
                    {`@${row.username}`}
                </Text>
                {ago ? (
                    <Text style={styles.outgoingMeta} numberOfLines={1} translate={false}>
                        {copy.requestedAgo(ago)}
                    </Text>
                ) : null}
            </View>

            <View style={styles.pendingChip}>
                <Text style={styles.pendingText}>{copy.pending}</Text>
            </View>

            <Pressable
                onPress={() => onCancel(row.request_id, row.username)}
                disabled={busy}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={copy.cancelAccessibilityLabel(row.username)}
                style={({ pressed }) => [
                    styles.cancelBtn,
                    pressed && { transform: [{ scale: PRESS_SCALE.iconButton }] },
                ]}
            >
                <X size={16} color={F.textTertiary} strokeWidth={2.2} />
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    panel: {
        borderRadius: RADIUS.accordion,
        backgroundColor: F.surfaceSunken,
        overflow: 'hidden',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 16,
        paddingHorizontal: 18,
    },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 16,
    },
    count: {
        minWidth: 22,
        height: 22,
        paddingHorizontal: 7,
        borderRadius: 11,
        backgroundColor: F.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    countText: {
        color: F.onAccent,
        fontFamily: 'Inter_700Bold',
        fontSize: 12.5,
    },
    spacer: { flex: 1 },
    summary: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
    },
    content: {
        paddingHorizontal: 14,
        paddingBottom: 14,
        gap: 10,
    },
    eyebrow: {
        color: F.textTertiary,
        fontFamily: 'Inter_700Bold',
        fontSize: 11.5,
        letterSpacing: 1.2,
        textTransform: 'uppercase',
        marginTop: 2,
    },
    incoming: {
        padding: 14,
        borderRadius: RADIUS.card,
        backgroundColor: F.surfaceRaised,
    },
    incomingHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 12,
    },
    body: { flex: 1, minWidth: 0 },
    nameLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    badge: { flexShrink: 0 },
    incomingName: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15,
        flexShrink: 1,
    },
    incomingMeta: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 12.5,
        marginTop: 2,
    },
    actions: { flexDirection: 'row', gap: 9 },
    outgoing: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: RADIUS.card,
        backgroundColor: F.surface,
    },
    outgoingName: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 14.5,
    },
    outgoingMeta: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 12.5,
        marginTop: 2,
    },
    pendingChip: {
        height: 28,
        paddingHorizontal: 10,
        borderRadius: RADIUS.chip,
        backgroundColor: F.neutralChip,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    pendingText: {
        color: F.textSecondary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 12,
    },
    cancelBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    inlineEmpty: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingTop: 2,
        paddingBottom: 4,
        paddingHorizontal: 4,
    },
    inlineEmptyIcon: {
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: F.surface,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    inlineEmptyText: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13.5,
        flex: 1,
    },
});

export const RequestsSection = memo(RequestsSectionBase);

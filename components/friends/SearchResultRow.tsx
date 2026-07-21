/**
 * components/friends/SearchResultRow.tsx
 *
 * One person in the search results, with a trailing control that reflects the
 * relationship: an "Add" button when we can send a request, or a static status
 * chip when we can't.
 *
 * Naming rule here differs from FriendRow on purpose (and matches the previous
 * screen): lead with the nickname when it is set and differs from the
 * @username, otherwise show @username with full_name underneath.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Check, Plus } from 'lucide-react-native';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { VerifiedBadge } from '../VerifiedBadge';
import type { UserSearchHit } from '../../hooks/useFriends';
import { FriendAvatar } from './FriendAvatar';
import { FriendsButton } from './FriendsButton';
import { F, RADIUS } from './friendsTokens';

export interface SearchResultCopy {
    /** "Add" */
    add: string;
    /** "Sent" */
    sent: string;
    /** "Friends" */
    friends: string;
    /** "Requested you" */
    requestedYou: string;
    /** Pre-translated, e.g. "Send friend request to ava". */
    addAccessibilityLabel: (username: string) => string;
}

function SearchResultRowBase({
    hit,
    sending,
    onAdd,
    copy,
}: {
    hit: UserSearchHit;
    sending: boolean;
    onAdd: (username: string) => void;
    copy: SearchResultCopy;
}) {
    const nickname = hit.nickname?.trim();
    const leadWithNickname = !!nickname && nickname.toLowerCase() !== hit.username.toLowerCase();
    const title = leadWithNickname ? nickname : `@${hit.username}`;
    const subtitle = leadWithNickname ? `@${hit.username}` : hit.full_name;

    return (
        <View style={styles.row}>
            <FriendAvatar username={hit.username} avatarUrl={hit.avatar_url} size={44} />

            <View style={styles.body}>
                {/* Badges sit on the second line here, not beside the name as on
                    FriendRow. A search row also carries a trailing Add button or
                    status chip, and name + two badges + chip squeezes the name
                    down to "@am…" on a narrow screen. The design's search row has
                    no badges at all; keeping them one line down preserves the
                    information without starving the name. */}
                <Text style={styles.name} numberOfLines={1} translate={false}>
                    {title}
                </Text>
                <View style={styles.metaLine}>
                    {subtitle ? (
                        <Text style={styles.meta} numberOfLines={1} translate={false}>
                            {subtitle}
                        </Text>
                    ) : null}
                    <VerifiedBadge isVerified={hit.is_verified} size="sm" style={styles.badge} />
                    <ProBadge isPro={hit.is_pro} size="sm" style={styles.badge} />
                </View>
            </View>

            {hit.relationship === 'friends' ? (
                <StatusChip label={copy.friends} tone="muted" />
            ) : hit.relationship === 'pending_sent' ? (
                <StatusChip label={copy.sent} tone="accent" withCheck />
            ) : hit.relationship === 'pending_received' ? (
                <StatusChip label={copy.requestedYou} tone="muted" />
            ) : (
                <FriendsButton
                    label={copy.add}
                    onPress={() => onAdd(hit.username)}
                    busy={sending}
                    height={38}
                    icon={<Plus size={15} color={F.onAccent} strokeWidth={2.4} />}
                    accessibilityLabel={copy.addAccessibilityLabel(hit.username)}
                    style={styles.action}
                />
            )}
        </View>
    );
}

function StatusChip({
    label,
    tone,
    withCheck = false,
}: {
    label: string;
    tone: 'accent' | 'muted';
    withCheck?: boolean;
}) {
    const accent = tone === 'accent';
    return (
        <View
            style={[
                styles.chip,
                { backgroundColor: accent ? F.accentSoft : F.neutralChip },
            ]}
        >
            {withCheck ? <Check size={15} color={F.accent} strokeWidth={2.5} /> : null}
            <Text
                style={[styles.chipText, { color: accent ? F.accent : F.textSecondary }]}
                numberOfLines={1}
            >
                {label}
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: RADIUS.row,
        backgroundColor: F.surface,
    },
    body: { flex: 1, minWidth: 0 },
    name: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15.5,
    },
    metaLine: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 3,
    },
    badge: { flexShrink: 0 },
    meta: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        flexShrink: 1,
    },
    action: { flexShrink: 0 },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        height: 38,
        paddingHorizontal: 14,
        borderRadius: RADIUS.button,
        flexShrink: 0,
    },
    chipText: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13.5,
    },
});

export const SearchResultRow = memo(SearchResultRowBase);

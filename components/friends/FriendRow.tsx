/**
 * components/friends/FriendRow.tsx
 *
 * A single friend in the list: avatar tile, display name with FOUNDER/PRO
 * badges, and one status line. The whole row is a single tappable target that
 * ends in a chevron — there is no overflow button; per-friend actions live on
 * whatever screen `onPress` opens.
 *
 * The status line shows the FIRST of two pre-translated inputs that applies —
 * a money line (`balanceLabel`, coloured by `balance`) or a fallback context
 * line (`contextLabel`, e.g. a shared goal) — and renders nothing when
 * neither is supplied. This component never decides what the line says; it
 * only decides which one wins and how it's coloured.
 *
 * Naming rule is inherited from the previous screen deliberately: friend rows
 * lead with resolveDisplayName() and never show full_name, falling back to
 * @username when that would just repeat it. Search hits and pending rows use
 * a different rule — see SearchResultRow and PendingRequests.
 */

import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { ProBadge } from '../ProBadge';
import { VerifiedBadge } from '../VerifiedBadge';
import { resolveDisplayName } from '../../lib/userDisplay';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import type { FriendBalance } from '../../hooks/useFriendBalances';
import { FriendAvatar } from './FriendAvatar';
import { F, PRESS_SCALE, RADIUS } from './friendsTokens';

function FriendRowBase({
    row,
    balanceLabel,
    balance,
    contextLabel,
    onPress,
    accessibilityLabel,
    accessibilityValue,
}: {
    row: FriendRowData;
    /** Pre-translated money line, e.g. "Owes you £12.50". Wins over contextLabel. */
    balanceLabel?: string | null;
    /** Drives the money line's colour only. */
    balance?: FriendBalance | null;
    /** Pre-translated fallback, e.g. "Saving for Japan with you". */
    contextLabel?: string | null;
    onPress: (row: FriendRowData) => void;
    /**
     * Spoken after the label. The row is a single button, so its children are
     * invisible to VoiceOver; the money line has to be surfaced here or it is
     * never announced. Pass an already-translated string.
     */
    accessibilityValue?: string | null;
    /** Pre-translated, e.g. "Open Ava". */
    accessibilityLabel: string;
}) {
    const topName = resolveDisplayName(row, '').trim();
    const showTop = !!topName && topName.toLowerCase() !== row.username.toLowerCase();

    // First applicable wins: a money line beats a context line, and either
    // can be absent. `F.gold` here is the "you owe / not owed to you" tone,
    // not a Pro indicator — reused deliberately rather than adding a token.
    const statusText = balanceLabel || contextLabel || null;
    const statusIsBalance = !!balanceLabel;

    return (
        <Pressable
            onPress={() => onPress(row)}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityValue={accessibilityValue ? { text: accessibilityValue } : undefined}
            style={({ pressed }) => [
                styles.row,
                pressed && styles.rowPressed,
                pressed && { transform: [{ scale: PRESS_SCALE.row }] },
            ]}
        >
            <FriendAvatar username={row.username} avatarUrl={row.avatar_url} size={46} />

            <View style={styles.body}>
                <View style={styles.nameLine}>
                    {/* User-supplied names must not go through the translation table. */}
                    <Text style={styles.name} numberOfLines={1} translate={false}>
                        {showTop ? topName : `@${row.username}`}
                    </Text>
                    <VerifiedBadge isVerified={row.is_verified} size="sm" style={styles.badge} />
                    <ProBadge isPro={row.is_pro} size="sm" style={styles.badge} />
                </View>

                {statusText ? (
                    <Text
                        style={[
                            styles.status,
                            // Never F.textTertiary here — at 13.5px it fails WCAG AA
                            // (4.05:1). F.textSecondary is the floor for this line.
                            statusIsBalance
                                ? { fontFamily: 'Inter_500Medium', color: balance?.owesYou ? F.accent : F.gold }
                                : { fontFamily: 'Inter_400Regular', color: F.textSecondary },
                        ]}
                        numberOfLines={1}
                        translate={false}
                    >
                        {statusText}
                    </Text>
                ) : null}
            </View>

            <ChevronRight size={18} color={F.textTertiary} strokeWidth={2.2} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    // Flat, not a card. A surface fill here plus the screen's hairline
    // separator says the same thing twice, and a stack of cards reads as
    // several objects where the redesign wants one list.
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        height: 68,
        paddingHorizontal: 4,
    },
    rowPressed: {
        backgroundColor: F.surfacePressed,
        borderRadius: RADIUS.row,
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
        fontSize: 16,
        flexShrink: 1,
    },
    badge: { flexShrink: 0 },
    status: {
        fontSize: 13.5,
        marginTop: 3,
    },
});

export const FriendRow = memo(FriendRowBase);

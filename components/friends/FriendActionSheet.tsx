/**
 * components/friends/FriendActionSheet.tsx
 *
 * The person sheet — what a friend row opens. It replaced the old ⋮ overflow
 * menu in the 2026-09 Friends redesign: the row itself is now the tap target,
 * so this sheet is where a person's whole relationship lives rather than a
 * list of four verbs hidden behind a glyph.
 *
 * Uses plain <BottomSheet>, not <BottomSheetModal> — app/(tabs)/friends.tsx
 * does not mount a BottomSheetModalProvider, and the Modal variant throws
 * "BottomSheetModalInternalContext cannot be null" without one.
 *
 * The money line is deliberately asymmetric, and it is not an oversight:
 *
 *   * THEY owe YOU — there is no action you can take here beyond looking, so
 *     the balance renders as a tappable row with a chevron and there is NO
 *     primary button. Inventing one ("Remind them") would promise a thing the
 *     bill screen does better.
 *   * YOU owe THEM — paying is a real action, so it gets the sheet's one
 *     primary button at the bottom, per docs/design/PRINCIPLES.md rule 2.
 *
 * Both destinations come from lib/friendBalanceRoute.ts. Copy arrives
 * pre-translated via props; this file never calls the translation layer, so
 * interpolated money strings stay translatable at their source.
 *
 * "View profile" and "Start chat" remain deliberately absent: the app has no
 * user-profile screen and no 1:1 messaging, so both would be dead ends.
 */

import { forwardRef, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import BottomSheet, {
    BottomSheetBackdrop,
    type BottomSheetBackdropProps,
    BottomSheetView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { ChevronRight, DollarSign, Target, Users } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import { FriendAvatar } from './FriendAvatar';
import { F, PRESS_SCALE, RADIUS } from './friendsTokens';

export interface FriendActionSheetRef {
    open: (friend: FriendRowData) => void;
    close: () => void;
}

export interface FriendActionCopy {
    shareGoal: string;
    splitBill: string;
    addFamily: string;
    removeFriend: string;
}

/**
 * The balance as this sheet needs it: everything pre-resolved by the screen, so
 * the sheet makes no money decisions of its own.
 */
export interface FriendSheetBalance {
    /** Pre-translated and pre-interpolated, e.g. "Owes you £12.50". */
    label: string;
    /** Drives both the colour and which of the two layouts renders. */
    owesYou: boolean;
    /** Pre-translated, e.g. "Settle up £8.00". Only read when `owesYou` is false. */
    settleLabel: string;
    /** Pre-translated, e.g. "See the bill Sam owes you on". */
    accessibilityLabel: string;
}

export const FriendActionSheet = forwardRef<
    FriendActionSheetRef,
    {
        copy: FriendActionCopy;
        /** Null when this friend has nothing outstanding — the sheet then shows no money at all. */
        balance: FriendSheetBalance | null;
        /** Opens the bill or the per-person debts screen. Null alongside a null balance. */
        onBalanceAction: (() => void) | null;
        onShareGoal: (friend: FriendRowData) => void;
        // Null when the feature is gated out of navigation (see lib/featureGates).
        onSplitBill: ((friend: FriendRowData) => void) | null;
        onAddFamily: ((friend: FriendRowData) => void) | null;
        onRemove: (friend: FriendRowData) => void;
    }
>(function FriendActionSheet(
    { copy, balance, onBalanceAction, onShareGoal, onSplitBill, onAddFamily, onRemove },
    ref,
) {
    const sheetRef = useRef<BottomSheet>(null);
    const [friend, setFriend] = useState<FriendRowData | null>(null);

    useImperativeHandle(ref, () => ({
        open: (next: FriendRowData) => {
            setFriend(next);
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }));

    // No snap points: the sheet measures its own content. The height genuinely
    // varies — a balance may be absent, present as a tappable row, or present
    // with a settle button, and the action list is two or three rows depending
    // on lib/featureGates. Every fixed percentage we tried left dead space
    // under "Remove friend" in one of those combinations.

    const renderBackdrop = useCallback(
        (props: BottomSheetBackdropProps) => (
            <BottomSheetBackdrop
                {...props}
                appearsOnIndex={0}
                disappearsOnIndex={-1}
                opacity={0.6}
                pressBehavior="close"
            />
        ),
        [],
    );

    // Close first, then act. Running the action while the sheet is still up
    // leaves it hanging over the screen we navigate to.
    const run = useCallback(
        (action: (f: FriendRowData) => void) => {
            const target = friend;
            if (!target) return;
            void Haptics.selectionAsync().catch(() => { });
            sheetRef.current?.close();
            action(target);
        },
        [friend],
    );

    const runBalance = useCallback(() => {
        if (!onBalanceAction) return;
        void Haptics.selectionAsync().catch(() => { });
        sheetRef.current?.close();
        onBalanceAction();
    }, [onBalanceAction]);

    return (
        <BottomSheet
            ref={sheetRef}
            index={-1}
            enableDynamicSizing
            enablePanDownToClose
            backdropComponent={renderBackdrop}
            handleIndicatorStyle={styles.handle}
            backgroundStyle={styles.background}
        >
            <BottomSheetView style={styles.body}>
                {friend ? (
                    <View style={styles.header}>
                        <FriendAvatar
                            username={friend.username}
                            avatarUrl={friend.avatar_url}
                            size={52}
                        />
                        <View style={styles.headerText}>
                            <Text style={styles.headerName} numberOfLines={1} translate={false}>
                                {friend.nickname?.trim() || friend.full_name || `@${friend.username}`}
                            </Text>
                            <Text style={styles.headerUser} numberOfLines={1} translate={false}>
                                {`@${friend.username}`}
                            </Text>
                            {/* You-owe-them: a plain line here, the action is the
                                button at the bottom. Nothing to tap twice. */}
                            {balance && !balance.owesYou ? (
                                <Text style={styles.headerOwed} numberOfLines={1} translate={false}>
                                    {balance.label}
                                </Text>
                            ) : null}
                        </View>
                    </View>
                ) : null}

                {/* They-owe-you: the line IS the affordance, so it carries a chevron. */}
                {balance && balance.owesYou && onBalanceAction ? (
                    <Pressable
                        onPress={runBalance}
                        accessibilityRole="button"
                        accessibilityLabel={balance.accessibilityLabel}
                        style={({ pressed }) => [
                            styles.balanceRow,
                            pressed && { transform: [{ scale: PRESS_SCALE.row }] },
                        ]}
                    >
                        <Text style={styles.balanceOwed} numberOfLines={1} translate={false}>
                            {balance.label}
                        </Text>
                        <ChevronRight size={18} color={F.textSecondary} strokeWidth={2.2} />
                    </Pressable>
                ) : null}

                <ActionItem
                    label={copy.shareGoal}
                    icon={<Target size={21} color={F.textSecondary} strokeWidth={1.8} />}
                    onPress={() => run(onShareGoal)}
                />
                {onSplitBill ? (
                    <ActionItem
                        label={copy.splitBill}
                        icon={<DollarSign size={21} color={F.textSecondary} strokeWidth={1.8} />}
                        onPress={() => run(onSplitBill)}
                    />
                ) : null}
                {onAddFamily ? (
                    <ActionItem
                        label={copy.addFamily}
                        icon={<Users size={21} color={F.textSecondary} strokeWidth={1.8} />}
                        onPress={() => run(onAddFamily)}
                    />
                ) : null}

                <View style={styles.divider} />

                {/* The screen's one primary action, and it is last — the eye
                    lands here. Only exists when there is something to pay. */}
                {balance && !balance.owesYou && onBalanceAction ? (
                    <Pressable
                        onPress={runBalance}
                        accessibilityRole="button"
                        accessibilityLabel={balance.settleLabel}
                        style={({ pressed }) => [
                            styles.settleBtn,
                            pressed && { transform: [{ scale: PRESS_SCALE.button }] },
                        ]}
                    >
                        <Text style={styles.settleLabel} numberOfLines={1} translate={false}>
                            {balance.settleLabel}
                        </Text>
                    </Pressable>
                ) : null}

                {/* Quiet, centred, and never styled as a button — a destructive
                    action should not compete with the primary one above it. */}
                <Pressable
                    onPress={() => run(onRemove)}
                    accessibilityRole="button"
                    accessibilityLabel={copy.removeFriend}
                    style={styles.removeBtn}
                >
                    <Text style={styles.removeLabel}>{copy.removeFriend}</Text>
                </Pressable>
            </BottomSheetView>
        </BottomSheet>
    );
});

function ActionItem({
    label,
    icon,
    onPress,
}: {
    label: string;
    icon: React.ReactNode;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
        >
            {icon}
            <Text style={styles.itemLabel}>{label}</Text>
            <View style={styles.itemSpacer} />
            <ChevronRight size={17} color={F.textSecondary} strokeWidth={2.2} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    background: { backgroundColor: F.surface },
    handle: { backgroundColor: '#4B5563' },
    body: {
        paddingHorizontal: 10,
        // Sheets in this repo hardcode their bottom padding rather than reading
        // safe-area insets — see SettleUpSheet.
        paddingBottom: 28,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingHorizontal: 12,
        paddingTop: 2,
        paddingBottom: 14,
        marginBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: F.hairline,
    },
    headerText: { flex: 1, minWidth: 0 },
    headerName: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 18,
    },
    headerUser: {
        // Not F.textTertiary: #6B7480 is 4.05:1 on this surface and fails AA.
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        marginTop: 2,
    },
    headerOwed: {
        color: F.gold,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15,
        marginTop: 5,
    },
    balanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginHorizontal: 12,
        marginBottom: 6,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: RADIUS.card,
        backgroundColor: F.accentSoft,
    },
    balanceOwed: {
        flex: 1,
        color: F.accent,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15,
    },
    item: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        padding: 14,
        borderRadius: 14,
    },
    itemPressed: { backgroundColor: 'rgba(255,255,255,0.05)' },
    itemLabel: {
        color: '#E7EBF0',
        fontFamily: 'Inter_500Medium',
        fontSize: 15.5,
    },
    itemSpacer: { flex: 1 },
    divider: {
        height: 1,
        backgroundColor: F.hairline,
        marginVertical: 6,
        marginHorizontal: 12,
    },
    settleBtn: {
        height: 52,
        marginHorizontal: 12,
        marginTop: 10,
        borderRadius: RADIUS.buttonLg,
        backgroundColor: F.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    settleLabel: {
        color: F.onAccent,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 16,
    },
    removeBtn: {
        height: 44,
        marginTop: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    removeLabel: {
        color: F.danger,
        fontFamily: 'Inter_500Medium',
        fontSize: 14.5,
    },
});

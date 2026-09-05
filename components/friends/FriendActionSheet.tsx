/**
 * components/friends/FriendActionSheet.tsx
 *
 * The overflow menu for a friend row. Opened imperatively via a typed ref, the
 * same convention as components/SettleUpSheet.tsx.
 *
 * Uses plain <BottomSheet>, not <BottomSheetModal> — app/(tabs)/friends.tsx
 * does not mount a BottomSheetModalProvider, and the Modal variant throws
 * "BottomSheetModalInternalContext cannot be null" without one.
 *
 * The design's menu has five items. Two of them, "View profile" and "Start
 * chat", are deliberately absent: the app has no user-profile screen and no
 * 1:1 messaging, so both would be dead ends. See the reconciliation notes.
 */

import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import BottomSheet, {
    BottomSheetBackdrop,
    type BottomSheetBackdropProps,
    BottomSheetView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { DollarSign, Target, Trash2, Users } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import { FriendAvatar } from './FriendAvatar';
import { F } from './friendsTokens';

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

export const FriendActionSheet = forwardRef<
    FriendActionSheetRef,
    {
        copy: FriendActionCopy;
        onShareGoal: (friend: FriendRowData) => void;
        // Null when the feature is gated out of navigation (see lib/featureGates).
        onSplitBill: ((friend: FriendRowData) => void) | null;
        onAddFamily: ((friend: FriendRowData) => void) | null;
        onRemove: (friend: FriendRowData) => void;
    }
>(function FriendActionSheet({ copy, onShareGoal, onSplitBill, onAddFamily, onRemove }, ref) {
    const sheetRef = useRef<BottomSheet>(null);
    const [friend, setFriend] = useState<FriendRowData | null>(null);

    useImperativeHandle(ref, () => ({
        open: (next: FriendRowData) => {
            setFriend(next);
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }));

    // Four items + header since the add-as-family entry landed.
    const snapPoints = useMemo(() => ['50%'], []);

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

    return (
        <BottomSheet
            ref={sheetRef}
            index={-1}
            snapPoints={snapPoints}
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
                            size={46}
                        />
                        <View style={styles.headerText}>
                            <Text style={styles.headerName} numberOfLines={1} translate={false}>
                                {friend.nickname?.trim() || friend.full_name || `@${friend.username}`}
                            </Text>
                            <Text style={styles.headerUser} numberOfLines={1} translate={false}>
                                {`@${friend.username}`}
                            </Text>
                        </View>
                    </View>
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

                <ActionItem
                    label={copy.removeFriend}
                    icon={<Trash2 size={21} color={F.danger} strokeWidth={1.8} />}
                    onPress={() => run(onRemove)}
                    destructive
                />
            </BottomSheetView>
        </BottomSheet>
    );
});

function ActionItem({
    label,
    icon,
    onPress,
    destructive = false,
}: {
    label: string;
    icon: React.ReactNode;
    onPress: () => void;
    destructive?: boolean;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
        >
            {icon}
            <Text style={[styles.itemLabel, destructive && styles.itemLabelDestructive]}>
                {label}
            </Text>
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
        fontSize: 16,
    },
    headerUser: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        marginTop: 2,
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
    itemLabelDestructive: {
        color: F.danger,
        fontFamily: 'Inter_600SemiBold',
    },
    divider: {
        height: 1,
        backgroundColor: F.hairline,
        marginVertical: 6,
        marginHorizontal: 12,
    },
});

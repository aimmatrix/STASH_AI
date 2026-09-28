/**
 * components/friends/ShareGoalSheet.tsx
 *
 * "Share a goal" from a friend's action sheet. The app already has the reverse
 * flow (open a goal → pick friends, components/InviteFriendsToGoalSheet.tsx);
 * this is the friend-first direction the redesign asks for, so it picks the
 * goal instead of the person.
 *
 * Sends the same `send_goal_invite` RPC and fires the same best-effort
 * `notify-goal-invite` push, so the recipient's experience is identical
 * whichever direction the invite came from.
 */

import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import BottomSheet, {
    BottomSheetBackdrop,
    type BottomSheetBackdropProps,
    BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Check, Target } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import type { FriendRow as FriendRowData } from '../../hooks/useFriends';
import { F, RADIUS } from './friendsTokens';
import { trackFriendsUsed } from '../../lib/friendsTracking';

export interface ShareGoalSheetRef {
    open: (friend: FriendRowData) => void;
    close: () => void;
}

export interface ShareGoalCopy {
    /** "Share a goal with {name}" — receives the friend's display name. */
    title: (name: string) => string;
    subtitle: string;
    /** Shown when the user has no shared goals to invite into. */
    emptyTitle: string;
    emptyBody: string;
    /** Chip on a goal the friend is already part of. */
    alreadyIn: string;
    /** Toast on success — receives the goal name. */
    invited: (goalName: string) => string;
    failed: string;
}

interface GoalOption {
    id: string;
    name: string;
    emoji: string | null;
    friendIsMember: boolean;
}

export const ShareGoalSheet = forwardRef<
    ShareGoalSheetRef,
    { copy: ShareGoalCopy; onResult: (message: string) => void }
>(function ShareGoalSheet({ copy, onResult }, ref) {
    const { user } = useAuth();
    const sheetRef = useRef<BottomSheet>(null);
    const [friend, setFriend] = useState<FriendRowData | null>(null);
    const [goals, setGoals] = useState<GoalOption[]>([]);
    const [loading, setLoading] = useState(false);
    const [sendingId, setSendingId] = useState<string | null>(null);

    const snapPoints = useMemo(() => ['62%'], []);

    const loadGoals = useCallback(
        async (target: FriendRowData) => {
            const me = user?.id;
            if (!me) return;
            setLoading(true);
            try {
                const [goalsRes, contribRes] = await Promise.all([
                    supabase
                        .from('goals')
                        .select('id, name, emoji, user_id, is_shared')
                        .is('completed_at', null),
                    supabase.from('goal_contributors').select('goal_id, user_id'),
                ]);

                if (goalsRes.error || contribRes.error) {
                    setGoals([]);
                    return;
                }

                const rows = (goalsRes.data ?? []) as {
                    id: string;
                    name: string;
                    emoji: string | null;
                    user_id: string;
                    is_shared: boolean | null;
                }[];
                const contributors = (contribRes.data ?? []) as { goal_id: string; user_id: string }[];

                const membersByGoal = new Map<string, Set<string>>();
                const addMember = (goalId: string, userId: string) => {
                    let set = membersByGoal.get(goalId);
                    if (!set) {
                        set = new Set<string>();
                        membersByGoal.set(goalId, set);
                    }
                    set.add(userId);
                };
                for (const g of rows) addMember(g.id, g.user_id);
                for (const c of contributors) addMember(c.goal_id, c.user_id);

                // Only goals I'm actually part of can be shared onward. Solo
                // goals are included — inviting someone is how a goal becomes
                // shared in the first place.
                setGoals(
                    rows
                        .filter((g) => membersByGoal.get(g.id)?.has(me))
                        .map((g) => ({
                            id: g.id,
                            name: g.name,
                            emoji: g.emoji,
                            friendIsMember: membersByGoal.get(g.id)?.has(target.user_id) ?? false,
                        })),
                );
            } catch {
                setGoals([]);
            } finally {
                setLoading(false);
            }
        },
        [user?.id],
    );

    useImperativeHandle(ref, () => ({
        open: (next: FriendRowData) => {
            setFriend(next);
            setGoals([]);
            setSendingId(null);
            sheetRef.current?.expand();
            void loadGoals(next);
        },
        close: () => sheetRef.current?.close(),
    }));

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

    const invite = useCallback(
        async (goal: GoalOption) => {
            if (!friend || sendingId) return;
            setSendingId(goal.id);
            try {
                const { data, error } = await supabase.rpc('send_goal_invite', {
                    p_goal_id: goal.id,
                    p_recipient_id: friend.user_id,
                });
                const result = (data ?? null) as
                    | { ok: boolean; code?: string; invite_id?: string }
                    | null;

                if (error || !result?.ok || !result.invite_id) {
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
                    onResult(copy.failed);
                    return;
                }

                // Best-effort push; the edge function re-checks the sender.
                supabase.functions
                    .invoke('notify-goal-invite', { body: { invite_id: result.invite_id } })
                    .catch(() => { /* push is best-effort */ });

                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
                sheetRef.current?.close();
                trackFriendsUsed('goal_share', 1);
                onResult(copy.invited(goal.name));
            } catch {
                onResult(copy.failed);
            } finally {
                setSendingId(null);
            }
        },
        [friend, sendingId, copy, onResult],
    );

    const friendName = friend
        ? friend.nickname?.trim() || friend.full_name || `@${friend.username}`
        : '';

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
            <BottomSheetScrollView
                contentContainerStyle={styles.body}
                showsVerticalScrollIndicator={false}
            >
                <Text style={styles.title} translate={false}>
                    {copy.title(friendName)}
                </Text>
                <Text style={styles.subtitle}>{copy.subtitle}</Text>

                {loading ? (
                    <View style={styles.centre}>
                        <ActivityIndicator color={F.accent} />
                    </View>
                ) : goals.length === 0 ? (
                    <View style={styles.centre}>
                        <Text style={styles.emptyTitle}>{copy.emptyTitle}</Text>
                        <Text style={styles.emptyBody}>{copy.emptyBody}</Text>
                    </View>
                ) : (
                    <View style={styles.list}>
                        {goals.map((goal) => (
                            <Pressable
                                key={goal.id}
                                onPress={() => { if (!goal.friendIsMember) void invite(goal); }}
                                disabled={goal.friendIsMember || sendingId !== null}
                                accessibilityRole="button"
                                accessibilityLabel={goal.name}
                                accessibilityState={{ disabled: goal.friendIsMember }}
                                style={({ pressed }) => [
                                    styles.goal,
                                    pressed && !goal.friendIsMember && styles.goalPressed,
                                    goal.friendIsMember && styles.goalDisabled,
                                ]}
                            >
                                <View style={styles.goalIcon}>
                                    {goal.emoji ? (
                                        <Text style={styles.goalEmoji} translate={false}>
                                            {goal.emoji}
                                        </Text>
                                    ) : (
                                        <Target size={20} color={F.accent} strokeWidth={1.8} />
                                    )}
                                </View>

                                <Text style={styles.goalName} numberOfLines={1} translate={false}>
                                    {goal.name}
                                </Text>

                                {goal.friendIsMember ? (
                                    <View style={styles.chip}>
                                        <Check size={13} color={F.textSecondary} strokeWidth={2.4} />
                                        <Text style={styles.chipText}>{copy.alreadyIn}</Text>
                                    </View>
                                ) : sendingId === goal.id ? (
                                    <ActivityIndicator size="small" color={F.accent} />
                                ) : null}
                            </Pressable>
                        ))}
                    </View>
                )}
            </BottomSheetScrollView>
        </BottomSheet>
    );
});

const styles = StyleSheet.create({
    background: { backgroundColor: F.surface },
    handle: { backgroundColor: '#4B5563' },
    body: { paddingHorizontal: 20, paddingBottom: 28 },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 19,
    },
    subtitle: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 14,
        marginTop: 6,
        marginBottom: 18,
    },
    centre: { alignItems: 'center', paddingVertical: 32, gap: 8 },
    emptyTitle: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 16,
    },
    emptyBody: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 14,
        textAlign: 'center',
        maxWidth: 260,
        lineHeight: 21,
    },
    list: { gap: 10 },
    goal: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        padding: 13,
        borderRadius: RADIUS.row,
        backgroundColor: F.surfaceRaised,
    },
    goalPressed: { backgroundColor: F.surfacePressed },
    goalDisabled: { opacity: 0.55 },
    goalIcon: {
        width: 42,
        height: 42,
        borderRadius: RADIUS.avatarSm,
        backgroundColor: F.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    goalEmoji: { fontSize: 20 },
    goalName: {
        flex: 1,
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15.5,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        height: 28,
        paddingHorizontal: 10,
        borderRadius: RADIUS.chip,
        backgroundColor: F.neutralChip,
        flexShrink: 0,
    },
    chipText: {
        color: F.textSecondary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 12,
    },
});

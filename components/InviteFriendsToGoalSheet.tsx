// components/InviteFriendsToGoalSheet.tsx
//
// Bottom sheet on shared-goal detail that lets the goal owner / contributor
// pick from their accepted friends and send each one an in-app `goal_invite`.
// Each successful send fires the existing `notify-goal-invite` push so the
// recipient gets a push *and* a row in their Friends tab to accept / decline.
//
// Friends who are already members of the goal are shown but disabled.
//
// Uses the plain <BottomSheet> (not <BottomSheetModal>) to match the rest of
// goals/[id].tsx — the screen does not mount a BottomSheetModalProvider, so
// the Modal variant would crash with "BottomSheetModalInternalContext cannot
// be null".

import BottomSheet, { BottomSheetBackdrop, BottomSheetBackdropProps, BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import { AlertTriangle, Search, Send, UserPlus } from 'lucide-react-native';
import React, { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';
import { supabase } from '../lib/supabase';
import { FriendPicker } from './FriendPicker';
import { trackFriendsUsed } from '../lib/friendsTracking';
import { ResetOnResize } from './ResetOnResize';

export interface InviteFriendsToGoalSheetRef {
    open: () => void;
    close: () => void;
}

interface Props {
    goalId: string;
    goalName: string;
    /** user_ids that are already in the goal (creator + contributors). */
    existingMemberIds: string[];
    onInvitesSent?: (count: number) => void;
}

export const InviteFriendsToGoalSheet = forwardRef<InviteFriendsToGoalSheetRef, Props>(
    function InviteFriendsToGoalSheet({ goalId, goalName, existingMemberIds, onInvitesSent }, ref) {
        const sheetRef = useRef<BottomSheet>(null);
        const [selected, setSelected] = useState<string[]>([]);
        const [sending, setSending] = useState(false);
        const [feedback, setFeedback] = useState<string | null>(null);
        const [searchQuery, setSearchQuery] = useState('');

        useImperativeHandle(ref, () => ({
            open: () => {
                setSelected([]);
                setFeedback(null);
                setSearchQuery('');
                sheetRef.current?.expand();
            },
            close: () => sheetRef.current?.close(),
        }));

        const snapPoints = useMemo(() => ['70%'], []);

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

        const toggle = useCallback((userId: string) => {
            setSelected((prev) =>
                prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
            );
        }, []);

        const sendInvites = useCallback(async () => {
            if (selected.length === 0 || sending) return;
            setSending(true);
            setFeedback(null);

            let sent = 0;
            let failed = 0;
            let alreadyPending = 0;

            // Parallel sends (mirrors GoalBottomSheet's Promise.all pattern for
            // creation-time invites) instead of a serial for...of — N recipients
            // no longer costs N round-trips end to end.
            const outcomes = await Promise.allSettled(
                selected.map((recipientId) => supabase.rpc('send_goal_invite', {
                    p_goal_id: goalId,
                    p_recipient_id: recipientId,
                })),
            );

            for (const outcome of outcomes) {
                if (outcome.status === 'rejected') {
                    failed += 1;
                    continue;
                }
                const { data, error } = outcome.value;
                if (error || !data) {
                    failed += 1;
                    continue;
                }
                const result = data as { ok: boolean; code?: string; invite_id?: string; result?: string };
                if (result.ok && result.invite_id) {
                    sent += 1;
                    // Fire-and-forget push, per recipient. The notify edge
                    // function double-checks sender_id === auth.uid so we
                    // can't spam.
                    supabase.functions
                        .invoke('notify-goal-invite', { body: { invite_id: result.invite_id } })
                        .catch(() => { /* push is best-effort */ });
                } else if (result.code === 'already_pending') {
                    alreadyPending += 1;
                } else {
                    failed += 1;
                }
            }

            setSending(false);
            trackFriendsUsed('goal_invite', sent);
            const parts: string[] = [];
            if (sent > 0) parts.push(`${sent} invite${sent === 1 ? '' : 's'} sent`);
            if (alreadyPending > 0) parts.push(`${alreadyPending} already pending`);
            if (failed > 0) parts.push(`${failed} failed`);
            setFeedback(parts.join(' · ') || 'Nothing happened');

            if (sent > 0) {
                onInvitesSent?.(sent);
                setTimeout(() => sheetRef.current?.close(), 1200);
            }
        }, [selected, sending, goalId, onInvitesSent]);

        // Two full translated strings rather than English string-concatenation
        // pluralization — matches how other counted strings in the codebase
        // interpolate (see app/profile/referrals.tsx's `{count}` template).
        const sendInvitesLabel = selected.length === 1
            ? translateUiString('Send 1 invite')
            : translateUiString('Send {n} invites').replace('{n}', String(selected.length));

        return (
            <ResetOnResize>
            <BottomSheet
                ref={sheetRef}
                index={-1}
                snapPoints={snapPoints}
                enablePanDownToClose
                backdropComponent={renderBackdrop}
                handleIndicatorStyle={{ backgroundColor: '#4B5563' }}
                backgroundStyle={{ backgroundColor: '#111827' }}
            >
                <View style={styles.body}>
                    <View style={styles.header}>
                        <View style={styles.headerIconBox}>
                            <UserPlus size={22} color="#10B981" strokeWidth={2.2} />
                        </View>
                        <View style={styles.headerText}>
                            <Text style={styles.title} numberOfLines={1}>
                                Invite friends to "{goalName}"
                            </Text>
                            <Text style={styles.subtitle}>
                                Pick from your friends — they'll get a push notification and an in-app invite to accept.
                            </Text>
                        </View>
                    </View>

                    <View style={styles.searchWrap}>
                        <Search size={18} color="#6B7280" strokeWidth={2.2} />
                        <BottomSheetTextInput
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            placeholder={translateUiString("Search friends...")}
                            placeholderTextColor="#6B7280"
                            style={styles.searchInput}
                            autoCorrect={false}
                            autoCapitalize="none"
                            returnKeyType="search"
                        />
                    </View>

                    <BottomSheetScrollView
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <FriendPicker
                            selectedUserIds={selected}
                            onToggle={toggle}
                            disabledUserIds={existingMemberIds}
                            disabledTag="In goal"
                            searchQuery={searchQuery}
                            emptyHint="Tap Friends on your Dashboard to add friends first, then come back to invite them."
                        />
                    </BottomSheetScrollView>

                    {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}

                    {/* Green fill lives on the inner View, not the Pressable: a
                        Pressable's own backgroundColor does not paint on iOS Fabric
                        (RN 0.81 New Arch), which made this CTA render dark-on-dark.
                        Views paint reliably. */}
                    <Pressable
                        onPress={sendInvites}
                        disabled={selected.length === 0 || sending}
                        style={({ pressed }) => [
                            styles.ctaWrap,
                            pressed && !(selected.length === 0 || sending) && styles.ctaPressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={
                            selected.length === 0
                                ? translateUiString('Pick at least one friend')
                                : sendInvitesLabel
                        }
                    >
                        <View style={[styles.cta, (selected.length === 0 || sending) && styles.ctaDisabled]}>
                            {sending ? (
                                <ActivityIndicator color="#051310" />
                            ) : selected.length === 0 ? (
                                <>
                                    <AlertTriangle size={16} color="#9CA3AF" strokeWidth={2.2} />
                                    <Text style={[styles.ctaText, styles.ctaTextDisabled]}>
                                        Pick at least one friend
                                    </Text>
                                </>
                            ) : (
                                <>
                                    <Send size={16} color="#051310" strokeWidth={2.5} />
                                    <Text style={styles.ctaText}>
                                        {sendInvitesLabel}
                                    </Text>
                                </>
                            )}
                        </View>
                    </Pressable>
                </View>
            </BottomSheet>
            </ResetOnResize>
        );
    },
);

const styles = StyleSheet.create({
    body: {
        flex: 1,
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 24,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        marginBottom: 18,
    },
    headerIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#10B98115',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerText: {
        flex: 1,
        minWidth: 0,
        gap: 6,
    },
    title: {
        fontSize: 19,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: 'transparent',
        marginBottom: 14,
    },
    searchInput: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        // BottomSheetTextInput bypasses our TextInput wrapper, so pin
        // letterSpacing here too (Fabric placeholder-spacing bug — see
        // components/TextInput.tsx).
        letterSpacing: 0,
        padding: 0,
        margin: 0,
    },
    scrollContent: {
        paddingBottom: 12,
        flexGrow: 1,
    },
    feedback: {
        fontSize: 13,
        color: '#9CA3AF',
        textAlign: 'center',
        marginBottom: 8,
        fontFamily: 'Inter_500Medium',
    },
    ctaWrap: {
        marginTop: 12,
    },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        paddingVertical: 14,
        borderRadius: 14,
    },
    ctaDisabled: {
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    ctaPressed: {
        opacity: 0.85,
    },
    ctaText: {
        color: '#051310',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    ctaTextDisabled: {
        color: '#9CA3AF',
    },
});

import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Check, Users, X } from 'lucide-react-native';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { useCurrency } from '../context/CurrencyContext';
import { emitGoalsChanged } from '../lib/goals';
import { supabase } from '../lib/supabase';
import { respondToGoalInvite, useGoalInvites } from '../hooks/useGoalInvites';
import { resolveDisplayName } from '../lib/userDisplay';

const JOIN_GOAL_INPUT_ACCESSORY_ID = 'joinGoalInput';

export interface JoinGoalSheetRef {
    /** Pass a pre-filled code (e.g. from a deep link) to skip manual entry. */
    open: (prefillCode?: string) => void;
    close: () => void;
}

interface JoinGoalSheetProps {
    onJoined: (goalId?: string) => void;
    onUpgradeNeeded: () => void;
}

// FIX 3: preview data shape returned by get_goal_preview_by_code RPC
interface GoalPreview {
    goal_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    percent_complete: number;
}

export const JoinGoalSheet = forwardRef<JoinGoalSheetRef, JoinGoalSheetProps>(
    function JoinGoalSheet({ onJoined, onUpgradeNeeded }, ref) {
        const router = useRouter();
        const { currencySymbol } = useCurrency();
        const [code, setCode] = useState('');
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState<string | null>(null);
        const [joinedGoalName, setJoinedGoalName] = useState<string | null>(null);
        const [joinedGoalEmoji, setJoinedGoalEmoji] = useState<string>('🎯');
        const [joinedGoalId, setJoinedGoalId] = useState<string | null>(null);
        const { data: invitesData, refresh: refreshInvites } = useGoalInvites();
        const [respondingInviteId, setRespondingInviteId] = useState<string | null>(null);

        // FIX 3: goal preview state
        const [preview, setPreview] = useState<GoalPreview | null>(null);
        const [previewLoading, setPreviewLoading] = useState(false);
        const previewDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

        const bottomSheetRef = useRef<BottomSheet>(null);
        const inputRef = useRef<any>(null);
        const focusInput = () => {
            requestAnimationFrame(() => inputRef.current?.focus());
        };

        // FIX 3: fetch goal preview once code reaches 6 chars
        const fetchPreview = async (fullCode: string) => {
            setPreviewLoading(true);
            setPreview(null);
            try {
                const { data } = await supabase.rpc('get_goal_preview_by_code', {
                    p_invite_code: fullCode,
                });
                if (data && !data.error) {
                    setPreview(data as GoalPreview);
                }
            } catch {
                // Preview fetch failure is non-fatal — the join can still proceed
            } finally {
                setPreviewLoading(false);
            }
        };

        useImperativeHandle(ref, () => ({
            open: (prefillCode?: string) => {
                const initial = prefillCode
                    ? prefillCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
                    : '';
                setCode(initial);
                setError(null);
                setJoinedGoalName(null);
                setJoinedGoalId(null);
                setPreview(null);
                setPreviewLoading(false);
                // snapToIndex(0) is more deterministic than expand() on RN-Web —
                // expand() relies on internal animated-value state that can be
                // half-initialized when this is called immediately after mount.
                bottomSheetRef.current?.snapToIndex(0);
                // If we have a full prefill code, immediately fetch the preview
                if (initial.length === 6) {
                    fetchPreview(initial);
                } else if (!initial) {
                    // No prefill — focus for manual entry
                    setTimeout(focusInput, 350);
                }
            },
            close: () => {
                Keyboard.dismiss();
                bottomSheetRef.current?.close();
            },
        }));

        const handleCodeChange = (text: string) => {
            const cleaned = text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
            setCode(cleaned);
            if (error) setError(null);

            // FIX 3: debounce preview fetch when user finishes typing the 6th char
            if (previewDebounceRef.current) clearTimeout(previewDebounceRef.current);
            if (cleaned.length === 6) {
                setPreview(null);
                previewDebounceRef.current = setTimeout(() => fetchPreview(cleaned), 300);
            } else {
                setPreview(null);
                setPreviewLoading(false);
            }
        };

        const handleJoin = async () => {
            if (code.length < 6) {
                setError('Please enter the full 6-character code.');
                return;
            }

            Keyboard.dismiss();
            setLoading(true);
            setError(null);

            try {
                const { data, error: rpcError } = await supabase.rpc('join_shared_goal', {
                    p_invite_code: code,
                });

                if (rpcError) {
                    setError('Something went wrong. Please try again.');
                    return;
                }

                switch (data?.error) {
                    case 'invalid_code':
                        setError('That code doesn\'t match any shared goal. Double-check and try again.');
                        break;

                    case 'own_goal':
                        setError('That\'s your own goal — you\'re already the creator.');
                        break;

                    case 'already_member':
                        // Treat as success — navigate them to the goal
                        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        setJoinedGoalEmoji(data.goal_emoji || '🎯');
                        setJoinedGoalName(data.goal_name);
                        setJoinedGoalId(data.goal_id || null);
                        emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                        await Promise.resolve(onJoined(data.goal_id));
                        break;

                    case 'free_tier_limit':
                        // Close sheet and show paywall
                        bottomSheetRef.current?.close();
                        setTimeout(() => onUpgradeNeeded(), 300);
                        break;

                    default:
                        if (data?.success) {
                            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setJoinedGoalEmoji(data.goal_emoji || '🎯');
                            setJoinedGoalName(data.goal_name);
                            setJoinedGoalId(data.goal_id || null);
                            emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                            await Promise.resolve(onJoined(data.goal_id));
                        } else {
                            setError('Something went wrong. Please try again.');
                        }
                }
            } catch {
                setError('Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
        };

        const handleInviteResponse = async (inviteId: string, accept: boolean, goalName: string, emoji?: string) => {
            setRespondingInviteId(inviteId);
            const res = await respondToGoalInvite(inviteId, accept);
            setRespondingInviteId(null);
            if (!res.ok) {
                if (res.code === 'free_tier_limit') {
                    // Server sends the limit message; this pairs with a
                    // server-side change shipping separately.
                    Alert.alert('Pro Required', res.message || 'Free accounts can join 1 shared goal. Upgrade to Pro for unlimited shared goals.');
                } else {
                    Alert.alert('Could not respond to invite', res.message || 'Something went wrong. Please try again.');
                }
                return;
            }
            await refreshInvites();
            if (accept) {
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setJoinedGoalEmoji(emoji || '🎯');
                setJoinedGoalName(goalName);
                setJoinedGoalId(res.goal_id || null);
                emitGoalsChanged({ reason: 'joined', goalId: res.goal_id });
                await Promise.resolve(onJoined(res.goal_id));
            }
        };

        // FIX 3: format a currency amount compactly using the app's currency symbol
        const formatAmount = (amount: number) => {
            if (amount >= 1000) {
                return `${currencySymbol}${(amount / 1000).toFixed(1).replace(/\.0$/, '')}k`;
            }
            return `${currencySymbol}${amount.toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
        };

        return (
            <>
            <BottomSheet
                ref={bottomSheetRef}
                index={-1}
                snapPoints={['70%', '92%']}
                enablePanDownToClose
                backgroundStyle={styles.sheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="extend"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                >
                    {joinedGoalName ? (
                        // ── Success state ──────────────────────────────────────────────────
                        <View style={styles.successContainer}>
                            <Text style={styles.successEmoji}>{joinedGoalEmoji}</Text>
                            <Text style={styles.successTitle}>You're in!</Text>
                            <Text style={styles.successSubtitle}>
                                You've joined{' '}
                                <Text style={styles.successGoalName}>{joinedGoalName}</Text>.
                                {'\n'}Tap the goal to see the group and contribute.
                            </Text>
                            <Pressable
                                style={styles.viewGoalsButton}
                                onPress={() => {
                                    Keyboard.dismiss();
                                    bottomSheetRef.current?.close();
                                    // Navigate to the joined goal's detail page
                                    // if we have an id; otherwise just close.
                                    if (joinedGoalId) {
                                        // Small delay so the close animation
                                        // can start before the route changes.
                                        setTimeout(() => {
                                            router.push({
                                                pathname: '/(tabs)/goals/[id]',
                                                params: { id: joinedGoalId },
                                            });
                                        }, 150);
                                    }
                                }}
                            >
                                <Text style={styles.viewGoalsButtonText}>View Goal</Text>
                            </Pressable>
                        </View>
                    ) : (
                        // ── Code entry ─────────────────────────────────────────────────────
                        <>
                            {/* Header */}
                            <View style={styles.header}>
                                <View style={styles.headerLeft}>
                                    <Users color="#10B981" size={20} />
                                    <Text style={styles.title}>Join a Shared Goal</Text>
                                </View>
                                <Pressable
                                    onPress={() => {
                                        Keyboard.dismiss();
                                        bottomSheetRef.current?.close();
                                    }}
                                    style={styles.cancelButton}
                                >
                                    <Text style={styles.cancelButtonText}>Cancel</Text>
                                </Pressable>
                            </View>

                            <Text style={styles.subtitle}>
                                Enter the 6-character code your friend shared with you
                            </Text>

                            {/* Pending invites (friend-to-friend) — listed above the code entry */}
                            {invitesData.incoming.length > 0 ? (
                                <View style={styles.invitesSection}>
                                    <Text style={styles.invitesHeader}>
                                        Your invites ({invitesData.incoming.length})
                                    </Text>
                                    {invitesData.incoming.map((inv) => {
                                        // Prefer nickname (when the invites
                                        // RPC eventually surfaces it) over
                                        // @username over full_name. The helper
                                        // degrades gracefully when nickname is
                                        // absent from this fixed-shape RPC.
                                        const resolved = resolveDisplayName(
                                            {
                                                nickname: (inv as { sender_nickname?: string | null }).sender_nickname ?? null,
                                                username: inv.sender_username,
                                                full_name: inv.sender_full_name,
                                            },
                                            '',
                                        ).trim();
                                        const senderLabel = resolved
                                            ? (resolved === inv.sender_username ? `@${resolved}` : resolved)
                                            : 'A friend';
                                        const busy = respondingInviteId === inv.invite_id;
                                        return (
                                            <View key={inv.invite_id} style={styles.inviteRow}>
                                                <View style={{ flex: 1 }}>
                                                    <Text style={styles.inviteGoal} numberOfLines={1}>
                                                        {inv.goal_name}
                                                    </Text>
                                                    <Text style={styles.inviteSender}>
                                                        {senderLabel} invited you
                                                    </Text>
                                                </View>
                                                <Pressable
                                                    onPress={() => handleInviteResponse(inv.invite_id, true, inv.goal_name)}
                                                    disabled={busy}
                                                    style={styles.inviteAccept}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Accept invite to ${inv.goal_name}`}
                                                >
                                                    <Check size={16} color="#000000" />
                                                </Pressable>
                                                <Pressable
                                                    onPress={() => handleInviteResponse(inv.invite_id, false, inv.goal_name)}
                                                    disabled={busy}
                                                    style={styles.inviteDecline}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Decline invite to ${inv.goal_name}`}
                                                >
                                                    <X size={16} color="#EF4444" />
                                                </Pressable>
                                            </View>
                                        );
                                    })}
                                </View>
                            ) : null}

                            {/* Code entry area — hidden input overlaid on visual boxes */}
                            <View style={styles.codeArea}>
                                <View
                                    style={styles.codeRow}
                                    pointerEvents="none"
                                >
                                    {Array.from({ length: 6 }).map((_, i) => (
                                        <View
                                            key={i}
                                            style={[
                                                styles.codeBox,
                                                i < code.length && styles.codeBoxFilled,
                                                i === code.length && code.length < 6 && styles.codeBoxCursor,
                                                !!error && styles.codeBoxError,
                                            ]}
                                        >
                                            <Text style={styles.codeChar}>{code[i] || ''}</Text>
                                        </View>
                                    ))}
                                </View>

                                {/* Transparent overlay input — captures keyboard, renders nothing */}
                                <BottomSheetTextInput
                                    ref={inputRef}
                                    style={styles.hiddenInput}
                                    value={code}
                                    onChangeText={handleCodeChange}
                                    maxLength={6}
                                    autoCapitalize="characters"
                                    autoCorrect={false}
                                    spellCheck={false}
                                    keyboardType="default"
                                    onSubmitEditing={handleJoin}
                                    returnKeyType="join"
                                    contextMenuHidden={false}
                                    selectTextOnFocus
                                    underlineColorAndroid="transparent"
                                    editable={!loading}
                                    inputAccessoryViewID={JOIN_GOAL_INPUT_ACCESSORY_ID}
                                />
                            </View>

                            {/* Inline error message */}
                            {error ? (
                                <Text style={styles.errorText}>{error}</Text>
                            ) : (
                                <Text style={styles.hintText}>
                                    Tap the boxes above and start typing
                                </Text>
                            )}

                            {/* FIX 3: Goal progress preview — shown when code is complete */}
                            {code.length === 6 && (
                                previewLoading ? (
                                    <View style={styles.previewCard}>
                                        <ActivityIndicator size="small" color="#10B981" />
                                        <Text style={styles.previewLoadingText}>Looking up goal…</Text>
                                    </View>
                                ) : preview ? (
                                    <View style={styles.previewCard}>
                                        <View style={styles.previewHeader}>
                                            <Text style={styles.previewEmoji}>{preview.emoji}</Text>
                                            <View style={styles.previewInfo}>
                                                <Text style={styles.previewName} numberOfLines={1}>
                                                    {preview.name}
                                                </Text>
                                                <Text style={styles.previewProgress}>
                                                    {preview.percent_complete}% complete · {formatAmount(preview.current_amount)} of {formatAmount(preview.target_amount)}
                                                </Text>
                                            </View>
                                        </View>
                                        {/* Progress bar */}
                                        <View style={styles.progressBarTrack}>
                                            <View
                                                style={[
                                                    styles.progressBarFill,
                                                    { width: `${Math.min(preview.percent_complete, 100)}%` as any },
                                                ]}
                                            />
                                        </View>
                                    </View>
                                ) : null
                            )}

                            {/* Tracking-only notice */}
                            <View style={styles.trackingNotice}>
                                <Text style={styles.trackingNoticeText}>
                                    📊 Contributions are for tracking only — no real money moves yet.
                                </Text>
                            </View>

                            {/* Join button */}
                            <Pressable
                                style={[
                                    styles.joinButton,
                                    (loading || code.length < 6) && styles.joinButtonDisabled,
                                ]}
                                onPress={handleJoin}
                                disabled={loading || code.length < 6}
                            >
                                {loading ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.joinButtonText}>Join Goal</Text>
                                )}
                            </Pressable>
                        </>
                    )}
                </BottomSheetScrollView>
            </BottomSheet>
            <KeyboardDoneBar nativeID={JOIN_GOAL_INPUT_ACCESSORY_ID} />
            </>
        );
    }
);

JoinGoalSheet.displayName = 'JoinGoalSheet';

const styles = StyleSheet.create({
    sheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    content: {
        padding: 24,
        gap: 20,
        paddingBottom: 40,
    },
    // ── Header ──────────────────────────────────────────────────────────────
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    cancelButton: {
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    cancelButtonText: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    subtitle: {
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
        marginTop: -8,
    },
    // ── Code entry ───────────────────────────────────────────────────────────
    codeArea: {
        position: 'relative',
        height: 64,
        marginVertical: 4,
    },
    codeRow: {
        flexDirection: 'row',
        gap: 10,
        height: 64,
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeBox: {
        flex: 1,
        height: 60,
        borderRadius: 12,
        backgroundColor: '#111827',
        borderWidth: 1.5,
        borderColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeBoxFilled: {
        borderColor: '#10B981',
        backgroundColor: '#10B98112',
    },
    codeBoxCursor: {
        borderColor: '#10B981',
        borderWidth: 2,
    },
    codeBoxError: {
        borderColor: '#EF4444',
        backgroundColor: '#EF444410',
    },
    codeChar: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 0,
    },
    hiddenInput: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        opacity: 0.02,
        color: 'transparent',
        backgroundColor: 'transparent',
    },
    // ── Hints & errors ───────────────────────────────────────────────────────
    hintText: {
        fontSize: 13,
        color: '#555555',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
    },
    errorText: {
        fontSize: 13,
        color: '#EF4444',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginTop: -8,
    },
    // ── Friend-to-friend invites ────────────────────────────────────────────
    invitesSection: {
        gap: 8,
        marginTop: -8,
    },
    invitesHeader: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    inviteRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B98140',
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    inviteGoal: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    inviteSender: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    inviteAccept: {
        backgroundColor: '#10B981',
        borderRadius: 999,
        width: 30,
        height: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    inviteDecline: {
        borderWidth: 1,
        borderColor: '#EF4444',
        borderRadius: 999,
        width: 30,
        height: 30,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // ── FIX 3: Goal preview card ─────────────────────────────────────────────
    previewCard: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B98140',
        padding: 14,
        gap: 10,
    },
    previewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    previewEmoji: {
        fontSize: 32,
    },
    previewInfo: {
        flex: 1,
        gap: 2,
    },
    previewName: {
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    previewProgress: {
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        color: '#10B981',
    },
    previewLoadingText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 4,
    },
    progressBarTrack: {
        height: 6,
        backgroundColor: '#374151',
        borderRadius: 3,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: 6,
        backgroundColor: '#10B981',
        borderRadius: 3,
    },
    trackingNotice: {
        backgroundColor: '#1E3A2F',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#10B98140',
        marginTop: -4,
    },
    trackingNoticeText: {
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
        textAlign: 'center',
    },
    // ── Join button ──────────────────────────────────────────────────────────
    joinButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    joinButtonDisabled: {
        opacity: 0.4,
    },
    joinButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    // ── Success state ────────────────────────────────────────────────────────
    successContainer: {
        alignItems: 'center',
        paddingVertical: 16,
        gap: 12,
    },
    successEmoji: {
        fontSize: 64,
        marginBottom: 4,
    },
    successTitle: {
        fontSize: 26,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    successSubtitle: {
        fontSize: 15,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
    },
    successGoalName: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    viewGoalsButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 48,
        marginTop: 8,
    },
    viewGoalsButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
});

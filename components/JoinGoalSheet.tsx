import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Users } from 'lucide-react-native';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Keyboard,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { emitGoalsChanged } from '../lib/goals';
import { supabase } from '../lib/supabase';

const JOIN_GOAL_INPUT_ACCESSORY_ID = 'joinGoalInput';

export interface JoinGoalSheetRef {
    /** Pass a pre-filled code (e.g. from a deep link) to skip manual entry. */
    open: (prefillCode?: string) => void;
    close: () => void;
}

interface JoinGoalSheetProps {
    onJoined: () => void;
    onUpgradeNeeded: () => void;
}

export const JoinGoalSheet = forwardRef<JoinGoalSheetRef, JoinGoalSheetProps>(
    function JoinGoalSheet({ onJoined, onUpgradeNeeded }, ref) {
        const [code, setCode] = useState('');
        const [loading, setLoading] = useState(false);
        const [error, setError] = useState<string | null>(null);
        const [joinedGoalName, setJoinedGoalName] = useState<string | null>(null);
        const [joinedGoalEmoji, setJoinedGoalEmoji] = useState<string>('🎯');
        const bottomSheetRef = useRef<BottomSheet>(null);
        const inputRef = useRef<any>(null);

        useImperativeHandle(ref, () => ({
            open: (prefillCode?: string) => {
                const initial = prefillCode
                    ? prefillCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
                    : '';
                setCode(initial);
                setError(null);
                setJoinedGoalName(null);
                bottomSheetRef.current?.expand();
                // If no prefill, focus the input for manual entry
                if (!initial) {
                    setTimeout(() => inputRef.current?.focus(), 350);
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
                        emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                        await Promise.resolve(onJoined());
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
                            emitGoalsChanged({ reason: 'joined', goalId: data.goal_id });
                            await Promise.resolve(onJoined());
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

        return (
            <>
            <BottomSheet
                ref={bottomSheetRef}
                index={-1}
                snapPoints={['70%']}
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
                                }}
                            >
                                <Text style={styles.viewGoalsButtonText}>View Goals</Text>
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
                                    caretHidden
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
        opacity: 0,
        color: 'transparent',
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

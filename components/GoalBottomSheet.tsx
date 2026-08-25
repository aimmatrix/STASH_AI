import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { Users, Share2 } from 'lucide-react-native';
import { forwardRef, useEffect, useState } from 'react';
import { Alert, ActivityIndicator, Keyboard, Platform, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from './Pressable';
// Shared dark-surface palette — see the note in PotBottomSheet.
import { C, RADIUS } from './chat/chatTokens';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { emitGoalsChanged, generateInviteCodeFallback } from '../lib/goals';
import { buildInviteUrl } from '../lib/inviteLinks';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { getSubscriptionStatus } from '../lib/subscription';
import { supabase } from '../lib/supabase';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { FriendPicker } from './FriendPicker';
import { sendGoalInvite } from '../hooks/useGoalInvites';

interface GoalBottomSheetProps {
    onGoalAdded: () => void;
    currencySymbol?: string;
    initialName?: string;
    initialTargetAmount?: string;
    initialTargetDate?: Date | null;
}

const GOAL_INPUT_ACCESSORY_ID = 'goalBottomSheetInputs';

const GOAL_EMOJIS = ['🎯', '🏠', '🚗', '✈️', '💍', '📱', '🎓', '💪', '🌴', '💰', '🛡️', '🎁'];

export const GoalBottomSheet = forwardRef<BottomSheet, GoalBottomSheetProps>(
    function GoalBottomSheet({ onGoalAdded, currencySymbol = '£', initialName, initialTargetAmount, initialTargetDate }, ref) {
        const { user } = useAuth();
        const { currencyCode } = useCurrency();
        const [name, setName] = useState(initialName || '');
        const [targetAmount, setTargetAmount] = useState(initialTargetAmount || '');
        const [selectedEmoji, setSelectedEmoji] = useState('🎯');
        const [loading, setLoading] = useState(false);
        const [targetDate, setTargetDate] = useState<Date | null>(initialTargetDate ?? null);
        const [showDatePicker, setShowDatePicker] = useState(false);
        const [isShared, setIsShared] = useState(false);
        const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
        const [createdGoalId, setCreatedGoalId] = useState<string | null>(null);
        const [invitedFriendIds, setInvitedFriendIds] = useState<string[]>([]);

        useEffect(() => {
            if (initialName) setName(initialName);
            if (initialTargetAmount) setTargetAmount(initialTargetAmount);
            if (initialTargetDate) setTargetDate(initialTargetDate);
        }, [initialName, initialTargetAmount, initialTargetDate]);

        const handleSharedToggle = async (value: boolean) => {
            if (value) {
                const { isPro } = await getSubscriptionStatus();
                if (!isPro) {
                    Alert.alert('Pro Feature', 'Shared goals are available for Stash Pro users.', [{ text: 'OK' }]);
                    return;
                }
            }
            setIsShared(value);
        };

        const handleSubmit = async () => {
            const target = parseMoneyInput(targetAmount);
            if (isNaN(target) || target <= 0) {
                Alert.alert('Invalid Amount', 'Please enter a target amount greater than 0.');
                return;
            }
            if (!name.trim()) {
                Alert.alert('Missing Name', 'Please enter a name for this goal.');
                return;
            }
            if (!user) return;

            setLoading(true);
            try {
                const fallbackInviteCode = isShared ? generateInviteCodeFallback() : undefined;

                const insertPayload: Record<string, any> = {
                    user_id: user.id,
                    name: name.trim(),
                    emoji: selectedEmoji,
                    target_amount: target,
                    current_amount: 0,
                    is_top_goal: false,
                    is_shared: isShared,
                    // Stamp the creator's currency so non-GBP goals are not mislabeled by the DB default.
                    currency_code: currencyCode,
                    target_date: targetDate ? targetDate.toISOString().split('T')[0] : null,
                    created_at: new Date().toISOString(),
                };

                if (isShared) {
                    insertPayload.invite_code = fallbackInviteCode;
                    insertPayload.share_history_start_at = new Date().toISOString();
                }

                const { data: insertedGoal, error } = await supabase
                    .from('goals')
                    .insert(insertPayload)
                    .select('id, invite_code')
                    .single();

                if (error) {
                    Alert.alert('Error', error.message || 'Failed to create goal.');
                    return;
                }

                emitGoalsChanged({ reason: 'created', goalId: insertedGoal.id });
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                // Fire friend invites (best-effort — each invite also kicks
                // a push notification edge function from inside sendGoalInvite).
                if (isShared && invitedFriendIds.length > 0) {
                    await Promise.all(invitedFriendIds.map((uid) =>
                        sendGoalInvite(insertedGoal.id, uid).catch(() => null),
                    ));
                }

                if (isShared) {
                    // Show invite code instead of closing
                    setCreatedGoalId(insertedGoal.id);
                    setCreatedInviteCode(insertedGoal.invite_code ?? fallbackInviteCode ?? null);
                    setLoading(false);
                    onGoalAdded();
                    return;
                }

                setName('');
                setTargetAmount('');
                setSelectedEmoji('🎯');
                setIsShared(false);
                setInvitedFriendIds([]);
                onGoalAdded();

                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }
            } catch {
                Alert.alert('Error', 'Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
        };

        return (
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['85%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView style={styles.scrollContent} contentContainerStyle={styles.content}>
                    {/* Invite code success screen */}
                    {createdInviteCode ? (
                        <View style={styles.successContainer}>
                            <Text style={{ fontSize: 64, marginBottom: 12 }}>{selectedEmoji}</Text>
                            <Text style={styles.title}>{name}</Text>
                            <Text style={styles.successSubtitle}>Share this code with friends so they can join</Text>
                            <View style={styles.codeBox}>
                                {createdInviteCode.split('').map((char, i) => (
                                    <View key={i} style={styles.codeCharBox}>
                                        <Text style={styles.codeCharText}>{char}</Text>
                                    </View>
                                ))}
                            </View>
                            <Pressable
                                style={styles.shareButton}
                                onPress={() => {
                                    const shareUrl = buildInviteUrl('goal', createdInviteCode);
                                    Share.share({
                                        message: `Join my "${name}" savings goal on Stash! 🎯\n\nUse invite code: ${createdInviteCode}\n\nOr tap to join directly: ${shareUrl}`,
                                        url: shareUrl,
                                    });
                                }}
                            >
                                <Share2 color="#000000" size={18} />
                                <Text style={styles.shareButtonText}>Share Invite</Text>
                            </Pressable>
                            <Pressable
                                style={styles.doneCloseButton}
                                onPress={() => {
                                    emitGoalsChanged({ reason: 'created', goalId: createdGoalId ?? undefined });
                                    setCreatedInviteCode(null);
                                    setCreatedGoalId(null);
                                    setName('');
                                    setTargetAmount('');
                                    setSelectedEmoji('🎯');
                                    setIsShared(false);
                                    if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                                }}
                            >
                                <Text style={styles.doneCloseButtonText}>Done</Text>
                            </Pressable>
                        </View>
                    ) : (<>
                    {/* Header */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Create Savings Goal</Text>
                        <Pressable
                            onPress={() => {
                                Keyboard.dismiss();
                                if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                            }}
                            style={styles.doneButton}
                        >
                            <Text style={styles.doneButtonText}>Cancel</Text>
                        </Pressable>
                    </View>

                    {/* Emoji Picker */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Pick an Icon</Text>
                        <ScrollView
                            horizontal
                            directionalLockEnabled
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.emojiRow}
                        >
                            {GOAL_EMOJIS.map((emoji) => (
                                <Pressable
                                    key={emoji}
                                    style={[
                                        styles.emojiChip,
                                        selectedEmoji === emoji && styles.emojiChipSelected,
                                    ]}
                                    onPress={() => setSelectedEmoji(emoji)}
                                >
                                    <Text style={styles.emojiText}>{emoji}</Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                    </View>

                    {/* Goal Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Goal Name</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder={translateUiString("e.g., Holiday Fund, New Laptop")}
                            placeholderTextColor={C.mutedDim}
                            value={name}
                            onChangeText={setName}
                            returnKeyType="next"
                            inputAccessoryViewID={GOAL_INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Target Amount */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Target Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <BottomSheetTextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder={translateUiString("0.00")}
                                placeholderTextColor={C.mutedDim}
                                value={targetAmount}
                                onChangeText={setTargetAmount}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                inputAccessoryViewID={GOAL_INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Target Date (optional) */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Target Date (optional)</Text>
                        <Pressable
                            style={styles.dateButton}
                            onPress={() => setShowDatePicker(v => !v)}
                        >
                            <Text style={styles.dateButtonText}>
                                {targetDate
                                    ? targetDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
                                    : 'Select a date'}
                            </Text>
                            {targetDate && (
                                <Pressable
                                    onPress={() => { setTargetDate(null); setShowDatePicker(false); }}
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel="Clear date"
                                >
                                    <Text style={styles.dateClear}>✕</Text>
                                </Pressable>
                            )}
                        </Pressable>
                        {showDatePicker && (
                            <View style={styles.datePickerContainer}>
                                <DateTimePicker
                                    value={targetDate ?? new Date()}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    minimumDate={new Date()}
                                    themeVariant="dark"
                                    onChange={(_event: any, date?: Date) => {
                                        if (Platform.OS === 'android') setShowDatePicker(false);
                                        if (date) setTargetDate(date);
                                    }}
                                />
                                {Platform.OS === 'ios' && (
                                    <Pressable style={styles.dateConfirm} onPress={() => setShowDatePicker(false)}>
                                        <Text style={styles.dateConfirmText}>Confirm Date</Text>
                                    </Pressable>
                                )}
                            </View>
                        )}
                    </View>

                    {/* Shared Goal Toggle */}
                    <View style={styles.inputGroup}>
                        <View style={styles.toggleRow}>
                            <View style={styles.toggleLabelGroup}>
                                <View style={styles.toggleTitleRow}>
                                    <Users color="#10B981" size={16} />
                                    <Text style={styles.label}>Shared Goal</Text>
                                    <View style={styles.proBadge}>
                                        <Text style={styles.proBadgeText}>PRO</Text>
                                    </View>
                                </View>
                                <Text style={styles.toggleHint}>Invite friends to save together</Text>
                            </View>
                            <Switch
                                value={isShared}
                                onValueChange={handleSharedToggle}
                                trackColor={{ false: '#374151', true: '#10B981' }}
                                thumbColor={isShared ? '#FFFFFF' : '#9CA3AF'}
                                ios_backgroundColor="#374151"
                            />
                        </View>
                    </View>

                    {/* Friend picker — only relevant once Shared Goal is on. The host
                        owns the selected ids; on submit we send goal_invites + push. */}
                    {isShared ? (
                        <View style={styles.inputGroup}>
                            <FriendPicker
                                label="Invite friends to this goal"
                                selectedUserIds={invitedFriendIds}
                                onToggle={(uid) => setInvitedFriendIds((curr) =>
                                    curr.includes(uid) ? curr.filter((x) => x !== uid) : [...curr, uid],
                                )}
                                emptyHint="No friends yet. You can still create the goal and share the invite code, or add friends from the Friends tab first."
                            />
                        </View>
                    ) : null}

                    {/* Create Button */}
                    <Pressable
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSubmit}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.buttonText}>
                                {selectedEmoji} Create Goal
                            </Text>
                        )}
                    </Pressable>
                    </>)}
                </BottomSheetScrollView>
                <KeyboardDoneBar nativeID={GOAL_INPUT_ACCESSORY_ID} />
            </BottomSheet>
        );
    }
);

GoalBottomSheet.displayName = 'GoalBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        // Was #1F2937 — the legacy chat grey, unrelated to the goals screen
        // this opens over. Now the same family as every other surface.
        backgroundColor: C.surface1,
    },
    handleIndicator: {
        backgroundColor: 'rgba(148,163,184,0.25)',
    },
    scrollContent: {
        flex: 1,
    },
    content: {
        padding: 20,
        gap: 24,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: C.onSurface,
        fontFamily: 'Inter_700Bold',
    },
    doneButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    doneButtonText: {
        fontSize: 16,
        color: C.muted,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: C.onSurface,
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    emojiRow: {
        gap: 8,
        paddingVertical: 4,
    },
    emojiChip: {
        width: 48,
        height: 48,
        borderRadius: RADIUS.card,
        backgroundColor: C.bg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    emojiChipSelected: {
        borderColor: C.mint,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
    },
    emojiText: {
        fontSize: 22,
    },
    input: {
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: C.onSurface,
        borderWidth: 1,
        borderColor: C.hairline,
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        borderWidth: 1,
        borderColor: C.hairline,
    },
    prefix: {
        fontSize: 16,
        color: C.mint,
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    button: {
        backgroundColor: C.userBubble,
        borderRadius: RADIUS.card,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    dateButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: C.hairline,
    },
    dateButtonText: {
        fontSize: 16,
        color: C.onSurface,
        fontFamily: 'Inter_400Regular',
    },
    dateClear: {
        fontSize: 14,
        color: C.muted,
        paddingLeft: 8,
    },
    datePickerContainer: {
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        marginTop: 8,
        overflow: 'hidden',
    },
    dateConfirm: {
        alignItems: 'center',
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: C.hairline,
    },
    dateConfirmText: {
        color: C.mint,
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    // ── Shared goal toggle ─────────────────────────────────────────────
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: C.hairline,
    },
    toggleLabelGroup: {
        flex: 1,
        marginRight: 12,
        gap: 4,
    },
    toggleTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    toggleHint: {
        fontSize: 12,
        color: C.mutedDim,
        fontFamily: 'Inter_400Regular',
    },
    proBadge: {
        backgroundColor: '#10B98120',
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderWidth: 1,
        borderColor: C.mint,
    },
    proBadgeText: {
        fontSize: 10,
        color: C.mint,
        fontWeight: '600',
        letterSpacing: 0.5,
    },
    // ── Invite code success ────────────────────────────────────────────
    successContainer: {
        alignItems: 'center',
        paddingVertical: 16,
        gap: 12,
    },
    successSubtitle: {
        fontSize: 14,
        color: C.muted,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },
    codeBox: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 20,
    },
    codeCharBox: {
        width: 44,
        height: 52,
        borderRadius: 10,
        backgroundColor: C.bg,
        borderWidth: 1.5,
        borderColor: C.mint,
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeCharText: {
        fontSize: 22,
        fontWeight: '700',
        color: C.mint,
    },
    shareButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: C.userBubble,
        borderRadius: RADIUS.card,
        paddingVertical: 14,
        paddingHorizontal: 32,
        width: '100%',
        justifyContent: 'center',
    },
    shareButtonText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
    },
    doneCloseButton: {
        paddingVertical: 14,
        paddingHorizontal: 32,
        width: '100%',
        alignItems: 'center',
        borderRadius: RADIUS.card,
        borderWidth: 1,
        borderColor: '#374151',
    },
    doneCloseButtonText: {
        fontSize: 16,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
    },
});

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ChevronLeft, Share2, Users } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { TextInput } from '../../../components/TextInput';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardDoneBar } from '../../../components/KeyboardDoneBar';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { canCreateGoal, getSubscriptionStatus } from '../../../lib/subscription';
import { supabase } from '../../../lib/supabase';
import { Analytics, markActivatedOnce } from '../../../lib/analytics';
import { emitGoalsChanged, generateInviteCodeFallback, isMissingPriorityColumn, setGoalPriority } from '../../../lib/goals';
import { DEFAULT_GOAL_PRIORITY, type GoalPriority } from '../../../lib/goalPriority';
import { GoalPrioritySelector } from '../../../components/GoalPrioritySelector';
import { buildInviteUrl } from '../../../lib/inviteLinks';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';

const INPUT_ACCESSORY_ID = 'newGoalInputs';

// Popular emoji options for goals
const EMOJI_OPTIONS = ['🎯', '✈️', '🏠', '🚗', '💰', '🎓', '💍', '🏖️', '🛍️', '📱', '💪', '🎸'];

// Minimum selectable date: tomorrow
function getMinDate(): Date {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d;
}

export default function NewGoalScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const [goalName, setGoalName] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    const [selectedEmoji, setSelectedEmoji] = useState('🎯');
    const [loading, setLoading] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [targetDate, setTargetDate] = useState<string>('');
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [isShared, setIsShared] = useState(false);
    const [priority, setPriority] = useState<GoalPriority>(DEFAULT_GOAL_PRIORITY);
    const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
    const [createdGoalId, setCreatedGoalId] = useState<string | null>(null);
    const scrollViewRef = useRef<ScrollView>(null);

    const handleSharedToggle = async (value: boolean) => {
        if (value) {
            const { isPro } = await getSubscriptionStatus();
            if (!isPro) {
                setPaywallVisible(true);
                return;
            }
        }
        setIsShared(value);
    };

    const scrollToInput = (ref: React.RefObject<any>) => {
        if (!ref?.current || !scrollViewRef.current) return;
        ref.current.measureLayout(
            scrollViewRef.current as any,
            (_x: number, y: number) => { scrollViewRef.current?.scrollTo({ y: y - 20, animated: true }); },
            () => {}
        );
    };
    const goalNameRef = useRef<any>(null);
    const targetAmountRef = useRef<any>(null);

    const handleCreate = async () => {
        // Validation
        if (!goalName.trim()) {
            Alert.alert('Error', 'Please enter a goal name');
            return;
        }

        const amount = parseMoneyInput(targetAmount);
        if (isNaN(amount) || amount <= 0) {
            Alert.alert('Error', 'Please enter a valid target amount');
            return;
        }

        if (!user) {
            Alert.alert('Error', 'You must be logged in to create a goal');
            return;
        }

        setLoading(true);

        try {
            const fallbackInviteCode = isShared ? generateInviteCodeFallback() : undefined;

            // Check free-tier goal limit
            const allowed = await canCreateGoal(user.id);
            if (!allowed) {
                setLoading(false);
                setPaywallVisible(true);
                return;
            }

            const insertPayload: Record<string, any> = {
                user_id: user.id,
                name: goalName.trim(),
                emoji: selectedEmoji,
                target_amount: amount,
                current_amount: 0,
                is_top_goal: false,
                is_shared: isShared,
                // Stamp the creator's currency at create time. The column is
                // NOT NULL DEFAULT 'GBP' with no backfill trigger, so omitting it
                // silently stored every non-GBP user's goal as GBP — mislabelling
                // the amount and poisoning shared-goal FX conversions.
                currency_code: currencyCode,
                created_at: new Date().toISOString(),
                // Owned, non-shared goals store priority on the row. A SHARED
                // goal's priority is per-viewer, so it is written to
                // goal_member_prefs after the insert (below) instead.
                priority,
            };

            // Only include shared goal fields when toggled on
            if (isShared) {
                insertPayload.invite_code = fallbackInviteCode;
                insertPayload.share_history_start_at = new Date().toISOString();
            }

            if (targetDate) {
                insertPayload.target_date = targetDate;
            }

            const insertGoal = () => supabase
                .from('goals')
                .insert(insertPayload)
                .select('id, invite_code')
                .single();

            let { data: insertedGoal, error } = await insertGoal();

            // Pre-migration DBs have no `priority` column. Drop it and create
            // the goal anyway — losing the priority is far better than refusing
            // to create the goal at all.
            if (isMissingPriorityColumn(error)) {
                delete insertPayload.priority;
                ({ data: insertedGoal, error } = await insertGoal());
            }

            if (error || !insertedGoal) {
                console.error('Error creating goal:', error);
                Alert.alert('Something went wrong', error?.message || 'We couldn\'t create your goal. Please try again.');
                setLoading(false);
                return;
            }

            // Shared goals resolve priority from the viewer's own prefs row, so
            // mirror the creator's choice there too — otherwise their pick would
            // only apply until the first time they changed it. Best-effort: the
            // row's `priority` column is the fallback if this write fails.
            if (isShared) {
                await setGoalPriority(
                    { id: insertedGoal.id, is_shared: true },
                    priority,
                    user.id,
                );
            }

            // Signal goals list to refetch. Modal presentation keeps the parent
            // mounted, so useFocusEffect doesn't always re-fire on dismiss.
            emitGoalsChanged({ reason: 'created', goalId: insertedGoal.id });

            // Success haptic
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            Analytics.goalCreated({
                is_shared: isShared,
                has_target_date: !!targetDate,
                target_amount: amount,
                priority,
            });
            Analytics.goalPrioritySet({ priority, surface: 'create', at_creation: true });
            // Creating a goal is a core activation action — mark it so goal-only
            // users count as activated (the PMF activation definition). No-ops if
            // already activated.
            void markActivatedOnce('goal_created');

            if (isShared) {
                // Show the invite code screen before navigating away
                setCreatedGoalId(insertedGoal.id);
                setCreatedInviteCode(insertedGoal.invite_code ?? fallbackInviteCode ?? null);
                setLoading(false);
                return;
            }

            // Navigate back to goals list
            router.back();
        } catch (err) {
            console.error('Error creating goal:', err);
            Alert.alert('Error', 'An unexpected error occurred');
            setLoading(false);
        }
    };

    // ── Invite code success screen ──────────────────────────────────────────
    if (createdInviteCode) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        onPress={() => {
                            emitGoalsChanged({ reason: 'created', goalId: createdGoalId ?? undefined });
                            router.back();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Goal Created</Text>
                    <View style={styles.headerSpacer} />
                </View>
                <View style={styles.successContainer}>
                    <Text style={styles.successEmoji}>{selectedEmoji}</Text>
                    <Text style={styles.successTitle}>{goalName}</Text>
                    <Text style={styles.successSubtitle}>
                        Share this code with friends so they can join your goal
                    </Text>

                    <View style={styles.codeBox}>
                        {createdInviteCode.split('').map((char, i) => (
                            <View key={i} style={styles.codeCharBox}>
                                <Text style={styles.codeChar}>{char}</Text>
                            </View>
                        ))}
                    </View>

                    <Text style={styles.codeHint}>
                        Friends can enter this code under Goals → Join a Goal
                    </Text>

                    <Pressable
                        style={styles.shareCodeButton}
                        onPress={() => {
                            const shareUrl = buildInviteUrl('goal', createdInviteCode);
                            Analytics.goalInviteShared({ invite_code: createdInviteCode });
                            Share.share({
                                message: `Join my "${goalName}" savings goal on Stash! 🎯\n\nUse invite code: ${createdInviteCode}\n\nOr tap to join directly: ${shareUrl}`,
                                url: shareUrl,
                            });
                        }}
                    >
                        <Share2 color="#000000" size={18} />
                        <Text style={styles.shareCodeButtonText}>Share Invite</Text>
                    </Pressable>

                    <Pressable
                        style={styles.doneButton}
                        onPress={() => {
                            emitGoalsChanged({ reason: 'created', goalId: createdGoalId ?? undefined });
                            router.back();
                        }}
                    >
                        <Text style={styles.doneButtonText}>Done</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Pressable style={styles.backButton} onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Go back">
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>New Goal</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <ScrollView
                    ref={scrollViewRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Emoji Picker */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Choose an Emoji</Text>
                        <View style={styles.emojiGrid}>
                            {EMOJI_OPTIONS.map((emoji) => (
                                <Pressable
                                    key={emoji}
                                    style={[
                                        styles.emojiButton,
                                        selectedEmoji === emoji && styles.emojiButtonSelected,
                                    ]}
                                    onPress={() => setSelectedEmoji(emoji)}
                                >
                                    <Text style={styles.emoji}>{emoji}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>

                    {/* Goal Name Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Goal Name</Text>
                        <TextInput
                            ref={goalNameRef}
                            style={styles.input}
                            placeholder="e.g., Emergency Fund, Spain Trip"
                            placeholderTextColor="#666666"
                            value={goalName}
                            onChangeText={setGoalName}
                            onFocus={() => scrollToInput(goalNameRef)}
                            maxLength={50}
                            inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Target Amount Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Target Amount</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                ref={targetAmountRef}
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder="0.00"
                                placeholderTextColor="#666666"
                                value={targetAmount}
                                onChangeText={setTargetAmount}
                                onFocus={() => scrollToInput(targetAmountRef)}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Target Date Input (Optional) */}
                    <View style={styles.section}>
                        <Text style={styles.label}>Target Date (Optional)</Text>
                        <Text style={styles.labelHint}>When do you want to achieve this goal?</Text>
                        <Pressable
                            style={styles.dateButton}
                            onPress={() => setShowDatePicker(!showDatePicker)}
                        >
                            <Text style={targetDate ? styles.dateText : styles.datePlaceholder}>
                                {targetDate
                                    ? new Date(targetDate).toLocaleDateString(undefined, {
                                        year: 'numeric',
                                        month: 'long',
                                        day: 'numeric',
                                    })
                                    : 'No deadline set'}
                            </Text>
                            {targetDate ? (
                                <Pressable onPress={(e) => { e.stopPropagation(); setTargetDate(''); }}>
                                    <Text style={styles.clearDate}>✕</Text>
                                </Pressable>
                            ) : null}
                        </Pressable>
                        {showDatePicker && (
                            <View style={styles.datePickerContainer}>
                                <DateTimePicker
                                    value={targetDate ? new Date(targetDate) : getMinDate()}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    minimumDate={getMinDate()}
                                    themeVariant="dark"
                                    onChange={(_event: any, date?: Date) => {
                                        if (Platform.OS === 'android') setShowDatePicker(false);
                                        if (date) setTargetDate(date.toISOString());
                                    }}
                                    style={styles.datePicker}
                                />
                                {Platform.OS === 'ios' && (
                                    <Pressable
                                        style={styles.datePickerDone}
                                        onPress={() => setShowDatePicker(false)}
                                    >
                                        <Text style={styles.datePickerDoneText}>Done</Text>
                                    </Pressable>
                                )}
                            </View>
                        )}
                    </View>

                    {/* Priority — decides where spare money goes first, so it
                        sits right after the amount/deadline it competes on. */}
                    <View style={styles.section}>
                        <GoalPrioritySelector value={priority} onChange={setPriority} />
                    </View>

                    {/* Shared Goal Toggle */}
                    <View style={styles.section}>
                        <View style={styles.toggleRow}>
                            <View style={styles.toggleLabelGroup}>
                                <View style={styles.toggleTitleRow}>
                                    <Users color="#10B981" size={16} />
                                    <Text style={styles.label}>Shared Goal</Text>
                                    <View style={styles.proBadge}>
                                        <Text style={styles.proBadgeText}>PRO</Text>
                                    </View>
                                </View>
                                <Text style={styles.toggleHint}>
                                    Invite friends to contribute together
                                </Text>
                            </View>
                            <Switch
                                value={isShared}
                                onValueChange={handleSharedToggle}
                                trackColor={{ false: '#374151', true: '#10B981' }}
                                thumbColor={isShared ? '#FFFFFF' : '#9CA3AF'}
                                ios_backgroundColor="#374151"
                            />
                        </View>
                        {isShared && (
                            <View style={styles.trackingBanner}>
                                <Text style={styles.trackingBannerText}>
                                    📊 For tracking purposes only — contributions won't move real money. Virtual wallet coming soon.
                                </Text>
                            </View>
                        )}
                    </View>

                    {/* Preview */}
                    <View style={styles.preview}>
                        <Text style={styles.previewLabel}>Preview</Text>
                        <View style={styles.previewCard}>
                            <Text style={styles.previewEmoji}>{selectedEmoji}</Text>
                            <Text style={styles.previewName}>
                                {goalName || 'Your Goal'}
                            </Text>
                            <Text style={styles.previewAmount}>
                                {currencySymbol}0 / {currencySymbol}{targetAmount || '0'}
                            </Text>
                            {targetDate ? (
                                <Text style={styles.previewDate}>
                                    🗓️ Target: {new Date(targetDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                                </Text>
                            ) : null}
                        </View>
                    </View>
                </ScrollView>

                {/* Create Button */}
                <View style={styles.footer}>
                    <Pressable
                        style={[styles.createButton, loading && styles.buttonDisabled]}
                        onPress={handleCreate}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.createButtonText}>Create Goal</Text>
                        )}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
            />
        </SafeAreaView >
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    keyboardView: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    backButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontFamily: 'Inter-SemiBold',
        color: '#FFFFFF',
        textAlign: 'center',
    },
    headerSpacer: {
        width: 44,
    },
    scrollContent: {
        padding: 20,
    },
    section: {
        marginBottom: 24,
    },
    label: {
        fontSize: 14,
        fontFamily: 'Inter-Medium',
        color: '#888888',
        marginBottom: 8,
    },
    input: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        fontFamily: 'Inter-Regular',
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    prefix: {
        fontSize: 16,
        fontFamily: 'Inter-Medium',
        color: '#10B981',
        paddingLeft: 16,
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    emojiSection: {
        marginBottom: 24,
    },
    emojiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    emojiButton: {
        width: 52,
        height: 52,
        borderRadius: 12,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    emojiButtonSelected: {
        borderColor: '#10B981',
        backgroundColor: '#10B98120',
    },
    emoji: {
        fontSize: 24,
    },
    preview: {
        marginBottom: 24,
    },
    previewLabel: {
        fontSize: 14,
        fontFamily: 'Inter-Medium',
        color: '#888888',
        marginBottom: 12,
    },
    previewCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    previewEmoji: {
        fontSize: 48,
        marginBottom: 12,
    },
    previewName: {
        fontSize: 18,
        fontFamily: 'Inter-SemiBold',
        color: '#FFFFFF',
        marginBottom: 8,
    },
    previewAmount: {
        fontSize: 14,
        fontFamily: 'Inter-Regular',
        color: '#888888',
    },
    footer: {
        padding: 20,
        paddingBottom: 32,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
    },
    createButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    createButtonText: {
        fontSize: 16,
        fontFamily: 'Inter-SemiBold',
        color: '#000000',
    },
    labelHint: {
        fontSize: 12,
        color: '#555555',
        marginBottom: 8,
        fontFamily: 'Inter_400Regular',
    },
    dateButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    dateText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    datePlaceholder: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    clearDate: {
        fontSize: 16,
        color: '#EF4444',
        paddingLeft: 12,
    },
    datePickerContainer: {
        marginTop: 12,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    datePicker: {
        height: 200,
    },
    datePickerDone: {
        padding: 14,
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#2D3748',
    },
    datePickerDoneText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    previewDate: {
        fontSize: 13,
        color: '#10B981',
        marginTop: 6,
        fontFamily: 'Inter_400Regular',
    },
    // ── Shared goal toggle ───────────────────────────────────────────────────
    toggleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#1A1A1A',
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
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    proBadge: {
        backgroundColor: '#10B98120',
        borderRadius: 4,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderWidth: 1,
        borderColor: '#10B981',
    },
    proBadgeText: {
        fontSize: 10,
        color: '#10B981',
        fontFamily: 'Inter-SemiBold',
        letterSpacing: 0.5,
    },
    trackingBanner: {
        marginTop: 10,
        backgroundColor: '#1E3A2F',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    trackingBannerText: {
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
    },
    // ── Invite code success screen ───────────────────────────────────────────
    successContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        paddingBottom: 40,
    },
    successEmoji: {
        fontSize: 72,
        marginBottom: 16,
    },
    successTitle: {
        fontSize: 22,
        fontFamily: 'Inter-SemiBold',
        color: '#FFFFFF',
        textAlign: 'center',
        marginBottom: 8,
    },
    successSubtitle: {
        fontSize: 15,
        color: '#888888',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
        marginBottom: 32,
    },
    codeBox: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 16,
    },
    codeCharBox: {
        width: 44,
        height: 52,
        borderRadius: 10,
        backgroundColor: '#1F2937',
        borderWidth: 1.5,
        borderColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeChar: {
        fontSize: 22,
        fontFamily: 'Inter-SemiBold',
        color: '#10B981',
        letterSpacing: 0,
    },
    codeHint: {
        fontSize: 13,
        color: '#555555',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 32,
    },
    shareCodeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 32,
        marginBottom: 12,
        width: '100%',
        justifyContent: 'center',
    },
    shareCodeButtonText: {
        fontSize: 16,
        fontFamily: 'Inter-SemiBold',
        color: '#000000',
    },
    doneButton: {
        paddingVertical: 14,
        paddingHorizontal: 32,
        width: '100%',
        alignItems: 'center',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
    },
    doneButtonText: {
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
        color: '#9CA3AF',
    },
});

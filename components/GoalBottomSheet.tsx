import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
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
import { emitGoalsChanged, generateInviteCodeFallback, isMissingPriorityColumn } from '../lib/goals';
import { defaultGoalPriority, goalDayForSave, isMissingEventColumn } from '../lib/goalEvents';
import { buildInviteUrl } from '../lib/inviteLinks';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { getSubscriptionStatus } from '../lib/subscription';
import { supabase } from '../lib/supabase';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { FriendPicker } from './FriendPicker';
import { sendGoalInvite } from '../hooks/useGoalInvites';
import {
    GOAL_TEMPLATE_CATEGORIES,
    GoalTemplateCategory,
    applyTemplate,
    templatesForCategory,
} from '../lib/goalTemplates';
import { trackFriendsUsed } from '../lib/friendsTracking';
import { ResetOnResize } from './ResetOnResize';

interface GoalBottomSheetProps {
    onGoalAdded: () => void;
    currencySymbol?: string;
    initialName?: string;
    initialTargetAmount?: string;
    initialTargetDate?: Date | null;
}

const GOAL_EMOJIS = ['🎯', '🏠', '🚗', '✈️', '💍', '📱', '🎓', '💪', '🌴', '💰', '🛡️', '🎁'];

/** Which step the sheet is currently showing. */
type SheetStep = 'picker' | 'form';

/**
 * Derive the initial step: show the picker only when this is a blank create
 * (no props pre-fill name). When a caller passes initialName the sheet is
 * being used to pre-fill a goal (e.g., from a suggestion), so we skip to
 * the form straight away — matching the "edit / pre-filled" path in the spec.
 */
function initialStep(initialName?: string): SheetStep {
    return initialName ? 'form' : 'picker';
}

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

        // Template picker state
        const [step, setStep] = useState<SheetStep>(() => initialStep(initialName));
        const [selectedCategory, setSelectedCategory] = useState<GoalTemplateCategory>(GOAL_TEMPLATE_CATEGORIES[0].key);
        // Whether the form was reached from the picker (controls showing ← Templates back link)
        const [cameFromPicker, setCameFromPicker] = useState(false);

        useEffect(() => {
            if (initialName) setName(initialName);
            if (initialTargetAmount) setTargetAmount(initialTargetAmount);
            if (initialTargetDate) setTargetDate(initialTargetDate);
        }, [initialName, initialTargetAmount, initialTargetDate]);

        /** Advance to the form after a template was chosen or "Start from scratch" tapped. */
        const advanceToForm = () => {
            setCameFromPicker(true);
            setStep('form');
        };

        /** Go back to the template picker from the form (create mode only). */
        const goBackToPicker = () => {
            setStep('picker');
            setCameFromPicker(false);
        };

        /** Full reset called after close / submit. */
        const resetAll = () => {
            setName('');
            setTargetAmount('');
            setSelectedEmoji('🎯');
            setIsShared(false);
            setInvitedFriendIds([]);
            setTargetDate(null);
            setShowDatePicker(false);
            setSelectedCategory(GOAL_TEMPLATE_CATEGORIES[0].key);
            setCameFromPicker(false);
            // Only reset step to picker if this was a blank-create session
            setStep(initialStep(initialName));
        };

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
            const target = parseMoneyInput(targetAmount, currencyCode);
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
                    // The LOCAL calendar day the user picked, not the UTC day.
                    target_date: goalDayForSave(targetDate),
                    // Same starting priority as the full new-goal form and Atlas:
                    // HIGH when the date is within 8 weeks, MEDIUM otherwise.
                    priority: defaultGoalPriority(goalDayForSave(targetDate)),
                    // A dated goal is an "event" (recap once the day passes), exactly
                    // as on the full new-goal form.
                    kind: targetDate ? 'event' : 'goal',
                    created_at: new Date().toISOString(),
                };

                if (isShared) {
                    insertPayload.invite_code = fallbackInviteCode;
                    insertPayload.share_history_start_at = new Date().toISOString();
                }

                const insertGoal = async () => {
                    const inserted = await supabase
                        .from('goals')
                        .insert(insertPayload)
                        .select('id, invite_code')
                        .single();
                    // A new dated target moves the goal hold, hence today's figure
                    // (audit B8b). Emitted where the write happens, once it succeeded.
                    if (!inserted.error) emitDashboardInvalidate('goal-created');
                    return inserted;
                };

                let { data: insertedGoal, error } = await insertGoal();

                // Pre-migration DBs may lack `kind` and/or `priority`: drop whichever
                // is missing and create the goal anyway rather than refusing to.
                if (isMissingEventColumn(error)) {
                    delete insertPayload.kind;
                    ({ data: insertedGoal, error } = await insertGoal());
                }
                if (isMissingPriorityColumn(error)) {
                    delete insertPayload.priority;
                    ({ data: insertedGoal, error } = await insertGoal());
                }

                if (error || !insertedGoal) {
                    Alert.alert('Error', error?.message || 'Failed to create goal.');
                    return;
                }

                emitGoalsChanged({ reason: 'created', goalId: insertedGoal.id });
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                // Fire friend invites (best-effort — each invite also kicks
                // a push notification edge function from inside sendGoalInvite).
                if (isShared && invitedFriendIds.length > 0) {
                    const invites = await Promise.all(invitedFriendIds.map((uid) =>
                        sendGoalInvite(insertedGoal.id, uid).catch(() => null),
                    ));
                    trackFriendsUsed('goal_create', invites.filter((invite) => invite != null).length);
                }

                if (isShared) {
                    // Show invite code instead of closing
                    setCreatedGoalId(insertedGoal.id);
                    setCreatedInviteCode(insertedGoal.invite_code ?? fallbackInviteCode ?? null);
                    setLoading(false);
                    onGoalAdded();
                    return;
                }

                resetAll();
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

        // ── Template picker view ───────────────────────────────────────────────
        const renderPicker = () => (
            <>
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.title}>{translateUiString('What are you saving for?')}</Text>
                    <Pressable
                        onPress={() => {
                            Keyboard.dismiss();
                            resetAll();
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                        }}
                        style={styles.doneButton}
                    >
                        <Text style={styles.doneButtonText}>{translateUiString('Cancel')}</Text>
                    </Pressable>
                </View>

                {/* Category chips */}
                <ScrollView
                    horizontal
                    directionalLockEnabled
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.categoryRow}
                >
                    {GOAL_TEMPLATE_CATEGORIES.map((cat) => (
                        <Pressable
                            key={cat.key}
                            style={[
                                styles.categoryChip,
                                selectedCategory === cat.key && styles.categoryChipSelected,
                            ]}
                            onPress={() => setSelectedCategory(cat.key)}
                        >
                            <Text
                                style={[
                                    styles.categoryChipText,
                                    selectedCategory === cat.key && styles.categoryChipTextSelected,
                                ]}
                            >
                                {translateUiString(cat.label)}
                            </Text>
                        </Pressable>
                    ))}
                </ScrollView>

                {/* Template grid — 3 per row */}
                <View style={styles.templateGrid}>
                    {templatesForCategory(selectedCategory).map((template) => (
                        <Pressable
                            key={template.id}
                            style={styles.templateChip}
                            onPress={() => {
                                const applied = applyTemplate(template, currencyCode);
                                setSelectedEmoji(applied.emoji);
                                setName(applied.name);
                                setTargetAmount(String(applied.targetAmount));
                                // applyTemplate returns 'YYYY-MM-DD'; the form holds a Date object
                                const [y, m, d] = applied.targetDate.split('-').map(Number);
                                setTargetDate(new Date(y, m - 1, d));
                                advanceToForm();
                            }}
                        >
                            <Text style={styles.templateEmoji}>{template.emoji}</Text>
                            <Text style={styles.templateName}>{translateUiString(template.name)}</Text>
                        </Pressable>
                    ))}
                </View>

                {/* Start from scratch */}
                <Pressable
                    style={styles.scratchLink}
                    onPress={() => {
                        // Keep state blank, just advance to form
                        advanceToForm();
                    }}
                >
                    <Text style={styles.scratchLinkText}>{translateUiString('Start from scratch')}</Text>
                </Pressable>
            </>
        );

        // ── Form view ─────────────────────────────────────────────────────────
        const renderForm = () => (
            <>
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.formTitleGroup}>
                        {/* ← Templates back link — only shown when reached from picker */}
                        {cameFromPicker && (
                            <Pressable
                                onPress={goBackToPicker}
                                style={styles.backLink}
                                hitSlop={8}
                            >
                                <Text style={styles.backLinkText}>{translateUiString('← Templates')}</Text>
                            </Pressable>
                        )}
                        <Text style={styles.title}>{translateUiString('Create Savings Goal')}</Text>
                    </View>
                    <Pressable
                        onPress={() => {
                            Keyboard.dismiss();
                            resetAll();
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                        }}
                        style={styles.doneButton}
                    >
                        <Text style={styles.doneButtonText}>{translateUiString('Cancel')}</Text>
                    </Pressable>
                </View>

                {/* Emoji Picker */}
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>{translateUiString('Pick an Icon')}</Text>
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
                    <Text style={styles.label}>{translateUiString('Goal Name')}</Text>
                    <BottomSheetTextInput
                        style={styles.input}
                        placeholder={translateUiString("e.g., Holiday Fund, New Laptop")}
                        placeholderTextColor={C.mutedDim}
                        value={name}
                        onChangeText={setName}
                        returnKeyType="next"
                    />
                </View>

                {/* Target Amount */}
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>{translateUiString('Target Amount')}</Text>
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
                        />
                    </View>
                </View>

                {/* Target Date (optional) */}
                <View style={styles.inputGroup}>
                    <Text style={styles.label}>{translateUiString('Target Date (optional)')}</Text>
                    <Pressable
                        style={styles.dateButton}
                        onPress={() => setShowDatePicker(v => !v)}
                    >
                        <Text style={styles.dateButtonText}>
                            {targetDate
                                ? targetDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
                                : translateUiString('Select a date')}
                        </Text>
                        {targetDate && (
                            <Pressable
                                onPress={() => { setTargetDate(null); setShowDatePicker(false); }}
                                hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Clear date')}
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
                                    <Text style={styles.dateConfirmText}>{translateUiString('Confirm Date')}</Text>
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
                                <Text style={styles.label}>{translateUiString('Shared Goal')}</Text>
                                <View style={styles.proBadge}>
                                    <Text style={styles.proBadgeText}>PRO</Text>
                                </View>
                            </View>
                            <Text style={styles.toggleHint}>{translateUiString('Invite friends to save together')}</Text>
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
                            label={translateUiString('Invite friends to this goal')}
                            selectedUserIds={invitedFriendIds}
                            onToggle={(uid) => setInvitedFriendIds((curr) =>
                                curr.includes(uid) ? curr.filter((x) => x !== uid) : [...curr, uid],
                            )}
                            emptyHint={translateUiString('No friends yet. You can still create the goal and share the invite code, or tap Friends on your Dashboard to add some first.')}
                        />
                    </View>
                ) : null}

                {/* Create Button */}
                <Pressable
                    ph-label="goals.sheet-create"
                    style={[styles.button, loading && styles.buttonDisabled]}
                    onPress={handleSubmit}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#000000" />
                    ) : (
                        <Text style={styles.buttonText}>
                            {selectedEmoji} {translateUiString('Create Goal')}
                        </Text>
                    )}
                </Pressable>
            </>
        );

        return (
            <ResetOnResize>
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
                            <Text style={styles.successSubtitle}>{translateUiString('Share this code with friends so they can join')}</Text>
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
                                <Text style={styles.shareButtonText}>{translateUiString('Share Invite')}</Text>
                            </Pressable>
                            <Pressable
                                style={styles.doneCloseButton}
                                onPress={() => {
                                    emitGoalsChanged({ reason: 'created', goalId: createdGoalId ?? undefined });
                                    setCreatedInviteCode(null);
                                    setCreatedGoalId(null);
                                    resetAll();
                                    if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                                }}
                            >
                                <Text style={styles.doneCloseButtonText}>{translateUiString('Done')}</Text>
                            </Pressable>
                        </View>
                    ) : step === 'picker' ? renderPicker() : renderForm()}
                </BottomSheetScrollView>
            </BottomSheet>
            </ResetOnResize>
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
        alignItems: 'flex-start',
    },
    formTitleGroup: {
        flex: 1,
        gap: 4,
    },
    backLink: {
        marginBottom: 2,
    },
    backLinkText: {
        fontSize: 13,
        color: C.mint,
        fontWeight: '500',
        fontFamily: 'Inter_600SemiBold',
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
    // ── Template picker ────────────────────────────────────────────────────
    categoryRow: {
        gap: 8,
        paddingVertical: 4,
    },
    categoryChip: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: C.bg,
        borderWidth: 1.5,
        borderColor: C.hairline,
    },
    categoryChipSelected: {
        borderColor: C.mint,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
    },
    categoryChipText: {
        fontSize: 14,
        color: C.muted,
        fontWeight: '500',
        fontFamily: 'Inter_600SemiBold',
    },
    categoryChipTextSelected: {
        color: C.mint,
    },
    templateGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    templateChip: {
        // 3 per row: (containerWidth - padding*2 - gap*2) / 3
        // We use a flex-basis percentage approach; flexWrap handles the rest.
        width: '30.5%',
        aspectRatio: 1,
        backgroundColor: C.bg,
        borderRadius: RADIUS.card,
        borderWidth: 1.5,
        borderColor: C.hairline,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 12,
        paddingHorizontal: 4,
    },
    templateEmoji: {
        fontSize: 28,
    },
    templateName: {
        fontSize: 12,
        color: C.onSurface,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    scratchLink: {
        alignItems: 'center',
        paddingVertical: 8,
    },
    scratchLinkText: {
        fontSize: 14,
        color: C.muted,
        fontFamily: 'Inter_400Regular',
        textDecorationLine: 'underline',
    },
    // ── Goal form ──────────────────────────────────────────────────────────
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

/**
 * New goal — ONE create flow.
 *
 * There used to be two doors here: this form, and new-event.tsx. They wrote the
 * same table (`goals`) with the same money rails and differed only in framing,
 * which left users deciding between "a goal" and "an event" before they had
 * typed anything — a choice the product never actually needed them to make.
 *
 * So: one form. Name, amount, priority, and a single "this has a date" toggle.
 * Toggle on and the row becomes what an event was (kind='event', target_date
 * set, countdown, per-week gap, recap card once the day passes) plus the
 * optional quick-pick templates; toggle off and it is a plain open-ended goal.
 * new-event.tsx is now a redirect into this screen.
 */
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarDays, ChevronLeft, Share2, Users } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, Share, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { TextInput } from '../../../components/TextInput';
import { Text } from '../../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardDoneBar } from '../../../components/KeyboardDoneBar';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { useTranslation } from '../../../context/LanguageContext';
import { canCreateGoal, getSubscriptionStatus } from '../../../lib/subscription';
import { supabase } from '../../../lib/supabase';
import { Analytics, markActivatedOnce } from '../../../lib/analytics';
import { emitGoalsChanged, generateInviteCodeFallback, isMissingPriorityColumn, setGoalPriority } from '../../../lib/goals';
import { DEFAULT_GOAL_PRIORITY, type GoalPriority } from '../../../lib/goalPriority';
import { GoalPrioritySelector } from '../../../components/GoalPrioritySelector';
import { buildInviteUrl } from '../../../lib/inviteLinks';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { computeEventPace } from '../../../lib/goalDeadlines';
import {
    defaultPriorityForEvent,
    eventCountdownParts,
    EVENT_TEMPLATES,
    getEventTemplate,
    isMissingEventColumn,
    isUnsupportedGoalKind,
    nextChristmas,
    weeksOutBand,
    type EventTemplateId,
} from '../../../lib/goalEvents';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { formatMoney, type CurrencyCode } from '../../../constants/Currencies';
import { WishlistRealityCheck } from '../../../components/WishlistRealityCheck';
import { useWishlistProjection } from '../../../hooks/useWishlistProjection';

const INPUT_ACCESSORY_ID = 'newGoalInputs';

/**
 * Quick-pick templates. `custom` is dropped: it exists in EVENT_TEMPLATES as the
 * "start from nothing" escape hatch, and on this form the blank fields above
 * already ARE that — offering it as a chip would be a button that does nothing.
 */
const QUICK_PICKS = EVENT_TEMPLATES.filter((t) => t.id !== 'custom');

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
    /**
     * `?kind=wishlist` turns this same form into "add a want".
     *
     * Deliberately a MODE on this screen rather than a third create screen: a
     * wishlist item is a target with a name, a price, a date and a priority —
     * exactly the fields already here. Forking would recreate the two-doors
     * problem that collapsing goals and events just removed. The mode changes
     * the labels, adds one field (the item note), and turns the reality check
     * on; the money path underneath is identical.
     */
    const { kind: kindParam } = useLocalSearchParams<{ kind?: string }>();
    const isWishlist = kindParam === 'wishlist';
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const { t } = useTranslation();
    const [goalName, setGoalName] = useState('');
    /** Wishlist only: what they actually want, in their words. */
    const [itemNote, setItemNote] = useState('');
    const [targetAmount, setTargetAmount] = useState('');
    const [selectedEmoji, setSelectedEmoji] = useState(kindParam === 'wishlist' ? '🛍️' : '🎯');
    const [loading, setLoading] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [targetDate, setTargetDate] = useState<string>('');
    const [showDatePicker, setShowDatePicker] = useState(false);
    /** The single fork in this form: does this goal happen on a day? */
    const [hasDate, setHasDate] = useState(kindParam === 'wishlist');
    /** Quick-pick applied, if any. Drives the emoji, the name and the cost hint. */
    const [templateId, setTemplateId] = useState<EventTemplateId | null>(null);
    const [isShared, setIsShared] = useState(false);
    const [priority, setPriority] = useState<GoalPriority>(DEFAULT_GOAL_PRIORITY);
    /** True once the user picks a priority by hand — stops the date overriding them. */
    const [priorityTouched, setPriorityTouched] = useState(false);
    const [createdInviteCode, setCreatedInviteCode] = useState<string | null>(null);
    const [createdGoalId, setCreatedGoalId] = useState<string | null>(null);
    const scrollViewRef = useRef<ScrollView>(null);

    // Priority follows the date until the user says otherwise: HIGH inside eight
    // weeks, MEDIUM beyond (defaultPriorityForEvent). Re-derived whenever the
    // date changes so moving it from December to next week actually changes what
    // it means. Undated goals keep the plain default — with nothing to count
    // down to there is no proximity to judge.
    useEffect(() => {
        if (priorityTouched) return;
        setPriority(hasDate && targetDate
            ? defaultPriorityForEvent(targetDate)
            : DEFAULT_GOAL_PRIORITY);
    }, [hasDate, targetDate, priorityTouched]);

    const handlePickTemplate = (id: EventTemplateId) => {
        const picked = getEventTemplate(id);
        setTemplateId(id);
        setSelectedEmoji(picked.emoji);
        // Only overwrite a name the user hasn't personalised — tapping a chip
        // shouldn't silently bin what they typed.
        setGoalName((current) => {
            const wasTemplateName = EVENT_TEMPLATES.some((tpl) => tpl.defaultName === current);
            return current.trim() === '' || wasTemplateName ? picked.defaultName : current;
        });
        // Christmas has exactly one date a year — filling it in removes the only
        // remaining question for the most predictable date of the lot.
        if (id === 'christmas' && !targetDate) setTargetDate(nextChristmas().toISOString());
        void Haptics.selectionAsync().catch(() => {});
    };

    // Turning the date off must also clear the date itself: leaving a stale
    // target_date behind would create an undated-looking goal that still writes
    // a deadline, which is exactly the goal/event confusion this screen removes.
    const handleDateToggle = (value: boolean) => {
        setHasDate(value);
        if (!value) {
            setTargetDate('');
            setShowDatePicker(false);
            setTemplateId(null);
        }
    };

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
    const itemNoteRef = useRef<any>(null);

    // Live reality check. Runs only once a price exists — before that there is
    // no question to answer, and a card that says "we don't know" while the
    // user is still typing reads as a fault rather than as a prompt.
    const parsedAmount = parseMoneyInput(targetAmount);
    // Wait for a COMPLETE question before answering one. The date toggle
    // defaults on for a want, so between opening the form and picking a day
    // `hasDate` is true while `targetDate` is still empty — which reads as an
    // undated target, judged against the five-year horizon instead of a
    // deadline, and answers "you can get there" about a date the user has not
    // chosen yet. Withhold the preview until the input it depends on exists.
    const awaitingDate = hasDate && !targetDate;
    const projectionFocus = useMemo(
        () => (isWishlist && !awaitingDate && Number.isFinite(parsedAmount) && parsedAmount > 0
            ? { id: null, targetAmount: parsedAmount, currentAmount: 0, targetDate: hasDate ? targetDate : null, priority }
            : null),
        [isWishlist, awaitingDate, parsedAmount, hasDate, targetDate, priority],
    );
    const { projection } = useWishlistProjection(projectionFocus);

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

        // The toggle is on but no day was picked — the countdown, the per-week
        // figure and the recap all hang off this, so it can't be skipped.
        if (hasDate && !targetDate) {
            Alert.alert(t('goal_needs_date'));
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
                // A dated goal is what used to be created as an "event". The
                // column still exists and is still written, because the recap
                // flow needs to know the user chose a day rather than merely
                // attached a deadline to an open-ended goal.
                // A wishlist item keeps its own kind even when dated: `kind` is
                // where user INTENT lives now that the date UI keys off
                // target_date, and "I mean to buy this thing" is exactly the
                // intent the reality check and AI Suggest hang off.
                kind: isWishlist ? 'wishlist' : (hasDate ? 'event' : 'goal'),
            };

            if (isWishlist && itemNote.trim()) {
                insertPayload.item_note = itemNote.trim();
            }

            // Only include shared goal fields when toggled on
            if (isShared) {
                insertPayload.invite_code = fallbackInviteCode;
                insertPayload.share_history_start_at = new Date().toISOString();
            }

            if (hasDate && targetDate) {
                insertPayload.target_date = targetDate;
            }

            const insertGoal = () => supabase
                .from('goals')
                .insert(insertPayload)
                .select('id, invite_code')
                .single();

            let { data: insertedGoal, error } = await insertGoal();

            // Pre-migration DBs have neither `kind` nor `priority`. Drop
            // whichever is missing and create the goal anyway — losing the
            // framing is far better than refusing to create the goal at all.
            // The date still lands in target_date either way.
            //
            // `item_note` FIRST, and on its own. isMissingEventColumn fires for
            // `kind`, `archived_at` OR `item_note`, so dropping all of them at
            // once meant a database that merely lacked `item_note` — which was
            // production's exact state until 20260729150000 landed — also lost
            // `kind`, saving a dated want as a plain 'goal' and silently
            // discarding both the wishlist AND the event framing the user asked
            // for. Retry narrowly, then widen only if it is really `kind`.
            if (isMissingEventColumn(error) && insertPayload.item_note !== undefined) {
                delete insertPayload.item_note;
                ({ data: insertedGoal, error } = await insertGoal());
            }
            if (isMissingEventColumn(error)) {
                delete insertPayload.kind;
                ({ data: insertedGoal, error } = await insertGoal());
            }
            // The `kind` column exists but its CHECK predates 'wishlist' (the
            // live state between 20260728150000 and 20260729150000). Fall back
            // to a value the constraint already accepts so the target is still
            // created — it simply reads as an ordinary dated goal until the
            // migration lands, exactly how events behaved before theirs.
            if (isUnsupportedGoalKind(error)) {
                insertPayload.kind = hasDate ? 'event' : 'goal';
                // `item_note` is deliberately NOT dropped here: this branch is
                // about the `kind` CHECK, and the column's own availability was
                // already settled above. Dropping it would bin a note the
                // database can perfectly well store.
                ({ data: insertedGoal, error } = await insertGoal());
            }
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
                has_target_date: hasDate && !!targetDate,
                target_amount: amount,
                priority,
            });
            // Dated goals keep emitting `event_created` too. The funnel that
            // question answers — "do people plan against a date, and how far
            // out?" — is unchanged by the two forms becoming one, and breaking
            // the series would lose the before/after read on this very change.
            if (hasDate && targetDate) {
                Analytics.eventCreated({
                    template: templateId ?? 'custom',
                    weeks_out: weeksOutBand(targetDate),
                    amount,
                    priority,
                });
            }
            if (isWishlist) {
                Analytics.wishlistCreated({
                    amount,
                    priority,
                    has_target_date: hasDate && !!targetDate,
                    // The verdict AT CREATION — the question is whether being
                    // told "no" up front changes what people do next.
                    reachable: projection?.basis === 'ok' ? projection.reachable : null,
                });
            }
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

    // Live preview of the number a dated goal will lead with, so the amount/date
    // pair is answerable ("£15/week — yeah, that's fine") before anything saves.
    const template = templateId ? getEventTemplate(templateId) : null;
    const previewAmount = parseMoneyInput(targetAmount);
    const datePace = hasDate && targetDate && Number.isFinite(previewAmount) && previewAmount > 0
        ? computeEventPace({
            target_amount: previewAmount,
            current_amount: 0,
            target_date: targetDate,
            currency_code: currencyCode,
        })
        : null;

    // Same countdown wording as the goal card itself — "Tomorrow", never "1 days".
    const previewCountdown = datePace
        ? (() => {
            const { text, count } = eventCountdownParts(datePace.daysLeft);
            return count === null ? translateUiString(text) : `${count} ${translateUiString(text)}`;
        })()
        : '';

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
                    <Text style={styles.headerTitle}>
                        {isWishlist ? t('wishlist_new_title') : 'New Goal'}
                    </Text>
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
                        <Text style={styles.label}>
                            {isWishlist ? t('wishlist_item_label') : 'Goal Name'}
                        </Text>
                        <TextInput
                            ref={goalNameRef}
                            style={styles.input}
                            placeholder={isWishlist ? t('wishlist_item_placeholder') : 'e.g., Emergency Fund, Spain Trip'}
                            placeholderTextColor="#666666"
                            value={goalName}
                            onChangeText={setGoalName}
                            onFocus={() => scrollToInput(goalNameRef)}
                            maxLength={50}
                            inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* What they actually want — wishlist only. Feeds the AI
                        price-band prompt and the Atlas handoff; never parsed. */}
                    {isWishlist && (
                        <View style={styles.section}>
                            <Text style={styles.label}>{t('wishlist_note_label')}</Text>
                            <TextInput
                                ref={itemNoteRef}
                                style={styles.input}
                                placeholder={t('wishlist_note_placeholder')}
                                placeholderTextColor="#666666"
                                value={itemNote}
                                onChangeText={setItemNote}
                                onFocus={() => scrollToInput(itemNoteRef)}
                                maxLength={140}
                                inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            />
                        </View>
                    )}

                    {/* Target Amount Input */}
                    <View style={styles.section}>
                        <Text style={styles.label}>
                            {isWishlist ? t('wishlist_price_label') : 'Target Amount'}
                        </Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                ref={targetAmountRef}
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder={template?.costHint ?? '0.00'}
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

                    {/* ---- The one fork: does this happen on a day? ----
                        Everything an "event" used to be lives behind this
                        toggle — countdown, per-week gap, recap once the day
                        passes. Off, it is an open-ended goal. */}
                    <View style={styles.section}>
                        <View style={styles.toggleRow}>
                            <View style={styles.toggleLabelGroup}>
                                <View style={styles.toggleTitleRow}>
                                    <CalendarDays color="#A78BFA" size={16} />
                                    <Text style={styles.label}>{t('goal_has_date_label')}</Text>
                                </View>
                                <Text style={styles.toggleHint}>{t('goal_has_date_hint')}</Text>
                            </View>
                            <Switch
                                value={hasDate}
                                onValueChange={handleDateToggle}
                                trackColor={{ false: '#374151', true: '#8B5CF6' }}
                                thumbColor={hasDate ? '#FFFFFF' : '#9CA3AF'}
                                ios_backgroundColor="#374151"
                            />
                        </View>

                        {hasDate && (
                            <>
                                {/* Optional shortcuts. The fields above already
                                    work on their own — these just fill the
                                    common ones in. */}
                                <Text style={[styles.label, styles.quickPickLabel]}>
                                    {t('goal_quick_pick_label')}
                                </Text>
                                <View style={styles.templateGrid}>
                                    {QUICK_PICKS.map((tpl) => {
                                        const selected = tpl.id === templateId;
                                        return (
                                            <Pressable
                                                key={tpl.id}
                                                style={[styles.templateChip, selected && styles.templateChipSelected]}
                                                onPress={() => handlePickTemplate(tpl.id)}
                                                accessibilityRole="radio"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={tpl.label}
                                            >
                                                <Text style={styles.templateEmoji} translate={false}>{tpl.emoji}</Text>
                                                <Text style={[styles.templateLabel, selected && styles.templateLabelSelected]}>
                                                    {tpl.label}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>

                                <Text style={[styles.label, styles.dateFieldLabel]}>{t('goal_date_label')}</Text>
                                <Pressable
                                    style={styles.dateButton}
                                    onPress={() => {
                                        // Commit the date the spinner is already
                                        // showing. DateTimePicker only fires
                                        // onChange when the wheel MOVES, so
                                        // opening it and tapping Done would
                                        // otherwise leave the field empty while
                                        // the user has plainly just seen a date
                                        // and agreed with it.
                                        if (!targetDate) setTargetDate(getMinDate().toISOString());
                                        setShowDatePicker((v) => !v);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('goal_date_label')}
                                >
                                    <Text style={targetDate ? styles.dateText : styles.datePlaceholder} translate={false}>
                                        {targetDate
                                            ? new Date(targetDate).toLocaleDateString(undefined, {
                                                weekday: 'short',
                                                day: 'numeric',
                                                month: 'long',
                                                year: 'numeric',
                                            })
                                            : t('goal_date_placeholder')}
                                    </Text>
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

                                {/* The number, before they commit to it. */}
                                {datePace && (
                                    <View style={styles.pacePreviewCard}>
                                        <Text style={styles.pacePreviewCountdown} translate={false}>
                                            {selectedEmoji} {goalName.trim() || translateUiString('Your Goal')} · {previewCountdown}
                                        </Text>
                                        <Text style={styles.pacePreviewPace} translate={false}>
                                            {datePace.showWeekly
                                                ? `${formatMoney(datePace.perWeek, currencyCode as CurrencyCode)}/${translateUiString('week to make it')}`
                                                : `${formatMoney(datePace.remaining, currencyCode as CurrencyCode)} ${translateUiString('to go before the day')}`}
                                        </Text>
                                    </View>
                                )}
                            </>
                        )}
                    </View>

                    {/* Priority — decides where spare money goes first, so it
                        sits right after the amount/deadline it competes on. */}
                    <View style={styles.section}>
                        <GoalPrioritySelector
                            value={priority}
                            onChange={(next) => {
                                setPriorityTouched(true);
                                setPriority(next);
                            }}
                        />
                    </View>

                    {/* Shared Goal Toggle — hidden for a want.
                        A shared row opens SharedGoalDetailScreen, and WishlistPanel
                        mounts only on the personal one, so sharing a want silently
                        threw away the entire feature it was created for: no reality
                        check, no AI Suggest, no Atlas handoff. Offering a toggle
                        that quietly deletes the point of the screen is worse than
                        not offering it — and "I want a watch" is a personal
                        statement anyway. Shared wants can come back when the shared
                        detail screen can host the panel. */}
                    {!isWishlist && (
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
                    )}

                    {/* The honest answer, live, before they commit to it.
                        Same component the item itself renders, so the verdict
                        cannot change between this screen and the next. */}
                    {isWishlist && projection && (
                        <View style={styles.section}>
                            <WishlistRealityCheck
                                projection={projection}
                                itemName={goalName}
                                currencyCode={currencyCode}
                                compact
                            />
                        </View>
                    )}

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
                            <Text style={styles.createButtonText}>
                                {isWishlist ? t('wishlist_create_button') : 'Create Goal'}
                            </Text>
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
    // ── Dated goal: quick picks, date field, pace preview ────────────────────
    quickPickLabel: {
        marginTop: 18,
    },
    dateFieldLabel: {
        marginTop: 18,
    },
    templateGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    templateChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 11,
        paddingHorizontal: 14,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#243244',
    },
    templateChipSelected: {
        backgroundColor: 'rgba(139,92,246,0.16)',
        borderColor: 'rgba(139,92,246,0.55)',
    },
    templateEmoji: {
        fontSize: 17,
        lineHeight: 21,
    },
    templateLabel: {
        fontSize: 14,
        color: '#C6D2DC',
        fontFamily: 'Inter_600SemiBold',
    },
    templateLabelSelected: {
        color: '#DDD3FE',
    },
    pacePreviewCard: {
        backgroundColor: 'rgba(139,92,246,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.3)',
        borderRadius: 16,
        padding: 16,
        marginTop: 16,
    },
    pacePreviewCountdown: {
        fontSize: 15,
        color: '#EDE9FE',
        fontFamily: 'Inter_700Bold',
    },
    pacePreviewPace: {
        fontSize: 20,
        color: '#C4B5FD',
        fontFamily: 'Inter_800ExtraBold',
        marginTop: 6,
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

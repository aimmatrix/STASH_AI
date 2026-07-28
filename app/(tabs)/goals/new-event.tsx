/**
 * New Event — templates over a blank form.
 *
 * An event is a goal (`goals.kind = 'event'`) with a date, so this screen is
 * deliberately NOT a second goal form: it picks a template, which fills in the
 * name and emoji, and then asks exactly two things — roughly what it costs, and
 * when it is. Everything else (priority, currency, the money rails) reuses what
 * the new-goal form already established.
 */
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { CalendarDays, ChevronLeft } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoalPrioritySelector } from '../../../components/GoalPrioritySelector';
import { KeyboardDoneBar } from '../../../components/KeyboardDoneBar';
import { Pressable } from '../../../components/Pressable';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import { Text } from '../../../components/Text';
import { TextInput } from '../../../components/TextInput';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { useTranslation } from '../../../context/LanguageContext';
import { Analytics, markActivatedOnce } from '../../../lib/analytics';
import { computeEventPace } from '../../../lib/goalDeadlines';
import {
    defaultPriorityForEvent,
    eventCountdownParts,
    EVENT_TEMPLATES,
    getEventTemplate,
    isMissingEventColumn,
    nextChristmas,
    weeksOutBand,
    type EventTemplateId,
} from '../../../lib/goalEvents';
import { emitGoalsChanged, isMissingPriorityColumn } from '../../../lib/goals';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { type GoalPriority } from '../../../lib/goalPriority';
import { formatMoney, type CurrencyCode } from '../../../constants/Currencies';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { canCreateGoal } from '../../../lib/subscription';
import { supabase } from '../../../lib/supabase';

const INPUT_ACCESSORY_ID = 'newEventInputs';

/** Events are always in the future — earliest selectable date is tomorrow. */
function getMinDate(): Date {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(0, 0, 0, 0);
    return d;
}

/** `goals.target_date` is a DATE column — send a local calendar day, not a UTC instant. */
function toDateColumn(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function NewEventScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();
    const { t } = useTranslation();

    const [templateId, setTemplateId] = useState<EventTemplateId>('festival');
    const [name, setName] = useState(getEventTemplate('festival').defaultName);
    const [cost, setCost] = useState('');
    const [eventDate, setEventDate] = useState<Date | null>(null);
    const [showDatePicker, setShowDatePicker] = useState(false);
    /**
     * True only once the user has actually moved the date wheel. The tap that
     * OPENS the picker commits the date it is already showing (see below), and
     * that shouldn't count as a choice — otherwise picking Christmas after
     * glancing at the picker would leave the event on tomorrow's date.
     */
    const [dateChosen, setDateChosen] = useState(false);
    const [priority, setPriority] = useState<GoalPriority>('medium');
    /** True once the user picks a priority by hand — stops the date from overriding them. */
    const [priorityTouched, setPriorityTouched] = useState(false);
    const [loading, setLoading] = useState(false);
    const [paywallVisible, setPaywallVisible] = useState(false);

    const scrollViewRef = useRef<ScrollView>(null);
    const template = getEventTemplate(templateId);

    // Priority follows the date until the user says otherwise: HIGH inside eight
    // weeks, MEDIUM beyond. Re-derived on every date change so moving the date
    // from December to next week actually changes what it means.
    useEffect(() => {
        if (priorityTouched) return;
        setPriority(defaultPriorityForEvent(eventDate));
    }, [eventDate, priorityTouched]);

    const handlePickTemplate = (id: EventTemplateId) => {
        const picked = getEventTemplate(id);
        setTemplateId(id);
        // Only overwrite a name the user hasn't personalised — switching
        // template shouldn't silently bin what they typed.
        setName((current) => {
            const wasTemplateName = EVENT_TEMPLATES.some((tpl) => tpl.defaultName === current);
            return current.trim() === '' || wasTemplateName ? picked.defaultName : current;
        });
        // Christmas has exactly one date a year — filling it in removes the only
        // remaining question for the most predictable event of the lot.
        if (id === 'christmas' && !dateChosen) setEventDate(nextChristmas());
        void Haptics.selectionAsync().catch(() => {});
    };

    const handleCreate = async () => {
        if (!user) {
            Alert.alert(t('event_create_failed'));
            return;
        }
        if (!name.trim()) {
            Alert.alert(t('event_needs_name'));
            return;
        }
        const amount = parseMoneyInput(cost);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert(t('event_needs_cost'));
            return;
        }
        if (!eventDate) {
            Alert.alert(t('event_needs_date'));
            return;
        }

        setLoading(true);
        try {
            // An event occupies a goal row, so it counts against the free-tier
            // goal limit exactly like a goal does.
            const allowed = await canCreateGoal(user.id);
            if (!allowed) {
                setLoading(false);
                setPaywallVisible(true);
                return;
            }

            const insertPayload: Record<string, any> = {
                user_id: user.id,
                name: name.trim(),
                emoji: template.emoji,
                target_amount: amount,
                current_amount: 0,
                is_top_goal: false,
                is_shared: false,
                currency_code: currencyCode,
                created_at: new Date().toISOString(),
                target_date: toDateColumn(eventDate),
                priority,
                kind: 'event',
            };

            const insertEvent = () => supabase
                .from('goals')
                .insert(insertPayload)
                .select('id')
                .single();

            let { data: inserted, error } = await insertEvent();

            // Pre-migration databases have no `kind` (and possibly no
            // `priority`). Drop whichever is missing and create the row anyway:
            // a plain dated goal is a far better outcome than refusing to save
            // what the user just typed.
            if (isMissingEventColumn(error)) {
                delete insertPayload.kind;
                ({ data: inserted, error } = await insertEvent());
            }
            if (isMissingPriorityColumn(error)) {
                delete insertPayload.priority;
                ({ data: inserted, error } = await insertEvent());
            }

            if (error || !inserted) {
                console.error('Error creating event:', error);
                Alert.alert(t('event_create_failed'), error?.message ?? '');
                setLoading(false);
                return;
            }

            emitGoalsChanged({ reason: 'created', goalId: inserted.id });
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            Analytics.eventCreated({
                template: templateId,
                weeks_out: weeksOutBand(eventDate),
                amount,
                priority,
            });
            // Same activation moment as creating a goal — this IS a goal.
            void markActivatedOnce('event_created');

            router.back();
        } catch (err) {
            console.error('Error creating event:', err);
            Alert.alert(t('event_create_failed'));
            setLoading(false);
        }
    };

    // Live preview of the number the card will lead with, so the cost/date pair
    // is answerable ("£15/week — yeah, that's fine") before anything is saved.
    const previewAmount = parseMoneyInput(cost);
    const preview = eventDate && Number.isFinite(previewAmount) && previewAmount > 0
        ? computeEventPace({
            target_amount: previewAmount,
            current_amount: 0,
            target_date: toDateColumn(eventDate),
            currency_code: currencyCode,
        })
        : null;

    // Same countdown wording as the event card itself — "Tomorrow", never "1 days".
    const previewCountdown = preview
        ? (() => {
            const { text, count } = eventCountdownParts(preview.daysLeft);
            return count === null ? translateUiString(text) : `${count} ${translateUiString(text)}`;
        })()
        : '';

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            >
                {/* Pushed screen — carries its own back button. */}
                <View style={styles.header}>
                    <Pressable
                        style={styles.backButton}
                        onPress={() => router.back()}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <Text style={styles.headerTitle}>{t('event_new_title')}</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <ScrollView
                    ref={scrollViewRef}
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* ---- Template picker ---- */}
                    <View style={styles.section}>
                        <Text style={styles.label}>{t('event_pick_template')}</Text>
                        <View style={styles.templateGrid}>
                            {EVENT_TEMPLATES.map((tpl) => {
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
                    </View>

                    {/* ---- Name. Pre-filled by every template except Custom. ---- */}
                    <View style={styles.section}>
                        <Text style={styles.label}>{t('event_name_label')}</Text>
                        <TextInput
                            style={styles.input}
                            placeholder={t('event_name_placeholder')}
                            placeholderTextColor="#666666"
                            value={name}
                            onChangeText={setName}
                            maxLength={50}
                            inputAccessoryViewID={INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* ---- Question 1: roughly how much ---- */}
                    <View style={styles.section}>
                        <Text style={styles.label}>{t('event_cost_label')}</Text>
                        <View style={styles.inputWithPrefix}>
                            <Text style={styles.prefix} translate={false}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.input, styles.inputWithPrefixField]}
                                placeholder={template.costHint}
                                placeholderTextColor="#666666"
                                value={cost}
                                onChangeText={setCost}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            />
                        </View>
                        <Text style={styles.hint}>{t('event_cost_hint')}</Text>
                    </View>

                    {/* ---- Question 2: when ---- */}
                    <View style={styles.section}>
                        <Text style={styles.label}>{t('event_date_label')}</Text>
                        <Pressable
                            style={styles.dateButton}
                            onPress={() => {
                                // Commit the date the spinner is already showing.
                                // DateTimePicker only fires onChange when the
                                // wheel MOVES, so opening it and tapping Done
                                // otherwise leaves the field empty while the
                                // user has plainly just seen a date and agreed
                                // with it.
                                if (!eventDate) setEventDate(getMinDate());
                                setShowDatePicker((v) => !v);
                            }}
                            accessibilityRole="button"
                            accessibilityLabel={t('event_date_label')}
                        >
                            <CalendarDays color="#A78BFA" size={17} strokeWidth={1.9} />
                            <Text style={eventDate ? styles.dateText : styles.datePlaceholder} translate={false}>
                                {eventDate
                                    ? eventDate.toLocaleDateString(undefined, {
                                        weekday: 'short', day: 'numeric', month: 'long', year: 'numeric',
                                    })
                                    : t('event_date_placeholder')}
                            </Text>
                        </Pressable>
                        {showDatePicker && (
                            <View style={styles.datePickerContainer}>
                                <DateTimePicker
                                    value={eventDate ?? getMinDate()}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    minimumDate={getMinDate()}
                                    themeVariant="dark"
                                    onChange={(_event: any, date?: Date) => {
                                        if (Platform.OS === 'android') setShowDatePicker(false);
                                        if (date) {
                                            setEventDate(date);
                                            setDateChosen(true);
                                        }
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

                    {/* ---- The number, before they commit to it ---- */}
                    {preview && (
                        <View style={styles.previewCard}>
                            <Text style={styles.previewCountdown} translate={false}>
                                {template.emoji} {name.trim() || template.defaultName} · {previewCountdown}
                            </Text>
                            <Text style={styles.previewPace} translate={false}>
                                {preview.showWeekly
                                    ? `${formatMoney(preview.perWeek, currencyCode as CurrencyCode)}/week to make it`
                                    : `${formatMoney(preview.remaining, currencyCode as CurrencyCode)} to go before the day`}
                            </Text>
                        </View>
                    )}

                    {/* ---- Priority: pre-set from how close the event is ---- */}
                    <View style={styles.section}>
                        <GoalPrioritySelector
                            value={priority}
                            onChange={(next) => {
                                setPriorityTouched(true);
                                setPriority(next);
                            }}
                        />
                    </View>
                </ScrollView>

                <View style={styles.footer}>
                    <Pressable
                        style={[styles.createButton, loading && styles.buttonDisabled]}
                        onPress={handleCreate}
                        disabled={loading}
                        accessibilityRole="button"
                        accessibilityLabel={t('event_create_cta')}
                    >
                        {loading
                            ? <ActivityIndicator color="#04140D" />
                            : <Text style={styles.createButtonText}>{t('event_create_cta')}</Text>}
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
            <ProPaywallModal visible={paywallVisible} onClose={() => setPaywallVisible(false)} />
        </SafeAreaView>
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
        paddingBottom: 40,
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
    hint: {
        fontSize: 12.5,
        color: '#6B7A88',
        marginTop: 8,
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
        color: '#A78BFA',
        paddingLeft: 16,
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    dateButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 15,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    dateText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter-Regular',
    },
    datePlaceholder: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter-Regular',
    },
    datePickerContainer: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        marginTop: 10,
        overflow: 'hidden',
    },
    datePicker: {
        alignSelf: 'center',
    },
    datePickerDone: {
        alignItems: 'center',
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: '#111827',
    },
    datePickerDoneText: {
        color: '#A78BFA',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    previewCard: {
        backgroundColor: 'rgba(139,92,246,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(139,92,246,0.3)',
        borderRadius: 16,
        padding: 16,
        marginBottom: 24,
    },
    previewCountdown: {
        fontSize: 15,
        color: '#EDE9FE',
        fontFamily: 'Inter_700Bold',
    },
    previewPace: {
        fontSize: 20,
        color: '#C4B5FD',
        fontFamily: 'Inter_800ExtraBold',
        marginTop: 6,
    },
    footer: {
        padding: 20,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
    },
    createButton: {
        height: 52,
        borderRadius: 14,
        backgroundColor: '#8B5CF6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    createButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
});

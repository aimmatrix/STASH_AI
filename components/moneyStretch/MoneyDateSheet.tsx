// components/moneyStretch/MoneyDateSheet.tsx
//
// "When does your next money come in?" One question, one primary action.
// Opens from the hero's date line when a stretch user has no usable future date
// (BalanceHeader `onChooseStretchDate`), and from the offer when a date lapsed.
//
// Chips (1 week / 2 weeks / End of month / Pick a date) reuse the Runway setup's date
// maths (lib/runway quickChipEndDate) and picker pattern; nothing is preselected,
// because we must never invent a date. "I'm not sure" closes and does nothing.
// Saving writes profiles.next_payday ('YYYY-MM-DD', local) with update().eq('id'),
// never an upsert (42501), then tells Home to refetch.
//
// Errors name the one thing to fix. A failed save keeps the selection and offers one
// retry. Offline disables Save with a one-line reason.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useCallback, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { OverlayKeyboardAvoidingView, ScreenOverlay, useScreenOverlaySafeInsets } from '../ScreenOverlay';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { accent, border, control, radius, surface, text, type as typeToken } from '../../constants/designTokens';
import { useNetwork } from '../../context/NetworkContext';
import { notifyProfileChanged } from '../../lib/profileEvents';
import { getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { formatPickedDate, localDateKey } from '../../lib/moneyStretch/dates';
import { addDays, quickChipEndDate, startOfLocalDay, type RunwayQuickChip } from '../../lib/runway';
import { supabase } from '../../lib/supabase';
import { calendarDaysBetween } from '../../utils/calendarDays';
import { useFocusOnMount } from './useSheetFocus';

interface Props {
    visible: boolean;
    onClose: () => void;
    userId: string | null | undefined;
    /** After a successful save: Home refetches so the hero counts down to the new date. */
    onSaved: (dateKey: string) => void;
    /** Test seam: "today". */
    now?: Date;
}

const CHIPS: { chip: RunwayQuickChip; label: string }[] = [
    { chip: 'one_week', label: '1 week' },
    { chip: 'two_weeks', label: '2 weeks' },
    { chip: 'end_of_month', label: 'End of month' },
    { chip: 'custom', label: 'Pick a date' },
];

type SheetError = 'no_date' | 'past' | 'far' | 'save' | null;

/** The furthest out a next-money date may be: a year. */
export const MAX_MONEY_DATE_DAYS = 365;

export function MoneyDateSheet({ visible, onClose, userId, onSaved, now }: Props) {
    const insets = useScreenOverlaySafeInsets();
    const { isOnline } = useNetwork();
    const titleRef = useFocusOnMount();
    const [chip, setChip] = useState<RunwayQuickChip | null>(null);
    const [date, setDate] = useState<Date | null>(null);
    const [showPicker, setShowPicker] = useState(false);
    const [error, setError] = useState<SheetError>(null);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);

    const today = useMemo(() => startOfLocalDay(now ?? new Date()), [now]);

    const pick = useCallback((next: RunwayQuickChip) => {
        Haptics.selectionAsync().catch(() => {});
        setChip(next);
        setError(null);
        if (next === 'custom') {
            setShowPicker(true);
            // The wheel starts a week out, and the date echoed above it is the one Save would write.
            setDate((cur) => cur ?? addDays(today, 7));
            return;
        }
        setShowPicker(false);
        setDate(quickChipEndDate(next, today));
    }, [today]);

    const close = useCallback(() => {
        if (savingRef.current) return;
        onClose();
    }, [onClose]);

    const save = useCallback(async () => {
        if (savingRef.current || !isOnline) return;
        if (!date) { setError('no_date'); return; }
        if (calendarDaysBetween(today, date) < 1) { setError('past'); return; }
        if (calendarDaysBetween(today, date) > MAX_MONEY_DATE_DAYS) { setError('far'); return; }
        if (!userId) { setError('save'); return; }
        const key = localDateKey(date);
        savingRef.current = true;
        setSaving(true);
        setError(null);
        try {
            const { error: writeError } = await supabase
                .from('profiles')
                .update({ next_payday: key })
                .eq('id', userId);
            if (writeError) throw writeError;
        } catch {
            savingRef.current = false;
            setSaving(false);
            setError('save');
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
            return;
        }
        savingRef.current = false;
        setSaving(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        notifyProfileChanged();
        AccessibilityInfo.announceForAccessibility(formatPickedDate(date, getActiveTranslationLanguage()));
        onSaved(key);
        onClose();
    }, [date, isOnline, onClose, onSaved, today, userId]);

    if (!visible) return null;

    const language = getActiveTranslationLanguage();
    const errorText = error === 'no_date' ? translateUiString('Choose a date first.')
        : error === 'past' ? translateUiString('Choose a day after today.')
        : error === 'far' ? translateUiString('Choose a date within a year.')
        : error === 'save' ? translateUiString('Couldn’t save the date. Your choice is still here.')
        : null;
    const disabled = saving || !isOnline;
    const restingBottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 34 : 20);

    return (
        <ScreenOverlay visible animationType="slide" onRequestClose={close} testID="money-date-overlay">
            <Pressable
                style={() => styles.backdrop}
                onPress={close}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
                testID="money-date-backdrop"
            />
            <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                <View style={styles.handle} />
                <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    <Text ref={titleRef} style={styles.title} accessibilityRole="header">When does your next money come in?</Text>

                    <View style={styles.chipRow}>
                        {CHIPS.map(({ chip: c, label }) => {
                            const selected = chip === c;
                            return (
                                <Pressable
                                    key={c}
                                    style={() => [styles.chip, selected && styles.chipSelected]}
                                    onPress={() => pick(c)}
                                    disabled={saving}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    testID={`money-date-chip-${c}`}
                                >
                                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
                                </Pressable>
                            );
                        })}
                    </View>

                    {date ? (
                        <Text style={styles.echo} translate={false} testID="money-date-echo">{formatPickedDate(date, language)}</Text>
                    ) : null}

                    {showPicker ? (
                        <View style={styles.pickerWrap}>
                            <DateTimePicker
                                value={date ?? addDays(today, 7)}
                                mode="date"
                                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                // The money arrives on a later day, so tomorrow is the earliest choice.
                                minimumDate={addDays(today, 1)}
                                maximumDate={addDays(today, MAX_MONEY_DATE_DAYS)}
                                themeVariant="dark"
                                onChange={(_e: unknown, picked?: Date) => {
                                    if (Platform.OS === 'android') setShowPicker(false);
                                    if (picked) { setDate(startOfLocalDay(picked)); setError(null); }
                                }}
                            />
                        </View>
                    ) : null}

                    {errorText ? (
                        <Text style={styles.error} translate={false} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="money-date-error">{errorText}</Text>
                    ) : null}
                </ScrollView>

                <View style={[styles.footer, { paddingBottom: restingBottom }]}>
                    {!isOnline ? (
                        <Text style={styles.offline} accessibilityLiveRegion="polite" testID="money-date-offline">
                            You’re offline. Connect to the internet to save.
                        </Text>
                    ) : null}
                    <Pressable
                        style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, disabled && styles.primaryDisabled]}
                        onPress={() => { void save(); }}
                        disabled={disabled}
                        accessibilityRole="button"
                        accessibilityState={{ disabled, busy: saving }}
                        testID="money-date-save"
                    >
                        {saving
                            ? <ActivityIndicator color={accent.onAccent} />
                            : <Text style={styles.primaryText}>{error === 'save' ? 'Try again' : 'Save date'}</Text>}
                    </Pressable>
                    {saving ? null : (
                        <Pressable
                            style={styles.quiet}
                            onPress={close}
                            accessibilityRole="button"
                            testID="money-date-not-sure"
                        >
                            <Text style={styles.quietText}>{"I'm not sure"}</Text>
                        </Pressable>
                    )}
                </View>
            </OverlayKeyboardAvoidingView>
        </ScreenOverlay>
    );
}

export default MoneyDateSheet;

const AMBER = '#F59E0B';

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        maxHeight: '92%',
    },
    handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10 },
    // flexShrink, never flex:1 on the content container (that kills scrolling).
    scroll: { flexShrink: 1 },
    content: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12, gap: 14 },
    title: { fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999,
        justifyContent: 'center', backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
    },
    chipSelected: { backgroundColor: accent.washStrong, borderColor: accent.base },
    chipText: { ...typeToken.button, fontWeight: '500', color: text.secondary },
    chipTextSelected: { color: accent.light },
    echo: { ...typeToken.body, color: text.bright, fontWeight: '600' },
    pickerWrap: { backgroundColor: surface.card, borderRadius: radius.control, overflow: 'hidden' },
    error: { ...typeToken.label, fontSize: 14, color: '#f87171' },
    footer: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
    offline: { ...typeToken.body, color: AMBER },
    primary: {
        minHeight: control.height, borderRadius: radius.control, backgroundColor: accent.base,
        paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center',
    },
    primaryPressed: { backgroundColor: accent.deep },
    primaryDisabled: { opacity: 0.4 },
    primaryText: { ...typeToken.button, fontSize: 17, color: accent.onAccent, textAlign: 'center' },
    // A quiet text link, never a second button (docs/design/PRINCIPLES.md rule 2). 44pt target.
    quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    quietText: { ...typeToken.button, fontWeight: '500', color: text.secondary },
});

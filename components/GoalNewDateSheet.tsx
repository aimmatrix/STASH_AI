// components/GoalNewDateSheet.tsx
//
// "New date" for a goal whose date has passed (Goals tab › Date passed).
//
//   Pick a new date                                   X
//   🎪 Glastonbury
//   Fri 12 Dec
//   At your plan of £20 a week: Fri 12 Dec        <- only with evidence
//   [ Use Fri 12 Dec ]                            <- the one primary action
//   Pick another date                             <- quiet link, opens the calendar
//
// With no evidence (no plan, no documented recent pace) there is no suggestion
// and no pace claim: the calendar shows straight away under one line pointing at
// saving plans, and the primary action is "Save new date".
//
// The suggestion comes from lib/goalCoach/recoveryDate.ts. It is loaded here
// (the goal, the viewer's plan and their contributions) so every caller gets it
// without passing anything. Shared goals get none: a plan and a pace are one
// person's, while what is left is the whole group's.
//
// Only the date changes (lib/goals.ts rescheduleGoal): the money, priority, plan
// and history stay. Once saved the goal is current again, so it moves back to the
// Active tab on its own.
//
// iOS gets an in-tree sheet (ScreenOverlay, never a transparent <Modal>: see the
// freeze class documented in components/ScreenOverlay.tsx). Android's picker is
// already its own dialog, so with no suggestion the date is saved as soon as it
// is set; with one, the sheet shows it and "Pick another date" opens that dialog.

import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ScreenOverlay, useScreenOverlaySafeInsets } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { accent, border, control, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import type { Goal } from '../hooks/useGoals';
import {
    suggestRecoveryDate,
    RECENT_PACE_LOOKBACK_DAYS,
    type RecoveryContribution,
    type RecoveryPlan,
    type RecoverySuggestion,
} from '../lib/goalCoach/recoveryDate';
import { localDayKey } from '../lib/goalCoach/schedule';
import { goalDayForSave, parseGoalDay } from '../lib/goalEvents';
import { fetchGoalPlan } from '../lib/goalPlans';
import { rescheduleGoal } from '../lib/goals';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { pickedDateLabel } from '../lib/planCopy';
import { supabase } from '../lib/supabase';

/** The sheet opens inside the tab screen, so its action must sit above the floating tab bar. */
const TAB_BAR_CLEARANCE = 72;

interface GoalNewDateSheetProps {
    /** The goal to move; null keeps the sheet closed. */
    goal: Goal | null;
    onClose: () => void;
}

/** Tomorrow at local midnight: the earliest a new date can be. */
function tomorrow(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}

/** Where the picker starts when nothing is suggested: a month out, a sensible "try again" horizon. */
function suggestedDate(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

/** A hung read must never hold the sheet back: past this, there is simply no suggestion. */
const LOAD_TIMEOUT_MS = 4000;

const NONE: RecoverySuggestion = { basis: 'none', dateKey: null };

interface LoadedSuggestion {
    suggestion: RecoverySuggestion;
    /** The goal's currency, for the plan amount in the basis line. */
    currency: string;
}

const NO_SUGGESTION: LoadedSuggestion = { suggestion: NONE, currency: 'GBP' };

/** "Fri 12 Dec", with the year once the day is not in the current year. */
function dayLabel(key: string, todayKey: string): string {
    const base = pickedDateLabel(key);
    if (key.slice(0, 4) === todayKey.slice(0, 4)) return base;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    if (!m) return base;
    try {
        const lang = getActiveTranslationLanguage();
        return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, {
            weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        }).format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
    } catch {
        return base;
    }
}

function cadenceWord(cadence: 'weekly' | 'fortnightly' | 'monthly'): string {
    switch (cadence) {
        case 'weekly': return translateUiString('a week');
        case 'fortnightly': return translateUiString('a fortnight');
        case 'monthly': return translateUiString('a month');
    }
}

/**
 * The suggestion for one goal, from fresh reads: the goal row (the card's copy
 * can be stale, and the goal screen passes only an id), the viewer's active plan
 * and their own recent contributions. Anything unreadable degrades to "none".
 */
async function loadSuggestion(userId: string, goalId: string): Promise<LoadedSuggestion> {
    try {
        const since = new Date(Date.now() - (RECENT_PACE_LOOKBACK_DAYS + 10) * 24 * 60 * 60 * 1000).toISOString();
        const [goalRes, planRead, contribRes] = await Promise.all([
            supabase
                .from('goals')
                .select('target_amount, current_amount, currency_code, is_shared')
                .eq('id', goalId)
                .maybeSingle(),
            fetchGoalPlan(userId, goalId),
            supabase
                .from('goal_contributions')
                .select('amount, withdrawn_amount, fully_withdrawn_at, created_at')
                .eq('goal_id', goalId)
                .eq('contributor_id', userId)
                .gte('created_at', since),
        ]);
        const row = goalRes.error ? null : goalRes.data as {
            target_amount: number | string | null;
            current_amount: number | string | null;
            currency_code: string | null;
            is_shared: boolean | null;
        } | null;
        if (!row || row.is_shared) return NO_SUGGESTION;
        const target = Number(row.target_amount);
        const saved = Number(row.current_amount);
        if (!Number.isFinite(target) || !Number.isFinite(saved)) return NO_SUGGESTION;
        const plan = planRead.status === 'ok' ? planRead.plan : null;
        const currency = row.currency_code || plan?.currency || 'GBP';
        const recoveryPlan: RecoveryPlan | null = plan
            ? { amount: plan.amount, cadence: plan.cadence, firstDueDate: plan.firstDueDate }
            : null;
        const contributions: RecoveryContribution[] | null = contribRes.error
            ? null
            : ((contribRes.data ?? []) as {
                amount: number | string;
                withdrawn_amount: number | string | null;
                fully_withdrawn_at: string | null;
                created_at: string;
            }[]).map((c) => ({
                amount: Number(c.amount),
                withdrawnAmount: c.withdrawn_amount == null ? null : Number(c.withdrawn_amount),
                fullyWithdrawnAt: c.fully_withdrawn_at,
                createdAt: c.created_at,
            }));
        return {
            currency,
            suggestion: suggestRecoveryDate({
                goal: { target, saved, currency },
                plan: recoveryPlan,
                contributions,
                todayKey: localDayKey(new Date()),
            }),
        };
    } catch {
        return NO_SUGGESTION;
    }
}

export function GoalNewDateSheet({ goal, onClose }: GoalNewDateSheetProps) {
    const insets = useScreenOverlaySafeInsets();
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const [date, setDate] = useState<Date>(suggestedDate);
    const [saving, setSaving] = useState(false);
    // null while the suggestion is being worked out.
    const [loaded, setLoaded] = useState<LoadedSuggestion | null>(null);
    const suggestion = loaded?.suggestion ?? null;
    // The person chose "Pick another date": the calendar replaces the suggestion.
    const [custom, setCustom] = useState(false);

    const goalId = goal?.id ?? null;
    const hasSuggestion = !!suggestion && suggestion.basis !== 'none';
    const todayKey = localDayKey(new Date());

    const openAndroidPicker = (initial: Date, onCancel: () => void) => {
        DateTimePickerAndroid.open({
            value: initial,
            mode: 'date',
            minimumDate: tomorrow(),
            onChange: (event, picked) => {
                if (event.type !== 'set' || !picked) {
                    onCancel();
                    return;
                }
                void save(picked);
            },
        });
    };

    // Every open starts from a fresh suggestion, not the last goal's. On Android
    // the system dialog IS the sheet when there is nothing to suggest: opened
    // imperatively, so a re-render while saving can never present it a second time.
    useEffect(() => {
        if (!goalId) return;
        let cancelled = false;
        setLoaded(null);
        setCustom(false);
        setDate(suggestedDate());
        const timeout = new Promise<LoadedSuggestion>((resolve) => { setTimeout(() => resolve(NO_SUGGESTION), LOAD_TIMEOUT_MS); });
        const load = userId ? loadSuggestion(userId, goalId) : Promise.resolve(NO_SUGGESTION);
        void Promise.race([load, timeout]).then((result) => {
            if (cancelled) return;
            setLoaded(result);
            const parsed = result.suggestion.dateKey ? parseGoalDay(result.suggestion.dateKey) : null;
            if (parsed) setDate(parsed);
            if (result.suggestion.basis === 'none' && Platform.OS === 'android') {
                openAndroidPicker(suggestedDate(), onClose);
            }
        });
        return () => { cancelled = true; };
        // Keyed by goal and person; `save`/`onClose` read the current goal by closure.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [goalId, userId]);

    const save = async (picked: Date) => {
        if (!goal || saving) return;
        const dayKey = goalDayForSave(picked);
        if (!dayKey) return;
        setSaving(true);
        const ok = await rescheduleGoal(goal.id, dayKey);
        setSaving(false);
        if (!ok) {
            Alert.alert(translateUiString("Couldn't save the new date. Try again."));
            if (Platform.OS === 'android' && !hasSuggestion) onClose();
            return;
        }
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onClose();
    };

    const pickedKey = goalDayForSave(date) ?? todayKey;
    const pickedLabel = dayLabel(pickedKey, todayKey);

    const basisLine = useMemo(() => {
        if (!suggestion || suggestion.basis === 'none' || !suggestion.dateKey) return null;
        const label = dayLabel(suggestion.dateKey, todayKey);
        if (suggestion.basis === 'plan') {
            return fillTokens(translateUiString('At your plan of {amount} {cadence}: {date}'), {
                '{amount}': formatMoneyAnyCurrency(suggestion.amount, loaded?.currency ?? 'GBP'),
                '{cadence}': cadenceWord(suggestion.cadence),
                '{date}': label,
            });
        }
        return fillTokens(translateUiString('At your recent pace: {date}'), { '{date}': label });
    }, [suggestion, todayKey, loaded?.currency]);

    if (!goal) return null;

    // Android: nothing to suggest means the system dialog alone; a suggestion
    // (or the wait for one) still needs the sheet to say where the date is from.
    if (Platform.OS === 'android' && (!suggestion || !hasSuggestion)) return null;

    const loading = suggestion === null;
    const showCalendar = !loading && (custom || !hasSuggestion) && Platform.OS !== 'android';
    const confirmDisabled = saving || loading;

    return (
        <ScreenOverlay visible animationType="slide" onRequestClose={onClose} testID="goal-new-date-overlay">
            <Pressable
                style={() => [styles.backdrop, { minHeight: insets.top + 8 }]} /* no press-dim: this is a modal backdrop/scrim */
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Close')}
            />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + TAB_BAR_CLEARANCE }]}>
                <View style={styles.handle} />
                <View style={styles.header}>
                    <Text style={styles.title}>Pick a new date</Text>
                    <Pressable
                        onPress={onClose}
                        style={styles.closeBtn}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close')}
                    >
                        <X color={text.secondary} size={22} />
                    </Pressable>
                </View>
                <Text style={styles.goalName} numberOfLines={1} translate={false}>
                    {goal.emoji} {goal.name}
                </Text>

                {/* The calendar scrolls on a small phone, so the action below always fits. */}
                <ScrollView style={styles.body} bounces={false} showsVerticalScrollIndicator={false}>
                {loading ? (
                    <View style={styles.loading} testID="goal-new-date-loading">
                        <ActivityIndicator color={accent.base} />
                    </View>
                ) : null}

                {!loading && hasSuggestion && !custom ? (
                    <View style={styles.suggestion} testID="goal-new-date-suggestion">
                        <Text style={styles.suggestedDate} translate={false}>{pickedLabel}</Text>
                        {basisLine ? <Text style={styles.basis} translate={false}>{basisLine}</Text> : null}
                    </View>
                ) : null}

                {!loading && !hasSuggestion ? (
                    <Text style={styles.note}>
                        {'Choose a date you can keep. You can set up a saving plan on the goal.'}
                    </Text>
                ) : null}

                {showCalendar ? (
                    <DateTimePicker
                        value={date}
                        mode="date"
                        display="inline"
                        minimumDate={tomorrow()}
                        themeVariant="dark"
                        accentColor={accent.base}
                        onChange={(_event: unknown, picked?: Date) => {
                            if (picked) setDate(picked);
                        }}
                        style={styles.picker}
                    />
                ) : null}
                </ScrollView>

                {!loading ? (
                    <Pressable
                        style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, saving && styles.primaryDisabled]}
                        onPress={() => save(date)}
                        disabled={confirmDisabled}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: confirmDisabled, busy: saving }}
                    >
                        {saving
                            ? <ActivityIndicator color={accent.onAccent} />
                            : hasSuggestion
                                ? (
                                    <Text style={styles.primaryText} translate={false}>
                                        {fillTokens(translateUiString('Use {date}'), { '{date}': pickedLabel })}
                                    </Text>
                                )
                                : <Text style={styles.primaryText}>Save new date</Text>}
                    </Pressable>
                ) : null}

                {!loading && hasSuggestion && !custom ? (
                    <Pressable
                        style={styles.link}
                        hitSlop={8}
                        onPress={() => {
                            if (Platform.OS === 'android') {
                                openAndroidPicker(date, () => {});
                            } else {
                                setCustom(true);
                            }
                        }}
                        accessibilityRole="button"
                    >
                        <Text style={styles.linkText}>{'Pick another date'}</Text>
                    </Pressable>
                ) : null}
            </View>
        </ScreenOverlay>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        paddingHorizontal: 20,
        flexShrink: 1,
    },
    body: {
        flexGrow: 0,
        flexShrink: 1,
    },
    handle: {
        width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 10 },
    title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    // A 44pt tap target (hitSlop adds more around it), however large the text is.
    closeBtn: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    goalName: { ...typeToken.body, color: text.secondary },
    picker: { alignSelf: 'stretch', marginVertical: 8 },
    loading: { minHeight: 120, alignItems: 'center', justifyContent: 'center' },
    suggestion: { paddingVertical: 20, gap: 6 },
    suggestedDate: { fontSize: 26, lineHeight: 32, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    basis: { ...typeToken.body, color: text.secondary },
    note: { ...typeToken.body, color: text.secondary, paddingTop: 8, paddingBottom: 4 },
    // A quiet text link under the one primary action; 44pt tall to tap.
    link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    linkText: { ...typeToken.body, color: text.secondary },
    primary: {
        minHeight: control.height, borderRadius: radius.control, backgroundColor: accent.base,
        paddingVertical: 12, paddingHorizontal: 16,
        alignItems: 'center', justifyContent: 'center',
    },
    primaryPressed: { backgroundColor: accent.deep },
    primaryDisabled: { opacity: 0.6 },
    primaryText: { ...typeToken.button, fontSize: 17, color: accent.onAccent, textAlign: 'center' },
});

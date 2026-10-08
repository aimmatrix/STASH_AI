// components/goalCoach/GoalPlanSheet.tsx
//
// Review, create or adjust a goal plan. One primary action, "Use this plan",
// which SAVES the agreement only: it records no money and moves no money. Its
// one financial effect — what the daily spending number will hold back — is
// computed by the same engine as the dashboard (lib/goalCoach/money.planImpact)
// and shown before the tap, never hidden in a disclosure.
//
// The draft lives in this component and survives closing and reopening the
// sheet and expanding "More plan options"; it is reset only when the plan
// revision it was based on changes or a different mode is opened.

import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { BottomSheetTextInput } from '../BottomSheetTextInput';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { Disclosure } from '../ui/Disclosure';
import { SUPPORTED_CURRENCIES, formatMoneyAnyCurrency, type CurrencyCode } from '../../constants/Currencies';
import { Analytics } from '../../lib/analytics';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { affordableContributionMinor, planFits, roundDownFriendly, type Capacity } from '../../lib/goalCoach/capacity';
import { defaultFormatDay, suggestCheckpoint, type CoachView } from '../../lib/goalCoach/coach';
import type { PlanImpact } from '../../lib/goalCoach/money';
import {
    isScheduledCadence,
    localDayKey,
    nextDueOnOrAfter,
    projectFinish,
    storedDateToKey,
    toMajor,
    toMinor,
    type PlanCadence,
} from '../../lib/goalCoach/schedule';
import type { GoalPlan, GoalPlanDraft, ReservablePlan } from '../../lib/goalCoach/types';
import type { PlanWrite } from '../../lib/goalPlans';
import { dayNumberFromKey } from '../../utils/calendarDays';

export type PlanSheetMode = 'review' | 'set' | 'adjust' | 'tight' | 'revise';

export interface GoalPlanSheetRef {
    open: (mode: PlanSheetMode) => void;
    close: () => void;
}

export interface GoalPlanSheetProps {
    goal: { id: string; name: string; emoji?: string | null; target_amount: number; current_amount: number; target_date?: string | null; currency: string; is_shared?: boolean | null };
    plan: GoalPlan | null;
    view: CoachView | null;
    capacity: Capacity;
    /** Next payday from the engine, for the "Starts" choice. */
    nextPaydayKey: string | null;
    impactFor: (draft: ReservablePlan | null) => PlanImpact | null;
    savePlan: (draft: GoalPlanDraft, requestId: string, assumptions?: Record<string, unknown>) => Promise<PlanWrite>;
    clearPlan: () => Promise<boolean>;
    snooze: () => Promise<boolean>;
    newRequestId: () => string;
}

const CADENCE_LABEL: Record<PlanCadence, string> = {
    weekly: 'Weekly',
    fortnightly: 'Fortnightly',
    monthly: 'Monthly',
    when_paid: 'When money comes in',
};

const CADENCE_WORD: Record<PlanCadence, string> = {
    weekly: 'a week',
    fortnightly: 'a fortnight',
    monthly: 'a month',
    when_paid: 'when money comes in',
};

export const GoalPlanSheet = forwardRef<GoalPlanSheetRef, GoalPlanSheetProps>(function GoalPlanSheet(props, ref) {
    const { goal, plan, view, capacity, nextPaydayKey, impactFor } = props;
    const cur = goal.currency;
    const symbol = SUPPORTED_CURRENCIES[cur as CurrencyCode]?.symbol ?? cur;
    const money = (major: number) => formatMoneyAnyCurrency(major, cur);
    const sheetRef = useRef<BottomSheet>(null);

    const [mode, setMode] = useState<PlanSheetMode>('review');
    const [amountText, setAmountText] = useState('');
    const [cadence, setCadence] = useState<PlanCadence>('weekly');
    const [startKey, setStartKey] = useState<string>(localDayKey(new Date()));
    const [reason, setReason] = useState('');
    const [constraintNote, setConstraintNote] = useState('');
    const [checkpointText, setCheckpointText] = useState('');
    const [reminders, setReminders] = useState<'in_app' | 'off'>('in_app');
    const [optionsOpen, setOptionsOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const requestIdRef = useRef<string | null>(null);
    const seededFor = useRef<string | null>(null);

    const remainingMinor = Math.max(0, toMinor(goal.target_amount - goal.current_amount, cur));
    const todayKey = localDayKey(new Date());
    // The existing plan's next date on its own schedule (null for no plan or
    // a when-paid plan).
    const planNextKey = plan?.firstDueDate && isScheduledCadence(plan.cadence)
        ? nextDueOnOrAfter(plan.firstDueDate, plan.cadence, todayKey)
        : null;

    const seed = useCallback((nextMode: PlanSheetMode) => {
        const seedKey = `${nextMode}:${plan?.revision ?? 0}`;
        if (seededFor.current === seedKey) return; // keep the draft
        seededFor.current = seedKey;
        const baseCadence: PlanCadence = plan?.cadence ?? (capacity.status === 'unknown' && capacity.reason === 'irregular_income' ? 'when_paid' : 'weekly');
        const suggested = affordableContributionMinor({
            capacity,
            cadence: isScheduledCadence(baseCadence) ? baseCadence : 'weekly',
            currency: cur,
            remainingMinor,
            requiredPerContributionMinor: view?.facts.requiredMinor ?? null,
        });
        let amountMinor: number | null = plan ? toMinor(plan.amount, cur) : suggested;
        if (nextMode === 'tight' && plan) {
            const half = roundDownFriendly(Math.floor(toMinor(plan.amount, cur) / 2), cur);
            amountMinor = half > 0 ? half : toMinor(1, cur);
        }
        if (nextMode === 'set') amountMinor = plan ? toMinor(plan.amount, cur) : null;
        setAmountText(amountMinor ? String(toMajor(amountMinor, cur)) : '');
        setCadence(baseCadence);
        // Adjusting keeps the plan's own rhythm (its weekday / day of month):
        // start from its next date, not today.
        setStartKey(planNextKey ?? todayKey);
        setReason(plan?.reason ?? '');
        setConstraintNote(plan?.constraintNote ?? '');
        setCheckpointText(plan?.checkpointAmount != null ? String(plan.checkpointAmount) : '');
        setReminders(plan?.reminders ?? 'in_app');
        setOptionsOpen(false);
        setMessage(null);
        requestIdRef.current = null;
    }, [plan, planNextKey, capacity, cur, remainingMinor, view?.facts.requiredMinor, todayKey]);

    useImperativeHandle(ref, () => ({
        open: (nextMode) => {
            setMode(nextMode);
            seed(nextMode);
            // One request id per review: every retry of this tap reuses it.
            if (!requestIdRef.current) requestIdRef.current = props.newRequestId();
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }), [seed, props]);

    const amount = parseMoneyInput(amountText, cur);
    const amountValid = Number.isFinite(amount) && amount > 0;
    const amountMinor = amountValid ? toMinor(amount, cur) : 0;
    const firstDue = isScheduledCadence(cadence) ? startKey : null;

    const draftPlan: ReservablePlan | null = amountValid
        ? { amount, cadence, firstDueDate: firstDue, acceptedDay: todayKey }
        : null;
    const impact = useMemo(() => (draftPlan ? impactFor(draftPlan) : null),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [impactFor, amount, cadence, firstDue, todayKey, amountValid]);

    const fits = amountValid ? planFits({ capacity, cadence, amountMinor }) : 'unknown';
    const affordableHere = affordableContributionMinor({
        capacity, cadence: isScheduledCadence(cadence) ? cadence : 'weekly', currency: cur, remainingMinor,
    });
    const projection = amountValid ? projectFinish({ remainingMinor, amountMinor, firstDueKey: firstDue, cadence }) : null;
    const deadlineKey = storedDateToKey(goal.target_date ?? null);
    const checkpointSuggestion = amountValid
        ? suggestCheckpoint({ savedMinor: toMinor(goal.current_amount, cur), targetMinor: toMinor(goal.target_amount, cur), amountMinor, currency: cur })
        : null;

    const fitLine = !amountValid
        ? null
        : fits === 'fits'
            ? t('Fits your money this pay cycle.')
            : fits === 'too_much'
                ? (affordableHere
                    ? fillTokens(t('More than this pay cycle has room for. About {amount} {cadence} fits.'), { '{amount}': money(toMajor(affordableHere, cur)), '{cadence}': t(CADENCE_WORD[cadence]) })
                    : t('This pay cycle has no room for it. You can still choose it, or pick a later start.'))
                : t('Not checked against your bills and income.');

    const finishLine = !amountValid
        ? null
        : cadence === 'when_paid'
            ? t('No set dates, so no finish date. Add it when money comes in.')
            : projection
                ? fillTokens(t('{n} contributions · finish by {date}'), { '{n}': String(projection.contributions), '{date}': defaultFormatDay(projection.finishKey) })
                    + (deadlineKey && dayNumberFromKey(projection.finishKey)! > dayNumberFromKey(deadlineKey)!
                        ? ` · ${fillTokens(t('after your goal date ({date})'), { '{date}': defaultFormatDay(deadlineKey) })}`
                        : '')
                : null;

    const homeMoney = (n: number) => formatMoneyAnyCurrency(n, impact?.homeCurrency || cur);
    const impactLine = (() => {
        if (!amountValid) return null;
        if (!impact) return t('We couldn’t work out the effect on your daily spending right now.');
        if (impact.reservesOff) return t('Your daily spending number doesn’t hold money back for goals (you turned this off), so it won’t change.');
        if (cadence === 'when_paid') return t('With no set dates, your daily spending number won’t hold money back for this goal.');
        // Same figure Home headlines: the week when there is one, else the day.
        const weekly = impact.weekLeftBefore != null && impact.weekLeftAfter != null;
        const parts = [weekly
            ? fillTokens(t('Left this week: {before} → {after}'), { '{before}': homeMoney(impact.weekLeftBefore!), '{after}': homeMoney(impact.weekLeftAfter!) })
            : fillTokens(t('Daily spending today: {before} → {after}'), { '{before}': homeMoney(impact.dailyBefore), '{after}': homeMoney(impact.dailyAfter) })];
        if (impact.capped) parts.push(t('Your goals together ask for more than your daily number can hold back, so part of this plan isn’t protected.'));
        return parts.join('. ');
    })();

    const checkpointValue = checkpointText.trim() ? parseMoneyInput(checkpointText, cur) : null;
    const checkpointValid = checkpointValue == null || (Number.isFinite(checkpointValue) && checkpointValue > 0 && checkpointValue <= goal.target_amount);

    const handleSave = async () => {
        if (!amountValid) {
            setMessage(fillTokens(t('Enter an amount, like {example}.'), { '{example}': money(20) }));
            return;
        }
        if (!checkpointValid) {
            setMessage(t('The checkpoint must be more than zero and no more than the goal.'));
            setOptionsOpen(true);
            return;
        }
        Keyboard.dismiss();
        setSaving(true);
        setMessage(null);
        const requestId = requestIdRef.current ?? (requestIdRef.current = props.newRequestId());
        const draft: GoalPlanDraft = {
            amount,
            cadence,
            firstDueDate: firstDue,
            checkpointAmount: checkpointValue,
            reason: reason.trim() || null,
            constraintNote: constraintNote.trim() || null,
            reminders,
        };
        const previous = plan;
        const res = await props.savePlan(draft, requestId, {
            capacity: capacity.status,
            ...(capacity.status !== 'unknown' ? { spare_minor: capacity.breakdown.spareMinor, basis: capacity.breakdown.basis } : { reason: capacity.reason }),
            fits,
            affordable_minor: affordableHere,
        });
        setSaving(false);
        if (res.status === 'saved') {
            requestIdRef.current = null;
            seededFor.current = null;
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (previous) {
                Analytics.goalPlanRevised({
                    cadence,
                    fits,
                    direction: amount < previous.amount ? 'smaller' : amount > previous.amount ? 'larger' : 'same',
                    trigger: mode,
                });
            } else {
                Analytics.goalPlanAccepted({ cadence, fits, has_reason: !!draft.reason, has_checkpoint: draft.checkpointAmount != null, is_shared: !!goal.is_shared });
            }
            sheetRef.current?.close();
            return;
        }
        if (res.status === 'conflict') {
            requestIdRef.current = props.newRequestId();
            seededFor.current = null;
            setMessage(t('This plan changed on another device. We’ve loaded the latest; check it and tap again.'));
            return;
        }
        if (res.status === 'unavailable') {
            setMessage(t('Saving plans isn’t switched on yet. Nothing was saved.'));
            return;
        }
        // Network or server error: keep the draft AND the request id, so a retry
        // can never create a second plan if the first actually landed.
        setMessage(t('Couldn’t save your plan. Check your connection and tap again.'));
    };

    const handleStop = () => {
        Alert.alert(
            t('Stop using this plan?'),
            t('Your savings stay where they are. Your daily spending number goes back to its usual hold for this goal.'),
            [
                { text: t('Keep plan'), style: 'cancel' },
                {
                    text: t('Stop plan'),
                    style: 'destructive',
                    onPress: async () => {
                        const ok = await props.clearPlan();
                        if (ok) {
                            Analytics.goalPlanCleared();
                            sheetRef.current?.close();
                        } else {
                            setMessage(t('Couldn’t stop the plan. Try again.'));
                        }
                    },
                },
            ],
        );
    };

    const handleSkip = async () => {
        const ok = await props.snooze();
        if (ok) {
            Analytics.goalPlanSnoozed({ state: 'tight_skip' });
            sheetRef.current?.close();
        } else {
            setMessage(t('Couldn’t update the plan. Try again.'));
        }
    };

    const title = mode === 'tight'
        ? t('Make the next step smaller')
        : plan ? t('Adjust your plan') : t('Your plan');

    const startOptions: { key: string; label: string }[] = [{ key: todayKey, label: t('Today') }];
    if (nextPaydayKey && nextPaydayKey !== todayKey) {
        startOptions.push({ key: nextPaydayKey, label: fillTokens(t('Payday, {date}'), { '{date}': defaultFormatDay(nextPaydayKey) }) });
    }
    if (planNextKey && !startOptions.some((o) => o.key === planNextKey)) {
        startOptions.push({ key: planNextKey, label: defaultFormatDay(planNextKey) });
    }
    if (!startOptions.some((o) => o.key === startKey)) {
        startOptions.push({ key: startKey, label: defaultFormatDay(startKey) });
    }

    return (
        <BottomSheet
            ref={sheetRef}
            index={-1}
            snapPoints={['88%']}
            enablePanDownToClose
            backgroundStyle={styles.sheetBg}
            handleIndicatorStyle={styles.sheetHandle}
            keyboardBehavior="interactive"
            keyboardBlurBehavior="restore"
            android_keyboardInputMode="adjustResize"
        >
            <BottomSheetScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.header}>
                    <Text style={styles.title} accessibilityRole="header">{title}</Text>
                    <Pressable onPress={() => { Keyboard.dismiss(); sheetRef.current?.close(); }} style={styles.cancel} accessibilityRole="button">
                        <Text style={styles.cancelText}>Cancel</Text>
                    </Pressable>
                </View>
                <Text style={styles.goalName} translate={false}>{goal.emoji ? `${goal.emoji} ` : ''}{goal.name}</Text>
                <Text style={styles.context}>
                    {fillTokens(t('{saved} of {target} saved · {remaining} left'), {
                        '{saved}': money(goal.current_amount),
                        '{target}': money(goal.target_amount),
                        '{remaining}': money(toMajor(remainingMinor, cur)),
                    })}
                </Text>

                <View style={styles.group}>
                    <Text style={styles.label}>Amount each time</Text>
                    <View style={styles.inputRow}>
                        <Text style={styles.prefix} translate={false}>{symbol}</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            value={amountText}
                            onChangeText={(v) => { setAmountText(v); setMessage(null); }}
                            keyboardType="decimal-pad"
                            placeholder={t('e.g. 20')}
                            placeholderTextColor="#6B7280"
                            accessibilityLabel={t('Amount each time')}
                        />
                    </View>
                    {fitLine ? <Text style={[styles.hint, fits === 'too_much' && styles.hintWarn]}>{fitLine}</Text> : null}
                </View>

                <View style={styles.group}>
                    <Text style={styles.label}>How often</Text>
                    <View style={styles.chips}>
                        {(['weekly', 'fortnightly', 'monthly', 'when_paid'] as PlanCadence[]).map((c) => (
                            <Pressable
                                key={c}
                                onPress={() => setCadence(c)}
                                style={[styles.chip, cadence === c && styles.chipOn]}
                                accessibilityRole="radio"
                                accessibilityState={{ selected: cadence === c }}
                            >
                                <Text style={[styles.chipText, cadence === c && styles.chipTextOn]}>{CADENCE_LABEL[c]}</Text>
                            </Pressable>
                        ))}
                    </View>
                </View>

                {isScheduledCadence(cadence) ? (
                    <View style={styles.group}>
                        <Text style={styles.label}>First one</Text>
                        <View style={styles.chips}>
                            {startOptions.map((o) => (
                                <Pressable
                                    key={o.key}
                                    onPress={() => setStartKey(o.key)}
                                    style={[styles.chip, startKey === o.key && styles.chipOn]}
                                    accessibilityRole="radio"
                                    accessibilityState={{ selected: startKey === o.key }}
                                >
                                    <Text style={[styles.chipText, startKey === o.key && styles.chipTextOn]} translate={false}>{o.label}</Text>
                                </Pressable>
                            ))}
                        </View>
                    </View>
                ) : null}

                {/* Consequences: always visible, never inside a disclosure. */}
                {amountValid ? (
                    <View style={styles.summary} accessible accessibilityLabel={[finishLine, impactLine].filter(Boolean).join('. ')}>
                        {finishLine ? <Text style={styles.summaryStrong}>{finishLine}</Text> : null}
                        {impactLine ? <Text style={styles.summaryText}>{impactLine}</Text> : null}
                        <Text style={styles.summaryText}>{t('Tracking only. A plan doesn’t move or record any money.')}</Text>
                    </View>
                ) : null}

                <Disclosure
                    title={t('More plan options')}
                    summary={t('What it’s for, a checkpoint, reminders')}
                    expanded={optionsOpen}
                    onExpandedChange={setOptionsOpen}
                >
                    <View style={styles.optionGroup}>
                        <Text style={styles.label}>What are you looking forward to about this?</Text>
                        <BottomSheetTextInput
                            style={[styles.input, styles.textInput]}
                            value={reason}
                            onChangeText={(v) => setReason(v.slice(0, 140))}
                            placeholder={t('Optional')}
                            placeholderTextColor="#6B7280"
                            maxLength={140}
                            accessibilityLabel={t('What are you looking forward to about this? Optional')}
                        />
                        <Text style={styles.hint}>{goal.is_shared ? t('Only you see this.') : t('Only you see this. Atlas may mention it.')}</Text>
                    </View>
                    <View style={styles.optionGroup}>
                        <Text style={styles.label}>Anything to keep room for?</Text>
                        <BottomSheetTextInput
                            style={[styles.input, styles.textInput]}
                            value={constraintNote}
                            onChangeText={(v) => setConstraintNote(v.slice(0, 140))}
                            placeholder={t('Optional, e.g. weekends')}
                            placeholderTextColor="#6B7280"
                            maxLength={140}
                            accessibilityLabel={t('Anything to keep room for? Optional')}
                        />
                    </View>
                    <View style={styles.optionGroup}>
                        <Text style={styles.label}>Next checkpoint (total saved)</Text>
                        <View style={styles.inputRow}>
                            <Text style={styles.prefix} translate={false}>{symbol}</Text>
                            <BottomSheetTextInput
                                style={styles.input}
                                value={checkpointText}
                                onChangeText={setCheckpointText}
                                keyboardType="decimal-pad"
                                placeholder={checkpointSuggestion ? String(toMajor(checkpointSuggestion, cur)) : t('Optional')}
                                placeholderTextColor="#6B7280"
                                accessibilityLabel={t('Next checkpoint, optional')}
                            />
                        </View>
                        {checkpointSuggestion && !checkpointText ? (
                            <Pressable onPress={() => setCheckpointText(String(toMajor(checkpointSuggestion, cur)))} style={styles.inlineLink} accessibilityRole="button">
                                <Text style={styles.inlineLinkText}>
                                    {fillTokens(t('Use {amount}'), { '{amount}': money(toMajor(checkpointSuggestion, cur)) })}
                                </Text>
                            </Pressable>
                        ) : null}
                    </View>
                    <Pressable
                        style={styles.toggleRow}
                        onPress={() => setReminders(reminders === 'in_app' ? 'off' : 'in_app')}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: reminders === 'in_app' }}
                    >
                        <View style={{ flex: 1 }}>
                            <Text style={styles.label}>Show when it’s due</Text>
                            <Text style={styles.hint}>{t('On this goal’s screen only. No notifications.')}</Text>
                        </View>
                        <View style={[styles.switchTrack, reminders === 'in_app' && styles.switchTrackOn]}>
                            <View style={[styles.switchThumb, reminders === 'in_app' && styles.switchThumbOn]} />
                        </View>
                    </Pressable>
                </Disclosure>

                {message ? <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text> : null}

                <Pressable
                    ph-label="goal.plan.use"
                    style={[styles.primary, saving && styles.primaryBusy]}
                    onPress={handleSave}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: saving, busy: saving }}
                >
                    {saving ? <ActivityIndicator color="#04140e" /> : <Text style={styles.primaryText}>Use this plan</Text>}
                </Pressable>

                {!saving && mode === 'tight' && plan && isScheduledCadence(plan.cadence) ? (
                    <Pressable onPress={handleSkip} style={styles.quiet} accessibilityRole="button">
                        <Text style={styles.quietText}>Skip to the next date</Text>
                        <Text style={styles.quietHint}>{t('Hides the reminder until then. Your balance and daily number don’t change.')}</Text>
                    </Pressable>
                ) : null}
                {!saving && plan ? (
                    <Pressable onPress={handleStop} style={styles.quiet} accessibilityRole="button">
                        <Text style={styles.quietText}>Stop using this plan</Text>
                    </Pressable>
                ) : null}
            </BottomSheetScrollView>
        </BottomSheet>
    );
});

const styles = StyleSheet.create({
    sheetBg: { backgroundColor: '#1F2937' },
    sheetHandle: { backgroundColor: '#666666' },
    content: { padding: 24, gap: 18, paddingBottom: 48 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontSize: 20, fontFamily: 'Inter_700Bold', color: '#FFFFFF', flexShrink: 1 },
    cancel: { paddingVertical: 6, paddingHorizontal: 4, minHeight: 44, justifyContent: 'center' },
    cancelText: { fontSize: 15, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    goalName: { fontSize: 15, color: '#D1D5DB', fontFamily: 'Inter_500Medium', marginTop: -8 },
    context: { fontSize: 13, color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: -10 },
    group: { gap: 8 },
    optionGroup: { gap: 8, marginBottom: 16 },
    label: { fontSize: 14, color: '#FFFFFF', fontFamily: 'Inter_600SemiBold' },
    inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111827', borderRadius: 12, borderWidth: 1, borderColor: '#374151' },
    prefix: { fontSize: 16, color: '#10B981', fontFamily: 'Inter_600SemiBold', paddingLeft: 16 },
    input: { flex: 1, paddingHorizontal: 12, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
    textInput: { backgroundColor: '#111827', borderRadius: 12, borderWidth: 1, borderColor: '#374151', paddingHorizontal: 16 },
    hint: { fontSize: 13, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 18 },
    hintWarn: { color: '#FCD34D' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: '#374151', justifyContent: 'center', backgroundColor: '#111827' },
    chipOn: { borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)' },
    chipText: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_500Medium' },
    chipTextOn: { color: '#34D399' },
    summary: { backgroundColor: '#111827', borderRadius: 12, padding: 14, gap: 6, borderWidth: 1, borderColor: '#10B98140' },
    summaryStrong: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Inter_600SemiBold', lineHeight: 20 },
    summaryText: { color: '#9CA3AF', fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 18 },
    inlineLink: { minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' },
    inlineLinkText: { color: '#34D399', fontSize: 14, fontFamily: 'Inter_500Medium' },
    toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
    switchTrack: { width: 46, height: 28, borderRadius: 14, backgroundColor: '#374151', padding: 3 },
    switchTrackOn: { backgroundColor: '#10B981' },
    switchThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
    switchThumbOn: { transform: [{ translateX: 18 }] },
    error: { color: '#FCA5A5', fontSize: 14, fontFamily: 'Inter_500Medium', lineHeight: 20 },
    primary: { backgroundColor: '#10B981', borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
    primaryBusy: { opacity: 0.6 },
    primaryText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#04140e' },
    quiet: { alignItems: 'center', minHeight: 44, justifyContent: 'center', gap: 2 },
    quietText: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_500Medium' },
    quietHint: { color: '#9CA3AF', fontSize: 12, fontFamily: 'Inter_400Regular', textAlign: 'center' },
});

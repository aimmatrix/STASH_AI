// components/sharedGoalPlan/SharedPlanSheet.tsx
//
// The group plan for one shared goal, in three steps, each with ONE primary
// action:
//   view   — every member's chosen contribution (roster order, never ranked),
//            what the agreed amounts reach, an equal split labelled as an
//            EXAMPLE. Primary: "Choose my contribution" / "Change my contribution".
//   edit   — the viewer's own amount, how often, and the first date.
//            Primary: "Review".
//   review — amount, currency, timing, exactly what members will see, the
//            effect on the group plan, and the effect on the viewer's own daily
//            spending number. Primary: "Share my commitment".
//
// Sharing saves an agreement only. It records no contribution, debits nothing
// and creates no transfer. Only the viewer's own commitment can be written
// here (the RPC has no user parameter). The draft lives in this component, so
// it survives closing the sheet and a trip to private Atlas help.

import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { BottomSheetTextInput } from '../BottomSheetTextInput';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { SUPPORTED_CURRENCIES, formatMoneyAnyCurrency, type CurrencyCode } from '../../constants/Currencies';
import { Analytics } from '../../lib/analytics';
import { fillTokens, translateUiString as t } from '../../lib/i18n/translationStore';
import { parseMoneyInput } from '../../lib/parseMoneyInput';
import { pickedDateLabel } from '../../lib/planCopy';
import { supabase } from '../../lib/supabase';
import { loadSafeToSpendInputs, type LoadedSafeToSpendInputs } from '../../lib/safeToSpendInputs';
import { capacityForGoal, planImpact } from '../../lib/goalCoach/money';
import { planFits } from '../../lib/goalCoach/capacity';
import { isScheduledCadence, nextDueOnOrAfter, toMajor, toMinor, type PlanCadence } from '../../lib/goalCoach/schedule';
import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import type { CommitmentWrite } from '../../lib/sharedGoalPlan/client';
import {
    equalSplitExample,
    viewerProgress,
    withViewerCommitment,
    type GroupPlan,
    type GroupPlanInput,
    type SharedCommitment,
} from '../../lib/sharedGoalPlan/planning';
import { cadencePhrase, deriveSharedPlanView, equalSplitLine, memberCommitmentLine } from '../../lib/sharedGoalPlan/view';
import type { SharedCommitmentDraft } from '../../hooks/useSharedGoalPlan';

export type SharedPlanStep = 'view' | 'edit' | 'review';

export interface SharedPlanSheetRef {
    open: (step?: SharedPlanStep) => void;
    close: () => void;
}

export interface SharedPlanSheetProps {
    goal: { id: string; name: string; emoji?: string | null; currency: string };
    viewerId: string;
    plan: GroupPlan | null;
    planInput: GroupPlanInput | null;
    /** user id → display name (the viewer is "You"). */
    names: Record<string, string>;
    todayKey: string;
    share: (draft: SharedCommitmentDraft, requestId: string) => Promise<CommitmentWrite>;
    end: () => Promise<'ended' | 'conflict' | 'error'>;
    snooze: () => Promise<boolean>;
    newRequestId: () => string;
    /** "Help me choose privately": opens the 1:1 Atlas chat. Nothing is shared. */
    onPrivateHelp: () => void;
    /** "Ask Atlas in group": opens the group chat with a draft (never auto-sent). */
    onAskGroup: () => void;
}

const CADENCE_CHOICES: { value: PlanCadence; label: string }[] = [
    { value: 'weekly', label: 'Weekly' },
    { value: 'fortnightly', label: 'Fortnightly' },
    { value: 'monthly', label: 'Monthly' },
    { value: 'when_paid', label: 'I’ll decide when money comes in' },
];

function bucket(n: number): string {
    if (n <= 1) return String(n);
    if (n <= 3) return '2-3';
    if (n <= 6) return '4-6';
    return '7+';
}

export const SharedPlanSheet = forwardRef<SharedPlanSheetRef, SharedPlanSheetProps>(function SharedPlanSheet(props, ref) {
    const { goal, viewerId, plan, planInput, names, todayKey } = props;
    const cur = goal.currency;
    const symbol = SUPPORTED_CURRENCIES[cur as CurrencyCode]?.symbol ?? cur;
    const money = useCallback((major: number) => formatMoneyAnyCurrency(major, cur), [cur]);
    const sheetRef = useRef<BottomSheet>(null);

    const mine = plan ? viewerProgress(plan, viewerId) : null;
    const myCommitment: SharedCommitment | null = mine?.commitment
        ?? planInput?.commitments.find((c) => c.userId === viewerId) ?? null;

    const [step, setStep] = useState<SharedPlanStep>('view');
    const [amountText, setAmountText] = useState('');
    const [cadence, setCadence] = useState<PlanCadence>('weekly');
    const [startKey, setStartKey] = useState(todayKey);
    const [fromExample, setFromExample] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [moneyInputs, setMoneyInputs] = useState<LoadedSafeToSpendInputs | null>(null);
    const [moneyState, setMoneyState] = useState<'idle' | 'loading' | 'ready' | 'failed'>('idle');
    const requestIdRef = useRef<string | null>(null);
    const seededRevision = useRef<string | null>(null);

    // Seed the draft from the viewer's commitment, once per revision. Closing
    // and reopening keeps whatever they were typing.
    const seed = useCallback(() => {
        const key = myCommitment ? `r${myCommitment.revision}` : 'none';
        if (seededRevision.current === key) return;
        seededRevision.current = key;
        if (myCommitment) {
            setAmountText(String(myCommitment.amount));
            setCadence(myCommitment.cadence);
            const next = myCommitment.firstDueDate && isScheduledCadence(myCommitment.cadence)
                ? nextDueOnOrAfter(myCommitment.firstDueDate, myCommitment.cadence, todayKey)
                : null;
            setStartKey(next ?? todayKey);
        } else {
            setAmountText('');
            setCadence('weekly');
            setStartKey(todayKey);
        }
        setFromExample(false);
        setMessage(null);
        requestIdRef.current = null;
    }, [myCommitment, todayKey]);

    const loadMoney = useCallback(async () => {
        if (moneyState === 'loading' || moneyState === 'ready') return;
        setMoneyState('loading');
        try {
            const inputs = await loadSafeToSpendInputs(supabase, viewerId);
            setMoneyInputs(inputs);
            setMoneyState('ready');
        } catch {
            setMoneyState('failed');
        }
    }, [moneyState, viewerId]);

    useImperativeHandle(ref, () => ({
        open: (next = 'view') => {
            seed();
            setStep(next);
            if (next !== 'view') void loadMoney();
            if (plan) {
                Analytics.sharedPlanReviewed({
                    state: plan.status,
                    has_own: !!myCommitment,
                    committed_bucket: bucket(plan.committedCount),
                    member_bucket: bucket(plan.memberCount),
                });
            }
            sheetRef.current?.expand();
        },
        close: () => sheetRef.current?.close(),
    }), [seed, loadMoney, plan, myCommitment]);

    // ── Draft ────────────────────────────────────────────────────────────────
    const amount = parseMoneyInput(amountText, cur);
    const amountValid = Number.isFinite(amount) && amount > 0 && amount <= 10_000_000;
    const amountMinor = amountValid ? toMinor(amount, cur) : 0;
    const firstDue = isScheduledCadence(cadence) ? startKey : null;
    const draftCommitment: Omit<SharedCommitment, 'userId'> | null = amountValid
        ? {
            amount,
            currency: cur,
            cadence,
            firstDueDate: firstDue,
            revision: (myCommitment?.revision ?? 0) + 1,
            acceptedAt: new Date().toISOString(),
        }
        : null;

    const example = plan ? equalSplitExample({
        remainingMinor: plan.remainingMinor,
        deadlineKey: plan.deadlinePassed ? null : plan.deadlineKey,
        todayKey,
        memberCount: plan.memberCount,
    }) : null;

    // Effect on the GROUP: same engine, the viewer's row swapped for the draft.
    const groupAfter = useMemo(() => (planInput && draftCommitment
        ? withViewerCommitment(planInput, viewerId, draftCommitment)
        : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planInput, viewerId, amountMinor, cadence, firstDue, cur]);
    const groupAfterLine = groupAfter
        ? deriveSharedPlanView({ plan: groupAfter, viewerId, availability: 'ready', todayKey }).outcome
        : null;

    // Effect on the VIEWER's own money: the dashboard's own engine, draft on.
    const capacity = useMemo(() => (moneyInputs
        ? capacityForGoal(moneyInputs, { id: goal.id, currency: cur }).capacity
        : { status: 'unknown' as const, reason: 'data_unavailable' as const }), [moneyInputs, goal.id, cur]);
    const fits = amountValid ? planFits({ capacity, cadence, amountMinor }) : 'unknown';
    const impact = useMemo(() => (moneyInputs && amountValid
        ? planImpact(moneyInputs, goal.id, { amount, cadence, firstDueDate: firstDue, acceptedDay: todayKey })
        : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moneyInputs, goal.id, amountMinor, cadence, firstDue, todayKey]);

    const fitLine = fits === 'fits'
        ? t('Fits your money this pay cycle.')
        : fits === 'too_much'
            ? t('More than this pay cycle has room for. You can still choose it, or pick a smaller amount.')
            : t('Not checked against your bills and income.');

    const impactLine = (() => {
        if (moneyState === 'loading' || moneyState === 'idle') return t('Checking your daily spending number…');
        if (!impact) return t('We couldn’t work out the effect on your daily spending right now.');
        if (impact.reservesOff) return t('Your daily spending number doesn’t hold money back for goals (you turned this off), so it won’t change.');
        if (cadence === 'when_paid') return t('With no set dates, your daily spending number won’t hold money back for this goal.');
        const homeMoney = (n: number) => formatMoneyAnyCurrency(n, impact.homeCurrency || cur);
        const weekly = impact.weekLeftBefore != null && impact.weekLeftAfter != null;
        const parts = [weekly
            ? fillTokens(t('Left this week: {before} → {after}'), { '{before}': homeMoney(impact.weekLeftBefore!), '{after}': homeMoney(impact.weekLeftAfter!) })
            : fillTokens(t('Daily spending today: {before} → {after}'), { '{before}': homeMoney(impact.dailyBefore), '{after}': homeMoney(impact.dailyAfter) })];
        parts.push(t('It holds back your own contribution only, never anyone else’s.'));
        if (impact.capped) parts.push(t('Your goals together ask for more than your daily number can hold back, so part of this isn’t protected.'));
        return parts.join(' ');
    })();

    const draftLine = amountValid
        ? cadence === 'when_paid'
            ? fillTokens(t('{amount} when money comes in'), { '{amount}': money(amount) })
            : `${fillTokens(t('{amount} {cadence}'), { '{amount}': money(amount), '{cadence}': cadencePhrase(cadence) })} · ${fillTokens(t('from {date}'), { '{date}': pickedDateLabel(startKey) })}`
        : null;

    // ── Actions ──────────────────────────────────────────────────────────────
    const goReview = () => {
        if (!amountValid) {
            setMessage(fillTokens(t('Enter an amount, like {example}.'), { '{example}': money(10) }));
            return;
        }
        Keyboard.dismiss();
        setMessage(null);
        void loadMoney();
        setStep('review');
    };

    const handleShare = async () => {
        if (!draftCommitment) return;
        setSaving(true);
        setMessage(null);
        // One request id per review; every retry of this tap reuses it.
        const requestId = requestIdRef.current ?? (requestIdRef.current = props.newRequestId());
        const previous = myCommitment;
        const res = await props.share({ amount, cadence, firstDueDate: firstDue }, requestId);
        setSaving(false);
        if (res.status === 'saved') {
            requestIdRef.current = null;
            seededRevision.current = null;
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Analytics.sharedCommitmentShared({
                cadence,
                fits,
                revision: previous ? 'revised' : 'first',
                direction: !previous ? 'new' : amount < previous.amount ? 'smaller' : amount > previous.amount ? 'larger' : 'same',
            });
            setStep('view');
            return;
        }
        if (res.status === 'conflict') {
            requestIdRef.current = null;
            seededRevision.current = null;
            setMessage(t('Your contribution changed on another device. We’ve loaded the latest; check it and tap again.'));
            setStep('edit');
            return;
        }
        if (res.status === 'unavailable') {
            Analytics.sharedPlanFallback({ cause: 'backend_unavailable', surface: 'detail' });
            setMessage(t('Group plans aren’t switched on yet. Nothing was saved.'));
            return;
        }
        // Keep the draft AND the request id: a retry can never save twice.
        setMessage(res.code === 'not_shared' || res.code === 'goal_not_found'
            ? t('You’re no longer a member of this goal, so nothing was saved.')
            : t('Couldn’t share your commitment. Check your connection and tap again.'));
    };

    const handleEnd = () => {
        Alert.alert(
            t('End my commitment?'),
            t('Your recorded contributions stay on the goal. Your future contributions stop counting in the group plan, so the group may need longer. Nobody else is asked to cover it.'),
            [
                { text: t('Keep it'), style: 'cancel' },
                {
                    text: t('End commitment'),
                    style: 'destructive',
                    onPress: async () => {
                        const r = await props.end();
                        if (r === 'ended') {
                            Analytics.sharedCommitmentEnded();
                            seededRevision.current = null;
                            setStep('view');
                        } else {
                            setMessage(r === 'conflict'
                                ? t('Your contribution changed on another device. We’ve loaded the latest.')
                                : t('Couldn’t end your commitment. Try again.'));
                        }
                    },
                },
            ],
        );
    };

    const handleSnooze = async () => {
        const ok = await props.snooze();
        if (ok) {
            Analytics.sharedCommitmentSnoozed();
            sheetRef.current?.close();
        } else {
            setMessage(t('Couldn’t update the reminder. Try again.'));
        }
    };

    const nextWeekKey = (() => {
        const n = dayNumberFromKey(todayKey);
        return n === null ? todayKey : dayKeyFromNumber(n + 7);
    })();
    const startOptions: { key: string; label: string }[] = [
        { key: todayKey, label: t('Today') },
        { key: nextWeekKey, label: fillTokens(t('In a week, {date}'), { '{date}': pickedDateLabel(nextWeekKey) }) },
    ];
    if (!startOptions.some((o) => o.key === startKey)) startOptions.push({ key: startKey, label: pickedDateLabel(startKey) });

    const view = plan ? deriveSharedPlanView({ plan, viewerId, availability: 'ready', todayKey }) : null;
    const due = mine && (mine.status.kind === 'due_today' || mine.status.kind === 'not_recorded');
    const nameFor = (id: string) => (id === viewerId ? t('You') : names[id] || t('Member'));

    // ── Render ───────────────────────────────────────────────────────────────
    return (
        <BottomSheet
            ref={sheetRef}
            index={-1}
            snapPoints={['90%']}
            enablePanDownToClose
            backgroundStyle={styles.sheetBg}
            handleIndicatorStyle={styles.sheetHandle}
            keyboardBehavior="interactive"
            keyboardBlurBehavior="restore"
            android_keyboardInputMode="adjustResize"
        >
            <BottomSheetScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.header}>
                    {step === 'view' ? (
                        <Text style={styles.title} accessibilityRole="header">Group plan</Text>
                    ) : (
                        <Pressable onPress={() => setStep(step === 'review' ? 'edit' : 'view')} style={styles.back} accessibilityRole="button" hitSlop={8}>
                            <Text style={styles.backText}>{t('Back')}</Text>
                        </Pressable>
                    )}
                    <Pressable onPress={() => { Keyboard.dismiss(); sheetRef.current?.close(); }} style={styles.cancel} accessibilityRole="button">
                        <Text style={styles.cancelText}>{t('Close')}</Text>
                    </Pressable>
                </View>
                <Text style={styles.goalName} translate={false}>{goal.emoji ? `${goal.emoji} ` : ''}{goal.name}</Text>

                {!plan ? (
                    <Text style={styles.hint}>{t('Couldn’t load the group plan. You can still add contributions.')}</Text>
                ) : step === 'view' ? (
                    <>
                        {view?.headline ? <Text style={styles.strong}>{view.headline}</Text> : null}
                        {view?.outcome ? <Text style={styles.body}>{view.outcome}</Text> : null}

                        <View style={styles.list} accessibilityRole="list">
                            {plan.memberCount === 0 ? null : (planInput?.roster ?? []).map((r) => {
                                const m = plan.members.find((x) => x.commitment.userId === r.userId);
                                return (
                                    <View key={r.userId} style={styles.row} accessible accessibilityLabel={`${nameFor(r.userId)}: ${m ? memberCommitmentLine(m, cur) : t('No contribution chosen yet')}`}>
                                        <Text style={styles.rowName} translate={false} numberOfLines={1}>{nameFor(r.userId)}</Text>
                                        <Text style={[styles.rowValue, !m && styles.rowValueMuted]} translate={false}>
                                            {m ? memberCommitmentLine(m, cur) : t('No contribution chosen yet')}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>

                        {(() => {
                            const ex = equalSplitLine(plan, todayKey);
                            return ex ? <Text style={styles.example}>{ex}</Text> : null;
                        })()}
                        {view?.conditionalNote ? <Text style={styles.hint}>{view.conditionalNote}</Text> : null}
                        <Text style={styles.hint}>{t('A plan records what people intend. It doesn’t move money or prove a contribution happened.')}</Text>

                        {message ? <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text> : null}

                        {plan.status !== 'funded' ? (
                            <Pressable
                                ph-label="goal.shared_plan.choose"
                                style={styles.primary}
                                onPress={() => { seed(); setStep('edit'); void loadMoney(); }}
                                accessibilityRole="button"
                            >
                                <Text style={styles.primaryText}>{myCommitment ? t('Change my contribution') : t('Choose my contribution')}</Text>
                            </Pressable>
                        ) : null}

                        <View style={styles.links}>
                            {due ? (
                                <Pressable onPress={handleSnooze} style={styles.quiet} accessibilityRole="button" ph-label="goal.shared_plan.snooze">
                                    <Text style={styles.quietText}>{t('Not this time')}</Text>
                                    <Text style={styles.quietHint}>{t('Hides the reminder until your next date. Your commitment and balance don’t change.')}</Text>
                                </Pressable>
                            ) : null}
                            <Pressable onPress={props.onAskGroup} style={styles.quiet} accessibilityRole="button" ph-label="goal.shared_plan.ask_group">
                                <Text style={styles.quietText}>{t('Ask Atlas in group')}</Text>
                                <Text style={styles.quietHint}>{t('Opens the chat with a draft. You review it before anyone sees it.')}</Text>
                            </Pressable>
                        </View>
                    </>
                ) : step === 'edit' ? (
                    <>
                        <Text style={styles.title} accessibilityRole="header">{myCommitment ? t('Change my contribution') : t('Choose my contribution')}</Text>
                        <Text style={styles.hint}>{t('Pick what works for you. Everyone chooses their own amount.')}</Text>

                        {example && !amountText ? (
                            <Pressable
                                onPress={() => { setAmountText(String(toMajor(example.perMemberMinor, cur))); setCadence('weekly'); setStartKey(todayKey); setFromExample(true); }}
                                style={styles.exampleBox}
                                accessibilityRole="button"
                            >
                                <Text style={styles.example}>{equalSplitLine(plan, todayKey)}</Text>
                                <Text style={styles.inlineLinkText}>{t('Start from this example')}</Text>
                            </Pressable>
                        ) : null}

                        <View style={styles.group}>
                            <Text style={styles.label}>{fillTokens(t('Amount each time ({currency})'), { '{currency}': cur })}</Text>
                            <View style={styles.inputRow}>
                                <Text style={styles.prefix} translate={false}>{symbol}</Text>
                                <BottomSheetTextInput
                                    style={styles.input}
                                    value={amountText}
                                    onChangeText={(v) => { setAmountText(v); setFromExample(false); setMessage(null); requestIdRef.current = null; }}
                                    keyboardType="decimal-pad"
                                    placeholder={t('e.g. 10')}
                                    placeholderTextColor="#6B7280"
                                    accessibilityLabel={fillTokens(t('Amount each time ({currency})'), { '{currency}': cur })}
                                />
                            </View>
                            {fromExample ? <Text style={styles.hint}>{t('Suggested from the example. It isn’t agreed until you share it.')}</Text> : null}
                        </View>

                        <View style={styles.group}>
                            <Text style={styles.label}>{t('How often')}</Text>
                            <View style={styles.chips}>
                                {CADENCE_CHOICES.map((c) => (
                                    <Pressable
                                        key={c.value}
                                        onPress={() => { setCadence(c.value); requestIdRef.current = null; }}
                                        style={[styles.chip, cadence === c.value && styles.chipOn]}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: cadence === c.value }}
                                    >
                                        <Text style={[styles.chipText, cadence === c.value && styles.chipTextOn]}>{t(c.label)}</Text>
                                    </Pressable>
                                ))}
                            </View>
                            {cadence === 'when_paid' ? <Text style={styles.hint}>{t('No set dates, so the group plan won’t show a finish date for your part.')}</Text> : null}
                        </View>

                        {isScheduledCadence(cadence) ? (
                            <View style={styles.group}>
                                <Text style={styles.label}>{t('First one')}</Text>
                                <View style={styles.chips}>
                                    {startOptions.map((o) => (
                                        <Pressable
                                            key={o.key}
                                            onPress={() => { setStartKey(o.key); requestIdRef.current = null; }}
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

                        {message ? <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text> : null}

                        <Pressable ph-label="goal.shared_plan.review" style={styles.primary} onPress={goReview} accessibilityRole="button">
                            <Text style={styles.primaryText}>{t('Review')}</Text>
                        </Pressable>

                        <View style={styles.links}>
                            <Pressable onPress={props.onPrivateHelp} style={styles.quiet} accessibilityRole="button" ph-label="goal.shared_plan.private_help">
                                <Text style={styles.quietText}>{t('Help me choose privately')}</Text>
                                <Text style={styles.quietHint}>{t('Atlas checks it against your own money in a private chat. Nothing is shared with the group.')}</Text>
                            </Pressable>
                            {myCommitment ? (
                                <Pressable onPress={handleEnd} style={styles.quiet} accessibilityRole="button" ph-label="goal.shared_plan.end">
                                    <Text style={styles.quietText}>{t('End my commitment')}</Text>
                                </Pressable>
                            ) : null}
                        </View>
                    </>
                ) : (
                    <>
                        <Text style={styles.title} accessibilityRole="header">{t('Review your commitment')}</Text>

                        <View style={styles.summary}>
                            <Text style={styles.summaryStrong} translate={false}>{draftLine}</Text>
                            <Text style={styles.summaryText}>{fillTokens(t('In {currency}, the goal’s currency.'), { '{currency}': cur })}</Text>
                        </View>

                        <View style={styles.group}>
                            <Text style={styles.label}>{t('What the group will see')}</Text>
                            <Text style={styles.body} translate={false}>{`${names[viewerId] || t('You')}: ${draftLine ?? ''}`}</Text>
                            <Text style={styles.hint}>{t('Only the amount and timing. Never your balance, income, bills or other goals.')}</Text>
                        </View>

                        {groupAfterLine ? (
                            <View style={styles.group}>
                                <Text style={styles.label}>{t('The group plan with yours')}</Text>
                                <Text style={styles.body}>{groupAfterLine}</Text>
                            </View>
                        ) : null}

                        <View style={styles.group}>
                            <Text style={styles.label}>{t('Your money')}</Text>
                            <Text style={[styles.body, fits === 'too_much' && styles.warn]}>{fitLine}</Text>
                            <Text style={styles.hint}>{impactLine}</Text>
                        </View>

                        <Text style={styles.hint}>{t('This shares your commitment. It doesn’t record a contribution or move any money.')}</Text>

                        {message ? <Text style={styles.error} accessibilityLiveRegion="polite">{message}</Text> : null}

                        <Pressable
                            ph-label="goal.shared_plan.share"
                            style={[styles.primary, saving && styles.primaryBusy]}
                            onPress={handleShare}
                            disabled={saving}
                            accessibilityRole="button"
                            accessibilityState={{ disabled: saving, busy: saving }}
                        >
                            {saving ? <ActivityIndicator color="#04140e" /> : <Text style={styles.primaryText}>{t('Share my commitment')}</Text>}
                        </Pressable>
                    </>
                )}
            </BottomSheetScrollView>
        </BottomSheet>
    );
});

const styles = StyleSheet.create({
    sheetBg: { backgroundColor: '#1F2937' },
    sheetHandle: { backgroundColor: '#666666' },
    content: { padding: 24, gap: 16, paddingBottom: 48 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    title: { fontSize: 20, fontFamily: 'Inter_700Bold', color: '#FFFFFF', flexShrink: 1 },
    back: { minHeight: 44, justifyContent: 'center' },
    backText: { fontSize: 15, color: '#D1D5DB', fontFamily: 'Inter_500Medium' },
    cancel: { paddingVertical: 6, paddingHorizontal: 4, minHeight: 44, justifyContent: 'center' },
    cancelText: { fontSize: 15, color: '#9CA3AF', fontFamily: 'Inter_400Regular' },
    goalName: { fontSize: 15, color: '#D1D5DB', fontFamily: 'Inter_500Medium', marginTop: -8 },
    strong: { color: '#FFFFFF', fontSize: 16, lineHeight: 22, fontFamily: 'Inter_600SemiBold' },
    body: { color: '#E5E7EB', fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular' },
    warn: { color: '#FCD34D' },
    list: { borderTopWidth: 1, borderColor: '#374151' },
    row: { minHeight: 48, paddingVertical: 10, borderBottomWidth: 1, borderColor: '#374151', gap: 2 },
    rowName: { color: '#FFFFFF', fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    rowValue: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_400Regular' },
    rowValueMuted: { color: '#9CA3AF' },
    example: { color: '#C7D2FE', fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
    exampleBox: { backgroundColor: '#111827', borderRadius: 12, padding: 12, gap: 6, borderWidth: 1, borderColor: '#4338CA55' },
    group: { gap: 8 },
    label: { fontSize: 14, color: '#FFFFFF', fontFamily: 'Inter_600SemiBold' },
    inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111827', borderRadius: 12, borderWidth: 1, borderColor: '#374151' },
    prefix: { fontSize: 16, color: '#10B981', fontFamily: 'Inter_600SemiBold', paddingLeft: 16 },
    input: { flex: 1, paddingHorizontal: 12, paddingVertical: 14, fontSize: 16, color: '#FFFFFF' },
    hint: { fontSize: 13, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 18 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: '#374151', justifyContent: 'center', backgroundColor: '#111827' },
    chipOn: { borderColor: '#10B981', backgroundColor: 'rgba(16,185,129,0.12)' },
    chipText: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_500Medium' },
    chipTextOn: { color: '#34D399' },
    summary: { backgroundColor: '#111827', borderRadius: 12, padding: 14, gap: 6, borderWidth: 1, borderColor: '#10B98140' },
    summaryStrong: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Inter_600SemiBold', lineHeight: 21 },
    summaryText: { color: '#9CA3AF', fontSize: 13, fontFamily: 'Inter_400Regular', lineHeight: 18 },
    inlineLinkText: { color: '#34D399', fontSize: 14, fontFamily: 'Inter_500Medium' },
    error: { color: '#FCA5A5', fontSize: 14, fontFamily: 'Inter_500Medium', lineHeight: 20 },
    primary: { backgroundColor: '#10B981', borderRadius: 12, minHeight: 52, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
    primaryBusy: { opacity: 0.6 },
    primaryText: { fontSize: 16, fontFamily: 'Inter_700Bold', color: '#04140e' },
    links: { gap: 4 },
    quiet: { alignItems: 'center', minHeight: 44, justifyContent: 'center', gap: 2, paddingVertical: 4 },
    quietText: { color: '#D1D5DB', fontSize: 14, fontFamily: 'Inter_500Medium' },
    quietHint: { color: '#9CA3AF', fontSize: 12, fontFamily: 'Inter_400Regular', textAlign: 'center' },
});

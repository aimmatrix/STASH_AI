// components/PlanDaySheet.tsx
//
// "Plan a bigger day": tell Stash tonight will cost more than usual and the other
// days quietly pay for it (spec: docs/design/sts-plans-2026-10-01.md). One sheet,
// four ways in: the "Why this number" sheet opens it empty, Atlas's plan card opens
// it pre-filled ("Change amount"), and the hero's plan line opens it on an existing
// plan so it can be changed or cancelled.
//
//   Plan a bigger day                                          X
//   [Today] [Tomorrow] [Pick a date]
//                 £ 30
//   What's it for?  [Night out]
//   Other days until payday: £8.46            <- the one live line
//   [ Plan it ]                               <- the one primary action
//
// Over the most the day can hold, the live line says "The most you can plan is £75"
// and the button becomes "Plan £75" (it plans exactly that). An existing plan opens
// pre-filled with the date fixed (a plan never moves: plan a new date and cancel
// this one), "Save changes" as the primary and a quiet "Cancel plan". Where plans
// are not available (no payday, an active runway, no daily number) it says why in
// one line and offers one Close button.
//
// Root-mounted next to Quick Expense in app/_layout.tsx (inside the vault gate) and
// opened through lib/planDaySheetEvents.ts, so it presents through ScreenOverlay and
// never a transparent native Modal (the orphaned-window freeze class documented in
// components/ScreenOverlay.tsx). It loads its OWN fresh engine result on every open
// (lib/planSheetState.ts: the shared guarded loader), so the numbers it previews are
// the ones the hero will show, wherever it was opened from. The store records the
// `plan_day_created` event itself: nothing here fires it a second time.
//
// Save and Cancel plan both re-read before they write and only act on what is still true:
// a plan edited on another device since the sheet drew it is never overwritten (Save redraws
// from the fresh row and says "Your numbers just changed", and the write itself is conditional
// on the row's updated_at), and a plan whose day ended while the sheet sat open is history
// (Cancel writes nothing and closes; the store refuses it too).
//
// Copy: every sentence is an English source template translated then filled
// (lib/planCopy.ts planTf) and rendered with translate={false}. Strings live in
// constants/i18n/spendPlanStrings.ts.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { CalendarDays, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
    ActivityIndicator,
    Keyboard,
    Platform,
    ScrollView,
    StyleSheet,
    View,
    type TextInput as RNTextInput,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { OverlayKeyboardAvoidingView, ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';
import { SUPPORTED_CURRENCIES, roundMoney } from '../constants/Currencies';
import { accent, border, control, moneyFont, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { localDayKey } from '../lib/localDay';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { dayAfterKey, formatPlanMoney, pickedDateLabel, planAmountFieldText, planTf } from '../lib/planCopy';
import {
    subscribeToPlanDaySheetRequests,
    takePlanDaySheetRequest,
    type PlanDaySheetRequest,
} from '../lib/planDaySheetEvents';
import { loadPlanSheetSnapshot, type PlanSheetSnapshot, type PlanUnsupportedReason } from '../lib/planSheetState';
import {
    PLAN_WRITE_PAST,
    PLAN_WRITE_STALE,
    SPEND_PLAN_LABEL_MAX,
    previewPlannedDay,
    type SpendPlanRow,
} from '../lib/spendPlans';
import { cancelPlan, planBigDay, updateBigDay } from '../lib/spendPlanStore';
import { useSingleFlight } from '../lib/singleFlight';
import { translateUiString } from '../lib/i18n/translationStore';
import { dayKeyFromNumber, dayNumberFromKey } from '../utils/calendarDays';

type Phase = 'loading' | 'ready' | 'error';

// The first two are the Atlas plan card's own words (constants/i18n/atlasActionStrings.ts):
// one sentence for one situation, wherever the user meets it.
const UNSUPPORTED_LINE: Record<PlanUnsupportedReason, string> = {
    stretch: 'Plans need a payday set.',
    runway: "Plans aren't available while you're making your money last.",
    no_budget: 'Set a monthly budget to plan a bigger day.',
};
const NO_ROOM_LINE = "There's no room for a bigger day right now.";
/** Space between the footer's last control and the keyboard's Done bar (or the screen's edge). */
const FOOTER_AIR = 12;
/** The pinned title stops growing here, so the header can never crowd the form out at the largest text sizes. */
const TITLE_MAX_SCALE = 1.6;

/** 'YYYY-MM-DD' as a Date at local noon, for the picker. */
function dateFromKey(key: string): Date {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : new Date();
}

/** `key` is a day this snapshot's payday window can still plan: today … the day before payday. */
function dayInWindow(snap: PlanSheetSnapshot, key: string): boolean {
    const offset = (dayNumberFromKey(key) ?? 0) - (dayNumberFromKey(localDayKey(snap.now)) ?? 0);
    return offset >= 0 && offset < snap.result.payCycle.daysRemaining;
}

/**
 * The big day `id` as this snapshot has it, when it can still be changed or cancelled: active
 * and dated the local today or later (a day that is over is history, the store refuses it).
 */
function editableRow(snap: PlanSheetSnapshot, id: string): SpendPlanRow | null {
    const today = localDayKey(snap.now);
    return snap.state.rows.find(r => r.id === id && r.kind === 'big_day' && r.day >= today) ?? null;
}

/** The two rows carry the same `updated_at` (a row that never had one equals one that never had one). */
const sameVersion = (a: SpendPlanRow, b: SpendPlanRow): boolean => (a.updated_at ?? null) === (b.updated_at ?? null);

export interface PlanDaySheetProps {
    /** True while the Face ID vault is locked: stay mounted, draw nothing. */
    suspended?: boolean;
}

export function PlanDaySheet({ suspended = false }: PlanDaySheetProps) {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { currencyCode: contextCurrency, currencySymbol } = useCurrency();
    const amountRef = useRef<RNTextInput>(null);
    // The sheet is root-mounted (app/_layout.tsx) at the window's own frame, so the raw insets are right.
    const insets = useSafeAreaInsets();
    // While the keyboard (or its Done bar) is up, KeyboardAvoidingView already lifts the sheet to
    // sit right on top of it: the footer then only needs a little air, not the home-indicator
    // inset as well. Same listeners as EditBudgetModal.
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    // On a short screen the keyboard leaves the scroll area only a few lines: bring the amount (the
    // field being typed in) into view when the keyboard comes up. A no-op when everything fits.
    const scrollRef = useRef<ScrollView>(null);
    const amountRowY = useRef(0);
    useEffect(() => {
        if (keyboardVisible) scrollRef.current?.scrollTo({ y: Math.max(0, amountRowY.current - 12), animated: true });
    }, [keyboardVisible]);
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
        const show = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hide = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
        return () => { show.remove(); hide.remove(); };
    }, []);

    // `open` is non-null from the request until the sheet is closed; the vault lock
    // only SUSPENDS it (hidden, state kept) so what was typed survives a Face ID trip.
    const [open, setOpen] = useState<{ request: PlanDaySheetRequest; seq: number } | null>(null);
    const [phase, setPhase] = useState<Phase>('loading');
    const [snapshot, setSnapshot] = useState<PlanSheetSnapshot | null>(null);
    const [editRow, setEditRow] = useState<SpendPlanRow | null>(null);
    const [dayKey, setDayKey] = useState('');
    const [amountText, setAmountText] = useState('');
    const [label, setLabel] = useState('');
    const [showPicker, setShowPicker] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    // Save found the numbers had moved: nothing was written, the sheet shows the new ones.
    const [changed, setChanged] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    // Synchronous twin of `saving`: a close or a second tap in the same frame must not slip past.
    const busyRef = useRef(false);
    const seqRef = useRef(0);
    const shown = open != null && !suspended;

    useEffect(() => subscribeToPlanDaySheetRequests(() => {
        const request = takePlanDaySheetRequest();
        if (!request || !userId) return;
        seqRef.current += 1;
        setOpen({ request, seq: seqRef.current });
    }), [userId]);

    // Fresh engine result on every OPEN (or retry), never on a vault lock/unlock.
    const seq = open?.seq ?? 0;
    const request = open?.request ?? null;
    useEffect(() => {
        if (!seq || !request || !userId) return;
        let alive = true;
        busyRef.current = false;
        setPhase('loading');
        setSnapshot(null);
        setEditRow(null);
        setShowPicker(false);
        setSaving(false);
        setFailed(false);
        setChanged(false);
        loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency })
            .then((snap) => {
                if (!alive) return;
                const requestedRow = request.planId ? editableRow(snap, request.planId) : null;
                const today = localDayKey(snap.now);
                const wanted = requestedRow?.day ?? request.date ?? today;
                const existing = requestedRow ?? snap.state.rows.find(r => r.kind === 'big_day' && r.day === wanted && r.day >= today) ?? null;
                setEditRow(existing);
                setDayKey(dayInWindow(snap, wanted) ? wanted : today);
                setAmountText(planAmountFieldText(existing?.amount ?? request.amount ?? 0, snap.currencyCode));
                setLabel(existing?.label ?? request.label ?? '');
                setSnapshot(snap);
                setPhase('ready');
            })
            .catch(() => { if (alive) setPhase('error'); });
        return () => { alive = false; };
        // The request object is stable for a given seq; contextCurrency is only a fallback.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seq, reloadKey, userId]);

    const closeNow = useCallback(() => {
        Keyboard.dismiss();
        setOpen(null);
    }, []);
    // X, the backdrop and Android Back: ignored while a save is running.
    const handleClose = useCallback(() => {
        if (busyRef.current) return;
        closeNow();
    }, [closeNow]);

    const supported = !!snapshot && snapshot.supported;
    const editable = phase === 'ready' && supported;

    // Focus the amount after the overlay's entry animation, like Quick Expense.
    useEffect(() => {
        if (!shown || !editable) return;
        const timer = setTimeout(() => amountRef.current?.focus(), 350);
        return () => clearTimeout(timer);
    }, [shown, editable, seq]);

    // The amount the store will actually save: rounded to the currency's minor unit with the
    // store's own helper (spendPlanStore cleanAmount). "0.001" in a 2-decimal currency is 0.00:
    // it reads like a blank amount here (the primary stays off, nothing is previewed) instead of
    // enabling a "Plan it" the store would refuse with a "Couldn't save that" that can never work.
    const typedAmount = parseMoneyInput(amountText);
    const amountValue = Number.isFinite(typedAmount)
        ? roundMoney(typedAmount, snapshot?.currencyCode ?? contextCurrency)
        : NaN;
    const hasAmount = Number.isFinite(amountValue) && amountValue > 0;
    const preview = useMemo(() => {
        if (!snapshot || !dayKey) return null;
        return previewPlannedDay(
            snapshot.result,
            dayKey,
            hasAmount ? amountValue : 0,
            snapshot.inputs.plannedDays ?? [],
            { now: snapshot.now, minorUnitFactor: snapshot.minorUnitFactor },
        );
    }, [snapshot, dayKey, hasAmount, amountValue]);

    const money = (n: number) => formatPlanMoney(n, snapshot?.currencyCode ?? contextCurrency);
    const halfUnit = snapshot ? 0.5 / snapshot.minorUnitFactor : 0.005;
    const over = !!preview && hasAmount && preview.inWindow && !preview.fits;
    const roomLeft = !!preview && preview.inWindow && preview.maxAmount > halfUnit;
    const canSave = editable && !!preview && hasAmount && roomLeft && !saving;

    const today = snapshot ? localDayKey(snapshot.now) : '';
    const tomorrow = today ? dayAfterKey(today) ?? '' : '';
    const windowDays = snapshot?.result.payCycle.daysRemaining ?? 1;
    // The last day a plan can be made for: the day before payday.
    const lastKey = today ? dayKeyFromNumber((dayNumberFromKey(today) ?? 0) + windowDays - 1) : '';
    const pickedBeyond = !!dayKey && dayKey !== today && dayKey !== tomorrow;

    const dayName = (key: string): string => key === today
        ? translateUiString('Today')
        : key === tomorrow ? translateUiString('Tomorrow') : pickedDateLabel(key);

    const symbol = SUPPORTED_CURRENCIES[(snapshot?.currencyCode ?? contextCurrency) as keyof typeof SUPPORTED_CURRENCIES]?.symbol
        ?? currencySymbol;

    const guardSave = useSingleFlight();

    // Nothing was written: draw what is true now and say so once. `planId` is the plan this
    // sheet is changing (null when planning a new day). When that plan itself was changed
    // elsewhere (`refill`), the form is refilled from its fresh amount and words: they are
    // what the user has to check, and what they typed is not what the other device left.
    const redraw = (snap: PlanSheetSnapshot, planId: string | null, refill: boolean) => {
        const live = planId ? editableRow(snap, planId)
            : snap.state.rows.find(r => r.kind === 'big_day' && r.day === dayKey && r.day >= localDayKey(snap.now)) ?? null;
        setSnapshot(snap);
        setEditRow(live);
        if (live && (refill || !planId)) {
            // A new same-date plan is someone else's draft: show it before offering to replace it.
            setAmountText(planAmountFieldText(live.amount, snap.currencyCode));
            setLabel(live.label ?? '');
        }
        // A plan being changed keeps its own (fixed) day; a new plan whose date left the window
        // moves to the new today.
        if (!live && !dayInWindow(snap, dayKey)) setDayKey(localDayKey(snap.now));
        setChanged(true);
    };

    const handleSave = () => guardSave(async () => {
        if (!snapshot || !preview || busyRef.current || !canSave || !userId) return;
        busyRef.current = true;
        setSaving(true);
        setFailed(false);
        setChanged(false);
        try {
            // What the button promised, from the numbers the user is looking at.
            const amount = roundMoney(over ? preview.maxAmount : amountValue, snapshot.currencyCode);
            const shown = over
                ? previewPlannedDay(snapshot.result, dayKey, amount, snapshot.inputs.plannedDays ?? [],
                    { now: snapshot.now, minorUnitFactor: snapshot.minorUnitFactor })
                : preview;

            // Re-read the world before writing a word of it: the sheet may have been open
            // across midnight, an expense, or a plan made on another device.
            let fresh: PlanSheetSnapshot;
            try {
                fresh = await loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency });
            } catch {
                setFailed(true);
                return;
            }
            const final = previewPlannedDay(fresh.result, dayKey, amount, fresh.inputs.plannedDays ?? [],
                { now: fresh.now, minorUnitFactor: fresh.minorUnitFactor });
            const half = 0.5 / fresh.minorUnitFactor;
            const freshEdit = editRow ? editableRow(fresh, editRow.id) : null;
            // The plan being changed was edited elsewhere since this sheet drew it: saving now
            // would silently overwrite that edit.
            const editedElsewhere = !!editRow && !!freshEdit && !sameVersion(editRow, freshEdit);
            const seenTarget = snapshot.state.rows.find(r => r.kind === 'big_day' && r.day === dayKey) ?? null;
            const freshTarget = fresh.state.rows.find(r => r.kind === 'big_day' && r.day === dayKey) ?? null;
            const targetChanged = seenTarget === null || freshTarget === null
                ? seenTarget !== freshTarget
                : seenTarget.id !== freshTarget.id || !sameVersion(seenTarget, freshTarget);
            const moved = fresh.currencyCode !== snapshot.currencyCode
                || targetChanged
                || !fresh.supported
                || !final.inWindow
                || !final.fits
                // The other-days figure is only on screen when some day is left to share it.
                || (shown.otherDays > 0 && Math.abs(final.otherDaily - shown.otherDaily) > half)
                // The plan being changed was cancelled (or its day ended) elsewhere...
                || (!!editRow && !freshEdit)
                // ...or changed there.
                || editedElsewhere;
            if (moved) {
                // Write NOTHING. Redraw on the fresh numbers and say so once.
                redraw(fresh, editRow?.id ?? null, editedElsewhere);
                return;
            }

            // Copy fields for display only: what the other days read with this plan in place.
            const copies = { dailyAmount: final.otherDaily, normalDaily: final.normalDaily };
            // The figures here are in the HOME currency (what the sheet prints), so the saved row
            // is too: a plan left in an older home currency would be ignored by the engine.
            // The change is conditional on the row still being the one drawn: an edit that lands
            // between the re-read above and this write is refused ('stale'), never overwritten.
            const result = editRow
                ? await updateBigDay(editRow.id, {
                    amount, label, ...copies, currencyCode: fresh.currencyCode, expectedUpdatedAt: editRow.updated_at,
                })
                : await planBigDay({
                    day: dayKey, amount, label, currencyCode: fresh.currencyCode, ...copies,
                    source: request?.source ?? 'manual',
                    expectedPlan: freshTarget ? { id: freshTarget.id, updated_at: freshTarget.updated_at } : null,
                });
            if (result.ok) {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                closeNow();
            } else if (result.error === PLAN_WRITE_STALE) {
                // Nothing was written: the plan being changed was edited (or closed) between the
                // re-read and the write, or, planning a new day, another device planned that date
                // first. Look again and show what is there; if a plan being changed reads
                // unchanged the refusal had some other cause, so it is the plain "couldn't save"
                // rather than a false "changed".
                let again: PlanSheetSnapshot | null = null;
                try {
                    again = await loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency });
                } catch { /* the plain line below */ }
                if (!again) {
                    setFailed(true);
                } else if (editRow) {
                    const live = editableRow(again, editRow.id);
                    if (live && sameVersion(editRow, live)) setFailed(true);
                    else redraw(again, editRow.id, true);
                } else {
                    redraw(again, null, false);
                }
            } else {
                setFailed(true);
            }
        } finally {
            busyRef.current = false;
            setSaving(false);
        }
    });

    const handleCancelPlan = () => guardSave(async () => {
        if (!editRow || busyRef.current || !userId) return;
        busyRef.current = true;
        setSaving(true);
        setFailed(false);
        setChanged(false);
        try {
            // Re-read first: the sheet may have been open across midnight, or the plan may have
            // been changed or cancelled on another device. Cancel only what the user is looking at.
            let fresh: PlanSheetSnapshot;
            try {
                fresh = await loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency });
            } catch {
                setFailed(true);
                return;
            }
            const live = editableRow(fresh, editRow.id);
            if (!live) {
                const seen = fresh.state.rows.find(r => r.id === editRow.id && r.kind === 'big_day');
                if (seen) {
                    // Its day is over: history, not cancellable. Nothing to write, nothing left to show.
                    closeNow();
                } else {
                    // Already cancelled elsewhere: draw the sheet as it is now.
                    redraw(fresh, editRow.id, false);
                }
                return;
            }
            if (!sameVersion(editRow, live)) {
                // Changed elsewhere: don't cancel what the user hasn't seen. Show the new plan.
                redraw(fresh, editRow.id, true);
                return;
            }
            // Conditional on the row being the one just re-read: an edit that lands between the
            // re-read and this write is refused ('stale'), never cancelled blind.
            const result = await cancelPlan(editRow.id, live.updated_at ?? null);
            if (result.ok) {
                void Haptics.selectionAsync().catch(() => {});
                closeNow();
            } else if (result.error === PLAN_WRITE_PAST) {
                // Midnight passed between the re-read and the write: the store refused, nothing changed.
                closeNow();
            } else if (result.error === PLAN_WRITE_STALE) {
                // Changed (or cancelled) elsewhere between the re-read and the write: nothing was
                // cancelled. Look again and show what is there; a plan that reads unchanged means
                // the refusal had some other cause, so it is the plain error line.
                let again: PlanSheetSnapshot | null = null;
                try {
                    again = await loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency });
                } catch { /* the plain line below */ }
                const now = again ? editableRow(again, editRow.id) : null;
                if (again && !(now && sameVersion(live, now))) redraw(again, editRow.id, true);
                else setFailed(true);
            } else {
                setFailed(true);
            }
        } finally {
            busyRef.current = false;
            setSaving(false);
        }
    });

    // Nothing can be planned for this day (the other days are already at their floor).
    const noRoom = !!preview && preview.inWindow && !roomLeft;
    const liveLine = !preview || !preview.inWindow
        ? null
        : noRoom
            ? translateUiString(NO_ROOM_LINE)
            : !hasAmount
                ? null
                : over
                    ? planTf('The most you can plan is {max}', { '{max}': money(preview.maxAmount) })
                    : preview.otherDays > 0
                        ? planTf('Other days until payday: {amount}', { '{amount}': money(preview.otherDaily) })
                        : null;

    const primaryLabel = saving
        ? translateUiString('Saving…')
        : over
            ? planTf('Plan {max}', { '{max}': money(preview?.maxAmount ?? 0) })
            : translateUiString(editRow ? 'Save changes' : 'Plan it');

    // The pinned bottom of the sheet, outside the ScrollView: the one live line, the ONE primary
    // action and the quiet link under it. It is always fully on screen, above the keyboard and its
    // Done bar, with the safe-area inset below it when the keyboard is away.
    let footer: ReactNode = null;
    if (phase === 'error') {
        footer = (
            <PrimaryButton
                label={translateUiString('Try again')}
                onPress={() => setReloadKey(k => k + 1)}
                testID="plan-day-retry"
            />
        );
    } else if (phase === 'ready' && !supported) {
        footer = <PrimaryButton label={translateUiString('Close')} onPress={handleClose} testID="plan-day-unsupported-close" />;
    } else if (phase === 'ready') {
        footer = (
            <>
                {/* The one live line, in a slot that keeps its height so nothing jumps. */}
                <View style={styles.liveSlot} accessibilityLiveRegion="polite">
                    {failed ? (
                        <Text style={styles.error} translate={false} testID="plan-day-error">
                            {translateUiString('Couldn’t save that. Try again.')}
                        </Text>
                    ) : (
                        <>
                            {/* Nothing was written: the line above, and the new figure below it. */}
                            {changed ? (
                                <Text style={[styles.liveLine, styles.liveLineLimit]} translate={false} testID="plan-day-changed">
                                    {translateUiString('Your numbers just changed. Check and tap again.')}
                                </Text>
                            ) : null}
                            {liveLine ? (
                                <Text
                                    style={[styles.liveLine, (over || noRoom) && styles.liveLineLimit]}
                                    translate={false}
                                    testID="plan-day-live-line"
                                >
                                    {liveLine}
                                </Text>
                            ) : null}
                        </>
                    )}
                </View>

                <PrimaryButton
                    label={primaryLabel}
                    onPress={() => { void handleSave(); }}
                    disabled={!canSave}
                    testID="plan-day-save"
                />
                {editRow && !saving ? (
                    <Pressable
                        style={styles.quietLink}
                        onPress={() => { void handleCancelPlan(); }}
                        accessibilityRole="button"
                        testID="plan-day-cancel"
                    >
                        <Text style={styles.cancelLinkText}>Cancel plan</Text>
                    </Pressable>
                ) : null}
            </>
        );
    }
    // What the sheet's bottom padding used to be (34 on iOS, 20 on Android), or the real inset when
    // that is bigger. It lives on the FOOTER: KeyboardAvoidingView 'padding' overwrites its own
    // paddingBottom with the keyboard height on every render (0 when the keyboard is away), so a
    // paddingBottom on the sheet itself never applied: with the date wheel up and the keyboard
    // down the button sat flush with the screen's bottom edge.
    const restingBottom = Math.max(insets.bottom, Platform.OS === 'ios' ? 34 : 20);
    const footerBottom = keyboardVisible ? FOOTER_AIR : restingBottom;

    return (
        <ScreenOverlay visible={shown} animationType="slide" onRequestClose={handleClose} testID="plan-day-overlay">
            <Pressable
                style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim */
                onPress={handleClose}
                testID="plan-day-backdrop"
            />
            <OverlayKeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.sheet}>
                <View style={styles.handle} />
                {/* The pinned top of the sheet, outside the ScrollView like the footer below it: at the
                    largest text sizes with the keyboard up the form scrolls, and the title and Close
                    must never scroll out of reach with it. */}
                <View style={styles.header} testID="plan-day-header">
                    <Text style={styles.title} maxFontSizeMultiplier={TITLE_MAX_SCALE} testID="plan-day-title">Plan a bigger day</Text>
                    <Pressable
                        onPress={handleClose}
                        style={styles.closeBtn}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close')}
                        testID="plan-day-close"
                    >
                        <X color={text.secondary} size={22} />
                    </Pressable>
                </View>
                <ScrollView
                    ref={scrollRef}
                    style={styles.scroll}
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {phase === 'loading' ? (
                        <View style={styles.centered} testID="plan-day-loading">
                            <ActivityIndicator color={accent.light} />
                        </View>
                    ) : phase === 'error' ? (
                        <Text style={styles.message} translate={false} testID="plan-day-load-error">
                            {translateUiString('Couldn’t load that. Try again.')}
                        </Text>
                    ) : !supported ? (
                        <Text style={styles.message} translate={false} testID="plan-day-unsupported">
                            {translateUiString(UNSUPPORTED_LINE[snapshot?.reason ?? 'stretch'])}
                        </Text>
                    ) : (
                        <>
                            {editRow ? (
                                // A plan never moves: the day is a fact here, not a choice.
                                <Text style={styles.dayFact} translate={false} testID="plan-day-fixed-day">
                                    {dayName(editRow.day)}
                                </Text>
                            ) : (
                                <>
                                    <View style={styles.chipRow}>
                                        <DayChip
                                            label={translateUiString('Today')}
                                            selected={dayKey === today}
                                            onPress={() => { setDayKey(today); setShowPicker(false); setChanged(false); }}
                                            testID="plan-day-chip-today"
                                        />
                                        {windowDays >= 2 ? (
                                            <DayChip
                                                label={translateUiString('Tomorrow')}
                                                selected={dayKey === tomorrow}
                                                onPress={() => { setDayKey(tomorrow); setShowPicker(false); setChanged(false); }}
                                                testID="plan-day-chip-tomorrow"
                                            />
                                        ) : null}
                                        {windowDays >= 3 ? (
                                            <DayChip
                                                label={pickedBeyond ? pickedDateLabel(dayKey) : translateUiString('Pick a date')}
                                                selected={pickedBeyond}
                                                icon
                                                onPress={() => { Keyboard.dismiss(); setShowPicker(p => !p); }}
                                                testID="plan-day-chip-date"
                                            />
                                        ) : null}
                                    </View>
                                    {showPicker && snapshot ? (
                                        <View style={styles.pickerWrap}>
                                            <DateTimePicker
                                                value={dateFromKey(dayKey || today)}
                                                mode="date"
                                                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                                minimumDate={dateFromKey(today)}
                                                maximumDate={dateFromKey(lastKey)}
                                                themeVariant="dark"
                                                onChange={(event: { type?: string }, date?: Date) => {
                                                    if (Platform.OS === 'android') setShowPicker(false);
                                                    if (event?.type === 'dismissed' || !date) return;
                                                    setDayKey(localDayKey(date));
                                                    setChanged(false);
                                                }}
                                            />
                                            {Platform.OS === 'ios' ? (
                                                <Pressable
                                                    style={styles.quietLink}
                                                    onPress={() => setShowPicker(false)}
                                                    accessibilityRole="button"
                                                    testID="plan-day-picker-use"
                                                >
                                                    <Text style={styles.quietLinkText}>Use this date</Text>
                                                </Pressable>
                                            ) : null}
                                        </View>
                                    ) : null}
                                </>
                            )}

                            <View style={styles.amountRow} onLayout={(e) => { amountRowY.current = e.nativeEvent.layout.y; }}>
                                <Text style={[styles.symbol, amountText ? styles.symbolTyped : null]} allowFontScaling={false} translate={false}>
                                    {symbol}
                                </Text>
                                <TextInput
                                    ref={amountRef}
                                    allowFontScaling={false}
                                    style={styles.amountInput}
                                    value={amountText}
                                    onChangeText={(value) => { setAmountText(value); setFailed(false); setChanged(false); }}
                                    keyboardType="decimal-pad"
                                    placeholder="0"
                                    placeholderTextColor={text.dayMuted}
                                    accessibilityLabel={translateUiString('Amount you can spend that day')}
                                    maxLength={12}
                                    testID="plan-day-amount"
                                />
                            </View>

                            <Text style={styles.fieldLabel}>What’s it for?</Text>
                            <TextInput
                                style={styles.labelInput}
                                value={label}
                                onChangeText={(value) => { setLabel(value); setFailed(false); }}
                                placeholder={translateUiString('Night out')}
                                placeholderTextColor={text.muted}
                                accessibilityLabel={translateUiString('What’s it for?')}
                                maxLength={SPEND_PLAN_LABEL_MAX}
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                testID="plan-day-label"
                            />
                        </>
                    )}
                </ScrollView>
                <View style={[styles.footer, { paddingBottom: footerBottom }]} testID="plan-day-footer">
                    {footer}
                </View>
            </OverlayKeyboardAvoidingView>
        </ScreenOverlay>
    );
}

function DayChip({ label, selected, onPress, testID, icon = false }: {
    label: string;
    selected: boolean;
    onPress: () => void;
    testID: string;
    icon?: boolean;
}) {
    return (
        <Pressable
            style={[styles.chip, selected && styles.chipSelected]}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            testID={testID}
        >
            {icon ? <CalendarDays size={16} color={selected ? accent.light : text.secondary} /> : null}
            <Text style={[styles.chipText, selected && styles.chipTextSelected]} translate={false} numberOfLines={1}>
                {label}
            </Text>
        </Pressable>
    );
}

function PrimaryButton({ label, onPress, disabled = false, testID }: {
    label: string;
    onPress: () => void;
    disabled?: boolean;
    testID: string;
}) {
    return (
        <Pressable
            style={({ pressed }) => [styles.primary, pressed && !disabled && styles.primaryPressed, disabled && styles.primaryDisabled]}
            onPress={onPress}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            testID={testID}
        >
            <Text style={styles.primaryText} translate={false}>{label}</Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(2,5,10,0.72)' },
    // No paddingBottom here: KeyboardAvoidingView 'padding' replaces it with the keyboard height
    // (0 when the keyboard is away). The footer carries the bottom inset instead.
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        maxHeight: '92%',
    },
    handle: {
        width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10,
    },
    // flexShrink (never flex:1 on the content container: that kills scrolling): with the keyboard up
    // the words scroll, the footer below does not.
    scroll: { flexShrink: 1 },
    content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 8, gap: 10 },
    // Pinned bottom: live line, the one primary action, the quiet link.
    footer: { paddingHorizontal: 20, gap: 6 },
    // Pinned (outside the ScrollView): carries the sides and top the scrolling content used to give it.
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 20, paddingTop: 10 },
    title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    // A 44pt tap target (hitSlop adds more around it), however large the text is.
    closeBtn: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    centered: { minHeight: 140, alignItems: 'center', justifyContent: 'center' },
    message: { ...typeToken.body, color: text.secondary },
    dayFact: { ...typeToken.button, color: accent.light },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
        flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20,
        borderWidth: 1, borderColor: border.hairline, backgroundColor: surface.card,
    },
    chipSelected: { borderColor: accent.base, backgroundColor: accent.washStrong },
    chipText: { ...typeToken.label, fontSize: 14, color: text.secondary },
    chipTextSelected: { color: accent.light },
    pickerWrap: { alignItems: 'center' },
    amountRow: {
        // The number reads left to right in every language, Arabic included.
        direction: 'ltr',
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingTop: 10,
    },
    symbol: { fontFamily: moneyFont, fontSize: 30, color: text.dayMuted },
    symbolTyped: { color: accent.light },
    amountInput: {
        fontFamily: moneyFont, fontSize: 52, minWidth: 72, maxWidth: 260, color: text.bright,
        padding: 0, textAlign: 'center', includeFontPadding: false,
    },
    fieldLabel: { ...typeToken.label, color: text.secondary, marginTop: 4, marginBottom: -4 },
    labelInput: {
        height: control.height, borderRadius: radius.control, borderWidth: 1, borderColor: border.hairline,
        backgroundColor: surface.card, paddingHorizontal: 14, fontSize: 16, color: text.primary,
    },
    liveSlot: { minHeight: 36, justifyContent: 'center' },
    liveLine: { ...typeToken.label, fontSize: 14, color: text.secondary, textAlign: 'center' },
    liveLineLimit: { color: '#F59E0B' },
    error: { ...typeToken.label, fontSize: 14, color: '#ef4444', textAlign: 'center' },
    // minHeight + padding, not a fixed height: at the largest text sizes the label grows the button
    // instead of being sliced by it.
    primary: {
        minHeight: control.height, borderRadius: radius.control, backgroundColor: accent.base,
        paddingVertical: 12, paddingHorizontal: 16,
        alignItems: 'center', justifyContent: 'center',
    },
    primaryPressed: { backgroundColor: accent.deep },
    primaryDisabled: { opacity: 0.35 },
    primaryText: { ...typeToken.button, fontSize: 17, color: accent.onAccent, textAlign: 'center' },
    quietLink: { alignSelf: 'center', minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
    quietLinkText: { ...typeToken.button, fontSize: 15, fontWeight: '500', color: accent.light },
    // "Cancel plan" sits right under the green primary: muted, so it never reads as a second primary
    // (docs/design/PRINCIPLES.md rule 2). Same grey as the comeback sheet's quiet links.
    cancelLinkText: { ...typeToken.button, fontSize: 15, fontWeight: '500', color: text.secondary },
});

// components/ComebackSheet.tsx
//
// "Let's get you back on track": what the user sees after going over today, and the
// tracker once they accept (spec: docs/design/sts-plans-2026-10-01.md, 5). Whoop-style:
// a plan, then whether you kept it — not a boring 80% / 90% warning.
//
//   OFFER    Let's get you back on track                            X
//            You're £15 over today. To still reach payday on 28 Oct, your next
//            13 days are £8.85 each instead of £10.
//            Easiest way: 1 fewer takeaway. You usually spend £14 there.   (when the data backs it)
//            [ Start my comeback ]                       <- starts ONLY on this tap
//            Not now
//
//   TRACKER  Your comeback                                          X
//            £8.85 a day until 28 Oct
//            ● ● ◯ ○ ○ ○ ○ …      kept = green, over = amber, today = ring, ahead = grey
//            2 of 2 days kept so far
//            [ Got it ]
//            While a comeback is RUNNING the tracker is the only view: going over again never
//            offers a second comeback (comebackOfferAvailable is false), the day simply reads
//            'over' here. If the replay could not read the comeback's earlier days (the older
//            transactions read failed) the dots and the tally are left out and the line says
//            only which day it is: "Comeback: day 3 of 13". Never a tally over missing days.
//
// Opened from the hero's comeback line, the logged-expense toast and Atlas, through
// lib/comebackSheetEvents.ts. It loads its OWN fresh state when it opens
// (lib/planSheetState.ts: the shared guarded loader + buildPlanState), so it is right
// wherever it opened from, and it re-checks the offer against that fresh state: an
// expense undone while the toast was up opens "You're on track", not a stale deal.
//
// The offer is checked AGAIN on "Start my comeback" (the same re-read PlanDaySheet's Save
// does): the sheet may have been open across midnight, an undone expense, or a comeback
// started on another device. The state is re-loaded, the offer recomputed at the fresh `now`,
// and when it is gone, its start day is no longer tomorrow, its figures moved by more than
// half a minor unit or a comeback is now running/pending, NOTHING is written: the sheet
// redraws on the fresh state (tracker, "You're on track" or the new offer). When that is the
// new offer it says "Your numbers just changed. Check and tap again." once; the tracker and
// "You're on track" views have nothing to tap again, so they say nothing extra. The database
// refuses to close a RUNNING comeback too (public.start_spend_comeback), and the store reports
// `alreadyRunning` when it handed one back, which the sheet answers with that comeback's
// tracker, never a "started".
//
// Root-mounted in app/_layout.tsx inside the vault gate: ScreenOverlay, never a
// transparent native Modal (the orphaned-window freeze class, components/ScreenOverlay.tsx).
// `plan_day_*` / `comeback_*` analytics: the offer fires `comeback_offered` here when it
// is shown; the store fires `comeback_started` on a successful start.

import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ScreenOverlay } from './ScreenOverlay';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { accent, border, control, radius, surface, text, type as typeToken } from '../constants/designTokens';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { Analytics } from '../lib/analytics';
import {
    subscribeToComebackSheetRequests,
    takeComebackSheetRequest,
    type ComebackSheetRequest,
} from '../lib/comebackSheetEvents';
import { comebackOfferAvailable } from '../lib/heroPlanLine';
import { translateUiString } from '../lib/i18n/translationStore';
import { localDayKey } from '../lib/localDay';
import { dayAfterKey, easiestCutLine, formatPlanMoney, planTf, shortDayMonth } from '../lib/planCopy';
import { loadPlanSheetSnapshot, type PlanSheetSnapshot } from '../lib/planSheetState';
import { useSingleFlight } from '../lib/singleFlight';
import { startComeback } from '../lib/spendPlanStore';
import type { ComebackDot, ComebackOffer } from '../lib/spendPlans';

type Phase = 'loading' | 'ready' | 'error';
type View_ = 'offer' | 'tracker' | 'none';

const GREY_DOT = 'rgba(148,163,184,0.28)';
const AMBER = '#F59E0B';

export interface ComebackSheetProps {
    /** True while the Face ID vault is locked: stay mounted, draw nothing. */
    suspended?: boolean;
}

/** Which half to show: the one asked for when it exists, else the other, else neither. */
export function chooseComebackView(
    wanted: 'offer' | 'tracker' | undefined,
    available: { offer: boolean; tracker: boolean },
): View_ {
    const first = wanted === 'tracker' ? 'tracker' : 'offer';
    const second = first === 'offer' ? 'tracker' : 'offer';
    if (available[first]) return first;
    if (available[second]) return second;
    return 'none';
}

/** The sheet's side padding (styles.content), twice. The dot rows fit in what is left. */
const SHEET_SIDE_PADDING = 20;
/** The pinned title stops growing here, so the header can never crowd the body out at the largest text sizes. */
const TITLE_MAX_SCALE = 1.6;
const DOT_SIZE = 16;
const DOT_GAP = 8;

/**
 * The dots in rows of EQUAL size (a 16-day comeback is 8 + 8, never 15 + 1 with one orphan
 * dot on a second row). Most that fit one row: floor((width + gap) / (dot + gap)); the rows
 * needed for that: ceil(total / max); each row then holds ceil(total / rows), the last one
 * whatever is left (31 dots → 11, 11, 9).
 */
export function balancedDotRows<T>(items: readonly T[], availableWidth: number): T[][] {
    if (items.length === 0) return [];
    const maxPerRow = Math.max(1, Math.floor((availableWidth + DOT_GAP) / (DOT_SIZE + DOT_GAP)));
    const rows = Math.ceil(items.length / maxPerRow);
    const perRow = Math.ceil(items.length / rows);
    const out: T[][] = [];
    for (let i = 0; i < items.length; i += perRow) out.push(items.slice(i, i + perRow));
    return out;
}

/** Which half to show for a freshly loaded state: the offer when it holds, else the tracker, else neither. */
function viewFor(snap: PlanSheetSnapshot, wanted: 'offer' | 'tracker' | undefined): View_ {
    // The offer must still hold against FRESH state (the rule the hero line and the toast
    // use): today over, money to spread, no plan on today, the plans themselves not the
    // problem, no comeback already started today.
    const offerOk = comebackOfferAvailable(snap);
    const trackerOk = snap.supported && !!snap.state.activeComeback && !!snap.state.comebackProgress;
    return chooseComebackView(wanted, { offer: offerOk, tracker: trackerOk });
}

/**
 * Does the offer the user is looking at still hold on a FRESH read? It must still be
 * offered (over today, no comeback running or pending, plans available), still start
 * tomorrow by the fresh clock, end on the same day, be in the same currency, and print the
 * same figures (over, the deal, what an unplanned day reads, what it read before) to within
 * half a minor unit. Anything else and Start must write nothing.
 */
export function comebackOfferStillHolds(
    shown: ComebackOffer,
    shownCurrency: string,
    fresh: PlanSheetSnapshot,
): boolean {
    if (!comebackOfferAvailable(fresh)) return false;
    const now = fresh.state.comebackOffer;
    if (!now) return false;
    const half = 0.5 / fresh.minorUnitFactor;
    return fresh.currencyCode === shownCurrency
        // The start day is TOMORROW by the user's clock as of this read, not as of the open.
        && shown.startDay === dayAfterKey(localDayKey(fresh.now))
        && now.startDay === shown.startDay
        && now.endsOn === shown.endsOn
        && Math.abs(now.over - shown.over) <= half
        && Math.abs(now.dailyAmount - shown.dailyAmount) <= half
        && Math.abs(now.unplannedDaily - shown.unplannedDaily) <= half
        && Math.abs(now.normalDaily - shown.normalDaily) <= half;
}

export function ComebackSheet({ suspended = false }: ComebackSheetProps) {
    const { user } = useAuth();
    const userId = user?.id ?? null;
    const { currencyCode: contextCurrency } = useCurrency();
    const { width: windowWidth } = useWindowDimensions();

    const [open, setOpen] = useState<{ request: ComebackSheetRequest; seq: number } | null>(null);
    const [phase, setPhase] = useState<Phase>('loading');
    const [snapshot, setSnapshot] = useState<PlanSheetSnapshot | null>(null);
    const [view, setView] = useState<View_>('none');
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    // Start found the numbers had moved: nothing was written, the sheet shows the new state.
    const [changed, setChanged] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const busyRef = useRef(false);
    const seqRef = useRef(0);
    const offeredSeqRef = useRef(0);
    const shown = open != null && !suspended;

    useEffect(() => subscribeToComebackSheetRequests(() => {
        const request = takeComebackSheetRequest();
        if (!request || !userId) return;
        seqRef.current += 1;
        setOpen({ request, seq: seqRef.current });
    }), [userId]);

    const seq = open?.seq ?? 0;
    const request = open?.request ?? null;
    useEffect(() => {
        if (!seq || !request || !userId) return;
        let alive = true;
        busyRef.current = false;
        setPhase('loading');
        setSnapshot(null);
        setSaving(false);
        setFailed(false);
        setChanged(false);
        loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency })
            .then((snap) => {
                if (!alive) return;
                setSnapshot(snap);
                setView(viewFor(snap, request.view));
                setPhase('ready');
            })
            .catch(() => { if (alive) setPhase('error'); });
        return () => { alive = false; };
        // The request object is stable for a given seq; contextCurrency is only a fallback.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seq, reloadKey, userId]);

    // Counted once per open, and only when the offer is actually on screen: a request
    // tapped behind a Face ID lock that is never unlocked is not an offer shown.
    useEffect(() => {
        if (!shown || phase !== 'ready' || view !== 'offer' || !request) return;
        if (offeredSeqRef.current === seq) return;
        offeredSeqRef.current = seq;
        try { Analytics.comebackOffered({ source: request.source }); } catch { /* best-effort */ }
    }, [shown, phase, view, request, seq]);

    const closeNow = useCallback(() => setOpen(null), []);
    // X, the backdrop and Android Back: ignored while the start is saving.
    const handleClose = useCallback(() => {
        if (busyRef.current) return;
        closeNow();
    }, [closeNow]);

    // Draw a fresh state in place of the one on screen (nothing was written) and say so once.
    const redraw = (fresh: PlanSheetSnapshot) => {
        setSnapshot(fresh);
        setView(viewFor(fresh, 'offer'));
        setChanged(true);
    };

    const guard = useSingleFlight();
    const handleStart = () => guard(async () => {
        const offer = snapshot?.state.comebackOffer;
        if (!snapshot || !offer || !request || view !== 'offer' || busyRef.current || !userId) return;
        busyRef.current = true;
        setSaving(true);
        setFailed(false);
        setChanged(false);
        try {
            // Re-read the world before writing a word of it: the sheet may have been open
            // across midnight, an undone expense, or a comeback started on another device.
            let fresh: PlanSheetSnapshot;
            try {
                fresh = await loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency });
            } catch {
                setFailed(true);
                return;
            }
            const freshOffer = fresh.state.comebackOffer;
            if (!freshOffer || !comebackOfferStillHolds(offer, snapshot.currencyCode, fresh)) {
                // Write NOTHING. Redraw on the fresh state: the tracker if a comeback is running
                // or pending, "You're on track" if the offer is gone, else the new numbers.
                redraw(fresh);
                return;
            }

            const result = await startComeback({
                startDay: freshOffer.startDay,
                endsOn: freshOffer.endsOn,
                over: freshOffer.over,
                dailyAmount: freshOffer.dailyAmount,
                normalDaily: freshOffer.normalDaily,
                currencyCode: fresh.currencyCode,
                source: request.source,
            });
            if (!result.ok) {
                setFailed(true);
            } else if (result.alreadyRunning) {
                // A comeback was already running (started elsewhere between our read and the
                // write): the database kept it and started nothing. Show ITS tracker, never a start.
                try {
                    redraw(await loadPlanSheetSnapshot(userId, { fallbackCurrency: contextCurrency }));
                } catch {
                    setFailed(true);
                }
            } else {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                closeNow();
            }
        } finally {
            busyRef.current = false;
            setSaving(false);
        }
    });

    const currency = snapshot?.currencyCode ?? contextCurrency;
    const money = (n: number) => formatPlanMoney(n, currency);
    const offer = snapshot?.state.comebackOffer ?? null;
    const comeback = snapshot?.state.activeComeback ?? null;
    const progress = snapshot?.state.comebackProgress ?? null;

    // What scrolls (`body`) and what stays put at the bottom (`footer`: the one primary action and
    // its quiet link). The footer is never inside the ScrollView, so at the largest text sizes the
    // words grow and scroll while "Start my comeback" / "Got it" stays on screen.
    let title = translateUiString('Your comeback');
    let body: ReactNode = null;
    let footer: ReactNode = null;
    if (phase === 'loading') {
        body = (
            <View style={styles.centered} testID="comeback-loading">
                <ActivityIndicator color={accent.light} />
            </View>
        );
    } else if (phase === 'error') {
        body = (
            <Text style={styles.message} translate={false} testID="comeback-load-error">
                {translateUiString('Couldn’t load that. Try again.')}
            </Text>
        );
        footer = <PrimaryButton label={translateUiString('Try again')} onPress={() => setReloadKey(k => k + 1)} testID="comeback-retry" />;
    } else if (view === 'offer' && offer) {
        title = translateUiString('Let’s get you back on track');
        const payday = dayAfterKey(offer.endsOn);
        const sentence = planTf(
            offer.days === 1
                ? 'You’re {over} over today. To still reach payday on {date}, tomorrow is {amount} instead of {usual}.'
                : 'You’re {over} over today. To still reach payday on {date}, your next {days} days are {amount} each instead of {usual}.',
            {
                '{over}': money(offer.over),
                '{date}': payday ? shortDayMonth(payday) : '',
                '{days}': String(offer.days),
                '{amount}': money(offer.unplannedDaily),
                '{usual}': money(offer.normalDaily),
            },
        );
        const tip = easiestCutLine(offer.cut, currency);
        body = (
            <>
                <Text style={styles.message} translate={false} testID="comeback-offer-text">{sentence}</Text>
                {tip ? <Text style={styles.tip} translate={false} testID="comeback-tip">{tip}</Text> : null}
            </>
        );
        footer = (
            <>
                {failed ? (
                    <Text style={styles.error} translate={false} testID="comeback-error">
                        {translateUiString('Couldn’t save that. Try again.')}
                    </Text>
                ) : null}
                <PrimaryButton
                    label={saving ? translateUiString('Saving…') : translateUiString('Start my comeback')}
                    onPress={() => { void handleStart(); }}
                    disabled={saving}
                    testID="comeback-start"
                />
                {saving ? null : (
                    <Pressable
                        style={styles.quietLink}
                        onPress={handleClose}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Not now')}
                        testID="comeback-not-now"
                    >
                        <Text style={styles.quietLinkText}>Not now</Text>
                    </Pressable>
                )}
            </>
        );
    } else if (view === 'tracker' && comeback && progress) {
        const ends = comeback.ends_on ? dayAfterKey(comeback.ends_on) : null;
        const done = progress.finished ? progress.totalDays : progress.kept + progress.missed;
        const tallyKnown = progress.tallyKnown !== false;
        const status = !progress.started
            ? translateUiString('Starts tomorrow')
            : !tallyKnown
                ? planTf('Comeback: day {day} of {total}', { '{day}': String(progress.dayIndex), '{total}': String(progress.totalDays) })
                : done === 0
                    ? translateUiString('Today is your first day')
                    : planTf(done === 1 ? '{kept} of 1 day kept so far' : '{kept} of {done} days kept so far',
                        { '{kept}': String(progress.kept), '{done}': String(done) });
        body = (
            <>
                <Text style={styles.bigLine} translate={false} testID="comeback-daily">
                    {planTf('{amount} a day until {date}', {
                        '{amount}': money(comeback.daily_amount ?? 0),
                        '{date}': ends ? shortDayMonth(ends) : '',
                    })}
                </Text>
                {tallyKnown ? (
                    <View style={styles.dots} accessible accessibilityLabel={status} testID="comeback-dots">
                        {balancedDotRows(progress.dots, windowWidth - SHEET_SIDE_PADDING * 2).map((row, r) => (
                            <View key={r} style={styles.dotRow} testID="comeback-dot-row">
                                {row.map((dot, i) => <Dot key={i} kind={dot} />)}
                            </View>
                        ))}
                    </View>
                ) : null}
                <Text style={styles.status} translate={false} testID="comeback-status">{status}</Text>
            </>
        );
        footer = <PrimaryButton label={translateUiString('Got it')} onPress={handleClose} testID="comeback-got-it" />;
    } else {
        body = (
            <Text style={styles.message} translate={false} testID="comeback-none">
                {translateUiString('You’re on track. There’s nothing to catch up on.')}
            </Text>
        );
        footer = <PrimaryButton label={translateUiString('Got it')} onPress={handleClose} testID="comeback-got-it" />;
    }

    return (
        <ScreenOverlay visible={shown} animationType="slide" onRequestClose={handleClose} testID="comeback-overlay">
            <Pressable
                style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim */
                onPress={handleClose}
                testID="comeback-backdrop"
            />
            <View style={styles.sheet}>
                <View style={styles.handle} />
                {/* The pinned top of the sheet, outside the ScrollView like the footer below it, so the
                    title and Close never scroll out of reach at the largest text sizes. */}
                <View style={styles.header} testID="comeback-header">
                    <Text style={styles.title} translate={false} maxFontSizeMultiplier={TITLE_MAX_SCALE} testID="comeback-title">{title}</Text>
                    <Pressable
                        onPress={handleClose}
                        style={styles.closeBtn}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close')}
                        testID="comeback-close"
                    >
                        <X color={text.secondary} size={22} />
                    </Pressable>
                </View>
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Nothing was written: the line above, and the fresh state below it. Only the
                        OFFER has anything to tap again; the tracker and "You're on track" end in a
                        lone "Got it", where "Check and tap again" would send the user nowhere. */}
                    {phase === 'ready' && changed && view === 'offer' && offer ? (
                        <Text style={styles.changed} translate={false} testID="comeback-changed">
                            {translateUiString('Your numbers just changed. Check and tap again.')}
                        </Text>
                    ) : null}
                    {body}
                </ScrollView>
                {footer ? (
                    <View style={styles.footer} testID="comeback-footer">
                        {footer}
                    </View>
                ) : (
                    <View style={styles.footerSpace} />
                )}
            </View>
        </ScreenOverlay>
    );
}

/** One day of the comeback: kept = filled green, over = filled amber, today = a ring, ahead = grey. */
function Dot({ kind }: { kind: ComebackDot }) {
    return (
        <View
            style={[
                styles.dot,
                kind === 'kept' && styles.dotKept,
                kind === 'over' && styles.dotOver,
                kind === 'today' && styles.dotToday,
                kind === 'ahead' && styles.dotAhead,
            ]}
            testID={`comeback-dot-${kind}`}
        />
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
    // No keyboard here (nothing to type), so the sheet's own bottom padding is the safe area.
    sheet: {
        backgroundColor: surface.panel,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        borderColor: border.hairline,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        maxHeight: '92%',
    },
    handle: {
        width: 36, height: 5, borderRadius: 3, backgroundColor: 'rgba(148,163,184,0.28)', alignSelf: 'center', marginTop: 10,
    },
    // flexShrink (not flex:1 on the content container: that kills scrolling): the words give way,
    // the footer below never does.
    scroll: { flexShrink: 1 },
    content: { paddingHorizontal: SHEET_SIDE_PADDING, paddingTop: 16, paddingBottom: 8, gap: 16 },
    // The pinned bottom: the one primary action, then its quiet link.
    footer: { paddingHorizontal: SHEET_SIDE_PADDING, paddingTop: 8, gap: 12 },
    footerSpace: { height: 8 },
    // Pinned (outside the ScrollView): carries the sides and top the scrolling content used to give it.
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: SHEET_SIDE_PADDING, paddingTop: 14 },
    title: { flex: 1, fontSize: 22, lineHeight: 28, fontWeight: '600', letterSpacing: -0.3, color: text.bright },
    closeBtn: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
    centered: { minHeight: 140, alignItems: 'center', justifyContent: 'center' },
    message: { ...typeToken.body, fontSize: 16, lineHeight: 24, color: text.primary },
    tip: { ...typeToken.body, color: text.secondary },
    error: { ...typeToken.label, fontSize: 14, color: '#ef4444', textAlign: 'center' },
    changed: { ...typeToken.label, fontSize: 14, color: AMBER, textAlign: 'center' },
    bigLine: { fontSize: 20, lineHeight: 26, fontWeight: '600', color: accent.light, textAlign: 'center' },
    dots: { alignItems: 'center', gap: DOT_GAP, paddingVertical: 4 },
    dotRow: { flexDirection: 'row', justifyContent: 'center', gap: DOT_GAP },
    dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2 },
    dotKept: { backgroundColor: accent.base },
    dotOver: { backgroundColor: AMBER },
    dotToday: { borderWidth: 2, borderColor: accent.light },
    dotAhead: { backgroundColor: GREY_DOT },
    status: { ...typeToken.body, color: text.secondary, textAlign: 'center' },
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
    quietLinkText: { ...typeToken.button, fontSize: 15, fontWeight: '500', color: text.secondary },
});

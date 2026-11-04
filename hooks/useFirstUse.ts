// hooks/useFirstUse.ts
//
// Home's vNext first-use task (brief S6–S8): after a plan saved by the vNext
// onboarding, Home offers ONE real money action, then — once it is done — one
// quiet reminder question. Everything here is per account and per device
// (lib/plan/firstUse.ts), and only for a plan that onboarding marked 'vnext':
// every other account gets `eligible: false` and Home is unchanged for it.
//
// Modes, in the order they apply:
//   done            a genuine money action happened (a first-use scan recorded
//                   it, or spending was logged since the plan was saved);
//   morning         no action yet, and the person hid the task card on an
//                   earlier visit or a day has passed (H5): the ONE next card is
//                   the morning reminder. Never at the same time as the task, and
//                   only while that ask is still possible (no reminder exists, no
//                   opt-out): an account that already has one keeps the task card;
//   manual_offline  no connection: Enter an expense leads, scanning explains;
//   checking        scan access is still being read: no free-scan promise yet;
//   scan            online with scans available: Scan bank screenshot leads;
//   manual_no_scans no scans left: manual entry, and a way to see scan access.
//
// The free-Pro start comes first (F1): while the pilot has the account at
// 'eligible' or 'not_started' (the start is armed, pending or failed) the card is
// HELD, never shown: it would say "You've used your free scans" to someone whose
// scans are about to be included, and a second filled button would compete with
// the start. It appears once the phase is active, or for an account outside the
// pilot. A pilot member who cannot scan is not "out of free scans" either, so
// manual_no_scans is never shown to one.

import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readNotificationAsk } from '../components/dashboard/RemindersOffBanner';
import { firstUseHeldForPilot } from '../lib/access/homePromptHolds';
import { Analytics } from '../lib/analytics';
import { countBand } from '../lib/analyticsPolicy';
import { loadLoggingReminder } from '../lib/loggingReminder';
import { readFirstUseSettled, snapshotDailyBefore, updateFirstUse, type FirstAction, type FirstUseState, type ReminderAnswer } from '../lib/plan/firstUse';
import { ahaNumbers, type AhaNumbers } from '../lib/plan/firstUseAha';
import { readPlanHome, type PlanHomeMarker } from '../lib/plan/planHome';
import type { UsePlanWeek } from './usePlanWeek';

/** The task is offered for a week after the plan was saved; a done card is drawn on one visit only. */
export const FIRST_USE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** A day after the plan was saved with nothing done, the morning reminder replaces the task (H5). */
export const FIRST_USE_MORNING_AFTER_MS = 24 * 60 * 60 * 1000;

export type FirstUseMode = 'done' | 'morning' | 'manual_offline' | 'checking' | 'scan' | 'manual_no_scans';
/** What can be asked about a reminder: the OS dialog can show, only Settings can help, or nothing to ask. */
export type FirstUseReminderAsk = 'ask' | 'settings' | 'none';
/** The daily logging reminder the person already has (set on the start notice, in Profile or here), in local time. */
export interface ExistingReminder { hour: number; minute: number }

export interface FirstUseView {
    /** true/false once known; 'unknown' while this device's records are read. */
    eligible: boolean | 'unknown';
    mode: FirstUseMode;
    /** Say "Plan saved." on this visit (once, right after onboarding). */
    savedNotice: boolean;
    /** The recorded first action, or the spending logged since the plan was saved. */
    action: FirstAction | null;
    /** The daily number before and after the first action, when the action moved it (H4); else null. */
    aha: AhaNumbers | null;
    /**
     * The first action was recorded during THIS mount, after Home had already seen
     * the card without one: the person has just come back from the scanner or the
     * log sheet. Never true for an action that was already there on arrival.
     */
    justCompleted: boolean;
    reminderAsk: FirstUseReminderAsk | null;
    /**
     * The person's enabled daily reminder, when they already have one (the start notice sets the 20:30
     * check-in): the done card then shows it as one quiet line with a Change link instead of asking.
     * null when none exists or it was turned off; read again on every focus, so a reminder the notice
     * has just set shows on the way back to Home.
     */
    existingReminder: ExistingReminder | null;
    /** Answered on this visit: the card confirms it until the next visit. */
    reminderAnswered: ReminderAnswer | null;
    /**
     * The person chose Off on the reminder sheet (this visit or an earlier one). Nothing offers a reminder again after it;
     * only the reminder screen in Settings brings it back.
     */
    reminderOff: boolean;
    dismiss: () => void;
    answerReminder: (answer: ReminderAnswer) => void;
    /**
     * The done card has been drawn. It stays for the rest of this visit and is not drawn on a later
     * one (owner, 25 Oct: once read, it is space wasted), whether or not its question was answered.
     */
    markDoneShown: () => void;
    /** Re-read the device records (after the scanner wrote the first action). */
    reload: () => void;
}

export { firstUseHeldForPilot };

export interface UseFirstUseInput {
    userId: string | null | undefined;
    plan: Pick<UsePlanWeek, 'status' | 'flow' | 'kind' | 'daily' | 'billsUnknown' | 'estimatedBills'>;
    isOnline: boolean;
    /** `pilotMember`: the free-Pro pilot has this account, so its scan allowance is not the free-scan story. */
    scan: { loading: boolean; canScan: boolean; pilotMember?: boolean };
    /** firstUseHeldForPilot(access): hold the card (eligible reads 'unknown', never 'true') until the start is done. */
    pilotHold?: boolean;
    /** Expenses logged since the plan was saved (Starting Balance excluded). */
    loggedSince: number;
    now?: () => number;
}

/** The plan's state for analytics, in closed words (never an amount). */
function planResult(plan: UseFirstUseInput['plan']): string {
    if (plan.kind === 'shortfall') return 'shortfall';
    if (plan.kind === 'missing') return 'missing';
    return (plan.daily ?? 0) > 0 ? 'positive' : 'zero';
}

export function useFirstUse({ userId, plan, isOnline, scan, pilotHold = false, loggedSince, now = Date.now }: UseFirstUseInput): FirstUseView {
    const [loaded, setLoaded] = useState<{ userId: string; marker: PlanHomeMarker | null; store: FirstUseState } | null>(null);
    const [reminderAsk, setReminderAsk] = useState<FirstUseReminderAsk | null>(null);
    const [existingReminder, setExistingReminder] = useState<ExistingReminder | null>(null);
    const [answered, setAnswered] = useState<ReminderAnswer | null>(null);
    const [dismissed, setDismissed] = useState(false);
    /** The person picked Off on the reminder sheet this visit (catch-up pilot). */
    const [offPicked, setOffPicked] = useState(false);
    // Read once per visit: the notice shows on this visit even after it is cleared on disk.
    const [noticeThisVisit, setNoticeThisVisit] = useState(false);
    // The done card was first drawn on THIS visit: it stays until Home loses focus, then never again.
    const [doneThisVisit, setDoneThisVisit] = useState(false);
    useFocusEffect(useCallback(() => () => { setDoneThisVisit(false); }, []));
    const genRef = useRef(0);

    const reload = useCallback(() => {
        if (!userId) { setLoaded(null); return; }
        const gen = ++genRef.current;
        void (async () => {
            const [marker, store] = await Promise.all([readPlanHome().catch(() => null), readFirstUseSettled(userId)]);
            if (gen !== genRef.current) return;
            const own = marker && marker.userId === userId ? marker : null;
            setLoaded({ userId, marker: own, store });
            if (own?.flow === 'vnext' && store.savedNoticePending) {
                setNoticeThisVisit(true);
                void updateFirstUse(userId, { savedNoticePending: false });
            }
        })();
    }, [userId]);

    useEffect(() => { setAnswered(null); setDismissed(false); setOffPicked(false); setNoticeThisVisit(false); reload(); }, [reload]);
    useFocusEffect(useCallback(() => { reload(); }, [reload]));

    const current = loaded && loaded.userId === userId ? loaded : null;
    const vnext = current?.marker?.flow === 'vnext';
    const store = current?.store ?? {};

    // The reminder question: an existing reminder or an explicit opt-out wins. Read again on every focus:
    // the start notice (a modal over Home) can set the daily check-in while this hook stays mounted.
    const reminderGenRef = useRef(0);
    const readReminder = useCallback(() => {
        const gen = ++reminderGenRef.current;
        if (!userId || !vnext) { setReminderAsk(null); setExistingReminder(null); return; }
        void (async () => {
            let ask: FirstUseReminderAsk = 'ask';
            let existing: ExistingReminder | null = null;
            try {
                const stored = await loadLoggingReminder(userId);
                if (stored) {
                    ask = 'none';
                    if (stored.enabled === true && Number.isInteger(stored.hour) && Number.isInteger(stored.minute)) existing = { hour: stored.hour, minute: stored.minute };
                } else {
                    ask = (await readNotificationAsk()) === 'settings' ? 'settings' : 'ask';
                }
            } catch {
                ask = 'ask';
                existing = null;
            }
            if (gen !== reminderGenRef.current) return;
            setReminderAsk(ask);
            setExistingReminder((prev) => (prev?.hour === existing?.hour && prev?.minute === existing?.minute ? prev : existing));
        })();
    }, [userId, vnext]);
    useEffect(() => { readReminder(); return () => { reminderGenRef.current += 1; }; }, [readReminder]);
    useFocusEffect(useCallback(() => { readReminder(); }, [readReminder]));

    // Spending logged by hand (or anywhere) since the plan was saved is a real
    // first action too: record it once, never ask them to repeat it.
    const recordedManual = useRef<string | null>(null);
    useEffect(() => {
        if (!userId || !vnext || store.firstAction || loggedSince <= 0 || recordedManual.current === userId) return;
        recordedManual.current = userId;
        void updateFirstUse(userId, { firstAction: { kind: 'manual', count: loggedSince, alreadyCounted: 0, balanceAfter: null, at: new Date(now()).toISOString() } })
            .then((next) => setLoaded((prev) => (prev && prev.userId === userId ? { ...prev, store: next } : prev)));
        try {
            Analytics.setOnboardingFlowVariant('vnext');
            Analytics.onboardingStepCompleted('first_money_action', { action: 'manual', count_band: countBand(loggedSince) });
        } catch { /* best-effort */ }
    }, [userId, vnext, store.firstAction, loggedSince, now]);

    // "First Home ready": the saved plan is visible, not just the route requested.
    // (The daily number it shows is the "before" of the first action; takeBefore below owns that.)
    const homeTracked = useRef<string | null>(null);
    useEffect(() => {
        if (!userId || !vnext || plan.status !== 'ready' || store.homeSeenAt || homeTracked.current === userId) return;
        homeTracked.current = userId;
        void updateFirstUse(userId, { homeSeenAt: new Date(now()).toISOString() });
        try {
            Analytics.setOnboardingFlowVariant('vnext');
            Analytics.onboardingStepViewed({
                step: 'home', index: 6, pre_auth: false, plan_result: planResult(plan),
                bills_state: plan.billsUnknown ? 'unknown_or_partial' : plan.estimatedBills ? 'estimated' : 'known',
            });
        } catch { /* best-effort */ }
    }, [userId, vnext, plan, store.homeSeenAt, now]);

    const storedAction = store.firstAction;
    const action = useMemo((): FirstAction | null => storedAction
        ?? (loggedSince > 0 ? { kind: 'manual', count: loggedSince, alreadyCounted: 0, balanceAfter: null, at: '' } : null),
    [storedAction, loggedSince]);
    const hasAction = action !== null;

    // The "before" of the day-1 aha is what Home showed just before the first action
    // (F6): taken ONCE PER VISIT, on the first plan figure Home has after it gains
    // focus, and again on every later focus, until a first action exists. It is not
    // written once on the day the plan was saved, and it is not taken at the moment of
    // focus only: Home gains focus while the plan is still loading (usePlanWeek starts
    // there on every launch), so the figure arrives later, and a snapshot tried only
    // at focus was skipped and left yesterday's number to be compared with today's.
    // A figure that moves BECAUSE of the action (it saved while Home stayed mounted:
    // Quick Expense is an overlay, so there is no new focus) can never become the
    // "before": the pending flag is cleared by the visit's first snapshot, and nothing
    // is taken once the action (or the spending it recorded) is known. A first action
    // already on disk wins the race (snapshotDailyBefore checks).
    const planRef = useRef(plan);
    planRef.current = plan;
    const hasActionRef = useRef(hasAction);
    hasActionRef.current = hasAction;
    const nowRef = useRef(now);
    nowRef.current = now;
    const beforePendingRef = useRef(true);
    const takeBefore = useCallback(() => {
        if (!beforePendingRef.current || !userId || !vnext || hasActionRef.current) return;
        const p = planRef.current;
        if (p.status !== 'ready' || p.kind !== 'estimate' || typeof p.daily !== 'number' || !Number.isFinite(p.daily)) return;
        beforePendingRef.current = false;
        void snapshotDailyBefore(userId, p.daily, new Date(nowRef.current()).toISOString()).then((next) => {
            if (typeof next.dailyBefore !== 'number') return;
            setLoaded((prev) => (prev && prev.userId === userId && (prev.store.dailyBefore !== next.dailyBefore || prev.store.dailyBeforeAt !== next.dailyBeforeAt)
                ? { ...prev, store: { ...prev.store, dailyBefore: next.dailyBefore, dailyBeforeAt: next.dailyBeforeAt } }
                : prev));
        }).catch(() => { /* best-effort */ });
    }, [userId, vnext]);
    // A focus GAIN starts a visit: the next plan figure is its "before" (now, or when the plan finishes loading).
    useFocusEffect(useCallback(() => { beforePendingRef.current = true; takeBefore(); }, [takeBefore]));
    useEffect(() => { takeBefore(); }, [takeBefore, plan.status, plan.kind, plan.daily, hasAction]);

    // "Just completed": the card had no action to show, and now it does (the
    // scanner or the log sheet wrote one while Home stayed mounted behind it).
    // An action already on disk when the records are first read is not news.
    const sawNoActionRef = useRef(false);
    const [justCompleted, setJustCompleted] = useState(false);
    useEffect(() => { sawNoActionRef.current = false; setJustCompleted(false); }, [userId]);
    useEffect(() => {
        if (!current) return;
        if (!hasAction) { sawNoActionRef.current = true; return; }
        if (sawNoActionRef.current) { sawNoActionRef.current = false; setJustCompleted(true); }
    }, [current, hasAction]);

    const aha = useMemo(() => ahaNumbers({
        dailyBefore: store.dailyBefore,
        dailyBeforeAt: store.dailyBeforeAt,
        dailyAfter: plan.daily,
        kind: plan.kind,
        action,
        now: now(),
    }), [store.dailyBefore, store.dailyBeforeAt, plan.daily, plan.kind, action, now]);

    // The morning reminder (H5) is the one card that can follow a task nobody did:
    // hidden on an earlier visit, or a day gone by. An action ends it (the done card
    // asks about reminders itself), and so does any answer to the reminder question.
    // It is computed only while that ask is still possible (F7): an account that
    // already has a logging reminder (or opted out) has nothing to be asked, so it
    // keeps the normal task card instead of being left with no card at all.
    const savedAtMs = current?.marker ? Date.parse(current.marker.savedAt) : NaN;
    const morningAskPossible = !store.reminder && reminderAsk !== 'none';
    const morning = !hasAction && !!current && vnext && morningAskPossible
        && ((!!store.dismissedAt && !dismissed) || (Number.isFinite(savedAtMs) && now() - savedAtMs >= FIRST_USE_MORNING_AFTER_MS));

    const mode: FirstUseMode = action ? 'done'
        : morning ? 'morning'
            : !isOnline ? 'manual_offline'
                : scan.loading ? 'checking'
                    : scan.canScan ? 'scan' : 'manual_no_scans';

    const baseEligible = useMemo((): boolean | 'unknown' => {
        if (!userId) return false;
        if (!current) return 'unknown';
        if (!vnext || !current.marker) return false;
        if (plan.status === 'loading') return 'unknown';
        // Offline on a cold start the plan read fails, but typing an expense still
        // works: the card stays, in its "Enter an expense" (offline) mode.
        const offlineFallback = plan.status === 'error' && !isOnline;
        if (plan.status !== 'ready' && !offlineFallback) return false;
        if (answered) return true; // confirm the answer until the next visit
        if (dismissed) return false;
        const savedAt = Date.parse(current.marker.savedAt);
        const inWindow = Number.isFinite(savedAt) && now() - savedAt < FIRST_USE_WINDOW_MS;
        if (!inWindow) return false;
        if (hasAction) {
            if (store.dismissedAt || store.reminder) return false;
            // Read once: drawn on an earlier visit, it is not drawn again.
            if (store.doneShownAt && !doneThisVisit) return false;
            return reminderAsk === null ? 'unknown' : true;
        }
        if (morning) {
            // One ask, once. `morning` only exists while the ask is still possible (no stored answer or
            // reminder, no opt-out), so what is left to wait for is the reminder question being read.
            return reminderAsk === null ? 'unknown' : true;
        }
        // The task card hidden on an earlier visit stays hidden when no morning ask can follow it.
        if (store.dismissedAt) return false;
        return true;
    }, [userId, current, vnext, plan.status, isOnline, answered, dismissed, store.dismissedAt, store.reminder, store.doneShownAt, doneThisVisit, hasAction, morning, reminderAsk, now]);

    // Held, not gone (F1): while the free-Pro start owns Home the card reads 'unknown'
    // (not rendered, and Home's other prompts keep waiting behind it) and appears once
    // the phase is active. An account that would not get the card anyway stays false.
    //
    // And a pilot member who cannot scan is not "out of free scans": the access banner
    // owns that conversation, so the out-of-scans card is never shown to one even
    // when the hold is off (the free days ended, or starts are paused).
    const outOfScansButPilot = mode === 'manual_no_scans' && scan.pilotMember === true;
    const eligible: boolean | 'unknown' = pilotHold && baseEligible !== false
        ? 'unknown'
        : outOfScansButPilot && baseEligible === true ? false : baseEligible;

    const dismiss = useCallback(() => {
        setDismissed(true);
        setAnswered(null);
        if (userId) void updateFirstUse(userId, { dismissedAt: new Date(now()).toISOString() });
    }, [userId, now]);

    const doneShownAt = store.doneShownAt;
    const markDoneShown = useCallback(() => {
        if (!userId || doneShownAt) return;
        setDoneThisVisit(true);
        void updateFirstUse(userId, { doneShownAt: new Date(now()).toISOString() })
            .then((next) => setLoaded((prev) => (prev && prev.userId === userId ? { ...prev, store: next } : prev)));
    }, [userId, doneShownAt, now]);

    const answerReminder = useCallback((answer: ReminderAnswer) => {
        // 'off' (pilot) closes the question like "Not now" but is stored as what it is: a chosen Off, never a denial.
        const closes = answer === 'not_now' || answer === 'off';
        setAnswered(closes ? null : answer);
        if (answer === 'off') setOffPicked(true);
        if (closes) setDismissed(true);
        if (userId) void updateFirstUse(userId, { reminder: answer, ...(closes ? { dismissedAt: new Date(now()).toISOString() } : {}) });
    }, [userId, now]);

    return {
        eligible,
        mode,
        savedNotice: noticeThisVisit,
        action,
        aha,
        justCompleted,
        reminderAsk,
        existingReminder,
        reminderAnswered: answered,
        reminderOff: offPicked || store.reminder === 'off',
        dismiss,
        answerReminder,
        markDoneShown,
        reload,
    };
}

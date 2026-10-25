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
//                   the morning reminder. Never at the same time as the task;
//   manual_offline  no connection: Enter an expense leads, scanning explains;
//   checking        scan access is still being read: no free-scan promise yet;
//   scan            online with scans available: Scan bank screenshot leads;
//   manual_no_scans no scans left: manual entry, and a way to see scan access.

import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readNotificationAsk } from '../components/dashboard/RemindersOffBanner';
import { Analytics } from '../lib/analytics';
import { countBand } from '../lib/analyticsPolicy';
import { loadLoggingReminder } from '../lib/loggingReminder';
import { readFirstUse, updateFirstUse, type FirstAction, type FirstUseState, type ReminderAnswer } from '../lib/plan/firstUse';
import { ahaNumbers, type AhaNumbers } from '../lib/plan/firstUseAha';
import { readPlanHome, type PlanHomeMarker } from '../lib/plan/planHome';
import type { UsePlanWeek } from './usePlanWeek';

/** The task is offered for a week after the plan was saved; a done card stays until it is answered. */
export const FIRST_USE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
/** A day after the plan was saved with nothing done, the morning reminder replaces the task (H5). */
export const FIRST_USE_MORNING_AFTER_MS = 24 * 60 * 60 * 1000;

export type FirstUseMode = 'done' | 'morning' | 'manual_offline' | 'checking' | 'scan' | 'manual_no_scans';
/** What can be asked about a reminder: the OS dialog can show, only Settings can help, or nothing to ask. */
export type FirstUseReminderAsk = 'ask' | 'settings' | 'none';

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
    /** Answered on this visit: the card confirms it until the next visit. */
    reminderAnswered: ReminderAnswer | null;
    dismiss: () => void;
    answerReminder: (answer: ReminderAnswer) => void;
    /** Re-read the device records (after the scanner wrote the first action). */
    reload: () => void;
}

export interface UseFirstUseInput {
    userId: string | null | undefined;
    plan: Pick<UsePlanWeek, 'status' | 'flow' | 'kind' | 'daily' | 'billsUnknown' | 'estimatedBills'>;
    isOnline: boolean;
    scan: { loading: boolean; canScan: boolean };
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

export function useFirstUse({ userId, plan, isOnline, scan, loggedSince, now = Date.now }: UseFirstUseInput): FirstUseView {
    const [loaded, setLoaded] = useState<{ userId: string; marker: PlanHomeMarker | null; store: FirstUseState } | null>(null);
    const [reminderAsk, setReminderAsk] = useState<FirstUseReminderAsk | null>(null);
    const [answered, setAnswered] = useState<ReminderAnswer | null>(null);
    const [dismissed, setDismissed] = useState(false);
    // Read once per visit: the notice shows on this visit even after it is cleared on disk.
    const [noticeThisVisit, setNoticeThisVisit] = useState(false);
    const genRef = useRef(0);

    const reload = useCallback(() => {
        if (!userId) { setLoaded(null); return; }
        const gen = ++genRef.current;
        void (async () => {
            const [marker, store] = await Promise.all([readPlanHome().catch(() => null), readFirstUse(userId)]);
            if (gen !== genRef.current) return;
            const own = marker && marker.userId === userId ? marker : null;
            setLoaded({ userId, marker: own, store });
            if (own?.flow === 'vnext' && store.savedNoticePending) {
                setNoticeThisVisit(true);
                void updateFirstUse(userId, { savedNoticePending: false });
            }
        })();
    }, [userId]);

    useEffect(() => { setAnswered(null); setDismissed(false); setNoticeThisVisit(false); reload(); }, [reload]);
    useFocusEffect(useCallback(() => { reload(); }, [reload]));

    const current = loaded && loaded.userId === userId ? loaded : null;
    const vnext = current?.marker?.flow === 'vnext';
    const store = current?.store ?? {};

    // The reminder question: an existing reminder or an explicit opt-out wins.
    useEffect(() => {
        if (!userId || !vnext) { setReminderAsk(null); return; }
        let alive = true;
        void (async () => {
            let ask: FirstUseReminderAsk = 'ask';
            try {
                if (await loadLoggingReminder(userId)) ask = 'none';
                else ask = (await readNotificationAsk()) === 'settings' ? 'settings' : 'ask';
            } catch {
                ask = 'ask';
            }
            if (alive) setReminderAsk(ask);
        })();
        return () => { alive = false; };
    }, [userId, vnext]);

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
    const homeTracked = useRef<string | null>(null);
    useEffect(() => {
        if (!userId || !vnext || plan.status !== 'ready' || store.homeSeenAt || homeTracked.current === userId) return;
        homeTracked.current = userId;
        // The number Home shows now is the "before" of the first action (H4).
        const dailyBefore = plan.kind === 'estimate' && typeof plan.daily === 'number' && Number.isFinite(plan.daily) ? plan.daily : null;
        void updateFirstUse(userId, { homeSeenAt: new Date(now()).toISOString(), ...(dailyBefore !== null ? { dailyBefore } : {}) });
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
        dailyAfter: plan.daily,
        kind: plan.kind,
        action,
        now: now(),
    }), [store.dailyBefore, plan.daily, plan.kind, action, now]);

    // The morning reminder (H5) is the one card that can follow a task nobody did:
    // hidden on an earlier visit, or a day gone by. An action ends it (the done card
    // asks about reminders itself), and so does any answer to the reminder question.
    const savedAtMs = current?.marker ? Date.parse(current.marker.savedAt) : NaN;
    const morning = !hasAction && !!current && vnext
        && ((!!store.dismissedAt && !dismissed) || (Number.isFinite(savedAtMs) && now() - savedAtMs >= FIRST_USE_MORNING_AFTER_MS));

    const eligible = useMemo((): boolean | 'unknown' => {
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
            return reminderAsk === null ? 'unknown' : true;
        }
        if (morning) {
            // One ask, once: an answer, or a reminder that already exists, ends it.
            if (store.reminder) return false;
            if (reminderAsk === null) return 'unknown';
            return reminderAsk !== 'none';
        }
        return true;
    }, [userId, current, vnext, plan.status, isOnline, answered, dismissed, store.dismissedAt, store.reminder, hasAction, morning, reminderAsk, now]);

    const mode: FirstUseMode = action ? 'done'
        : morning ? 'morning'
            : !isOnline ? 'manual_offline'
                : scan.loading ? 'checking'
                    : scan.canScan ? 'scan' : 'manual_no_scans';

    const dismiss = useCallback(() => {
        setDismissed(true);
        setAnswered(null);
        if (userId) void updateFirstUse(userId, { dismissedAt: new Date(now()).toISOString() });
    }, [userId, now]);

    const answerReminder = useCallback((answer: ReminderAnswer) => {
        setAnswered(answer === 'not_now' ? null : answer);
        if (answer === 'not_now') setDismissed(true);
        if (userId) void updateFirstUse(userId, { reminder: answer, ...(answer === 'not_now' ? { dismissedAt: new Date(now()).toISOString() } : {}) });
    }, [userId, now]);

    return {
        eligible,
        mode,
        savedNotice: noticeThisVisit,
        action,
        aha,
        justCompleted,
        reminderAsk,
        reminderAnswered: answered,
        dismiss,
        answerReminder,
        reload,
    };
}

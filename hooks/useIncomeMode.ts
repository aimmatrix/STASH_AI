import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Analytics, setIncomeModeProperty } from '../lib/analytics';
import { subscribeToProfileChanges } from '../lib/profileEvents';
import { supabase } from '../lib/supabase';
import {
    deriveIncomeMode,
    effectiveIncomeMode,
    isIncomeMode,
    isNonSalaryMode,
    needsIncomeModeAnswer,
    normalizeIncomeSources,
    suppressesPaydayFeatures,
    type IncomeMode,
    type IncomeSource,
} from '../lib/incomeMode';

/**
 * App-wide access to how money reaches the user.
 *
 * Mirrors the CurrencyContext pattern (single profile read behind a root provider,
 * exposed `refresh`) so every surface that adapts to income mode shares one fetch.
 *
 * IMPORTANT: root providers survive sign-out, so the auth listener below resets
 * state on SIGNED_OUT / user change — otherwise the next account inherits the
 * previous user's income mode.
 */
interface IncomeModeContextType {
    incomeMode: IncomeMode;
    incomeSources: IncomeSource[];
    /** true once the user has told us money does NOT arrive as a paycheck ('unset' counts as salary). */
    isNonSalary: boolean;
    /** true when payday reveal / sweep / reminders must be hidden. */
    hidePaydayFeatures: boolean;
    /** true while the user still owes us an answer (drives the catch-up card). */
    needsAnswer: boolean;
    loading: boolean;
    refresh: () => Promise<void>;
    /** Persists a new selection and updates local state. Returns false if the write failed. */
    setIncomeSources: (sources: IncomeSource[], surface: IncomeModeSurface) => Promise<boolean>;
}

/** Where an income-mode change was made — becomes the `surface` analytics prop. */
export type IncomeModeSurface = 'onboarding' | 'profile' | 'catch_up_card';

/**
 * `loading` only goes false once the mode is KNOWN for the signed-in account (a
 * successful read, the anonymous scan session, or a sign-out). This is the
 * bound for the cases that never produce an answer — offline, a signed-out
 * launch, a read that keeps failing — so nothing waits forever: after this long
 * `loading` resolves with the mode still 'unset'.
 *
 * That fallback is NOT permission to pay anyone: 'unset' behaves as a salary,
 * and the payday processor reads income_mode from the row itself and refuses
 * for a mode with no paydays (lib/paydayTrigger.ts). So what waits on this
 * (BiometricVault) stays safe whichever way it resolves.
 */
export const INCOME_MODE_LOADING_FALLBACK_MS = 5000;

/**
 * Brings the scheduled payday alerts in line with a saved income mode
 * (lib/notificationService.ts, ID.PAYDAY and ID.HOURLY_HOURS):
 *   - a mode with no paydays CANCELS the midnight "Payday! ... has landed" push and
 *     an hourly worker's hours reminder, which were queued for a payday the account
 *     no longer has;
 *   - a mode that has paydays REBUILDS them from the saved profile
 *     (rescheduleSavedIncomeNotification, idempotent: it replaces, never stacks),
 *     so switching back from 'none' to a salary brings the alert back.
 * Required on use, like lib/loggingReminder.ts does for the same module: this hook
 * is imported by most of the app and must not pull the notification module in at
 * startup.
 */
async function syncPaydayAlerts(userId: string, suppressed: boolean): Promise<void> {
    const notifications = require('../lib/notificationService') as typeof import('../lib/notificationService');
    if (suppressed) {
        await Promise.all([notifications.cancelPaydayNotification(), notifications.cancelHourlyHoursNotification()]);
    } else {
        await notifications.rescheduleSavedIncomeNotification(userId);
    }
}

const DEFAULT_CONTEXT: IncomeModeContextType = {
    incomeMode: 'unset',
    incomeSources: [],
    isNonSalary: false,
    hidePaydayFeatures: false,
    needsAnswer: false,
    loading: true,
    refresh: async () => { },
    setIncomeSources: async () => false,
};

const IncomeModeContext = createContext<IncomeModeContextType>(DEFAULT_CONTEXT);

export const IncomeModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [incomeMode, setIncomeModeState] = useState<IncomeMode>('unset');
    // copy_mode_active is a once-per-session session-start event, so a re-resolve
    // (SIGNED_IN, USER_UPDATED, refresh()) must not re-fire it for the same mode.
    const copyModeReportedRef = React.useRef<string | null>(null);
    const [incomeSources, setIncomeSourcesState] = useState<IncomeSource[]>([]);
    const [loading, setLoading] = useState(true);

    // Bumped by every read, by sign-out and by a saved selection. Only the newest
    // read may show its answer, so a slow one can't bring back an older mode, a
    // signed-out account's, or undo the user's own choice.
    const readSeq = React.useRef(0);
    // The account whose mode is on screen; null until a read lands.
    const shownFor = React.useRef<string | null>(null);
    // Payday-alert updates run one at a time, in save order. A cancel from an
    // earlier save that is still in flight must not land after the reschedule a
    // later save asked for (none -> salary in quick succession).
    const paydayAlertQueue = React.useRef<Promise<void>>(Promise.resolve());

    const refresh = useCallback(async () => {
        const seq = ++readSeq.current;
        try {
            // No session here is not a sign-out (getSession can come back empty
            // for a moment): only the SIGNED_OUT event below resets the mode. It
            // is not an answer either, so `loading` is left alone: the mode is
            // still unknown, and 'unset' behaves as a salary.
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) return;
            // The anonymous onboarding-scan session has no answer to read, and
            // must never be identified to analytics (setIncomeModeProperty).
            // Still only the newest read may show what it found.
            if (user.is_anonymous === true) {
                if (seq === readSeq.current) {
                    setIncomeModeState('unset');
                    setIncomeSourcesState([]);
                    setLoading(false);
                }
                return;
            }

            const { data: profile, error } = await supabase
                .from('profiles')
                .select('income_mode, income_sources')
                .eq('id', user.id)
                .single();
            // A failed read keeps what's shown, and is not an answer: `loading`
            // stays as it was (a later TOKEN_REFRESHED / SIGNED_IN retries it).
            if (error || seq !== readSeq.current) return;

            shownFor.current = user.id;
            const sources = normalizeIncomeSources(profile?.income_sources);
            const mode = isIncomeMode(profile?.income_mode) ? profile.income_mode : 'unset';
            setIncomeSourcesState(sources);
            setIncomeModeState(mode);
            // A real answer for this account.
            setLoading(false);
            // Person property so every PostHog funnel can be segmented by mode.
            setIncomeModeProperty(user, mode);
            // Session-start copy-register event — which wording this user reads.
            if (copyModeReportedRef.current !== mode) {
                copyModeReportedRef.current = mode;
                Analytics.copyModeActive({
                    income_mode: mode,
                    non_salary_copy: isNonSalaryMode(mode),
                });
            }
        } catch (error) {
            // Never block the app on this — 'unset' behaves exactly like today.
            // Not an answer either: the fallback timer below bounds the wait.
            console.error('Error fetching income mode:', error);
        }
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    // Bounds the wait for an answer (offline launch, signed-out launch, a read
    // that keeps failing). Armed only while loading, cleared by any answer, and
    // re-armed when a different account signs in.
    useEffect(() => {
        if (!loading) return;
        const timer = setTimeout(() => setLoading(false), INCOME_MODE_LOADING_FALLBACK_MS);
        return () => clearTimeout(timer);
    }, [loading]);

    // Reset on sign-out / account switch so a root-mounted provider can't leak the
    // previous account's answer into the next session. TOKEN_REFRESHED fires
    // often, so it only reads when no read has landed for this account yet (the
    // launch read failed or ran offline).
    useEffect(() => {
        const showUnset = () => {
            readSeq.current += 1;
            shownFor.current = null;
            copyModeReportedRef.current = null;
            setIncomeModeState('unset');
            setIncomeSourcesState([]);
        };
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            const userId = session?.user?.id ?? null;
            if (event === 'SIGNED_OUT') {
                showUnset();
                setLoading(false);
                return;
            }
            // Not awaited: supabase-js holds its auth lock while this callback
            // runs, and getSession() inside refresh waits for that lock.
            if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
                // Someone else signing in over a live session: never show them
                // the last account's mode, even if their read then fails.
                if (shownFor.current && shownFor.current !== userId) showUnset();
                // No answer yet for this account (a sign-in after a sign-out, or
                // a different account): the mode is unknown again until its read
                // lands. An account already answered is left alone, so a repeated
                // SIGNED_IN never flashes loading back on.
                if (userId && session?.user?.is_anonymous !== true && shownFor.current !== userId) setLoading(true);
                void refresh();
            } else if (event === 'TOKEN_REFRESHED' && userId && shownFor.current !== userId) {
                void refresh();
            }
        });
        return () => subscription.unsubscribe();
    }, [refresh]);

    // The onboarding plan save writes income_mode after sign-in, when this has
    // already read the column default ('unset', which behaves as salary). Without
    // a re-read a new student got payday copy and features until a restart.
    useEffect(() => subscribeToProfileChanges(() => { void refresh(); }), [refresh]);

    // Reads `incomeMode` only to report the `from` value on the change event, so it
    // is intentionally in the dep array.
    const setIncomeSources = useCallback(async (sources: IncomeSource[], surface: IncomeModeSurface) => {
        const normalized = normalizeIncomeSources(sources);
        const mode = deriveIncomeMode(normalized);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) return false;

            const { error } = await supabase
                .from('profiles')
                .update({ income_mode: mode, income_sources: normalized })
                .eq('id', user.id);

            if (error) {
                console.error('Error saving income mode:', error);
                return false;
            }

            if (mode !== incomeMode) {
                Analytics.incomeModeChanged({ from: incomeMode, to: mode, surface });
            }
            // A read that began before this save must not put the old mode back.
            readSeq.current += 1;
            shownFor.current = user.id;
            setIncomeModeProperty(user, mode);
            setIncomeSourcesState(normalized);
            setIncomeModeState(mode);
            // The user's own answer is an answer.
            setLoading(false);
            // Cancel the payday alerts for a mode with no paydays, rebuild them for one
            // that has them. Queued behind any earlier update and best effort: a
            // failure here never fails the save. A salary's own alert is the bank
            // credit really landing, so its wording is untouched.
            const suppressed = suppressesPaydayFeatures(mode);
            paydayAlertQueue.current = paydayAlertQueue.current
                .then(() => syncPaydayAlerts(user.id, suppressed))
                .catch(() => {});
            return true;
        } catch (error) {
            console.error('Error saving income mode:', error);
            return false;
        }
    }, [incomeMode]);

    const value = useMemo<IncomeModeContextType>(() => ({
        incomeMode,
        incomeSources,
        isNonSalary: isNonSalaryMode(incomeMode),
        hidePaydayFeatures: suppressesPaydayFeatures(incomeMode),
        needsAnswer: needsIncomeModeAnswer(incomeMode),
        loading,
        refresh,
        setIncomeSources,
    }), [incomeMode, incomeSources, loading, refresh, setIncomeSources]);

    return React.createElement(IncomeModeContext.Provider, { value }, children);
};

export const useIncomeMode = () => useContext(IncomeModeContext);

export { effectiveIncomeMode };
export type { IncomeMode, IncomeSource };

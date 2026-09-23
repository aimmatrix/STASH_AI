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

    const refresh = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user) {
                setIncomeModeState('unset');
                setIncomeSourcesState([]);
                setLoading(false);
                return;
            }

            const { data: profile } = await supabase
                .from('profiles')
                .select('income_mode, income_sources')
                .eq('id', user.id)
                .single();

            const sources = normalizeIncomeSources(profile?.income_sources);
            const mode = isIncomeMode(profile?.income_mode) ? profile.income_mode : 'unset';
            setIncomeSourcesState(sources);
            setIncomeModeState(mode);
            // Person property so every PostHog funnel can be segmented by mode.
            setIncomeModeProperty(user.id, mode);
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
            console.error('Error fetching income mode:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // Reset on sign-out / account switch so a root-mounted provider can't leak the
    // previous account's answer into the next session.
    useEffect(() => {
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'SIGNED_OUT') {
                copyModeReportedRef.current = null;
                setIncomeModeState('unset');
                setIncomeSourcesState([]);
                setLoading(false);
                return;
            }
            if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
                refresh();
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
            setIncomeModeProperty(user.id, mode);
            setIncomeSourcesState(normalized);
            setIncomeModeState(mode);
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

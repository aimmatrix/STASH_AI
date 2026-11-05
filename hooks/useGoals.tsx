import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter } from 'react-native';
import { type CurrencyCode } from '../constants/Currencies';
import { DEMO_GOALS, USE_DEMO_DATA } from '../lib/demoData';
import { accessRefusalSource } from '../lib/access/accessGateRegistry';
import { Analytics } from '../lib/analytics';
import { convertAmount } from '../lib/exchangeRates';
import {
    GOALS_CHANGED_EVENT,
    emitGoalsChanged,
    fetchGoalPriorityPrefs,
    type RetentionDays,
} from '../lib/goals';
import {
    resolveGoalPriority,
    sortGoalsByPriority,
    type GoalPriority,
} from '../lib/goalPriority';
import { coerceGoalKind, type GoalKind } from '../lib/goalEvents';
import { translateUiString } from '../lib/i18n/translationStore';
import { createSavingDraftKeeper, recordPersonalGoalSaving, type SavingDraftKeeper } from '../lib/goalSaving';
import { scheduleGoalReachedNotification } from '../lib/notificationService';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { supabase } from '../lib/supabase';
import { getSessionUser } from '../lib/sessionUser';
import { currencyCodeField } from '../lib/walletCurrency';

export interface Goal {
    id: string;
    user_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    created_at: string;
    percentage: number;
    is_top_goal: boolean;
    target_date?: string | null;
    is_shared: boolean;
    invite_code: string | null;
    currency_code?: string | null;
    /** Days the goal lingers after completion (NULL = keep forever). Default 30. */
    retention_after_completion_days?: RetentionDays;
    /** ISO timestamp the goal was marked complete; null until target is hit. */
    completed_at?: string | null;
    /**
     * High/medium/low, already RESOLVED for the current viewer (shared goals
     * read the viewer's `goal_member_prefs` row, owned goals read the column).
     * See lib/goalPriority.ts.
     */
    priority: GoalPriority;
    /**
     * 'goal' (default) or 'event'. An event is this same row with a date and
     * event framing — see lib/goalEvents.ts. Pre-migration rows read as 'goal'.
     */
    kind: GoalKind;
    /** Set when the user archives the goal by hand (post-event recap). */
    archived_at?: string | null;
}

const IS_DEMO = __DEV__ && USE_DEMO_DATA;

function amountBucket(amount: number): string {
    if (amount < 10) return 'under_10';
    if (amount < 50) return '10_49';
    if (amount < 100) return '50_99';
    if (amount < 500) return '100_499';
    return '500_plus';
}

interface GoalRow {
    id: string;
    user_id: string;
    name: string | null;
    emoji: string | null;
    target_amount: number | string | null;
    current_amount: number | string | null;
    created_at: string;
    is_top_goal: boolean | null;
    target_date?: string | null;
    is_shared?: boolean | null;
    invite_code?: string | null;
    currency_code?: string | null;
    retention_after_completion_days?: number | null;
    completed_at?: string | null;
    priority?: string | null;
    kind?: string | null;
    archived_at?: string | null;
}

interface GoalMembershipRow {
    goal_id: string;
    joined_at: string;
}

/**
 * The full goals data layer: fetch, mutations, and realtime backstops.
 *
 * This used to be `useGoals()` itself, which meant every call site got its own
 * copy — five of them concurrently (tab bar, dashboard, goals, chat, audit),
 * each running the same three serialized round trips and opening its own set of
 * realtime channels. It is now instantiated exactly once by `GoalsProvider` and
 * shared through context.
 *
 * `enabled` exists so the fallback instance inside `useGoals()` can sit inert
 * when a provider is present. Hooks cannot be called conditionally, so the
 * fallback is always constructed; this flag stops it doing any work.
 */
function useGoalsStore(enabled: boolean) {
    const [goals, setGoals] = useState<Goal[]>(IS_DEMO ? DEMO_GOALS : []);
    const [loading, setLoading] = useState(!IS_DEMO);
    const [refreshing, setRefreshing] = useState(false);
    // True when the last pass could not read the goals list. Lets the Goals tab
    // say "couldn't load" instead of "No goals yet" to someone who has goals.
    const [loadFailed, setLoadFailed] = useState(false);
    // Single-flight coordination — see fetchGoals below.
    const goalsInFlightRef = useRef<Promise<void> | null>(null);
    // One draft per goal, so a retry after a lost answer repeats the same request.
    const savingKeepersRef = useRef(new Map<string, SavingDraftKeeper>());
    const goalsRerunRef = useRef(false);
    const goalsUserRefreshRef = useRef(false);
    const [currencySymbol, setCurrencySymbol] = useState(IS_DEMO ? '£' : '$');
    const [currencyCode, setCurrencyCode] = useState(IS_DEMO ? 'GBP' : 'USD');
    const [viewerUserId, setViewerUserId] = useState<string | null>(null);
    const [subGoalCounts, setSubGoalCounts] = useState<Record<string, number>>({});

    /**
     * The account this store's data belongs to. `undefined` means "not resolved
     * yet" — distinct from `null`, which means "signed out". Used to detect a
     * genuine account change in the auth listener below.
     */
    const authUserIdRef = useRef<string | null | undefined>(undefined);

    /**
     * Latest goals, readable from callbacks that must not re-create on every
     * fetch (addSavings would otherwise churn its identity and re-render every
     * memoized card). Only used to read the already-resolved priority.
     */
    const goalsRef = useRef<Goal[]>(IS_DEMO ? DEMO_GOALS : []);

    const calculatePercentage = (current: number | null | undefined, target: number | null | undefined): number => {
        const t = Number(target) || 0;
        const c = Number(current) || 0;
        if (t <= 0) return 0;
        return Math.min((c / t) * 100, 100);
    };

    // ... (rest of the code)

    const runFetchGoals = useCallback(async (mode: GoalsFetchMode) => {
        if (!enabled) return; // Inert fallback instance — a provider is supplying the real one.
        if (IS_DEMO) return; // Demo mode — skip all network calls

        // Only a USER pull drives `refreshing` (raised by fetchGoals, cleared
        // when the coalesced chain drains); only the first load drives
        // `loading`. Realtime/event-driven passes are silent — letting them
        // drive the Goals tab's RefreshControl is the same defect that wedged
        // the dashboard's (see hooks/useDashboardData.ts).
        if (mode === 'initial') {
            setLoading(true);
        }

        try {
            // Cached session (no network RTT) — we only need user.id; auth is validated by AuthContext.
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;

            if (!user) {
                setViewerUserId(null);
                authUserIdRef.current = null;
                setGoals([]);
                setLoadFailed(false);
                setLoading(false);
                return;
            }

            setViewerUserId(user.id);
            authUserIdRef.current = user.id;

            // STEP 1: profile + owned goals + contributor memberships (in parallel).
            // Owned-goals query filters out sub-goals via .is('parent_goal_id', null).
            const [
                { data: profile },
                { data: ownedGoals, error: ownedGoalsError },
                { data: contributorRows, error: contributorError },
                priorityPrefs,
            ] = await Promise.all([
                supabase
                    .from('profiles')
                    .select('currency_symbol, currency_code')
                    .eq('id', user.id)
                    .maybeSingle(),
                supabase
                    .from('goals')
                    .select('*')
                    .eq('user_id', user.id)
                    .is('parent_goal_id', null)
                    .order('created_at', { ascending: false }),
                supabase
                    .from('goal_contributors')
                    .select('goal_id, joined_at')
                    .eq('user_id', user.id),
                // Per-viewer priority for SHARED goals. Owned goals answer from
                // goals.priority (already in the `select('*')` above).
                fetchGoalPriorityPrefs(user.id),
            ]);

            // STEP 2: joined-shared goals (goals viewer contributes to but does not own).
            // Also filters out sub-goals via .is('parent_goal_id', null) so a sub-goal
            // that happens to be visible through contributor membership never appears
            // as a sibling of its parent in the top-level list.
            const joinedSharedIds = ((contributorRows as GoalMembershipRow[] | null) || [])
                .map((row) => row.goal_id);

            let joinedSharedGoals: GoalRow[] = [];
            if (joinedSharedIds.length > 0) {
                const { data: sharedRows, error: sharedError } = await supabase
                    .from('goals')
                    .select('*')
                    .in('id', joinedSharedIds)
                    .neq('user_id', user.id)
                    .is('parent_goal_id', null);

                if (sharedError) {
                    console.error('Error fetching joined shared goals:', sharedError);
                } else {
                    joinedSharedGoals = (sharedRows as GoalRow[] | null) || [];
                }
            }

            const goalsError = ownedGoalsError;
            const visibleGoals: GoalRow[] = [
                ...((ownedGoals as GoalRow[] | null) || []),
                ...joinedSharedGoals,
            ];

            if (profile?.currency_symbol) {
                setCurrencySymbol(profile.currency_symbol);
            }
            if (profile?.currency_code) {
                setCurrencyCode(profile.currency_code);
            }

            if (goalsError) {
                console.error('Error fetching goals:', goalsError);
                setLoadFailed(true);
                setLoading(false);
                return;
            }

            if (contributorError) {
                console.error('Error fetching goal memberships:', contributorError);
            }

            const membershipByGoalId = new Map(
                ((contributorRows as GoalMembershipRow[] | null) || []).map((row) => [row.goal_id, row.joined_at])
            );

            const allGoals = (visibleGoals || [])
                .slice()
                .sort((a, b) => {
                    const aSortDate = a.user_id === user.id
                        ? a.created_at
                        : membershipByGoalId.get(a.id) || a.created_at;
                    const bSortDate = b.user_id === user.id
                        ? b.created_at
                        : membershipByGoalId.get(b.id) || b.created_at;

                    return new Date(bSortDate).getTime() - new Date(aSortDate).getTime();
                });

            const goalsWithPercentage: Goal[] = allGoals.map(goal => ({
                id: goal.id,
                user_id: goal.user_id,
                name: goal.name || 'Untitled Goal',
                emoji: goal.emoji || '🎯',
                target_amount: Number(goal.target_amount) || 0,
                current_amount: Number(goal.current_amount) || 0,
                created_at: goal.created_at,
                percentage: calculatePercentage(
                    Number(goal.current_amount) || 0,
                    Number(goal.target_amount) || 0
                ),
                is_top_goal: goal.is_top_goal || false,
                target_date: goal.target_date || null,
                is_shared: goal.is_shared || false,
                invite_code: goal.invite_code || null,
                currency_code: goal.currency_code || null,
                // Retention (auto-archive after completion). NULL = forever; default 30 server-side.
                retention_after_completion_days:
                    goal.retention_after_completion_days === undefined
                        ? undefined
                        : (goal.retention_after_completion_days as RetentionDays),
                completed_at: goal.completed_at ?? null,
                // Resolved for THIS viewer — shared goals prefer their pref row.
                priority: resolveGoalPriority(
                    { id: goal.id, priority: goal.priority, is_shared: goal.is_shared },
                    priorityPrefs,
                ),
                kind: coerceGoalKind(goal.kind),
                archived_at: goal.archived_at ?? null,
            }))
            // Archived goals (an event the user wrapped up after the day) stay
            // in the database with their history but leave the list. Filtered
            // client-side rather than with `.is('archived_at', null)` so a
            // pre-migration database — where the column doesn't exist yet —
            // still returns the user's goals instead of erroring.
            .filter((goal) => !goal.archived_at);

            // High → Medium → Low, then the recency order established above.
            // Array#sort is stable, so this groups without reshuffling bands.
            setGoals(sortGoalsByPriority(goalsWithPercentage));
            setLoadFailed(false);

            // STEP 3: sub-goal counts per parent (single follow-up query).
            // Small N, no need for a view/computed column.
            const parentIds = goalsWithPercentage.map((g) => g.id);
            const nextCounts: Record<string, number> = {};
            if (parentIds.length > 0) {
                const { data: subRows, error: subCountError } = await supabase
                    .from('goals')
                    .select('parent_goal_id')
                    .in('parent_goal_id', parentIds);

                if (subCountError) {
                    console.error('Error fetching sub-goal counts:', subCountError);
                } else {
                    (subRows ?? []).forEach((r: { parent_goal_id: string | null }) => {
                        if (r.parent_goal_id) {
                            nextCounts[r.parent_goal_id] = (nextCounts[r.parent_goal_id] ?? 0) + 1;
                        }
                    });
                }
            }
            setSubGoalCounts(nextCounts);
        } catch (error) {
            console.error('Error fetching goals:', error);
            setLoadFailed(true);
        } finally {
            setLoading(false);
        }
    }, [enabled]);

    /**
     * Serialised entry point for every goals refetch — mirrors
     * hooks/useDashboardData.ts. At most one pass in flight (overlapping
     * callers join it), one queued follow-up, and the user's spinner raised and
     * lowered exactly once for the whole chain.
     */
    const fetchGoals = useCallback((mode: GoalsFetchMode = 'background'): Promise<void> => {
        if (!enabled || IS_DEMO) return Promise.resolve();

        if (mode === 'refresh' && !goalsUserRefreshRef.current) {
            goalsUserRefreshRef.current = true;
            setRefreshing(true);
        }

        if (goalsInFlightRef.current) {
            goalsRerunRef.current = true;
            return goalsInFlightRef.current;
        }

        const chain = (async () => {
            await runFetchGoals(mode);
            for (let extra = 0; extra < 2; extra += 1) {
                if (!goalsRerunRef.current) break;
                goalsRerunRef.current = false;
                await runFetchGoals('background');
            }
            goalsRerunRef.current = false;
        })().finally(() => {
            goalsInFlightRef.current = null;
            if (goalsUserRefreshRef.current) {
                goalsUserRefreshRef.current = false;
                setRefreshing(false);
            }
        });

        goalsInFlightRef.current = chain;
        return chain;
    }, [enabled, runFetchGoals]);

    const addSavings = useCallback(async (goalId: string, amount: number): Promise<boolean> => {
        const alertFailure = (message = 'Please try again.'): false => {
            Alert.alert(translateUiString('Could not add savings'), translateUiString(message));
            return false;
        };

        // Free Pro (the 14-day pilot): a contribution is new work. Refuse it before it moves a
        // balance whose ledger row the server would refuse (the sheet that collects the amount
        // already asked for access; this only catches a state that changed under it).
        const refusal = accessRefusalSource('coreWrite');
        if (refusal) return alertFailure(refusal);

        try {
            const user = await getSessionUser();
            if (!user) return alertFailure('Please sign in again.');
            if (!goalId || !Number.isFinite(amount) || amount <= 0) {
                return alertFailure('Please enter a valid amount.');
            }

            // A personal goal is recorded by lib/goalSaving, the one place that does it for
            // every entry point (request id, balance guard, FX, after-effects). Shared goals
            // keep the flow below, unchanged.
            const { data: kind } = await supabase
                .from('goals')
                .select('id, user_id, is_shared')
                .eq('id', goalId)
                .maybeSingle();
            if (kind && !kind.is_shared && kind.user_id === user.id) {
                let keeper = savingKeepersRef.current.get(goalId);
                if (!keeper) {
                    keeper = createSavingDraftKeeper();
                    savingKeepersRef.current.set(goalId, keeper);
                }
                const res = await recordPersonalGoalSaving({
                    goalId,
                    amount,
                    keeper,
                    analytics: { source: 'quick_add', priority: goalsRef.current.find((g) => g.id === goalId)?.priority },
                });
                if (res.status !== 'ok') return alertFailure(res.message);
                await fetchGoals('background');
                return true;
            }

            const [{ data: goal, error: fetchError }, { data: profile, error: profileError }] = await Promise.all([
                supabase
                    .from('goals')
                    .select('id, user_id, current_amount, target_amount, name, emoji, is_shared, currency_code')
                    .eq('id', goalId)
                    .maybeSingle(),
                supabase
                    .from('profiles')
                    .select('currency_code')
                    .eq('id', user.id)
                    .maybeSingle(),
            ]);

            if (fetchError || !goal) {
                console.error('Error fetching goal:', fetchError);
                return alertFailure('Could not find that goal.');
            }
            if (profileError) {
                console.error('Error fetching profile currency:', profileError);
                return alertFailure();
            }

            const sourceCurrency = ((profile?.currency_code || currencyCode || 'GBP') as CurrencyCode);
            const goalCurrency = ((goal.currency_code || sourceCurrency) as CurrencyCode);
            const goalName = goal.name || 'Goal';
            const currentAmount = Number(goal.current_amount || 0);
            const targetAmount = Number(goal.target_amount || 0);
            let goalAmount = Math.round(amount * 100) / 100;
            let exchangeRate = 1;

            // M2: convert entry→goal currency whenever they differ, shared OR
            // personal. Personal goals whose currency_code differs from the
            // (later-changed) profile currency previously added the raw typed
            // number straight onto current_amount — silently mixing currencies.
            if (sourceCurrency !== goalCurrency) {
                const converted = await convertAmount(amount, sourceCurrency, goalCurrency);
                if (!converted) {
                    return alertFailure(`We couldn't fetch the ${sourceCurrency} → ${goalCurrency} exchange rate. Try again in a moment.`);
                }
                goalAmount = converted.converted;
                exchangeRate = converted.rate;
            }

            if (goalAmount <= 0) {
                return alertFailure('After conversion the contribution rounded to zero. Try a larger amount.');
            }

            let newTotal = currentAmount + goalAmount;

            if (goal.is_shared) {
                const { data, error: rpcError } = await supabase.rpc('add_shared_goal_contribution', {
                    p_goal_id: goal.id,
                    p_amount: goalAmount,
                    p_note: null,
                    p_source_amount: amount,
                    p_source_currency: sourceCurrency,
                    p_exchange_rate: exchangeRate,
                });

                if (rpcError || !data?.success) {
                    console.error('Error adding shared goal contribution:', rpcError || data);
                    return alertFailure(data?.message || 'Could not add contribution.');
                }

                newTotal = Number(data?.new_total) || newTotal;
            } else {
                return alertFailure('You do not have access to add savings to that goal.');
            }

            // M1: move the REAL spendable wallet. The mirror transactions row
            // below is audit-only (category 'Goal' → excluded from spend), so it
            // never moves manual_wallet_balance on its own — pot transfers debit
            // the wallet directly and goals must too, or the money is counted in
            // both the wallet and the goal. Debit the SOURCE amount the user
            // typed (their profile currency), via the atomic delta RPC.
            // NON-FATAL (bug-164): the contribution RPC is the source of truth;
            // a failed debit logs + warns but never retries the whole action.
            // Order: contribution RPC → wallet adjust → mirror insert.
            const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                p_user_id: user.id,
                p_delta: -Math.abs(amount),
            });
            if (walletError) {
                console.error('Error debiting wallet after goal save (contribution already saved):', walletError);
            }

            const { error: transactionError } = await supabase
                .from('transactions')
                .insert({
                    user_id: user.id,
                    amount: -Math.abs(amount),
                    type: 'expense',
                    merchant: goal.is_shared ? `Contributed to ${goalName}` : `Saved to ${goalName}`,
                    category: 'Goal',
                    created_at: new Date().toISOString(),
                    ...currencyCodeField(sourceCurrency),
                });

            if (transactionError) {
                // NON-FATAL: the contribution RPC has already committed (row +
                // current_amount). Reporting failure here invites a retry that
                // would double-count the contribution — same rule as saveToGoal
                // (useGoalWithdrawals). The wallet mirror is best-effort.
                console.error('Error creating goal transaction (contribution already saved):', transactionError);
            }

            if (transactionError || walletError) {
                Alert.alert(
                    translateUiString('Saved to goal'),
                    translateUiString('The money was added to your goal, but the wallet entry could not be logged.'),
                );
            }

            const wasIncomplete = currentAmount < targetAmount;
            if (wasIncomplete && targetAmount > 0 && newTotal >= targetAmount) {
                scheduleGoalReachedNotification(
                    goalName,
                    goal.emoji || '🎯',
                    goalId,
                ).catch(() => {});
            }

            Analytics.goalSavingsAdded({
                is_shared: !!goal.is_shared,
                source: 'quick_add',
                amount_bucket: amountBucket(amount),
                // Already resolved for this viewer by fetchGoals.
                priority: goalsRef.current.find((g) => g.id === goalId)?.priority,
            });

            // The home ring and balance move from this; realtime alone is not guaranteed.
            emitDashboardInvalidate('goal-savings');
            await fetchGoals('background');
            return true;
        } catch (error) {
            console.error('Error adding savings:', error);
            return alertFailure();
        }
    }, [currencyCode, fetchGoals]);

    const deleteGoal = useCallback(async (goalId: string): Promise<boolean> => {
        try {
            const user = await getSessionUser();
            if (!user) return false;

            const { error } = await supabase
                .from('goals')
                .delete()
                .eq('id', goalId)
                .eq('user_id', user.id);

            if (error) {
                console.error('Error deleting goal:', error);
                return false;
            }

            // The DB cascade (goal_chat_messages_goal_id_fkey ON DELETE CASCADE)
            // already removes the group chat + contributors + invites + journals.
            // Broadcast so EVERY useGoals instance refetches — most importantly the
            // Chat tab's, which lists shared-goal group chats. Without this the
            // deleted goal's chat lingers in the chat list until app restart,
            // because the realtime `goals` channel filters on user_id and Postgres
            // DELETE events don't carry user_id (no REPLICA IDENTITY FULL).
            emitGoalsChanged({ reason: 'deleted', goalId });
            // A deleted target stops holding money out of today's figure.
            emitDashboardInvalidate('goal-deleted');

            await fetchGoals('background');
            return true;
        } catch (error) {
            console.error('Error deleting goal:', error);
            return false;
        }
    }, [fetchGoals]);

    const setTopGoal = useCallback(async (goalId: string): Promise<boolean> => {
        try {
            const user = await getSessionUser();
            if (!user) return false;

            // First, reset all goals to not be top goal
            const { error: resetError } = await supabase
                .from('goals')
                .update({ is_top_goal: false })
                .eq('user_id', user.id);

            if (resetError) {
                console.error('Error resetting top goal:', resetError);
                return false;
            }

            // Then set the selected goal as top goal
            const { error } = await supabase
                .from('goals')
                .update({ is_top_goal: true })
                .eq('id', goalId)
                .eq('user_id', user.id);

            if (error) {
                console.error('Error setting top goal:', error);
                await fetchGoals('background');
                return false;
            }

            await fetchGoals('background');
            return true;
        } catch (error) {
            console.error('Error setting top goal:', error);
            return false;
        }
    }, [fetchGoals]);

    useEffect(() => { goalsRef.current = goals; }, [goals]);

    useEffect(() => {
        fetchGoals('initial');
    }, [fetchGoals]);

    // This store is provided from the root and therefore does NOT unmount on
    // sign-out — unlike the old per-screen instances, whose state died with the
    // screen. Without this listener the next account would be shown (and could
    // contribute to) the previous account's goals, and a launch that started
    // logged out would never load goals at all once the user signed in.
    useEffect(() => {
        if (!enabled || IS_DEMO) return;

        const { data } = supabase.auth.onAuthStateChange((_event, session) => {
            const nextUserId = session?.user?.id ?? null;
            const prevUserId = authUserIdRef.current;
            authUserIdRef.current = nextUserId;

            // Not resolved yet — the mount fetch above is already handling it.
            if (prevUserId === undefined) return;
            if (prevUserId === nextUserId) return;

            // Account actually changed (or signed out): drop the previous
            // account's data immediately rather than leaving it on screen until
            // some incidental refetch replaces it. Clearing viewerUserId also
            // tears down that account's realtime channels.
            setGoals(IS_DEMO ? DEMO_GOALS : []);
            setSubGoalCounts({});
            setViewerUserId(null);

            if (nextUserId) void fetchGoals('initial');
        });

        return () => { data.subscription.unsubscribe(); };
    }, [enabled, fetchGoals]);

    // Listen for goal-change events (e.g. created from the modal "new goal" screen,
    // where useFocusEffect on the parent may not re-fire on dismiss).
    useEffect(() => {
        if (IS_DEMO || !enabled) return;
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, () => {
            fetchGoals('background');
        });
        return () => sub.remove();
    }, [fetchGoals, enabled]);

    // Realtime backstop: refetch whenever owned goals or shared-goal memberships change.
    // Debounced so a single user action that touches multiple tables (e.g. a
    // shared-goal join inserts into goals + goal_contributors + goal_contributions
    // in one transaction) coalesces into one refetch.
    const goalsRefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleGoalsRefetch = useCallback(() => {
        if (goalsRefetchTimerRef.current) clearTimeout(goalsRefetchTimerRef.current);
        goalsRefetchTimerRef.current = setTimeout(() => {
            goalsRefetchTimerRef.current = null;
            fetchGoals('background');
        }, 400);
    }, [fetchGoals]);

    useEffect(() => {
        if (IS_DEMO || !viewerUserId) return;

        const goalsChannel = supabase
            .channel(`goals-${viewerUserId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goals', filter: `user_id=eq.${viewerUserId}` },
                scheduleGoalsRefetch,
            )
            .subscribe();

        const membershipsChannel = supabase
            .channel(`goal-memberships-${viewerUserId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_contributors', filter: `user_id=eq.${viewerUserId}` },
                scheduleGoalsRefetch,
            )
            .subscribe();

        return () => {
            if (goalsRefetchTimerRef.current) {
                clearTimeout(goalsRefetchTimerRef.current);
                goalsRefetchTimerRef.current = null;
            }
            supabase.removeChannel(goalsChannel);
            supabase.removeChannel(membershipsChannel);
        };
    }, [scheduleGoalsRefetch, viewerUserId]);

    // For shared goals you joined but do not own, other members update the
    // creator's goal row, so listen to per-goal contribution activity as well.
    //
    // FIX (push-notif-batch U2): `goals` is a fresh array reference on every
    // fetchGoals() call (every dashboard focus, since GoalsProvider is mounted
    // at root), which used to tear down and reopen N websocket channels on
    // every refetch even when the actual set of joined shared goals hadn't
    // changed. Mirrors the sorted-id-string-key pattern already used by
    // useUnreadChatGroupCount's channel effect (hooks/useUnreadChatGroupCount.ts)
    // — the effect below depends only on that string, so channels only
    // resubscribe when the SET of ids actually changes.
    const joinedSharedGoalIdsKey = goals
        .filter((goal) => goal.is_shared && goal.user_id !== viewerUserId)
        .map((goal) => goal.id)
        .sort()
        .join(',');

    useEffect(() => {
        if (IS_DEMO || !viewerUserId) return;
        if (!joinedSharedGoalIdsKey) return;

        const joinedSharedGoalIds = joinedSharedGoalIdsKey.split(',');

        const contributionChannels = joinedSharedGoalIds.map((goalId) => (
            supabase
                .channel(`goal-contributions-${viewerUserId}-${goalId}`)
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'goal_contributions', filter: `goal_id=eq.${goalId}` },
                    scheduleGoalsRefetch,
                )
                .subscribe()
        ));

        return () => {
            contributionChannels.forEach((channel) => {
                supabase.removeChannel(channel);
            });
        };
        // NB: intentionally keyed on the sorted id-set STRING, not `goals`, so
        // refetches with an unchanged shared-goal set don't tear down/reopen
        // these channels (see comment above). The rule is satisfied as written
        // now that fetchGoals is stable, so no disable directive is needed.
    }, [scheduleGoalsRefetch, joinedSharedGoalIdsKey, viewerUserId]);

    /** User-visible pull-to-refresh on the Goals tab — owns the spinner. */
    const refetch = useCallback(() => fetchGoals('refresh'), [fetchGoals]);

    return useMemo(
        () => ({ goals, loading, refreshing, loadFailed, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal, subGoalCounts }),
        [goals, loading, refreshing, loadFailed, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal, subGoalCounts],
    );
}

export type GoalsApi = ReturnType<typeof useGoalsStore>;

const GoalsContext = createContext<GoalsApi | null>(null);

/**
 * Owns the single shared goals instance. Mount once, above anything that reads
 * goals — the tab bar's unread-chat badge reads them at app start, so by the
 * time the user taps the Goals tab the list is already loaded and the tap
 * paints immediately instead of starting a fresh three-round-trip chain.
 */
export function GoalsProvider({ children }: { children: React.ReactNode }) {
    const value = useGoalsStore(true);
    return <GoalsContext.Provider value={value}>{children}</GoalsContext.Provider>;
}

/**
 * Reads the shared goals instance.
 *
 * Falls back to a private instance when no provider is mounted, so components
 * rendered in isolation (unit tests, storybook-style harnesses) keep working
 * exactly as they did before. In the app the provider is always present, so the
 * fallback stays inert and costs nothing.
 */
/**
 * Who asked for a goals refetch — decides which spinner (if any) it may drive.
 * 'initial' owns `loading`, 'refresh' owns `refreshing` (the Goals tab's
 * RefreshControl), 'background' owns nothing and stays invisible.
 */
type GoalsFetchMode = 'initial' | 'refresh' | 'background';

export function useGoals(): GoalsApi {
    const shared = useContext(GoalsContext);
    const fallback = useGoalsStore(shared === null);
    return shared ?? fallback;
}

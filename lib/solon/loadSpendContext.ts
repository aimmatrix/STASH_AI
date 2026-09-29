import { supabase } from '../supabase';
import { isCountableSpend, isForeignLinkedTxn } from '../transactionFilters';
import { getManualWalletBalance } from '../wallet';
import { deriveSafeToSpend } from '../safeToSpend';
import { loadGoalReserveInputs } from '../goalReserveLoader';
import { getPayCycle, type PaydayProfile } from '../../utils/payCycle';
import type { NearbyEvent, OutflowTxnLike } from './impulseRules';
import { computeEventPace } from '../goalDeadlines';
import { isForeignGoalCurrency } from '../goalReserve';
import { isMissingEventColumn } from '../goalEvents';
import { fetchGoalPriorityPrefs } from '../goals';
import { resolveGoalPriority } from '../goalPriority';
import { loadActiveRunwayState } from '../runwayStore';
import type { RunwayState } from '../runway';

export interface SolonSpendContext {
    safeToSpendToday: number;
    recentOutflows: OutflowTxnLike[];
    /** Profile currency — lets callers exclude foreign-currency rows and format pushes. */
    homeCurrency: string | null;
    /**
     * The user's active lump-sum runway, or null.
     *
     * When one exists it is the number that actually constrains the day — a
     * student making £120 last 11 days has £8.40, whatever the budget-derived
     * safe-to-spend says. evaluatePreSpendRules weighs the purchase against the
     * TIGHTER of the two so Solon can never wave through a purchase that blows
     * the runway.
     */
    runway: RunwayState | null;
    /**
     * The soonest HIGH-priority event that still needs money, or null.
     *
     * evaluatePreSpendRules weighs a purchase against this: an event is a fixed
     * date with a fixed bill, so "this is two weeks of Reading Fest" is often
     * the truest thing that can be said about a tap, even when today's
     * safe-to-spend is comfortable.
     */
    nearestHighEvent: NearbyEvent | null;
}

type ProfileRow = PaydayProfile & {
    monthly_budget?: number | null;
    monthly_income?: number | null;
    stretch_horizon_days?: number | null;
    currency_code?: string | null;
};

/**
 * Fetches profile, wallet, locked funds, and recent spending to mirror
 * dashboard safe-to-spend for Solon pre-check / reactive rules.
 */
export async function loadSolonSpendContext(userId: string): Promise<SolonSpendContext | null> {
    const now = new Date();

    const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select(
            'monthly_income, monthly_budget, next_payday, pay_day, working_days_only, pay_frequency, stretch_horizon_days, currency_code',
        )
        .eq('id', userId)
        .single();

    if (profileErr || !profile) {
        console.warn('[solon] loadSolonSpendContext profile failed', profileErr?.message ?? '');
        return null;
    }

    const p = profile as ProfileRow;
    const payCycle = getPayCycle(p, now);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const transactionStart = new Date(
        Math.min(startOfMonth.getTime(), payCycle.cycleStart.getTime()),
    ).toISOString();

    const [{ data: potsData }, { data: transactions }, walletBalance, { data: activeSubsRows }] =
        await Promise.all([
            supabase.from('pots').select('amount_locked').eq('user_id', userId).neq('goal_type', 'debt_payoff'),
            supabase
                .from('transactions')
                // currency_code + bank_account_id let deriveSafeToSpend drop
                // foreign-currency linked-account spend (see homeCurrency).
                .select('amount, category, created_at, currency_code, bank_account_id')
                .eq('user_id', userId)
                .gte('created_at', transactionStart)
                .order('created_at', { ascending: false }),
            getManualWalletBalance(userId),
            // Active subscriptions feed deriveSafeToSpend's upcoming-bill
            // reserve — same fetch as the dashboard so Solon's rules fire on
            // the same reserved figure the user sees.
            supabase
                .from('subscriptions')
                .select('amount, cycle, billing_day, next_billing_date, is_active, is_sample, currency_code, is_bnpl, bnpl_installment_count, bnpl_installments_paid')
                .eq('user_id', userId)
                .eq('is_active', true),
        ]);

    const totalLocked =
        potsData?.reduce((sum, pot) => sum + Number(pot.amount_locked || 0), 0) || 0;

    const all = transactions || [];

    // Daily safe-to-spend — THE single source of truth (lib/safeToSpend.ts),
    // identical to the dashboard and the Atlas context builders so Solon's
    // pre-check / reactive rules never disagree with what the user sees.
    const goalReserveInputs = await loadGoalReserveInputs(userId);
    const safeToSpendToday = deriveSafeToSpend({
        profile: p,
        transactions: all,
        totalLocked,
        walletBalance,
        now,
        homeCurrency: p.currency_code,
        subscriptions: activeSubsRows ?? [],
        // Priority-weighted target reservation — the same goals and
        // priorities the dashboard reserves for (lib/goalReserveLoader.ts),
        // so this surface can never quote a different daily figure.
        goals: goalReserveInputs.goals,
        goalPriorityPrefs: goalReserveInputs.prefs,
        reserveForTargets: goalReserveInputs.reserveForTargets,
    }).safeToSpend;

    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    // isCountableSpend excludes internal transfers AND manual balance
    // Adjustment rows, so a reconciliation never shows up as an "outflow".
    // Foreign-currency linked rows are excluded for the same reason
    // deriveSafeToSpend drops them: a €50 charge is NOT £50, and velocity/
    // amount rules compare these against a home-currency safe-to-spend.
    const recentOutflows: OutflowTxnLike[] = all
        .filter(t =>
            isCountableSpend({ amount: t.amount, category: t.category })
            && !isForeignLinkedTxn(t, p.currency_code)
            && new Date(t.created_at as string) >= weekAgo,
        )
        .map(t => ({
            createdAt: new Date(t.created_at as string),
            category: (t.category as string) ?? 'Other',
            amount: Number(t.amount),
        }));

    // Do not quote an unreserved fallback when the active plan cannot be read.
    let runway;
    try { runway = await loadActiveRunwayState(userId, true); } catch { return null; }
    const nearestHighEvent = await loadNearestHighEvent(userId, now, p.currency_code);

    return {
        safeToSpendToday: runway?.todaySafeToSpend ?? safeToSpendToday,
        recentOutflows,
        homeCurrency: p.currency_code ?? null,
        runway,
        nearestHighEvent,
    };
}

/**
 * The soonest upcoming HIGH-priority DATED goal that still needs money.
 *
 * No longer filtered to `kind = 'event'`. The rule this feeds exists because a
 * fixed date with a fixed bill attached can't be rescheduled around a purchase —
 * and that is true of any goal with a target_date, not only the ones that
 * happened to be created through the old event form. Filtering on `kind` meant
 * an identical HIGH-priority goal due the same week was invisible to the
 * impulse check purely because of which door the user walked through.
 *
 * Best-effort throughout: any failure (including a database that predates the
 * events migration) returns null, which simply switches the rule off rather
 * than blocking the pre-check the user is waiting on.
 */
export async function loadNearestHighEvent(
    userId: string,
    now: Date,
    homeCurrency: string | null | undefined,
): Promise<NearbyEvent | null> {
    try {
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const pad = (n: number) => String(n).padStart(2, '0');
        const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

        const { data, error } = await supabase
            .from('goals')
            .select('id, name, target_amount, current_amount, target_date, currency_code, is_shared, priority, kind, archived_at')
            // NO `.eq('user_id', ...)`: the goals SELECT RLS policy returns owned
            // AND joined-shared rows, and an owner filter hides a shared HIGH
            // event the user is funding from the impulse check (same rule as
            // lib/goalReserveLoader.ts). Sub-goals never count on their own.
            .is('parent_goal_id', null)
            .is('archived_at', null)
            .gte('target_date', todayStr)
            .order('target_date', { ascending: true })
            // Widened from 5: dropping the kind filter means dated goals of every
            // priority now share this window, so a HIGH one can sit further down
            // the date-ordered page than it used to.
            .limit(12);

        // Pre-migration DB (or any other failure): no dated goals, no rule.
        if (error || !data?.length) {
            if (error && !isMissingEventColumn(error)) {
                console.warn('[solon] nearest event lookup failed', error.message);
            }
            return null;
        }

        // Shared events read the viewer's own priority pref, same as everywhere.
        const prefs = await fetchGoalPriorityPrefs(userId);

        for (const row of data as any[]) {
            if (resolveGoalPriority(row, prefs) !== 'high') continue;
            // Joined-shared goals can be in another currency; the impulse check
            // compares against a home-currency figure, so skip them (a goal with
            // no currency_code counts as home — same rule as the reserve).
            if (isForeignGoalCurrency(row.currency_code, homeCurrency)) continue;
            const pace = computeEventPace({
                target_amount: Number(row.target_amount) || 0,
                current_amount: Number(row.current_amount) || 0,
                target_date: row.target_date,
                currency_code: row.currency_code,
            }, now);
            if (pace.funded || pace.passed) continue;
            return {
                name: row.name ?? 'your goal',
                daysAway: pace.daysLeft,
                // Inside the final week there is no weekly figure — the whole
                // remaining amount is what's owed, so that's the yardstick.
                perWeek: pace.showWeekly ? pace.perWeek : pace.remaining,
                remaining: pace.remaining,
            };
        }
        return null;
    } catch (e) {
        console.warn('[solon] nearest event lookup threw', e);
        return null;
    }
}

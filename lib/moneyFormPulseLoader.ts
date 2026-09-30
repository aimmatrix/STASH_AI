// lib/moneyFormPulseLoader.ts — IO loader for the Money Profile screen's
// "Today" pulse and "Your goals" momentum cards. The fetch pattern here is a
// close analog of lib/solon/loadSpendContext.ts (both fetch through
// lib/safeToSpendInputs.ts, the shared deriveSafeToSpend input loader), except
// it returns the raw todaySpending/dailyAllowance/currencyCode instead of the
// collapsed safeToSpend figure — those raw numbers are what
// lib/moneyFormPulse.ts's computeDayPulse() needs.

import { supabase } from './supabase';
import { computeSafeToSpend, loadSafeToSpendInputs, type LoadedSafeToSpendInputs } from './safeToSpendInputs';
import { loadHeroFigure } from './heroFigureLoader';
import { goalHoldToday } from './heroGoalHold';
import type { GoalPriority } from './goalPriority';
import type { ReservableGoal } from './goalReserve';
import type { Goal } from './goals';

export interface DayPulseInputsResult {
    /** Today's discretionary spend against `dailyAllowance`: the Runway's own
     *  figure when one is active, else the engine's. */
    todaySpending: number;
    /** The daily allowance the HERO shows (lib/heroFigure.ts precedence: an
     *  active Runway outranks the budget engine). For a budget user it is the
     *  allowance AFTER the priority-weighted target reservation. */
    dailyAllowance: number;
    /** Where dailyAllowance came from. A failed Runway read returns null from the
     *  loader instead (unavailable beats a budget figure a Runway user would not
     *  recognise). */
    source: 'runway' | 'budget';
    /** The ENGINE's own allowance (equals dailyAllowance unless a Runway shows). */
    engineDailyAllowance: number;
    /** The STABLE per-day pace goals hold (appliedTotal ÷ cycle days); does not
     *  move as the cycle burns down. Not what today loses — see goalHoldToday. */
    goalReservePerDay: number;
    /**
     * False when the user opted out of reserving for targets (sts_reserve_basis).
     * Nothing is held back then (goalReservePerDay is 0), so no surface may claim
     * a reservation.
     */
    reserveForTargets: boolean;
    /** What existing goals take off TODAY's figure, per day (engine
     *  `goalHoldToday`, else allowanceBeforeGoalHold − dailyAllowance). */
    goalHoldToday: number;
    /** The allowance with NO goal hold at all (engine `allowanceBeforeGoalHold`)
     *  — what the create-target flow judges a new target against. */
    allowanceBeforeGoalHold: number;
    /** = goalHoldToday: what existing targets already take off today's figure
     *  per day, so the create-target flow judges a second ambitious target
     *  against what is left (lib/targetReserveNotice.ts). */
    existingHoldPerDay: number;
    /** Budget-mode pay cycle for the new target's own cycle hold; null in stretch. */
    cycle: { cycleStart: Date; nextPayday: Date; daysRemaining: number } | null;
    /** profile.currency_code — the home currency used to score/label goals. */
    currencyCode: string | null;
    /** The engine inputs + clock behind this result, so the create-target flow can
     *  re-run the REAL engine with the prospective goal added
     *  (previewDailyAllowanceWithGoal) instead of re-deriving it in closed form. */
    engine: { inputs: LoadedSafeToSpendInputs; now: Date };
}

/**
 * Fetches the inputs for the Money Profile "Today" card's day-score — the same
 * figures the dashboard's safe-to-spend ring uses (lib/safeToSpend.ts), so the
 * Today card never disagrees with the ring. The inputs come from the shared
 * loader (lib/safeToSpendInputs.ts): full transaction columns (excluded rows,
 * card repayments, charge-day smoothing), subscriptions, goals AND the
 * liquid-cash cap (audit 2026-09-29 B1/B2). The allowance follows the hero's
 * precedence (lib/heroFigure.ts): an active Runway wins, and a failed Runway read
 * yields null. goals/new.tsx builds its "we're holding back X/day" notice from
 * this, so it inherits both.
 */
export async function loadDayPulseInputs(userId: string): Promise<DayPulseInputsResult | null> {
    const now = new Date();

    let inputs: LoadedSafeToSpendInputs;
    try {
        inputs = await loadSafeToSpendInputs(supabase, userId, { now });
    } catch (e) {
        // Fail closed like the dashboard: no figure beats a wrong one.
        console.warn('[moneyFormPulseLoader] loadDayPulseInputs inputs failed', e instanceof Error ? e.message : '');
        return null;
    }

    const result = computeSafeToSpend(inputs, now);
    const { figure, runway } = await loadHeroFigure(userId, {
        safeToSpend: result.safeToSpend,
        dailyAllowance: result.dailyAllowance,
        monthlyBudget: result.monthlyBudget,
        payCycleDaysRemaining: result.payCycle.daysRemaining,
        projectedTomorrowAllowance: result.projectedTomorrowAllowance,
    });
    // Runway read failed: the hero says "unavailable", so there is no figure.
    if (figure.source === 'unavailable') return null;

    const holdToday = goalHoldToday(result);
    return {
        todaySpending: runway ? runway.everydaySpentToday : result.todaySpending,
        dailyAllowance: figure.dailyAllowance,
        source: figure.source === 'runway' ? 'runway' : 'budget',
        engineDailyAllowance: result.dailyAllowance,
        goalReservePerDay: result.goalReservePerDay,
        // Nothing is held back for an opted-out user (sts_reserve_basis = false).
        reserveForTargets: inputs.reserveForTargets !== false,
        goalHoldToday: holdToday,
        allowanceBeforeGoalHold: result.allowanceBeforeGoalHold,
        existingHoldPerDay: holdToday,
        cycle: result.isStretchMode
            ? null
            : {
                cycleStart: result.payCycle.cycleStart,
                nextPayday: result.payCycle.nextPayday,
                daysRemaining: result.payCycle.daysRemaining,
            },
        currencyCode: inputs.homeCurrency ?? null,
        engine: { inputs, now },
    };
}

/**
 * The daily allowance the REAL engine will show once `goal` exists: the loaded
 * inputs plus the prospective goal (same clock, same everything else). The
 * create-target notice promises this exact number, so the promise equals the
 * post-creation headline — the closed-form estimate it replaces disagreed with
 * the ring whenever the cap or the cash limit bound (audit 2026-09-29).
 *
 * Own goals carry their priority on the row; a SHARED goal's priority is a
 * per-viewer pref, so it is also put in the prefs map.
 */
export function previewDailyAllowanceWithGoal(
    pulse: Pick<DayPulseInputsResult, 'engine'>,
    goal: ReservableGoal,
    priority: GoalPriority,
): number {
    const { inputs, now } = pulse.engine;
    const raw = inputs.goalPriorityPrefs;
    const prefs = raw instanceof Map
        ? new Map(raw).set(goal.id, priority)
        : { ...(raw ?? {}), [goal.id]: priority };
    const after = computeSafeToSpend({
        ...inputs,
        goals: [...(inputs.goals ?? []), { ...goal, priority }],
        goalPriorityPrefs: prefs,
    }, now);
    return after.dailyAllowance;
}

/**
 * Shape returned by loadGoalsForMomentum() — mirrors lib/moneyFormPulse.ts's
 * internal (unexported) MomentumGoal alias exactly, since that file is
 * frozen/already-tested and not touched here.
 */
export type MomentumGoalRow = Pick<
    Goal,
    'name' | 'emoji' | 'target_amount' | 'current_amount' | 'is_top_goal' | 'completed_at' | 'currency_code'
>;

/**
 * Active goals for the "Your goals" momentum card. Deliberately has NO
 * `.eq('user_id', ...)` filter — the goals_select RLS policy already returns
 * owned AND shared goals, and filtering client-side by user_id would wrongly
 * drop goals the user was invited into (known repo gotcha — see
 * project_goal_queries_shared_membership memory).
 */
export async function loadGoalsForMomentum(): Promise<MomentumGoalRow[]> {
    const { data, error } = await supabase
        .from('goals')
        .select('name, emoji, target_amount, current_amount, is_top_goal, completed_at, currency_code');

    if (error || !data) return [];
    return data as MomentumGoalRow[];
}

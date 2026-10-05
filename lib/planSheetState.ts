// lib/planSheetState.ts
//
// A fresh, self-contained read of "where do plans stand right now" for the surfaces
// that open from ANYWHERE (the plan sheet, the comeback sheet, the logged-expense
// toast): none of them can lean on the dashboard's state, because each opens from the
// Why-this-number sheet, a hero line, Atlas or a toast, on whatever screen is up.
//
// It goes through the shared guarded loader (loadSafeToSpendInputs + computeSafeToSpend:
// the same inputs and the same engine as the hero, Atlas and the export) and then
// buildPlanState, so a figure a sheet prints is the figure the hero shows. It never
// names the engine entry point (the guard in __tests__/safeToSpendInputsGuard.test.ts
// allows only the dashboard hook and the shared loader to).
//
// ONE `now` is taken and handed to everything: the engine, buildPlanState, and (via
// the snapshot) every helper the caller then uses, so a preview and the result it is
// previewed against can never straddle midnight.
//
// Runway: an active Runway outranks the budget engine on the hero (lib/heroFigure.ts)
// and plans are not part of it, so the snapshot says unsupported instead of letting a
// plan quietly move a number the hero is not showing.

import { currencyMinorUnitFactor } from '../constants/Currencies';
import { fetchActiveRunway } from './runwayStore';
import {
    computeSafeToSpend,
    loadSafeToSpendInputs,
    type LoadedSafeToSpendInputs,
    type SupabaseLike,
} from './safeToSpendInputs';
import type { SafeToSpendResult } from './safeToSpend';
import { buildPlanState, type PlanState } from './spendPlans';
import { supabase } from './supabase';

export type PlanUnsupportedReason = 'stretch' | 'runway' | 'no_budget';

export interface PlanSheetSnapshot {
    /** The one instant everything below was derived at. */
    now: Date;
    result: SafeToSpendResult;
    state: PlanState;
    inputs: LoadedSafeToSpendInputs;
    /** The home currency the plans live in (profile currency, else the caller's fallback). */
    currencyCode: string;
    minorUnitFactor: number;
    /** Plans can be made. When false, `reason` says why (one plain line in the sheet). */
    supported: boolean;
    reason: PlanUnsupportedReason | null;
}

/**
 * Why plans can't be made for this user, or null when they can. Stretch mode has no
 * payday to spread over; an active runway owns the hero; and with no plan-less daily
 * number there is nothing a bigger day could be taken from.
 */
export function planUnsupportedReason(args: {
    isStretchMode: boolean;
    hasActiveRunway: boolean;
    allowanceWithoutPlans: number;
    /** A plan already exists: it can still be changed or cancelled with no daily number. */
    hasPlans?: boolean;
}): PlanUnsupportedReason | null {
    if (args.hasActiveRunway) return 'runway';
    if (args.isStretchMode) return 'stretch';
    if (!(args.allowanceWithoutPlans > 0) && !args.hasPlans) return 'no_budget';
    return null;
}

/**
 * Load everything the plan surfaces need. Throws when the safe-to-spend inputs can't be
 * read (the caller shows one "couldn't load" line) — the plan rows included: a missing
 * table reads as no plans, but any other failed plan read throws like the rest (a plan
 * ahead read as "none" would overstate the day). The comeback's older days fail open and
 * are flagged instead (`inputs.planHistory.complete`), so the tally is withheld rather
 * than wrong. A failed runway read counts as "can't tell", which is an error, not a quiet
 * "no runway": plans must not move a number the hero may not be showing.
 */
export async function loadPlanSheetSnapshot(
    userId: string,
    opts: { now?: Date; fallbackCurrency?: string; client?: SupabaseLike } = {},
): Promise<PlanSheetSnapshot> {
    const now = opts.now ?? new Date();
    const client = opts.client ?? (supabase as unknown as SupabaseLike);
    const [inputs, runway] = await Promise.all([
        loadSafeToSpendInputs(client, userId, { now }),
        fetchActiveRunway(userId, true),
    ]);
    const result = computeSafeToSpend(inputs, now);
    const currencyCode = (inputs.homeCurrency || opts.fallbackCurrency || 'GBP').toUpperCase();
    const minorUnitFactor = currencyMinorUnitFactor(currencyCode);
    const state = buildPlanState({
        result,
        rows: inputs.spendPlans,
        transactions: inputs.transactions,
        // The comeback's earlier days / yesterday's big day when they fall before the loader's
        // window; a failed older read withholds the tally (never a tally over missing days).
        olderTransactions: inputs.planHistory?.transactions,
        historyComplete: inputs.planHistory?.complete !== false,
        subscriptions: inputs.subscriptions,
        homeCurrency: inputs.homeCurrency,
        hasLinkedCash: !!inputs.hasLinkedCashAccount,
        now,
        minorUnitFactor,
    });
    const reason = planUnsupportedReason({
        isStretchMode: result.isStretchMode,
        hasActiveRunway: !!runway,
        allowanceWithoutPlans: result.allowanceWithoutPlans,
        hasPlans: state.plannedToday != null || state.plansAhead.length > 0,
    });
    return { now, result, state, inputs, currencyCode, minorUnitFactor, supported: reason === null, reason };
}

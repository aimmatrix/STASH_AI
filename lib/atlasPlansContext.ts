// lib/atlasPlansContext.ts
//
// The safe-to-spend PLAN fields of Atlas's context (spec:
// docs/design/sts-plans-2026-10-01.md, "Atlas"): which days the user has planned,
// the most they can plan for today, their usual daily number, the comeback they
// started, and whether plans exist for them at all.
//
// ONE builder for both surfaces. Text Atlas (app/assistant/[id].tsx) and voice
// Solon (lib/atlasContext.ts) each call this with the engine result they already
// derived, so the two can never describe different plans. lib/gemini_v2.ts then
// writes the fields into the model payload for both (plansPayload). Same shape of
// parity as lib/goalReserve.ts goalHoldPerDayForAtlas.
//
// Every number comes off the engine result and lib/spendPlans.ts, the helpers the
// hero and the plan card use (previewPlannedDay, buildPlanState), so Atlas quotes
// exactly what the screen shows.
//
// UNKNOWN IS OMITTED, NEVER ZERO. The server reads a missing field as "not sent"
// and a 0 / false / [] as a fact, so this returns {} when it cannot tell (the
// engine inputs failed to load, or the runway read failed) and only the fields it
// can stand behind otherwise.
//
// No file here may mention the engine entry point by name (the guard test
// __tests__/safeToSpendInputsGuard.test.ts): it takes a RESULT.

import { currencyMinorUnitFactor } from '../constants/Currencies';
import type { AtlasFinancialContext } from './gemini_v2';
import { localDayKey } from './localDay';
import type { SafeToSpendResult } from './safeToSpend';
import type { LoadedSafeToSpendInputs } from './safeToSpendInputs';
import { buildPlanState, previewPlannedDay, type PlannedDay } from './spendPlans';

export type AtlasPlansContextFields = Pick<
    AtlasFinancialContext,
    'planned_days' | 'plan_room_today' | 'usual_daily' | 'comeback' | 'plans_supported'
>;

export interface AtlasPlansContextArgs {
    /** The engine result Atlas / Solon already derived. null = it could not be derived (unknown). */
    result: SafeToSpendResult | null;
    /** The loader's inputs for that result (the plan rows, transactions and bills the replay reads). */
    inputs: LoadedSafeToSpendInputs | null;
    /** The user has an active runway ("make my money last"): no plan entry. */
    activeRunway: boolean;
    /** The runway read itself failed, so whether one exists is unknown: send nothing. */
    runwayUnknown?: boolean;
    /** The instant the engine result was derived at. */
    now: Date;
    /** Home currency, for the minor unit the half-penny comparisons use. */
    currencyCode?: string | null;
}

/** The plan fields for Atlas's context. {} when nothing can be said honestly. */
export function buildAtlasPlansContext(args: AtlasPlansContextArgs): AtlasPlansContextFields {
    if (args.runwayUnknown) return {};
    // A runway user is the dominant frame: today's number is the runway's, not the
    // engine's, and there is no payday to spread a plan over.
    if (args.activeRunway) return { plans_supported: false };
    const { result, inputs, now } = args;
    if (!result || !inputs) return {};
    // Stretch mode (no payday cadence): no plan entry. Atlas says so in one line.
    if (result.isStretchMode) return { plans_supported: false };

    const factor = currencyMinorUnitFactor(args.currencyCode || inputs.homeCurrency || 'GBP');
    // The plans the engine actually applied: today's, then the coming ones.
    const planned: PlannedDay[] = [...(result.plannedToday ? [result.plannedToday] : []), ...(result.plansAhead ?? [])];

    const fields: AtlasPlansContextFields = {
        plans_supported: true,
        planned_days: planned.map(p => ({ date: p.date, label: p.label ?? null, amount: p.amount })),
        usual_daily: result.allowanceWithoutPlans,
        // Re-planning today replaces today's own plan in the maths, so the room never
        // shrinks because a plan already exists for today.
        plan_room_today: previewPlannedDay(
            result, localDayKey(now), result.allowanceWithoutPlans, planned,
            { now, minorUnitFactor: factor },
        ).maxAmount,
    };

    const comeback = activeComebackFor(args, factor);
    if (comeback) fields.comeback = comeback;
    return fields;
}

/** The comeback the user started, only while it is running (started, not finished). */
function activeComebackFor(args: AtlasPlansContextArgs, factor: number): AtlasPlansContextFields['comeback'] {
    const { result, inputs, now } = args;
    if (!result || !inputs || !inputs.activeComeback) return null;
    try {
        const state = buildPlanState({
            result,
            rows: inputs.spendPlans,
            transactions: inputs.transactions,
            olderTransactions: inputs.planHistory?.transactions,
            historyComplete: inputs.planHistory?.complete !== false,
            subscriptions: inputs.subscriptions,
            homeCurrency: inputs.homeCurrency,
            hasLinkedCash: inputs.hasLinkedCashAccount === true,
            now,
            minorUnitFactor: factor,
        });
        const progress = state.comebackProgress;
        const row = state.activeComeback;
        if (!progress || !row || !progress.started || progress.finished) return null;
        // Unknown is omitted, never zero: without the comeback's earlier days "N kept" would be
        // a guess, so a comeback whose tally the read could not back is simply not mentioned.
        if (progress.tallyKnown === false) return null;
        if (progress.dayIndex < 1 || progress.totalDays < progress.dayIndex || progress.kept > progress.dayIndex) return null;
        return {
            day: progress.dayIndex,
            of: progress.totalDays,
            kept: progress.kept,
            ...(row.daily_amount != null && Number.isFinite(row.daily_amount) ? { daily_amount: row.daily_amount } : {}),
        };
    } catch {
        // A comeback that cannot be read is simply not mentioned: it must never sink the context.
        return null;
    }
}

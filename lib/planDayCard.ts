// lib/planDayCard.ts
//
// What Atlas's plan_day card needs, kept out of the component so it is testable
// without React:
//
//   loadPlanDayCheck(userId)   a FRESH engine result at one `now` (the card is
//                              rendered whenever the chat is opened, which can be
//                              a day after Atlas wrote it, so numbers carried in
//                              the message or the screen's earlier context are
//                              never trusted)
//   planDayView(check, ask)    what the card says and what "Plan it" would write,
//                              from that result and previewPlannedDay
//
// The card IS the confirmation: it states the numbers the plan will write, and the
// model's text never carries the other-days figure (docs/design/sts-plans-2026-10-01.md).
// The server does not clamp the amount to the plan room; this does.
//
// The IO half (loadPlanDayCheck) requires the engine loader, the runway store and the
// supabase client lazily, inside the call, not at import: components/chat/
// ActionProposalCard.tsx imports this file (so does everything that imports that card,
// AffordabilityResultCard included), and a card with no plan on it should not load them.
// Same pattern as lib/appUpdate.ts. The pure half still needs lib/spendPlans (and through
// it the engine's pay-cycle helpers, which import the calendar module), so a test that
// renders the card stubs expo-calendar like the engine tests do.
//
// No file here may mention the engine entry point by name (the guard in
// __tests__/safeToSpendInputsGuard.test.ts): it goes through the shared loader.

import { currencyMinorUnitFactor } from '../constants/Currencies';
import { dayNumberFromKey, localDayNumber } from '../utils/calendarDays';
import type { PlannedDay } from './safeToSpend';
import { previewPlannedDay, type PlanPreviewBase, type SpendPlanRow } from './spendPlans';

/** One fresh read of the user's plan situation, all at one `now`. */
export interface PlanDayCheck {
    /** The instant everything below was derived at (and the card's day labels read at). */
    now: Date;
    /** Plans exist for this user: budget mode with a payday cycle and no active runway. */
    supported: boolean;
    unsupportedReason: 'stretch' | 'runway' | null;
    /** The slice of the engine result previewPlannedDay reads. Null when unsupported. */
    base: PlanPreviewBase | null;
    /** The days already planned (today's and the coming ones). */
    plans: PlannedDay[];
    /** Active rows, including previous currencies: the store can find those too. */
    planRows?: readonly Pick<SpendPlanRow, 'id' | 'day' | 'updated_at'>[];
    minorUnitFactor: number;
    /** profiles.currency_code: the currency a plan is written in. */
    homeCurrency: string | null;
}

/**
 * Load the engine result the hero would show right now. Strict like every other
 * engine consumer: a failed read THROWS (the card shows one plain line and a retry),
 * it never falls back to "supported, nothing planned", which would plan against
 * numbers nobody checked. A failed RUNWAY read throws for the same reason: a runway
 * user's number is not the engine's.
 */
export async function loadPlanDayCheck(userId: string, now: Date = new Date()): Promise<PlanDayCheck> {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { loadActiveRunwayState } = require('./runwayStore') as typeof import('./runwayStore');
    const { computeSafeToSpend, loadSafeToSpendInputs } = require('./safeToSpendInputs') as typeof import('./safeToSpendInputs');
    const { supabase } = require('./supabase') as typeof import('./supabase');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const runway = await loadActiveRunwayState(userId, true);
    if (runway) {
        return {
            now, supported: false, unsupportedReason: 'runway', base: null, plans: [],
            minorUnitFactor: 100, homeCurrency: null,
        };
    }
    const inputs = await loadSafeToSpendInputs(supabase, userId, { now });
    const result = computeSafeToSpend(inputs, now);
    const homeCurrency = inputs.homeCurrency ?? null;
    const minorUnitFactor = currencyMinorUnitFactor(homeCurrency || 'GBP');
    if (result.isStretchMode) {
        return { now, supported: false, unsupportedReason: 'stretch', base: null, plans: [], minorUnitFactor, homeCurrency };
    }
    return {
        now,
        supported: true,
        unsupportedReason: null,
        base: {
            allowanceWithoutPlans: result.allowanceWithoutPlans,
            payCycle: { daysRemaining: result.payCycle.daysRemaining },
            isStretchMode: false,
        },
        plans: [...(result.plannedToday ? [result.plannedToday] : []), ...(result.plansAhead ?? [])],
        planRows: (inputs.spendPlans ?? []).filter(r => r.kind === 'big_day'),
        minorUnitFactor,
        homeCurrency,
    };
}

export type PlanDayView =
    | { kind: 'unsupported'; reason: 'stretch' | 'runway' }
    /** The day is not today … the day before payday (passed, or after payday). */
    | { kind: 'outside' }
    /** No bigger day fits: every other day is already at its floor. */
    | { kind: 'no_room' }
    | {
        kind: 'ready';
        date: string;
        /** What "Plan it" writes: the asked amount, or the most that fits when it was over. */
        amount: number;
        /** What Atlas asked for. */
        requestedAmount: number;
        /** `requestedAmount` was over the room, so `amount` is the most that fits. */
        capped: boolean;
        maxAmount: number;
        /** The day's usual number. */
        normalDaily: number;
        /** What every other day reads once the plan is in place. */
        otherDaily: number;
        otherDays: number;
        /** An active plan already on this date (re-planning changes it), or null. */
        existingAmount: number | null;
        existingPlan: Pick<SpendPlanRow, 'id' | 'updated_at'> | null;
        currencyCode: string | null;
        dayLabel: 'today' | 'tomorrow' | 'date';
    };

/**
 * What the card shows for `ask`, from one PlanDayCheck. Pure: the same check and
 * the same ask always give the same view, which is what lets the confirm re-derive
 * it from a fresh check and compare.
 */
export function planDayView(check: PlanDayCheck, ask: { date: string; amount: number }): PlanDayView {
    if (!check.supported || !check.base) return { kind: 'unsupported', reason: check.unsupportedReason ?? 'stretch' };

    const opts = { now: check.now, minorUnitFactor: check.minorUnitFactor };
    const half = 0.5 / check.minorUnitFactor;
    const asked = previewPlannedDay(check.base, ask.date, ask.amount, check.plans, opts);
    if (!asked.inWindow) return { kind: 'outside' };

    // A "bigger day" needs room above the usual number: when the most that fits is
    // nothing, or less than a normal day, there is nothing to offer.
    if (!(asked.maxAmount > half)) return { kind: 'no_room' };
    const capped = !asked.fits;
    if (capped && asked.maxAmount < asked.normalDaily - half) return { kind: 'no_room' };

    const amount = capped ? asked.maxAmount : ask.amount;
    const preview = capped ? previewPlannedDay(check.base, ask.date, amount, check.plans, opts) : asked;

    const targetNum = dayNumberFromKey(ask.date);
    const gap = targetNum == null ? 2 : targetNum - localDayNumber(check.now);
    const existing = check.plans.find(p => dayNumberFromKey(p.date) === targetNum);
    const row = check.planRows?.find(p => dayNumberFromKey(p.day) === targetNum);
    return {
        kind: 'ready',
        date: ask.date,
        amount,
        requestedAmount: ask.amount,
        capped,
        maxAmount: asked.maxAmount,
        normalDaily: preview.normalDaily,
        otherDaily: preview.otherDaily,
        otherDays: preview.otherDays,
        existingAmount: existing ? existing.amount : null,
        existingPlan: row ? { id: row.id, updated_at: row.updated_at } : null,
        currencyCode: check.homeCurrency,
        dayLabel: gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : 'date',
    };
}

/** The ready branch of PlanDayView: a plan the card can write. */
export type PlanDayReady = Extract<PlanDayView, { kind: 'ready' }>;

/**
 * Two ready views state the same plan: the same day, the same written amount, the
 * same currency, visible figures and existing row version. Money agrees to the minor unit. The confirm
 * uses this to refuse writing numbers the user did not see.
 */
export function samePlanDayView(a: PlanDayReady, b: PlanDayReady, minorUnitFactor: number): boolean {
    const half = 0.5 / minorUnitFactor;
    const same = (x: number, y: number) => Math.abs(x - y) < half;
    const sameExisting = a.existingAmount === null || b.existingAmount === null
        ? a.existingAmount === b.existingAmount
        : same(a.existingAmount, b.existingAmount);
    const sameRow = a.existingPlan === null || b.existingPlan === null
        ? a.existingPlan === b.existingPlan
        : a.existingPlan.id === b.existingPlan.id
            && (a.existingPlan.updated_at ?? null) === (b.existingPlan.updated_at ?? null);
    return a.currencyCode === b.currencyCode && a.date === b.date
        && same(a.amount, b.amount) && same(a.otherDaily, b.otherDaily)
        && same(a.normalDaily, b.normalDaily) && a.otherDays === b.otherDays
        && sameExisting && sameRow;
}

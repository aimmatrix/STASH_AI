// lib/onboardingPreview.ts
//
// The reveal-step view model: everything the pre-signup "here's your number"
// screen shows, computed ON-DEVICE from the draft answers. An adapter over
// engines that already ship — termAllowance (loanCadence), deriveBalanceForecast
// (balanceForecast), rentTimingCrunch, buildFallbackBudget — never a new engine.
//
// Two invariants the research makes non-negotiable:
//
//   PRESCRIPTIVE, NOT PREDICTIVE — a brand-new user has no spend history, so
//   the daily rate is derived from their own allowance, and every income
//   event is marked confidence 'expected' so the forecast yields an honest
//   zero ZONE ("could run low between A and B"), never a confident zero
//   date ("you hit zero Tuesday") built on numbers typed 40 seconds ago.
//
//   REGION-NEUTRAL — no funding body, no country calendar. The user tells
//   us the cadence and the next-lump date; when nothing is scheduled
//   ("varies"), there is NO fake countdown — the horizon is the user's own
//   "make it last N days" answer (the Runway shape).
//
// No Supabase/RN imports — jest loads this directly, and the reveal step
// must work in airplane mode.

import { deriveBalanceForecast, type ForecastObligation, type ForecastIncomeEvent } from './balanceForecast';
import { termAllowance, rentTimingCrunch, type RentCrunch } from './loanCadence';
import { buildFallbackBudget, type StashBudgetResponse } from './aiService';
import type { IncomeSource } from './incomeMode';
import type { LumpCadence } from './onboardingSteps';

export interface OnboardingPreviewBill {
    name: string;
    amount: number;
    /** Day of month it's due (1–31); null = unknown, lands mid-horizon. */
    dueDay: number | null;
    frequency: 'weekly' | 'monthly' | 'termly' | 'yearly';
}

export interface OnboardingPreviewInput {
    currencyCode: string;
    currencySymbol: string;
    currentBalance: number;
    /** Arranged overdraft limit. NEVER added to the balance — cushion only. */
    overdraftLimit: number;
    incomeSources: IncomeSource[];
    /** 'Monthly' | 'Weekly' | 'Bi-Weekly' | 'Irregular' — formData vocabulary. */
    payFrequency: string;
    nextPayday: Date | null;
    /** Normalized monthly income (component's setupMonthlyIncome). */
    monthlyIncome: number;
    /** Per-paycheck amount (component's setupPaycheckAmount). */
    perPeriodIncome: number;
    /** How lump-sum money arrives; null when no lump-sum source selected. */
    lumpCadence: LumpCadence | null;
    /** Next instalment/lump date the USER gave; null = nothing scheduled. */
    nextLumpDate: Date | null;
    /** "Make it last N days" — the no-schedule horizon. */
    stretchHorizonDays: number;
    livingSituation: string;
    rent: { amount: number; dueDate?: Date | null; dueDay: number | null; frequency: 'weekly' | 'monthly' | 'termly' | 'yearly' } | null;
    bills: OnboardingPreviewBill[];
    primaryGoal: string;
    now?: Date;
}

export type PreviewFraming =
    | 'per_week_until_instalment' // lump-funded, date known
    | 'per_day_until_payday'      // regular payday
    | 'per_day_for_horizon';      // nothing scheduled — Runway shape

export interface OnboardingPreview {
    framing: PreviewFraming;
    /** The headline number, in the headline unit. */
    amount: number;
    unit: 'per_week' | 'per_day';
    /** The date the money must reach; null only for the horizon framing. */
    targetDate: Date | null;
    /** Days from today to the target. */
    days: number;
    /** Balance minus committed outgoings before the target, floored at 0. */
    spendable: number;
    /** Daily end-of-day expected balances, day 0 = today (for the chart). */
    expectedSeries: number[];
    /** Present when tracks differ (some income unconfirmed). */
    guaranteedSeries: number[] | null;
    /** Honest zone: pessimistic and optimistic zero crossings. */
    zeroStart: Date | null;
    zeroEnd: Date | null;
    /** Rent eats ≥80% of the balance before the next lump — fire the nudge. */
    rentCrunch: RentCrunch | null;
    /** Non-null when the user has an arranged overdraft: how many extra days it buys. */
    overdraftNote: { limit: number; extraDays: number } | null;
    /** 50/30/20 starting plan — seeds the post-signup budget review. */
    budget: StashBudgetResponse;
    /** Total committed (rent + bills) before the target date. */
    committedBeforeTarget: number;
    /**
     * Which number is the headline (2026-09-02): 'budget' when a 50/30/20
     * plan on the stated income leaves LESS per day than the balance could
     * carry — the surplus stays in the bank; 'balance' when what's in the
     * account is the tighter constraint (or no income is known).
     */
    basis: 'budget' | 'balance';
    /** What is still in the bank on the target date at the headline pace. */
    keptAtTarget: number;
    /** The plan-derived daily figure, null when no income is known. */
    budgetPerDay: number | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfLocalDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
}

/** Next occurrence of a day-of-month strictly after `from` (clamped to month length). */
function nextDueDate(dueDay: number | null, from: Date): Date {
    const base = startOfLocalDay(from);
    if (dueDay == null || dueDay < 1 || dueDay > 31) {
        return addDays(base, 14); // unknown → mid-horizon, better than day 0
    }
    const clamp = (y: number, m: number, d: number) =>
        new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()));
    let candidate = clamp(base.getFullYear(), base.getMonth(), dueDay);
    if (candidate.getTime() <= base.getTime()) {
        candidate = clamp(base.getFullYear(), base.getMonth() + 1, dueDay);
    }
    return candidate;
}

function toObligation(name: string, amount: number, dueDay: number | null, frequency: string, now: Date): ForecastObligation {
    // Termly/yearly rent is a lump the forecaster must not monthly-cycle.
    // advanceObligation treats UNKNOWN frequencies as monthly, so map both to
    // 'yearly' — the next recurrence lands 12 months out, i.e. exactly once
    // inside any onboarding horizon (≤70 days).
    const freq = frequency === 'weekly' ? 'weekly' : frequency === 'monthly' ? 'monthly' : 'once';
    return {
        name,
        total_amount: amount,
        frequency: freq,
        next_due_date: nextDueDate(dueDay, now),
        is_active: true,
    };
}

export function buildOnboardingPreview(input: OnboardingPreviewInput): OnboardingPreview {
    const now = input.now ?? new Date();
    const today = startOfLocalDay(now);
    const balance = Number.isFinite(input.currentBalance) ? Math.max(0, input.currentBalance) : 0;

    const sources = input.incomeSources;
    const isLumpFunded = input.lumpCadence !== null && sources.includes('student_loan');
    const isIrregular = /irregular/i.test(input.payFrequency);
    const hasPayday =
        !isLumpFunded && !isIrregular && input.nextPayday instanceof Date && input.monthlyIncome > 0;

    // ── The target date ────────────────────────────────────────────────────
    // Lump with a date → that date. Payday → next payday. Nothing scheduled
    // ("varies", or irregular with no date) → the user's own horizon. A
    // monthly lump behaves like a payday.
    let framing: PreviewFraming;
    let targetDate: Date | null;
    const lumpDateUsable =
        input.nextLumpDate instanceof Date &&
        startOfLocalDay(input.nextLumpDate).getTime() > today.getTime();
    if (isLumpFunded && input.lumpCadence !== 'varies' && lumpDateUsable) {
        framing = input.lumpCadence === 'monthly' ? 'per_day_until_payday' : 'per_week_until_instalment';
        targetDate = startOfLocalDay(input.nextLumpDate as Date);
    } else if (hasPayday) {
        framing = 'per_day_until_payday';
        targetDate = startOfLocalDay(input.nextPayday as Date);
    } else {
        framing = 'per_day_for_horizon';
        targetDate = null;
    }

    const horizonDays = targetDate
        ? Math.max(1, Math.round((targetDate.getTime() - today.getTime()) / MS_PER_DAY))
        : Math.max(1, Math.round(input.stretchHorizonDays) || 30);
    const resolvedTarget = targetDate ?? addDays(today, horizonDays);

    // ── Committed outgoings before the target ──────────────────────────────
    const obligations: ForecastObligation[] = [];
    if (input.rent && input.rent.amount > 0) {
        const rent = toObligation('Rent', input.rent.amount, input.rent.dueDay, input.rent.frequency, now);
        if (input.rent.dueDate) rent.next_due_date = input.rent.dueDate;
        obligations.push(rent);
    }
    for (const bill of input.bills) {
        if (bill.amount > 0) {
            obligations.push(toObligation(bill.name || 'Bill', bill.amount, bill.dueDay, bill.frequency, now));
        }
    }
    let committedBeforeTarget = 0;
    for (const ob of obligations) {
        const due = ob.next_due_date instanceof Date ? ob.next_due_date : null;
        if (due && due.getTime() < resolvedTarget.getTime()) {
            committedBeforeTarget += Number(ob.total_amount) || 0;
            // Weekly rent recurs before the target — count each occurrence.
            if (ob.frequency === 'weekly') {
                let cursor = addDays(due, 7);
                while (cursor.getTime() < resolvedTarget.getTime()) {
                    committedBeforeTarget += Number(ob.total_amount) || 0;
                    cursor = addDays(cursor, 7);
                }
            }
        }
    }

    // ── Starting plan (pure 50/30/20; the AI upgrade happens post-signup) ──
    const budget = buildFallbackBudget({
        age: 0,
        occupation: '',
        income: input.monthlyIncome,
        living_situation: input.livingSituation,
        currency_symbol: input.currencySymbol,
        currency_code: input.currencyCode,
        primary_goal: input.primaryGoal,
        dependents: false,
    });

    // ── The headline: same maths for every persona ─────────────────────────
    const allowance = termAllowance({
        balance,
        committedBeforeNext: committedBeforeTarget,
        nextInstalment: resolvedTarget,
        now,
    });
    const days = allowance?.days ?? horizonDays;
    const spendable = allowance?.spendable ?? balance;
    const unit: 'per_week' | 'per_day' = framing === 'per_week_until_instalment' ? 'per_week' : 'per_day';

    // ── Savings-first cap (owner call 2026-09-02) ──────────────────────────
    // Dividing what's in the bank by the days to payday tells someone with
    // £2,000 and four days to go to spend £500 a day — the opposite of what
    // Stash is for. The headline is therefore the SMALLER of two numbers:
    // what the balance can carry (termAllowance above) and what the 50/30/20
    // plan on the stated income leaves for day-to-day once rent and bills are
    // out. When the plan binds, the surplus stays in the bank and the reveal
    // says so. No income known → the balance is all we have.
    const MONTHS_PER: Record<'weekly' | 'monthly' | 'termly' | 'yearly', number> = {
        weekly: 52 / 12,
        monthly: 1,
        termly: 1 / 3,
        yearly: 1 / 12,
    };
    let monthlyCommitted = 0;
    if (input.rent && input.rent.amount > 0) monthlyCommitted += input.rent.amount * MONTHS_PER[input.rent.frequency];
    for (const bill of input.bills) {
        if (bill.amount > 0) monthlyCommitted += bill.amount * (MONTHS_PER[bill.frequency] ?? 1);
    }
    const discretionaryMonthly = (budget.needs?.amount ?? 0) + (budget.wants?.amount ?? 0) - monthlyCommitted;
    const budgetPerDay = input.monthlyIncome > 0 && discretionaryMonthly > 0 ? discretionaryMonthly / 30.4375 : null;
    const balancePerDay = allowance?.perDay ?? 0;
    const basis: 'budget' | 'balance' = budgetPerDay != null && budgetPerDay < balancePerDay ? 'budget' : 'balance';
    const perDay = basis === 'budget' ? (budgetPerDay as number) : balancePerDay;
    const perWeek = basis === 'budget' ? perDay * 7 : (allowance?.perWeek ?? 0);
    const keptAtTarget = Math.max(0, spendable - perDay * days);

    // ── The forecast line ──────────────────────────────────────────────────
    // Income events past the target keep the line honest beyond it; every
    // event is 'expected' — nothing is confirmed for a brand-new user.
    const incomeEvents: ForecastIncomeEvent[] = [];
    if (framing === 'per_week_until_instalment' && targetDate) {
        incomeEvents.push({
            date: targetDate,
            amount: Math.max(input.perPeriodIncome, input.monthlyIncome),
            label: 'Next instalment',
            confidence: 'expected',
        });
    } else if (framing === 'per_day_until_payday' && targetDate) {
        incomeEvents.push({
            date: targetDate,
            amount: input.perPeriodIncome > 0 ? input.perPeriodIncome : input.monthlyIncome,
            label: 'Payday',
            confidence: 'expected',
        });
    }
    // "varies": no events. The line only goes down because the user told us
    // nothing is scheduled — the reveal copy owns explaining that.

    const chartHorizon = Math.min(Math.max(horizonDays + 7, 14), 70);
    const forecast = deriveBalanceForecast({
        startingBalance: balance,
        dailySpendRate: perDay,
        obligations,
        incomeEvents,
        horizonDays: chartHorizon,
        homeCurrency: input.currencyCode,
        now,
    });
    const expectedSeries = forecast.points.map((p) => p.expected);
    const tracksDiffer = forecast.points.some((p) => p.expected !== p.guaranteed);
    const guaranteedSeries = tracksDiffer ? forecast.points.map((p) => p.guaranteed) : null;

    // ── Rent re-timing nudge ───────────────────────────────────────────────
    // Only when a real future lump exists to re-time toward.
    const rentCrunch =
        framing === 'per_week_until_instalment' && targetDate
            ? rentTimingCrunch({ obligations, balance, nextInstalment: targetDate, now })
            : null;

    // ── Overdraft as cushion, never as balance ─────────────────────────────
    const overdraftNote =
        input.overdraftLimit > 0 && perDay > 0
            ? { limit: input.overdraftLimit, extraDays: Math.floor(input.overdraftLimit / perDay) }
            : input.overdraftLimit > 0
                ? { limit: input.overdraftLimit, extraDays: 0 }
                : null;

    return {
        framing,
        amount: unit === 'per_week' ? perWeek : perDay,
        unit,
        targetDate,
        days,
        spendable,
        expectedSeries,
        guaranteedSeries,
        zeroStart: forecast.zeroGuaranteed?.date ?? null,
        zeroEnd: forecast.zeroExpected?.date ?? null,
        rentCrunch,
        overdraftNote,
        budget,
        committedBeforeTarget,
        basis,
        keptAtTarget,
        budgetPerDay,
    };
}

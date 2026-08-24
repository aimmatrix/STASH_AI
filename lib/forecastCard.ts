// lib/forecastCard.ts
//
// Pure view-model builder for the calendar's cash-forecast card — no
// Supabase/RN imports so jest can load it directly. Turns raw profile +
// subscription + obligation rows into the daily balance line, the honest
// zero zone, and (for loan-funded students) the "£X/week until your next
// instalment" framing. The component stays dumb; everything decidable is
// decided here.

import {
    deriveBalanceForecast,
    type ForecastIncomeEvent,
    type ForecastObligation,
    type ForecastSubscription,
} from './balanceForecast';
import {
    isStudentLoanFunded,
    nextInstalmentEstimate,
    termAllowance,
    type InstalmentTerm,
} from './loanCadence';
import { amountPerPeriod } from './incomeCadence';
import { getPayCycle, type PaydayProfile } from '../utils/payCycle';

export interface ForecastCardProfile extends PaydayProfile {
    monthly_budget?: number | string | null;
    monthly_income?: number | string | null;
    income_amount?: number | string | null;
    income_mode?: string | null;
}

export interface ForecastCardInputs {
    profile: ForecastCardProfile | null | undefined;
    /** deriveLiquidCash output — null means unknown, and the card hides. */
    liquidCash: number | null;
    subscriptions?: ForecastSubscription[] | null;
    obligations?: ForecastObligation[] | null;
    /** Linked-account income can be late — it downgrades payday confidence. */
    hasLinkedAccounts: boolean;
    /** Caller passes !isIrregular && !hidePaydayFeatures. Student mode overrides to false. */
    includePaydayIncome: boolean;
    homeCurrency?: string | null;
    now?: Date;
}

export type ForecastCardStatus = 'ok' | 'runs_out' | 'zone' | 'below_zero';

export interface UpcomingHit {
    date: Date;
    label: string;
    /** Signed: outflows negative, income positive. */
    amount: number;
}

export interface StudentFraming {
    perWeek: number;
    perDay: number;
    weeks: number;
    days: number;
    spendable: number;
    instalmentDate: Date;
    term: InstalmentTerm;
}

export interface ForecastCardModel {
    /** Daily end-of-day balances, day 0 = today. */
    expectedSeries: number[];
    /** Present only when some income is unconfirmed (tracks differ). */
    guaranteedSeries: number[] | null;
    startBalance: number;
    endExpected: number;
    endDate: Date;
    horizonDays: number;
    status: ForecastCardStatus;
    /** Pessimistic crossing (guaranteed track). */
    zeroStart: Date | null;
    /** Optimistic crossing — null with a non-null zeroStart means "could stretch past the horizon". */
    zeroEnd: Date | null;
    upcoming: UpcomingHit[];
    /** Non-null only for loan-funded students (income_mode 'student'). */
    student: StudentFraming | null;
}

const DEFAULT_HORIZON_DAYS = 56; // 8 weeks
const STUDENT_HORIZON_PAD_DAYS = 14;
const MAX_UPCOMING = 4;
// Average Gregorian month length — the budget is monthly, the line is daily.
const DAYS_PER_MONTH = 30.437;

function toNumber(value: number | string | null | undefined): number {
    const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''));
    return Number.isFinite(n) ? n : 0;
}

function addDays(date: Date, days: number): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
}

function startOfLocalDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Paydays inside the horizon, built from the profile's declared schedule. */
function paydayIncomeEvents(opts: {
    profile: ForecastCardProfile;
    horizonEnd: Date;
    hasLinkedAccounts: boolean;
    now: Date;
}): ForecastIncomeEvent[] {
    const perPeriod = amountPerPeriod({
        incomeAmount: toNumber(opts.profile.income_amount) || null,
        monthlyIncome: toNumber(opts.profile.monthly_income) || null,
        payFrequency: opts.profile.pay_frequency,
    });
    if (perPeriod <= 0) return [];

    // Manual-wallet paydays are auto-credited by lib/paydayTrigger on schedule,
    // so they're deterministic in-app; linked-account income actually has to
    // arrive at a bank, which is exactly the uncertainty the zone exists for.
    const confidence: ForecastIncomeEvent['confidence'] = opts.hasLinkedAccounts ? 'expected' : 'confirmed';

    const events: ForecastIncomeEvent[] = [];
    let cursor = opts.now;
    for (let i = 0; i < 5; i += 1) {
        const cycle = getPayCycle(opts.profile, cursor);
        const payday = cycle.nextPayday;
        if (payday.getTime() > opts.horizonEnd.getTime()) break;
        events.push({ date: payday, amount: perPeriod, label: 'Payday', confidence });
        cursor = addDays(payday, 1);
    }
    return events;
}

export function buildForecastCardModel(inputs: ForecastCardInputs): ForecastCardModel | null {
    if (inputs.liquidCash === null || !Number.isFinite(inputs.liquidCash)) return null;
    const now = inputs.now ?? new Date();
    const today = startOfLocalDay(now);
    const profile = inputs.profile ?? {};

    const isStudent = isStudentLoanFunded({ incomeMode: profile.income_mode });
    const instalment = isStudent ? nextInstalmentEstimate(now) : null;

    const msPerDay = 24 * 60 * 60 * 1000;
    const horizonDays = instalment
        ? Math.round((instalment.date.getTime() - today.getTime()) / msPerDay) + STUDENT_HORIZON_PAD_DAYS
        : DEFAULT_HORIZON_DAYS;

    const monthlyBudget = toNumber(profile.monthly_budget);
    const dailySpendRate = monthlyBudget > 0 ? monthlyBudget / DAYS_PER_MONTH : 0;

    const horizonEnd = addDays(today, horizonDays);
    const incomeEvents =
        !isStudent && inputs.includePaydayIncome
            ? paydayIncomeEvents({
                  profile,
                  horizonEnd,
                  hasLinkedAccounts: inputs.hasLinkedAccounts,
                  now,
              })
            : [];

    const forecast = deriveBalanceForecast({
        startingBalance: inputs.liquidCash,
        dailySpendRate,
        subscriptions: inputs.subscriptions,
        obligations: inputs.obligations,
        incomeEvents,
        horizonDays,
        homeCurrency: inputs.homeCurrency,
        now,
    });

    const expectedSeries = forecast.points.map((p) => p.expected);
    const tracksDiffer = forecast.points.some((p) => p.expected !== p.guaranteed);
    const guaranteedSeries = tracksDiffer ? forecast.points.map((p) => p.guaranteed) : null;

    let status: ForecastCardStatus;
    if (inputs.liquidCash < 0) status = 'below_zero';
    else if (!forecast.zeroGuaranteed) status = 'ok';
    else if (forecast.isConfident) status = 'runs_out';
    else status = 'zone';

    const upcoming: UpcomingHit[] = [];
    for (const point of forecast.points) {
        for (const event of point.events) {
            upcoming.push({ date: point.date, label: event.label, amount: event.amount });
            if (upcoming.length >= MAX_UPCOMING) break;
        }
        if (upcoming.length >= MAX_UPCOMING) break;
    }

    let student: StudentFraming | null = null;
    if (instalment) {
        // Committed = everything already scheduled to leave before the loan lands.
        let committedBeforeNext = 0;
        for (const point of forecast.points) {
            if (point.date.getTime() >= instalment.date.getTime()) break;
            for (const event of point.events) {
                if (event.amount < 0) committedBeforeNext += -event.amount;
            }
        }
        const allowance = termAllowance({
            balance: inputs.liquidCash,
            committedBeforeNext,
            nextInstalment: instalment.date,
            now,
        });
        if (allowance) {
            student = {
                perWeek: allowance.perWeek,
                perDay: allowance.perDay,
                weeks: allowance.weeks,
                days: allowance.days,
                spendable: allowance.spendable,
                instalmentDate: instalment.date,
                term: instalment.term,
            };
        }
    }

    return {
        expectedSeries,
        guaranteedSeries,
        startBalance: inputs.liquidCash,
        endExpected: forecast.endExpected,
        endDate: forecast.points[forecast.points.length - 1].date,
        horizonDays: forecast.horizonDays,
        status,
        zeroStart: forecast.zeroGuaranteed?.date ?? null,
        zeroEnd: forecast.zeroExpected?.date ?? null,
        upcoming,
        student,
    };
}

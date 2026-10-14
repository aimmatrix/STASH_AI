import { reserveBills } from './billReserves';
import { pendingCashflows, nextFundingDate, plannedIncomeEvents, plannedObligations, type PlannedCashflow } from './plannedCashflows';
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
    parseForecastDate,
    type ForecastIncomeEvent,
    type ForecastObligation,
    type ForecastSubscription,
} from './balanceForecast';
import {
    isStudentLoanFunded,
    termAllowance,
} from './loanCadence';
import { amountPerPeriod } from './incomeCadence';
import { cycleBudgetFromMonthly, getPayCycle, type PayCadence, type PaydayProfile } from '../utils/payCycle';

export interface ForecastCardProfile extends PaydayProfile {
    monthly_budget?: number | string | null;
    monthly_income?: number | string | null;
    income_amount?: number | string | null;
    income_mode?: string | null;
    /**
     * Raw source tags, needed alongside income_mode because deriveIncomeMode
     * gives `job` precedence over `student_loan` — so a student with a
     * part-time job is stored as mode 'salary'. Most students work (38% do
     * 10+ hrs/week), so keying the student framing on the mode alone would
     * miss the majority of them.
     */
    income_sources?: unknown;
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
    plannedCashflows?: PlannedCashflow[];
}

export type ForecastCardStatus = 'ok' | 'runs_out' | 'zone' | 'below_zero';

export interface UpcomingHit {
    date: Date;
    label: string;
    labelIsUiKey?: boolean;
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
    term: 'autumn' | 'spring' | 'summer' | 'custom';
}

export interface ForecastCardModel {
    spendingBasis?: 'budget' | 'student_allowance' | 'scheduled_only';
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

const CADENCE_DAYS: Record<PayCadence, number> = { weekly: 7, biweekly: 14, monthly: 28 };
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Monthly-ized total of active home-currency subscriptions. The user's
 * monthly_budget already contains bill money (lib/safeToSpend reserves bills
 * off the budget before spreading it) — so the forecast's steady spend rate
 * must be budget MINUS this, or every subscription would be counted twice:
 * once inside the daily rate and again as a dated charge.
 */
function monthlySubscriptionTotal(
    subs: ForecastSubscription[] | null | undefined,
    homeCurrency: string | null | undefined,
): number {
    let total = 0;
    for (const sub of subs ?? []) {
        if (sub.is_active === false || sub.is_sample === true || !parseForecastDate(sub.next_billing_date)) continue;
        if (sub.currency_code && (!homeCurrency || sub.currency_code.toUpperCase() !== homeCurrency.toUpperCase())) continue;
        const amount = toNumber(sub.amount);
        if (amount <= 0) continue;
        if (sub.is_bnpl && typeof sub.bnpl_installment_count === 'number' && sub.bnpl_installment_count > 0) {
            const paid = typeof sub.bnpl_installments_paid === 'number' ? sub.bnpl_installments_paid : 0;
            if (sub.bnpl_installment_count - paid <= 0) continue;
        }
        switch (sub.cycle) {
            case 'weekly':
                total += amount * (52 / 12);
                break;
            case 'biweekly':
                total += amount * (26 / 12);
                break;
            case 'yearly':
                total += amount / 12;
                break;
            default:
                total += amount;
        }
    }
    return total;
}

/** Recurring obligations already funded inside the monthly budget. One-off
 * payments remain additional dated outflows, not recurring spending. */
function monthlyObligationTotal(rows: ForecastObligation[] | null | undefined, homeCurrency: string | null | undefined): number {
    const factors: Record<string, number> = { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1, quarterly: 1 / 3, semi_annual: 1 / 6, yearly: 1 / 12 };
    return (rows ?? []).reduce((sum, row) => {
        if (row.is_active === false || !parseForecastDate(row.next_due_date)) return sum;
        if (row.currency_code && row.currency_code.toUpperCase() !== homeCurrency?.toUpperCase()) return sum;
        const factor = factors[row.frequency ?? 'monthly'] ?? 0;
        return sum + Math.max(0, toNumber(row.total_amount)) * factor;
    }, 0);
}

/** Paydays inside the horizon, built from the profile's declared schedule. */
function paydayIncomeEvents(opts: {
    profile: ForecastCardProfile;
    horizonEnd: Date;
    horizonDays: number;
    hasLinkedAccounts: boolean;
    now: Date;
}): ForecastIncomeEvent[] {
    // A declared payday is a prediction even for manual accounts; recording
    // an automatic wallet credit is not evidence that real income will arrive.
    const confidence: ForecastIncomeEvent['confidence'] = 'expected';

    const monthlyNormalized = toNumber(opts.profile.monthly_income);
    const declaredPerPeriod = amountPerPeriod({
        incomeAmount: toNumber(opts.profile.income_amount) || null,
        monthlyIncome: monthlyNormalized || null,
        payFrequency: opts.profile.pay_frequency,
    });

    const events: ForecastIncomeEvent[] = [];
    let cursor = opts.now;
    let lastPaydayMs: number | null = null;
    // Enough iterations for weekly paydays across the whole horizon.
    const maxEvents = Math.ceil(opts.horizonDays / 7) + 2;
    for (let i = 0; i < maxEvents; i += 1) {
        const cycle = getPayCycle(opts.profile, cursor);
        const payday = cycle.nextPayday;
        if (payday.getTime() > opts.horizonEnd.getTime()) break;

        // Amount follows the cadence the DATES actually use — a weekly-declared
        // earner with no next_payday anchor falls back to a monthly schedule in
        // getPayCycle, and injecting the per-week figure once a month would
        // understate income ~4.3x. Prefer the normalized monthly figure
        // converted to the real cadence; fall back to the declared per-period
        // amount when no monthly estimate exists.
        const amount = monthlyNormalized > 0
            ? cycleBudgetFromMonthly(monthlyNormalized, cycle.cadence)
            : declaredPerPeriod;
        if (amount <= 0) break;

        // A configured next_payday can sit on a weekend while the roll-forward
        // path shifts to the previous working day — without a gap guard that emits
        // the same salary twice a few days apart.
        const minGapMs = (CADENCE_DAYS[cycle.cadence] / 2) * MS_PER_DAY;
        if (lastPaydayMs === null || payday.getTime() - lastPaydayMs >= minGapMs) {
            events.push({ date: payday, amount, label: 'Payday', labelIsUiKey: true, confidence });
            lastPaydayMs = payday.getTime();
        }
        cursor = addDays(payday, 1);
    }
    return events;
}

export function buildForecastCardModel(inputs: ForecastCardInputs): ForecastCardModel | null {
    if (inputs.liquidCash === null || !Number.isFinite(inputs.liquidCash)) return null;
    const now = inputs.now ?? new Date();
    const today = startOfLocalDay(now);
    const profile = inputs.profile ?? {};

    // Mode OR the raw tag — matches how app/(tabs)/calendar.tsx gates the
    // Runway and rent-retiming strips, so all three student surfaces agree.
    const isStudent = isStudentLoanFunded({
        incomeMode: profile.income_mode,
        incomeSources: profile.income_sources,
    });
    const planned = inputs.plannedCashflows ?? [];
    const explicitDate = nextFundingDate(planned, inputs.homeCurrency ?? 'GBP', now);
    const hasJob = Array.isArray(profile.income_sources) && profile.income_sources.includes('job');
    const scheduledPayday = inputs.includePaydayIncome && (!isStudent || hasJob || (profile.pay_frequency === 'monthly' && !!profile.next_payday))
        ? getPayCycle(profile, now).nextPayday : null;
    const nextDate = [explicitDate, scheduledPayday].filter((d): d is Date => d !== null && d > today)
        .sort((a, b) => a.getTime() - b.getTime())[0];
    const instalment = isStudent && nextDate ? { date: nextDate, term: 'custom' as const } : null;

    const msPerDay = 24 * 60 * 60 * 1000;
    const horizonDays = instalment
        ? Math.round((instalment.date.getTime() - today.getTime()) / msPerDay) + STUDENT_HORIZON_PAD_DAYS
        : DEFAULT_HORIZON_DAYS;

    // The budget includes bill money (safeToSpend reserves bills off it before
    // spreading), and the forecast lands each bill on its own date — so the
    // steady daily rate is the DISCRETIONARY remainder, never the full budget.
    const monthlyBudget = toNumber(profile.monthly_budget);
    const discretionaryBudget = Math.max(0, monthlyBudget - monthlySubscriptionTotal(inputs.subscriptions, inputs.homeCurrency) - monthlyObligationTotal(inputs.obligations, inputs.homeCurrency));
    const beforeFunding = instalment ? addDays(instalment.date, -1) : null;
    const committedBeforeFunding = beforeFunding ? reserveBills({ subscriptions: inputs.subscriptions ?? [], obligations: inputs.obligations ?? [], planned }, inputs.homeCurrency ?? 'GBP', beforeFunding, now).reserved : 0;
    const dailySpendRate = instalment
        ? Math.max(0, inputs.liquidCash - committedBeforeFunding) / Math.max(1, Math.round((instalment.date.getTime() - today.getTime()) / MS_PER_DAY))
        : discretionaryBudget > 0 ? discretionaryBudget / DAYS_PER_MONTH : 0;

    const horizonEnd = addDays(today, horizonDays);
    const incomeEvents =
        scheduledPayday !== null
            ? paydayIncomeEvents({
                  profile,
                  horizonEnd,
                  horizonDays,
                  hasLinkedAccounts: inputs.hasLinkedAccounts,
                  now,
              })
            : [];

    // A dated wage entry replaces the profile payday on that date. Otherwise
    // adding next month's wages manually would double the forecast's income.
    const explicitWageDates = new Set(pendingCashflows(planned, inputs.homeCurrency ?? 'GBP', now)
        .filter(row => row.direction === 'income' && row.source === 'wages' && Number(row.amount) > 0)
        .map(row => row.due_date));
    const dateKey = (value: string | Date) => {
        const date = parseForecastDate(value);
        return date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
    };
    const forecast = deriveBalanceForecast({
        startingBalance: inputs.liquidCash,
        dailySpendRate,
        subscriptions: inputs.subscriptions,
        obligations: [...(inputs.obligations ?? []), ...plannedObligations(planned, inputs.homeCurrency ?? 'GBP', now).map(row => {
            // Pending one-offs are not yet reflected in today's cash snapshot.
            // Put due/overdue payments on the first projected day, never omit them.
            const due = parseForecastDate(row.next_due_date);
            return due && due <= today ? { ...row, name: `${row.name} (due now)`, next_due_date: addDays(today, 1) } : row;
        })],
        incomeEvents: [...incomeEvents.filter(event => !explicitWageDates.has(dateKey(event.date))), ...plannedIncomeEvents(planned, inputs.homeCurrency ?? 'GBP', now)],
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
            upcoming.push({ date: point.date, label: event.label, amount: event.amount, ...(event.labelIsUiKey ? { labelIsUiKey: true } : {}) });
            if (upcoming.length >= MAX_UPCOMING) break;
        }
        if (upcoming.length >= MAX_UPCOMING) break;
    }

    let student: StudentFraming | null = null;
    if (instalment) {
        // Committed = everything already scheduled to leave before the loan lands.
        const committedBeforeNext = committedBeforeFunding;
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
        spendingBasis: instalment ? 'student_allowance' : monthlyBudget > 0 ? 'budget' : 'scheduled_only',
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

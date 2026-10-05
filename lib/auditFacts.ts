/**
 * lib/auditFacts.ts
 *
 * Strategic Audit, facts in / words out (safe-to-spend audit, 2026-09-29).
 *
 * The app computes every figure the audit talks about, and the 0-100 health
 * score, deterministically and locally. The model only writes sentences about
 * the facts (supabase/functions/_shared/auditFacts.ts validates the reply and
 * forces score and grade back to the values built here). This module is PURE:
 * no IO, no React, no supabase.
 *
 * ── Scoring rubric (100 points, four parts) ──────────────────────────────────
 *   savings     35  savingsRate = net30 / income30.
 *                   >= 20% -> 35, 0% -> 15, <= -20% -> 0, linear in between.
 *                   No income known -> 15 ("Add your income to see this").
 *   budget      25  budgetRatio = discretionary spend over the TRAILING 30 DAYS /
 *                   (monthly budget - monthly subscriptions). Discretionary = countable
 *                   spend outside the fixed-cost / bill categories (rent, bills,
 *                   utilities, subscriptions, insurance, mortgage, tax, debt, fees,
 *                   savings, health: the lever exclusion list) and outside the charges
 *                   of a tracked subscription (those are already taken off the budget).
 *                   <= 1.0 -> 25, >= 1.5 -> 0, linear in between.
 *                   No budget -> 10 ("Set a budget to see this").
 *                   A trailing window, not the pay cycle: rent on day 1 of a cycle no
 *                   longer scores 0/25 for ten days, and payday no longer swings the
 *                   row by 25 points. (facts.budget still carries the pay-cycle figures
 *                   the words talk about; the score does not read them.)
 *   runway      20  runwayDays = liquidCash / (spend30 / 30).
 *                   >= daysToPayday + 14 -> 20, = daysToPayday -> 14, 0 -> 0,
 *                   linear in each stretch. Cash unknown -> 10.
 *   commitments 20  subscriptions monthly total / income.
 *                   <= 10% -> 20, >= 35% -> 0, linear in between.
 *                   No income -> 10.
 *   Each part is rounded to a whole number and the total is their sum, so the
 *   rows on screen always add up to the score.
 *   Grade: >= 80 Excellent, >= 65 Strong, >= 50 Steady, >= 35 Fragile, else At Risk.
 *
 * Income (income30): recorded income (isCountableIncome, minus split-bill ledger
 * rows: a friend paying you back is not pay) is trusted next to the declared
 * profile income, and the trust is CONTINUOUS so no single pound moves the score
 * by more than a point or two (a step at a threshold read 85 at 999 recorded and
 * 50 at 1001): with r = recorded / declared, the income used is
 *     declared + w(r) * (recorded - declared)
 * where w = 1 for r in [0.8, 1.25] (recorded income corroborates the declared
 * figure), ramps linearly down to 0 at r = 0.5 and r = 1.5, and is 0 beyond them
 * (a partial picture below, Runway top-ups and repeated Income rows above: the
 * declared income is the yardstick). incomeSource is 'recorded' only at w = 1 and
 * 'profile' otherwise, so a figure in the ramp zones is anchored on the declared one.
 * With NO declared income, recorded income is used when it is at least 25% of the
 * 30-day spend; below that it is unknown ('none': a £15 refund next to £1,500 of
 * spending is not "you spent 9900% more than you earned"). The savings and
 * commitments rows trust that income by the same kind of ramp (25% of spend: not at
 * all, neutral points; 50%: fully), so the score does not step there either.
 *
 * MIN DATA GUARD: fewer than 10 countable spending transactions, or fewer than
 * 5 distinct spending days, in the 30-day window -> no facts, no score, and the
 * screen never offers (or spends) an audit.
 *
 * Counting rules (the same ones every other surface uses):
 *   - spend: isCountableSpend (no transfers, Adjustments, card repayments,
 *     "out of my budgets" rows); income: isCountableIncome;
 *   - a LINKED-account row in another currency is dropped (isForeignLinkedTxn);
 *     manual rows always count, whatever currency_code they inherited;
 *   - first-run sample rows and the onboarding "Starting Balance" rows are not
 *     the user's spending or income;
 *   - dates are LOCAL calendar days, never UTC.
 */
import { isCountableIncome, isCountableSpend, isForeignLinkedTxn } from './transactionFilters';
import { STASH_PRO_NAME } from './proFeatures';
import type { SafeToSpendResult, SafeToSpendSubscription } from './safeToSpend';
import { resolveHeroFigure } from './heroFigure';
import type { RunwayState } from './runway';
import { parseTargetDay, type ReservableGoal } from './goalReserve';

// ── Types (mirror supabase/functions/_shared/auditFacts.ts AuditFactsV1) ─────

export type AuditGrade = 'Excellent' | 'Strong' | 'Steady' | 'Fragile' | 'At Risk';
export type AuditComponentKey = 'savings' | 'budget' | 'runway' | 'commitments';

export interface AuditFactsV1 {
    version: 1;
    currency: string;
    periodDays: number;
    periodStart: string;
    periodEnd: string;
    spend30: number;
    income30: number;
    incomeSource: 'recorded' | 'profile' | 'none';
    net30: number;
    savingsRatePct: number | null;
    transactionCount: number;
    activeDays: number;
    topCategories: {
        category: string;
        total: number;
        sharePct: number;
        topMerchants: { merchant: string; total: number }[];
    }[];
    subscriptions: {
        monthlyTotal: number;
        count: number;
        top: { merchant: string; monthly: number }[];
    };
    budget: {
        monthlyBudget: number;
        cycleBudget: number;
        cycleSpent: number;
        cycleDaysElapsed: number;
        cycleDaysTotal: number;
        paceRatio: number | null;
    } | null;
    cash: { liquidCash: number | null; runwayDays: number | null; daysToPayday: number | null };
    safeToSpend: {
        today: number;
        dailyAllowance: number;
        upcomingBillsReserve: number;
        /** What TODAY's allowance loses to the goal hold: the engine's own
         *  `allowanceBeforeGoalHold - dailyAllowance` (>= 0), so it includes the
         *  cash-side effect and any clamp. It is NOT the engine's cycle-average
         *  `goalReservePerDay` (appliedTotal / cycleDays) — under the per-cycle
         *  hold the day's loss is appliedTotal / daysRemaining at most. */
        goalReservePerDay: number;
        limitingConstraint: 'budget' | 'cash' | null;
    } | null;
    goals: { name: string; remaining: number; targetDate: string | null; onTrack: boolean | null }[];
    score: {
        total: number;
        grade: AuditGrade;
        components: { key: AuditComponentKey; points: number; max: number; note: string }[];
    };
    levers: { category: string; monthlySpend: number; perDayIfHalved: number }[];
}

/** A transactions row as the audit reads it. */
export interface AuditTxnRow {
    amount: number | string | null | undefined;
    category?: string | null;
    merchant?: string | null;
    description?: string | null;
    created_at: string | Date;
    currency_code?: string | null;
    bank_account_id?: string | null;
    exclude_from_budget?: boolean | null;
    is_sample?: boolean | null;
}

export interface AuditFactsInput {
    /** The currency amounts are shown in (the user's home currency). */
    currency: string;
    /** profiles.currency_code as the engine sees it; falls back to `currency`. */
    homeCurrency?: string | null;
    /** profiles.monthly_income. */
    monthlyIncome: number | string | null | undefined;
    /** Rows covering at least the last 30 days, income INCLUDED. */
    transactions: AuditTxnRow[];
    /** Active subscription rows (the safe-to-spend loader's list). */
    subscriptions: SafeToSpendSubscription[];
    goals: ReservableGoal[];
    safeToSpend: SafeToSpendResult | null;
    /**
     * The active Runway ("make your money last"), when there is one. It takes
     * precedence over the budget-derived figure for `safeToSpend.today` and
     * `.dailyAllowance`, exactly as the dashboard hero does (lib/heroFigure.ts
     * resolveHeroFigure) and Atlas does (lib/atlasContext.ts): a £120 / 30-day
     * Runway shows £4 today, and the audit must not say £98.80.
     */
    runway?: Pick<RunwayState, 'todaySafeToSpend' | 'dailyAllowance' | 'tomorrowAllowance' | 'reservedForBills'> | null;
    /**
     * The Runway read FAILED. The figure is then unknown (`safeToSpend` null in
     * the facts), never the budget figure a Runway user would not recognise:
     * same rule as Atlas's strict runway read.
     */
    runwayUnavailable?: boolean;
    /** deriveLiquidCash() from the same loader; null = unknown. */
    liquidCash: number | null;
}

/** What the wire needs of a transaction (kept for the currently deployed server). */
export interface AuditWireTransaction {
    merchant: string;
    amount: number;
    category: string;
    /** Local calendar day, YYYY-MM-DD. */
    date: string;
}

/** One row of the on-screen score explanation. `note` is English (the wire form). */
export interface AuditBreakdownRow {
    key: AuditComponentKey;
    points: number;
    max: number;
    note: string;
    /** English template with {tokens}; translate it, then fill `vars`. */
    template: string;
    vars: Record<string, string>;
}

export type AuditFactsBuild =
    | { ok: true; facts: AuditFactsV1; breakdown: AuditBreakdownRow[] }
    | { ok: false; reason: 'insufficient_data'; transactionCount: number; activeDays: number };

// ── Constants ────────────────────────────────────────────────────────────────

export const AUDIT_PERIOD_DAYS = 30;
export const AUDIT_MIN_TRANSACTIONS = 10;
export const AUDIT_MIN_ACTIVE_DAYS = 5;
/** Mirrors AI_INSIGHTS_MAX_TRANSACTIONS in gemini-proxy: nothing past it is read, so it is not sent. */
export const AUDIT_WIRE_MAX_TRANSACTIONS = 400;
const AVG_DAYS_PER_MONTH = 30.44;
/**
 * How far recorded income is trusted next to the declared profile income
 * (real-data replay, 2026-09-29): well below it is a partial picture (a stray
 * refund, one Income row and some split-bill repayments: 365 recorded against 800
 * declared read as -94% savings), well above it is inflated by rows that are not
 * pay (Runway top-ups, repeated Income rows: 6x the declared figure read as a 91
 * while spending 2x it). Trusted in [0.8x, 1.25x], not at all at or beyond
 * [0.5x, 1.5x], a straight ramp in between so the choice is continuous.
 */
const RECORDED_TRUST_FULL_LOW = 0.8;
const RECORDED_TRUST_FULL_HIGH = 1.25;
const RECORDED_TRUST_NONE_LOW = 0.5;
const RECORDED_TRUST_NONE_HIGH = 1.5;
/** No declared income: recorded income below this share of the 30-day spend is unknown, at FULL it is trusted. */
const NO_PROFILE_TRUST_START = 0.25;
const NO_PROFILE_TRUST_FULL = 0.5;
/** transactions.category of split-bill ledger rows: a friend paying you back is not income. */
const SPLIT_BILL_CATEGORY = 'split bill';

export const GRADE_BANDS: readonly { min: number; grade: AuditGrade }[] = [
    { min: 80, grade: 'Excellent' },
    { min: 65, grade: 'Strong' },
    { min: 50, grade: 'Steady' },
    { min: 35, grade: 'Fragile' },
    { min: 0, grade: 'At Risk' },
];

export function gradeForScore(total: number): AuditGrade {
    return (GRADE_BANDS.find((b) => total >= b.min) ?? GRADE_BANDS[GRADE_BANDS.length - 1]).grade;
}

// ── Small helpers ────────────────────────────────────────────────────────────

/** Rounding that can never emit NaN / Infinity into the facts (a bad input reads as 0). */
const round2 = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : 0);

/** What today's allowance loses to goals (see AuditFactsV1.safeToSpend.goalReservePerDay). */
function goalHoldToday(sts: SafeToSpendResult): number {
    // The engine's own figure first (it is exactly this gap, computed where the
    // no-hold pipeline lives); the hand-computed gap and the per-day line only
    // cover an older result shape without it.
    const direct = (sts as { goalHoldToday?: number | null }).goalHoldToday;
    if (typeof direct === 'number' && Number.isFinite(direct)) return Math.max(0, direct);
    const before = sts.allowanceBeforeGoalHold;
    if (typeof before === 'number' && Number.isFinite(before) && Number.isFinite(sts.dailyAllowance)) {
        return Math.max(0, before - sts.dailyAllowance);
    }
    // Older result shape without the no-hold figure: the engine's own per-day line.
    return Number.isFinite(sts.goalReservePerDay) ? Math.max(0, sts.goalReservePerDay) : 0;
}
const round1 = (n: number) => (Number.isFinite(n) ? Math.round(n * 10) / 10 : 0);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Local calendar day, YYYY-MM-DD (never UTC). */
export function toLocalYmd(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function addDays(d: Date, n: number): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function startOfLocalDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function fillTemplate(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce((acc, [token, value]) => acc.split(token).join(value), template);
}

/** Onboarding writes a "Starting Balance" income row and 'Initial Setup' rows: not real activity. */
function isSetupRow(t: AuditTxnRow): boolean {
    return t.category === 'Initial Setup' || t.merchant === 'Starting Balance' || t.description === 'Starting Balance';
}

/** A split-bill ledger row (a friend paying you back, or your share going out). */
function isSplitBillRow(t: AuditTxnRow): boolean {
    return (t.category ?? '').trim().toLowerCase() === SPLIT_BILL_CATEGORY;
}

function labelOf(t: AuditTxnRow): string {
    return (t.merchant?.trim() || t.description?.trim() || 'Unlabelled');
}

// ── Window ───────────────────────────────────────────────────────────────────

interface Windowed {
    periodStart: string;
    periodEnd: string;
    spendRows: { row: AuditTxnRow; abs: number; day: string }[];
    incomeTotal: number;
}

/** The 30 local calendar days ending today (today included), filtered to what counts. */
function windowRows(input: AuditFactsInput, now: Date): Windowed {
    const today = startOfLocalDay(now);
    const periodEnd = toLocalYmd(today);
    const periodStart = toLocalYmd(addDays(today, -(AUDIT_PERIOD_DAYS - 1)));
    const home = input.homeCurrency || input.currency;

    const spendRows: Windowed['spendRows'] = [];
    let incomeTotal = 0;
    for (const row of input.transactions ?? []) {
        const at = new Date(row.created_at);
        if (!Number.isFinite(at.getTime())) continue;
        const day = toLocalYmd(at);
        if (day < periodStart || day > periodEnd) continue;
        if (row.is_sample === true || isSetupRow(row)) continue;
        if (isForeignLinkedTxn(row, home)) continue;
        if (isCountableSpend(row)) {
            spendRows.push({ row, abs: Math.abs(Number(row.amount)), day });
        } else if (isCountableIncome(row) && !isSplitBillRow(row)) {
            incomeTotal += Number(row.amount);
        }
    }
    return { periodStart, periodEnd, spendRows, incomeTotal };
}

/**
 * The rows the currently deployed server still reads (`transactions` in the
 * ai_insights payload): countable home-currency spend and income only, dated in
 * local time. Transfers, Adjustments, card repayments and foreign linked rows
 * never reach the model.
 */
export function buildAuditWireTransactions(input: AuditFactsInput, now: Date): AuditWireTransaction[] {
    const today = startOfLocalDay(now);
    const periodEnd = toLocalYmd(today);
    const periodStart = toLocalYmd(addDays(today, -(AUDIT_PERIOD_DAYS - 1)));
    const home = input.homeCurrency || input.currency;
    const out: AuditWireTransaction[] = [];
    for (const row of input.transactions ?? []) {
        const at = new Date(row.created_at);
        if (!Number.isFinite(at.getTime())) continue;
        const day = toLocalYmd(at);
        if (day < periodStart || day > periodEnd) continue;
        if (row.is_sample === true || isSetupRow(row)) continue;
        if (isForeignLinkedTxn(row, home)) continue;
        // Same rule as windowRows: a split-bill repayment is not income (spend rows stay).
        if (!isCountableSpend(row) && !(isCountableIncome(row) && !isSplitBillRow(row))) continue;
        out.push({
            merchant: labelOf(row),
            amount: Number(row.amount) || 0,
            category: row.category?.trim() || 'Uncategorized',
            date: day,
        });
    }
    // The server reads at most AI_INSIGHTS_MAX_TRANSACTIONS rows: send the newest.
    if (out.length <= AUDIT_WIRE_MAX_TRANSACTIONS) return out;
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, AUDIT_WIRE_MAX_TRANSACTIONS);
}

// ── Subscriptions ────────────────────────────────────────────────────────────

/**
 * Average monthly cost of one subscription row. Weekly x 4.333 and biweekly x
 * 2.166 are the divisors the pay-cycle maths already uses (utils/payCycle.ts);
 * lib/subscriptionMath.ts rounds them to 4.33 / 2.17, a 0.1% difference that is
 * not worth a second source of truth on this screen.
 */
export function monthlyCostOfSubscription(sub: Pick<SafeToSpendSubscription, 'amount' | 'cycle'>): number {
    const amt = Math.abs(Number(sub.amount)) || 0;
    switch (sub.cycle) {
        case 'weekly': return amt * 4.333;
        case 'biweekly': return amt * 2.166;
        case 'yearly': return amt / 12;
        default: return amt;
    }
}

/** The subscription rows that cost something now, with their average monthly cost. */
function liveSubscriptions(subs: SafeToSpendSubscription[], home: string): { merchant: string; monthly: number }[] {
    return (subs ?? [])
        .filter((s) => s.is_active !== false && s.is_sample !== true)
        // A store-billed row in another currency is not addable into a home total.
        .filter((s) => !s.currency_code || s.currency_code.toUpperCase() === home.toUpperCase())
        // The user's own Stash Pro plan is not a leak to cut.
        .filter((s) => (s.merchant ?? '').trim() !== STASH_PRO_NAME)
        // A finished BNPL plan costs nothing any more.
        .filter((s) => !(s.is_bnpl === true
            && Number(s.bnpl_installment_count) > 0
            && Number(s.bnpl_installments_paid) >= Number(s.bnpl_installment_count)))
        .map((s) => ({ merchant: (s.merchant ?? '').trim() || 'Subscription', monthly: monthlyCostOfSubscription(s) }))
        .filter((s) => s.monthly > 0);
}

function summariseSubscriptions(live: { merchant: string; monthly: number }[]): AuditFactsV1['subscriptions'] {
    const monthlyTotal = live.reduce((sum, s) => sum + s.monthly, 0);
    return {
        monthlyTotal: round2(monthlyTotal),
        count: live.length,
        top: [...live]
            .sort((a, b) => b.monthly - a.monthly)
            .slice(0, 5)
            .map((s) => ({ merchant: s.merchant, monthly: round2(s.monthly) })),
    };
}

// ── Levers ───────────────────────────────────────────────────────────────────

/** Not a habit the user can dial down: fixed costs, savings, and a catch-all. */
const NON_DISCRETIONARY = new Set([
    'bills', 'housing', 'rent', 'utilities', 'subscriptions', 'savings', 'health', 'insurance',
    'mortgage', 'tax', 'taxes', 'debt', 'loan', 'loans', 'fees', 'other', 'uncategorized', 'uncategorised',
]);
const NON_DISCRETIONARY_HINT = /\b(rent|utilit|bills?|subscription|mortgage|insurance|council tax)/i;

function isDiscretionary(category: string): boolean {
    const c = category.trim().toLowerCase();
    return !!c && !NON_DISCRETIONARY.has(c) && !NON_DISCRETIONARY_HINT.test(c);
}

/** Catch-all buckets: unknown, so they COUNT as spend toward the budget row (a lever cannot name them). */
const CATCH_ALL = new Set(['other', 'uncategorized', 'uncategorised']);

/** A fixed-cost / bill category: the lever exclusion list without its catch-alls. */
function isFixedCostCategory(category: string): boolean {
    const c = category.trim().toLowerCase();
    return !CATCH_ALL.has(c) && !!c && (NON_DISCRETIONARY.has(c) || NON_DISCRETIONARY_HINT.test(c));
}

const normName = (v: string) => v.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** True when a spend row is the charge of a subscription the user tracks (already taken off the budget). */
function isTrackedSubscriptionCharge(label: string, subscriptionNames: string[]): boolean {
    const l = normName(label);
    if (!l) return false;
    return subscriptionNames.some((n) => n === l || (n.length >= 4 && l.length >= 4 && (l.includes(n) || n.includes(l))));
}

/**
 * The trailing-30-day spend the budget row judges: countable spend outside the
 * fixed-cost categories and outside tracked subscription charges.
 */
function discretionarySpend(spendRows: Windowed['spendRows'], subscriptionNames: string[]): number {
    return spendRows.reduce((sum, { row, abs }) => {
        const category = row.category?.trim() || 'Other';
        if (isFixedCostCategory(category)) return sum;
        if (isTrackedSubscriptionCharge(labelOf(row), subscriptionNames)) return sum;
        return sum + abs;
    }, 0);
}

/** Income the savings and commitments rows may rely on, from the recorded and declared figures. */
export function resolveAuditIncome(
    declared: number,
    recorded: number,
    spend30: number,
): { income: number; source: AuditFactsV1['incomeSource']; trust: number } {
    const P = Math.max(0, Number.isFinite(declared) ? declared : 0);
    const R = Math.max(0, Number.isFinite(recorded) ? recorded : 0);
    if (P > 0) {
        const r = R / P;
        let w: number;
        if (r <= RECORDED_TRUST_NONE_LOW || r >= RECORDED_TRUST_NONE_HIGH) w = 0;
        else if (r < RECORDED_TRUST_FULL_LOW) w = (r - RECORDED_TRUST_NONE_LOW) / (RECORDED_TRUST_FULL_LOW - RECORDED_TRUST_NONE_LOW);
        else if (r <= RECORDED_TRUST_FULL_HIGH) w = 1;
        else w = (RECORDED_TRUST_NONE_HIGH - r) / (RECORDED_TRUST_NONE_HIGH - RECORDED_TRUST_FULL_HIGH);
        return { income: P + w * (R - P), source: w >= 1 ? 'recorded' : 'profile', trust: 1 };
    }
    if (R <= 0 || spend30 <= 0) return { income: R, source: R > 0 ? 'recorded' : 'none', trust: R > 0 ? 1 : 0 };
    const share = R / spend30;
    if (share < NO_PROFILE_TRUST_START) return { income: 0, source: 'none', trust: 0 };
    const trust = clamp((share - NO_PROFILE_TRUST_START) / (NO_PROFILE_TRUST_FULL - NO_PROFILE_TRUST_START), 0, 1);
    return { income: R, source: 'recorded', trust };
}

// ── Score ────────────────────────────────────────────────────────────────────

interface ScoreParts {
    savingsRate: number | null;
    /** Trailing-30-day discretionary spend / (monthly budget - subscriptions); null without a budget. */
    budgetRatio: number | null;
    hasBudget: boolean;
    runwayDays: number | null;
    daysToPayday: number | null;
    subsShareOfIncome: number | null;
    /** 0..1: how far the income behind the savings and commitments rows is trusted (1 unless it is a small recorded figure with no declared income). */
    incomeTrust?: number;
}

export function scoreSavings(rate: number | null): number {
    if (rate == null) return 15;
    if (rate >= 0.2) return 35;
    if (rate >= 0) return 15 + (rate / 0.2) * 20;
    if (rate <= -0.2) return 0;
    return ((rate + 0.2) / 0.2) * 15;
}

export function scoreBudget(hasBudget: boolean, ratio: number | null): number {
    if (!hasBudget || ratio == null) return 10;
    if (ratio <= 1) return 25;
    if (ratio >= 1.5) return 0;
    return 25 * ((1.5 - ratio) / 0.5);
}

export function scoreRunway(runwayDays: number | null, daysToPayday: number | null): number {
    if (runwayDays == null) return 10;
    const d = Math.max(1, daysToPayday ?? 30);
    if (runwayDays >= d + 14) return 20;
    if (runwayDays >= d) return 14 + 6 * ((runwayDays - d) / 14);
    return 14 * (Math.max(0, runwayDays) / d);
}

export function scoreCommitments(share: number | null): number {
    if (share == null) return 10;
    if (share <= 0.1) return 20;
    if (share >= 0.35) return 0;
    return 20 * ((0.35 - share) / 0.25);
}

/** A finite number, or null: a NaN / Infinity input is "unknown", never a NaN score. */
const finiteOrNull = (n: number | null | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) ? n : null);

function buildBreakdown(raw: ScoreParts): AuditBreakdownRow[] {
    const p: ScoreParts = {
        ...raw,
        savingsRate: finiteOrNull(raw.savingsRate),
        budgetRatio: finiteOrNull(raw.budgetRatio),
        runwayDays: finiteOrNull(raw.runwayDays),
        daysToPayday: finiteOrNull(raw.daysToPayday),
        subsShareOfIncome: finiteOrNull(raw.subsShareOfIncome),
    };
    const trust = clamp(finiteOrNull(raw.incomeTrust) ?? 1, 0, 1);
    // An income that is only partly trusted moves a row only part of the way from its neutral points.
    const trusted = (computed: number, neutral: number) => neutral + trust * (computed - neutral);
    const rows: AuditBreakdownRow[] = [];
    const add = (key: AuditComponentKey, points: number, max: number, template: string, vars: Record<string, string> = {}) => {
        const safe = Number.isFinite(points) ? points : 0;
        rows.push({ key, points: Math.round(clamp(safe, 0, max)), max, note: fillTemplate(template, vars), template, vars });
    };

    // Savings
    if (p.savingsRate == null || trust <= 0) {
        add('savings', scoreSavings(null), 35, 'Add your income to see this');
    } else if (p.savingsRate >= 0) {
        add('savings', trusted(scoreSavings(p.savingsRate), scoreSavings(null)), 35, 'You kept {pct}% of your income', { '{pct}': String(Math.round(p.savingsRate * 100)) });
    } else {
        add('savings', trusted(scoreSavings(p.savingsRate), scoreSavings(null)), 35, 'You spent {pct}% more than you earned', { '{pct}': String(Math.round(-p.savingsRate * 100)) });
    }

    // Budget
    if (!p.hasBudget || p.budgetRatio == null) {
        add('budget', scoreBudget(false, null), 25, 'Set a budget to see this');
    } else {
        const under = Math.round((1 - p.budgetRatio) * 100);
        const over = Math.round((p.budgetRatio - 1) * 100);
        if (p.budgetRatio <= 1 && under >= 1) {
            add('budget', scoreBudget(true, p.budgetRatio), 25, '{pct}% under your budget pace', { '{pct}': String(under) });
        } else if (p.budgetRatio > 1 && over >= 1) {
            add('budget', scoreBudget(true, p.budgetRatio), 25, '{pct}% over your budget pace', { '{pct}': String(over) });
        } else {
            add('budget', scoreBudget(true, p.budgetRatio), 25, 'Right on your budget pace');
        }
    }

    // Runway
    if (p.runwayDays == null) {
        add('runway', scoreRunway(null, p.daysToPayday), 20, 'Add your balance to see this');
    } else {
        add('runway', scoreRunway(p.runwayDays, p.daysToPayday), 20, 'Your cash covers about {days} days', { '{days}': String(Math.round(p.runwayDays)) });
    }

    // Commitments
    if (p.subsShareOfIncome == null || trust <= 0) {
        add('commitments', scoreCommitments(null), 20, 'Add your income to see this');
    } else {
        add('commitments', trusted(scoreCommitments(p.subsShareOfIncome), scoreCommitments(null)), 20, 'Subscriptions take {pct}% of your income', { '{pct}': String(Math.round(p.subsShareOfIncome * 100)) });
    }
    return rows;
}

// ── Public builder ───────────────────────────────────────────────────────────

/**
 * Build the facts (and the score) for the last 30 local days. Returns
 * `ok: false` when there is too little data to score honestly.
 */
export function buildAuditFacts(input: AuditFactsInput, now: Date = new Date()): AuditFactsBuild {
    const { periodStart, periodEnd, spendRows, incomeTotal } = windowRows(input, now);
    const home = input.homeCurrency || input.currency;

    const transactionCount = spendRows.length;
    const activeDays = new Set(spendRows.map((r) => r.day)).size;
    if (transactionCount < AUDIT_MIN_TRANSACTIONS || activeDays < AUDIT_MIN_ACTIVE_DAYS) {
        return { ok: false, reason: 'insufficient_data', transactionCount, activeDays };
    }

    const spend30 = round2(spendRows.reduce((sum, r) => sum + r.abs, 0));

    // Income: recorded income where it corroborates the declared salary, the declared
    // salary where it does not, a continuous ramp between (resolveAuditIncome).
    const profileIncome = Math.max(0, Number(input.monthlyIncome) || 0);
    const resolved = resolveAuditIncome(profileIncome, incomeTotal, spend30);
    const income30 = round2(resolved.income);
    const incomeSource: AuditFactsV1['incomeSource'] = income30 > 0 ? resolved.source : 'none';
    const net30 = round2(income30 - spend30);
    const savingsRate = income30 > 0 ? (income30 - spend30) / income30 : null;

    // Categories.
    const byCategory = new Map<string, { total: number; merchants: Map<string, number> }>();
    for (const { row, abs } of spendRows) {
        const category = row.category?.trim() || 'Other';
        const entry = byCategory.get(category) ?? { total: 0, merchants: new Map<string, number>() };
        entry.total += abs;
        const label = labelOf(row);
        entry.merchants.set(label, (entry.merchants.get(label) ?? 0) + abs);
        byCategory.set(category, entry);
    }
    const categories = [...byCategory.entries()]
        .map(([category, e]) => ({ category, total: e.total, merchants: e.merchants }))
        .sort((a, b) => b.total - a.total);
    const topCategories: AuditFactsV1['topCategories'] = categories.slice(0, 5).map((c) => ({
        category: c.category,
        total: round2(c.total),
        sharePct: spend30 > 0 ? round1((c.total / spend30) * 100) : 0,
        topMerchants: [...c.merchants.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([merchant, total]) => ({ merchant, total: round2(total) })),
    }));

    const levers: AuditFactsV1['levers'] = categories
        .filter((c) => isDiscretionary(c.category) && c.total > 0)
        .slice(0, 3)
        .map((c) => ({
            category: c.category,
            monthlySpend: round2(c.total),
            perDayIfHalved: round2(c.total / 2 / AVG_DAYS_PER_MONTH),
        }));

    // Subscriptions.
    const liveSubs = liveSubscriptions(input.subscriptions, home);
    const subscriptions = summariseSubscriptions(liveSubs);

    // Budget and the safe-to-spend figure, straight from the shared engine result.
    const sts = input.safeToSpend;
    let budget: AuditFactsV1['budget'] = null;
    let daysToPayday: number | null = null;
    let safeToSpend: AuditFactsV1['safeToSpend'] = null;
    if (sts) {
        daysToPayday = Number.isFinite(sts.payCycle?.daysRemaining) ? sts.payCycle.daysRemaining : null;
        if (sts.monthlyBudget > 0 && sts.cycleBudget > 0 && sts.payCycle) {
            const totalMs = sts.payCycle.nextPayday.getTime() - sts.payCycle.cycleStart.getTime();
            const cycleDaysTotal = Math.max(1, Math.round(totalMs / 86400000));
            // daysRemaining counts today, so the day the cycle starts is day 1.
            const cycleDaysElapsed = clamp(cycleDaysTotal - sts.payCycle.daysRemaining + 1, 1, cycleDaysTotal);
            const expected = sts.cycleBudget * (cycleDaysElapsed / cycleDaysTotal);
            budget = {
                monthlyBudget: round2(sts.monthlyBudget),
                cycleBudget: round2(sts.cycleBudget),
                cycleSpent: round2(sts.cycleSpent),
                cycleDaysElapsed,
                cycleDaysTotal,
                paceRatio: expected > 0 && Number.isFinite(sts.cycleSpent) ? round2(sts.cycleSpent / expected) : null,
            };
        }
        // The hero's own precedence (an active Runway wins; a failed Runway read is
        // unknown), so the audit quotes the number the dashboard shows.
        const hero = resolveHeroFigure({
            runway: input.runway,
            runwayUnavailable: input.runwayUnavailable,
            data: {
                safeToSpend: sts.safeToSpend,
                dailyAllowance: sts.dailyAllowance,
                monthlyBudget: sts.monthlyBudget,
                payCycleDaysRemaining: sts.payCycle?.daysRemaining,
            },
        });
        if (hero.source === 'runway' && input.runway) {
            // The Runway has its own bill reserve and no goal hold or budget/cash
            // constraint to name, so those parts stay honest (0 / null).
            safeToSpend = {
                today: round2(hero.safeToSpend),
                dailyAllowance: round2(hero.dailyAllowance),
                upcomingBillsReserve: round2(input.runway.reservedForBills),
                goalReservePerDay: 0,
                limitingConstraint: null,
            };
        } else if (hero.source === 'budget') {
            safeToSpend = {
                today: round2(hero.safeToSpend),
                dailyAllowance: round2(hero.dailyAllowance),
                upcomingBillsReserve: round2(sts.upcomingBillsReserve),
                goalReservePerDay: round2(goalHoldToday(sts)),
                limitingConstraint: sts.limitingConstraint,
            };
        }
        // 'unavailable' (Runway read failed): safeToSpend stays null.
    }

    // Cash runway.
    const liquidCash = input.liquidCash != null && Number.isFinite(input.liquidCash) ? round2(input.liquidCash) : null;
    const dailySpend = spend30 / AUDIT_PERIOD_DAYS;
    const runwayDays = liquidCash != null && dailySpend > 0 ? round1(Math.max(0, liquidCash) / dailySpend) : null;

    // Goals: still to fund, soonest deadline first. `onTrack` is only claimed when it is certain.
    const today = startOfLocalDay(now);
    const goals: AuditFactsV1['goals'] = (input.goals ?? [])
        .filter((g) => !g.completed_at && !g.archived_at)
        .filter((g) => !g.currency_code || g.currency_code.toUpperCase() === home.toUpperCase())
        .map((g) => {
            const remaining = Math.max(0, (Number(g.target_amount) || 0) - (Number(g.current_amount) || 0));
            // goals.target_date is a timestamptz: read the LOCAL day it lands on
            // (goalReserve.parseTargetDay), not the leading 10 characters.
            const day = parseTargetDay(g.target_date);
            const targetDate = day ? toLocalYmd(day) : null;
            let onTrack: boolean | null = null;
            if (remaining <= 0) onTrack = true;
            else if (targetDate && targetDate < toLocalYmd(today)) onTrack = false;
            return { name: (g.name ?? '').trim() || 'Goal', remaining: round2(remaining), targetDate, onTrack };
        })
        .filter((g) => g.remaining > 0)
        .sort((a, b) => {
            if (a.targetDate && b.targetDate) return a.targetDate < b.targetDate ? -1 : a.targetDate > b.targetDate ? 1 : 0;
            if (a.targetDate) return -1;
            if (b.targetDate) return 1;
            return b.remaining - a.remaining;
        })
        .slice(0, 5);

    // Score. The budget row is the trailing 30 days of discretionary spend against
    // the monthly budget left after subscriptions (a floor of 10% of the budget keeps
    // the ratio defined when the subscriptions alone exceed it).
    let budgetRatio: number | null = null;
    if (budget != null) {
        const available = Math.max(budget.monthlyBudget - subscriptions.monthlyTotal, budget.monthlyBudget * 0.1);
        const discretionary = discretionarySpend(spendRows, liveSubs.map((s) => normName(s.merchant)).filter(Boolean));
        budgetRatio = available > 0 ? discretionary / available : null;
    }
    const breakdown = buildBreakdown({
        savingsRate,
        budgetRatio,
        hasBudget: budget != null,
        runwayDays,
        daysToPayday,
        subsShareOfIncome: income30 > 0 ? subscriptions.monthlyTotal / income30 : null,
        incomeTrust: resolved.trust,
    });
    const total = breakdown.reduce((sum, r) => sum + r.points, 0);

    const facts: AuditFactsV1 = {
        version: 1,
        currency: input.currency,
        periodDays: AUDIT_PERIOD_DAYS,
        periodStart,
        periodEnd,
        spend30,
        income30,
        incomeSource,
        net30,
        savingsRatePct: savingsRate == null ? null : round1(savingsRate * 100),
        transactionCount,
        activeDays,
        topCategories,
        subscriptions,
        budget,
        cash: { liquidCash, runwayDays, daysToPayday },
        safeToSpend,
        goals,
        score: {
            total,
            grade: gradeForScore(total),
            components: breakdown.map(({ key, points, max, note }) => ({ key, points, max, note })),
        },
        levers,
    };
    return { ok: true, facts, breakdown };
}

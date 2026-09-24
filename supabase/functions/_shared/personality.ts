// supabase/functions/_shared/personality.ts
//
// PURE, dependency-free financial-personality math. Shared by the
// `personality-engine` edge function (Deno) and unit-tested by jest
// (__tests__/personality.test.ts) the same way `_shared/lifecycleTouches.ts`
// is. Must NOT import anything Deno-only or React-Native-only so both runtimes
// can load it.
//
// Given a user's raw transaction rows + a little profile context, it learns a
// per-category spending BASELINE, derives a behavioural ARCHETYPE, detects what
// TRIGGERS overspend, and writes a templated human SUMMARY. The engine persists
// the result; the client surfaces it; Atlas/Solon speak from it.
//
// Phase 1 = "understanding" only. No budget mutation happens here — that's a
// later phase that will consume these baselines.

import { forecastMonthlySpending, type SpendingForecast } from './spendingForecast.ts';

/* ------------------------------------------------------------------ *
 * Types
 * ------------------------------------------------------------------ */

export type Archetype =
    | 'steady_saver'
    | 'tight_planner'
    | 'free_spender'
    | 'impulse_prone'
    | 'feast_or_famine'
    | 'balanced_builder'
    | 'comeback_saver'
    | 'getting_started';

export type SavingsDiscipline = 'strong' | 'building' | 'at_risk' | 'unknown';
export type IncomeVolatility = 'steady' | 'variable' | 'irregular' | 'unknown';
export type TrendDirection = 'up' | 'down' | 'flat';

export type TriggerType =
    | 'weekend'
    | 'day_of_week'
    | 'payday_week'
    | 'category_creep'
    | 'merchant_habit';

/** A single raw transaction row (subset of the `transactions` table). */
export interface RawTxn {
    amount: number | string | null | undefined; // signed: negative = expense, positive = income
    category?: string | null;
    merchant?: string | null;
    created_at: string; // ISO date or datetime
    type?: string | null;
    description?: string | null;
    bank_account_id?: string | null;
    currency_code?: string | null;
    exclude_from_budget?: boolean | null;
    is_one_off?: boolean | null;
}

export interface CategoryBaseline {
    category: string;
    mean_monthly: number;
    stddev_monthly: number;
    last_month_amount: number;
    sample_count: number; // complete months that fed the mean
    trend: TrendDirection;
    trend_pct: number; // most-recent month vs earlier-months mean, %
    forecast?: SpendingForecast;
}

export interface OverspendTrigger {
    type: TriggerType;
    /** Short fixed phrase, safe to localize via the UI string table. */
    label: string;
    /** Fully-resolved English sentence (currency + amounts already filled). */
    detail: string;
    /** 0..1 strength — used to rank and to pick the top few. */
    score: number;
}

export interface PersonalityInput {
    transactions: RawTxn[];
    /** profile.monthly_income (0 / undefined if unknown). */
    monthlyIncome?: number | null;
    /** profile.pay_day, day-of-month 1..31 (optional). */
    payDay?: number | null;
    /** Count of solon_flags raised in the last 30 days (impulse signal). */
    impulseFlagCount30d?: number | null;
    /** For the templated summary. */
    currencySymbol?: string;
    currencyCode?: string | null;
    /** ISO 'now'. Passed in so the function is deterministic + testable. */
    now: string;
    /** How many complete months back to learn the baseline from. Default 3. */
    windowMonths?: number;
}

export interface PersonalityResult {
    archetype: Archetype;
    archetype_confidence: number; // 0..1
    money_form_score: number | null; // 0..100; null while still learning
    money_form_components: MoneyFormComponents;
    summary: string;
    top_category: string | null;
    top_category_monthly: number;
    savings_rate: number; // clamped to [-1, 1]
    savings_discipline: SavingsDiscipline;
    income_volatility: IncomeVolatility;
    overspend_triggers: OverspendTrigger[];
    traits: Record<string, number>;
    baselines: CategoryBaseline[];
    data_points: number; // countable spend txns analysed
    months_observed: number; // complete months with spend
}

export interface MoneyFormComponents {
    savings: number | null;
    stability: number | null;
    control: number | null;
}

export interface MoneyFormInput {
    archetype: Archetype;
    savingsRate: number;
    savingsKnown: boolean;
    incomeVolatility: IncomeVolatility;
    spendVariability: number;
    impulseFlagCount30d: number;
    triggers: OverspendTrigger[];
    monthsObserved: number;
}

export interface MoneyFormResult {
    score: number | null;
    components: MoneyFormComponents;
}

/* ------------------------------------------------------------------ *
 * Transaction classification — mirrors lib/transactionFilters.ts so the
 * engine counts the same "real" spend/income the dashboard does. Internal
 * pot/goal moves ('Manual Stash', 'Goal') and manual 'Adjustment' rows are
 * NOT spending.
 * ------------------------------------------------------------------ */

const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

/** Match the dashboard's home-currency scope, without inventing FX rates. */
export function filterLearningTransactions(txns: RawTxn[], nowIso: string, homeCurrency?: string | null): RawTxn[] {
    const now = new Date(nowIso).getTime();
    return txns.filter(tx => {
        const when = new Date(tx.created_at).getTime();
        if (!Number.isFinite(when) || !Number.isFinite(now) || when > now) return false;
        return !(homeCurrency && tx.bank_account_id && tx.currency_code
            && tx.currency_code.toUpperCase() !== homeCurrency.toUpperCase());
    });
}

function isLinkedCardRepayment(tx: RawTxn): boolean {
    if (!tx.bank_account_id) return false;
    const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
    return /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i.test(text);
}

export function isCountableSpendTxn(tx: RawTxn): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.exclude_from_budget === true || tx.type === 'transfer' || tx.type === 'income' || isLinkedCardRepayment(tx)) return false;
    if (tx.category === 'Adjustment') return false;
    return !INTERNAL_TRANSFER_CATEGORIES.has(tx.category ?? '');
}

export function isCountableIncomeTxn(tx: RawTxn): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt <= 0) return false;
    if (tx.exclude_from_budget === true || tx.type === 'transfer' || tx.type === 'expense' || isLinkedCardRepayment(tx)) return false;
    if (tx.category === 'Adjustment') return false;
    return !INTERNAL_TRANSFER_CATEGORIES.has(tx.category ?? '');
}

/* ------------------------------------------------------------------ *
 * Date helpers (UTC, no locale) — month index = year*12 + month(0-11).
 * ------------------------------------------------------------------ */

interface Stamp {
    monthIndex: number;
    dow: number; // 0 = Sunday … 6 = Saturday
    day: number; // day of month 1..31
    valid: boolean;
}

function stampOf(iso: string): Stamp {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return { monthIndex: 0, dow: 0, day: 1, valid: false };
    return {
        monthIndex: d.getUTCFullYear() * 12 + d.getUTCMonth(),
        dow: d.getUTCDay(),
        day: d.getUTCDate(),
        valid: true,
    };
}

function daysInUtcMonth(year: number, month0: number): number {
    return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}

function mean(xs: number[]): number {
    if (xs.length === 0) return 0;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function stddev(xs: number[]): number {
    if (xs.length < 2) return 0;
    const m = mean(xs);
    const variance = xs.reduce((a, b) => a + (b - m) * (b - m), 0) / xs.length;
    return Math.sqrt(variance);
}

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, n));
}

function money(cs: string, n: number): string {
    return `${cs}${Math.round(n).toLocaleString('en-US')}`;
}

function pctLabel(n: number): string {
    return `${Math.round(n)}%`;
}

const DOW_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/* ------------------------------------------------------------------ *
 * Baselines
 * ------------------------------------------------------------------ */

interface BaselineComputation {
    baselines: CategoryBaseline[];
    monthsObserved: number; // complete months with spend (within window)
    dataPoints: number; // countable spend txns within window
    totalMeanMonthlySpend: number;
    usedProvisional: boolean; // true = derived from the partial current month only
}

/** Forecast separately from the recent baseline used by personality and drift. */
export function attachSpendingForecasts(
    txns: RawTxn[],
    nowIso: string,
    baselines: CategoryBaseline[],
    recentMonthsObserved: number,
): CategoryBaseline[] {
    const now = new Date(nowIso);
    if (!Number.isFinite(now.getTime())) return baselines;
    const currentIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const monthly = new Map<string, Map<number, number>>();
    const observed = new Set<number>();
    for (const tx of txns) {
        const spend = isCountableSpendTxn(tx);
        if ((!spend && !isCountableIncomeTxn(tx)) || tx.is_one_off === true) continue;
        const stamp = stampOf(tx.created_at);
        if (!stamp.valid || stamp.monthIndex < currentIndex - 36 || stamp.monthIndex >= currentIndex) continue;
        observed.add(stamp.monthIndex);
        if (!spend) continue;
        const category = tx.category?.trim() || 'Other';
        const months = monthly.get(category) ?? new Map<number, number>();
        months.set(stamp.monthIndex, (months.get(stamp.monthIndex) ?? 0) + Math.abs(Number(tx.amount)));
        monthly.set(category, months);
    }
    const monthName = (index: number) => `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
    const observedMonths = [...observed].sort((a, b) => a - b);
    const forecasts = new Map<string, SpendingForecast>();
    for (const [category, amounts] of monthly) {
        const observations = observedMonths.map(index => ({ month: monthName(index), amount: amounts.get(index) ?? 0 }));
        const forecast = forecastMonthlySpending(observations, monthName(currentIndex));
        if (forecast) forecasts.set(category, forecast);
    }
    const result = baselines.map(baseline => {
        const forecast = forecasts.get(baseline.category);
        forecasts.delete(baseline.category);
        // Partial current-month evidence is more relevant than a level carried
        // forward from an old, disconnected history. Missing months are not
        // observations that establish the old spending pattern still applies.
        if (baseline.sample_count === 0 && !observed.has(currentIndex - 1)) return baseline;
        return forecast ? { ...baseline, forecast } : baseline;
    });
    // A seasonal cost can be absent from the recent three-month window. Keep
    // it available to the budget without pretending it was recent spending.
    for (const [category, forecast] of forecasts) {
        if (forecast.method !== 'seasonal' || forecast.expected_amount <= 0) continue;
        result.push({
            category,
            mean_monthly: 0,
            stddev_monthly: 0,
            last_month_amount: 0,
            sample_count: recentMonthsObserved,
            trend: 'flat',
            trend_pct: 0,
            forecast,
        });
    }
    return result;
}

/**
 * Learn a per-category monthly baseline.
 *
 * Primary path: use the last `windowMonths` COMPLETE calendar months (clean,
 * unbiased). Fallback: if there are no complete months yet but the current
 * (partial) month already has enough spend, pro-rate it so a brand-new Pro user
 * still gets a provisional read (flagged via lower confidence downstream).
 */
export function computeBaselines(
    txns: RawTxn[],
    nowIso: string,
    windowMonths = 3,
): BaselineComputation {
    const now = new Date(nowIso);
    const currentMonthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const currentDay = now.getUTCDate();
    const daysThisMonth = daysInUtcMonth(now.getUTCFullYear(), now.getUTCMonth());

    const firstCompleteIndex = currentMonthIndex - windowMonths; // inclusive
    const lastCompleteIndex = currentMonthIndex - 1; // inclusive

    // category -> monthIndex -> summed spend (positive magnitude)
    const byCatMonth = new Map<string, Map<number, number>>();
    const completeMonthsWithSpend = new Set<number>();
    let dataPoints = 0;

    // current-month (partial) spend, for the provisional fallback
    const currentMonthByCat = new Map<string, number>();
    let currentMonthTxns = 0;

    for (const tx of txns) {
        if (!isCountableSpendTxn(tx) || tx.is_one_off === true) continue;
        const st = stampOf(tx.created_at);
        if (!st.valid || new Date(tx.created_at).getTime() > now.getTime()) continue;
        const cat = (tx.category && tx.category.trim()) || 'Other';
        const magnitude = Math.abs(Number(tx.amount));

        if (st.monthIndex >= firstCompleteIndex && st.monthIndex <= lastCompleteIndex) {
            let m = byCatMonth.get(cat);
            if (!m) {
                m = new Map();
                byCatMonth.set(cat, m);
            }
            m.set(st.monthIndex, (m.get(st.monthIndex) ?? 0) + magnitude);
            completeMonthsWithSpend.add(st.monthIndex);
            dataPoints += 1;
        } else if (st.monthIndex === currentMonthIndex) {
            currentMonthByCat.set(cat, (currentMonthByCat.get(cat) ?? 0) + magnitude);
            currentMonthTxns += 1;
        }
    }

    const monthsObserved = completeMonthsWithSpend.size;

    if (monthsObserved >= 1) {
        const baselines: CategoryBaseline[] = [];
        let totalMean = 0;
        for (const [cat, monthMap] of byCatMonth) {
            // Treat months in the window with activity-but-no-spend-in-this-cat as 0.
            const perMonth: number[] = [];
            for (let mi = firstCompleteIndex; mi <= lastCompleteIndex; mi++) {
                if (!completeMonthsWithSpend.has(mi)) continue; // ignore months the user was inactive
                perMonth.push(monthMap.get(mi) ?? 0);
            }
            const meanMonthly = mean(perMonth);
            if (meanMonthly <= 0) continue;
            const lastAmt = monthMap.get(lastCompleteIndex) ?? 0;
            const earlier = perMonth.slice(0, -1);
            const earlierMean = mean(earlier);
            // No activity in the latest calendar month means we have no
            // evidence of a change, rather than evidence of a 100% reduction.
            const { trend, trendPct } = completeMonthsWithSpend.has(lastCompleteIndex)
                ? trendOf(lastAmt, earlierMean)
                : { trend: 'flat' as const, trendPct: 0 };
            baselines.push({
                category: cat,
                mean_monthly: round2(meanMonthly),
                stddev_monthly: round2(stddev(perMonth)),
                last_month_amount: round2(lastAmt),
                sample_count: perMonth.length,
                trend,
                trend_pct: round2(trendPct),
            });
            totalMean += meanMonthly;
        }
        baselines.sort((a, b) => b.mean_monthly - a.mean_monthly);
        return {
            baselines,
            monthsObserved,
            dataPoints,
            totalMeanMonthlySpend: round2(totalMean),
            usedProvisional: false,
        };
    }

    // Fallback: no complete months yet. Use the current partial month, pro-rated
    // to a full month, only once there's a meaningful sample (>= 12 txns) and
    // we're past the first few noisy days.
    if (currentMonthTxns >= 12 && currentDay >= 7) {
        const scale = clamp(daysThisMonth / currentDay, 1, 2.5);
        const baselines: CategoryBaseline[] = [];
        let totalMean = 0;
        for (const [cat, amt] of currentMonthByCat) {
            const projected = amt * scale;
            if (projected <= 0) continue;
            baselines.push({
                category: cat,
                mean_monthly: round2(projected),
                stddev_monthly: 0,
                last_month_amount: round2(amt),
                sample_count: 0,
                trend: 'flat',
                trend_pct: 0,
            });
            totalMean += projected;
        }
        baselines.sort((a, b) => b.mean_monthly - a.mean_monthly);
        return {
            baselines,
            monthsObserved: 0,
            dataPoints: currentMonthTxns,
            totalMeanMonthlySpend: round2(totalMean),
            usedProvisional: true,
        };
    }

    return {
        baselines: [],
        monthsObserved: 0,
        dataPoints: currentMonthTxns,
        totalMeanMonthlySpend: 0,
        usedProvisional: false,
    };
}

function trendOf(latest: number, earlierMean: number): { trend: TrendDirection; trendPct: number } {
    if (earlierMean <= 0) return { trend: 'flat', trendPct: 0 };
    const pct = ((latest - earlierMean) / earlierMean) * 100;
    if (pct > 15) return { trend: 'up', trendPct: pct };
    if (pct < -15) return { trend: 'down', trendPct: pct };
    return { trend: 'flat', trendPct: pct };
}

/* ------------------------------------------------------------------ *
 * Income volatility
 * ------------------------------------------------------------------ */

export function computeIncome(
    txns: RawTxn[],
    nowIso: string,
    monthlyIncomeHint: number,
    windowMonths = 3,
): { monthlyIncome: number; volatility: IncomeVolatility } {
    const now = new Date(nowIso);
    const currentMonthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const firstIndex = currentMonthIndex - windowMonths;

    const byMonth = new Map<number, number>();
    for (const tx of txns) {
        if (!isCountableIncomeTxn(tx)) continue;
        const st = stampOf(tx.created_at);
        if (!st.valid) continue;
        if (st.monthIndex < firstIndex || st.monthIndex >= currentMonthIndex) continue; // complete months only
        byMonth.set(st.monthIndex, (byMonth.get(st.monthIndex) ?? 0) + Number(tx.amount));
    }

    const incomeMonths = [...byMonth.values()];
    if (incomeMonths.length >= 2) {
        const m = mean(incomeMonths);
        const cv = m > 0 ? stddev(incomeMonths) / m : 0;
        const volatility: IncomeVolatility = cv < 0.15 ? 'steady' : cv < 0.5 ? 'variable' : 'irregular';
        const monthlyIncome = monthlyIncomeHint > 0 ? monthlyIncomeHint : round2(m);
        return { monthlyIncome, volatility };
    }

    if (monthlyIncomeHint > 0) return { monthlyIncome: monthlyIncomeHint, volatility: 'steady' };
    if (incomeMonths.length === 1) return { monthlyIncome: round2(incomeMonths[0]), volatility: 'unknown' };
    return { monthlyIncome: 0, volatility: 'unknown' };
}

/* ------------------------------------------------------------------ *
 * Triggers — distributional signals over ALL window txns (complete +
 * current), since they're about WHEN/WHERE not HOW MUCH per month.
 * ------------------------------------------------------------------ */

export function detectTriggers(
    txns: RawTxn[],
    nowIso: string,
    baselines: CategoryBaseline[],
    currencySymbol: string,
    payDay: number | null | undefined,
    windowMonths = 3,
): OverspendTrigger[] {
    const now = new Date(nowIso);
    const currentMonthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth();
    const firstIndex = currentMonthIndex - windowMonths;

    let total = 0;
    let weekendTotal = 0;
    const byDow = new Array(7).fill(0) as number[];
    let paydayWindowTotal = 0;
    const byMerchant = new Map<string, { total: number; visits: number; display: string }>();

    for (const tx of txns) {
        if (!isCountableSpendTxn(tx)) continue;
        const st = stampOf(tx.created_at);
        if (!st.valid) continue;
        if (st.monthIndex < firstIndex || st.monthIndex > currentMonthIndex) continue;
        const mag = Math.abs(Number(tx.amount));
        total += mag;
        byDow[st.dow] += mag;
        if (st.dow === 0 || st.dow === 6) weekendTotal += mag;
        if (payDay && payDay > 0) {
            // Spend within ~7 days of payday (handles wrap past month end loosely).
            const delta = st.day - payDay;
            if (delta >= 0 && delta < 7) paydayWindowTotal += mag;
        }
        const raw = (tx.merchant && tx.merchant.trim()) || '';
        if (raw) {
            const key = raw.toLowerCase().replace(/\s+/g, ' ').replace(/[^a-z0-9 ]/g, '').trim();
            if (key) {
                const cur = byMerchant.get(key) ?? { total: 0, visits: 0, display: raw.trim() };
                cur.total += mag;
                cur.visits += 1;
                byMerchant.set(key, cur);
            }
        }
    }

    const triggers: OverspendTrigger[] = [];
    if (total <= 0) return triggers;

    // 1. Weekend skew — weekends are ~28.6% of days; flag if they take a much
    //    bigger share of spend.
    const weekendShare = weekendTotal / total;
    if (weekendShare >= 0.4) {
        triggers.push({
            type: 'weekend',
            label: 'Weekends',
            detail: `About ${pctLabel(weekendShare * 100)} of your spending lands on weekends — that's where your budget tends to slip.`,
            score: clamp((weekendShare - 0.286) / 0.4, 0, 1),
        });
    } else {
        // 2. Single weekday concentration (only if weekend isn't already the story).
        let topDow = 0;
        for (let i = 1; i < 7; i++) if (byDow[i] > byDow[topDow]) topDow = i;
        const dowShare = byDow[topDow] / total;
        if (dowShare >= 0.3) {
            triggers.push({
                type: 'day_of_week',
                label: DOW_NAMES[topDow],
                detail: `${DOW_NAMES[topDow]}s are your heaviest spending day — roughly ${pctLabel(dowShare * 100)} of your outgoings.`,
                score: clamp((dowShare - 0.143) / 0.4, 0, 1),
            });
        }
    }

    // 3. Payday-week splurge.
    if (payDay && payDay > 0 && paydayWindowTotal / total >= 0.4) {
        const share = paydayWindowTotal / total;
        triggers.push({
            type: 'payday_week',
            label: 'Payday week',
            detail: `Around ${pctLabel(share * 100)} of your spending happens in the week after payday — it cools off fast after that.`,
            score: clamp((share - 0.25) / 0.5, 0, 1),
        });
    }

    // 4. A category that's creeping up vs its own baseline.
    const creeper = baselines
        .filter((b) => b.trend === 'up' && b.trend_pct >= 25 && b.mean_monthly > 0)
        .sort((a, b) => b.trend_pct - a.trend_pct)[0];
    if (creeper) {
        triggers.push({
            type: 'category_creep',
            label: creeper.category,
            detail: `Your ${creeper.category} spend is up about ${pctLabel(creeper.trend_pct)} versus your usual — worth keeping an eye on.`,
            score: clamp(creeper.trend_pct / 100, 0, 1),
        });
    }

    // 5. A merchant you keep going back to.
    let topMerchant: { total: number; visits: number; display: string } | null = null;
    for (const v of byMerchant.values()) {
        if (v.visits >= 4 && (!topMerchant || v.total > topMerchant.total)) topMerchant = v;
    }
    if (topMerchant && topMerchant.total / total >= 0.12) {
        triggers.push({
            type: 'merchant_habit',
            label: topMerchant.display,
            detail: `You're a regular at ${topMerchant.display} — ${topMerchant.visits} visits and ${money(currencySymbol, topMerchant.total)} over the period.`,
            score: clamp(topMerchant.total / total, 0, 1),
        });
    }

    return triggers.sort((a, b) => b.score - a.score).slice(0, 3);
}

/* ------------------------------------------------------------------ *
 * Archetype
 * ------------------------------------------------------------------ */

interface ArchetypeInput {
    savingsRate: number;
    savingsKnown: boolean;
    incomeVolatility: IncomeVolatility;
    impulseFlagCount30d: number;
    categoryConcentration: number; // top cat / total
    spendVariability: number; // mean of per-cat (stddev/mean) — 0 = rock steady
    improving: boolean; // recent spend trending down
    monthsObserved: number;
    dataPoints: number;
    usedProvisional: boolean;
}

export function deriveArchetype(
    inp: ArchetypeInput,
): { archetype: Archetype; confidence: number } {
    // Not enough to say anything yet.
    if (inp.dataPoints < 8 || (inp.monthsObserved < 1 && !inp.usedProvisional)) {
        return { archetype: 'getting_started', confidence: 0.15 };
    }

    const lowSavings = inp.savingsKnown && inp.savingsRate < 0.05;
    const strongSavings = inp.savingsKnown && inp.savingsRate >= 0.2;
    const highImpulse = inp.impulseFlagCount30d >= 3;
    const highVolatility = inp.incomeVolatility === 'irregular' || inp.spendVariability >= 0.6;
    const concentrated = inp.categoryConcentration >= 0.45;

    let archetype: Archetype;
    if (highImpulse && (lowSavings || !inp.savingsKnown)) archetype = 'impulse_prone';
    else if (highVolatility) archetype = 'feast_or_famine';
    else if (strongSavings && inp.spendVariability < 0.35 && !concentrated) archetype = 'steady_saver';
    else if (strongSavings) archetype = 'tight_planner';
    else if (inp.improving) archetype = 'comeback_saver';
    else if (lowSavings) archetype = 'free_spender';
    else archetype = 'balanced_builder';

    // Confidence grows with observed history; provisional reads stay low.
    let confidence: number;
    if (inp.usedProvisional) confidence = 0.35;
    else if (inp.monthsObserved >= 3) confidence = 0.85;
    else if (inp.monthsObserved === 2) confidence = 0.65;
    else confidence = 0.45;
    if (inp.dataPoints < 20) confidence = Math.min(confidence, 0.6);

    return { archetype, confidence: round2(confidence) };
}

/* ------------------------------------------------------------------ *
 * Summary (templated English fallback). The AI summary, when available,
 * is produced separately (gemini-proxy `personality_summary`) and stored
 * over this; this guarantees a sensible read offline / on AI failure.
 * ------------------------------------------------------------------ */

const ARCHETYPE_OPENERS: Record<Archetype, string> = {
    steady_saver: "You're a Steady Saver — your spending stays consistent and you reliably put money aside.",
    tight_planner: "You're a Tight Planner — disciplined with money and focused on a few priorities.",
    free_spender: "You're a Free Spender — you enjoy your money, and there's room to keep a little more of it.",
    impulse_prone: "You're Impulse-Prone — quick spending decisions are where your budget tends to leak.",
    feast_or_famine: "You run Feast-or-Famine — your spending swings month to month, often with what comes in.",
    balanced_builder: "You're a Balanced Builder — steady habits with a healthy mix of spending and saving.",
    comeback_saver: "You're a Comeback Saver — your spending is trending down and your savings are recovering.",
    getting_started: "I'm still getting to know your money.",
};

export function buildSummary(
    archetype: Archetype,
    topCategory: string | null,
    topCategoryMonthly: number,
    savingsRate: number,
    savingsKnown: boolean,
    triggers: OverspendTrigger[],
    cs: string,
): string {
    if (archetype === 'getting_started') {
        return "I'm still getting to know your money. Log a few more weeks of spending and I'll map out your habits, what trips up your budget, and where you can win.";
    }
    const parts: string[] = [ARCHETYPE_OPENERS[archetype]];
    if (topCategory && topCategoryMonthly > 0) {
        parts.push(`Your biggest area is ${topCategory}, around ${money(cs, topCategoryMonthly)} a month.`);
    }
    if (savingsKnown) {
        const ratePct = pctLabel(clamp(savingsRate, -1, 1) * 100);
        if (savingsRate >= 0.2) parts.push(`You're holding onto about ${ratePct} of what comes in — keep that up.`);
        else if (savingsRate >= 0.05) parts.push(`You're keeping about ${ratePct} of what comes in; there's room to push it higher.`);
        else if (savingsRate >= 0) parts.push(`Almost all of what comes in is going out each month — let's find some breathing room.`);
        else parts.push(`You're spending more than you bring in some months — that's the first thing to steady.`);
    }
    if (triggers[0]) parts.push(triggers[0].detail);
    return parts.join(' ');
}

/* ------------------------------------------------------------------ *
 * Money Form — a deterministic 0..100 read of the habits already learned
 * by this engine. Confidence/data coverage stays separate from the score.
 * ------------------------------------------------------------------ */

export function computeMoneyForm(input: MoneyFormInput): MoneyFormResult {
    if (input.archetype === 'getting_started') {
        return {
            score: null,
            components: { savings: null, stability: null, control: null },
        };
    }

    // 20% of income retained earns the full savings score. Unknown income is
    // omitted from the aggregate rather than treating missing data as failure.
    const savings = input.savingsKnown
        ? Math.round(clamp(input.savingsRate / 0.2, 0, 1) * 100)
        : null;

    // A single/provisional month cannot establish variability, so it starts at
    // a neutral 50. With history, category variation reaches zero at CV >= .8.
    const spendStability = input.monthsObserved < 2
        ? 50
        : clamp(1 - Math.max(0, input.spendVariability) / 0.8, 0, 1) * 100;
    const incomeStability = input.incomeVolatility === 'steady'
        ? 100
        : input.incomeVolatility === 'variable'
            ? 60
            : input.incomeVolatility === 'irregular'
                ? 20
                : null;
    const stability = Math.round(
        incomeStability == null
            ? spendStability
            : spendStability * 0.7 + incomeStability * 0.3,
    );

    // Strong learned triggers and repeated Solon impulse flags lower control.
    // Neither signal alone can erase the whole pillar.
    const strongestTrigger = input.triggers.reduce(
        (strongest, trigger) => Math.max(strongest, clamp(Number(trigger.score) || 0, 0, 1)),
        0,
    );
    const triggerControl = 100 - strongestTrigger * 60;
    const impulseControl = 100 - clamp(Math.max(0, input.impulseFlagCount30d) / 5, 0, 1) * 100;
    const control = Math.round(clamp(triggerControl * 0.6 + impulseControl * 0.4, 0, 100));

    const weighted: { value: number | null; weight: number }[] = [
        { value: savings, weight: 40 },
        { value: stability, weight: 30 },
        { value: control, weight: 30 },
    ];
    const available = weighted.filter((part): part is { value: number; weight: number } => part.value != null);
    const totalWeight = available.reduce((sum, part) => sum + part.weight, 0);
    const score = totalWeight > 0
        ? Math.round(clamp(
            available.reduce((sum, part) => sum + part.value * part.weight, 0) / totalWeight,
            0,
            100,
        ))
        : null;

    return {
        score,
        components: { savings, stability, control },
    };
}

/* ------------------------------------------------------------------ *
 * Orchestrator
 * ------------------------------------------------------------------ */

export function buildPersonality(input: PersonalityInput): PersonalityResult {
    const transactions = filterLearningTransactions(input.transactions, input.now, input.currencyCode);
    const windowMonths = input.windowMonths ?? 3;
    const cs = input.currencySymbol || '$';
    const impulse = Math.max(0, Number(input.impulseFlagCount30d ?? 0) || 0);

    const base = computeBaselines(transactions, input.now, windowMonths);
    const income = computeIncome(
        transactions,
        input.now,
        Number(input.monthlyIncome ?? 0) || 0,
        windowMonths,
    );

    const topBaseline = base.baselines[0] ?? null;
    const topCategory = topBaseline?.category ?? null;
    const topCategoryMonthly = topBaseline?.mean_monthly ?? 0;

    const totalSpend = base.totalMeanMonthlySpend;
    const savingsKnown = income.monthlyIncome > 0 && totalSpend > 0;
    let savingsRate = 0;
    if (savingsKnown) savingsRate = clamp((income.monthlyIncome - totalSpend) / income.monthlyIncome, -1, 1);

    const savingsDiscipline: SavingsDiscipline = !savingsKnown
        ? 'unknown'
        : savingsRate >= 0.2
            ? 'strong'
            : savingsRate >= 0.05
                ? 'building'
                : 'at_risk';

    const categoryConcentration = totalSpend > 0 ? clamp(topCategoryMonthly / totalSpend, 0, 1) : 0;
    const spendVariability = mean(
        base.baselines
            .filter((b) => b.mean_monthly > 0)
            .map((b) => b.stddev_monthly / b.mean_monthly),
    );
    // "Improving" = total spend in the most recent complete month is down vs the
    // earlier window (proxy: a majority of categories trending down).
    const downCats = base.baselines.filter((b) => b.trend === 'down').length;
    const upCats = base.baselines.filter((b) => b.trend === 'up').length;
    const improving = base.baselines.length >= 2 && downCats > upCats;

    const triggers = detectTriggers(
        transactions,
        input.now,
        base.baselines,
        cs,
        input.payDay ?? null,
        windowMonths,
    );

    const { archetype, confidence } = deriveArchetype({
        savingsRate,
        savingsKnown,
        incomeVolatility: income.volatility,
        impulseFlagCount30d: impulse,
        categoryConcentration,
        spendVariability,
        improving,
        monthsObserved: base.monthsObserved,
        dataPoints: base.dataPoints,
        usedProvisional: base.usedProvisional,
    });

    const summary = buildSummary(
        archetype,
        topCategory,
        topCategoryMonthly,
        savingsRate,
        savingsKnown,
        triggers,
        cs,
    );
    const moneyForm = computeMoneyForm({
        archetype,
        savingsRate,
        savingsKnown,
        incomeVolatility: income.volatility,
        spendVariability,
        impulseFlagCount30d: impulse,
        triggers,
        monthsObserved: base.monthsObserved,
    });

    return {
        archetype,
        archetype_confidence: confidence,
        money_form_score: moneyForm.score,
        money_form_components: moneyForm.components,
        summary,
        top_category: topCategory,
        top_category_monthly: topCategoryMonthly,
        savings_rate: round2(savingsRate),
        savings_discipline: savingsDiscipline,
        income_volatility: income.volatility,
        overspend_triggers: triggers,
        traits: {
            category_concentration: round2(categoryConcentration),
            spend_variability: round2(spendVariability),
            impulse_flags_30d: impulse,
            monthly_spend_baseline: totalSpend,
            monthly_income: round2(income.monthlyIncome),
        },
        baselines: attachSpendingForecasts(transactions, input.now, base.baselines, base.monthsObserved),
        data_points: base.dataPoints,
        months_observed: base.monthsObserved,
    };
}

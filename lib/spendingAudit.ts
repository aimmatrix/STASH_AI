// lib/spendingAudit.ts
//
// Turns a user's real transaction history into (1) an honest spending AUDIT —
// where their money actually goes — and (2) a budget GROUNDED IN THAT BEHAVIOUR
// rather than a generic 50/30/20 template.
//
// The philosophy the product wants: meet people where they are (a budget that
// reflects how they actually live, so it's realistic and they'll stick to it),
// but nudge them toward financial responsibility (trim excess discretionary
// spend and guarantee a savings floor). Deterministic + pure → unit-testable,
// works for free users with no AI call, and also feeds the AI prompt as ground
// truth (see lib/aiService.ts + the gemini-proxy 'budget' action).

import type { StashBudgetResponse } from './aiService';
import { currencyMinorUnitFactor, roundMoney } from '../constants/Currencies';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory } from './budgetCategories';
import { isCountableIncome, isCountableSpend, isInternalTransfer } from './transactionFilters';

// ─── Category buckets ─────────────────────────────────────────────────────────
// Maps the canonical categories (constants/Categories.ts) into 50/30/20 buckets.
const NEEDS_CATEGORIES = ['Housing', 'Bills', 'Transport', 'Health', 'Food'];
const WANTS_CATEGORIES = ['Shopping', 'Entertainment', 'Subscriptions', 'Other'];
const SAVINGS_CATEGORIES = ['Savings'];

export type Bucket = 'needs' | 'wants' | 'savings';

export function bucketForCategory(category: string): Bucket {
  if (SAVINGS_CATEGORIES.includes(category)) return 'savings';
  if (NEEDS_CATEGORIES.includes(category)) return 'needs';
  return 'wants';
}

// Healthy ceilings used to flag waste / drive the responsible trim.
const WANTS_CAP_PCT = 0.30; // discretionary spend shouldn't exceed ~30% of income
const SAVINGS_FLOOR_PCT = 0.15; // aim to save at least ~15% of income
const SINGLE_CATEGORY_FLAG_PCT = 0.12; // one discretionary category >12% of income = worth a look

export interface AuditTransaction {
  id?: string;
  /** Signed amount — negative is an expense, positive is income. */
  amount: number | string;
  category?: string | null;
  merchant?: string | null;
  description?: string | null;
  created_at: string;
  /** 'income' | 'expense' | 'transfer' — when present, authoritative. */
  type?: string | null;
  is_one_off?: boolean | null;
  is_verified?: boolean | null;
  bank_account_id?: string | null;
  currency_code?: string | null;
}

export type SpendingConfidence = 'low' | 'medium' | 'high';

export interface CategorySpend {
  category: string;
  bucket: Bucket;
  /** Average spend per month across the analysed window. */
  monthlyAvg: number;
  /** Share of monthly income (0–1), or 0 when income is unknown. */
  pctOfIncome: number;
  /** Complete/provisional monthly samples used for this category. */
  sampleMonths: number;
}

export interface SpendingFlag {
  category: string;
  monthlyAvg: number;
  reason: string;
}

export interface SpendingAudit {
  /** Complete/provisional months that contributed to the baseline (min 1). */
  monthsCovered: number;
  transactionCount: number;
  confidence: SpendingConfidence;
  hasSufficientData: boolean;
  usedPartialMonth: boolean;
  /** Monthly income used for ratios (provided, else estimated from credits). */
  income: number;
  incomeWasEstimated: boolean;
  totalMonthlySpend: number;
  /** (income − spend) / income, clamped to [-1, 1]; 0 when income unknown. */
  savingsRate: number;
  byCategory: CategorySpend[]; // sorted desc by monthlyAvg
  buckets: { needs: number; wants: number; savings: number };
  recurringMonthly: number; // subscriptions + flagged-recurring
  discretionaryMonthly: number; // the wants bucket
  oneOffMonthlyReserve: number;
  flags: SpendingFlag[];
  insights: string[];
  hasData: boolean;
  /** True when the audit was reconstructed from statement category averages. */
  usesCategoryAverages?: boolean;
}

export interface SpendingAuditOptions {
  monthlyIncome?: number;
  currencySymbol?: string;
  currencyCode?: string;
  /** Exact observation window. When provided, complete calendar months are
   * used and the current partial month is handled separately. */
  analysisStart?: string;
  analysisEnd?: string;
}

export interface BudgetBuildOptions {
  currencySymbol?: string;
  currencyCode?: string;
  /** Existing limits protect fixed costs that may be paid outside tracked accounts. */
  currentBudgets?: Record<string, number>;
  /** Known recurring obligations, floored into Bills. */
  monthlyBillsNeed?: number;
  /** Monthly contribution needed for deadline goals. */
  monthlyGoalsNeed?: number;
}

const ESSENTIAL_FIXED_CATEGORIES = new Set(['Housing', 'Bills', 'Health']);
const INCOME_CATEGORY_RE = /\b(income|salary|wage|payroll|pay cheque|paycheck|benefit|pension income)\b/i;

const isExpense = (t: AuditTransaction): boolean =>
  t.type !== 'transfer' && t.type !== 'income' &&
  isCountableSpend(t);

/**
 * A positive credit categorised back to a real spend category is most likely a
 * refund/reversal, not earnings. Net it against that category instead of
 * inflating both spend and income.
 */
const merchantKey = (t: AuditTransaction): string =>
  String(t.merchant ?? t.description ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const matchingExpenseCategory = (
  t: AuditTransaction,
  expenseMerchantKeys: Set<string>,
): string | null => {
  const key = merchantKey(t);
  if (!key) return null;
  const matches = new Set(
    [...expenseMerchantKeys]
      .filter((candidate) => candidate.endsWith(`:${key}`))
      .map((candidate) => candidate.slice(0, candidate.indexOf(':'))),
  );
  return matches.size === 1 ? [...matches][0] : null;
};

const isLikelyRefund = (t: AuditTransaction, expenseMerchantKeys: Set<string>): boolean => {
  if (t.type === 'transfer' || t.type === 'expense' || Number(t.amount) <= 0) return false;
  const raw = String(t.category ?? '').trim();
  const text = `${t.merchant ?? ''} ${t.description ?? ''}`;
  if (/\b(refund|reversal|chargeback|returned)\b/i.test(text)) return true;
  if (!raw || INCOME_CATEGORY_RE.test(raw) || raw === 'Adjustment' || isInternalTransfer(raw)) return false;
  const canonical = canonicalizeTransactionCategory(raw);
  if (canonical === 'Other' || canonical === 'Savings') return false;
  const key = merchantKey(t);
  return !!key && expenseMerchantKeys.has(`${canonical}:${key}`);
};

const isIncome = (t: AuditTransaction): boolean =>
  t.type !== 'transfer' && t.type !== 'expense' &&
  isCountableIncome(t);

const monthKey = (iso: string): string => {
  // YYYY-MM without constructing a Date for "now" (kept pure/deterministic).
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[1]}-${m[2]}` : 'unknown';
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const median = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

const robustMonthly = (values: number[]): number => {
  if (values.length === 0) return 0;
  if (values.length < 3) return values.reduce((s, n) => s + n, 0) / values.length;
  return median(values);
};

const daysInUtcMonth = (d: Date): number =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();

/**
 * Audit a set of transactions into a structured view of how someone spends.
 */
export function auditSpending(
  transactions: AuditTransaction[],
  opts: SpendingAuditOptions = {},
): SpendingAudit {
  const txns = (Array.isArray(transactions) ? transactions : []).filter((t) => {
    const when = new Date(t.created_at).getTime();
    if (!Number.isFinite(when)) return false;
    const start = opts.analysisStart ? new Date(opts.analysisStart).getTime() : null;
    const end = opts.analysisEnd ? new Date(opts.analysisEnd).getTime() : null;
    return (start === null || when >= start) && (end === null || when <= end);
  });
  const expenses = txns.filter(isExpense);
  const expenseMerchantKeys = new Set<string>();
  const oneOffMerchantKeys = new Set<string>();
  for (const t of expenses) {
    const key = merchantKey(t);
    if (!key) continue;
    const category = canonicalizeTransactionCategory(t.category || 'Other');
    expenseMerchantKeys.add(`${category}:${key}`);
    if (t.is_one_off === true) oneOffMerchantKeys.add(`${category}:${key}`);
  }
  const refunds = txns.filter((t) => isLikelyRefund(t, expenseMerchantKeys));
  const refundRows = new Set(refunds);
  const transactionCount = expenses.length;

  // Canonical category → calendar month → gross regular spend. Refunds are kept
  // separately so a refund posted in a later month still reduces the category's
  // full-window baseline instead of being lost in a clamped negative month.
  const byCategoryMonth = new Map<string, Map<string, number>>();
  const refundsByCategoryMonth = new Map<string, Map<string, number>>();
  const oneOffTotals = new Map<string, number>();
  const spendMonthKeys = new Set<string>();

  const addMonthly = (
    target: Map<string, Map<string, number>>,
    category: string,
    key: string,
    delta: number,
  ) => {
    let months = target.get(category);
    if (!months) {
      months = new Map();
      target.set(category, months);
    }
    months.set(key, (months.get(key) ?? 0) + delta);
  };

  for (const t of expenses) {
    const category = canonicalizeTransactionCategory(t.category || 'Other');
    const amount = Math.abs(Number(t.amount) || 0);
    if (amount <= 0) continue;
    if (t.is_one_off === true) {
      oneOffTotals.set(category, (oneOffTotals.get(category) ?? 0) + amount);
      continue;
    }
    const key = monthKey(t.created_at);
    if (key === 'unknown') continue;
    addMonthly(byCategoryMonth, category, key, amount);
    spendMonthKeys.add(key);
  }
  for (const t of refunds) {
    const canonical = canonicalizeTransactionCategory(t.category || 'Other');
    const category = canonical === 'Other'
      ? matchingExpenseCategory(t, expenseMerchantKeys) ?? canonical
      : canonical;
    const amount = Math.abs(Number(t.amount) || 0);
    const key = merchantKey(t);
    if (key && oneOffMerchantKeys.has(`${category}:${key}`)) {
      oneOffTotals.set(category, Math.max(0, (oneOffTotals.get(category) ?? 0) - amount));
    } else {
      const refundMonth = monthKey(t.created_at);
      if (refundMonth !== 'unknown') {
        addMonthly(refundsByCategoryMonth, category, refundMonth, amount);
      }
    }
  }

  const analysisEnd = opts.analysisEnd ? new Date(opts.analysisEnd) : null;
  const currentMonthKey = analysisEnd && Number.isFinite(analysisEnd.getTime())
    ? monthKey(analysisEnd.toISOString())
    : null;
  const useCalendarBaselines = !!analysisEnd && Number.isFinite(analysisEnd.getTime());
  const completeMonthKeys: string[] = [];
  if (useCalendarBaselines && analysisEnd) {
    const configuredStart = opts.analysisStart ? new Date(opts.analysisStart) : null;
    const observedTimes = txns
      .map((t) => new Date(t.created_at).getTime())
      .filter((n) => Number.isFinite(n));
    const firstObserved = observedTimes.length > 0 ? new Date(Math.min(...observedTimes)) : analysisEnd;
    const start = configuredStart && Number.isFinite(configuredStart.getTime())
      ? configuredStart
      : firstObserved;
    const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    if (start.getTime() > cursor.getTime()) cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    const endMonth = new Date(Date.UTC(analysisEnd.getUTCFullYear(), analysisEnd.getUTCMonth(), 1));
    while (cursor < endMonth) {
      completeMonthKeys.push(monthKey(cursor.toISOString()));
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }
  const completeMonthSet = new Set(completeMonthKeys);
  const currentRegularCount = currentMonthKey
    ? expenses.filter((t) => t.is_one_off !== true && monthKey(t.created_at) === currentMonthKey).length
    : 0;
  const canProjectCurrent = !!analysisEnd && currentRegularCount >= 12 && analysisEnd.getUTCDate() >= 7;
  const usedPartialMonth = useCalendarBaselines && canProjectCurrent;

  // Legacy callers without an explicit observation range retain duration-based
  // averaging. The dashboard builder passes a range and therefore uses stable,
  // complete calendar-month samples.
  const expenseDates = expenses
    .map((t) => new Date(t.created_at).getTime())
    .filter((n) => Number.isFinite(n));
  const spanDays = expenseDates.length > 0
    ? (Math.max(...expenseDates) - Math.min(...expenseDates)) / 86_400_000
    : 0;
  const durationMonths = Math.max(1, Math.round(spanDays / 30.44));
  const monthsCovered = useCalendarBaselines
    ? Math.max(1, completeMonthKeys.length + (usedPartialMonth ? 1 : 0))
    : durationMonths;

  // Income: profile estimate wins. Otherwise use the median of complete
  // income-month totals, never the unrelated expense span.
  let income = Math.max(0, Number(opts.monthlyIncome) || 0);
  let incomeWasEstimated = false;
  if (income <= 0) {
    const incomeByMonth = new Map<string, number>();
    for (const t of txns.filter((row) => isIncome(row) && !refundRows.has(row))) {
      const key = monthKey(t.created_at);
      if (key === 'unknown') continue;
      if (useCalendarBaselines && !completeMonthSet.has(key)) continue;
      if (!useCalendarBaselines && currentMonthKey && key === currentMonthKey) continue;
      incomeByMonth.set(key, (incomeByMonth.get(key) ?? 0) + Math.abs(Number(t.amount) || 0));
    }
    const incomeMonths = [...incomeByMonth.values()].filter((n) => n > 0);
    if (incomeMonths.length >= 2) {
      income = median(incomeMonths);
      incomeWasEstimated = true;
    }
  }

  const oneOffWindowMonths = useCalendarBaselines
    ? Math.max(1, completeMonthKeys.length + (currentMonthKey ? 1 : 0))
    : monthsCovered;
  let oneOffMonthlyReserve = 0;
  const categories = new Set([
    ...byCategoryMonth.keys(),
    ...oneOffTotals.keys(),
    ...refundsByCategoryMonth.keys(),
  ]);
  const byCategory: CategorySpend[] = [];

  for (const category of categories) {
    const monthMap = byCategoryMonth.get(category) ?? new Map<string, number>();
    const refundMonthMap = refundsByCategoryMonth.get(category) ?? new Map<string, number>();
    let regularAverage = 0;
    let sampleMonths = 0;

    if (useCalendarBaselines && completeMonthKeys.length > 0) {
      const samples = completeMonthKeys.map((key) =>
        (monthMap.get(key) ?? 0) - (refundMonthMap.get(key) ?? 0));
      if (usedPartialMonth && currentMonthKey && analysisEnd) {
        const currentNet = (monthMap.get(currentMonthKey) ?? 0) - (refundMonthMap.get(currentMonthKey) ?? 0);
        const scale = clamp(daysInUtcMonth(analysisEnd) / analysisEnd.getUTCDate(), 1, 2.5);
        samples.push(currentNet * scale);
      }
      regularAverage = robustMonthly(samples);
      sampleMonths = samples.length;
    } else if (usedPartialMonth && currentMonthKey && analysisEnd) {
      const current = (monthMap.get(currentMonthKey) ?? 0) - (refundMonthMap.get(currentMonthKey) ?? 0);
      const scale = clamp(daysInUtcMonth(analysisEnd) / analysisEnd.getUTCDate(), 1, 2.5);
      regularAverage = current * scale;
      sampleMonths = 1;
    } else {
      const gross = [...monthMap.values()].reduce((s, n) => s + n, 0);
      const refunded = [...refundMonthMap.values()].reduce((s, n) => s + n, 0);
      regularAverage = (gross - refunded) / monthsCovered;
      sampleMonths = monthsCovered;
    }
    regularAverage = Math.max(0, regularAverage);

    // One-off essentials become a modest sinking-fund reserve. Discretionary
    // one-offs are deliberately excluded from the recurring budget baseline.
    const oneOffTotal = oneOffTotals.get(category) ?? 0;
    const oneOffReserve = bucketForCategory(category) === 'needs'
      ? oneOffTotal / Math.max(12, oneOffWindowMonths)
      : 0;
    oneOffMonthlyReserve += oneOffReserve;

    const monthlyAvg = regularAverage + oneOffReserve;
    if (monthlyAvg <= 0) continue;
    byCategory.push({
      category,
      bucket: bucketForCategory(category),
      monthlyAvg,
      pctOfIncome: income > 0 ? monthlyAvg / income : 0,
      sampleMonths,
    });
  }
  byCategory.sort((a, b) => b.monthlyAvg - a.monthlyAvg);

  const completeSpendMonths = useCalendarBaselines
    ? [...spendMonthKeys].filter((key) => completeMonthSet.has(key)).length
    : spendMonthKeys.size;
  const confidenceTransactions = useCalendarBaselines
    ? expenses.filter((t) => {
      const key = monthKey(t.created_at);
      return completeMonthSet.has(key) || (usedPartialMonth && key === currentMonthKey);
    }).length
    : transactionCount;
  const confidenceMonths = useCalendarBaselines
    ? completeSpendMonths + (usedPartialMonth ? 1 : 0)
    : durationMonths;
  const confidence: SpendingConfidence =
    confidenceMonths >= 3 && confidenceTransactions >= 24
      ? 'high'
      : (confidenceMonths >= 2 && confidenceTransactions >= 12) || usedPartialMonth
        ? 'medium'
        : 'low';
  const hasSufficientData = confidence !== 'low';

  const buckets = { needs: 0, wants: 0, savings: 0 };
  for (const c of byCategory) buckets[c.bucket] += c.monthlyAvg;
  const totalMonthlySpend = buckets.needs + buckets.wants;
  const savingsRate = income > 0 ? clamp((income - totalMonthlySpend) / income, -1, 1) : 0;

  const subscriptionsMonthly = byCategory.find((c) => c.category === 'Subscriptions')?.monthlyAvg ?? 0;
  const recurringMonthly = byCategory
    .filter((c) => c.category === 'Subscriptions' || c.bucket === 'needs')
    .reduce((sum, c) => sum + c.monthlyAvg, 0);

  const flags: SpendingFlag[] = [];
  if (income > 0) {
    for (const c of byCategory) {
      if (c.bucket === 'wants' && c.pctOfIncome > SINGLE_CATEGORY_FLAG_PCT) {
        flags.push({
          category: c.category,
          monthlyAvg: c.monthlyAvg,
          reason: `${Math.round(c.pctOfIncome * 100)}% of your income goes to ${c.category}`,
        });
      }
    }
    if (buckets.wants > income * WANTS_CAP_PCT) {
      flags.push({
        category: 'Discretionary',
        monthlyAvg: buckets.wants,
        reason: `Discretionary spending is ${Math.round((buckets.wants / income) * 100)}% of income (aim for under 30%)`,
      });
    }
  }

  const sym = opts.currencySymbol ?? '';
  const ccy = opts.currencyCode ?? 'GBP';
  const fmt = (n: number) => `${sym}${roundMoney(Math.max(0, n), ccy).toLocaleString()}`;
  const insights: string[] = [];
  if (byCategory.length > 0) {
    const top = byCategory[0];
    insights.push(
      income > 0
        ? `Your biggest spend is ${top.category} — ${fmt(top.monthlyAvg)}/mo (${Math.round(top.pctOfIncome * 100)}% of income).`
        : `Your biggest spend is ${top.category} — ${fmt(top.monthlyAvg)}/mo.`,
    );
  }
  if (income > 0) {
    const pct = Math.round(savingsRate * 100);
    if (savingsRate < 0) {
      insights.push(`You're spending more than you earn — about ${fmt(totalMonthlySpend - income)} over each month.`);
    } else if (savingsRate < SAVINGS_FLOOR_PCT) {
      insights.push(`You're keeping ${pct}% of your income. Nudging that toward 15–20% builds a real cushion.`);
    } else {
      insights.push(`Nice — you're keeping ${pct}% of your income. Let's lock that in.`);
    }
  }
  if (subscriptionsMonthly > 0) {
    insights.push(`Subscriptions are costing you ${fmt(subscriptionsMonthly)}/mo — worth a quick audit.`);
  }

  return {
    monthsCovered,
    transactionCount,
    confidence,
    hasSufficientData,
    usedPartialMonth,
    income,
    incomeWasEstimated,
    totalMonthlySpend,
    savingsRate,
    byCategory,
    buckets,
    recurringMonthly,
    discretionaryMonthly: buckets.wants,
    oneOffMonthlyReserve,
    flags,
    insights,
    hasData: expenses.length > 0,
  };
}

/**
 * Build a budget GROUNDED in the audit: keep essentials at roughly what they
 * actually cost, trim excess discretionary toward a savings floor, and only
 * scale everything down if the person is already spending beyond their income.
 * Returns the same StashBudgetResponse shape the rest of the app persists.
 */
export function buildBudgetFromAudit(
  audit: SpendingAudit,
  opts: BudgetBuildOptions = {},
): StashBudgetResponse {
  const sym = opts.currencySymbol ?? '';
  const ccy = opts.currencyCode ?? 'GBP';
  const minorFactor = currencyMinorUnitFactor(ccy);
  const money = (n: number) => Math.max(0, roundMoney(n, ccy));
  const income = audit.income;
  const current: Record<string, number> = {};
  for (const [category, amount] of Object.entries(opts.currentBudgets ?? {})) {
    const canonical = canonicalizeBudgetCategory(category);
    current[canonical] = (current[canonical] ?? 0) + Math.max(0, Number(amount) || 0);
  }

  const proposed = new Map<string, number>();
  for (const c of audit.byCategory) proposed.set(c.category, Math.max(0, c.monthlyAvg));

  // Protect fixed categories that may be paid from cash or an unlinked account.
  for (const category of ESSENTIAL_FIXED_CATEGORIES) {
    const saved = current[category] ?? 0;
    if (saved > 0) proposed.set(category, Math.max(saved, proposed.get(category) ?? 0));
  }

  // Sparse data is allowed to refine an existing plan, but never erase it.
  if (audit.confidence === 'low') {
    for (const [category, saved] of Object.entries(current)) {
      if (category === 'Savings') continue;
      const observed = proposed.get(category);
      proposed.set(category, observed == null ? saved : saved * 0.75 + observed * 0.25);
    }
  }

  const billsFloor = Math.max(0, Number(opts.monthlyBillsNeed) || 0);
  if (billsFloor > 0) proposed.set('Bills', Math.max(billsFloor, proposed.get('Bills') ?? 0));

  const needsCats: CategorySpend[] = [];
  const wantsCats: CategorySpend[] = [];
  for (const [category, monthlyAvg] of proposed) {
    if (category === 'Savings' || monthlyAvg <= 0) continue;
    const item: CategorySpend = {
      category,
      monthlyAvg,
      bucket: bucketForCategory(category),
      pctOfIncome: income > 0 ? monthlyAvg / income : 0,
      sampleMonths: audit.monthsCovered,
    };
    (item.bucket === 'needs' ? needsCats : wantsCats).push(item);
  }

  let needsTotal = needsCats.reduce((s, c) => s + c.monthlyAvg, 0);
  const observedWants = wantsCats.reduce((s, c) => s + c.monthlyAvg, 0);
  const observedSavings = Math.max(audit.buckets.savings, current.Savings ?? 0);
  let wantsTotal = observedWants;
  let savingsTotal = observedSavings;
  let trimmed = 0;

  if (income > 0) {
    const remainingAfterNeeds = Math.max(0, income - needsTotal);
    const goalNeed = Math.max(0, Number(opts.monthlyGoalsNeed) || 0);
    const desiredSavings = Math.max(income * SAVINGS_FLOOR_PCT, goalNeed, observedSavings);
    // Savings is goal-aware but can never exceed the cash left after essentials.
    savingsTotal = Math.min(desiredSavings, remainingAfterNeeds);

    const remainingForWants = Math.max(0, remainingAfterNeeds - savingsTotal);
    const wantsCap = income * WANTS_CAP_PCT;
    wantsTotal = Math.min(observedWants, wantsCap, remainingForWants);
    trimmed = Math.max(0, observedWants - wantsTotal);
  } else {
    // Without any trustworthy income signal, never invent extra savings.
    savingsTotal = observedSavings;
  }

  // Proportionally scale each category and reconcile currency rounding so the
  // breakdown always sums exactly to its section total.
  const scaleBucket = (cats: CategorySpend[], target: number) => {
    const actual = cats.reduce((s, c) => s + c.monthlyAvg, 0);
    if (actual <= 0 || target <= 0) return [];
    const targetMinor = Math.round(money(target) * minorFactor);
    const allocations = cats.map((c) => {
      const raw = targetMinor * (c.monthlyAvg / actual);
      const base = Math.floor(raw);
      return { category: c.category, minor: base, fraction: raw - base };
    });
    let remainder = targetMinor - allocations.reduce((s, line) => s + line.minor, 0);
    allocations.sort((a, b) => b.fraction - a.fraction);
    for (let i = 0; remainder > 0 && allocations.length > 0; i = (i + 1) % allocations.length) {
      allocations[i].minor += 1;
      remainder -= 1;
    }
    return allocations
      .filter((line) => line.minor > 0)
      .map((line) => ({ category: line.category, amount: line.minor / minorFactor }));
  };

  needsTotal = money(needsTotal);
  wantsTotal = money(wantsTotal);
  savingsTotal = money(savingsTotal);
  if (income > 0 && needsTotal <= income) {
    const roundedIncome = money(income);
    let overflow = money(needsTotal + wantsTotal + savingsTotal - roundedIncome);
    if (overflow > 0) {
      const wantsCut = Math.min(wantsTotal, overflow);
      wantsTotal = money(wantsTotal - wantsCut);
      overflow = money(overflow - wantsCut);
      if (overflow > 0) savingsTotal = money(Math.max(0, savingsTotal - overflow));
    }
  }
  const needsBreakdown = scaleBucket(needsCats, needsTotal);
  const wantsBreakdown = scaleBucket(wantsCats, wantsTotal);
  const savingsBreakdown = savingsTotal > 0 ? [{ category: 'Savings', amount: savingsTotal }] : [];

  const denom = income > 0 ? income : needsTotal + wantsTotal + savingsTotal || 1;
  const pct = (n: number) => Math.round((n / denom) * 100);

  const fmt = (n: number) => `${sym}${money(n).toLocaleString()}`;
  const confidenceLabel = audit.confidence === 'high'
    ? 'high confidence'
    : audit.confidence === 'medium'
      ? 'growing confidence'
      : 'early estimate';
  let advice = audit.usesCategoryAverages
    ? `Built from ${audit.monthsCovered} month${audit.monthsCovered === 1 ? '' : 's'} of statement spending (${confidenceLabel})`
    : `Built from ${audit.monthsCovered} month${audit.monthsCovered === 1 ? '' : 's'} and ${audit.transactionCount} purchases (${confidenceLabel})`;
  advice += income > 0 ? ` (~${fmt(audit.totalMonthlySpend)}/mo). ` : '. ';
  if (income > 0 && needsTotal > income) {
    advice += `Your tracked essentials are about ${fmt(needsTotal - income)} above income, so this needs a manual review before saving.`;
  } else if (trimmed > 50) {
    advice += `We kept your essentials, trimmed about ${fmt(trimmed)} of discretionary spend and routed it to savings (${pct(savingsTotal)}%) — realistic for how you live, but building a cushion.`;
  } else if (income <= 0) {
    advice += 'Add a monthly income estimate to get a safe savings target; for now this keeps the spending pattern only.';
  } else {
    advice += `Your essentials and lifestyle are reflected here, with ${pct(savingsTotal)}% set aside for savings. Adjust any category to fit.`;
  }

  return {
    needs: { amount: needsTotal, percentage: pct(needsTotal), breakdown: needsBreakdown },
    wants: { amount: wantsTotal, percentage: pct(wantsTotal), breakdown: wantsBreakdown },
    savings: { amount: savingsTotal, percentage: pct(savingsTotal), breakdown: savingsBreakdown },
    advice,
  };
}

/**
 * Flatten a budget into per-category monthly limits keyed by canonical category
 * (for EditBudgetModal's category_budgets rows). Same-named lines are summed.
 */
export function budgetToCategoryLimits(budget: StashBudgetResponse): Record<string, number> {
  const limits: Record<string, number> = {};
  for (const section of [budget.needs, budget.wants, budget.savings]) {
    for (const line of section.breakdown ?? []) {
      const category = canonicalizeBudgetCategory(line.category);
      limits[category] = (limits[category] || 0) + (Number(line.amount) || 0);
    }
  }
  return limits;
}

/** Compact spending summary to pass to the AI as ground truth. */
export function recentSpendingFromAudit(
  audit: SpendingAudit,
): { category: string; monthly_average: number }[] {
  return audit.byCategory.map((c) => ({ category: c.category, monthly_average: Math.round(c.monthlyAvg) }));
}

/**
 * Build an audit from PRE-AGGREGATED per-category monthly averages (e.g. the
 * `recent_spending` already computed client-side or returned by the
 * analyze-bank-statement function), without needing raw transactions. Lets the
 * AI fallback and the import path reuse the exact same budgeting logic.
 */
export function auditFromCategoryAverages(
  averages: { category: string; monthly_average: number }[],
  opts: { income?: number; monthsCovered?: number; currencySymbol?: string } = {},
): SpendingAudit {
  // Synthesise one expense per category in a single month so monthlyAvg === the
  // supplied average, then reuse auditSpending for buckets/flags/insights.
  const txns: AuditTransaction[] = (averages ?? [])
    .filter((a) => Number(a.monthly_average) > 0)
    .map((a) => ({ amount: -Math.abs(Number(a.monthly_average)), category: a.category, created_at: '2026-01-15' }));
  const audit = auditSpending(txns, { monthlyIncome: opts.income, currencySymbol: opts.currencySymbol });
  const monthsCovered = Math.max(1, Math.round(opts.monthsCovered ?? audit.monthsCovered));
  const confidence: SpendingConfidence = monthsCovered >= 3
    ? 'high'
    : monthsCovered >= 2
      ? 'medium'
      : 'low';
  return {
    ...audit,
    monthsCovered,
    // Aggregated rows represent categories, not individual purchases. Keeping
    // the synthetic row count would make the review copy claim a fake number
    // of transactions.
    transactionCount: 0,
    confidence,
    hasSufficientData: confidence !== 'low',
    usesCategoryAverages: true,
  };
}

export interface StatementBudgetSection {
  total?: number;
  categories?: Record<string, number>;
}

export interface StatementSuggestedBudget {
  needs?: StatementBudgetSection;
  wants?: StatementBudgetSection;
  savings?: StatementBudgetSection;
}

export interface GroundedStatementBudget {
  budget: StashBudgetResponse;
  confidence: SpendingConfidence;
  monthsCovered: number;
}

/**
 * Shared statement-import transform used by onboarding and the in-app importer.
 * The analyzer reports observed spend; this turns it into a realistic plan by
 * preserving essentials, limiting discretionary spend, and creating a savings
 * target when income is known.
 */
export function groundStatementBudget(
  suggestedBudget: StatementSuggestedBudget | null | undefined,
  opts: {
    income?: number;
    monthsCovered?: number;
    currencySymbol?: string;
    currencyCode?: string;
  } = {},
): GroundedStatementBudget | null {
  if (!suggestedBudget) return null;
  const currencyCode = opts.currencyCode ?? 'GBP';

  const fallbackCategory: Record<Bucket, string> = {
    needs: 'Bills',
    wants: 'Other',
    savings: 'Savings',
  };
  const averages = (['needs', 'wants', 'savings'] as const).flatMap((bucket) => {
    const section = suggestedBudget[bucket];
    const categoryRows = Object.entries(section?.categories ?? {})
      .map(([category, amount]) => ({
        category,
        monthly_average: roundMoney(Math.max(0, Number(amount) || 0), currencyCode),
      }))
      .filter((row) => row.monthly_average > 0);

    if (categoryRows.length > 0) return categoryRows;
    const total = roundMoney(Math.max(0, Number(section?.total) || 0), currencyCode);
    return total > 0
      ? [{ category: fallbackCategory[bucket], monthly_average: total }]
      : [];
  });

  if (averages.length === 0) return null;

  const audit = auditFromCategoryAverages(averages, {
    income: Math.max(0, Number(opts.income) || 0),
    monthsCovered: opts.monthsCovered,
    currencySymbol: opts.currencySymbol,
  });
  return {
    budget: buildBudgetFromAudit(audit, {
      currencySymbol: opts.currencySymbol,
      currencyCode,
    }),
    confidence: audit.confidence,
    monthsCovered: audit.monthsCovered,
  };
}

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
import { isForeignCurrencyRow, monthlyAmountOf, type SubscriptionLike } from './subscriptionMath';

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
const WANTS_CAP_PCT = 0.30; // discretionary spend above ~30% of income is flagged in the audit
// One rebalance asks for at most this much less of any flexible category.
// Bigger cuts read as a diet plan and get abandoned; income can still force more.
const MAX_GRADUAL_CUT_PCT = 0.25;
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
  /** Known rent and other bills, separated to avoid counting rent twice. */
  monthlyObligationFloors?: Partial<Record<'Housing' | 'Bills', number>>;
  /** Monthly contribution needed for deadline goals. */
  monthlyGoalsNeed?: number;
  /**
   * Spending already signed up for, per canonical category (tracked
   * subscriptions, live BNPL plans): see committedMonthlyByCategory. A
   * category is never budgeted below it and a cut never touches it.
   */
  committedMonthly?: Partial<Record<string, number>>;
  /**
   * Rebalance: a saved limit is where the plan starts, and logging less than
   * it never cuts it (most spending here is logged by hand). Each line starts
   * at the larger of what they set and what we saw them spend (with sparse
   * data, a gradual step toward what we saw). The part above tracked spending
   * gives way only when income can't cover the plan and its promised savings,
   * and it goes first; the gradual savings step touches logged wants only.
   * Build from spending leaves this off: there they asked for lines that
   * follow their spending.
   */
  keepSavedLimits?: boolean;
}

/**
 * Tracked subscriptions and live BNPL plans as monthly amounts per canonical
 * budget category (a row without one counts as Subscriptions). Inactive,
 * sample, finished-BNPL and foreign-currency rows are left out: a floor must
 * never overstate what is committed, and raw foreign amounts are not additive.
 */
export function committedMonthlyByCategory(
  subs: (SubscriptionLike & {
    category?: string | null;
    is_active?: boolean | null;
    is_sample?: boolean | null;
    is_bnpl?: boolean | null;
    bnpl_installment_count?: number | null;
    bnpl_installments_paid?: number | null;
  })[] | null | undefined,
  homeCurrency: string,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const sub of subs ?? []) {
    if (sub.is_active === false || sub.is_sample === true) continue;
    if (isForeignCurrencyRow(sub, homeCurrency)) continue;
    if (sub.is_bnpl && (sub.bnpl_installment_count ?? 0) > 0
      && (sub.bnpl_installment_count ?? 0) - (sub.bnpl_installments_paid ?? 0) <= 0) continue;
    const monthly = monthlyAmountOf(sub);
    if (!(monthly > 0)) continue;
    // Same mapper as the spending the floor has to cover.
    const category = canonicalizeTransactionCategory(sub.category || 'Subscriptions');
    if (category === 'Savings') continue;
    out[category] = Math.round(((out[category] ?? 0) + monthly) * 100) / 100;
  }
  return out;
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
          reason: `${Math.round(c.pctOfIncome * 100)}% of your money goes to ${c.category}`,
        });
      }
    }
    if (buckets.wants > income * WANTS_CAP_PCT) {
      flags.push({
        category: 'Discretionary',
        monthlyAvg: buckets.wants,
        reason: `Discretionary spending is ${Math.round((buckets.wants / income) * 100)}% of your money (aim for under 30%)`,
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
        ? `Your biggest spend is ${top.category} — ${fmt(top.monthlyAvg)}/mo (${Math.round(top.pctOfIncome * 100)}% of your money).`
        : `Your biggest spend is ${top.category} — ${fmt(top.monthlyAvg)}/mo.`,
    );
  }
  if (income > 0) {
    const pct = Math.round(savingsRate * 100);
    if (savingsRate < 0) {
      insights.push(`You're spending more than comes in — about ${fmt(totalMonthlySpend - income)} over each month.`);
    } else if (savingsRate < SAVINGS_FLOOR_PCT) {
      insights.push(`You're keeping ${pct}% of what comes in. Nudging that toward 15–20% builds a real cushion.`);
    } else {
      insights.push(`Nice — you're keeping ${pct}% of what comes in. Let's lock that in.`);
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
 * Every note "Build from spending" can show in the budget editor. Fixed English
 * sources: the editor translates each one, then fills its {tokens} (a filled-in
 * string never matches a translation key). constants/i18n/budgetNotesStrings.ts
 * translates them all.
 */
export const BUILD_FROM_SPENDING_NOTES = {
  noHistory: 'No spending history yet. Log or import some transactions, then try again.',
  needMoreHistoryOne: 'I need a little more history before replacing your budget safely. You have 1 tracked purchase; keep logging and try again after a few weeks.',
  needMoreHistory: 'I need a little more history before replacing your budget safely. You have {count} tracked purchases; keep logging and try again after a few weeks.',
  failed: 'Could not analyse your spending right now. Please try again.',
  builtFromOneMonth: 'Built from 1 month and {count} purchases ({confidence}).',
  builtFromMonths: 'Built from {months} months and {count} purchases ({confidence}).',
  overIncome: "Your essentials and the bills you've signed up for come to about {amount} more than comes in, so this needs a manual review before saving.",
  noIncome: 'Add a rough monthly figure for what comes in to get a safe savings target; for now this keeps the spending pattern only.',
  essentialsAndCommittedStay: "Essentials and the {amount} you've signed up for each month stay as they are.",
  essentialsStay: 'Essentials stay as they are.',
  committedStays: "The {amount} you've signed up for each month stays as it is.",
  trimToSave: 'To save {amount} a month ({pct}%), this plans about {trimmed} less spending; the biggest change is {category} {from} → {to}.',
  trimOverspend: "Spending is more than what's left after essentials, so this plans about {trimmed} less; the biggest change is {category} {from} → {to}.",
  firstStep: 'That is a first step toward saving {amount} a month.',
  fits: 'Your spending already fits with {amount} saved ({pct}%).',
  spare: 'That leaves {amount} a month spare: keep it as a buffer or move it to a goal.',
} as const;

/** The audit's confidence, as the first note sentence names it. */
export const BUILD_CONFIDENCE_LABELS: Record<SpendingConfidence, string> = {
  high: 'high confidence',
  medium: 'growing confidence',
  low: 'early estimate',
};

/** One sentence of a "Build from spending" note. */
export interface BuildNotePart {
  text: (typeof BUILD_FROM_SPENDING_NOTES)[keyof typeof BUILD_FROM_SPENDING_NOTES];
  /** Filled as given: amounts, counts. */
  tokens?: Record<string, string>;
  /** Values that are English sources themselves (a category, a confidence
   *  label): translated before they are filled. */
  sourceTokens?: Record<string, string>;
}

/** The note as one string. `translate` defaults to English; the editor passes
 *  translateUiString. */
export function fillBuildNote(parts: BuildNotePart[], translate: (source: string) => string = (s) => s): string {
  return parts.map((part) => {
    const values: Record<string, string> = { ...part.tokens };
    for (const [token, source] of Object.entries(part.sourceTokens ?? {})) values[token] = translate(source);
    return Object.entries(values).reduce((text, [token, value]) => text.split(token).join(value), translate(part.text));
  }).join(' ');
}

/**
 * Build a budget GROUNDED in the audit: keep essentials at roughly what they
 * actually cost, trim excess discretionary toward a savings floor, and only
 * scale everything down if the person is already spending beyond their income.
 * Returns the same StashBudgetResponse shape the rest of the app persists, plus
 * the advice as translatable sentences (`advice` is the English fill).
 */
export function buildBudgetFromAudit(
  audit: SpendingAudit,
  opts: BudgetBuildOptions = {},
): StashBudgetResponse & { adviceParts: BuildNotePart[] } {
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
  const tracked = new Map(proposed);
  const proposedBefore = (category: string) => proposed.get(category) ?? 0;

  // Protect fixed categories that may be paid from cash or an unlinked account.
  for (const category of ESSENTIAL_FIXED_CATEGORIES) {
    const saved = current[category] ?? 0;
    if (saved > 0) proposed.set(category, Math.max(saved, proposed.get(category) ?? 0));
  }

  // Sparse data is allowed to refine an existing plan, but never erase it.
  if (audit.confidence === 'low') {
    for (const [category, saved] of Object.entries(current)) {
      if (category === 'Savings') continue;
      // Fixed commitments were already protected above. Blending a rent
      // increase with an older limit would invent a cheaper bill.
      if (ESSENTIAL_FIXED_CATEGORIES.has(category)) continue;
      // A £0 row is an unset category (the editor saves all ten), not a plan
      // to spend nothing: blending it would quarter what they really spend.
      if (saved <= 0) continue;
      const observed = proposed.get(category);
      proposed.set(category, observed == null ? saved : saved * 0.75 + observed * 0.25);
    }
  }

  // No tracked spending in a budgeted category is not evidence the money goes
  // unspent: most spending here is logged by hand, and cash or an unlinked
  // account never shows up at all. Keep the line as they set it, at any
  // confidence. A rebalance goes further and never cuts a line for logging
  // less than it (keepSavedLimits). (Proposing what was logged took one
  // account's Other from £2,500 to nothing, and a no-income plan with it.)
  for (const [category, saved] of Object.entries(current)) {
    if (category === 'Savings' || saved <= 0) continue;
    const planned = proposed.get(category);
    if (planned == null || (opts.keepSavedLimits && saved > planned)) proposed.set(category, saved);
  }

  const billsFloor = Math.max(0, Number(opts.monthlyBillsNeed) || 0);
  if (billsFloor > 0) proposed.set('Bills', Math.max(billsFloor, proposed.get('Bills') ?? 0));
  for (const category of ['Housing', 'Bills'] as const) {
    const floor = Number(opts.monthlyObligationFloors?.[category]);
    if (Number.isFinite(floor) && floor > 0) {
      proposed.set(category, Math.max(floor, proposed.get(category) ?? 0));
    }
  }

  // Signed-up spending is a floor: the plan can't be cheaper than the bills
  // already on their way, and a cut below never touches it.
  const committed: Record<string, number> = {};
  for (const [category, amount] of Object.entries(opts.committedMonthly ?? {})) {
    const floor = Math.max(0, Number(amount) || 0);
    const canonical = canonicalizeBudgetCategory(category);
    if (floor <= 0 || canonical === 'Savings') continue;
    committed[canonical] = (committed[canonical] ?? 0) + floor;
  }
  for (const [category, floor] of Object.entries(committed)) {
    proposed.set(category, Math.max(floor, proposed.get(category) ?? 0));
  }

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
  let savingsTarget = 0;

  // What a line holds beyond evidence gives way first when money is short:
  // for wants, anything above signed-up costs; for needs, anything above the
  // spending tracked there (a kept or saved limit). Fixed costs, obligation
  // floors and tracked essentials never do. Otherwise an untracked Food limit
  // could squeeze real spending to 0, or read as bills costing more than income.
  const needsFlex = needsCats.map((c) => (ESSENTIAL_FIXED_CATEGORIES.has(c.category)
    ? 0
    : Math.max(0, c.monthlyAvg - Math.max(tracked.get(c.category) ?? 0, committed[c.category] ?? 0))));
  const needsFlexTotal = needsFlex.reduce((s, n) => s + n, 0);

  if (income > 0) {
    const remainingAfterNeeds = Math.max(0, income - (needsTotal - needsFlexTotal));
    const goalNeed = Math.max(0, Number(opts.monthlyGoalsNeed) || 0);
    savingsTarget = Math.min(Math.max(income * SAVINGS_FLOOR_PCT, goalNeed, observedSavings), remainingAfterNeeds);
    // Goal deadlines and a savings line the person set themselves are promises,
    // funded in full like income is. Only the generic 15% target is gradual.
    const promisedSavings = Math.min(Math.max(goalNeed, observedSavings), remainingAfterNeeds);

    // Cut only what the plan needs: first to fit inside income, then to reach
    // the savings target. Spending that already fits is left as it is (the old
    // blanket 30%-of-income cap cut a third off everything and assigned the
    // freed money to nothing). The savings step is gradual; fitting income is not.
    const wantsFlex = wantsCats.map((c) => Math.max(0, c.monthlyAvg - (committed[c.category] ?? 0)));
    const spendAboveHardNeeds = needsFlexTotal + observedWants;
    const mustCut = Math.max(0, spendAboveHardNeeds + promisedSavings - remainingAfterNeeds);
    const wantedCut = Math.max(0, spendAboveHardNeeds + savingsTarget - remainingAfterNeeds);
    // Take `amount` from the pool in proportion to each line's share of it.
    const trimPool = (pool: { c: CategorySpend; share: number }[], amount: number): number => {
      const total = pool.reduce((s, p) => s + p.share, 0);
      const take = Math.min(Math.max(0, amount), total);
      if (take > 0) pool.forEach((p) => { p.c.monthlyAvg -= take * (p.share / total); });
      return take;
    };
    if (opts.keepSavedLimits) {
      // What they didn't log gives way only when income can't cover the plan
      // and its promised savings, and before anything they did log. The
      // gradual savings step then touches logged wants only, as when every
      // line is logged: saving is never a reason to cut money they didn't log.
      const wantsLogged = wantsCats.map((c, i) => Math.min(
        wantsFlex[i],
        Math.max(0, (tracked.get(c.category) ?? 0) - (committed[c.category] ?? 0)),
      ));
      const unlogged = [
        ...needsCats.map((c, i) => ({ c, share: needsFlex[i] })),
        ...wantsCats.map((c, i) => ({ c, share: wantsFlex[i] - wantsLogged[i] })),
      ];
      const fromUnlogged = trimPool(unlogged, mustCut);
      const loggedTotal = wantsLogged.reduce((s, n) => s + n, 0);
      const fromLogged = trimPool(
        wantsCats.map((c, i) => ({ c, share: wantsLogged[i] })),
        Math.min(wantedCut - fromUnlogged, Math.max(mustCut - fromUnlogged, loggedTotal * MAX_GRADUAL_CUT_PCT)),
      );
      trimmed = fromUnlogged + fromLogged;
    } else {
      const flexibleTotal = needsFlexTotal + wantsFlex.reduce((s, n) => s + n, 0);
      trimmed = trimPool([
        ...needsCats.map((c, i) => ({ c, share: needsFlex[i] })),
        ...wantsCats.map((c, i) => ({ c, share: wantsFlex[i] })),
      ], Math.min(wantedCut, Math.max(mustCut, flexibleTotal * MAX_GRADUAL_CUT_PCT)));
    }
    needsTotal = needsCats.reduce((s, c) => s + c.monthlyAvg, 0);
    wantsTotal = wantsCats.reduce((s, c) => s + c.monthlyAvg, 0);
    // Savings is goal-aware but can never exceed the cash left after spending.
    savingsTotal = Math.min(savingsTarget, Math.max(0, income - needsTotal - wantsTotal));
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
  if (income > 0) {
    // Rounding (or commitments beyond income) must never plan savings the
    // income can't fund. Spending lines stay: they are what it really costs.
    let overflow = money(needsTotal + wantsTotal + savingsTotal - money(income));
    if (overflow > 0) {
      const fromSavings = Math.min(savingsTotal, overflow);
      savingsTotal = money(savingsTotal - fromSavings);
      overflow = money(overflow - fromSavings);
    }
    // A rounding penny comes off wants; a real shortfall (commitments beyond
    // income) stays visible and the advice asks for a manual review.
    if (overflow > 0 && overflow <= 0.05) wantsTotal = money(Math.max(0, wantsTotal - overflow));
  }
  const needsBreakdown = scaleBucket(needsCats, needsTotal);
  const wantsBreakdown = scaleBucket(wantsCats, wantsTotal);
  const savingsBreakdown = savingsTotal > 0 ? [{ category: 'Savings', amount: savingsTotal }] : [];

  const denom = income > 0 ? income : needsTotal + wantsTotal + savingsTotal || 1;
  const pct = (n: number) => Math.round((n / denom) * 100);

  const fmt = (n: number) => `${sym}${money(n).toLocaleString()}`;
  const N = BUILD_FROM_SPENDING_NOTES;
  const parts: BuildNotePart[] = [{
    text: audit.monthsCovered === 1 ? N.builtFromOneMonth : N.builtFromMonths,
    tokens: { '{months}': String(audit.monthsCovered), '{count}': String(audit.transactionCount) },
    sourceTokens: { '{confidence}': BUILD_CONFIDENCE_LABELS[audit.confidence] },
  }];
  const committedTotal = Object.values(committed).reduce((sum, n) => sum + n, 0);
  const leftOver = income > 0 ? money(income - needsTotal - wantsTotal - savingsTotal) : 0;
  if (income > 0 && needsTotal + wantsTotal > income + 0.01) {
    parts.push({ text: N.overIncome, tokens: { '{amount}': fmt(needsTotal + wantsTotal - income) } });
  } else if (income <= 0) {
    parts.push({ text: N.noIncome });
  } else {
    // Needs give way too now (a limit above what was logged), so only say they
    // stay when none moved.
    const needsMoved = needsCats.some((c) => proposedBefore(c.category) - c.monthlyAvg > 0.5);
    if (!needsMoved) {
      parts.push(committedTotal > 0
        ? { text: N.essentialsAndCommittedStay, tokens: { '{amount}': fmt(committedTotal) } }
        : { text: N.essentialsStay });
    } else if (committedTotal > 0) {
      parts.push({ text: N.committedStays, tokens: { '{amount}': fmt(committedTotal) } });
    }
    if (trimmed > 0.5) {
      const biggest = [...needsCats, ...wantsCats]
        .map((c) => ({ c, cut: proposedBefore(c.category) - c.monthlyAvg }))
        .sort((a, b) => b.cut - a.cut)[0];
      const change = {
        tokens: { '{trimmed}': fmt(trimmed), '{from}': fmt(proposedBefore(biggest.c.category)), '{to}': fmt(biggest.c.monthlyAvg) },
        sourceTokens: { '{category}': biggest.c.category },
      };
      parts.push(savingsTotal > 0.5
        ? { text: N.trimToSave, ...change, tokens: { ...change.tokens, '{amount}': fmt(savingsTotal), '{pct}': String(pct(savingsTotal)) } }
        : { text: N.trimOverspend, ...change });
      if (savingsTotal + 0.5 < savingsTarget) {
        parts.push({ text: N.firstStep, tokens: { '{amount}': fmt(savingsTarget) } });
      }
    } else {
      parts.push({ text: N.fits, tokens: { '{amount}': fmt(savingsTotal), '{pct}': String(pct(savingsTotal)) } });
      if (leftOver >= 1) parts.push({ text: N.spare, tokens: { '{amount}': fmt(leftOver) } });
    }
  }

  return {
    needs: { amount: needsTotal, percentage: pct(needsTotal), breakdown: needsBreakdown },
    wants: { amount: wantsTotal, percentage: pct(wantsTotal), breakdown: wantsBreakdown },
    savings: { amount: savingsTotal, percentage: pct(savingsTotal), breakdown: savingsBreakdown },
    advice: fillBuildNote(parts),
    adviceParts: parts,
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
  const monthsCovered = Math.max(1, opts.monthsCovered ?? audit.monthsCovered);
  return {
    ...audit,
    monthsCovered,
    confidence: monthsCovered >= 3 ? 'high' : 'medium',
    hasSufficientData: true,
  };
}

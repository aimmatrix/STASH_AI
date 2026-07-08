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
import { isInternalTransfer } from './transactionFilters';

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
  /** Signed amount — negative is an expense, positive is income. */
  amount: number;
  category?: string | null;
  created_at: string;
  /** 'income' | 'expense' | 'transfer' — when present, authoritative. */
  type?: string | null;
  is_one_off?: boolean | null;
}

export interface CategorySpend {
  category: string;
  bucket: Bucket;
  /** Average spend per month across the analysed window. */
  monthlyAvg: number;
  /** Share of monthly income (0–1), or 0 when income is unknown. */
  pctOfIncome: number;
}

export interface SpendingFlag {
  category: string;
  monthlyAvg: number;
  reason: string;
}

export interface SpendingAudit {
  /** The date span of expense rows, in months (min 1) — see auditSpending. */
  monthsCovered: number;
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
  flags: SpendingFlag[];
  insights: string[];
  hasData: boolean;
}

// Manual balance Adjustment rows (reconciliations) and internal transfers
// (Manual Stash / Goal — moves to savings, not spending) must not pollute the
// audit's spend/income totals. Mirrors isCountableSpend / isCountableIncome.
const isReconciliationOrTransfer = (category: string | null | undefined): boolean =>
  category === 'Adjustment' || isInternalTransfer(category);

const isExpense = (t: AuditTransaction): boolean => {
  if (t.type === 'transfer') return false;
  if (isReconciliationOrTransfer(t.category)) return false;
  if (t.type === 'expense') return true;
  if (t.type === 'income') return false;
  return Number(t.amount) < 0; // untyped: infer from sign
};

const isIncome = (t: AuditTransaction): boolean => {
  if (t.type === 'transfer') return false;
  if (isReconciliationOrTransfer(t.category)) return false;
  if (t.type === 'income') return true;
  if (t.type === 'expense') return false;
  return Number(t.amount) > 0;
};

const monthKey = (iso: string): string => {
  // YYYY-MM without constructing a Date for "now" (kept pure/deterministic).
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? '');
  return m ? `${m[1]}-${m[2]}` : 'unknown';
};

const round = (n: number) => Math.max(0, Math.round(n));
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Audit a set of transactions into a structured view of how someone spends.
 */
export function auditSpending(
  transactions: AuditTransaction[],
  opts: { monthlyIncome?: number; currencySymbol?: string } = {},
): SpendingAudit {
  const txns = Array.isArray(transactions) ? transactions : [];
  const expenses = txns.filter(isExpense);

  const months = new Set<string>();
  for (const t of txns) {
    const k = monthKey(t.created_at);
    if (k !== 'unknown') months.add(k);
  }

  // monthsCovered drives every monthly-average calculation below. Derived
  // from the actual date SPAN of expense rows, not the count of distinct
  // YYYY-MM keys touched — a 90-day window straddles 4 partial calendar
  // months (e.g. 3 days of month 1, full months 2-3, a few days of month 4),
  // so counting keys inflated the divisor and deflated every monthly average
  // by ~25%. Expense rows only (not `txns`/income) so a lone stray credit at
  // the edge of the window can't stretch the span with zero matching spend.
  const expenseDates = expenses
    .map((t) => new Date(t.created_at).getTime())
    .filter((n) => Number.isFinite(n));
  const spanDays = expenseDates.length > 0
    ? (Math.max(...expenseDates) - Math.min(...expenseDates)) / (1000 * 60 * 60 * 24)
    : 0;
  const monthsCovered = Math.max(1, Math.round(spanDays / 30.44));

  // Income: prefer the figure the app already knows; otherwise estimate from credits.
  let income = Math.max(0, Number(opts.monthlyIncome) || 0);
  let incomeWasEstimated = false;
  if (income <= 0) {
    const credits = txns.filter(isIncome).reduce((s, t) => s + Math.abs(Number(t.amount) || 0), 0);
    // Only estimate from credits when we have ≥2 distinct months — averaging a
    // single month (or corrupted dates) would treat a one-off deposit as a
    // recurring monthly income and inflate every downstream ratio.
    if (credits > 0 && months.size >= 2) {
      income = credits / monthsCovered;
      incomeWasEstimated = true;
    }
  }

  // Per-category totals → monthly averages.
  const totals: Record<string, number> = {};
  for (const t of expenses) {
    const cat = (t.category && t.category.trim()) || 'Other';
    totals[cat] = (totals[cat] || 0) + Math.abs(Number(t.amount) || 0);
  }

  const byCategory: CategorySpend[] = Object.entries(totals)
    .map(([category, total]) => {
      const monthlyAvg = total / monthsCovered;
      return {
        category,
        bucket: bucketForCategory(category),
        monthlyAvg,
        pctOfIncome: income > 0 ? monthlyAvg / income : 0,
      };
    })
    .sort((a, b) => b.monthlyAvg - a.monthlyAvg);

  const buckets = { needs: 0, wants: 0, savings: 0 };
  for (const c of byCategory) buckets[c.bucket] += c.monthlyAvg;

  // "Spending" is needs + wants only. Money the user moves to Savings is saved,
  // not spent — counting it here would double-count it and deflate the savings
  // rate (since savingsRate already credits everything not spent on needs/wants).
  const totalMonthlySpend = buckets.needs + buckets.wants;
  const savingsRate = income > 0 ? clamp((income - totalMonthlySpend) / income, -1, 1) : 0;

  const subscriptionsMonthly = byCategory.find((c) => c.category === 'Subscriptions')?.monthlyAvg ?? 0;
  const recurringMonthly =
    subscriptionsMonthly +
    expenses
      .filter((t) => t.is_one_off === false && (t.category || 'Other') !== 'Subscriptions')
      .reduce((s, t) => s + Math.abs(Number(t.amount) || 0), 0) /
      monthsCovered;

  // ── Waste / responsibility flags ──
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

  // ── Plain-language insights ──
  const sym = opts.currencySymbol ?? '';
  const fmt = (n: number) => `${sym}${round(n).toLocaleString()}`;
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
    income,
    incomeWasEstimated,
    totalMonthlySpend,
    savingsRate,
    byCategory,
    buckets,
    recurringMonthly,
    discretionaryMonthly: buckets.wants,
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
  opts: { currencySymbol?: string } = {},
): StashBudgetResponse {
  const sym = opts.currencySymbol ?? '';
  const income = audit.income;

  const needsCats = audit.byCategory.filter((c) => c.bucket === 'needs');
  const wantsCats = audit.byCategory.filter((c) => c.bucket === 'wants');

  let needsTotal = audit.buckets.needs;
  let wantsTotal = audit.buckets.wants;
  let savingsTotal = Math.max(0, audit.buckets.savings);
  let trimmed = 0;

  if (income > 0) {
    // If essentials alone blow the budget, scale every bucket down proportionally
    // so the plan is at least internally feasible.
    if (needsTotal > income) {
      const scale = income / needsTotal;
      needsTotal *= scale;
      wantsTotal *= scale;
    }
    const leftover = Math.max(0, income - needsTotal);
    const savingsFloor = Math.min(leftover, income * SAVINGS_FLOOR_PCT);
    // Trim discretionary so there's room for the savings floor; savings absorbs the trim.
    const wantsBudget = Math.max(0, Math.min(wantsTotal, leftover - savingsFloor));
    trimmed = Math.max(0, wantsTotal - wantsBudget);
    wantsTotal = wantsBudget;
    savingsTotal = Math.max(savingsTotal, leftover - wantsTotal);
  } else if (savingsTotal <= 0) {
    // No income signal: keep actuals, seed a light 10% savings target off spend.
    savingsTotal = Math.round((needsTotal + wantsTotal) * 0.1);
  }

  // Proportionally scale each category's actual spend into its bucket budget.
  const scaleBucket = (cats: CategorySpend[], target: number) => {
    const actual = cats.reduce((s, c) => s + c.monthlyAvg, 0);
    if (actual <= 0) return cats.map((c) => ({ category: c.category, amount: 0 }));
    const k = target / actual;
    return cats.map((c) => ({ category: c.category, amount: round(c.monthlyAvg * k) }));
  };

  const needsBreakdown = needsCats.length
    ? scaleBucket(needsCats, needsTotal)
    : [{ category: 'Housing', amount: round(needsTotal) }];
  const wantsBreakdown = wantsCats.length
    ? scaleBucket(wantsCats, wantsTotal)
    : [{ category: 'Shopping', amount: round(wantsTotal) }];
  const savingsBreakdown = [{ category: 'Savings', amount: round(savingsTotal) }];

  const denom = income > 0 ? income : needsTotal + wantsTotal + savingsTotal || 1;
  const pct = (n: number) => Math.round((n / denom) * 100);

  const fmt = (n: number) => `${sym}${round(n).toLocaleString()}`;
  let advice = `Built from your last ${audit.monthsCovered} month${audit.monthsCovered === 1 ? '' : 's'} of spending`;
  advice += income > 0 ? ` (~${fmt(audit.totalMonthlySpend)}/mo). ` : '. ';
  if (trimmed > 50) {
    advice += `We kept your essentials, trimmed about ${fmt(trimmed)} of discretionary spend and routed it to savings (${pct(savingsTotal)}%) — realistic for how you live, but building a cushion.`;
  } else {
    advice += `Your essentials and lifestyle are reflected here, with ${pct(savingsTotal)}% set aside for savings. Adjust any category to fit.`;
  }

  return {
    needs: { amount: round(needsTotal), percentage: pct(needsTotal), breakdown: needsBreakdown },
    wants: { amount: round(wantsTotal), percentage: pct(wantsTotal), breakdown: wantsBreakdown },
    savings: { amount: round(savingsTotal), percentage: pct(savingsTotal), breakdown: savingsBreakdown },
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
      limits[line.category] = (limits[line.category] || 0) + (Number(line.amount) || 0);
    }
  }
  return limits;
}

/** Compact spending summary to pass to the AI as ground truth. */
export function recentSpendingFromAudit(
  audit: SpendingAudit,
): { category: string; monthly_average: number }[] {
  return audit.byCategory.map((c) => ({ category: c.category, monthly_average: round(c.monthlyAvg) }));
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
  return { ...audit, monthsCovered: Math.max(1, opts.monthsCovered ?? audit.monthsCovered) };
}

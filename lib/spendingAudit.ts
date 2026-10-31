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
import { currencyFractionDigits, currencyMinorUnitFactor, roundMoney } from '../constants/Currencies';
import { canonicalizeBudgetCategory, canonicalizeTransactionCategory } from './budgetCategories';
import { isCountableIncome, isCountableSpend, isForeignLinkedTxn, isInternalTransfer } from './transactionFilters';
import { isForeignCurrencyRow, monthlyAmountOf, type SubscriptionLike } from './subscriptionMath';
import { NAME_SEPARATOR } from './nameSeparators';

// ─── Category buckets ─────────────────────────────────────────────────────────
// Maps the canonical categories (constants/Categories.ts) into 50/30/20 buckets.
const NEEDS_CATEGORIES = ['Housing', 'Bills', 'Transport', 'Health', 'Food'];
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
  exclude_from_budget?: boolean | null;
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

/**
 * Which months the baseline could actually see (calendar mode). A month with no
 * records at all after logging began is UNKNOWN, not a month of spending
 * nothing: it is left out of the baseline instead of averaging in £0.
 */
export interface SpendingCoverage {
  /** Complete months from when logging began up to last month. */
  windowMonths: number;
  /** Of those, months with at least one spending record. */
  observedMonths: number;
  /** Months in the window with no records at all. */
  unknownMonths: number;
  /** Latest spending record, ISO; null without any. */
  lastRecordAt: string | null;
  /** Nothing logged for STALE_AFTER_DAYS before the analysis end. */
  stale: boolean;
}

/**
 * Where the audit's income figure came from. History is never confirmed cash:
 * 'history_irregular' averages every observed month (months without income
 * count as £0), and `unknownMonths` are months with no records to tell.
 */
export interface IncomeBasis {
  source: 'profile' | 'history' | 'history_irregular' | 'none';
  /** Complete observed months that showed income (history only). */
  monthsWithIncome: number;
  /** Complete observed months considered (history only). */
  observedMonths: number;
  /** Complete months with no records at all, so no evidence either way. */
  unknownMonths: number;
}

/**
 * One large Housing or Bills payment with no repeat yet, which the person is
 * asked about instead of it being quietly reshaped. Housing (a first rent
 * payment) is kept at face value as a month's cost until they mark it one-off.
 * Bills is spread over a year as before (an annual licence, a one-off bill: the
 * 2026-09-29 rule that one big entry is not a permanent floor) and they are asked
 * to add it as a bill if it repeats.
 */
export interface ProvisionalCharge {
  category: string;
  name: string;
  amount: number;
  date: string;
  treatment: 'monthly' | 'spread';
}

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
  /** Calendar mode only (an analysis window was given). */
  coverage?: SpendingCoverage;
  incomeBasis?: IncomeBasis;
  provisionalCharges?: ProvisionalCharge[];
}

export interface SpendingAuditOptions {
  monthlyIncome?: number;
  currencySymbol?: string;
  currencyCode?: string;
  /** Exact observation window. When provided, complete calendar months are
   * used and the current partial month is handled separately. */
  analysisStart?: string;
  analysisEnd?: string;
  /**
   * Transaction ids that are past payments of a known commitment (a bill or
   * subscription the plan adds itself, lib/budgetInputs matchCommitmentCharges).
   * They are left out of category spending so the bill is not counted twice, and
   * refunds of them are not netted against other spending. They still show the
   * month was logged.
   */
  commitmentChargeIds?: ReadonlySet<string>;
}

export interface BudgetBuildOptions {
  currencySymbol?: string;
  currencyCode?: string;
  /** Existing limits protect fixed costs that may be paid outside tracked accounts. */
  currentBudgets?: Record<string, number>;
  /**
   * @deprecated Callers without the shared inventory only. Known recurring
   * obligations, floored into Bills. App callers pass every commitment in
   * `committedMonthly` (lib/budgetInputs) instead.
   */
  monthlyBillsNeed?: number;
  /** @deprecated As monthlyBillsNeed: rent and other bills, floored separately. */
  monthlyObligationFloors?: Partial<Record<'Housing' | 'Bills', number>>;
  /** Monthly contribution needed for deadline goals. */
  monthlyGoalsNeed?: number;
  /**
   * Money already promised each month, per canonical category: subscriptions,
   * BNPL plans, the user's own bills, standalone recurring payments
   * (lib/budgetInputs budgetCommittedMonthly sums each distinct commitment
   * once). A category is never budgeted below it and a cut never touches it.
   */
  committedMonthly?: Partial<Record<string, number>>;
  /**
   * The audit's history had each commitment's past payments taken out
   * (SpendingAuditOptions.commitmentChargeIds), so a category's spending and its
   * commitments are separate money and ADD: £120 of bills and a separate £30
   * subscription in Bills is £150, and next month's rent is not added on top of
   * the same rent's past payments. Without it a commitment is a floor under
   * spending that may already include it.
   */
  commitmentsSeparateFromSpending?: boolean;
  /**
   * The generic savings aim as a share of income when no goal or saved Savings
   * line asks for more (default 0.15). A starting point, not a rule: it is only
   * ever reached gradually, and the note says so.
   */
  savingsAimPct?: number;
  /**
   * A saved limit is where the plan starts, and logging less than it never
   * cuts it (most spending here is logged by hand). Each line starts at the
   * larger of what they set and what we saw them spend (with sparse data, a
   * gradual step toward what we saw), and rises to any signed-up subscription
   * cost. The part above tracked spending gives way only when income can't
   * cover the plan and its promised savings, and it goes first; the gradual
   * savings step touches logged wants only. Rebalance and Build from spending
   * both turn this on whenever there is a saved plan; with no saved plan there
   * is nothing to keep and the lines follow the spending.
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
    out[category] = roundMoney((out[category] ?? 0) + monthly, homeCurrency);
  }
  return out;
}

const ESSENTIAL_FIXED_CATEGORIES = new Set(['Housing', 'Bills', 'Health']);

/**
 * The budget category of a bill that has no category of its own (an
 * obligation, a standalone recurring payment, a planned expense): Housing for
 * rent and mortgages, Bills for everything else. One rule for Build and
 * Rebalance; a bill matched to its past payments takes their category instead
 * (lib/budgetInputs).
 */
export function commitmentCategoryFromName(name: string | null | undefined): 'Housing' | 'Bills' {
  const text = name ?? '';
  // Renting a car or a tool is not a home ("Car rental", "Van hire rent").
  if (/\b(car|van|vehicle|bike|scooter|equipment|tools?|tv|television)\b/i.test(text)) return 'Bills';
  // The keyword rules match "rent" inside "current" and "parents": a Housing
  // answer needs a whole Housing word.
  if (/\b(rent|mortgage)\b/i.test(text)) return 'Housing';
  return canonicalizeBudgetCategory(text) === 'Housing'
    && /\b(rents?|rental|housing|home|property|board|accommodation|landlord|lettings?|lodging)\b/i.test(text)
    ? 'Housing' : 'Bills';
}

/** Money in a sentence: whole amounts as they are, anything else with the
 *  currency's decimals ("£86.20", not "£86.2"). */
export function moneyText(amount: number, currencyCode: string): string {
  const rounded = roundMoney(amount, currencyCode);
  if (Number.isInteger(rounded)) return rounded.toLocaleString();
  const digits = currencyFractionDigits(currencyCode);
  return rounded.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** Inputs must already be converted to the budget's currency. Housing has its
 * own floor: also putting rent in Bills reserves the same cost twice. */
export function budgetObligationFloors(rows: { name?: string | null; amount: number }[]): Record<'Housing' | 'Bills', number> {
  const floors = { Housing: 0, Bills: 0 };
  for (const row of rows) {
    if (!Number.isFinite(row.amount) || row.amount < 0) throw new Error('Invalid obligation amount');
    floors[commitmentCategoryFromName(row.name)] += row.amount;
  }
  return floors;
}

const INCOME_CATEGORY_RE = /\b(income|salary|wage|payroll|pay cheque|paycheck|benefit|pension income)\b/i;

const isExpense = (t: AuditTransaction): boolean =>
  t.type !== 'transfer' && t.type !== 'income' &&
  isCountableSpend(t);

/**
 * A positive credit categorised back to a real spend category is most likely a
 * refund/reversal, not earnings. Net it against that category instead of
 * inflating both spend and income.
 */
// Words split as bill names do (lib/nameSeparators), so an Arabic or Cyrillic
// payee has a key too (it used to be the empty key and was never grouped,
// refunded or matched to its bill). An empty merchant falls back to the description.
const MERCHANT_SEPARATORS = new RegExp(`${NAME_SEPARATOR}+`, 'g');
const merchantKey = (t: Pick<AuditTransaction, 'merchant' | 'description'>): string =>
  String(t.merchant || t.description || '').toLowerCase().replace(MERCHANT_SEPARATORS, ' ').trim();

/** The payee key the audit groups spending by (lib/budgetInputs matches bills on it). */
export const transactionMerchantKey = merchantKey;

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
  if (!m) return 'unknown';
  // Months are UTC months: a time written with another offset (00:30+01:00 on
  // 1 Oct is 30 Sep in UTC) is read as its instant, like every other row.
  if (/[+-](?!00:?00$)\d\d:?\d\d$/.test(iso)) {
    const d = new Date(iso);
    if (Number.isFinite(d.getTime())) return d.toISOString().slice(0, 7);
  }
  return `${m[1]}-${m[2]}`;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const minOf = (values: number[]): number => values.reduce((m, n) => (n < m ? n : m), Infinity);
const maxOf = (values: number[]): number => values.reduce((m, n) => (n > m ? n : m), -Infinity);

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

// A partial month is scaled up to a full one by days in month / days observed,
// never past this. The first tracked month needs at least MIN_FIRST_MONTH_DAYS
// observed days to count at all.
const MAX_PARTIAL_SCALE = 2.5;
const MIN_FIRST_MONTH_DAYS = 10;
// Single-entry spike: fewer than SPIKE_MIN_MONTHS months of a category's own
// spending, one entry >= SPIKE_SHARE of its total and >= SPIKE_TYPICAL_MULTIPLE
// times the typical (median) purchase goes to the one-off reserve.
const SPIKE_MIN_MONTHS = 2;
const SPIKE_SHARE = 0.8;
const SPIKE_TYPICAL_MULTIPLE = 3;
// A spike in Housing is more likely a first rent payment than a one-off: it
// stays at face value for a month and asks, instead of being spread over a
// year. A Bills spike is spread but asked about too (see ProvisionalCharge).
const CONFIRM_BEFORE_ANNUALIZING = new Set(['Housing']);
const ASK_ABOUT_SPIKES = new Set(['Housing', 'Bills']);
// Nothing logged for this long before the analysis end = the evidence is stale.
const STALE_AFTER_DAYS = 45;
// Income in fewer than this share of observed months = irregular income.
const REGULAR_INCOME_SHARE = 0.75;
// …and a typical month at least this share of the average month.
const REGULAR_INCOME_MEDIAN_SHARE = 0.8;

const daysInUtcMonth = (d: Date): number =>
  new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();

/**
 * Audit a set of transactions into a structured view of how someone spends.
 */
export function auditSpending(
  transactions: AuditTransaction[],
  opts: SpendingAuditOptions = {},
): SpendingAudit {
  // A row delivered twice (same id) counts once.
  const seenIds = new Set<string>();
  const txns = (Array.isArray(transactions) ? transactions : []).filter((t) => {
    if (t.id != null) {
      const id = String(t.id);
      if (seenIds.has(id)) return false;
      seenIds.add(id);
    }
    if (!Number.isFinite(Number(t.amount)) || t.exclude_from_budget === true ||
        isForeignLinkedTxn(t, opts.currencyCode)) return false;
    const when = new Date(t.created_at).getTime();
    if (!Number.isFinite(when)) return false;
    const start = opts.analysisStart ? new Date(opts.analysisStart).getTime() : null;
    const end = opts.analysisEnd ? new Date(opts.analysisEnd).getTime() : null;
    return (start === null || when >= start) && (end === null || when <= end);
  });
  const allExpenses = txns.filter(isExpense);
  // Past payments of a commitment the plan adds itself: out of spending, still
  // evidence that the month was logged (see SpendingAuditOptions).
  const chargeIds = opts.commitmentChargeIds;
  const isCommitmentCharge = (t: AuditTransaction) => !!chargeIds && !!t.id && chargeIds.has(t.id);
  const expenses = allExpenses.filter((t) => !isCommitmentCharge(t));
  const expenseMerchantKeys = new Set<string>();
  const oneOffMerchantKeys = new Set<string>();
  // Largest past bill payment per payee: a refund up to that size is the bill's.
  const commitmentChargeMax = new Map<string, number>();
  for (const t of allExpenses) {
    const key = merchantKey(t);
    if (!key) continue;
    const category = canonicalizeTransactionCategory(t.category || 'Other');
    expenseMerchantKeys.add(`${category}:${key}`);
    if (isCommitmentCharge(t)) {
      const payee = `${category}:${key}`;
      commitmentChargeMax.set(payee, Math.max(commitmentChargeMax.get(payee) ?? 0, Math.abs(Number(t.amount) || 0)));
    } else if (t.is_one_off === true) oneOffMerchantKeys.add(`${category}:${key}`);
  }
  const refunds = txns.filter((t) => isLikelyRefund(t, expenseMerchantKeys));
  const refundRows = new Set(refunds);
  const transactionCount = expenses.length;

  // Canonical category → calendar month → gross regular spend. Refunds are kept
  // separately so a refund posted in a later month still reduces the category's
  // full-window baseline instead of being lost in a clamped negative month.
  const byCategoryMonth = new Map<string, Map<string, number>>();
  const refundsByCategoryMonth = new Map<string, Map<string, number>>();
  // Regular refunds one by one, so a purchase later moved to the one-off reserve
  // can take back the refunds that reversed it.
  const regularRefunds: { category: string; merchant: string; month: string; amount: number }[] = [];
  const oneOffTotals = new Map<string, number>();
  const spendMonthKeys = new Set<string>();
  // Every regular (non one-off) entry, so a one-time spike can be told apart
  // from spending that repeats once the sampled months are known.
  // `left` is what remains after refunds allocated to that purchase.
  const regularEntries: { id: number; category: string; amount: number; left: number; key: string; time: number; merchant: string; row: AuditTransaction }[] = [];
  // The same entries per payee (category:merchant), oldest first, so a refund
  // looks only at its own payee's purchases.
  const entriesByPayee = new Map<string, (typeof regularEntries)[number][]>();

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
    const entry = { id: regularEntries.length, category, amount, left: amount, key, time: new Date(t.created_at).getTime(), merchant: merchantKey(t), row: t };
    regularEntries.push(entry);
    if (entry.merchant) {
      const payee = `${category}:${entry.merchant}`;
      const list = entriesByPayee.get(payee);
      if (list) list.push(entry); else entriesByPayee.set(payee, [entry]);
    }
  }
  // Oldest refund first, so allocation does not depend on input order.
  const orderedRefunds = [...refunds].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
  for (const t of orderedRefunds) {
    const canonical = canonicalizeTransactionCategory(t.category || 'Other');
    const category = canonical === 'Other'
      ? matchingExpenseCategory(t, expenseMerchantKeys) ?? canonical
      : canonical;
    const amount = Math.abs(Number(t.amount) || 0);
    const key = merchantKey(t);
    // A refunded bill payment belongs to that bill, which the plan takes from
    // the commitment itself; netting it here would shrink unrelated spending.
    // A bigger credit from the same payee (a returned Amazon order beside Prime)
    // is an ordinary refund.
    const billCharge = key ? commitmentChargeMax.get(`${category}:${key}`) : undefined;
    if (billCharge !== undefined && amount <= billCharge * 1.05 + 1e-9) continue;
    if (key && oneOffMerchantKeys.has(`${category}:${key}`)) {
      oneOffTotals.set(category, Math.max(0, (oneOffTotals.get(category) ?? 0) - amount));
    } else {
      // A refund reverses the purchase it came from, in THAT purchase's month:
      // allocate it to earlier regular purchases from the same merchant (latest
      // first) before any month is selected, excluded or prorated, so the
      // purchase and its refund are always weighted alike. Only what no
      // purchase can absorb stays netted in the month the refund posted.
      let unallocated = amount;
      if (key) {
        const refundTime = new Date(t.created_at).getTime();
        const purchases = (entriesByPayee.get(`${category}:${key}`) ?? [])
          .filter((e) => e.left > 0 && e.time <= refundTime)
          .sort((a, b) => b.time - a.time || b.id - a.id);
        const apply = (purchase: (typeof purchases)[number]) => {
          const take = Math.min(purchase.left, unallocated);
          const months = byCategoryMonth.get(category);
          months?.set(purchase.key, Math.max(0, (months.get(purchase.key) ?? 0) - take));
          purchase.left -= take;
          unallocated -= take;
        };
        // A refund of exactly a purchase's amount reverses THAT purchase, not
        // merely the latest one: prefer an exact match (within one minor unit,
        // latest first), then fall back to latest-first partial allocation.
        const minorUnit = 1 / currencyMinorUnitFactor(opts.currencyCode ?? 'GBP');
        const exact = purchases.find((e) => Math.abs(e.left - unallocated) <= minorUnit + 1e-9);
        if (exact) {
          apply(exact);
          if (unallocated <= minorUnit + 1e-9) unallocated = 0; // rounding dust
        }
        for (const purchase of purchases) {
          if (unallocated <= 0) break;
          if (purchase.left > 0) apply(purchase);
        }
      }
      const refundMonth = monthKey(t.created_at);
      if (unallocated > 0 && refundMonth !== 'unknown') {
        addMonthly(refundsByCategoryMonth, category, refundMonth, unallocated);
        regularRefunds.push({ category, merchant: key, month: refundMonth, amount: unallocated });
      }
    }
  }

  // Once-a-month payments (rent, a subscription) are not scaled up when a month
  // is only partly observed: a payment already made in a half-tracked month is
  // the whole month's payment. A (category, merchant) is recurring when it has
  // live spending (net of allocated refunds) in two or more distinct months of
  // the tracked window and never more than one entry in any of them; weekly
  // shops at one merchant are variable spending and still scale. Entries with
  // no merchant are never recurring.
  const recurringByCategoryMonth = new Map<string, Map<string, number>>();
  {
    const perPayee = new Map<string, Map<string, { count: number; amount: number }>>();
    for (const e of regularEntries) {
      if (e.left <= 0.005) continue;
      const merchant = e.merchant;
      if (!merchant) continue;
      const payee = `${e.category}:${merchant}`;
      let months = perPayee.get(payee);
      if (!months) { months = new Map(); perPayee.set(payee, months); }
      const cell = months.get(e.key) ?? { count: 0, amount: 0 };
      cell.count += 1;
      cell.amount += e.left;
      months.set(e.key, cell);
    }
    for (const [payee, months] of perPayee) {
      if (months.size < 2 || [...months.values()].some((cell) => cell.count > 1)) continue;
      const category = payee.slice(0, payee.indexOf(':'));
      for (const [key, cell] of months) addMonthly(recurringByCategoryMonth, category, key, cell.amount);
    }
  }

  const analysisEnd = opts.analysisEnd ? new Date(opts.analysisEnd) : null;
  const currentMonthKey = analysisEnd && Number.isFinite(analysisEnd.getTime())
    ? monthKey(analysisEnd.toISOString())
    : null;
  const useCalendarBaselines = !!analysisEnd && Number.isFinite(analysisEnd.getTime());
  // Complete calendar months from the configured start. Used for income only:
  // pay logged before the first purchase is still real income evidence.
  const completeMonthKeys: string[] = [];
  // Months that are evidence of SPENDING. They start when tracking did (the
  // first regular expense, or the configured start if that is later): months
  // before it are not months of spending nothing, they are months nobody was
  // logging, and counting them as £0 dragged every median to nothing.
  const baselineMonthKeys: string[] = [];
  let firstMonth: { key: string; scale: number } | null = null;
  let trackedStart: Date | null = null;
  if (useCalendarBaselines && analysisEnd) {
    const configuredStart = opts.analysisStart ? new Date(opts.analysisStart) : null;
    const observedTimes = txns
      .map((t) => new Date(t.created_at).getTime())
      .filter((n) => Number.isFinite(n));
    // A loop, not Math.min(...rows): spreading a long history overflows the stack.
    const firstObserved = observedTimes.length > 0 ? new Date(minOf(observedTimes)) : analysisEnd;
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

    const regularTimes = regularEntries.map((e) => new Date(e.row.created_at).getTime());
    const firstRegular = regularTimes.length > 0 ? minOf(regularTimes) : null;
    trackedStart = firstRegular !== null && firstRegular > start.getTime()
      ? new Date(firstRegular)
      : start;
    const baseCursor = new Date(Date.UTC(trackedStart.getUTCFullYear(), trackedStart.getUTCMonth(), 1));
    if (trackedStart.getUTCDate() > 1) {
      // Tracking began mid-month. That month counts only when enough of it was
      // observed, scaled up like the current partial month.
      const observedDays = daysInUtcMonth(trackedStart) - trackedStart.getUTCDate() + 1;
      if (baseCursor < endMonth && observedDays >= MIN_FIRST_MONTH_DAYS) {
        const key = monthKey(baseCursor.toISOString());
        baselineMonthKeys.push(key);
        firstMonth = { key, scale: clamp(daysInUtcMonth(trackedStart) / observedDays, 1, MAX_PARTIAL_SCALE) };
      }
      baseCursor.setUTCMonth(baseCursor.getUTCMonth() + 1);
    }
    while (baseCursor < endMonth) {
      baselineMonthKeys.push(monthKey(baseCursor.toISOString()));
      baseCursor.setUTCMonth(baseCursor.getUTCMonth() + 1);
    }
  }
  const completeMonthSet = new Set(completeMonthKeys);
  const baselineMonthSet = new Set(baselineMonthKeys);
  // A month counts as evidence only when something was logged in it. A gap
  // after logging began is unknown (nothing says whether money was spent), so
  // it leaves the baseline instead of averaging in £0: three logged months and
  // six empty ones used to read as "high confidence, £0 a month".
  // A past bill payment the plan adds itself (commitmentChargeIds) is no sign
  // that everyday spending was logged: a month of only an auto-logged rent
  // payment says nothing about food, and must not read as £0 of it.
  const recordMonthSet = new Set(
    txns.filter((t) => (isExpense(t) && !isCommitmentCharge(t)) || isIncome(t)).map((t) => monthKey(t.created_at)),
  );
  const expenseMonthSet = new Set(expenses.map((t) => monthKey(t.created_at)));
  const sampleMonthKeys = baselineMonthKeys.filter((key) => expenseMonthSet.has(key));
  const lastRecordTime = expenses.reduce((latest, t) => Math.max(latest, new Date(t.created_at).getTime()), -Infinity);
  const lastRecordAt = Number.isFinite(lastRecordTime) ? new Date(lastRecordTime).toISOString() : null;
  const stale = !!analysisEnd && (lastRecordAt === null
    || analysisEnd.getTime() - lastRecordTime > STALE_AFTER_DAYS * 86_400_000);
  const currentRegularCount = currentMonthKey
    ? expenses.filter((t) => t.is_one_off !== true && monthKey(t.created_at) === currentMonthKey).length
    : 0;
  // Days of the current month actually tracked: if tracking began this month,
  // only from that day.
  const currentObservedDays = analysisEnd
    ? analysisEnd.getUTCDate() - (trackedStart && monthKey(trackedStart.toISOString()) === currentMonthKey
      ? trackedStart.getUTCDate() - 1
      : 0)
    : 0;
  const canProjectCurrent = !!analysisEnd && currentRegularCount >= 12 && currentObservedDays >= 7;
  const usedPartialMonth = useCalendarBaselines && canProjectCurrent;
  const currentScale = analysisEnd
    ? clamp(daysInUtcMonth(analysisEnd) / Math.max(1, currentObservedDays), 1, MAX_PARTIAL_SCALE)
    : 1;

  // A single big entry is not a habit. With under two months of a category's
  // own spending, one entry that is most of its total and far larger than a
  // typical purchase goes to the one-off reserve instead of the baseline, so
  // one logged £450 can't become a permanent £250-£450 a month floor.
  const movedEntries = new Set<AuditTransaction>();
  const provisionalByCategory = new Map<string, number>();
  const provisionalCharges: ProvisionalCharge[] = [];
  if (useCalendarBaselines) {
    // Only sampled months feed the baseline, so only they can supply the spike
    // candidate. With no qualifying sample at all nothing is sampled.
    const sampledKeys = (key: string): boolean => (baselineMonthKeys.length > 0
      ? baselineMonthSet.has(key) || (usedPartialMonth && key === currentMonthKey)
      : usedPartialMonth && key === currentMonthKey);
    const live = regularEntries.filter((e) => e.left > 0.005);
    const sampled = live.filter((e) => sampledKeys(e.key));
    const typical = median(sampled.map((e) => e.left));
    const perCategory = new Map<string, typeof sampled>();
    for (const e of sampled) {
      const list = perCategory.get(e.category);
      if (list) list.push(e); else perCategory.set(e.category, [e]);
    }
    // Recurrence is different: a bill paid in two months is a habit even when
    // one of those months is too sparse to project, so it counts every regular
    // entry in the tracked window, sampled or not.
    const monthsWithSpend = new Map<string, Set<string>>();
    for (const e of live) {
      const set = monthsWithSpend.get(e.category);
      if (set) set.add(e.key); else monthsWithSpend.set(e.category, new Set([e.key]));
    }
    for (const [category, entries] of perCategory) {
      if ((monthsWithSpend.get(category)?.size ?? 0) >= SPIKE_MIN_MONTHS) continue;
      const total = entries.reduce((s, e) => s + e.left, 0);
      const biggest = entries.reduce((a, b) => (b.left > a.left ? b : a));
      if (biggest.left < total * SPIKE_SHARE || biggest.left < typical * SPIKE_TYPICAL_MULTIPLE) continue;
      const months = byCategoryMonth.get(category);
      if (!months) continue;
      months.set(biggest.key, Math.max(0, (months.get(biggest.key) ?? 0) - biggest.left));
      // Refunds matched to this purchase were already taken off it (`left`), so
      // a fully refunded spike never gets here. Any refund still unallocated
      // (posted before the purchase) that names the same merchant is reconciled
      // here so it isn't netted twice.
      let unrefunded = biggest.left;
      const merchant = merchantKey(biggest.row);
      if (merchant) {
        for (const refund of regularRefunds) {
          if (unrefunded <= 0) break;
          if (refund.category !== category || refund.merchant !== merchant || refund.amount <= 0) continue;
          const take = Math.min(refund.amount, unrefunded);
          const refundMonths = refundsByCategoryMonth.get(category);
          refundMonths?.set(refund.month, Math.max(0, (refundMonths.get(refund.month) ?? 0) - take));
          refund.amount -= take;
          unrefunded -= take;
        }
      }
      const keepMonthly = CONFIRM_BEFORE_ANNUALIZING.has(category);
      if (keepMonthly) {
        // Kept as this month's cost, at face value (never scaled up as a
        // partial month), until the person says whether it repeats.
        provisionalByCategory.set(category, (provisionalByCategory.get(category) ?? 0) + unrefunded);
      } else {
        oneOffTotals.set(category, (oneOffTotals.get(category) ?? 0) + unrefunded);
      }
      if (ASK_ABOUT_SPIKES.has(category) && unrefunded > 0) {
        provisionalCharges.push({
          category,
          name: String(biggest.row.merchant || biggest.row.description || '').trim(),
          amount: unrefunded,
          date: biggest.row.created_at,
          treatment: keepMonthly ? 'monthly' : 'spread',
        });
      }
      movedEntries.add(biggest.row);
    }
    // Months whose only spend was a moved spike no longer count as spend months.
    spendMonthKeys.clear();
    for (const months of byCategoryMonth.values()) {
      for (const [key, amount] of months) if (amount > 0) spendMonthKeys.add(key);
    }
  }

  // Legacy callers without an explicit observation range retain duration-based
  // averaging. The dashboard builder passes a range and therefore uses stable,
  // calendar-month samples.
  const expenseDates = expenses
    .map((t) => new Date(t.created_at).getTime())
    .filter((n) => Number.isFinite(n));
  const spanDays = expenseDates.length > 0
    ? (maxOf(expenseDates) - minOf(expenseDates)) / 86_400_000
    : 0;
  const durationMonths = Math.max(1, Math.round(spanDays / 30.44));
  const monthsCovered = useCalendarBaselines
    ? Math.max(1, sampleMonthKeys.length + (usedPartialMonth ? 1 : 0))
    : durationMonths;

  // Income: profile estimate wins. Otherwise use the median of complete
  // income-month totals, never the unrelated expense span.
  let income = Math.max(0, Number(opts.monthlyIncome) || 0);
  let incomeWasEstimated = false;
  let incomeBasis: IncomeBasis = { source: income > 0 ? 'profile' : 'none', monthsWithIncome: 0, observedMonths: 0, unknownMonths: 0 };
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
    if (useCalendarBaselines) {
      // Coverage and variability are different things. A complete month with
      // records but no income is a month that paid nothing (it counts as £0); a
      // month with no records at all is unknown and says nothing either way.
      // Months before the first record are simply before logging began.
      const firstRecordMonth = [...recordMonthSet].filter((k) => k !== 'unknown').sort()[0];
      const incomeWindow = completeMonthKeys.filter((k) => !firstRecordMonth || k >= firstRecordMonth);
      const observed = incomeWindow.filter((k) => recordMonthSet.has(k));
      incomeBasis = {
        source: 'none',
        monthsWithIncome: incomeMonths.length,
        observedMonths: observed.length,
        unknownMonths: incomeWindow.length - observed.length,
      };
      if (incomeMonths.length >= 2) {
        incomeWasEstimated = true;
        const average = incomeMonths.reduce((s, n) => s + n, 0) / Math.max(1, observed.length);
        // Regular means paid most months AND about the same: shifts most months
        // plus three large loan instalments is irregular, and its typical month
        // (the median) ignores the instalments altogether.
        if (incomeMonths.length >= observed.length * REGULAR_INCOME_SHARE && median(incomeMonths) >= average * REGULAR_INCOME_MEDIAN_SHARE) {
          income = median(incomeMonths);
          incomeBasis.source = 'history';
        } else {
          // Irregular: the average over every observed month, not the typical
          // good month. Two £2,000 months in nine is not £2,000 a month.
          income = average;
          incomeBasis.source = 'history_irregular';
        }
      }
    } else if (incomeMonths.length >= 2) {
      income = median(incomeMonths);
      incomeWasEstimated = true;
      incomeBasis = { source: 'history', monthsWithIncome: incomeMonths.length, observedMonths: incomeMonths.length, unknownMonths: 0 };
    }
  }

  const oneOffWindowMonths = useCalendarBaselines
    ? Math.max(1, baselineMonthKeys.length + (currentMonthKey ? 1 : 0))
    : monthsCovered;
  let oneOffMonthlyReserve = 0;
  const categories = new Set([
    ...byCategoryMonth.keys(),
    ...oneOffTotals.keys(),
    ...refundsByCategoryMonth.keys(),
    ...provisionalByCategory.keys(),
  ]);
  const byCategory: CategorySpend[] = [];

  for (const category of categories) {
    const monthMap = byCategoryMonth.get(category) ?? new Map<string, number>();
    const refundMonthMap = refundsByCategoryMonth.get(category) ?? new Map<string, number>();
    let regularAverage = 0;
    let sampleMonths = 0;

    if (useCalendarBaselines && sampleMonthKeys.length > 0) {
      // Raw net per month, then a refund that outweighs its own month is carried
      // back to the earlier spend it reverses BEFORE any partial month is scaled
      // up, so scaling a purchase can't outgrow the refund that cancels it.
      // Only logged months are samples (unknown months are not £0).
      const nets = sampleMonthKeys.map((key) => (monthMap.get(key) ?? 0) - (refundMonthMap.get(key) ?? 0));
      if (usedPartialMonth && currentMonthKey) {
        nets.push((monthMap.get(currentMonthKey) ?? 0) - (refundMonthMap.get(currentMonthKey) ?? 0));
      }
      for (let i = nets.length - 1; i >= 1; i--) {
        if (nets[i] < 0) {
          nets[i - 1] += nets[i];
          nets[i] = 0;
        }
      }
      nets[0] = Math.max(0, nets[0]);
      const recurring = recurringByCategoryMonth.get(category);
      // Scale only the non-recurring part of a partial month; the recurring
      // part (already paid once) counts at face value.
      const scaleMonth = (net: number, key: string, scale: number) => {
        const face = Math.min(Math.max(0, net), recurring?.get(key) ?? 0);
        return face + (net - face) * scale;
      };
      const samples = nets.map((net, i) => {
        if (usedPartialMonth && currentMonthKey && i === nets.length - 1) {
          return scaleMonth(net, currentMonthKey, currentScale);
        }
        return firstMonth && sampleMonthKeys[i] === firstMonth.key ? scaleMonth(net, firstMonth.key, firstMonth.scale) : net;
      });
      regularAverage = robustMonthly(samples);
      sampleMonths = samples.length;
    } else if (usedPartialMonth && currentMonthKey && analysisEnd) {
      const current = (monthMap.get(currentMonthKey) ?? 0) - (refundMonthMap.get(currentMonthKey) ?? 0);
      const face = Math.min(Math.max(0, current), recurringByCategoryMonth.get(category)?.get(currentMonthKey) ?? 0);
      regularAverage = face + (current - face) * currentScale;
      sampleMonths = 1;
    } else if (useCalendarBaselines) {
      // Calendar mode with no qualifying sample (the first tracked month was too
      // short and the current month too sparse to project): no observation, not
      // a fallback to gross-window averaging that would restore the rejected
      // evidence. Saved limits are then kept by the no-observation rule.
      regularAverage = 0;
      sampleMonths = 0;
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

    const monthlyAvg = regularAverage + oneOffReserve + (provisionalByCategory.get(category) ?? 0);
    if (monthlyAvg <= 0) continue;
    byCategory.push({
      category,
      bucket: bucketForCategory(category),
      monthlyAvg,
      pctOfIncome: income > 0 ? monthlyAvg / income : 0,
      sampleMonths,
    });
  }
  byCategory.sort((a, b) => b.monthlyAvg - a.monthlyAvg || a.category.localeCompare(b.category));

  const completeSpendMonths = useCalendarBaselines
    ? [...spendMonthKeys].filter((key) => baselineMonthSet.has(key)).length
    : spendMonthKeys.size;
  const confidenceTransactions = useCalendarBaselines
    ? expenses.filter((t) => {
      if (movedEntries.has(t)) return false;
      const key = monthKey(t.created_at);
      return baselineMonthSet.has(key) || (usedPartialMonth && key === currentMonthKey);
    }).length
    : transactionCount;
  const confidenceMonths = useCalendarBaselines
    ? completeSpendMonths + (usedPartialMonth ? 1 : 0)
    : durationMonths;
  // Confidence is about completeness and recency, not only activity: a stale
  // history is an early estimate however busy it once was, and a window with
  // many unknown months is never "high".
  const coverage: SpendingCoverage | undefined = useCalendarBaselines
    ? {
      windowMonths: baselineMonthKeys.length,
      observedMonths: sampleMonthKeys.length,
      unknownMonths: baselineMonthKeys.length - sampleMonthKeys.length,
      lastRecordAt,
      stale,
    }
    : undefined;
  const wellCovered = !coverage || coverage.windowMonths === 0
    || coverage.observedMonths >= coverage.windowMonths * 0.75;
  const recent = !coverage || !coverage.stale;
  const confidence: SpendingConfidence =
    recent && wellCovered && confidenceMonths >= 3 && confidenceTransactions >= 24
      ? 'high'
      : recent && ((confidenceMonths >= 2 && confidenceTransactions >= 12) || usedPartialMonth)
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
  const fmt = (n: number) => `${sym}${moneyText(Math.max(0, n), ccy)}`;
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
    hasData: allExpenses.length > 0,
    ...(coverage ? { coverage } : {}),
    incomeBasis,
    provisionalCharges,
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
  raisedBySubscriptions: "{category} goes up from {from} to {to} to cover the subscriptions you're signed up for.",
  raisedByPayments: "{category} goes up from {from} to {to} to cover the payments you're signed up for.",
  raisedToMatchSpend: '{category} goes up from {from} to {to} to match what you actually spend.',
  keptLimits: 'Kept the limits you set.',
  goalGap: 'Your dated goals need {amount} a month more than this savings allocation; review their amounts or dates.',
  deepCut: 'To fund your goals and savings, {category} drops by {pct}% ({from} → {to}). If that is not realistic, move a goal date or lower a target.',
  savingsAim: 'Saving {pct}% is a starting aim, not a rule. Set your own Savings limit to change it.',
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

/** Any note sentence: a fixed English source plus the values filled into it. */
export type NotePart = Omit<BuildNotePart, 'text'> & { text: string };

/** The note as one string. `translate` defaults to English; the editor passes
 *  translateUiString. */
export function fillBuildNote(parts: readonly NotePart[], translate: (source: string) => string = (s) => s): string {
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

  // Money already promised each month, per category (see committedMonthly).
  const committed: Record<string, number> = {};
  for (const [category, amount] of Object.entries(opts.committedMonthly ?? {})) {
    const floor = Math.max(0, Number(amount) || 0);
    const canonical = canonicalizeBudgetCategory(category);
    if (floor <= 0 || canonical === 'Savings') continue;
    committed[canonical] = (committed[canonical] ?? 0) + floor;
  }

  const proposed = new Map<string, number>();
  for (const c of audit.byCategory) proposed.set(c.category, Math.max(0, c.monthlyAvg));
  // History without the commitments' own payments: each category is what was
  // spent there besides its bills, plus those bills (see the option's doc).
  if (opts.commitmentsSeparateFromSpending) {
    for (const [category, amount] of Object.entries(committed)) {
      proposed.set(category, (proposed.get(category) ?? 0) + amount);
    }
  }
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
  let aimDrivesSavings = false;
  // The largest share any logged line loses to goals or a saved Savings line
  // (not to fitting income): above MAX_GRADUAL_CUT_PCT the note says so.
  let deepCut: { category: string; from: number; to: number } | null = null;
  // A Savings limit the person set replaces the generic aim (the savingsAim
  // note tells them to set one to change it), lower or higher.
  const aimPct = (current.Savings ?? 0) > 0 ? 0 : clamp(Number(opts.savingsAimPct ?? SAVINGS_FLOOR_PCT) || 0, 0, 0.9);

  // Essentials never give way, to income or to savings (review 2026-10-30,
  // finding 3). A saved Food or Transport limit is the amount the person said
  // they need to live on whether or not they log it, tracked essentials are
  // what living costs, and commitments are contracts. Logging less used to make
  // a saved food allowance look spare, and a goal took all of it. When
  // essentials and commitments outgrow income the plan says so (overIncome)
  // instead of inventing a cheaper life; a goal that no longer fits is reported
  // as a goal gap. Flexible (wants) spending above its commitments is what moves.
  if (income > 0) {
    const remainingAfterNeeds = Math.max(0, income - needsTotal);
    const goalNeed = Math.max(0, Number(opts.monthlyGoalsNeed) || 0);
    savingsTarget = Math.min(Math.max(income * aimPct, goalNeed, observedSavings), remainingAfterNeeds);
    aimDrivesSavings = income * aimPct > Math.max(goalNeed, observedSavings) && savingsTarget > 0;
    // Goal deadlines and a savings line the person set themselves are promises,
    // funded in full like income is. Only the generic aim is gradual.
    const promisedSavings = Math.min(Math.max(goalNeed, observedSavings), remainingAfterNeeds);

    // Cut only what the plan needs: first to fit inside income, then to reach
    // the savings target. Spending that already fits is left as it is (the old
    // blanket 30%-of-income cap cut a third off everything and assigned the
    // freed money to nothing). The savings step is gradual; fitting income is not.
    const wantsFlex = wantsCats.map((c) => Math.max(0, c.monthlyAvg - (committed[c.category] ?? 0)));
    const incomeCut = Math.max(0, observedWants - remainingAfterNeeds);
    const mustCut = Math.max(0, observedWants + promisedSavings - remainingAfterNeeds);
    const wantedCut = Math.max(0, observedWants + savingsTarget - remainingAfterNeeds);
    const before = new Map(wantsCats.map((c) => [c.category, c.monthlyAvg]));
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
      const unlogged = wantsCats.map((c, i) => ({ c, share: wantsFlex[i] - wantsLogged[i] }));
      const fromUnlogged = trimPool(unlogged, mustCut);
      const loggedTotal = wantsLogged.reduce((s, n) => s + n, 0);
      const fromLogged = trimPool(
        wantsCats.map((c, i) => ({ c, share: wantsLogged[i] })),
        Math.min(wantedCut - fromUnlogged, Math.max(mustCut - fromUnlogged, loggedTotal * MAX_GRADUAL_CUT_PCT)),
      );
      trimmed = fromUnlogged + fromLogged;
    } else {
      const flexibleTotal = wantsFlex.reduce((s, n) => s + n, 0);
      trimmed = trimPool(
        wantsCats.map((c, i) => ({ c, share: wantsFlex[i] })),
        Math.min(wantedCut, Math.max(mustCut, flexibleTotal * MAX_GRADUAL_CUT_PCT)),
      );
    }
    // A promise (a goal date, their own Savings line) can ask for more than a
    // gradual step. That is allowed, but never silently: name the deepest cut.
    if (trimmed - incomeCut > 0.5) {
      // Only the share of each cut that funds goals and savings: the share that
      // fits income is not the goal's doing. `from` is the line after fitting
      // income, so "{from} → {to}" and the percentage describe the same cut.
      const goalShare = clamp((trimmed - incomeCut) / trimmed, 0, 1);
      for (const c of wantsCats) {
        const original = before.get(c.category) ?? 0;
        const from = original - (original - c.monthlyAvg) * (1 - goalShare);
        // One minor unit of slack for rounding, no more: 25.1% is named.
        if (from <= 0 || from - c.monthlyAvg <= from * MAX_GRADUAL_CUT_PCT + 1 / minorFactor + 1e-9) continue;
        if (!deepCut || (from - c.monthlyAvg) / from > (deepCut.from - deepCut.to) / deepCut.from) {
          deepCut = { category: c.category, from, to: c.monthlyAvg };
        }
      }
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

  const fmt = (n: number) => `${sym}${moneyText(money(n), ccy)}`;
  const N = BUILD_FROM_SPENDING_NOTES;
  const parts: BuildNotePart[] = [{
    text: audit.monthsCovered === 1 ? N.builtFromOneMonth : N.builtFromMonths,
    tokens: { '{months}': String(audit.monthsCovered), '{count}': String(audit.transactionCount) },
    sourceTokens: { '{confidence}': BUILD_CONFIDENCE_LABELS[audit.confidence] },
  }];
  const committedTotal = Object.values(committed).reduce((sum, n) => sum + n, 0);
  const leftOver = income > 0 ? money(income - needsTotal - wantsTotal - savingsTotal) : 0;
  // What changed against the plan they saved, in plain words: the biggest
  // rise (signed-up costs first, then real spending), else that it was kept.
  const finalLine = new Map<string, number>();
  for (const line of [...needsBreakdown, ...wantsBreakdown]) {
    finalLine.set(line.category, (finalLine.get(line.category) ?? 0) + line.amount);
  }
  const raises = Object.entries(current)
    .filter(([category, saved]) => category !== 'Savings' && saved > 0)
    .map(([category, saved]) => ({ category, saved, now: finalLine.get(category) ?? 0 }))
    .filter((r) => r.now - r.saved >= 1)
    .sort((a, b) => (b.now - b.saved) - (a.now - a.saved));
  const hasSavedPlan = Object.entries(current).some(([category, saved]) => category !== 'Savings' && saved > 0);
  const raisedBySubscriptions = raises.find((r) => (committed[r.category] ?? 0) > r.saved + 0.5);
  const raise = raisedBySubscriptions ?? raises[0];
  const changeNote: BuildNotePart | null = raise
    ? {
      text: raisedBySubscriptions
        ? (raise.category === 'Subscriptions' ? N.raisedBySubscriptions : N.raisedByPayments)
        : N.raisedToMatchSpend,
      tokens: { '{from}': fmt(raise.saved), '{to}': fmt(raise.now) },
      sourceTokens: { '{category}': raise.category },
    }
    : null;
  if (income > 0 && needsTotal + wantsTotal > income + 0.01) {
    parts.push({ text: N.overIncome, tokens: { '{amount}': fmt(needsTotal + wantsTotal - income) } });
  } else if (income <= 0) {
    parts.push({ text: N.noIncome });
  } else {
    if (changeNote) parts.push(changeNote);
    // Needs give way too now (a limit above what was logged), so only say they
    // stay when none moved.
    const needsMoved = needsCats.some((c) => proposedBefore(c.category) - c.monthlyAvg > 0.5);
    if (!needsMoved) {
      if (!changeNote && !(hasSavedPlan && trimmed <= 0.5)) {
        parts.push(committedTotal > 0
          ? { text: N.essentialsAndCommittedStay, tokens: { '{amount}': fmt(committedTotal) } }
          : { text: N.essentialsStay });
      }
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
      if (aimDrivesSavings) parts.push({ text: N.savingsAim, tokens: { '{pct}': String(Math.round(aimPct * 100)) } });
      if (deepCut) {
        const cut = deepCut as { category: string; from: number; to: number };
        parts.push({
          text: N.deepCut,
          tokens: { '{pct}': String(Math.round(((cut.from - cut.to) / cut.from) * 100)), '{from}': fmt(cut.from), '{to}': fmt(cut.to) },
          sourceTokens: { '{category}': cut.category },
        });
      }
    } else {
      // "Kept" only when their own Savings line was kept too.
      const savedSavings = current.Savings ?? 0;
      const savingsKept = savedSavings <= 0 || Math.abs(savingsTotal - savedSavings) < 0.5;
      if (hasSavedPlan && !changeNote && savingsKept) parts.push({ text: N.keptLimits });
      parts.push({ text: N.fits, tokens: { '{amount}': fmt(savingsTotal), '{pct}': String(pct(savingsTotal)) } });
      if (leftOver >= 1) parts.push({ text: N.spare, tokens: { '{amount}': fmt(leftOver) } });
    }
  }

  // Dated goals can need more per month than the plan sets aside; say so
  // rather than implying the savings line covers them.
  if (income > 0 && needsTotal <= income) {
    const goalGap = money(Math.max(0, Number(opts.monthlyGoalsNeed) || 0) - savingsTotal);
    if (goalGap > 0.5) parts.push({ text: N.goalGap, tokens: { '{amount}': fmt(goalGap) } });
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

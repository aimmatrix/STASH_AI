// Discretionary spending profile over the last 8 full Mon-Sun weeks before asOf.
// Discretionary = money out minus obligation payments, own transfers and savings
// (the shared rule in filters.ts, with every detected obligation's txn ids).
import type { Category, CategorySpend, IsoDay, Obligation, Pence, Txn } from '../types';
import { addDays, diffDays, weekStartOf } from '../clock';
import { spendEffect } from './filters';
import { categorise, merchantOf } from './categorise';
import { normaliseKey, titleCaseKey } from './normalise';

const WEEKS = 8;

function windowOf(txns: Txn[], asOf: IsoDay): { start: IsoDay; end: IsoDay; weeks: number } {
  const thisWeek = weekStartOf(asOf);
  const end = addDays(thisWeek, -1);
  let start = addDays(thisWeek, -7 * WEEKS);
  let weeks = WEEKS;
  if (txns.length) {
    const first = txns.reduce<IsoDay>((min, t) => (t.date < min ? t.date : min), txns[0].date);
    if (first > start) {
      // History is shorter than 8 weeks: average over the full weeks we have.
      weeks = Math.max(1, Math.min(WEEKS, Math.floor(diffDays(first, thisWeek) / 7)));
      start = addDays(thisWeek, -7 * weeks);
    }
  }
  return { start, end, weeks };
}

function merchantLabel(t: Txn): string {
  if (t.type === 'atm') return 'Cash';
  return merchantOf(t)?.label ?? titleCaseKey(normaliseKey(t));
}

export function spendingProfile(txns: Txn[], obligations: Obligation[], asOf: IsoDay): CategorySpend[] {
  const obligationIds = new Set(obligations.flatMap((o) => o.txnIds));
  const { start, end, weeks } = windowOf(txns, asOf);

  const byCategory = new Map<Category, { total: number; merchants: Map<string, number> }>();
  let grand = 0;
  for (const t of txns) {
    if (t.date < start || t.date > end) continue;
    // Categorise first: the Savings exclusion in isDiscretionarySpend reads the category.
    const category = t.category ?? categorise(t).category;
    const spent = spendEffect({ ...t, category }, obligationIds); // a refund takes off what it was bought under (REFUND_RULE)
    if (spent === 0) continue;
    let entry = byCategory.get(category);
    if (!entry) { entry = { total: 0, merchants: new Map() }; byCategory.set(category, entry); }
    entry.total += spent;
    const label = merchantLabel(t);
    entry.merchants.set(label, (entry.merchants.get(label) ?? 0) + spent);
    grand += spent;
  }
  // A refund in the window can leave a category or merchant below nothing: it counts as nothing, not as negative spending.
  grand = 0;
  for (const [category, entry] of byCategory) {
    for (const [label, total] of entry.merchants) if (total <= 0) entry.merchants.delete(label);
    if (entry.total <= 0) { byCategory.delete(category); continue; }
    grand += entry.total;
  }

  const result: CategorySpend[] = [];
  for (const [category, entry] of byCategory) {
    result.push({
      category,
      weeklyAverage: Math.round(entry.total / weeks),
      share: grand ? entry.total / grand : 0,
      topMerchants: [...entry.merchants.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 3)
        .map(([label, total]) => ({ label, weeklyAverage: Math.round(total / weeks) })),
    });
  }
  return result.sort((a, b) => b.weeklyAverage - a.weeklyAverage || a.category.localeCompare(b.category));
}

export function usualByCategory(txns: Txn[], obligations: Obligation[], asOf: IsoDay): Partial<Record<Category, Pence>> {
  const out: Partial<Record<Category, Pence>> = {};
  for (const c of spendingProfile(txns, obligations, asOf)) out[c.category] = c.weeklyAverage;
  return out;
}

/** Sum of the per-category weekly averages. */
export function usualWeek(txns: Txn[], obligations: Obligation[], asOf: IsoDay): Pence {
  return spendingProfile(txns, obligations, asOf).reduce((sum, c) => sum + c.weeklyAverage, 0);
}

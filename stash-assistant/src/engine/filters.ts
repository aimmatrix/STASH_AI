// Shared rule for "what counts as everyday (discretionary) spending".
// Used by spending profile, day state and weekly review so they agree.
import type { Category, Txn } from '../types';

/**
 * Money out that the weekly budget covers: card spends, cash, ATM and one-off
 * payments. Not own-account transfers, not savings, and not obligation payments
 * (pass the txn ids of every detected obligation as `obligationTxnIds`).
 */
export function isDiscretionarySpend(txn: Txn, obligationTxnIds: ReadonlySet<string>): boolean {
  if (txn.amount >= 0) return false;
  if (txn.type === 'transfer_own') return false;
  if (txn.category === 'Savings') return false;
  return !obligationTxnIds.has(txn.id);
}

/**
 * Money back for something bought, matched to the purchase it gives back (engine/refunds.ts sets `refundOf`). REFUND_RULE
 * (task 2.2): a matched refund lowers everyday spending in the week it LANDS (not the week of the purchase), never below £0 for
 * the range being counted. A refund with no purchase to match is left alone (Stash does not assume what it is for), and no
 * refund is ever income or a "pay landed" event.
 */
export function isRefundCredit(txn: Txn): boolean {
  return txn.amount > 0 && txn.type === 'refund' && txn.refundOf !== undefined && txn.category !== 'Savings';
}

/** What a txn does to everyday spending: + for a discretionary payment, - for a refund, 0 otherwise (pence). */
export function spendEffect(txn: Txn, obligationTxnIds: ReadonlySet<string>): number {
  if (isDiscretionarySpend(txn, obligationTxnIds)) return -txn.amount;
  // Money back for a bill or subscription (a Netflix refund) is not money back for everyday spending: the purchase it gives back was never counted.
  if (isRefundCredit(txn) && !obligationTxnIds.has(txn.refundOf as string)) return -txn.amount;
  return 0;
}

/** Pence spent across txns, net of refunds in the same txns, never below zero. */
export function discretionaryTotal(txns: readonly Txn[], obligationTxnIds: ReadonlySet<string>): number {
  let total = 0;
  for (const t of txns) total += spendEffect(t, obligationTxnIds);
  return Math.max(0, total);
}

/**
 * Review fix 3 (finding 2): THE one split of everyday spending in a range by kind, used by the weekly review (engine/week.ts), the code
 * answers and the model's facts (brain/openChat.ts spendingBetween), so every figure for the same days agrees. A purchase counts under
 * its kind; a refund of a purchase made IN the range is taken off that purchase's kind; money back for something bought BEFORE the range
 * (or more back than a kind's spending in the range) is its own "money back" figure, never netted into a kind. byCat holds only kinds
 * above nothing. sum(byCat) - back is the engine's everyday figure for the range (engine/day.ts spentBetween) whenever that is above 0.
 */
export function everydaySplit(txns: readonly Txn[], obligationTxnIds: ReadonlySet<string>, from: string, to: string): {
  byCat: Map<Category, number>; back: number; backByCat: Map<Category, number>; bought: Txn[];
} {
  const byId = new Map(txns.map((t) => [t.id, t]));
  const byCat = new Map<Category, number>();
  const backByCat = new Map<Category, number>();
  const bought: Txn[] = [];
  let back = 0;
  const add = (m: Map<Category, number>, c: Category, v: number) => m.set(c, (m.get(c) ?? 0) + v);
  for (const t of txns) {
    if (t.date < from || t.date > to) continue;
    const effect = spendEffect(t, obligationTxnIds);
    if (effect === 0) continue;
    if (effect > 0) { add(byCat, t.category ?? 'Other', effect); bought.push(t); continue; }
    const of = t.refundOf ? byId.get(t.refundOf) : undefined;
    const cat: Category = of?.category ?? t.category ?? 'Other';
    if (of && of.date >= from && of.date <= to) add(byCat, cat, effect);
    else { back -= effect; add(backByCat, cat, -effect); }
  }
  // (A refund bigger than what is left of its kind in the range: the part beyond it is money back too, never a kind below nothing.)
  for (const [c, v] of [...byCat]) {
    if (v < 0) { back -= v; add(backByCat, c, -v); }
    if (v <= 0) byCat.delete(c);
  }
  return { byCat, back, backByCat, bought };
}

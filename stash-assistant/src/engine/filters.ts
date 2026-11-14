// Shared rule for "what counts as everyday (discretionary) spending".
// Used by spending profile, day state and weekly review so they agree.
import type { Txn } from '../types';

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

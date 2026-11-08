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

/** Positive pence spent across txns that pass isDiscretionarySpend. */
export function discretionaryTotal(txns: readonly Txn[], obligationTxnIds: ReadonlySet<string>): number {
  let total = 0;
  for (const t of txns) if (isDiscretionarySpend(t, obligationTxnIds)) total += -t.amount;
  return total;
}

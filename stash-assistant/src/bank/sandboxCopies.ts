// Owner demo, 15 Nov 2026: TrueLayer's SANDBOX mock bank lists the same purchases (same day, amount and shop) in each of its accounts and
// cards, so the demo counted ASDA £32 five times and put the week £1,006 over. With the sandbox only (TRUELAYER_ENV not 'live'), each
// such purchase is kept once, every time the person's record is read for a message. It runs on the stored record, so it works whatever
// the sync does. Never with a live bank: there two identical purchases are two purchases.
// Kept: cash logs, pending payments, and any payment a split or receipt points at.
import type { Txn, UserState } from '../types';
import { merchantName } from '../engine/normalise';
import { trueLayerConfig } from './truelayer';
import { banksOf } from './banks';

type Env = Record<string, string | undefined>;

export function sandboxCopiesOn(state: UserState, env: Env = process.env): boolean {
  const cfg = trueLayerConfig(env);
  return !!cfg && !cfg.live && banksOf(state).some((b) => b.provider === 'truelayer');
}

const keyOf = (t: Txn) => `${t.date}|${t.amount}|${(merchantName(t) || t.description).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;

/** Removes the sandbox copies. Returns how many were removed. */
export function dropSandboxCopies(state: UserState, env: Env = process.env): number {
  if (!sandboxCopiesOn(state, env)) return 0;
  const keep = new Set<string>();
  for (const s of state.splits ?? []) if (s.spendTxnId) keep.add(s.spendTxnId);
  for (const b of state.baskets ?? []) if (b.txnId) keep.add(b.txnId);
  const seen = new Set<string>();
  const before = state.txns.length;
  // A kept one claims its key first, so its copies go rather than it.
  for (const t of state.txns) if (keep.has(t.id)) seen.add(keyOf(t));
  state.txns = state.txns.filter((t) => {
    if (t.type === 'cash_manual' || t.pending || keep.has(t.id)) return true;
    const k = keyOf(t);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return before - state.txns.length;
}

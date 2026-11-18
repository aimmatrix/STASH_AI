// Match a refund to the purchase it gives money back for (task 2.2, REFUND_RULE in engine/filters.ts).
//
// A bank marks some credits as refunds (type 'refund': a credit on a credit card account, a merchant's refund). A refund only
// lowers spending when there is a purchase of the same merchant, in the REFUND_LOOKBACK_DAYS before it, big enough to be given
// back. Several refunds may share one purchase (a £50 purchase, £20 back and £30 back) until the purchase is used up.
// With no purchase to match, the refund stays as it is (neither spending nor income): Stash does not guess what it is for.
// Pure: no I/O, no clock.
import { diffDays } from '../clock';
import type { Txn } from '../types';
import { merchantName, normaliseKey, REFUND_WORDS } from './normalise';

/** A refund is matched to a purchase of the same merchant made at most this many days before it. */
export const REFUND_LOOKBACK_DAYS = 90;

/** The refund words (normalise.ts REFUND_WORDS) and CREDIT, which only the money-back side carries. */
const MONEY_BACK_WORDS = new RegExp(`${REFUND_WORDS.source}|\\bCREDIT\\b`, 'gi');

/** The merchant a payment is with, ignoring words like REFUND that only the credit carries. */
function merchantKey(t: Txn): string {
  return normaliseKey({
    description: t.description.replace(MONEY_BACK_WORDS, ' ').replace(/\s+/g, ' ').trim() || t.description,
    counterparty: t.counterparty,
  });
}

/**
 * Review fix 4 (M1, H2): the merchant's own name, as words: the bank's name for it (merchantName) without refund words, card references
 * (any word with a digit) or web endings ("AMAZON.CO.UK*2H7" -> "amazon"; "ZARA UK REFUND" -> "zara"; "TESCO STORES 3317" ->
 * "tesco stores"). Never the merchant library's grouping (normaliseKey gives H&M and ZARA one key, CLOTHES).
 */
const NAME_TAILS = new Set(['co', 'uk', 'com', 'www', 'ltd', 'plc', 'gb', 'net', 'org']);
export function merchantNameWords(t: Pick<Txn, 'description' | 'counterparty'>): string[] {
  const name = merchantName({ description: t.description.replace(MONEY_BACK_WORDS, ' ').replace(/\s+/g, ' ').trim() || t.description, counterparty: t.counterparty });
  return name.toLowerCase().split(/[^a-z0-9&]+/).filter((w) => w && !/\d/.test(w) && !NAME_TAILS.has(w));
}
export function merchantNameKey(t: Pick<Txn, 'description' | 'counterparty'>): string {
  return merchantNameWords(t).join(' ');
}

function isPurchase(t: Txn): boolean {
  return t.amount < 0 && t.type !== 'transfer_own' && t.type !== 'atm' && t.type !== 'cash_manual';
}

/** The txns with `refundOf` set on each refund that matches a purchase. Input is not changed. */
export function matchRefunds(txns: readonly Txn[]): Txn[] {
  const refunds = txns.filter((t) => t.type === 'refund' && t.amount > 0 && t.refundOf === undefined);
  if (refunds.length === 0) return [...txns];

  const byKey = new Map<string, Txn[]>();
  for (const t of txns) {
    if (!isPurchase(t)) continue;
    const k = merchantKey(t);
    const list = byKey.get(k);
    if (list) list.push(t); else byKey.set(k, [t]);
  }
  const left = new Map<string, number>(); // what is still to be given back, per purchase
  const matched = new Map<string, string>();
  for (const r of [...refunds].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const candidates = (byKey.get(merchantKey(r)) ?? [])
      .filter((p) => p.date <= r.date && diffDays(p.date, r.date) <= REFUND_LOOKBACK_DAYS && (left.get(p.id) ?? -p.amount) >= r.amount)
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    const p = candidates[0];
    if (!p) continue;
    left.set(p.id, (left.get(p.id) ?? -p.amount) - r.amount);
    matched.set(r.id, p.id);
  }
  if (matched.size === 0) return [...txns];
  return txns.map((t) => (matched.has(t.id) ? { ...t, refundOf: matched.get(t.id) } : t));
}

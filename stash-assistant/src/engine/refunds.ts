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
/**
 * The description without a card reference after a "*": "AMAZON.CO.UK*BMQ4T" -> "AMAZON.CO.UK" (a web name, or a reference with a digit),
 * but "UBER *EATS" stays: there the word after the "*" is the merchant's own (Uber Eats is not Uber Trip).
 */
export function withoutCardRef(d: string): string {
  const i = d.indexOf('*');
  if (i <= 0) return d;
  const head = d.slice(0, i).trim();
  const tail = d.slice(i + 1).trim();
  return /\./.test(head) || /\d/.test(tail.split(/\s+/)[0] ?? '') ? head : d;
}
const NAME_TAILS = new Set(['co', 'uk', 'com', 'www', 'ltd', 'plc', 'gb', 'net', 'org']);
export function merchantNameWords(t: Pick<Txn, 'description' | 'counterparty'>): string[] {
  // (What follows a "*" is the card reference, "AMAZON.CO.UK*BMQ4T": one merchant whatever the reference; sweep, review fix 4.)
  const name = merchantName({ description: withoutCardRef(t.description).replace(MONEY_BACK_WORDS, ' ').replace(/\s+/g, ' ').trim() || t.description, counterparty: t.counterparty });
  return name.toLowerCase().split(/[^a-z0-9&]+/).filter((w) => w && !/\d/.test(w) && !NAME_TAILS.has(w));
}
export function merchantNameKey(t: Pick<Txn, 'description' | 'counterparty'>): string {
  return merchantNameWords(t).join(' ');
}

function isPurchase(t: Txn): boolean {
  return t.amount < 0 && t.type !== 'transfer_own' && t.type !== 'atm' && t.type !== 'cash_manual';
}

/**
 * Review fix 4 (M1): how close a purchase's merchant is to a refund's, best first. 0: the same own name ("ZARA UK" and "ZARA REFUND",
 * both "zara"); 1: the same first word of it ("TESCO STORES 3317" and "TESCO REFUND"); 2: only the merchant library's key, and only when
 * that key is one brand ("AMZN MKTP UK" and "AMAZON.CO.UK*2H7", key AMAZON, which names the purchase), never a group of brands (H&M and
 * ZARA share CLOTHES: Zara's refund is never H&M's money back). Null: a different merchant. Decided: a refund with no purchase of its own
 * merchant stays unmatched (neither spending nor income, the existing rule) rather than be netted into another shop's purchase.
 */
function closeness(r: Txn, p: Txn, names: (t: Txn) => string[], keys: (t: Txn) => string): number | null {
  const rn = names(r);
  const pn = names(p);
  if (rn.length > 0 && rn.join(' ') === pn.join(' ')) return 0;
  if (rn.length > 0 && pn.length > 0 && rn[0] === pn[0]) return 1;
  const k = keys(r);
  if (k !== keys(p)) return null;
  const brand = k.toLowerCase().split(/[^a-z0-9&]+/).filter(Boolean);
  return (pn.length > 0 && brand.includes(pn[0])) || (rn.length > 0 && brand.includes(rn[0])) ? 2 : null;
}

/** The txns with `refundOf` set on each refund that matches a purchase. Input is not changed. */
export function matchRefunds(txns: readonly Txn[]): Txn[] {
  const refunds = txns.filter((t) => t.type === 'refund' && t.amount > 0 && t.refundOf === undefined);
  if (refunds.length === 0) return [...txns];

  const purchases = txns.filter(isPurchase);
  const nameCache = new Map<Txn, string[]>();
  const keyCache = new Map<Txn, string>();
  const names = (t: Txn) => nameCache.get(t) ?? (nameCache.set(t, merchantNameWords(t)), nameCache.get(t) as string[]);
  const keys = (t: Txn) => keyCache.get(t) ?? (keyCache.set(t, merchantKey(t)), keyCache.get(t) as string);
  const left = new Map<string, number>(); // what is still to be given back, per purchase
  const matched = new Map<string, string>();
  for (const r of [...refunds].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    let best: { p: Txn; c: number } | null = null;
    for (const p of purchases) {
      if (!(p.date <= r.date && diffDays(p.date, r.date) <= REFUND_LOOKBACK_DAYS && (left.get(p.id) ?? -p.amount) >= r.amount)) continue;
      const c = closeness(r, p, names, keys);
      if (c === null) continue;
      // (The closest merchant first; then the latest purchase; then the id, so the match never depends on the input's order.)
      if (!best || c < best.c || (c === best.c && (p.date > best.p.date || (p.date === best.p.date && p.id < best.p.id)))) best = { p, c };
    }
    if (!best) continue;
    left.set(best.p.id, (left.get(best.p.id) ?? -best.p.amount) - r.amount);
    matched.set(r.id, best.p.id);
  }
  if (matched.size === 0) return [...txns];
  return txns.map((t) => (matched.has(t.id) ? { ...t, refundOf: matched.get(t.id) } : t));
}

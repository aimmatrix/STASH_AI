// Split maths (task 11.1). Pure, integer minor units (pence / kobo) throughout, no IO.
//
// Ported from the app at 1b789c56 (origin/main, 12 Nov 2026):
//   - lib/splitBreakdown.ts `evenShares`: n shares that sum to the total exactly; n - 1 people get the same share and ONE share takes
//     whatever is left. The app works in decimal pounds rounded to 2dp and gives the rest to the LAST share. Changes here: minor units
//     (no rounding at all), the shared part is rounded DOWN (floor), and the share that takes the rest is the person's own (they are the
//     last share). So the odd penny always stays with the person and never lands on a friend (the brief: "the odd penny stays with the
//     person"); the app's round-half could hand a friend a penny more than the person.
//   - lib/splitMath.ts `computeSplit`: who owes what for items they claimed, with tax, service and discount shared pro rata over the
//     whole receipt's item value, and the rounding residue on the organiser. Same algorithm and invariants, in integer minor units
//     (`Math.round` where the app called `roundMoney`). Item-by-item splitting is not offered in the chat yet (owner default: "equal or
//     typed amounts only"); it is ported so the page or a later task can use the same rule.
//
// The limits (owner defaults, BUILD-LOOP-RESUME-4 section 12) are named constants here. Stash never moves or holds money (run 7 rule
// C): a split is a record of who owes the person what, nothing more.
import type { CurrencyCode, Pence } from '../types';

/** OWNER QUESTION (default): at most this many splits saved per person per local day. */
export const SPLITS_PER_DAY = 5;
/** SPLITS_PER_DAY from the environment (whole number 1..SPLITS_PER_DAY_LIMIT), else the default. For testing on the demo account. */
export const SPLITS_PER_DAY_LIMIT = 50;
export function splitsPerDay(env: Record<string, string | undefined> = process.env): number {
  const raw = env.SPLITS_PER_DAY?.trim();
  if (!raw || !/^\d+$/.test(raw)) return SPLITS_PER_DAY;
  return Math.min(SPLITS_PER_DAY_LIMIT, Math.max(1, Number(raw)));
}
/** OWNER QUESTION (default): at most this many people on one split, the person included ("split with Jay and Priya" is 3). */
export const SPLIT_MAX_PEOPLE = 10;
/** OWNER QUESTION (default): the largest bill Stash splits, per currency, in minor units: £2,000 / ₦2,000,000. */
export const SPLIT_MAX_MINOR: Record<CurrencyCode, Pence> = { GBP: 200_000, NGN: 200_000_000, USD: 250_000, CAD: 350_000 };
/**
 * The smallest step a share is cut in: a penny for pounds, a whole naira for naira (Stash shows naira without kobo, so a share in kobo
 * could not be shown exactly). Any part of the total under one step across the people stays with the person.
 */
export const SPLIT_STEP: Record<CurrencyCode, Pence> = { GBP: 1, NGN: 100, USD: 1, CAD: 1 };

// ---------------------------------------------------------------------------
// evenShares (lib/splitBreakdown.ts)
// ---------------------------------------------------------------------------

/**
 * `n` shares of `totalMinor` that sum to it EXACTLY. The first n - 1 are the same, rounded down to `step`; the LAST takes the rest
 * (never less than any other). [] for a total or n that is not a positive whole number (nothing to hand out).
 */
export function evenShares(totalMinor: number, n: number, step = 1): number[] {
  if (!Number.isSafeInteger(totalMinor) || !Number.isSafeInteger(n) || !Number.isSafeInteger(step)) return [];
  if (n <= 0 || totalMinor <= 0 || step <= 0) return [];
  const head = Math.floor(totalMinor / n / step) * step;
  const shares: number[] = [];
  for (let i = 0; i < n - 1; i++) shares.push(head);
  shares.push(totalMinor - head * (n - 1));
  return shares;
}

// ---------------------------------------------------------------------------
// computeSplit (lib/splitMath.ts), in minor units
// ---------------------------------------------------------------------------

export type LineItemKind = 'item' | 'tax' | 'service' | 'discount';

export interface SplitLineItem {
  id: string;
  name: string;
  quantity: number;
  /** Minor units per unit (may be fractional for a weighed item; the totals are rounded to whole minor units). */
  unitPrice: number;
  /** Minor units. */
  lineTotal: Pence;
  kind: LineItemKind;
}

export interface SplitClaim { lineItemId: string; participantId: string; claimedQty: number }
export interface SplitParticipant { id: string; name: string }

export interface ParticipantTotal {
  participantId: string;
  itemsSubtotal: Pence;
  taxShare: Pence;
  serviceShare: Pence;
  discountShare: Pence;
  total: Pence;
}

export interface SplitResult {
  participantTotals: ParticipantTotal[];
  /** Value of the unclaimed ITEM quantities only, no tax/service/discount. */
  unclaimedAmount: Pence;
  /** Everything the organiser covers for the unclaimed items: their value plus their pro-rata slice of tax/service/discount. */
  unclaimedTotal: Pence;
  billTotal: Pence;
  itemsTotal: Pence;
  reconciled: boolean;
}

const r = (n: number): number => Math.round(n);
const sumOf = (items: SplitLineItem[], kind: LineItemKind): number => r(items.filter((i) => i.kind === kind).reduce((s, i) => s + i.lineTotal, 0));

/**
 * Each participant's share of the bill from their item claims (see the app's comment, kept in meaning):
 *  - a participant's share of tax/service/discount is their own claimed item value over the WHOLE receipt's item value, so their total
 *    never moves when someone else claims later;
 *  - the rounding residue goes to the organiser so the claimed side lands on its target EXACTLY: fully claimed, the totals sum to
 *    `billTotal`; partly claimed, totals + unclaimedTotal sum to the receipt's computed total; nothing claimed, every total is 0.
 */
export function computeSplit(
  items: SplitLineItem[], claims: SplitClaim[], participants: SplitParticipant[], organizerId: string, statedTotal?: Pence,
): SplitResult {
  const itemRows = items.filter((i) => i.kind === 'item');
  const taxTotal = sumOf(items, 'tax');
  const serviceTotal = sumOf(items, 'service');
  const discountTotal = sumOf(items, 'discount');
  const itemMap = new Map(itemRows.map((row) => [row.id, row] as const));

  const subtotals = new Map<string, number>();
  for (const p of participants) {
    const sub = claims.filter((c) => c.participantId === p.id).reduce((s, c) => {
      const item = itemMap.get(c.lineItemId);
      return item ? s + c.claimedQty * item.unitPrice : s; // a claim on a non-item row is skipped
    }, 0);
    subtotals.set(p.id, r(sub));
  }
  let claimedItemsValue = 0;
  for (const [, sub] of subtotals) claimedItemsValue += sub;

  const itemsTotal = r(itemRows.reduce((s, i) => s + i.lineTotal, 0));
  const unclaimedAmount = Math.max(0, itemsTotal - claimedItemsValue);
  // extrasUnclaimed is the exact complement of extrasClaimed (recomputing it could invent or lose a minor unit).
  const extras = taxTotal + serviceTotal - discountTotal;
  const claimedFrac = itemsTotal > 0 ? Math.min(1, claimedItemsValue / itemsTotal) : 0;
  const extrasClaimed = r(extras * claimedFrac);
  const extrasUnclaimed = extras - extrasClaimed;
  const unclaimedTotal = itemsTotal > 0 ? unclaimedAmount + extrasUnclaimed : 0;
  const computed = itemsTotal + taxTotal + serviceTotal - discountTotal;
  const billTotal = statedTotal !== undefined ? statedTotal : computed;

  const participantTotals: ParticipantTotal[] = participants.map((p) => {
    const itemsSubtotal = subtotals.get(p.id) ?? 0;
    const frac = itemsTotal > 0 ? itemsSubtotal / itemsTotal : 0;
    const taxShare = r(taxTotal * frac);
    const serviceShare = r(serviceTotal * frac);
    const discountShare = r(discountTotal * frac);
    return { participantId: p.id, itemsSubtotal, taxShare, serviceShare, discountShare, total: itemsSubtotal + taxShare + serviceShare - discountShare };
  });

  const assignedSum = participantTotals.reduce((s, pt) => s + pt.total, 0);
  const claimedTarget = claimedItemsValue <= 0 ? 0 : unclaimedAmount === 0 ? billTotal : claimedItemsValue + extrasClaimed;
  const diff = claimedItemsValue > 0 ? claimedTarget - assignedSum : 0;
  if (diff !== 0) {
    const organizerIdx = participantTotals.findIndex((pt) => pt.participantId === organizerId);
    const idx = organizerIdx >= 0 ? organizerIdx : 0;
    if (participantTotals[idx]) participantTotals[idx] = { ...participantTotals[idx], total: participantTotals[idx].total + diff };
  }
  // (the app allows 0.01 of difference; in minor units that is one unit)
  const reconciled = Math.abs(computed - billTotal) <= 1;
  return { participantTotals, unclaimedAmount, unclaimedTotal, billTotal, itemsTotal, reconciled };
}

// ---------------------------------------------------------------------------
// The two ways the chat splits a bill
// ---------------------------------------------------------------------------

export type SplitRefusal = 'too_big' | 'too_many_people' | 'no_people' | 'same_name' | 'share_zero' | 'share_over_total';

export interface SplitShares {
  totalMinor: Pence;
  ownShareMinor: Pence;
  people: { name: string; owedMinor: Pence }[];
}

/** Two names that are the same person to a reader ('Jay' and 'jay'): refused, a share must be told apart by name. */
function sameName(names: string[]): boolean {
  const seen = new Set<string>();
  for (const n of names) {
    const k = n.toLocaleLowerCase('en-GB');
    if (seen.has(k)) return true;
    seen.add(k);
  }
  return false;
}

/**
 * An even split of `totalMinor` between the person and `names` (the person always has a share). The person keeps the odd penny
 * (evenShares: their share is the last). Refused, with the reason, for a bill over SPLIT_MAX_MINOR, more than SPLIT_MAX_PEOPLE people,
 * no one to split with, two people with the same name, or a share of zero.
 */
export function splitEvenly(totalMinor: Pence, names: string[], currency: CurrencyCode): SplitShares | { refused: SplitRefusal } {
  if (names.length === 0) return { refused: 'no_people' };
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) return { refused: 'share_zero' };
  if (totalMinor > SPLIT_MAX_MINOR[currency]) return { refused: 'too_big' };
  if (names.length + 1 > SPLIT_MAX_PEOPLE) return { refused: 'too_many_people' };
  if (sameName(names)) return { refused: 'same_name' };
  const shares = evenShares(totalMinor, names.length + 1, SPLIT_STEP[currency]);
  if (shares.length !== names.length + 1 || shares.some((s) => s <= 0)) return { refused: 'share_zero' };
  return { totalMinor, ownShareMinor: shares[shares.length - 1], people: names.map((name, i) => ({ name, owedMinor: shares[i] })) };
}

/**
 * "Jay owes me 25 for the gig": one person owes a typed amount. `totalMinor` is the bill it belongs to when Stash knows it (the spend
 * it is linked to), else the owed amount itself (the person's own share is then 0: it is a record of money owed, not a split of a
 * spend). Refused for a zero amount, an amount over the total, or over SPLIT_MAX_MINOR.
 */
export function owedShare(name: string, owedMinor: Pence, currency: CurrencyCode, totalMinor?: Pence): SplitShares | { refused: SplitRefusal } {
  if (!Number.isSafeInteger(owedMinor) || owedMinor <= 0) return { refused: 'share_zero' };
  const total = totalMinor ?? owedMinor;
  if (total > SPLIT_MAX_MINOR[currency] || owedMinor > SPLIT_MAX_MINOR[currency]) return { refused: 'too_big' };
  if (owedMinor > total) return { refused: 'share_over_total' };
  return { totalMinor: total, ownShareMinor: total - owedMinor, people: [{ name, owedMinor }] };
}

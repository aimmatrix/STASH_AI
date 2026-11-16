// Reading a bank-app screenshot (task 13.1): the pure part. Which rows on the screen may be added as spending, which are left out and
// why, and which look like payments already counted. No state is written here and no model is called (brain/screenshotTurn.ts acts on
// the result; media/read.ts made the one vision call, with the app's `scan_transactions` prompt ported there in task 9.4).
//
// PORTED from the app at 1b789c56, lib/scanParsing.ts (in integer minor units instead of major-unit floats):
//   parseScanResult   its row checks (an amount above 0 and under the cap, a merchant, a real date, the in-batch repeat key) → screenRows.
//                     The JSON salvage and the zod shape are media/read.ts parseImageRead's job (task 9.4), so they are not repeated.
//   flagDuplicates    same amount, look-alike merchant, within DUPLICATE_WINDOW_DAYS → matchCounted.
//   normalizeMerchant, merchantsLookAlike, DUPLICATE_WINDOW_DAYS (3) → word for word.
// The app's tests for them are ported in test/screenshot.spec.ts.
//
// WHERE THIS DIFFERS FROM THE APP, each on the safe side for a chat with no review screen:
//  - The app marks only a SAME-DAY match as a duplicate and shows a nearby-day one with a hint for the person to decide. Here there is
//    no list to tap, so the task rule holds: same shop and amount within DUPLICATE_WINDOW_DAYS either way is left out and said in the line
//    (a double count is the unsafe side; a left-out row is named, never silent).
//  - The app files a row with no date, or a future date, under the scan day. Here such a row is left out as unclear (FAIL-SAFE, rule
//    8.2: nothing is ever filed under today that was not spent today).
//  - The app keeps an exact in-batch repeat flagged but one tap away. Here an exact repeat is a repeat only when the message held more
//    than one picture (overlapping screenshots, BATCH_REPEATS_NEED_PICTURES); on one screen two £2.50 Costa rows are two coffees.
//  - Each payment already counted absorbs at most ONE row (the app lets one logged coffee hide two scanned ones): two coffees on the
//    screen against one logged coffee adds the second.
//
// FAIL-SAFE (bank text): a row is added only when it is clearly money OUT, clearly read, dated today or a day the spend rule allows, and
// not already counted. Money in is never added (held, as always: PLAN.md 1.2), nor a row whose direction the model could not tell. A
// row that looks like a bill, a subscription or savings is left out too: the plan already sets bills aside, so adding one would count it
// twice. Every row left out is counted in the one line, so nothing goes silently.
import type { CurrencyCode, IsoDay, Pence, Txn } from '../types';
import type { ScreenshotRead, ScreenshotRow as ReadRow } from '../media/read';
import { diffDays } from '../clock';
import { tidyOwnLabel } from '../prices/book';
import { lookupMerchant } from '../fixtures/merchants';

/** A scanned row matching a payment already counted within this many days (either way) is left out. (lib/scanParsing.ts) */
export const DUPLICATE_WINDOW_DAYS = 3;

/** Below this the model was not sure what it read (blurry, cropped): the row is left out as unclear, never guessed. OWNER QUESTION. */
export const MIN_ROW_CONFIDENCE = 0.5;

/** An exact repeat (same shop, amount and day) counts as one payment seen twice only when the message had this many pictures or more. */
export const BATCH_REPEATS_NEED_PICTURES = 2;

/** The longest label kept for an added row (the person's own sealed state; never shared). */
const LABEL_MAX = 40;

/** Lowercased alphanumeric core of a merchant string, for fuzzy matching. (lib/scanParsing.ts, word for word) */
export function normalizeMerchant(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** "tesco" vs "tesco stores": containment on the normalized core, both at least 4 letters. (lib/scanParsing.ts, word for word) */
export function merchantsLookAlike(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a));
}

function isValidIsoDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Why a row on the screen is not offered. */
export type LeftOut =
  /** Money coming in (salary, a refund, a transfer in). Held, never added. */
  | 'money_in'
  /** Not clear: direction unknown, low confidence, no or impossible date, an amount over the cap, no usable name. */
  | 'unclear'
  /** A bill, subscription, rent or savings row: the plan already holds bills, and savings are not spending. */
  | 'bill'
  /** Dated a day the spend rule does not add to (before yesterday, before the week, before the last review). */
  | 'other_day'
  /** The same row twice across overlapping pictures. */
  | 'repeat';

export interface ScreenRow {
  /** The row as offered: the day it was spent, the amount (positive minor units), the label kept on the logged spend. */
  day: IsoDay;
  amountMinor: Pence;
  label: string;
  /** The merchant as the screen named it (for matching only; never shown back or sent anywhere). */
  merchant: string;
}

export interface ScreenSort {
  offer: ScreenRow[];
  left: Record<LeftOut, number>;
  /** True when a saving row was among the 'bill' rows (the line then says "bills or savings"). */
  savings: boolean;
}

const emptyLeft = (): Record<LeftOut, number> => ({ money_in: 0, unclear: 0, bill: 0, other_day: 0, repeat: 0 });

/** A row that is a bill, a subscription, rent or savings rather than everyday spending (see the FAIL-SAFE above). OWNER QUESTION. */
export function isRegularCost(r: Pick<ReadRow, 'category' | 'isSubscription'>): boolean {
  return r.isSubscription || r.category === 'Bills' || r.category === 'Housing' || r.category === 'Subscriptions' || r.category === 'Savings';
}

/** The label a logged spend keeps: the person's own tidy name, else 'bank payment' (a name like a person's, a card number). */
export function rowLabel(merchant: string): string {
  const tidy = tidyOwnLabel(merchant);
  return tidy && tidy.length <= LABEL_MAX ? tidy : 'bank payment';
}

/**
 * The screen's rows sorted into those offered and those left out (parseScanResult's checks, then the task's rules). `canLogOn` is the
 * router's dated-spend rule (today, or yesterday when it is a counted day of this week); `today` bounds a future date.
 */
export function screenRows(read: ScreenshotRead, o: { today: IsoDay; capMinor: Pence; pictures: number; canLogOn: (day: IsoDay) => boolean }): ScreenSort {
  const left = emptyLeft();
  const offer: ScreenRow[] = [];
  const seen = new Set<string>();
  let savings = false;
  for (const r of read.rows) {
    if (r.direction === 'income') { left.money_in++; continue; }
    const merchant = r.merchant.replace(/\s+/g, ' ').trim().slice(0, 60);
    const day = r.date && isValidIsoDay(r.date) && r.date <= o.today ? r.date : null;
    if (r.direction !== 'expense' || !merchant || !day || !(r.amountMinor > 0) || r.amountMinor > o.capMinor || !(r.confidence >= MIN_ROW_CONFIDENCE)) {
      left.unclear++;
      continue;
    }
    if (isRegularCost(r)) { left.bill++; if (r.category === 'Savings') savings = true; continue; }
    const key = `${normalizeMerchant(merchant)}|${r.amountMinor}|${day}`;
    if (seen.has(key) && o.pictures >= BATCH_REPEATS_NEED_PICTURES) { left.repeat++; continue; }
    seen.add(key);
    if (!o.canLogOn(day)) { left.other_day++; continue; }
    offer.push({ day, amountMinor: r.amountMinor, label: rowLabel(merchant), merchant });
  }
  return { offer, left, savings };
}

/**
 * The screen's currency when it is not the account's: a row or the balance printed in another code. Null = the account's (a row with
 * no code printed is the account's, as for a receipt). FAIL-SAFE: one row in another currency refuses the whole screen (nothing added).
 */
export function screenCurrency(read: ScreenshotRead, mine: CurrencyCode): { code: string; amountMinor: Pence } | null {
  const codes = [...read.rows.map((r) => r.currency), read.balance?.currency ?? null].filter((c): c is string => !!c && c !== mine);
  if (codes.length === 0) return null;
  const code = codes[0];
  const amountMinor = read.rows.filter((r) => r.currency === code && r.direction === 'expense').reduce((s, r) => s + r.amountMinor, 0);
  return { code, amountMinor };
}

/** How a counted payment matches a row: the same shop, or (a log the person typed that names no shop) maybe the same. */
export type CountedMatch = 'same' | 'maybe';

/** The words a counted payment is matched by: its cleaned name and its description, normalized. */
function namesOf(t: Txn): string[] {
  return [t.counterparty, t.description].filter((s): s is string => !!s).map(normalizeMerchant).filter(Boolean);
}

/**
 * flagDuplicates, for a chat: each offered row against the money already counted (state.txns, money out only). A row matches a payment
 * of the SAME amount within DUPLICATE_WINDOW_DAYS when:
 *  - their names look alike (the app's rule): 'same';
 *  - or the payment is a log the person typed that names no shop the merchant table knows ("spent £12 on lunch", "spent 12"):
 *    'maybe'. FAIL-SAFE (money out, a double count is the unsafe side): left out and said ("may already be counted"); a log that
 *    names a shop the table knows, but another one, is not a match.
 * Each payment absorbs at most one row, the nearest day first, so two coffees on the screen against one logged coffee adds one.
 * Returns, in order, the match for each row (null = new).
 */
export function matchCounted(rows: readonly Pick<ScreenRow, 'day' | 'amountMinor' | 'merchant'>[], txns: readonly Txn[]): (CountedMatch | null)[] {
  const used = new Set<string>();
  return rows.map((row) => {
    const name = normalizeMerchant(row.merchant);
    let best: { id: string; how: CountedMatch; gap: number } | null = null;
    for (const t of txns) {
      if (used.has(t.id) || t.amount !== -row.amountMinor) continue;
      const gap = Math.abs(diffDays(t.date, row.day));
      if (gap > DUPLICATE_WINDOW_DAYS) continue;
      const how: CountedMatch | null = namesOf(t).some((n) => merchantsLookAlike(n, name)) ? 'same'
        : t.type === 'cash_manual' && !lookupMerchant(t.description) ? 'maybe' : null;
      if (!how) continue;
      // A same-shop match beats a maybe; then the nearest day.
      if (!best || (how === 'same' && best.how === 'maybe') || (how === best.how && gap < best.gap)) best = { id: t.id, how, gap };
    }
    if (!best) return null;
    used.add(best.id);
    return best.how;
  });
}

// ---------------------------------------------------------------------------
// Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1): which ONE payment on the screen a split sentence means
// ---------------------------------------------------------------------------

/**
 * A row the model was less sure of than this is never a split's payment (blurry, cropped). Higher than MIN_ROW_CONFIDENCE: a split is
 * read back with its amount for a yes, and a wrong amount there is a wrong request sent to a friend. OWNER QUESTION (build default 0.6).
 */
export const SCREEN_SPLIT_MIN_CONFIDENCE = 0.6;

/** One payment a split could be of: the day, the amount, the tidy label shown back, and the merchant as printed (matching only). */
export interface SplitCandidate { day: IsoDay; amountMinor: Pence; label: string; merchant: string }

export type SplitPick =
  /** One payment, and how many other rows the screen had (the read-back says they were not added). */
  | { kind: 'one'; row: SplitCandidate; others: number }
  /** Not sure which: the newest two, for "Which one…?". */
  | { kind: 'ask'; options: SplitCandidate[] }
  /** Nothing to split: no clear payment out in the account's currency ('currency': one row out was in another, named by `code`). */
  | { kind: 'none'; why: 'no_expense' | 'currency'; code?: string; amountMinor?: Pence }
  /** The words name an amount (or, `strict`, a name) that no row has: they are about another bill, read as before. */
  | { kind: 'no_match' };

/** Words of a name for matching ("Nando's" and "NANDOS" are the same word). */
const nameWords = (s: string): string[] => s.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);
const sharesWord = (a: string, b: string): boolean => nameWords(a).some((w) => nameWords(b).includes(w));

/**
 * The payments on the screen a split could be of. FAIL-SAFE (bank text read by a model): only a row that is clearly money OUT, read with
 * at least SCREEN_SPLIT_MIN_CONFIDENCE, with an amount above 0 and under the cap, a name, a real day not in the future, and in the
 * account's currency (or none printed). Newest day first; the screen's own order within a day (banking apps list newest first).
 */
export function splitCandidates(read: ScreenshotRead, o: { today: IsoDay; currency: CurrencyCode; capMinor?: Pence }): SplitCandidate[] {
  const out: SplitCandidate[] = [];
  for (const r of read.rows) {
    const merchant = r.merchant.replace(/\s+/g, ' ').trim().slice(0, 60);
    const day = r.date && isValidIsoDay(r.date) && r.date <= o.today ? r.date : null;
    if (r.direction !== 'expense' || !merchant || !day || !(r.amountMinor > 0) || !(r.confidence >= SCREEN_SPLIT_MIN_CONFIDENCE)) continue;
    if (o.capMinor !== undefined && r.amountMinor > o.capMinor) continue;
    if (r.currency && r.currency !== o.currency) continue;
    out.push({ day, amountMinor: r.amountMinor, label: rowLabel(merchant), merchant });
  }
  return out.map((c, i) => ({ c, i })).sort((a, b) => (a.c.day === b.c.day ? a.i - b.i : a.c.day < b.c.day ? 1 : -1)).map((x) => x.c);
}

/**
 * Which one payment a split sentence means, in order: the one row whose amount is the amount in the words; the one row whose name shares
 * a word with the words' label; the only payment there is. Otherwise the newest two, for Stash to ask. An amount in the words that no row
 * has means another bill (`no_match`: the words are read as before). With `strict` (the words came later, not as the photo's caption) a
 * label that matches no row is `no_match` too. Pure.
 */
export function pickFromCandidates(cands: readonly SplitCandidate[], s: { totalMinor?: Pence; label?: string }, o: { strict?: boolean } = {}): Exclude<SplitPick, { kind: 'none' }> {
  let pool = [...cands];
  const others = (): number => Math.max(0, cands.length - 1);
  if (s.totalMinor !== undefined) {
    pool = pool.filter((c) => c.amountMinor === s.totalMinor);
    if (pool.length === 0) return { kind: 'no_match' };
    if (pool.length === 1) return { kind: 'one', row: pool[0], others: others() };
  }
  if (s.label) {
    const hits = pool.filter((c) => sharesWord(c.merchant, s.label!) || sharesWord(c.label, s.label!));
    if (hits.length === 1) return { kind: 'one', row: hits[0], others: others() };
    if (hits.length > 1) pool = hits;
    else if (o.strict) return { kind: 'no_match' };
  }
  if (pool.length === 1) return { kind: 'one', row: pool[0], others: others() };
  if (pool.length === 0) return { kind: 'no_match' };
  return { kind: 'ask', options: pool.slice(0, 2) };
}

/** The screen's split pick (task 26.2): the candidates (splitCandidates), then pickFromCandidates. `others` counts every other row read. */
export function pickSplitRow(read: ScreenshotRead, s: { totalMinor?: Pence; label?: string }, o: { today: IsoDay; currency: CurrencyCode; capMinor?: Pence }): SplitPick {
  const cands = splitCandidates(read, o);
  if (cands.length === 0) {
    const foreign = read.rows.find((r) => r.direction === 'expense' && r.currency && r.currency !== o.currency);
    return foreign ? { kind: 'none', why: 'currency', code: foreign.currency!, amountMinor: foreign.amountMinor } : { kind: 'none', why: 'no_expense' };
  }
  const pick = pickFromCandidates(cands, s);
  return pick.kind === 'one' ? { ...pick, others: Math.max(0, read.rows.length - 1) } : pick;
}

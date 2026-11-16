// A bank-app screenshot from a person with no linked bank (task 13.1). The photo arrives through receiptTurn (brain/receiptTurn.ts, the
// one photo hook in the router), which made the ONE vision call (media/read.ts readImage) and hands a 'bank_screenshot' read here.
//  - A linked bank (any `state.bank`): one line, their bank sends these already. Nothing is read further or added.
//  - A screen in another currency: refused with the existing currency line (or the other-currency line for a code Stash does not keep).
//  - Otherwise the rows are sorted (receipts/screenshot.ts screenRows, matchCounted) and ONE line asks: "I read 6 payments, £84.20,
//    yesterday and today. I left out 2 already counted. Add them?" (flow 'screenshot'). Nothing is added without the yes.
//  - The yes (screenshotFlowTurn): the rows are checked again against what is counted NOW, then logged as the person's own spends
//    (type 'cash_manual', the same shape and ids as the router's logSpend), through events.ts afterNewTxns like any typed spend, and ONE
//    undo record holds the whole batch: one "undo" takes every row of it back out (undoScreenshotBatch).
// The same-payment question of logSpend is for a linked bank only; with no bank a later link merges these logs into the bank's own
// payments by the existing manual-vs-bank rule (bank/sync.ts, MANUAL_MERGE_WINDOW_DAYS).
//
// FAIL-SAFE (bank text read by a model): money in is held (never added); a row whose direction, day or amount is not clear is left out;
// rows already counted are left out (a double count is the unsafe side); every row left out is counted in the line, never dropped silently.
// FAIL-SAFE (a user's sentence): only a yes adds; anything else drops the flow and adds nothing. Words beside the screenshot are not read
// for a spend; an amount in them that is not on the screen is named back in one line.
// PRIVACY: the image bytes are never seen here. What is kept is the offered rows (day, amount, the person's own tidy label) in the flow,
// and the logged spends after a yes.
// GATE: SCREENSHOT_ENABLED=1 and MEDIA_ENABLED=1 (screenshotsOn). Unset, receiptTurn keeps its one "not yet" line, byte for byte.
import type { CurrencyCode, Deps, FlowState, IsoDay, OutboundKind, Pence, ScreenshotRow, Snapshot, Txn, UserState } from '../types';
import type { ScreenshotRead } from '../media/read';
import { featureOn } from '../features';
import { currentCurrency, formatExact, threshold } from '../money';
import { tomorrowDaily } from '../engine/day';
import { refresh } from './context';
import { afterNewTxns } from './events';
import { guessCategory } from './intents';
import { normaliseText } from './rules';
import { matchCounted, pickSplitRow, screenCurrency, screenRows } from '../receipts/screenshot';
import type { SplitSentence } from './rules';
import { askWhichRow, splitFromRow, type SplitTurnCtx } from './splitTurn';
import { currencyMismatch } from '../copy/afford';
import { spendFigure, todayLine } from '../copy/replies';
import * as copy from '../copy/screenshot';

type Env = Record<string, string | undefined>;
type ScreenshotFlow = Extract<FlowState, { type: 'screenshot' }>;

/** Bank screenshots are read only when both are on: photos arrive (MEDIA_ENABLED=1) and this feature is on (SCREENSHOT_ENABLED=1). */
export function screenshotsOn(env: Env = process.env): boolean {
  return featureOn(env, 'MEDIA_ENABLED') && featureOn(env, 'SCREENSHOT_ENABLED');
}

/**
 * The one undo record a yes leaves: every spend the batch added. One "undo" removes them all (undoScreenshotBatch).
 * The router's UndoChange union carries the same shape (types.ts), so this is assignable to it.
 */
export interface ScreenshotBatchChange {
  kind: 'screenshot_batch';
  /** Exact copies of the spends as added. */
  txns: Txn[];
  totalMinor: Pence;
}

/** Any bank record counts as linked: its payments come from the bank (now, or again once the person re-links). */
export function hasLinkedBank(state: UserState): boolean {
  return !!state.bank;
}

function linkedLine(state: UserState): string {
  return state.bank?.status === 'needs_relink' ? copy.SCREENSHOT_RELINK_LINE : copy.SCREENSHOT_LINKED_LINE;
}

/** The currency refusal: the existing line for GBP against NGN (afford.ts), the other-currency line for a code Stash does not keep. */
function currencyLine(code: string, mine: CurrencyCode, amountMinor: Pence): string {
  return code === 'GBP' || code === 'NGN' ? currencyMismatch({ typed: code, mine, amount: amountMinor }) : copy.screenshotOtherCurrency({ code, mine });
}

export interface ScreenshotPhotoCtx {
  snap: Snapshot;
  now: Date;
  /** How many pictures the message held (an exact repeat across overlapping pictures is one payment). */
  pictures: number;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** The router's dated-spend rule: today, or yesterday when it is a counted day of this week. */
  canLogOn: (day: IsoDay) => boolean;
  /** Amounts in the words beside the photo that are a spend (receiptTurn.ts captionSpends); [] for none. */
  captionAmounts: readonly Pence[];
}

/**
 * A 'bank_screenshot' read (receiptTurn's branch, with screenshotsOn). Returns true when the message was answered here; false when it
 * must be routed as usual (a linked person's photo with words: the words are answered as before this task).
 */
export async function screenshotTurn(state: UserState, raw: string, read: ScreenshotRead, c: ScreenshotPhotoCtx): Promise<boolean> {
  const words = raw.trim() !== '';
  if (hasLinkedBank(state)) {
    if (words) return false;
    await c.say('reply', linkedLine(state));
    return true;
  }
  const mine: CurrencyCode = state.profile.currency ?? currentCurrency();
  const other = screenCurrency(read, mine);
  if (other) { await c.say('reply', currencyLine(other.code, mine, other.amountMinor)); return true; }

  const today = c.snap.today;
  const sorted = screenRows(read, { today, capMinor: threshold('amount_cap', mine), pictures: c.pictures, canLogOn: c.canLogOn });
  const matches = matchCounted(sorted.offer, state.txns);
  const offer = sorted.offer.filter((_, i) => matches[i] === null);
  const counted = matches.filter((m) => m !== null).length;
  const maybe = matches.filter((m) => m === 'maybe').length;
  const leftOut = copy.leftOutWords({ counted, maybe, left: sorted.left, savings: sorted.savings });

  // Words beside the photo: an amount that is not a money-out row of this screen is named back, never logged (FAIL-SAFE, a user's
  // sentence). Only a row offered now, or one matched as already counted, is "the screen itself"; money in, a bill, an older or an
  // unclear row with the same amount does not hide a spend the person typed ("spent £20 on dinner" beside a £20 refund is named back).
  const onScreen = new Set(sorted.offer.map((r) => r.amountMinor));
  const offeredTotal = offer.reduce((s, r) => s + r.amountMinor, 0);
  const extra = c.captionAmounts.filter((p) => !onScreen.has(p) && p !== offeredTotal);
  const caption = extra.length ? copy.screenshotCaptionNotRead({ amounts: extra }) : null;

  if (offer.length === 0) {
    await c.say('reply', caption ? `${copy.screenshotNothingNew({ leftOut })} ${caption}` : copy.screenshotNothingNew({ leftOut }));
    return true;
  }
  const rows: ScreenshotRow[] = offer.map((r) => ({ day: r.day, amountMinor: r.amountMinor, label: r.label }));
  state.flow = { type: 'screenshot', rows, skipped: counted, currency: mine, at: c.now.toISOString() };
  const ask = copy.screenshotAsk({ count: rows.length, total: offeredTotal, days: rows.map((r) => r.day), today, leftOut });
  // The caption line goes before the closing question, so the question stays the last thing said.
  const cut = ask.lastIndexOf('. ');
  await c.say('question', caption ? `${ask.slice(0, cut + 1)} ${caption} ${ask.slice(cut + 2)}` : ask);
  return true;
}

export interface ScreenshotFlowCtx {
  deps: Deps;
  userId: string;
  state: UserState;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** The router's dated-spend rule, as for the photo (the day may have turned since the question). */
  canLogOn: (day: IsoDay) => boolean;
  /** The router's `remember`: puts the batch on the undo list (and notes the turn for "undo"). */
  remember: (change: ScreenshotBatchChange) => void;
}

/** A reply that carried the over-budget line counts as today's over alert (the router's overSaid, for the batch reply). */
function overSaid(state: UserState, after: Snapshot): void {
  if (after.day.overWeek) state.flags.overWeekAlertWeek = after.plan.weekStart;
  if (after.day.overToday) state.flags.overAlertDay = after.today;
}

/**
 * The answer to "Add them?". The router has already closed the flow and read the yes or no (handleFlow, case 'screenshot').
 *  - no: nothing added, one line.
 *  - yes: a bank linked since → the linked line, nothing added; another currency since → the currency line. Otherwise each row is
 *    checked again (its day still allowed, not counted since: a typed spend or the same screenshot sent twice), the rest are logged as
 *    one batch with ONE undo record, and one reply says what was added and where today stands.
 */
export async function screenshotFlowTurn(c: ScreenshotFlowCtx, flow: ScreenshotFlow, yes: boolean): Promise<void> {
  const { state } = c;
  if (!yes) return c.say('reply', copy.SCREENSHOT_NOT_ADDED_LINE);
  if (hasLinkedBank(state)) return c.say('reply', linkedLine(state));
  const mine: CurrencyCode = state.profile.currency ?? currentCurrency();
  const total0 = flow.rows.reduce((s, r) => s + r.amountMinor, 0);
  if (flow.currency !== mine) return c.say('reply', currencyLine(flow.currency, mine, total0));

  // Two different reasons a row offered at the photo is not added now, each said as what it is (never "counted" when it was not):
  //  - its day can no longer be logged (the day turned since the question: Tuesday's row asked about late on Wednesday);
  //  - it was counted since (a typed spend, the same screenshot added twice).
  const allowed = flow.rows.filter((r) => r.amountMinor > 0 && c.canLogOn(r.day));
  const otherDay = flow.rows.length - allowed.length;
  const matches = matchCounted(allowed.map((r) => ({ ...r, merchant: r.label })), state.txns);
  const rows = allowed.filter((_, i) => matches[i] === null);
  const countedSince = allowed.length - rows.length;
  if (rows.length === 0) return c.say('reply', copy.screenshotNothingLeft({ countedSince, otherDay }));

  const base = `cash_${c.now.getTime().toString(36)}_`;
  const txns: Txn[] = rows.map((r, i) => ({
    id: `${base}${state.txns.length + i}`,
    date: r.day,
    amount: -Math.abs(r.amountMinor),
    description: r.label.toUpperCase(),
    type: 'cash_manual',
    category: guessCategory(r.label),
  }));
  // Source 'cash': events sends no separate over alert; this reply says it (as for a typed spend).
  await afterNewTxns(c.deps, c.userId, txns, { source: 'cash' });
  const added = txns.filter((t) => state.txns.some((x) => x.id === t.id));
  const total = added.reduce((s, t) => s - t.amount, 0);
  c.remember({ kind: 'screenshot_batch', txns: added.map((t) => ({ ...t })), totalMinor: total });
  const after = refresh(state, c.now);
  const figure = spendFigure({ day: after.day, tomorrow: tomorrowDaily(after.plan, after.day) });
  await c.say('reply', copy.screenshotAdded({ count: added.length, total, countedSince, otherDay, figure }));
  overSaid(state, after);
}

/**
 * Words that say yes to "Add them?" beyond the usual yes ("add them", "add them all", "go on then", "yes add them", "ok add them").
 * FAIL-SAFE (a user's sentence): only a whole message of these words; anything with more in it ("add them but not the Tesco one") is
 * not a yes, the question is dropped and nothing is added.
 */
export function screenshotYes(raw: string): boolean {
  const t = normaliseText(raw).replace(/[!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:(?:yes|yeah|yep|ok|okay|sure)\s+)?(?:please\s+)?(?:add (?:them|it|those|these|those ones|them in)(?: all)?(?: please)?|go on(?: then)?(?: please)?)$/.test(t);
}

/** What the batch is called in "Do you mean …? Say "…"" and for a named undo ("undo the £84.20", "undo the £84.20 screenshot"). */
export function describeScreenshotBatch(ch: ScreenshotBatchChange): { what: string; say: string; amount: Pence; text: string } {
  const n = ch.txns.length;
  return {
    what: `the ${n === 1 ? 'payment' : `${n} payments`} from your screenshot`,
    say: `undo the ${formatExact(ch.totalMinor)}`,
    amount: ch.totalMinor,
    text: `screenshot payments ${ch.txns.map((t) => t.description.toLowerCase()).join(' ')}`,
  };
}

/**
 * Undo of the whole batch: every spend it added that is still there is removed, and nothing else. Returns the one line, or null when
 * none of them is there any more (the router then says "already gone").
 */
export function undoScreenshotBatch(state: UserState, ch: ScreenshotBatchChange, now: Date): string | null {
  const ids = new Set(ch.txns.map((t) => t.id));
  const here = state.txns.filter((t) => ids.has(t.id));
  if (here.length === 0) return null;
  state.txns = state.txns.filter((t) => !ids.has(t.id));
  if (state.flow?.type === 'same_payment' && ids.has(state.flow.cashId)) state.flow = undefined;
  const day = refresh(state, now).day;
  return copy.screenshotUndone({ count: here.length, total: here.reduce((s, t) => s - t.amount, 0), figure: todayLine(day) });
}

// ---------------------------------------------------------------------------
// Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1): a bank screenshot with split words ("split this with Jay", "split the Nando's with Sam")
// ---------------------------------------------------------------------------

/**
 * The screenshot's split. receiptTurn calls this first for a 'bank_screenshot' read whose caption is a split sentence with names, before
 * the screenshot branch (so it works with SCREENSHOT_ENABLED unset too: one row is read back for a yes, nothing else on the screen is
 * offered). Returns false when the words name an amount (or nothing on the screen fits): they are read as before.
 *  - One payment picked (receipts/screenshot.ts pickSplitRow): splitTurn.ts splitFromRow (a linked bank's stored payment is used, else the
 *    yes logs it; an older day stands alone). With no linked bank and other rows on the screen, one line says they were not added.
 *  - Not sure which: "Which one do you want to split with Jay: Nando's £42 or Uber £12.40?" (splitAsk.options).
 *  - No payment out in the account's currency: one line, nothing saved (the currency line for another currency).
 * FAIL-SAFE (bank text read by a model): only a clear payment out is used, and only after the read-back's yes. PRIVACY: the image bytes are
 * never seen here; the rows asked about (day, amount, tidy label) are kept in splitAsk until answered.
 */
export async function screenshotSplitTurn(state: UserState, s: Extract<SplitSentence, { kind: 'new' }>, read: ScreenshotRead, c: SplitTurnCtx): Promise<boolean> {
  const mine: CurrencyCode = state.profile.currency ?? currentCurrency();
  const label = s.label && !/^(?:(?:my|the|that)\s+)?(?:last|latest|most recent)(?:\s+\w+)?$/i.test(s.label.trim()) ? s.label : undefined;
  const pick = pickSplitRow(read, { ...(s.totalMinor !== undefined ? { totalMinor: s.totalMinor } : {}), ...(label ? { label } : {}) },
    { today: c.snap.today, currency: mine, capMinor: threshold('amount_cap', mine) });
  switch (pick.kind) {
    case 'no_match': return false;
    case 'none':
      await c.say('reply', pick.why === 'currency' ? currencyLine(pick.code!, mine, pick.amountMinor ?? 0) : copy.SCREENSHOT_SPLIT_NONE_LINE);
      return true;
    case 'ask': return askWhichRow(state, s.names, pick.options, c);
    case 'one': return splitFromRow(state, s.names, pick.row, c, !state.bank && pick.others > 0 ? { note: copy.SCREENSHOT_SPLIT_OTHERS_LINE } : {});
  }
}

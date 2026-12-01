// Splitting a bill in the chat (task 11.1). SPLIT_ENABLED=1 only: with the flag unset `splitTurn` returns false before reading
// anything and the router behaves exactly as before.
//
//   "split £60 dinner with Jay and Priya" -> "Split £60 for dinner: £20 each for you, Jay and Priya. Shall I save it?"
//   yes                                   -> the split is saved (page token, refs, the spend it belongs to), then ONE message to
//                                            forward: "Dinner, £20 each. Pay me here: <link>"
//   "Jay owes me 25 for the gig"          -> "Jay owes you £25 for the gig. Shall I save it?"
//   "who owes me", "Jay paid me", "Jay paid 10", "cancel the dinner split" -> one line each (and undo for each, router.ts)
//   "I owe Jay £20"                       -> one line, nothing saved (owner question: not built)
//
// Money (PLAN.md rule 1, BUILD-LOOP-RESUME-4 11.1): the person's own share is their spending, and the WHOLE payment stays counted as
// spending until money comes back. Nothing here takes anything out of spending or counts anything as income: a share marked paid
// ("Jay paid me") is only the split's record (task 11.4 nets a repayment that is SURE against the spend, the way a refund is).
// A split sentence never logs a spend twice. Its amount is a new spend only when no payment for it is in Stash:
//   - "split that" points at the spend just logged or the receipt just read (within SPLIT_REF_MS): that one, nothing logged;
//   - a payment with the same amount today or yesterday that is surely this bill (the spend logged just now; a receipt just linked;
//     the only text log with the same amount and a matching word) is used, nothing logged;
//   - FAIL-SAFE (money out): a payment with the same amount that may or may not be this bill is ASKED about in the read-back's one
//     question ("Is this the £60 Dishoom payment already in your spending?"): yes uses it, no logs the bill as a new spend;
//   - none: the yes logs the amount through the usual log path (the same-payment question and undo apply), so it is counted.
// FAIL-SAFE (a user's sentence): anything that is not plainly a split sentence (rules.ts parseSplit) is not read here; a split that
// cannot be made (a limit, a name, no amount) gets one line and saves nothing. Stash never moves or holds money (run 7 rule C) and
// never messages the people who owe: the person forwards the one message themselves.
// PRIVACY: names are FIRST NAMES only (rules.ts keeps the first word of "Jay Smith"). Contacts are written through knowledge.ts
// setContact, which keeps them out of every model prompt.
import type { Basket, CurrencyCode, Deps, IsoDay, KnowledgeItem, OutboundKind, Pence, Snapshot, SplitBill, SplitDraft, SplitPerson, Txn, UndoChange, UserState } from '../types';
import { featureOn, oweOn } from '../features';
import { addDays, diffDays } from '../clock';
import { MANUAL_MERGE_WINDOW_DAYS } from '../bank/sync';
import { currentCurrency, parseMoney } from '../money';
import { logAskReply } from './plainWords';
import { bankName } from '../engine/questions';
import { resolveMoves } from '../engine/moves';
import { owedShare, splitEvenly, splitsPerDay, type SplitRefusal, type SplitShares } from '../engine/split';
import { newSplitToken, splitLinkFor } from '../split/token';
import { paymentReference } from '../split/rails';
import * as copy from '../copy/split';
import { getKnowledge, setContact } from './knowledge';
import { payeeAsk, payeeUsable } from './payeeTurn';
import { basketTxn } from './receiptTurn';
import { formatShopKeyOf, mainShopKeyOf, shopKeyOf } from '../prices/book';
import { pickFromCandidates, type SplitCandidate } from '../receipts/screenshot';
import { receiptShopShown } from '../receipts/receipt';
import { SCREENSHOT_SPLIT_OTHERS_LINE as SCREEN_OTHERS_LINE } from '../copy/screenshot';
import { groupOwedNote } from './groupRequestTurn';
import { normaliseText, looksLikeSplitRequest, parseSplit, parseSplitReply, splitLikeAmount, splitWaysOf, type Correction, type SplitSentence } from './rules';

type Env = Record<string, string | undefined>;

/** Splitting is on only when SPLIT_ENABLED is exactly '1' (features.ts). */
export function splitOn(env: Env = process.env): boolean {
  return featureOn(env, 'SPLIT_ENABLED');
}

/** "split that" points back at a spend logged or a receipt read this recently: the router's OPEN_QUESTION_MS (kept here to avoid an import cycle). */
export const SPLIT_REF_MS = 30 * 60 * 1000;
/**
 * Open item A5: after "no" to "Split £8.75 for Boots with Sam?", a "split this with Alex" within this long means a new bill (its photo
 * is usually on the way), not Boots again. Naming the receipt's amount ("split the £8.75 with Alex") still splits it.
 */
export const DECLINED_SKIP_MS = 5 * 60 * 1000;
/** Open item A5 / live test O5: when the newest receipt whose split was just declined was read, or undefined. */
function declinedReceiptAt(state: UserState, now: Date): string | undefined {
  let at: string | undefined;
  for (const b of state.baskets ?? []) if (b.source === 'receipt' && declinedJustNow(b, now) && (!at || b.at > at)) at = b.at;
  return at;
}
const declinedJustNow = (b: Basket, now: Date): boolean => {
  const t = b.splitDeclinedAt ? Date.parse(b.splitDeclinedAt) : NaN;
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t <= DECLINED_SKIP_MS;
};

/**
 * Run 10 task 26 (owner, 16 Nov 2026: "when the user takes a picture of the receipt they can ask to split it; the system should be able to
 * read both"): splitting from a photo. PHOTO_SPLIT_ENABLED exactly '1', and photos (MEDIA_ENABLED=1) and splits (SPLIT_ENABLED=1) on too.
 * Unset: every path below is skipped and replies are exactly as before.
 */
export function photoSplitOn(env: Env = process.env): boolean {
  return env.PHOTO_SPLIT_ENABLED === '1' && featureOn(env, 'MEDIA_ENABLED') && featureOn(env, 'SPLIT_ENABLED');
}

/** "half this with Jay", "halve it with Jay": the one way of pointing back rules.ts parseSplit does not read (26.1). */
const HALF_THIS = /^\s*(?:half|halve)\s+(?=(?:this|that|it|the bill|the receipt)\b)/i;

/**
 * parseSplitFamily, plus "half this with Jay" when PHOTO_SPLIT_ENABLED=1 (read as "split this with Jay"). Unset: parseSplitFamily
 * exactly. FAIL-SAFE (a user's sentence): only that wording is added; anything else is read as before.
 */
export function parseSplitWords(raw: string): SplitSentence | null {
  const s = parseSplitFamily(raw);
  if (s || !photoSplitOn()) return s;
  const text = String(raw ?? '');
  return HALF_THIS.test(text) ? parseSplitFamily(text.replace(HALF_THIS, 'split ')) : null;
}

export interface SplitTurnCtx {
  deps: Deps;
  userId: string;
  snap: Snapshot;
  now: Date;
  say: (kind: OutboundKind, text: string) => Promise<void>;
  /** The router's undo list (UNDO_KEEP, UNDO_WINDOW_MS). */
  remember: (change: UndoChange) => void;
  /**
   * Run 10 task 26 (read only with PHOTO_SPLIT_ENABLED=1): may a spend go on this day (today, or yesterday when it is a counted day of
   * this week)? The router's own rule. Absent: today only.
   */
  canLogOn?: (day: IsoDay) => boolean;
  /**
   * Live check, 16 Nov: the message came with a photo Stash could not read as a bill. "split this" means THAT photo, so nothing older
   * (a receipt read earlier, a spend just logged, a recent card payment) is taken for it: the amount is asked for.
   */
  photoUnread?: boolean;
}

const currencyOf = (state: UserState): CurrencyCode => state.profile.currency ?? currentCurrency();
const sameFirst = (a: string, b: string): boolean => a.toLocaleLowerCase('en-GB') === b.toLocaleLowerCase('en-GB');
const words = (s: string | undefined): string[] => (s ?? '').toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 3);
const shareWord = (a: string | undefined, b: string | undefined): boolean => words(a).some((w) => words(b).includes(w));
const recent = (at: string | undefined, now: Date): boolean => {
  const t = at ? Date.parse(at) : NaN;
  return Number.isFinite(t) && now.getTime() - t >= 0 && now.getTime() - t <= SPLIT_REF_MS;
};

/**
 * The payment a split belongs to, as it stands: by id, else (its text log merged away into the bank payment by a sync, bank/sync.ts
 * mergeFetched, which deletes the log and marks the payment `cashMatched`) the one bank payment it became: same amount, cashMatched,
 * within the merge window of the day the split was made, held by no other split by id. The same read-side fallback as receipts
 * (receiptTurn.ts basketTxn), so bank/sync.ts is untouched. Two such payments: not sure which, undefined.
 */
export function splitTxn(state: UserState, split: SplitBill): Txn | undefined {
  if (!split.spendTxnId) return undefined;
  const direct = state.txns.find((t) => t.id === split.spendTxnId);
  if (direct) return direct;
  const merged = state.txns.filter((t) => t.cashMatched && t.amount === -split.totalMinor
    && Math.abs(diffDays(split.createdDay, t.date)) <= MANUAL_MERGE_WINDOW_DAYS + 1
    && !(state.splits ?? []).some((o) => o !== split && !o.cancelledAt && o.spendTxnId === t.id));
  return merged.length === 1 ? merged[0] : undefined;
}

/** A payment a split still holds (a cancelled split lets its payment go), the merged bank payment of a split's text log included. */
export function heldBySplit(state: UserState, txnId: string): boolean {
  return (state.splits ?? []).some((s) => !s.cancelledAt && (s.spendTxnId === txnId || splitTxn(state, s)?.id === txnId));
}

/** One the person logged by text (cash): its words are theirs. A bank payment's words are the bank's. */
const isOwnLog = (t: Txn): boolean => t.type === 'cash_manual' && t.id.startsWith('cash_') && t.account === undefined;
const ownWords = (t: Txn): string | undefined => {
  const d = t.description.toLowerCase().trim();
  return d && d !== 'cash spend' ? d : undefined;
};

/** Splits saved today (the person's local day), cancelled ones included. */
export function splitsToday(state: UserState, today: IsoDay): number {
  return (state.splits ?? []).filter((s) => s.createdDay === today).length;
}

// ---------------------------------------------------------------------------
// Which payment a split belongs to
// ---------------------------------------------------------------------------

/** The spend just logged (the newest change Stash made, a text log) or the receipt just read and linked, whichever is newer. */
export function justLogged(state: UserState, now: Date): Txn | null {
  return justLoggedAt(state, now)?.txn ?? null;
}

/** justLogged, with when it was logged or read. */
function justLoggedAt(state: UserState, now: Date): { txn: Txn; at: string } | null {
  const list = state.undo ?? [];
  const last = list[list.length - 1];
  let best: { txn: Txn; at: string } | null = null;
  if (last && !last.undone && last.change.kind === 'spend' && recent(last.at, now)) {
    const id = last.change.txn.id;
    const txn = state.txns.find((t) => t.id === id);
    if (txn && txn.amount < 0) best = { txn, at: last.at };
  }
  for (const b of state.baskets ?? []) {
    if (!b.txnId || !recent(b.at, now)) continue;
    const txn = basketTxn(state, b);
    if (txn && txn.amount < 0 && (!best || b.at > best.at)) best = { txn, at: b.at };
  }
  return best;
}

/**
 * Run 10 task 26.1 (PHOTO_SPLIT_ENABLED=1): the receipt just read (within SPLIT_REF_MS) that is NOT linked to a payment yet: "Add this
 * £36.30…?" is waiting, its cash question is, or it was kept only (an older day). The newest one. A receipt a split already stands on
 * (saved after it was read, same total, no spend) is not offered again.
 */
export function justReadReceipt(state: UserState, now: Date, o: { skipDeclined?: boolean } = {}): Basket | null {
  let best: Basket | null = null;
  for (const b of state.baskets ?? []) {
    if (b.source !== 'receipt' || b.txnId || !(b.totalMinor && b.totalMinor > 0) || !recent(b.at, now)) continue;
    if (o.skipDeclined && declinedJustNow(b, now)) continue;
    if ((state.splits ?? []).some((x) => !x.cancelledAt && !x.spendTxnId && x.totalMinor === b.totalMinor && x.createdAt >= b.at)) continue;
    if (!best || b.at >= best.at) best = b;
  }
  return best;
}

/**
 * Run 10 (found by the Part B builder; always on): the payments the ENGINE reads as a move between the person's own accounts, the same
 * reading the spending figures use (engine/moves.ts resolveMoves, run first in analyse): savings words ("TO SAVINGS POT"), an own pair,
 * a card payoff waiting for its card's credit, a remembered "my own account" answer. The bank adapter may have saved such a payment as a
 * plain transfer ('faster_payment'), so the saved type alone is not enough. None of these is ever a split's spend: it is not spending.
 * FAIL-SAFE (money out): a transfer the engine is still asking about (`unsure`) counts as spending meanwhile, so it stays a candidate and
 * is asked about in the read-back, as before. TrueLayer, Mono and Plaid payments alike (the engine reads their ids, not the adapter).
 */
export function engineOwnIds(state: UserState, today: IsoDay): Set<string> {
  return new Set(resolveMoves(state.txns, today, state.rules ?? []).filter((t) => t.type === 'transfer_own').map((t) => t.id));
}

export type SpendLink = { spendTxnId: string } | { askTxnId: string; ask: copy.AskAbout } | { logOnYes: true }
  /** Open item A2: the same bill (same amount, its name) is already split: "That one's already split", nothing asked or saved. */
  | { alreadySplit: true };

/** Words of a payment's name that say which bill it is ("the", "and" say nothing). */
const NAME_FILLER = new Set(['the', 'and', 'for', 'from', 'with', 'payment', 'card', 'spend']);
const nameWords = (s: string | undefined): string[] => words(s).filter((w) => !NAME_FILLER.has(w));
/** Open item A2: a payment whose name is the bill's ("basil table" logged, "Basil Table" on the screen). */
const namesBill = (t: Txn, label: string | undefined): boolean => {
  const mine = nameWords(label);
  return mine.length > 0 && nameWords(isOwnLog(t) ? ownWords(t) : `${bankName(t)} ${t.counterparty ?? ''}`).some((w) => mine.includes(w));
};

/**
 * The payment a typed bill belongs to (see the money note at the top). Candidates: money out of exactly `totalMinor` today or
 * yesterday. FAIL-SAFE (money out, rework round 1): every one of them is either used (only when surely this bill) or asked about in
 * the read-back's one question; none is ever skipped, because skipping one would log the bill a second time. A text log in other
 * words ("food", "at Dishoom", "a meal out" for a "dinner" split) may well be the same bill: asked ("Is this the £60 you logged for
 * food?"), never assumed different.
 *   - the spend just logged: used when its words fit (or there are none to compare), else asked about;
 *   - only payments another split already holds: the newest is asked about (yes: already split, nothing saved; no: a new spend);
 *   - the only text log with a matching word: used;
 *   - anything else: the newest is asked about.
 */
export function linkFor(state: UserState, totalMinor: Pence, label: string | undefined, o: { now: Date; today: IsoDay; fromPhoto?: boolean }): SpendLink {
  const yesterday = addDays(o.today, -1);
  // A direct debit or standing order is a bill (Three Mobile, rent), never the meal or night out being split: not a candidate. Nor is a
  // move the engine reads as the person's own, whatever type the bank adapter saved (engineOwnIds).
  const own = engineOwnIds(state, o.today);
  const same = state.txns.filter((t) => t.amount === -totalMinor && (t.date === o.today || t.date === yesterday) && t.type !== 'transfer_own' && !own.has(t.id) && t.type !== 'direct_debit' && t.type !== 'standing_order');
  if (same.length === 0) return { logOnYes: true };
  const differs = (t: Txn): boolean => isOwnLog(t) && !!label && !!ownWords(t) && !shareWord(ownWords(t), label);
  // Open item A2: a bill from a photo (a resent screenshot or receipt) whose payment of the same name is already split, with no other
  // payment of its name free: said so straight away, never "Is this the £36 you logged for basil table?" and a second "no" (FAIL-SAFE:
  // nothing is saved or logged). A typed bill ("split £60 dinner with Priya") may be a second dinner: still asked, as before.
  if (o.fromPhoto && same.some((t) => heldBySplit(state, t.id) && namesBill(t, label)) && !same.some((t) => !heldBySplit(state, t.id) && namesBill(t, label))) {
    return { alreadySplit: true };
  }
  const just = justLogged(state, o.now);
  if (just && same.some((t) => t.id === just.id)) {
    return differs(just) || heldBySplit(state, just.id) ? { askTxnId: just.id, ask: askAbout(just, label) } : { spendTxnId: just.id };
  }
  const candidates = same.filter((t) => !heldBySplit(state, t.id));
  if (candidates.length === 0) return { askTxnId: same[same.length - 1].id, ask: askAbout(same[same.length - 1], label) };
  const only = candidates.length === 1 ? candidates[0] : undefined;
  if (only && isOwnLog(only) && label && shareWord(ownWords(only), label)) return { spendTxnId: only.id };
  // Not sure which (or whether): ask about the newest.
  const newest = [...candidates].sort((a, b) => (a.date === b.date ? state.txns.indexOf(b) - state.txns.indexOf(a) : a.date < b.date ? 1 : -1))[0];
  return { askTxnId: newest.id, ask: askAbout(newest, label) };
}

function askAbout(t: Txn, label?: string): copy.AskAbout {
  if (!isOwnLog(t)) return { kind: 'bank', name: titleCase(bankName(t)) };
  const own = ownWords(t);
  // Open item A2: a log kept in capitals is shown in the bill's own capitals when it is the same name ("Basil Table", not "basil table").
  const shown = own && label && own === label.toLowerCase().trim() ? label.trim() : own;
  return { kind: 'cash', ...(shown ? { label: shown } : {}) };
}

function titleCase(raw: string): string {
  const w = raw.toLowerCase().replace(/[^a-z' &-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return w.replace(/\b[a-z]/g, (ch) => ch.toUpperCase()) || 'bank';
}

/** Words that point at "the last thing I paid" rather than naming it: "split the last one", "my last payment", "the last bill". */
const LAST_WORDS = /^(?:(?:my|the|that)\s+)?(?:last|latest|most recent)(?:\s+(?:one|payment|spend|bill|purchase|transaction))?$/i;

/**
 * Owner, 15 Nov 2026: with a bank linked, the bill is already in the spending ("£18 at Nando's"), so "split that bill with Jay" means
 * that payment. When nothing was just logged or read: the card payments (and text logs) today or yesterday that no split holds, newest
 * first. One: it is read back with its name and amount for a yes ("Split £18 for Nandos: £9 each…"). Several: Stash asks which, naming
 * the newest two. A bill (direct debit, standing order), a move between own accounts, cash out or a refund is never one of them.
 */
export function recentCardSpends(state: UserState, o: { today: IsoDay }): Txn[] {
  const yesterday = addDays(o.today, -1);
  const hits = state.txns.filter((t) => t.amount < 0 && (t.date === o.today || t.date === yesterday)
    && (t.type === 'card' || t.type === 'cash_manual') && !heldBySplit(state, t.id));
  return [...hits].sort((a, b) => (a.date === b.date ? state.txns.indexOf(b) - state.txns.indexOf(a) : a.date < b.date ? 1 : -1));
}

/** A short name for a payment ("NANDOS 1234 LONDON" -> "Nandos", "ASOS.COM" -> "Asos"); a text log keeps its own words. */
export function payName(t: Txn): string | undefined {
  if (isOwnLog(t)) return ownWords(t);
  const name = titleCase(bankName(t)).replace(/\s+(?:Com|Co Uk|Co|Uk|Ltd|Limited|Plc|Stores?)$/i, '').trim();
  return name && name !== 'Bank' ? name : undefined;
}

/** A recent payment that matches a label only ("split the taxi with Sam", "Jay owes me 25 for the gig"): exactly one, or null. */
function byLabel(state: UserState, label: string, o: { now: Date; today: IsoDay }): Txn | null {
  const yesterday = addDays(o.today, -1);
  const own = engineOwnIds(state, o.today);
  const hits = state.txns.filter((t) => t.amount < 0 && (t.date === o.today || t.date === yesterday) && !heldBySplit(state, t.id) && t.type !== 'transfer_own' && !own.has(t.id)
    && shareWord(isOwnLog(t) ? ownWords(t) : bankName(t), label));
  return hits.length === 1 ? hits[0] : null;
}

// ---------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Family words as names (run 8, owner question 143)
// ---------------------------------------------------------------------------

/**
 * Family words a person splits with, and the name the split keeps: "mum", "my mum", "mom" -> "Mum"; "my brother", "bro" -> "Brother".
 * The bank match (engine/splitMatch.ts, task 17.1) cannot agree a bank name with "Mum", so the first repayment asks "Is this from
 * Mum?" and the yes remembers the payer's name (a payer alias), so later ones do not ask.
 * Partners, friends and other relationship words are not here (rules.ts NOT_A_NAME still refuses them).
 */
export const FAMILY_NAMES: Readonly<Record<string, string>> = {
  mum: 'Mum', mom: 'Mum', mam: 'Mum', mummy: 'Mum', mommy: 'Mum', mother: 'Mum',
  dad: 'Dad', daddy: 'Dad', father: 'Dad',
  brother: 'Brother', bro: 'Brother', sister: 'Sister', sis: 'Sister',
  nan: 'Nan', nana: 'Nan', nanna: 'Nan', gran: 'Gran', granny: 'Gran', grandma: 'Grandma', grandmother: 'Grandma',
  grandad: 'Grandad', granddad: 'Grandad', grandpa: 'Grandpa', grandfather: 'Grandad',
  auntie: 'Auntie', aunty: 'Auntie', aunt: 'Auntie', uncle: 'Uncle', cousin: 'Cousin', son: 'Son', daughter: 'Daughter',
  // Terra round 3 (S5): any one person they share a home, a job or a life with works like a name ("flatmate owes me 25 for the electric",
  // "split 22 with my flatmate", "my boss paid me back"). One person only: "my mates" stays no name. "mate" and "friend" are kept out
  // (a sign-off, "cheers mate", and "my friend Jay" names Jay): rules.ts drops them before a name.
  flatmate: 'Flatmate', housemate: 'Housemate', roommate: 'Roommate', boss: 'Boss', colleague: 'Colleague', workmate: 'Workmate',
  partner: 'Partner', boyfriend: 'Boyfriend', girlfriend: 'Girlfriend', husband: 'Husband', wife: 'Wife', neighbour: 'Neighbour',
  neighbor: 'Neighbour', landlord: 'Landlord', landlady: 'Landlady',
  // (Terra round 5, F1: "lent my niece 20".)
  niece: 'Niece', nephew: 'Nephew',
  // (Terra round 6, G4: "I bought my grandson a bike for £120, he's paying me back £20 a month".)
  grandson: 'Grandson', granddaughter: 'Granddaughter', grandkid: 'Grandkid', grandchild: 'Grandchild', stepson: 'Stepson', stepdaughter: 'Stepdaughter',
  godson: 'Godson', goddaughter: 'Goddaughter',
};

/**
 * Terra round 5 (F1): "mate", "friend" and "pal" name the person only at the very start, with "my" or "our", before what they owe or paid
 * ("my mate owes me £6 for cinema ticket", "my mate paid me £20"). Never anywhere else: "cheers mate", "split it with my mate Jay" (Jay),
 * "my mates" are read as before.
 */
const FRIEND_NAMES: Readonly<Record<string, string>> = { mate: 'Mate', friend: 'Friend', pal: 'Pal', buddy: 'Buddy', bestie: 'Bestie' };
const FRIEND_FIRST = /^((?:(?:hey|hi|so|ok|okay|oh|btw|and|also)\s+)*)(?:my|our)\s+(mate|friend|pal|buddy|bestie)(?=\s+(?:still\s+)?owes\s+me\b|(?:'s|\s+has|\s+just|\s+finally|\s+already)*\s+(?:paid|payed|sent|transferred|gave)\s+me\b)/i;

/** The name a family word is kept as ('Mum'), or null. */
export function familyName(word: string): string | null {
  return FAMILY_NAMES[String(word ?? '').trim().toLowerCase()] ?? null;
}

/** True when a split name is one of the family names (it is kept as said, never as a contact: no relationship is stored as knowledge). */
export function isFamilyName(name: string): boolean {
  return Object.values(FAMILY_NAMES).includes(String(name ?? '').trim()) || Object.values(FRIEND_NAMES).includes(String(name ?? '').trim());
}

/** Stand-ins rules.ts parseSplit reads as first names (letters only, never a real name), one per family name. */
const STAND_IN = 'Qxzfam';
const standInFor = (name: string): string => `${STAND_IN}${name.toLowerCase()}`;
const FAMILY_WORDS = Object.keys(FAMILY_NAMES).join('|');
/** Where one person's name starts in a split sentence: the sentence start, after "with", "between", "among", "and", "plus", a comma, "&", "+". */
const CHUNK_START = String.raw`(?<=^|\b(?:with|between|among|amongst|and|plus)\s+|[,&+]\s*)`;
/** Words that end a name chunk (the next name, the label, the verb of "Mum owes me", the polite tail), so they are never a name themselves. */
const CHUNK_END_WORDS = 'and|plus|for|on|at|owes|owe|still|paid|payed|sent|transferred|gave|has|just|finally|already|now|me|too|please|pls|thanks|thank|ta|mate|stash';
/** Where the chunk must end: the sentence end, a comma, "&", "+", one of CHUNK_END_WORDS, or "'s" before a verb ("Mum's paid me"). */
const CHUNK_END = String.raw`(?=\s*[?.!]*\s*$|\s*[,&+]|\s+(?:${CHUNK_END_WORDS})\b|\s+[£₦$€]?\d|'s\s+(?:paid|payed|sent|transferred|gave|just|finally|already|now)\b)`;
/**
 * A WHOLE name chunk that is a family word, with an optional "my"/"our" ("mum", "my mum", "our dad"; group 1), the family word (group
 * 2), and the one word after it, if any (group 3: "my uncle Bob", "aunt Sue", or a sign-off such as "my mum x"). A family word inside
 * another chunk ("Jay's son", "the mum present") is never matched (review of 17.2, finding 2).
 */
const FAMILY_CHUNK = new RegExp(
  String.raw`${CHUNK_START}(?:(my|our|the)\s+)?(${FAMILY_WORDS})(?:\s+(?!(?:${CHUNK_END_WORDS}|${FAMILY_WORDS})\b)(\p{L}[\p{L}'-]{0,29}))?${CHUNK_END}`,
  'giu',
);

/**
 * Words people end a text with. Never a name, in any case ("my mum x", "my sister X", "dad lol"): the family name is kept (rework 2).
 */
const SIGN_OFFS = new Set(['x', 'xx', 'xxx', 'xxxx', 'lol', 'lmao', 'haha', 'hahaha', 'ha', 'ok', 'okay', 'k', 'kk', 'yeah', 'yea', 'yep', 'yh',
  'ya', 'tho', 'though', 'babe', 'babes', 'hun', 'asap', 'pls', 'plz', 'please', 'mate', 'thx', 'ty', 'ta', 'innit', 'fr', 'tbh', 'btw',
  'cheers', 'thanks', 'bro', 'fam', 'love', 'luv', 'hon', 'dear', 'sorry', 'soz']);

/**
 * The word after a family word is the person's name ("my uncle Bob" -> "Bob") only when it is typed with a capital, is not a sign-off,
 * and rules.ts reads it as a first name on its own (its firstNameOf / NOT_A_NAME, asked through parseSplit so the rule is the same one).
 * FAIL-SAFE: anything else keeps the family name ("my sister x" -> "Sister"), never a stray word as a name or a contact.
 */
function nameAfterFamily(word: string | undefined): boolean {
  if (!word || !/^\p{Lu}/u.test(word) || SIGN_OFFS.has(word.toLowerCase())) return false;
  const probe = parseSplit(`split £1 with ${word}`);
  return probe?.kind === 'new' && probe.names.length === 1 && probe.names[0] === word;
}

/** "Nana" typed with a capital and no "my" is a first name (common in Ghana and Nigeria): kept as "Nana", never "Nan" (rework 2). */
const NANA_NAME = `${STAND_IN}keepnana`;

/** The name a split keeps for a parsed name: a stand-in back to its family name, a bare family word ("Father") to its name ("Dad"). */
function keptName(n: string): string {
  if (n.toLowerCase() === NANA_NAME.toLowerCase()) return 'Nana';
  const friend = Object.values(FRIEND_NAMES).find((f) => standInFor(f).toLowerCase() === n.toLowerCase());
  if (friend) return friend;
  const hit = Object.values(FAMILY_NAMES).find((f) => standInFor(f).toLowerCase() === n.toLowerCase());
  return hit ?? familyName(n) ?? n;
}

function withNames(s: SplitSentence): SplitSentence {
  switch (s.kind) {
    case 'new': return { ...s, names: s.names.map(keptName) };
    case 'owed': case 'paid': return { ...s, name: keptName(s.name) };
    case 'cancel': return s.name ? { ...s, name: keptName(s.name) } : s;
    default: return s;
  }
}

/**
 * parseSplit with family words read as names (owner question 143). A name chunk that is wholly a family word ("mum", "my mum") becomes
 * a stand-in name and is kept as the family name ("Mum"); "my uncle Bob" keeps "Bob". That reading is used only when every stand-in
 * landed in a name (never in a label); otherwise the sentence is read exactly as before. A family word rules.ts reads as a name
 * ("father", "mother", "nanna") is kept as its family name too ("Dad", "Mum", "Nan"), the same as "my father". Pure.
 */
export function parseSplitFamily(raw: string): SplitSentence | null {
  const said = String(raw ?? '');
  const text = said.replace(FRIEND_FIRST, (_m, lead: string, word: string) => `${lead}${standInFor(FRIEND_NAMES[word.toLowerCase()])}`);
  const swapped = text.replace(FAMILY_CHUNK, (_m, my: string | undefined, word: string, after?: string) => {
    if (after && nameAfterFamily(after)) return after; // "my uncle Bob": Bob
    const stand = !my && word === 'Nana' ? NANA_NAME : standInFor(familyName(word) ?? word);
    // Any other word after it stays in the sentence, beside the stand-in, as rules.ts would read it (a sign-off is dropped there as a
    // second word of the name; "tomorrow" still makes it not a split, as before).
    return after ? `${stand} ${after}` : stand;
  });
  if (swapped !== text) {
    const s = parseSplit(swapped);
    const label = s && 'label' in s ? s.label : undefined;
    const inLabel = !!label && label.toLowerCase().includes(STAND_IN.toLowerCase());
    if (s && !inLabel && (s.kind === 'new' || s.kind === 'owed' || s.kind === 'paid' || s.kind === 'cancel')) return withNames(s);
  }
  const plain = parseSplit(text);
  return plain ? withNames(plain) : null;
}

// ---------------------------------------------------------------------------
// Run 10 task 26.4 (PHOTO_WAIT_ENABLED=1): words first, photo second
// ---------------------------------------------------------------------------

/**
 * How far back a split sentence still belongs to the photo that follows it ("split this with Jay", then the receipt photo). OWNER
 * QUESTION (build default 60 seconds).
 */
export const PHOTO_CONTEXT_BACK_MS = 60_000;

/**
 * Hardening round 5 (rig R4-T5 EDGE-10): a split read-back made from those words (an older receipt or payment) still waiting is replaced
 * by the photo that follows within this long, so two split questions are never open. The person sends the photo after the first reply.
 */
export const PHOTO_REPLACE_MS = 5 * 60_000;

/** The photo wait (and 26.4) is on only when PHOTO_WAIT_ENABLED is exactly '1'. server/inbound.ts reads the same switch. */
export function photoWaitOn(env: Env = process.env): boolean {
  return env.PHOTO_WAIT_ENABLED === '1';
}

/**
 * Task 26.4: a photo with no words arrives, and the person's text just before it (at most PHOTO_CONTEXT_BACK_MS earlier) was a split
 * sentence that pointed back with no amount ("split this with Jay"), and Stash's answer to it is still an open question that saved nothing
 * (a "Which one…?"/"How much…?" asked after that text, or a split read-back made from it). Then that question is retired and the text is
 * returned, to be read as the photo's caption. Null (nothing changed) otherwise, and always with PHOTO_WAIT_ENABLED or SPLIT_ENABLED unset.
 * FAIL-SAFE: nothing else is ever pulled forward, and a split already saved is never touched (it is not a waiting question).
 */
export function textBeforePhoto(state: UserState, now: Date, out?: { replaced?: { label?: string; totalMinor: Pence } }): string | null {
  if (!photoWaitOn() || !splitOn()) return null;
  const inbox = state.inbox ?? [];
  // The photo itself is the newest inbound message (recorded with no words); the one before it is the text.
  const last = inbox[inbox.length - 1];
  const prev = last && last.text.trim() === '' ? inbox[inbox.length - 2] : undefined;
  if (!prev || !prev.text.trim()) return null;
  const age = now.getTime() - Date.parse(prev.at);
  if (!(age >= 0 && age <= PHOTO_REPLACE_MS)) return null;
  const s = parseSplitWords(prev.text);
  if (s?.kind !== 'new' || s.ref !== 'that' || s.totalMinor !== undefined) return null;
  const ask = state.splitAsk;
  if (age <= PHOTO_CONTEXT_BACK_MS && ask && !ask.options && ask.at >= prev.at && now.getTime() - Date.parse(ask.at) <= SPLIT_ASK_MINUTES * 60_000) {
    state.splitAsk = undefined;
    return prev.text;
  }
  const flow = state.flow;
  if (flow?.type === 'split' && flow.at >= prev.at && !flow.draft.owed) {
    state.flow = undefined;
    // Open item A4 (the harder case): the words alone were read back as another bill (the coffee just logged); the photo's reply says so.
    if (out) out.replaced = { ...(flow.draft.label ? { label: flow.draft.label } : {}), totalMinor: flow.draft.totalMinor };
    return prev.text;
  }
  return null;
}

/** Returns true when the text was a split sentence and has been answered. SPLIT_ENABLED unset: false at once. */
/** How long a "Who is it with?" / "How much was it?" waits for its short answer. */
export const SPLIT_ASK_MINUTES = 15;

type SplitAsk = NonNullable<UserState['splitAsk']>;

/** Asks for what the split still needs and remembers what it already has, so a short answer finishes it. */
async function askForRest(state: UserState, known: Omit<SplitAsk, 'at'>, c: SplitTurnCtx, options: copy.PayOption[] = []): Promise<true> {
  // A newer question retires an older read-back: a "yes" now answers this one, never saves the split asked about before.
  if (state.flow?.type === 'split') state.flow = undefined;
  state.splitAsk = { ...known, at: c.now.toISOString() };
  const currency = currencyOf(state);
  // (Live recheck R1: a spend logged before a receipt whose split was just declined is not "that", so the amount is still needed.)
  const justAt = known.ref === 'that' ? justLoggedAt(state, c.now) : null;
  const declinedAt = justAt && photoSplitOn() ? declinedReceiptAt(state, c.now) : undefined;
  const needsAmount = known.totalMinor === undefined && !(justAt && !(declinedAt && justAt.at < declinedAt));
  const short = known.ways !== undefined && (known.names?.length ?? 0) + 1 < known.ways ? known.ways - 1 - (known.names?.length ?? 0) : 0;
  if (known.names?.length && short > 0) {
    await c.say('question', copy.askWhoElse(known.names, known.ways ?? 0));
  } else if (known.names?.length && needsAmount) {
    await c.say('question', known.ref === 'that' && !known.label ? copy.whichAmount(known.names, options, currency) : copy.askAmount(known.names, known.label));
  }
  else await c.say('question', copy.askWho(known.totalMinor, currency, known.label, known.names?.length ? undefined : known.ways));
  return true;
}

/**
 * The short answer to Stash's own "Who is it with?" or "How much was it?" ("Jay and Sam", "£60", "Jay £100"). Null when the text is
 * not such an answer: the waiting ask is dropped and the text is read as usual (FAIL-SAFE: nothing is saved without the read-back's yes).
 */
async function answerAsk(state: UserState, raw: string, c: SplitTurnCtx): Promise<boolean | null> {
  const ask = state.splitAsk;
  if (!ask) return null;
  state.splitAsk = undefined;
  if (c.now.getTime() - Date.parse(ask.at) > SPLIT_ASK_MINUTES * 60_000) return null;
  // Run 10 task 26.2: "Which one do you want to split with Jay: Nando's £42 or Uber £12.40?" (only ever asked with PHOTO_SPLIT_ENABLED=1).
  // FAIL-SAFE (a user's sentence): an answer that picks neither drops the question; the text is read as usual, nothing saved.
  if (ask.options?.length && ask.names?.length) {
    const opt = photoSplitOn() ? pickOption(ask.options, raw) : null;
    return opt ? splitFromRow(state, ask.names, { ...opt, merchant: opt.label }, c) : null;
  }
  const r = parseSplitReply(raw, parseSplitFamily);
  if (!r) return null;
  // "three ways" with one name so far: the next names are added ("Sam" after "Jay"); otherwise new names replace the old ones.
  const adding = !r.correction && ask.ways !== undefined && !!ask.names?.length && !!r.names?.length && ask.names.length + 1 < ask.ways;
  const names = adding ? [...ask.names!, ...r.names!.filter((n) => !ask.names!.includes(n))] : r.names ?? ask.names;
  const ways = ask.ways;
  // More people than the ways said ("three ways", then Jay, Sam and Alex): never quietly a four-way split. Ask for everyone again.
  if (ways !== undefined && names?.length && names.length + 1 > ways) {
    const total = r.totalMinor ?? ask.totalMinor;
    state.splitAsk = { ...(total !== undefined ? { totalMinor: total } : {}), ...(ask.label ? { label: ask.label } : {}), at: c.now.toISOString() };
    await c.say('question', copy.waysClash(ways, names));
    return true;
  }
  if (ways !== undefined && names?.length && names.length + 1 < ways) {
    return askForRest(state, { names, ways, ...(r.totalMinor ?? ask.totalMinor) !== undefined ? { totalMinor: (r.totalMinor ?? ask.totalMinor)! } : {}, ...(ask.label ? { label: ask.label } : {}), ...(ask.ref ? { ref: ask.ref } : {}) }, c);
  }
  const totalMinor = r.totalMinor ?? ask.totalMinor;
  const label = ask.label ?? r.label;
  const ref = totalMinor === undefined ? ask.ref : undefined;
  if (!names?.length || (totalMinor === undefined && !(ref === 'that' && justLogged(state, c.now)))) {
    return askForRest(state, { ...(names?.length ? { names } : {}), ...(totalMinor !== undefined ? { totalMinor } : {}), ...(label ? { label } : {}), ...(ref ? { ref } : {}) }, c);
  }
  // Terra round 7: the amount answers "Which one… like "£10" for eBay or "£3.59" for Tesco Extra": the one card payment of that amount
  // is the bill (it is not asked about again as "already in your spending?").
  const picked = ask.ref === 'that' && totalMinor !== undefined
    ? recentCardSpends(state, { today: c.snap.today }).filter((t) => -t.amount === totalMinor) : [];
  return startSplit(state, { kind: 'new', names, ...(totalMinor !== undefined ? { totalMinor } : {}), ...(label ? { label } : {}), ...(ref ? { ref } : {}) }, c,
    picked.length === 1 ? picked[0] : undefined);
}

export async function splitTurn(state: UserState, raw: string, c: SplitTurnCtx): Promise<boolean> {
  if (!splitOn()) return false;
  const s = parseSplitWords(raw); // (parseSplitFamily exactly, unless PHOTO_SPLIT_ENABLED=1)
  const reply = async (text: string) => { await c.say('reply', text); return true; };
  // A whole split sentence always wins; otherwise a short answer to Stash's own question finishes the waiting split.
  const before = state.splitAsk && c.now.getTime() - Date.parse(state.splitAsk.at) <= SPLIT_ASK_MINUTES * 60_000 ? state.splitAsk : undefined;
  if (!s || s.kind === 'who') {
    const answered = await answerAsk(state, raw, c);
    if (answered !== null) return answered;
  } else {
    state.splitAsk = undefined;
  }
  // "split the bill with ..." that could not be read whole: ask for it plainly (keeping any amount), never log it as a spend.
  if (!s) {
    if (!looksLikeSplitRequest(raw)) return false;
    const totalMinor = splitLikeAmount(raw);
    // "split £90 3 ways with Jay": the count does not match the names, so Jay and the £90 are kept and Stash asks who else.
    const w = splitWaysOf(raw);
    const named = w.ways ? parseSplitFamily(w.text) : null;
    const names = named?.kind === 'new' ? named.names : undefined;
    return askForRest(state, { ...(totalMinor !== undefined ? { totalMinor } : {}), ...(names ? { names } : {}), ...(w.ways ? { ways: w.ways } : {}) }, c);
  }
  switch (s.kind) {
    case 'i_owe': return reply(copy.iOwe(oweOn()));
    case 'list': {
      // (Group links, 23 Nov 2026; GROUP_REQUEST_ENABLED=1 only: a live one's tally follows, as its own paragraph. Else '' and as before.)
      const group = groupOwedNote(state, c.now);
      const owed = copy.whoOwes(owedRows(state), currencyOf(state));
      return reply(group ? `${owed}\n\n${group}` : owed);
    }
    case 'paid': return paidTurn(state, s, c);
    case 'cancel': return cancelTurn(state, s, c);
    case 'who': {
      // "split the bill with them" right after Stash asked: what it already had (the £100) is kept.
      const totalMinor = s.totalMinor ?? before?.totalMinor;
      const label = s.label ?? before?.label;
      // (Terra round 2, R3: a new amount is a new bill: the ways of the one asked before are not carried onto it.)
      const ways = splitWaysOf(raw).ways ?? (s.totalMinor === undefined || s.totalMinor === before?.totalMinor ? before?.ways : undefined);
      return askForRest(state, { ...(totalMinor !== undefined ? { totalMinor } : {}), ...(label ? { label } : {}), ...(ways ? { ways } : {}), ...(s.ref && totalMinor === undefined ? { ref: s.ref } : {}) }, c);
    }
    case 'new':
    case 'owed':
      return startSplit(state, s, c);
  }
}

function refusal(r: SplitRefusal, o: { currency: CurrencyCode; name?: string; totalMinor?: Pence }): string {
  switch (r) {
    case 'too_big': return copy.tooBig(o.currency);
    case 'too_many_people': return copy.tooManyPeople();
    case 'no_people': return copy.whoWith();
    case 'same_name': return copy.sameName();
    case 'share_zero': return copy.shareZero();
    case 'share_over_total': return copy.shareOverTotal({ name: o.name ?? 'Their', totalMinor: o.totalMinor ?? 0, currency: o.currency });
  }
}

/**
 * Owner test, 16 Nov 2026: a receipt photo sent with "split this with Jay". The receipt was read and is not in the spending yet (its "Add
 * this £36.30…?" question is replaced): the read-back splits the receipt's total, and its yes logs that total once and links the receipt
 * to it. `lead` is the receipt line ("Got your Nando's receipt, 6 items."). Nothing is saved or logged without the yes.
 */
export async function splitFromReceipt(state: UserState, names: string[], r: { totalMinor: Pence; shop?: string; basketId: string; lead: string; day?: IsoDay }, c: SplitTurnCtx): Promise<boolean> {
  const currency = currencyOf(state);
  // (Run 10 task 26.1 passes no lead: the receipt's line was its own message before.)
  const lead = r.lead ? `${r.lead} ` : '';
  if (splitsToday(state, c.snap.today) >= splitsPerDay()) { await c.say('reply', `${lead}${copy.tooManyToday()}`); return true; }
  const shares = splitEvenly(r.totalMinor, names, currency);
  if ('refused' in shares) { await c.say('reply', `${lead}${refusal(shares.refused, { currency })}`); return true; }
  const draft: SplitDraft = {
    ...(r.shop ? { label: r.shop } : {}), currency, totalMinor: shares.totalMinor, ownShareMinor: shares.ownShareMinor, people: shares.people,
    logOnYes: true, basketId: r.basketId, ...(r.day ? { day: r.day } : {}),
  };
  state.flow = { type: 'split', awaiting: 'confirm', draft, at: c.now.toISOString() };
  await c.say('question', `${lead}${copy.readBack(draft)}`);
  return true;
}

// ---------------------------------------------------------------------------
// Run 10 task 26 (PHOTO_SPLIT_ENABLED=1): splitting from a photo
// ---------------------------------------------------------------------------

const receiptShop = receiptShopShown;
const canLogOnOf = (c: SplitTurnCtx) => c.canLogOn ?? ((day: IsoDay) => day === c.snap.today);

/**
 * The read-back of a split from a photo, with its one question. `link` null: a split that stands alone (no spend logged, none linked),
 * from a day Stash does not add to; `note` (that day, or that the screen's other payments were not added) goes before the question.
 * `day`: the bill's day when not today, so a spend the yes logs goes on it. `basketId`: the receipt the yes links to its spend.
 */
async function offerSplit(state: UserState, names: string[], o: {
  totalMinor: Pence; label?: string; link: SpendLink | null; day?: IsoDay; basketId?: string; note?: string;
}, c: SplitTurnCtx): Promise<true> {
  const currency = currencyOf(state);
  const reply = async (text: string): Promise<true> => { await c.say('reply', text); return true; };
  if (splitsToday(state, c.snap.today) >= splitsPerDay()) return reply(copy.tooManyToday());
  if (o.link && 'alreadySplit' in o.link) return reply(copy.alreadySplit());
  const shares = splitEvenly(o.totalMinor, names, currency);
  if ('refused' in shares) return reply(refusal(shares.refused, { currency }));
  const link = o.link;
  const logs = !!link && ('logOnYes' in link || 'askTxnId' in link); // a "no" to "Is this the £15.20 you logged…?" logs it too
  const draft: SplitDraft = {
    ...(o.label ? { label: o.label } : {}), currency, totalMinor: shares.totalMinor, ownShareMinor: shares.ownShareMinor, people: shares.people,
    ...(link && 'spendTxnId' in link ? { spendTxnId: link.spendTxnId } : {}),
    ...(link && 'logOnYes' in link ? { logOnYes: true as const } : {}),
    ...(link && 'askTxnId' in link ? { askTxnId: link.askTxnId } : {}),
    ...(o.basketId ? { basketId: o.basketId } : {}),
    ...(logs && o.day && o.day !== c.snap.today ? { day: o.day } : {}),
  };
  state.flow = { type: 'split', awaiting: 'confirm', draft, at: c.now.toISOString() };
  await c.say('question', copy.beforeQuestion(copy.readBack(draft, link && 'ask' in link ? link.ask : undefined), o.note));
  return true;
}

/**
 * Task 26.1: "split this with Jay" right after a receipt was read and not linked to a payment (justReadReceipt). Returns false when this
 * receipt is left to the usual reading (its tax question is waiting).
 *  1. "Add this £15.20…?" is waiting for it: that question is replaced by the split's read-back (splitFromReceipt); the yes logs the
 *     total once and links the receipt.
 *  2. "Is this the £15.20 taxi you told me about?" is waiting: the read-back asks the same thing ("Is this the £15.20 you logged for
 *     taxi?"); yes splits that log and links the receipt to it (nothing new counted); no asks once more before logging a new spend.
 *  3. No question waiting: a receipt from a day Stash adds to is linked as a typed split's bill is (linkFor: an existing payment is used
 *     or asked about, else the yes logs it); an older one is a split that stands alone, and the read-back says its day is not added.
 * FAIL-SAFE (money out): nothing is logged before the yes, and a payment already in Stash is used or asked about, never logged twice.
 */
async function receiptSplit(state: UserState, names: string[], basket: Basket, c: SplitTurnCtx, label?: string): Promise<boolean> {
  const flow = state.flow;
  if (flow?.type === 'receipt_log' && flow.tax) return false;
  const shop = label ?? receiptShop(basket);
  const total = basket.totalMinor!;
  if (flow?.type === 'receipt_log' && flow.basketId === basket.id) {
    state.flow = undefined;
    const cash = flow.cashId ? state.txns.find((t) => t.id === flow.cashId) : undefined;
    if (cash && !heldBySplit(state, cash.id) && (state.baskets ?? []).every((b) => b.txnId !== cash.id)) {
      return offerSplit(state, names, { totalMinor: total, ...(shop ? { label: shop } : {}), link: { askTxnId: cash.id, ask: askAbout(cash) }, day: flow.day, basketId: basket.id }, c);
    }
    return splitFromReceipt(state, names, { totalMinor: flow.amountMinor, ...(shop ? { shop } : {}), basketId: basket.id, lead: '', ...(flow.day !== c.snap.today ? { day: flow.day } : {}) }, c);
  }
  if (canLogOnOf(c)(basket.day)) {
    return offerSplit(state, names, { totalMinor: total, ...(shop ? { label: shop } : {}), link: linkFor(state, total, shop, { now: c.now, today: c.snap.today, fromPhoto: true }), day: basket.day, basketId: basket.id }, c);
  }
  return offerSplit(state, names, { totalMinor: total, ...(shop ? { label: shop } : {}), link: null, note: copy.notAddedDay('receipt', basket.day) }, c);
}

/** One payment from a screenshot (or a screenshot's flow): its day, amount, tidy label and the merchant as printed. */
export type PhotoRow = { day: IsoDay; amountMinor: Pence; label: string; merchant?: string };

/** Words of a name for matching ("Nando's" and "NANDOS" are the same word). */
const looseWords = (s: string | undefined): string[] => (s ?? '').toLowerCase().replace(/['’]/g, '').split(/[^\p{L}]+/u).filter((w) => w.length >= 3);

/**
 * Task 26.2, a linked bank: the stored payment a screenshot row is. Same amount, within a day of the row, its name sharing a word with
 * the row's merchant (or the same shop key), held by no split, and not a move the engine reads as their own (engineOwnIds). The nearest
 * day; two equally near: not sure which, none (linkFor then asks about one, FAIL-SAFE: never logged twice).
 */
export function storedPaymentFor(state: UserState, row: PhotoRow, today: IsoDay): Txn | null {
  const own = engineOwnIds(state, today);
  const name = row.merchant ?? row.label;
  const shop = formatShopKeyOf(name);
  const main = shop ? mainShopKeyOf(shop) : null;
  const hits = state.txns.filter((t) => t.amount === -row.amountMinor && Math.abs(diffDays(t.date, row.day)) <= 1 && t.type !== 'transfer_own' && !own.has(t.id)
    && !heldBySplit(state, t.id)
    && (looseWords(name).some((w) => looseWords(`${bankName(t)} ${t.description} ${t.counterparty ?? ''}`).includes(w)) || (!!main && shopKeyOf(t) === main)));
  if (hits.length === 0) return null;
  const gap = (t: Txn) => Math.abs(diffDays(t.date, row.day));
  const best = Math.min(...hits.map(gap));
  const nearest = hits.filter((t) => gap(t) === best);
  return nearest.length === 1 ? nearest[0] : null;
}

/**
 * Task 26.2: the split of one screenshot payment. A linked bank: the stored payment is used (nothing logged); none found, a typed split's
 * linkFor (an existing payment used or asked about, else the yes logs it). No linked bank: linkFor too. A row from a day Stash does not add
 * to is a split that stands alone, and the read-back says so. `note`: a line for before the question (the other payments not added).
 */
export async function splitFromRow(state: UserState, names: string[], row: PhotoRow, c: SplitTurnCtx, o: { note?: string } = {}): Promise<true> {
  const today = c.snap.today;
  const canLog = canLogOnOf(c)(row.day);
  const stored = state.bank ? storedPaymentFor(state, row, today) : null;
  const link: SpendLink | null = stored ? { spendTxnId: stored.id }
    : !canLog ? null
      // Review of 89788beb (finding 1): with or without a linked bank, a payment already in Stash (a typed "spent £42 at Nando's", the
      // same screenshot added on "Add it?") is used or asked about, never logged a second time (FAIL-SAFE: a double count is unsafe).
      : linkFor(state, row.amountMinor, row.label, { now: c.now, today, fromPhoto: true });
  const note = [o.note, link ? undefined : copy.notAddedDay('payment', row.day)].filter(Boolean).join(' ') || undefined;
  return offerSplit(state, names, { totalMinor: row.amountMinor, label: row.label, link, day: row.day, ...(note ? { note } : {}) }, c);
}

/** Task 26.2: "Which one do you want to split with Jay: Nando's £42 or Uber £12.40?". The short answer is read by answerAsk (pickOption). */
export async function askWhichRow(state: UserState, names: string[], options: PhotoRow[], c: SplitTurnCtx): Promise<true> {
  if (state.flow?.type === 'split') state.flow = undefined;
  const kept = options.slice(0, 2).map((r) => ({ amountMinor: r.amountMinor, label: r.label, day: r.day }));
  state.splitAsk = { names, options: kept, at: c.now.toISOString() };
  await c.say('question', copy.whichRow(names, kept, currencyOf(state)));
  return true;
}

const FIRST = /^(?:the\s+)?(?:first|1st|top)(?:\s+one)?$|^1$/;
const SECOND = /^(?:the\s+)?(?:second|2nd|other|last|bottom)(?:\s+one)?$|^2$/;

/**
 * The answer to "Which one…: Nando's £42 or Uber £12.40?": "the first one" / "2", an amount ("£42", "42"), or a word of the name
 * ("Nando's"). Exactly one option, or null. Pure.
 */
export function pickOption<T extends { amountMinor: Pence; label: string }>(options: readonly T[], raw: string): T | null {
  const t = normaliseText(raw).replace(/[.!?]+$/g, '').trim();
  if (FIRST.test(t)) return options[0] ?? null;
  if (SECOND.test(t)) return options[1] ?? null;
  const amount = parseSplitReply(raw)?.totalMinor ?? splitLikeAmount(raw);
  if (amount !== undefined) {
    const hits = options.filter((o) => o.amountMinor === amount);
    if (hits.length === 1) return hits[0];
  }
  const named = options.filter((o) => looseWords(o.label).some((w) => looseWords(raw).includes(w)));
  return named.length === 1 ? named[0] : null;
}

/**
 * Task 26.2 late context: "I read 6 payments… Add them?" (flow 'screenshot', no linked bank) is waiting and the split words come now
 * ("split the Nando's with Jay"): the payment is picked from those rows by the same rules as a caption (an amount, a word of the name,
 * the only one), strictly (a name on no row is another bill: null, read as before). The "Add them?" question is replaced.
 */
async function screenshotFlowSplit(state: UserState, s: Extract<SplitSentence, { kind: 'new' }>, c: SplitTurnCtx): Promise<boolean | null> {
  const flow = state.flow;
  if (flow?.type !== 'screenshot' || !recent(flow.at, c.now)) return null;
  const cands: SplitCandidate[] = flow.rows.map((r) => ({ day: r.day, amountMinor: r.amountMinor, label: r.label, merchant: r.label }));
  const label = s.label && !LAST_WORDS.test(s.label.trim()) ? s.label : undefined;
  const pick = pickFromCandidates(cands, { ...(s.totalMinor !== undefined ? { totalMinor: s.totalMinor } : {}), ...(label ? { label } : {}) }, { strict: true });
  if (pick.kind === 'no_match') return null;
  state.flow = undefined;
  if (pick.kind === 'ask') return askWhichRow(state, s.names, pick.options, c);
  return splitFromRow(state, s.names, pick.row, c, pick.others > 0 ? { note: SCREEN_OTHERS_LINE } : {});
}

async function startSplit(state: UserState, s: Extract<SplitSentence, { kind: 'new' | 'owed' }>, c: SplitTurnCtx, pick?: Txn): Promise<boolean> {
  const today = c.snap.today;
  const currency = currencyOf(state);
  const reply = async (text: string) => { await c.say('reply', text); return true; };
  if (splitsToday(state, today) >= splitsPerDay()) return reply(copy.tooManyToday());

  let shares: SplitShares | { refused: SplitRefusal };
  let link: SpendLink | null = null;
  let label = s.label;
  if (s.kind === 'owed') {
    // Money owed is never a new spend: it is linked to a recent payment it names ("for the gig"), or stands on its own.
    const paidFor = label ? byLabel(state, label, { now: c.now, today }) : null;
    shares = owedShare(s.name, s.amountMinor, currency, paidFor ? -paidFor.amount : undefined);
    if (paidFor) link = { spendTxnId: paidFor.id };
    if ('refused' in shares) return reply(refusal(shares.refused, { currency, name: s.name, totalMinor: paidFor ? -paidFor.amount : s.amountMinor }));
  } else {
    let total = s.totalMinor;
    // Run 10 task 26.2 (PHOTO_SPLIT_ENABLED=1): the screenshot's "Add them?" is waiting: its rows come first.
    if (photoSplitOn()) { const done = await screenshotFlowSplit(state, s, c); if (done !== null) return done; }
    if (total === undefined) {
      const pointsBack = s.ref === 'that' || (!!label && LAST_WORDS.test(label.trim()));
      if (pointsBack && label && LAST_WORDS.test(label.trim())) label = undefined;
      const older = pointsBack && !c.photoUnread; // "this" with an unreadable photo is that photo, never an older payment
      const justAt = older ? justLoggedAt(state, c.now) : null;
      // Run 10 task 26.1 (PHOTO_SPLIT_ENABLED=1, finding A1): a receipt read and not yet linked, newer than any spend just logged, is "this".
      if (older && photoSplitOn()) {
        const receipt = justReadReceipt(state, c.now, { skipDeclined: true });
        if (receipt && (!justAt || receipt.at > justAt.at) && (await receiptSplit(state, s.names, receipt, c, label))) return true;
      }
      // Live test O5 (16 Nov): after "no" to a receipt's split, "split this with Alex" is a new bill (its photo is on the way), never a
      // spend logged BEFORE that receipt (the £3 tea): nothing older than the declined receipt is "this"; the amount is asked.
      const declinedAt = older && photoSplitOn() ? declinedReceiptAt(state, c.now) : undefined;
      const pastDecline = (at: string | undefined) => !!declinedAt && (!at || at < declinedAt);
      const just = justAt && !pastDecline(justAt.at) ? justAt.txn : null;
      const recentOnes = older && !just && !declinedAt ? recentCardSpends(state, { today }) : [];
      const txn = just ?? (recentOnes.length === 1 ? recentOnes[0] : null) ?? (!pointsBack && label ? byLabel(state, label, { now: c.now, today }) : null);
      if (!txn) {
        const options = recentOnes.slice(0, 2).map((t) => ({ amountMinor: -t.amount, name: payName(t) }));
        return askForRest(state, { names: s.names, ...(label ? { label } : {}), ...(older ? { ref: 'that' as const } : {}) }, c, options);
      }
      if (heldBySplit(state, txn.id)) return reply(copy.alreadySplit());
      total = -txn.amount;
      link = { spendTxnId: txn.id };
      // A receipt's shop name as printed ("Tesco"), not the log's lower-case words ("for the tesco"; owner test, 16 Nov 2026).
      const kept = (state.baskets ?? []).find((b) => b.txnId === txn.id);
      const shopName = kept ? receiptShop(kept) : undefined; // (never 'Shop', the name kept for a receipt with none: open item A1)
      if (!label && shopName) label = shopName;
      if (!label && isOwnLog(txn)) label = ownWords(txn);
      if (!label && !just) label = payName(txn);
    }
    // Run 10 task 26.1 (PHOTO_SPLIT_ENABLED=1): "split the £36.30 with Jay" with that receipt just read: the receipt is the bill.
    if (!link && s.totalMinor !== undefined && photoSplitOn()) {
      const receipt = justReadReceipt(state, c.now);
      if (receipt && receipt.totalMinor === total && (await receiptSplit(state, s.names, receipt, c, label))) return true;
    }
    if (!link && pick && -pick.amount === total && !heldBySplit(state, pick.id)) {
      link = { spendTxnId: pick.id };
      if (!label) label = payName(pick);
    }
    shares = splitEvenly(total, s.names, currency);
    if ('refused' in shares) return reply(refusal(shares.refused, { currency }));
    if (!link) link = linkFor(state, total, label, { now: c.now, today });
    if ('alreadySplit' in link) return reply(copy.alreadySplit());
  }

  const draft: SplitDraft = {
    ...(label ? { label } : {}), currency, totalMinor: shares.totalMinor, ownShareMinor: shares.ownShareMinor, people: shares.people,
    ...(s.kind === 'owed' ? { owed: true as const } : {}),
    ...(link && 'spendTxnId' in link ? { spendTxnId: link.spendTxnId } : {}),
    ...(link && 'logOnYes' in link ? { logOnYes: true as const } : {}),
    ...(link && 'askTxnId' in link ? { askTxnId: link.askTxnId } : {}),
  };
  state.flow = { type: 'split', awaiting: 'confirm', draft, at: c.now.toISOString() };
  await c.say('question', copy.readBack({ ...draft, owed: s.kind === 'owed' }, link && 'ask' in link ? link.ask : undefined));
  return true;
}

// ---------------------------------------------------------------------------
// The answer to the read-back (the router logs a spend when one is owed, then calls createSplit and splitSavedMessages)
// ---------------------------------------------------------------------------

export type SplitAnswer = 'yes' | 'no' | 'cancel';
export type SplitPlan = { kind: 'say'; text: string }
  /** "No" to "Is this the £18 Nando's payment…?": nothing saved yet; asked once more before a new spend is logged (owner, 15 Nov). */
  | { kind: 'ask_log'; draft: SplitDraft; text: string }
  | {
  kind: 'save'; log: boolean; spendTxnId?: string;
  /** The person just said the new spend is NOT this payment: the same-payment check of that one log does not ask about it again. */
  notSameAs?: string;
};

/**
 * What the answer does. Yes saves (with a new spend logged when none is in Stash); to "Is this the £60 … already in your spending?"
 * yes uses that payment and no logs the bill as a new spend; "no" to a plain read-back, or "cancel", saves nothing (FAIL-SAFE, a
 * user's sentence). The day's limit is checked again (two read-backs can be open in a row).
 */
export function splitAnswer(state: UserState, draft: SplitDraft, answer: SplitAnswer, o: { today: IsoDay }): SplitPlan {
  if (answer === 'cancel' || (answer === 'no' && !draft.askTxnId)) return { kind: 'say', text: copy.notSaved(draft.owed === true) };
  if (splitsToday(state, o.today) >= splitsPerDay()) return { kind: 'say', text: copy.tooManyToday() };
  if (draft.askTxnId) {
    const there = state.txns.some((t) => t.id === draft.askTxnId);
    // Yes to a payment another split holds: it is that bill, already split; nothing saved, nothing logged.
    if (answer === 'yes' && there && heldBySplit(state, draft.askTxnId)) return { kind: 'say', text: copy.alreadySplit() };
    if (answer === 'yes' && there) return { kind: 'save', log: false, spendTxnId: draft.askTxnId };
    // No: not that payment. Nothing is logged or saved without a second yes ("Add £18 for pizza to your spending and save the split?").
    if (answer === 'no') {
      const { askTxnId, ...rest } = draft;
      const next: SplitDraft = { ...rest, logOnYes: true, ...(there ? { notSameAs: askTxnId } : {}) };
      return { kind: 'ask_log', draft: next, text: copy.logInstead(next) };
    }
    // The payment has gone since: a new spend, counted.
    return { kind: 'save', log: true };
  }
  if (draft.spendTxnId) {
    // The payment went (undone, or another split took it) while the question waited: say so, nothing saved.
    if (!state.txns.some((t) => t.id === draft.spendTxnId) || heldBySplit(state, draft.spendTxnId)) return { kind: 'say', text: copy.whichSpend() };
    return { kind: 'save', log: false, spendTxnId: draft.spendTxnId };
  }
  return { kind: 'save', log: draft.logOnYes === true, ...(draft.notSameAs ? { notSameAs: draft.notSameAs } : {}) };
}

let seq = 0;

/** A reference no other share of this person's has (paymentReference is deterministic per bill and person; a clash is re-drawn). */
function uniqueRef(splitId: string, index: number, name: string, taken: Set<string>): string {
  for (let salt = 0; salt < 50; salt++) {
    const ref = paymentReference(splitId, `${index}:${name}${salt ? `:${salt}` : ''}`);
    if (!taken.has(ref)) { taken.add(ref); return ref; }
  }
  // (50 clashes in a row cannot happen with a 31^4 space and at most a few hundred refs; kept total, never a duplicate)
  let n = 0;
  while (taken.has(`STASH-${String(n).padStart(4, '0')}`)) n += 1;
  const ref = `STASH-${String(n).padStart(4, '0')}`;
  taken.add(ref);
  return ref;
}

/**
 * Saves the split (state.splits) and its contacts (first names, knowledge.ts setContact). Returns the split and, for undo, each contact
 * as it was before (null: there was none).
 */
export function createSplit(state: UserState, draft: SplitDraft, o: { now: Date; today: IsoDay; spendTxnId?: string }): {
  split: SplitBill; contacts: { key: string; before: KnowledgeItem | null }[]; noSplitsBefore?: true; noKnowledgeBefore?: true;
} {
  const noSplitsBefore = state.splits === undefined;
  const noKnowledgeBefore = state.knowledge === undefined;
  seq = (seq + 1) % 1_000_000;
  const id = `sp_${o.now.getTime().toString(36)}_${seq.toString(36)}`;
  const taken = new Set([...(state.splits ?? []).flatMap((s) => s.people.map((p) => p.ref)), ...(state.requests ?? []).map((r) => r.ref)]);
  const people: SplitPerson[] = draft.people.map((p, i) => ({ name: p.name, owedMinor: p.owedMinor, status: 'open', ref: uniqueRef(id, i, p.name, taken) }));
  const at = o.now.toISOString();
  const split: SplitBill = {
    id, label: draft.label ?? '', currency: draft.currency, totalMinor: draft.totalMinor, ownShareMinor: draft.ownShareMinor, people,
    token: newSplitToken(), tokenAt: at, createdDay: o.today, createdAt: at, ...(o.spendTxnId ? { spendTxnId: o.spendTxnId } : {}),
  };
  (state.splits ??= []).push(split);
  const contacts: { key: string; before: KnowledgeItem | null }[] = [];
  for (const p of people) {
    const key = p.name.toLowerCase();
    if (isFamilyName(p.name)) continue; // run 8 (143): "Mum" is a name on the split, never a contact (no relationship is kept as knowledge)
    if (contacts.some((x) => x.key === key)) continue;
    const was = getKnowledge(state, 'contact', key);
    const before = was ? structuredClone(was) : null;
    if (setContact(state, p.name, id, o.now)) contacts.push({ key, before });
  }
  return { split, contacts, ...(noSplitsBefore ? { noSplitsBefore: true as const } : {}), ...(noKnowledgeBefore ? { noKnowledgeBefore: true as const } : {}) };
}

/**
 * PAYEE_HOOK (task 11.2). Called once a split is saved, before the forward message goes. Returns the line that ends the "Split saved"
 * message (`asks`: it is that message's one question), or null for nothing. Confirmed payee details: nothing to add. Otherwise
 * payeeTurn.ts payeeAsk: the one "How should people pay you back?" question (or "Use your Monzo account ending 4821…?"), asked once
 * through the ask-once ledger; or, when `asking` (the message already holds the same-payment question of a spend just logged) or it
 * was asked before, one plain line with no question mark, so a message never carries a second '?'.
 */
export function afterSplitSaved(state: UserState, split: SplitBill, o: { now: Date; asking: boolean }): { text: string; asks: boolean } | null {
  // Run 8 (task 17.2): a saved pay link the pages no longer show (Paystack, Flutterwave, or one this currency cannot use) counts as
  // none, so the person is asked for bank details (payeeAsk, once).
  if (payeeUsable(state)) return null;
  return payeeAsk(state, { now: o.now, asking: o.asking, splitId: split.id });
}

/** "https://…/s/<token>" from the configured public address (Deps.baseUrl, PUBLIC_BASE_URL on the server; as linking.ts reads it). */
export function splitLink(deps: Deps, split: SplitBill): string {
  return splitLinkFor(deps.baseUrl ?? 'http://localhost:4400', split.token);
}

/**
 * The "Split saved" line, the one message to forward, and the payee hook's question when it asks one (`question`).
 * Rehearsal fix 3 (19 Nov live run): the question is no longer the end of the "Split saved" message. It goes LAST, whole, in a message of
 * its own after the message to forward and its link, so what was saved, the message to forward and the question each arrive in one piece
 * and in that order (a line that asks nothing still ends the "Split saved" message).
 */
export function splitSavedMessages(state: UserState, split: SplitBill, o: { deps: Deps; now: Date; asking: boolean }): { saved: string; asks: boolean; forward: string; question?: string } {
  const hook = afterSplitSaved(state, split, { now: o.now, asking: o.asking });
  const asks = !!hook?.asks && !o.asking;
  const saved = `${copy.savedLine({ people: split.people, currency: split.currency })}${hook && !hook.asks ? `\n\n${hook.text}` : ''}`;
  const forward = copy.forwardText({ ...(split.label ? { label: split.label } : {}), people: split.people, currency: split.currency, link: splitLink(o.deps, split) });
  return { saved, asks: false, forward, ...(asks && hook ? { question: hook.text } : {}) };
}

// ---------------------------------------------------------------------------
// Who owes me, Jay paid, cancel
// ---------------------------------------------------------------------------

const leftOf = (p: SplitPerson): Pence => Math.max(0, p.owedMinor - Math.max(0, p.paidMinor ?? 0));
const owing = (p: SplitPerson): boolean => (p.status === 'open' || p.status === 'claimed') && leftOf(p) > 0;

/** Live findings L3 (19 Nov 2026): newest split first, so one saved a minute ago is always in what "who owes me" shows. */
export function owedRows(state: UserState): copy.OwedRow[] {
  const rows: (copy.OwedRow & { at: string; i: number })[] = [];
  let i = 0;
  for (const s of state.splits ?? []) {
    i += 1;
    if (s.cancelledAt) continue;
    for (const p of s.people) if (owing(p)) rows.push({ name: p.name, leftMinor: leftOf(p), ...(s.label ? { label: s.label } : {}), claimed: p.status === 'claimed', at: s.createdAt ?? s.createdDay ?? '', i });
  }
  // (Newest first by when the split was made; the same moment keeps the order they were saved in, newest first.)
  return rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.i - a.i)).map(({ at: _at, i: _i, ...r }) => r);
}

/**
 * "Jay paid me" / "Jay paid 10" / "Jay paid me for dinner". Only a share Jay still owes on a split not cancelled, and (when a label
 * is said) on a split with that word in its label. None: false, and the router reads the text exactly as before (FAIL-SAFE: "Jay
 * paid £10 for drinks" with no drinks split is not a repayment). More than one and nothing says which: one line, nothing changed.
 */
async function paidTurn(state: UserState, s: Extract<SplitSentence, { kind: 'paid' }>, c: SplitTurnCtx): Promise<boolean> {
  const currency = currencyOf(state);
  const hits: { split: SplitBill; person: SplitPerson }[] = [];
  for (const split of state.splits ?? []) {
    if (split.cancelledAt || (s.label && !shareWord(split.label, s.label))) continue;
    for (const person of split.people) if (owing(person) && sameFirst(person.name, s.name)) hits.push({ split, person });
  }
  if (hits.length === 0) return false;
  let hit = hits.length === 1 ? hits[0] : undefined;
  if (!hit && s.amountMinor !== undefined) {
    const exact = hits.filter((h) => leftOf(h.person) === s.amountMinor);
    if (exact.length === 1) hit = exact[0];
  }
  if (!hit) {
    await c.say('reply', copy.paidWhich({ name: hits[0].person.name, labels: [...new Set(hits.map((h) => h.split.label).filter(Boolean))] }));
    return true;
  }
  const { split, person } = hit;
  const left = leftOf(person);
  const label = split.label || undefined;
  const amount = s.amountMinor ?? left;
  if (amount <= 0 || amount > left) {
    await c.say('reply', copy.paidTooMuch({ name: person.name, left, label, currency }));
    return true;
  }
  const before = structuredClone(person);
  person.paidMinor = Math.max(0, person.paidMinor ?? 0) + amount;
  const now = c.now.toISOString();
  if (leftOf(person) === 0) { person.status = 'paid'; person.paidAt = now; }
  c.remember({ kind: 'split_paid', splitId: split.id, label: split.label, before });
  if (person.status === 'paid') {
    const everyone = split.people.every((p) => p.status === 'paid' || p.status === 'cancelled');
    await c.say('reply', copy.paidAll({ name: person.name, amount: person.owedMinor, label, everyone, currency }));
  } else {
    await c.say('reply', copy.paidPart({ name: person.name, amount, left: leftOf(person), label, currency }));
  }
  return true;
}

/** "cancel that split" reaches back this far to the newest open split. */
const THAT_SPLIT_MS = 60 * 60 * 1000;

/** "cancel the dinner split", "cancel the split with Jay", "cancel the £30 dinner split", "cancel that split". The split's page stops working (split/token.ts splitLinkLive); its spend stays. */
async function cancelTurn(state: UserState, s: Extract<SplitSentence, { kind: 'cancel' }>, c: SplitTurnCtx): Promise<boolean> {
  let open = (state.splits ?? []).filter((x) => !x.cancelledAt
    && (!s.label || shareWord(x.label, s.label))
    && (!s.name || x.people.some((p) => sameFirst(p.name, s.name!)))
    && (s.totalMinor === undefined || x.totalMinor === s.totalMinor));
  // Live test (17 Nov): "cancel that split" just after making one means that one (made in the last hour, the newest still open).
  if (s.ref === 'that' && open.length > 1) {
    const newest = [...open].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
    if (c.now.getTime() - Date.parse(newest.createdAt) <= THAT_SPLIT_MS) open = [newest];
  }
  if (open.length === 0) { await c.say('reply', copy.cancelNone()); return true; }
  if (open.length > 1) {
    await c.say('reply', copy.cancelWhich(open.map((x) => ({ label: x.label, totalMinor: x.totalMinor, currency: x.currency, names: x.people.map((p) => p.name), day: x.createdDay }))));
    return true;
  }
  const split = open[0];
  const before = structuredClone(split);
  split.cancelledAt = c.now.toISOString();
  for (const p of split.people) if (p.status === 'open' || p.status === 'claimed') p.status = 'cancelled';
  c.remember({ kind: 'split_cancel', splitId: split.id, label: split.label, before });
  await c.say('reply', copy.cancelled(split.label || undefined));
  return true;
}

// ---------------------------------------------------------------------------
// Undo (router.ts performUndo calls these; each puts back exactly what the change saved)
// ---------------------------------------------------------------------------

/**
 * "undo the dinner split", "undo cancelling the dinner split", "undo Jay's payment": a named undo of a split change, read only with
 * SPLIT_ENABLED=1 (rules.ts parseCorrection does not read these, so with the flag unset the router is exactly as before). The words
 * are matched against the change's own words (copy/split.ts splitChangeName); nothing matching: routed as usual (undoNamed).
 */
export function splitUndoRef(raw: string): Correction | null {
  if (!splitOn()) return null;
  const t = normaliseText(raw).replace(/^(?:please|pls|can you|could you)\s+/, '');
  const m = t.match(/^(?:undo|take back)\s+(?:the\s+|my\s+)?((?:cancelling\s+(?:the\s+)?)?(?:[\p{L}' ]{1,30}\s+)?split|\p{L}[\p{L}'-]{0,29}'s\s+payment(?:\s+for\s+(?:the\s+)?[\p{L}' ]{1,30})?)$/u);
  if (!m) return null;
  const words = m[1].split(/\s+/).filter((w) => w && !['the', 'for', 'my', 'a'].includes(w));
  return { type: 'undo_ref', words };
}

/** Removes a saved split and puts its contacts back as they were. The spend logged with it is removed by the router (it owns the txns). */
export function undoSplitNew(state: UserState, ch: Extract<UndoChange, { kind: 'split_new' }>): boolean {
  if (!(state.splits ?? []).some((s) => s.id === ch.splitId)) return false;
  state.splits = (state.splits ?? []).filter((s) => s.id !== ch.splitId);
  for (const { key, before } of ch.contacts) {
    const list = state.knowledge ?? [];
    const at = list.findIndex((k) => k.kind === 'contact' && k.status === 'active' && k.key.toLowerCase() === key);
    if (before) {
      if (at >= 0) list[at] = structuredClone(before);
      else if (!list.some((k) => k.id === before.id)) list.push(structuredClone(before));
    } else if (at >= 0) {
      list.splice(at, 1);
    }
  }
  if (ch.noSplitsBefore && state.splits.length === 0) delete state.splits;
  if (ch.noKnowledgeBefore && state.knowledge && state.knowledge.length === 0) delete state.knowledge;
  return true;
}

/** Puts one person back exactly as they were before "Jay paid". */
export function undoSplitPaid(state: UserState, ch: Extract<UndoChange, { kind: 'split_paid' }>): SplitPerson | null {
  const split = (state.splits ?? []).find((s) => s.id === ch.splitId);
  const i = split ? split.people.findIndex((p) => p.ref === ch.before.ref) : -1;
  if (!split || i < 0) return null;
  split.people[i] = structuredClone(ch.before);
  return split.people[i];
}

/** Puts a cancelled split back exactly as it was. */
export function undoSplitCancel(state: UserState, ch: Extract<UndoChange, { kind: 'split_cancel' }>): boolean {
  const list = state.splits ?? [];
  const i = list.findIndex((s) => s.id === ch.splitId);
  if (i < 0) return false;
  list[i] = structuredClone(ch.before);
  return true;
}

export { leftOf as splitLeft };

/**
 * Live test (1 Dec 2026): "Split £60 for dinner: £30 each for you and Jay. Shall I save it?" then "wait sorry it was £75" (or "make it
 * £75", "actually £75", "it was 75 not 60") got "I haven't logged anything lately, so there's nothing to change." and the split was left
 * half-open. A new figure for the bill is this read-back's own: the same people, the new total, split the same way (evenly when it was
 * even; an owe of one person's whole amount becomes the new amount). Null when it is not a new figure, or the read-back is tied to a
 * payment already in Stash or a receipt (its amount comes from there), or the shares were typed by hand. Nothing is saved: the yes still is.
 */
export function splitAmountFix(raw: string, draft: SplitDraft): SplitDraft | null {
  const to = splitAmountSaid(raw, draft);
  if (to === null || to === draft.totalMinor) return null;
  const names = draft.people.map((p) => p.name);
  let shares: SplitShares | { refused: SplitRefusal };
  if (draft.owed && draft.people.length === 1 && draft.totalMinor === draft.people[0].owedMinor) shares = owedShare(names[0], to, draft.currency);
  else {
    const before = splitEvenly(draft.totalMinor, names, draft.currency);
    const even = !('refused' in before) && before.ownShareMinor === draft.ownShareMinor
      && before.people.every((p, i) => p.owedMinor === draft.people[i].owedMinor);
    if (!even) return null;
    shares = splitEvenly(to, names, draft.currency);
  }
  if ('refused' in shares) return null;
  return { ...draft, totalMinor: shares.totalMinor, ownShareMinor: shares.ownShareMinor, people: shares.people };
}

/**
 * The new figure a reply to a split read-back gives for the bill (see splitAmountFix), or null. A figure with no money sign ("make that
 * 2") counts only with "not <the old figure>" beside it: it may be a count.
 */
export function splitAmountSaid(raw: string, draft: SplitDraft): Pence | null {
  if (draft.spendTxnId || draft.askTxnId || draft.basketId) return null;
  if (!/[£₦$€]|\bquid\b|\bpounds?\b|\d\.\d{2}\b|\bnot\s+£?\d/i.test(raw)) return null;
  // ("yes but make it £40", "no it was £40", "nah, £40 instead": the yes or no only leads into the new figure. A bare "yes £40" / "no £30"
  // stays as it was read before: not clearly a new total.)
  const rest = raw.trim().replace(/^(?:yes|yeah|yea|yep|yup|yh|ok|okay|no|nah|nope)\b[\s,.!]*(?:but\s+|wait\s+|sorry\s+|actually\s+)?/i, '');
  // ("yes but £40": a "but" makes a bare figure the change.)
  const butFigure = /^(?:yes|yeah|yea|yep|yup|yh|ok|okay|no|nah|nope)\b[\s,.!]*(?:but|wait|sorry|actually)\s+/i.test(raw.trim())
    && /^£?\d{1,5}(?:\.\d{1,2})?$/.test(rest.trim()) ? (rest.trim().startsWith('£') ? rest.trim() : `£${rest.trim()}`) : null;
  const read = butFigure ? { kind: 'amount' as const, amount: butFigure } : logAskReply(rest || raw, draft.label);
  if (read?.kind !== 'amount') return null;
  const to = parseMoney(read.amount);
  return to !== null && to > 0 ? to : null;
}

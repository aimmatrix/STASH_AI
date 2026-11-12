// Did they pay? (task 11.4). Pure: no I/O, no clock reads (every time is passed in).
//
// The nudge timing is ported from supabase/functions/_shared/splitReminderLogic.ts at 1b789c56 (isNudgeDue: first nudge 3 days after
// the bill was made, then every 7 days, at most 3; one share at a time, the oldest bill first, as planSends sends one per person).
//
// Which share a credit pays, as rules only. FAIL-SAFE (money in, PLAN.md rule 1): a credit is SURE to be a share only when its bank
// text carries that share's own reference ('STASH-AB12') AND the amount is exactly what is left to pay AND the spend the share belongs
// to can still be found (or the split never had one). A name is never enough (run 7 tester N3, orchestrator decision): 'JAY OKAFOR',
// 'JAY PLUMBING' or 'JAY WINDOWS' for exactly the one £20 share open only ASKS ("£20 came in from JAY OKAFOR. Is that Jay's £20 for
// dinner?"), because no word list can tell a person from a small business. Everything else that could be a share (one or two shares of
// that amount, a name that agrees or not, only an initial, a part amount, a reference with another amount, a spend that cannot be
// found) is NOT SURE and asks one question. Anything further off is not a share at all, and the credit goes to the normal money-in
// rules. A payer shaped like a business (a company, shop or refund word: 'BLUE JAY CAFE', 'JAY BEE REFUNDS LTD', run 7 tester defect 1)
// is never a share by name or amount (only its own reference can make it one): its credit goes to the normal money-in rules, which hold
// it and ask. An amount alone never marks anything paid: telling someone they were paid when they were not is the unsafe direction.
import type { IsoDay, Pence } from '../types';
import { addDays } from '../clock';

/** A credit is only matched to shares made in the last this many days. */
export const SPLIT_MATCH_DAYS = 30;
/** Ported from splitReminderLogic.ts FIRST_REMINDER_AFTER_DAYS / REPEAT_REMINDER_AFTER_DAYS / MAX_REMINDERS. */
export const FIRST_NUDGE_AFTER_DAYS = 3;
export const REPEAT_NUDGE_AFTER_DAYS = 7;
export const MAX_NUDGES = 3;
/**
 * OWNER QUESTION: after "I've paid" on the page, a person WITH a linked bank is asked "Has it arrived?" only once this long has passed
 * with no matching credit (the money may simply not have landed yet). With no linked bank it is asked at once.
 */
export const SPLIT_CLAIM_WAIT_HOURS = 24;
/** A "Jay's £20 for dinner came in." note waits for a message going out anyway for at most this long, then is dropped. */
export const SPLIT_NOTE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Ported from splitReminderLogic.ts isNudgeDue (times as ISO strings, now as ms). */
export function isNudgeDue(i: { now: number; createdAt: string; lastSentAt: string | null | undefined; sentCount: number }): boolean {
  if (i.sentCount >= MAX_NUDGES) return false;
  const last = i.lastSentAt ? Date.parse(i.lastSentAt) : NaN;
  if (Number.isFinite(last)) return i.now - last >= REPEAT_NUDGE_AFTER_DAYS * DAY_MS;
  const created = Date.parse(i.createdAt);
  if (!Number.isFinite(created)) return false;
  return i.now - created >= FIRST_NUDGE_AFTER_DAYS * DAY_MS;
}

/** One share someone still owes, as the matcher sees it. */
export interface OpenShare {
  splitId: string;
  ref: string;
  /** First name as typed ('Jay'). */
  name: string;
  owedMinor: Pence;
  leftMinor: Pence;
  createdDay: IsoDay;
  createdAt: string;
  /** False when the split has a spend id but that payment can no longer be found (it cannot be netted, so it is never sure). */
  spendKnown: boolean;
}

export interface CreditIn {
  amount: Pence;
  date: IsoDay;
  /** The credit's bank text (description and counterparty), read for a reference. */
  text: string;
  /** The payer as the bank shows it ('J OKAFOR'), read for the first name. */
  payer: string;
}

export type AskWhy = 'two' | 'name' | 'part' | 'ref_amount' | 'spend_lost';
export type CreditMatch = { kind: 'sure'; share: OpenShare } | { kind: 'ask'; share: OpenShare; why: AskWhy } | { kind: 'none' };

/** The reference's own code, with or without the dash or a space ('STASH-AB12', 'STASH AB12', 'STASHAB12'), as a whole word. */
export function refInText(text: string, ref: string): boolean {
  const code = /^STASH-([A-Z0-9]{4})$/i.exec(ref.trim())?.[1];
  if (!code) return false;
  return new RegExp(`(?<![A-Z0-9])STASH[\\s-]?${code}(?![A-Z0-9])`, 'i').test(text);
}

const tokens = (s: string): string[] => s.toUpperCase().split(/[^\p{L}]+/u).filter(Boolean);

/**
 * Does the payer's bank name agree with the share's first name? 'full': the whole first name is one of its words ('JAY OKAFOR', 'OKAFOR
 * JAY'); 'initial': only its first letter stands alone ('J OKAFOR'), which is not enough to be sure; 'none' otherwise. This only says
 * the name COULD be theirs (it picks which share a question is about, and lets a part amount ask): a name never makes a match SURE.
 */
export function nameAgreement(payer: string, firstName: string): 'full' | 'initial' | 'none' {
  const name = tokens(firstName)[0];
  if (!name) return 'none';
  const words = tokens(payer);
  if (words.includes(name)) return 'full';
  if (words.includes(name.charAt(0))) return 'initial';
  return 'none';
}

/**
 * Words that make a payer a business, not a person: legal forms, shops and places that sell, and refund wording. FAIL-SAFE (money in):
 * a word here wrongly on a person's name ('JAY BAR') only means the credit is not matched by name and goes to the normal money-in rules
 * (held and asked); a business word missing from here can at most make an ask, because a SURE match also needs a person-shaped name.
 */
const BUSINESS_WORDS = new Set([
  'LTD', 'LIMITED', 'PLC', 'LLP', 'LLC', 'INC', 'CORP', 'CIC', 'COMPANY', 'GROUP', 'HOLDINGS', 'SERVICES', 'SOLUTIONS', 'TRADING',
  'TRADERS', 'ENTERPRISES', 'ENTERPRISE', 'INTERNATIONAL', 'GLOBAL', 'VENTURES', 'PARTNERS', 'AGENCY', 'CONSULTING', 'LOGISTICS', 'SONS',
  'BROS', 'SHOP', 'SHOPS', 'STORE', 'STORES', 'CAFE', 'COFFEE', 'RESTAURANT', 'BAR', 'PUB', 'KITCHEN', 'BAKERY', 'DELI', 'GRILL', 'PIZZA',
  'FOODS', 'HOTEL', 'HOTELS', 'SUPERMARKET', 'MARKET', 'MARKETS', 'SALON', 'BARBERS', 'STUDIO', 'STUDIOS', 'GARAGE', 'MOTORS', 'CENTRE',
  'CENTER', 'CLUB', 'GYM', 'FITNESS', 'BANK', 'INSURANCE', 'FINANCE', 'ENERGY', 'TRAVEL', 'LETTINGS', 'ESTATES', 'PROPERTIES', 'COUNCIL',
  'SCHOOL', 'COLLEGE', 'UNIVERSITY', 'CHARITY', 'HMRC', 'DWP', 'NHS', 'GOV', 'GOVUK', 'ORG', 'REFUND', 'REFUNDS', 'REFUNDED', 'REVERSAL',
  'REVERSED', 'RETURN', 'RETURNS', 'CHARGEBACK', 'CASHBACK', 'REWARD', 'REWARDS',
]);
const TITLES = new Set(['MR', 'MRS', 'MS', 'MISS', 'DR', 'MX']);

/**
 * The payer's bank name as a shape: 'business' (any business word: 'BLUE JAY CAFE', 'JAY BEE REFUNDS LTD'), 'person' (after a title,
 * two or three words of letters whose last is a surname of 2+ letters, or all initials: 'JAY OKAFOR', 'MR JAY OKAFOR', 'J OKAFOR'), or
 * 'other' (one word, four or more, a lone-letter surname: 'JAY', 'MR JAY O').
 */
export function payerShape(payer: string): 'person' | 'business' | 'other' {
  if (tokens(payer).some((t) => BUSINESS_WORDS.has(t))) return 'business';
  const raw = payer.toUpperCase().replace(/\./g, '').split(/\s+/).filter(Boolean);
  const words = raw.length > 0 && TITLES.has(raw[0]) ? raw.slice(1) : raw;
  if (words.length < 2 || words.length > 3 || !words.every((w) => /^\p{L}[\p{L}'-]*$/u.test(w))) return 'other';
  return words[words.length - 1].length >= 2 || words.every((w) => w.length === 1) ? 'person' : 'other';
}

/**
 * Does the payer's bank name point at the share's person, enough to hold a credit on a question about them that the person can already
 * see ("Has Jay paid the £20 for dinner?", run 7 final review finding 2)? Only a person-shaped name whose first word (after a title) is
 * the whole first name or its initial: 'JAY OKAFOR', 'MR JAY OKAFOR', 'J OKAFOR'. FAIL-SAFE (money in): anything else ('DAVID SMITH',
 * 'UBER BV', 'OKAFOR JAY', 'BLUE JAY CAFE', 'JAY') is not held there, so a yes to the question can never net a stranger's money; it goes
 * to the normal money-in rules, which hold it and ask.
 */
export function payerAgrees(payer: string, firstName: string): boolean {
  const name = tokens(firstName)[0];
  if (!name || payerShape(payer) !== 'person') return false;
  const raw = payer.toUpperCase().replace(/\./g, '').split(/\s+/).filter(Boolean);
  const first = (TITLES.has(raw[0]) ? raw[1] : raw[0]) ?? '';
  return first === name || (first.length === 1 && first === name.charAt(0));
}

const RANK = { full: 0, initial: 1, none: 2 } as const;

/** The share a question asks about: the name that agrees best, then the oldest split, then the reference (stable). */
function best(credit: CreditIn, list: OpenShare[]): OpenShare {
  return [...list].sort((a, b) => RANK[nameAgreement(credit.payer, a.name)] - RANK[nameAgreement(credit.payer, b.name)]
    || a.createdAt.localeCompare(b.createdAt) || a.ref.localeCompare(b.ref))[0];
}

/** Shares a credit on `date` can pay: made on or before that day and at most SPLIT_MATCH_DAYS before it, with something left. */
export function sharesFor(date: IsoDay, shares: readonly OpenShare[]): OpenShare[] {
  const from = addDays(date, -SPLIT_MATCH_DAYS);
  return shares.filter((s) => s.leftMinor > 0 && s.createdDay <= date && s.createdDay >= from);
}

/** Which share (if any) one credit pays. See the FAIL-SAFE note at the top. */
export function matchCredit(credit: CreditIn, all: readonly OpenShare[]): CreditMatch {
  if (!(credit.amount > 0)) return { kind: 'none' };
  const shares = sharesFor(credit.date, all);
  if (shares.length === 0) return { kind: 'none' };

  // 1. Its own reference.
  const byRef = shares.filter((s) => refInText(credit.text, s.ref));
  if (byRef.length > 0) {
    const share = best(credit, byRef);
    if (byRef.length > 1 || credit.amount !== share.leftMinor) return { kind: 'ask', share, why: 'ref_amount' };
    return share.spendKnown ? { kind: 'sure', share } : { kind: 'ask', share, why: 'spend_lost' };
  }

  // A business-shaped payer is never a share by amount or name (run 7 tester defect 1): the normal money-in rules hold it and ask.
  if (payerShape(credit.payer) === 'business') return { kind: 'none' };

  // 2. The exact amount left on a share.
  const exact = shares.filter((s) => s.leftMinor === credit.amount);
  if (exact.length > 1) return { kind: 'ask', share: best(credit, exact), why: 'two' };
  // One share of that amount: asked, whatever the name says (run 7 tester N3: a name is never sure).
  if (exact.length === 1) return { kind: 'ask', share: exact[0], why: exact[0].spendKnown ? 'name' : 'spend_lost' };

  // 3. Part of a share, from someone whose name at least starts the same (a part amount from anyone at all would be any small credit).
  const part = shares.filter((s) => credit.amount < s.leftMinor && nameAgreement(credit.payer, s.name) !== 'none');
  if (part.length > 0) return { kind: 'ask', share: best(credit, part), why: 'part' };
  return { kind: 'none' };
}

/** One share that can be nudged ("Has Jay paid the £20 for dinner?"). */
export interface NudgeShare { splitId: string; ref: string; createdAt: string; nudges: number; lastNudgeAt?: string }

/**
 * The one share to nudge now, or undefined: the oldest bill first, as splitReminderLogic.ts planSends (one send at a time per person).
 * The caller passes only shares that may be nudged (open, something left, not claimed, no question about them waiting).
 */
export function nudgeDue(shares: readonly NudgeShare[], now: number): NudgeShare | undefined {
  return [...shares]
    .filter((s) => isNudgeDue({ now, createdAt: s.createdAt, lastSentAt: s.lastNudgeAt ?? null, sentCount: s.nudges }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.ref.localeCompare(b.ref))[0];
}

// ---------------------------------------------------------------------------
// The split_paid question's own record
// ---------------------------------------------------------------------------
//
// A split_paid question carries what it is about in its subjectId (`split:` + JSON), because the answer (engine/answers.ts) is read
// with no access to the person's splits: which split and share, which credit, and the figures its words used. The question IS the
// memory of the answer: a yes is for that one credit (or that one claim, or that one nudge), never a rule about a payer.

export type SplitAskType = 'match' | 'claim' | 'nudge';

export interface SplitAsk {
  t: SplitAskType;
  /** Split id and the share's reference. */
  s: string;
  r: string;
  name: string;
  label?: string;
  cur: 'GBP' | 'NGN';
  owed: Pence;
  /** What was left to pay when it was asked (an undo puts the share back to this). */
  left: Pence;
  /** The ask-once ledger key (brain/knowledge.ts). */
  key: string;
  /** match: the credit, its amount, the payer as the bank shows it, why it was not sure, and whether a yes nets it against the spend. */
  c?: string;
  amt?: Pence;
  payer?: string;
  why?: AskWhy;
  net?: boolean;
  /** nudge: which nudge this is (1 to MAX_NUDGES), and the ready-to-forward reminder (filled in when it is asked). */
  n?: number;
  fwd?: string;
  /**
   * nudge or claim, once ASKED (run 7 tester N2): credits that may be this share's money and landed while the person could already see
   * the question. They are held (not income) while it waits; a yes settles the share against the one that is exactly what was left; a
   * no (or the question let go) releases them, and each then gets its own question. `net`: the split has a spend it can come off.
   */
  h?: HeldCredit[];
}

export interface HeldCredit { c: string; amt: Pence; payer: string; net: boolean }

/** The one held credit that is exactly what was left when the question was asked, or undefined (none, or more than one). */
export function heldFit(a: Pick<SplitAsk, 'h' | 'left'>): HeldCredit | undefined {
  const fits = (a.h ?? []).filter((h) => h.amt === a.left);
  return fits.length === 1 ? fits[0] : undefined;
}

const PREFIX = 'split:';

export function encodeSplitAsk(a: SplitAsk): string {
  return PREFIX + JSON.stringify(a);
}

/** The record behind a split_paid question, or null when the subject is not one (FAIL-SAFE: then nothing is marked paid). */
export function decodeSplitAsk(subjectId: string): SplitAsk | null {
  if (!subjectId.startsWith(PREFIX)) return null;
  try {
    const a = JSON.parse(subjectId.slice(PREFIX.length)) as SplitAsk;
    if (!a || (a.t !== 'match' && a.t !== 'claim' && a.t !== 'nudge') || typeof a.s !== 'string' || typeof a.r !== 'string'
      || typeof a.name !== 'string' || typeof a.key !== 'string' || !Number.isInteger(a.owed) || !Number.isInteger(a.left)) return null;
    if (a.t === 'match' && (typeof a.c !== 'string' || !Number.isInteger(a.amt))) return null;
    if (a.h !== undefined && (!Array.isArray(a.h) || !a.h.every((h) => h && typeof h.c === 'string' && Number.isInteger(h.amt) && typeof h.payer === 'string'))) return null;
    return a;
  } catch {
    return null;
  }
}

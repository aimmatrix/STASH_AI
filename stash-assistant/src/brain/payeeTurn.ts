// "How to pay me" (task 11.2): the person's own bank details or pay link, for their split pages. SPLIT_ENABLED=1 only: with the flag
// unset `payeeTurn` returns false before reading anything and the router behaves exactly as before.
//
//   a split is saved, nothing confirmed yet -> ONE question, once (ask-once ledger key PAYEE_ASK_KEY):
//        "How should people pay you back? Send a pay link like monzo.me/yourname, or your sort code, account number and the name…"
//        or, when the linked bank gave the account's own number (BankSync.payeeOffer): "Use your Monzo account ending 4821 for…?"
//   "04-00-04 12345678 Alex Carter"          -> "Got it: the account ending 5678. Put it on your split pages?"  yes -> saved
//   "monzo.me/alexc"                         -> "Got it: your Monzo link. Put it on your split pages?"           yes -> saved
//   "add / change my bank details"           -> the question again, any time
//   "forget my bank details"                 -> knowledge.ts removes UserState.payee (memoryTurn answers); this drops the bank's offer
//   "delete my data"                         -> the whole record goes (brain/stop.ts), these with it
//
// Rules only, in their own step (router.ts routeAll calls this BEFORE the foreign-money check, linking, undo, splits, memory, the flows
// and parseRules, so nothing else can read the digits as a spend or send them to a model):
//  - GB: a sort code (6 digits, any spacing), an account number (8 digits) and the account name; NG: the bank's name, a NUBAN (10
//    digits) and the account name. Checked with the ported validateBankFields (split/rails.ts). A pay link must be https and on the
//    allow-list (payLinkRail), and is SAVED without its query string or an amount after the handle (payLinkToSave).
//  - FAIL-SAFE (a user's sentence): anything that does not read cleanly is refused in one line and NOTHING is saved; details are used
//    only once the person said yes to the masked read-back (PayeeDetails.confirmedAt). A typed amount inside the details ("…£20
//    each") is part of this message and is never read as a spend.
//  - While a payee flow is open (or the after-split question waits: askWaiting), a message that could hold a bank detail (a run of
//    6+ digits once spaces, dots and hyphens inside it are taken out, a link, or the words "sort code" / "account number" / "NUBAN";
//    see detailsLike) is ALWAYS taken here and never reaches parseRules or a model. A message with only a short number ("Jay paid
//    10", "spent £12 on lunch") cannot hold a sort code, an account number or a NUBAN: it is read as usual (an open flow is dropped),
//    so a spend is still counted (FAIL-SAFE, money out). Outside a flow, a message that is plainly bank details (both numbers and a
//    name, or a NUBAN with a bank) or nothing but an allowed pay link is read back here too, never left for the spend rules.
// PRIVACY: the details are never sent to a model, written to a log line, an analytics event or the guard log. What Stash sends shows
// the last four digits only; the person's own message is replaced in their inbox by INBOX_PLACEHOLDER once read, so the thread a
// model may see (context.ts recentTurns) never holds the numbers or the account name. The account name is the person's own as they
// typed it (it may hold a surname: it is what a payer's bank checks); it is shown only on the person's own split pages (split/page.ts).
// Stash never moves or holds money (run 7 rule C): this only says how to pay the person.
//
// Run 8 (task 17.2, owner questions 141, 149; decision 162), all still SPLIT_ENABLED=1 only:
//  - pay links go by the person's currency (split/rails.ts PAY_LINK_RAILS): pounds Monzo, PayPal, Revolut, Wise; naira none (a naira
//    person who sends a pay link is told "For naira, send me your account details instead."); Cash App only for dollars. Paystack and
//    Flutterwave are gone: a saved one is kept but never shown, and the next split asks once for bank details (PAYEE_BANK_ASK_KEY).
//  - the read-back shows the account name as typed and the last four digits ("Got it: A KHAN, account ending 4821. …"). It goes to
//    the person only: the thread records the masked form from the start (sayReadBack), so the name never reaches context.ts recentTurns (a
//    model), a log line, an analytics event or a template.
import type { CountryCode, CurrencyCode, Deps, FlowState, OutboundKind, PayeeDetails, UserState } from '../types';
import { featureOn, requestsOn } from '../features';
import { currentCurrency } from '../money';
import type { Say } from './linking';
import { knownPayHost, payLinkAllowed, payLinkRail, payLinkRailsFor, payLinkToSave, railDisplayName, sortCodeProblem, validateBankFields } from '../split/rails';
import * as copy from '../copy/payee';
import { YES_OR_NO } from '../copy/ask';
import { SEPARATE_SPEND } from '../copy/turn';
import { settleAsk, recordAsk, shouldAsk } from './knowledge';
import { normaliseText } from './rules';
import { readReply, type RestRead } from './replyRead';
/** The action verbs that are a yes at the "use my bank account?" offer and its read-back (replyRead.ts readReply `verbs`). */
const OFFER_VERBS = /^(?:(?:use|save|add) (?:it|that|this|them)|put it on)$/;
import { holdPayeeChange } from '../lock/payeeChange';
import type { Payback } from '../split/payback';

type Env = Record<string, string | undefined>;
type PayeeFlow = Extract<FlowState, { type: 'payee' }>;

/** On only when SPLIT_ENABLED is exactly '1' (features.ts), like the rest of task 11. */
export function payeeOn(env: Env = process.env): boolean {
  return featureOn(env, 'SPLIT_ENABLED');
}

/** The ask-once ledger key of the one "How should people pay you back?" question. */
export const PAYEE_ASK_KEY = 'payee:ask';
/** Run 8 (task 17.2): the one "Your Paystack link can't go on your split pages any more…" question, asked once at the next split. */
export const PAYEE_BANK_ASK_KEY = 'payee:bank_ask';
/** A payee flow takes the person's next messages for this long (then a message is read as usual). */
export const PAYEE_FLOW_MS = 60 * 60 * 1000;
/** Refused tries in one flow before Stash leaves it (one line, nothing saved). */
export const PAYEE_TRIES = 3;

export interface PayeeTurnCtx {
  deps: Deps;
  userId: string;
  now: Date;
  /** Signing up (brain/linking.ts isLinking): nothing is asked or saved here then. */
  linking: boolean;
  say: Say;
  /** Pay requests (19 Nov 2026, brain/requestTurn.ts takeWaiting): after details are saved, the links that waited for them, or ''. */
  afterSave?: () => string;
  /** Merge M6: branch (c) of the one reader with the router's context (router.ts clearRest). Without it, no rest is clear. */
  clear?: (r: RestRead) => boolean;
  /** Owner, 21 Nov 2026: the payment-profile step of sign-up (brain/linking.ts signupPayeeAsk): its own words for the read-back and the save. */
  signup?: boolean;
}

/**
 * Pay-back details exist for UK banks (sort code, pay links) and Nigerian ones (NUBAN) only. Someone banking in Canada or the US
 * (NORTH_AMERICA_BANKS_ENABLED) is never asked for them and no details are read from their texts: one plain line instead.
 */
export function payeeCountry(state: UserState): boolean {
  const c = countryOf(state);
  return c === 'GB' || c === 'NG';
}

/** GB or NG: the account's country, else its currency. */
export function countryOf(state: UserState): CountryCode {
  if (state.profile.country) return state.profile.country;
  const cur = state.profile.currency;
  return cur === 'NGN' ? 'NG' : cur === 'CAD' ? 'CA' : cur === 'USD' ? 'US' : 'GB';
}

/** The account's currency (as splitTurn.ts reads it): which pay links it may use goes by this (split/rails.ts PAY_LINK_RAILS). */
export function currencyOf(state: UserState): CurrencyCode {
  return state.profile.currency ?? currentCurrency();
}

/**
 * Run 8 (task 17.2): confirmed details that split pages still show. A saved pay link of a kind that is gone (Paystack, Flutterwave)
 * or that this currency cannot use (Cash App on a pound account, any link on a naira one) is kept but is not usable: the page shows
 * no link and the next split asks for bank details once.
 */
export function payeeUsable(state: UserState): boolean {
  const p = state.payee;
  if ((state.payLinks ?? []).some((l) => l.confirmedAt && payLinkAllowed(l.url, currencyOf(state)) !== null)) return true;
  if (!p?.confirmedAt) return false;
  return p.kind !== 'link' || payLinkAllowed(p.url, currencyOf(state)) !== null;
}

/** The saved, confirmed pay link that split pages no longer show, or null. */
function retiredLink(state: UserState): Extract<PayeeDetails, { kind: 'link' }> | null {
  const p = state.payee;
  return p?.kind === 'link' && p.confirmedAt && !payeeUsable(state) ? p : null;
}

/** 'Paystack' from a saved paystack.com link, 'Cash App' from cash.app: the app's name only, never the link. */
function appNameOf(url: string): string {
  const rail = payLinkRail(url)?.rail;
  if (rail) return railDisplayName(rail);
  const host = knownPayHost(url);
  return host === 'paystack.com' ? 'Paystack' : host === 'flutterwave.com' ? 'Flutterwave' : '';
}

// ---------------------------------------------------------------------------
// Reading details (rules only)
// ---------------------------------------------------------------------------

/** What a message holds, read by rules alone. */
/** `linkDropped` (run 8 review of 17.2, finding 6): the message also held a link that cannot be used; the details are used instead. */
type DroppedLink = { linkDropped?: CurrencyCode };
export type TypedPayee =
  | ({ kind: 'gb_bank'; accountName: string; sortCode: string; accountNumber: string } & DroppedLink)
  | ({ kind: 'ng_bank'; accountName: string; bankName: string; nuban: string } & DroppedLink)
  | { kind: 'link'; url: string };
export type PayeeParse = TypedPayee | { refused: copy.PayeeRefusal };

/**
 * Money written as money: a currency sign, a unit word, or a decimal amount ("£20", "20 quid", "₦5,000", "12.50"; a sort code
 * "12.34.56" is not a decimal amount: the lookahead keeps it whole). Taken out before digits are read, so an amount inside the
 * details is never part of a number and never read as a spend.
 */
const MONEY = /[£₦$€]\s?\d[\d,]*(?:\.\d+)?k?\b(?:\s?(?:each|pp|per person|a head))?|\b\d[\d,]*(?:\.\d+)?\s?(?:p|pence|pounds?|quid|naira|kobo|k|each|pp)\b|(?<![\d.])\d+\.\d{2}(?![.\d])/gi;
const DETAIL_WORDS = /\b(?:sort ?code|account (?:number|no)|acc(?:ount)? no|a\/c|nuban|iban)\b/i;
const digitsOf = (s: string): string => s.replace(/\D/g, '');

/** The first link-shaped word ("https://monzo.me/sam", "monzo.me/sam", "www.paypal.me/sam/20"), trailing punctuation off. */
export function linkIn(raw: string): string | null {
  for (const m of String(raw ?? '').matchAll(/\S+/g)) {
    const tok = m[0].replace(/^[(<[]+/, '').replace(/[.,;:!?)\]>]+$/, '');
    if (/^https?:\/\//i.test(tok) || /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/\S*$/i.test(tok)) return tok;
  }
  return null;
}

/**
 * True when a message could hold a bank detail: a link, a run of 6 or more digits once single spaces, dots or hyphens inside it are
 * taken out (money written as money does not count), or the words "sort code", "account number", "NUBAN". While a payee flow is open
 * such a message is always read here (never by parseRules or a model). SAFE DIRECTION (privacy): a doubt counts as details.
 */
export function detailsLike(raw: string): boolean {
  const s = String(raw ?? '');
  if (linkIn(s)) return true;
  if (/\d(?:[ .-]?\d){5,}/.test(s.replace(MONEY, ' '))) return true;
  return DETAIL_WORDS.test(s);
}

/** Words that only label the details ("sort code", "account number", "name:"). Taken out before the rest is read as a name. */
const LABEL_WORDS = new Set([
  'sort', 'code', 'codes', 'sortcode', 'account', 'accounts', 'acc', 'acct', 'ac', 'number', 'numbers', 'no', 'num', 'nr', 'nuban', 'iban',
  'name', 'names', 'holder', 'payee', 'beneficiary', 'is', 'its', "it's", 'my', 'mine', 'the', 'and', '&', 'details', 'detail', 'info',
  'bank', 'please', 'pls', 'plz', 'here', 'are', 'ok', 'okay', 'hi', 'hey', 'hello', 'thanks', 'thank', 'you', 'ta', 'cheers', 'yes',
  'yeah', 'also', 'just', 'use', 'these', 'this',
]);

/**
 * Words that mean the text is about something else (a spend, an order, a date, a note to remember) or that no name holds. A leftover
 * with any of them is never taken as the account name (rework 1): "paid £12 for lunch to Sam Lee …" has no account name in it.
 */
const STOP_WORDS = new Set([
  'spent', 'spend', 'spending', 'paid', 'pay', 'paying', 'bought', 'buy', 'buying', 'cost', 'costs', 'owe', 'owes', 'owed', 'order',
  'ordered', 'ref', 'reference', 'date', 'dated', 'remember', 'receipt', 'invoice', 'booking', 'tracking', 'split', 'splits', 'for',
  'to', 'at', 'on', 'in', 'into', 'with', 'from', 'of', 'by', 'under', 'or', 'a', 'an', 'it', 'that', 'those', 'them', 'they', 'me', 'i',
  'im', "i'm", 'our', 'your', 'be', 'can', 'go', 'goes', 'send', 'sent', 'transfer', 'was', 'were', 'lunch', 'dinner', 'breakfast',
  'coffee', 'rent', 'drinks', 'food', 'taxi', 'page', 'pages', 'people', 'money', 'back', 'link', 'each', 'pp', 'p', 'pence', 'pound',
  'pounds', 'quid', 'naira', 'kobo', 'k', 'ends', 'ending', 'last', 'digits', 'transferred', 'gave', 'give', 'giving', 'sending',
  // Follow-up: a possessive or relationship word means the numbers may be someone else's ("Mum's", "my brother's", "her"), so the
  // name is asked for instead (FAIL-SAFE: never another person's account saved as the person's own).
  'his', 'her', 'hers', 'their', 'theirs', 'mum', 'mom', 'mam', 'dad', 'mother', 'father', 'brother', 'sister', 'son', 'daughter',
  'wife', 'husband', 'partner', 'girlfriend', 'boyfriend', 'friend', 'mate', 'nan', 'gran', 'grandma', 'grandad', 'auntie', 'aunt',
  'uncle', 'cousin', 'niece', 'nephew', 'landlord', 'boss',
]);

/**
 * A spend, an order, a date or a note (rework 1). FAIL-SAFE (money out): a message with one of these words or a money amount is read
 * as bank details only when its digits make complete details AND it holds a clear account name; otherwise it goes the usual way and
 * a spend in it is counted. Outside the question it is never read as details at all.
 */
const SPEND_WORDS = /\b(?:spent|spend|spending|paid|bought|buy|buying|cost|costs|owe|owes|owed|order|ordered|ref|reference|date|dated|remember|receipt|invoice|booking|tracking|split|sent|send|transferred|transfer|gave|give)\b/i;
const hasMoney = (raw: string): boolean => new RegExp(MONEY.source, 'i').test(String(raw ?? ''));
/** The message is (or may be) about money moving, not only details. */
export function spendish(raw: string): boolean {
  return hasMoney(raw) || SPEND_WORDS.test(String(raw ?? ''));
}
/** UK banks a person may name beside their details; dropped from the start or end of the name when two or more words are left. */
const GB_BANK_WORDS = new Set(['monzo', 'starling', 'barclays', 'hsbc', 'lloyds', 'natwest', 'santander', 'nationwide', 'halifax', 'revolut',
  'tsb', 'chase', 'rbs', 'metro', 'tide', 'kroo', 'virgin', 'coop', 'co-op', 'wise']);

/** Nigerian banks, longest first: [what is typed, how it is shown]. Any other "<word> Bank" is taken as typed. */
const NG_BANKS: [RegExp, string][] = ([
  ['guaranty trust bank', 'GTBank'], ['gt bank', 'GTBank'], ['gtbank', 'GTBank'], ['gtb', 'GTBank'],
  ['united bank for africa', 'UBA'], ['uba', 'UBA'], ['first bank', 'First Bank'], ['firstbank', 'First Bank'],
  ['access bank', 'Access Bank'], ['access', 'Access Bank'], ['zenith bank', 'Zenith Bank'], ['zenith', 'Zenith Bank'],
  ['fidelity bank', 'Fidelity Bank'], ['fidelity', 'Fidelity Bank'], ['union bank', 'Union Bank'], ['sterling bank', 'Sterling Bank'],
  ['sterling', 'Sterling Bank'], ['stanbic ibtc', 'Stanbic IBTC'], ['stanbic', 'Stanbic IBTC'], ['fcmb', 'FCMB'], ['ecobank', 'Ecobank'],
  ['wema bank', 'Wema Bank'], ['wema', 'Wema Bank'], ['alat', 'ALAT'], ['polaris bank', 'Polaris Bank'], ['polaris', 'Polaris Bank'],
  ['keystone bank', 'Keystone Bank'], ['keystone', 'Keystone Bank'], ['providus bank', 'Providus Bank'], ['providus', 'Providus Bank'],
  ['kuda bank', 'Kuda'], ['kuda', 'Kuda'], ['opay', 'OPay'], ['moniepoint', 'Moniepoint'], ['palmpay', 'PalmPay'], ['heritage bank', 'Heritage Bank'],
  ['unity bank', 'Unity Bank'], ['jaiz bank', 'Jaiz Bank'], ['jaiz', 'Jaiz Bank'], ['titan trust bank', 'Titan Trust Bank'], ['globus bank', 'Globus Bank'],
  ['standard chartered', 'Standard Chartered'], ['citibank', 'Citibank'], ['carbon', 'Carbon'], ['fairmoney', 'FairMoney'], ['paga', 'Paga'],
  ['lotus bank', 'Lotus Bank'], ['taj bank', 'Taj Bank'], ['premium trust bank', 'Premium Trust Bank'], ['optimus bank', 'Optimus Bank'],
] as [string, string][]).map(([w, shown]) => [new RegExp(`(?<![\\p{L}])${w.replace(/ /g, '\\s+')}(?![\\p{L}])`, 'iu'), shown]);

const NAME_WORD = /^[\p{L}][\p{L}'’.-]*$/u;
/** At most this many words and characters in an account name. */
const NAME_MAX_WORDS = 6;
const NAME_MAX_CHARS = 60;

const cleanWord = (w: string): string => (/s['’]$/i.test(w) ? w : w.replace(/^[.'’-]+|[.'’-]+$/g, ''));
/** A possessive ("Mum's", "James’s", "parents'"): never part of the person's own account name (follow-up). */
const POSSESSIVE = /['’]s$|s['’]$/i;
const isNameWord = (w: string): boolean => NAME_WORD.test(w) && !POSSESSIVE.test(w) && !LABEL_WORDS.has(w.toLowerCase()) && !STOP_WORDS.has(w.toLowerCase());
/** A bank's name, or the word "bank": never the word after an initial. */
const bankWord = (w: string): boolean => GB_BANK_WORDS.has(w.toLowerCase()) || /^(?:bank|mfb)$/i.test(w) || NG_BANKS.some(([re]) => re.test(w));
/**
 * Run 8 (owner question 149, "A KHAN, account ending 4821"): a capital 'A' is an initial, as banks write names, only DIRECTLY before
 * another name word that is not a bank or label word (so never the last word). Anywhere else it is the article ("A Monzo account"), and
 * 'a' is always a word (review of 17.2, finding 3). `next` is the word straight after it, '' when a number, a comma or the end came first.
 */
const initialA = (w: string, next: string): boolean => w === 'A' && next !== '' && isNameWord(next) && !bankWord(next);
/** An explicit cue for the account name: "name: …", "account name …", "name on the account is …", "in the name of …". */
const NAME_CUE = /(?:^|[\s,;:])(?:account name|account holder|name on (?:the |that |my )?account|in the name of|(?:my )?name)\s*(?:is\b|:|-|=)?\s*/iu;

/**
 * The account name in what is left of a message once the numbers and the bank are out (rework 1), or '' (then Stash asks for it):
 *  - the words straight after an explicit cue ("name: Alex Carter", "in the name of Alex Carter"), 2 to 6 of them, up to the next
 *    number, comma, label or other word; or
 *  - with no cue, the whole leftover, labels out, when it is ONLY a person-shaped name: 2 to 4 capitalised words and none of the
 *    STOP_WORDS ("lunch Sam Lee", "spent coffee", "remember" are never names).
 * FAIL-SAFE (a user's sentence): not sure it is a name -> '' and the name is asked for; a wrong name is never saved.
 */
function nameFrom(rest: string, country: CountryCode): string {
  const cue = rest.match(NAME_CUE);
  if (cue && cue.index !== undefined) {
    const after = rest.slice(cue.index + cue[0].length);
    const words: string[] = [];
    const toks = after.split(/\s+/);
    for (let i = 0; i < toks.length; i++) {
      const raw = toks[i];
      if (/^[,;:\n|]/.test(raw) && words.length) break;
      const w = cleanWord(raw.replace(/[,;:!?()]+/g, ''));
      if (!w) { if (words.length) break; continue; }
      const nextRaw = toks[i + 1] ?? '';
      const next = /[,;:]$/.test(raw) || /^[,;:\n|]/.test(nextRaw) ? '' : cleanWord(nextRaw.replace(/[,;:!?()]+/g, ''));
      if (!isNameWord(w) && !initialA(w, next)) break;
      words.push(w);
      if (/[,;:]$/.test(raw) || words.length === NAME_MAX_WORDS) break;
    }
    const name = words.join(' ');
    return words.length >= 2 && name.length <= NAME_MAX_CHARS ? name : '';
  }
  // Separators stay as ',' tokens until the initial is checked, so 'A' is an initial only with a name straight after it.
  const toks = rest.replace(/\ba\/c\b/gi, ' ').replace(/[,:;()[\]{}"“”/|+*#=_~!?<>\n]/g, ' , ').split(/\s+/).map(cleanWord).filter(Boolean);
  const words: string[] = [];
  toks.forEach((w, i) => {
    if (w === ',' || LABEL_WORDS.has(w.toLowerCase())) return;
    if (w === 'A' && !initialA(w, toks[i + 1] === ',' ? '' : toks[i + 1] ?? '')) return; // the article: left out
    words.push(w);
  });
  if (country === 'GB') {
    while (words.length > 2 && GB_BANK_WORDS.has(words[0].toLowerCase())) words.shift();
    while (words.length > 2 && GB_BANK_WORDS.has(words[words.length - 1].toLowerCase())) words.pop();
  }
  const personShaped = words.length >= 2 && words.length <= 4 && words.every((w, i) => (isNameWord(w) || initialA(w, words[i + 1] ?? '')) && /^\p{Lu}/u.test(w));
  const name = words.join(' ');
  return personShaped && name.length <= NAME_MAX_CHARS ? name : '';
}

/** Bank details whose numbers read cleanly; `accountName` is '' when the message held no clear name (Stash then asks for it). */
const complete = (p: PayeeParse): p is TypedPayee => !('refused' in p) && (p.kind === 'link' || p.accountName !== '');

/** Naira (no pay link for its currency): any link is answered "For naira, send me your account details instead." */
function parseLink(tok: string, currency: CurrencyCode): PayeeParse {
  if (payLinkRailsFor(currency).length === 0) return { refused: 'link_naira' };
  if (/^http:\/\//i.test(tok)) return { refused: 'link_https' };
  const url = /^https:\/\//i.test(tok) ? tok : `https://${tok}`;
  const saved = payLinkToSave(url);
  return saved && payLinkAllowed(saved, currency) ? { kind: 'link', url: saved } : { refused: 'link_host' };
}

/**
 * The numbers in a text, each written the way people split them: short pieces joined by a space, a dot or a hyphen are one number
 * ("40-11-62", "40 11 62", "0198 765 432"), but a long run stands on its own ("40 11 62 87654321" is two numbers, not one).
 * `piece`: the longest piece that is still joined (2 for a sort code's pairs; 4 for a NUBAN written in threes and fours).
 */
function numbersIn(text: string, piece: number): string[] {
  const runs = [...text.matchAll(/\d+/g)].map((m) => ({ at: m.index ?? 0, s: m[0] }));
  const out: { from: number; to: number; last: string }[] = [];
  for (const r of runs) {
    const prev = out[out.length - 1];
    const gap = prev ? text.slice(prev.to, r.at) : '';
    if (prev && prev.last.length <= piece && r.s.length <= piece && /^(?:\s*[.-]\s*|\s+)$/.test(gap)) {
      prev.to = r.at + r.s.length;
      prev.last = r.s;
    } else {
      out.push({ from: r.at, to: r.at + r.s.length, last: r.s });
    }
  }
  return out.map((g) => text.slice(g.from, g.to));
}

function parseGb(text: string): PayeeParse {
  let t = ` ${text.replace(MONEY, ' ')} `;
  const ACC = /(?<!\d)\d{8}(?!\d)/g;
  const accs = [...t.matchAll(ACC)].map((m) => m[0]);
  t = t.replace(ACC, ' , ');
  const groups = numbersIn(t, 2);
  const sorts = groups.filter((g) => digitsOf(g).length === 6);
  const others = groups.filter((g) => digitsOf(g).length !== 6);
  if (accs.length > 1 || sorts.length > 1) return { refused: 'unclear' };
  if (accs.length === 0) {
    if (others.some((g) => digitsOf(g).length >= 12)) return { refused: 'unclear' }; // the two numbers run together
    if (sorts.length === 1 || others.some((g) => digitsOf(g).length >= 7)) return { refused: 'account_number' };
    return { refused: 'unclear' };
  }
  if (sorts.length === 0) return { refused: 'sort_code' };
  // Another long number besides the two: not sure which is which.
  if (others.some((g) => digitsOf(g).length >= 5)) return { refused: 'unclear' };
  let rest = t;
  for (const g of groups) rest = rest.replace(g, ' , ');
  const accountName = nameFrom(rest, 'GB');
  // (the name is checked by nameFrom; '' means it is still to be asked for, so the ported check is given the numbers only)
  const errors = validateBankFields('GB', { account_name: accountName || '-', sort_code: sorts[0], account_number: accs[0] });
  if (errors.sort_code) return { refused: 'sort_code' };
  if (errors.account_number) return { refused: 'account_number' };
  return { kind: 'gb_bank', accountName, sortCode: digitsOf(sorts[0]), accountNumber: accs[0] };
}

function parseNg(text: string): PayeeParse {
  let t = ` ${text.replace(MONEY, ' ')} `;
  const groups = numbersIn(t, 4);
  const nubans = groups.filter((g) => digitsOf(g).length === 10);
  if (nubans.length > 1) return { refused: 'unclear' };
  if (nubans.length === 0) return groups.some((g) => digitsOf(g).length >= 6) ? { refused: 'nuban' } : { refused: 'unclear' };
  if (groups.some((g) => g !== nubans[0] && digitsOf(g).length >= 5)) return { refused: 'unclear' };
  for (const g of groups) t = t.replace(g, ' , ');
  let bankName = '';
  for (const [re, shown] of NG_BANKS) {
    if (re.test(t)) { bankName = shown; t = t.replace(re, ' , '); break; }
  }
  if (!bankName) {
    const m = t.match(/(?<![\p{L}])(\p{L}[\p{L}&'.-]*)\s+(bank|microfinance bank|mfb)(?![\p{L}])/iu);
    if (m) { bankName = `${m[1].charAt(0).toUpperCase()}${m[1].slice(1)} ${m[2].replace(/^\w/, (ch) => ch.toUpperCase())}`; t = t.replace(m[0], ' , '); }
  }
  if (!bankName) return { refused: 'bank_name' };
  const accountName = nameFrom(t, 'NG');
  const errors = validateBankFields('NG', { account_name: accountName || '-', bank_name: bankName, account_number: nubans[0] });
  if (errors.account_number) return { refused: 'nuban' };
  if (errors.bank_name) return { refused: 'bank_name' };
  return { kind: 'ng_bank', accountName, bankName, nuban: digitsOf(nubans[0]) };
}

/**
 * Bank details or a pay link from one message, by rules alone. A link wins when there is one. Every refusal names what is wrong so the
 * one line can say it ("That sort code doesn't look right…"); nothing is ever half saved. `currency` decides which pay links are
 * allowed (run 8 task 17.2); left out, it follows the country (NG naira, else pounds).
 */
export function parsePayee(raw: string, country: CountryCode, currency: CurrencyCode = country === 'NG' ? 'NGN' : 'GBP'): PayeeParse {
  const s = String(raw ?? '').replace(/[   ]/g, ' ');
  const link = linkIn(s);
  if (link) {
    const asLink = parseLink(link, currency);
    if (!('refused' in asLink)) return asLink;
    // A link that cannot be used beside bank details that read cleanly (finding 6): the details are used, and the reply says the link
    // was not. The link and an "or"/"and" joining it are taken out first, so neither is read as part of the name.
    const at = s.indexOf(link);
    const rest = `${s.slice(0, at).replace(/\s+(?:or|and|also|plus)\s*$/i, ' ')} , ${s.slice(at + link.length).replace(/^[.,;:!?)\]>]*\s*(?:(?:or|and|also|plus)\s+)?/i, ' ')}`;
    const details = country === 'NG' ? parseNg(rest) : parseGb(rest);
    return 'refused' in details || details.kind === 'link' ? asLink : { ...details, linkDropped: currency };
  }
  return country === 'NG' ? parseNg(s) : parseGb(s);
}

/**
 * Read with no question open (rework 1): the message is clearly ONLY bank details. No money amount, no spend, order, reference, date
 * or remember word (spendish), no link; its numbers read cleanly; and it either names them ("sort code", "account number", "NUBAN")
 * or holds a person-shaped account name beside them. The name may still be missing when they are named (then it is asked for).
 * Anything else goes the usual way, exactly as before the task.
 */
export function strictDetails(raw: string, country: CountryCode): Extract<TypedPayee, { kind: 'gb_bank' | 'ng_bank' }> | null {
  if (!detailsLike(raw) || linkIn(raw) || spendish(raw)) return null;
  const p = checkedPayee(parsePayee(raw, country));
  if ('refused' in p || p.kind === 'link') return null;
  return p.accountName || DETAIL_WORDS.test(raw) ? p : null;
}

/** Hardening C17: a UK sort code that is one digit six times (11-11-11) is refused, by the same check send money uses (split/rails.ts). */
function checkedPayee(p: PayeeParse): PayeeParse {
  if (!('refused' in p) && p.kind === 'gb_bank' && sortCodeProblem(p.sortCode) === 'same_digit') return { refused: 'sort_code_same' };
  return p;
}

/** A sort code written with a hyphen or dot ("12-34", "12-34-56", "12.34.56") or as six digits, then an account number, and at most a name. */
const SORT_THEN_ACCOUNT = /^\s*(?:\d{2}[-.]\d{2}(?:[-.]\d{1,2})?|\d{6})\s*[,;/]?\s+\d{5,10}(?:\s+[\p{L}'’ .-]{1,40})?\s*$/u;

/**
 * Hardening C17 (rig T2 PAYEE-5): with no question open, a message that is plainly bank details (they are named, "sort code …", or the
 * whole message is a sort code then an account number) but does not read cleanly: the reason it is refused. Null for everything else,
 * which is read as before. UK only: a naira NUBAN with no bank name is left as it was.
 */
function badDetails(raw: string, country: CountryCode): PayeeRefusalReason | null {
  if (country === 'NG' || !detailsLike(raw) || linkIn(raw) || spendish(raw)) return null;
  if (String(raw).includes('?') || !/\d(?:[ .-]?\d){3,}/.test(String(raw))) return null; // a question about them, or no number to check
  if (!DETAIL_WORDS.test(raw) && !SORT_THEN_ACCOUNT.test(String(raw ?? ''))) return null;
  const p = checkedPayee(parsePayee(raw, country));
  return 'refused' in p ? p.refused : null;
}
type PayeeRefusalReason = copy.PayeeRefusal;

function toPayee(p: TypedPayee, source: 'typed' | 'bank', at: string): PayeeDetails {
  if (p.kind === 'link') return { kind: 'link', url: p.url, savedAt: at };
  const { linkDropped: _dropped, ...details } = p;
  return { ...details, source, savedAt: at };
}

/**
 * What the read-back and the saved line show: the last four digits, or the pay link's app. Never a full number or a bank. The account
 * name only with `withName`, for the read-back the person gets (owner question 149); the thread keeps the form without it.
 */
function shown(p: PayeeDetails | TypedPayee, withName = false): { last4: string; accountName?: string } | { railName: string } {
  const name = withName && p.kind !== 'link' && p.accountName ? { accountName: p.accountName } : {};
  if (p.kind === 'gb_bank') return { last4: digitsOf(p.accountNumber).slice(-4), ...name };
  if (p.kind === 'ng_bank') return { last4: digitsOf(p.nuban).slice(-4), ...name };
  return { railName: railDisplayName(payLinkRail(p.url)?.rail ?? null) };
}

/**
 * The read-back with the account name goes to the person (owner question 149); the thread records the masked form FROM THE START
 * (transport/outbox.ts maskInThread: the outbox, the disk and so context.ts recentTurns, a model's thread, never hold the name, not even
 * for a moment). Review of 17.2, finding 4.
 */
async function sayReadBack(state: UserState, p: PayeeDetails | TypedPayee, c: PayeeTurnCtx, lead = ''): Promise<void> {
  const o = { signup: c.signup };
  const full = `${lead}${copy.readBack(shown(p, true), o)}`;
  // Round 6 X item 8 (review DAT-11): the mask travels with this message, never left waiting per person.
  await c.say('question', full, { threadMask: { full, kept: `${lead}${copy.readBack(shown(p), o)}` } });
}

// ---------------------------------------------------------------------------
// What the person says
// ---------------------------------------------------------------------------

const YES = /^(?:yes|y|yeah|yea|yep|yup|ya|aye|sure|ok|okay|k|go on|please do|do it|go ahead|correct|that'?s right|thats right|right|sounds good|yes please|perfect|use it|use that|use them|put it on|that'?s it|yes that'?s right)$/;
const NO = /^(?:no|n|nope|nah|no thanks|no thank you|that'?s wrong|wrong|not right|thats wrong)$/;
/** Merge M3 (MR1a finding 9): a cancel at the "use my bank account?" offer, said with or without a yes or no before it. */
const OFFER_CANCEL = /^(?:(?:yes|yeah|ok|okay|nah|no|nope)\s+)?(?:(?:and|but)\s+)?(?:cancel(?: it| that| this)?|never ?mind|leave it|forget it|scrap (?:it|that)|stop)$/;
const PAYEE_DONT_KNOW = /^(?:dunno|idk|not sure|no idea|i don'?t know|dont know|i dunno|unsure)$/;
const NOT_NOW = /^(?:not now|later|maybe later|never ?mind|nevermind|skip|skip it|leave it|forget it|no need|don'?t bother|i'?m ok|i'?m good|not yet)$/;
/** "add my bank details", "change my pay link", "update my bank details please". */
const START = /^(?:please |can you |could you |i want to |i'?d like to |id like to )?(?:add|change|update|edit|set up|setup|save|put in|enter|new)\s+(?:my |the )?(?:bank details|pay-? ?back details|bank account(?: details)?|account details|payment details|pay(?:ment)? link|payee details|sort code(?: and account number)?|nuban)(?: please| pls| now)?$|^(?:my )?(?:bank details|pay(?:ment)? link) (?:have|has) changed$/;
/** The bank details named as the whole thing to forget (the words knowledge.ts BANK_DETAILS_RE reads), or "forget everything". */
const FORGET = /^(?:please |pls |can you |could you )?(?:forget|don'?t remember|delete|stop remembering|remove|clear)\s+(?:about )?(?:my |the )?(?:bank details|pay-? ?back details|bank account(?: details)?|account details|sort code(?: and account number)?|account number|pay(?:ment)? link|payment details|bank info|nuban|payee details|everything|it all|all of it)(?: about me| you know(?: about me)?)?(?: please| pls| now| thanks)?$/;
/** Only a name, written as a name (each word capitalised): the numbers are still to come. */
/**
 * Owner, 19 Nov 2026 (live): a question about the saved pay-back details ("what are my pay-back details", "do you have my bank details",
 * "show me my pay link", "how do people pay me back"). Answered by code (showLine): the details never reach a model, so a model can only
 * guess. "account details" is left out on purpose: "show my account details" may mean the linked accounts.
 */
const SHOW_THING = "(?:bank details|pay-? ?back details|payment details|payee details|pay(?:ment)? link|bank info)";
const SHOW_LEAD = '^(?:please |pls |can you |could you |can i |could i )?(?:';
const SHOW_TAIL = ')(?: please| pls| thanks)?$';
/** The question forms: always answered here. */
const SHOW = new RegExp(SHOW_LEAD
  + `(?:what(?:'?s| is| are)|whats) (?:my|the) (?:saved |current )?${SHOW_THING}(?: (?:do )?you have(?: (?:for|on) me)?| again)?`
  + `|(?:what|which) ${SHOW_THING} (?:do you have|have you got|are saved|have i (?:set up|saved|added|given you))(?: (?:for|on) me)?`
  + `|(?:do|did|have) (?:you|i) (?:have|got|save|saved|set up|add|added|give|given you) (?:my|any) ${SHOW_THING}(?: (?:saved|set up|yet|on file))*`
  + `|have i (?:set up|added|saved|given you) (?:my|any) ${SHOW_THING}(?: yet)?`
  + `|how (?:do|can|will) (?:people|friends|they) pay me back`
  // Action words gaps (20 Nov 2026): "how do people pay me", "how can someone pay me", "how do my friends send me money".
  + `|how (?:do|can|will|would|should) (?:people|friends|my friends|mates|my mates|they|someone|somebody|anyone|others) (?:pay me|send me (?:money|cash))(?: back)?`
  + `|(?:which|what) account (?:do|will) (?:people|friends|they) pay me back (?:to|into)`
  + SHOW_TAIL);
/**
 * The asking forms ("show me my bank details"). With pay requests on (REQUESTS_ENABLED) these belong to the pay QR code
 * (requestTurn.ts PROFILE, which runs after this), so they are answered here only with requests off.
 */
const SHOW_CMD = new RegExp(SHOW_LEAD
  + `(?:show(?: me)?|tell me|remind me(?: of)?|check|see|view) (?:my|the) (?:saved |current )?${SHOW_THING}(?: (?:do )?you have(?: (?:for|on) me)?| again)?`
  + SHOW_TAIL);
/** A question about what is saved, to answer here. */
function showAsked(t: string): boolean {
  return SHOW.test(t) || (!requestsOn() && SHOW_CMD.test(t));
}
const NAME_ONLY = /^[\p{Lu}][\p{L}'’.-]*(?:\s+[\p{Lu}][\p{L}'’.-]*){1,3}$/u;
/** Not a name, whatever its shape: a question or a request. */
const NOT_A_NAME = /^(?:who|what|whats|how|when|why|where|which|can|could|should|is|are|do|does|did|will|would|show|tell|split|cancel|undo|forget|spent|spend|paid|pay|log|add|remove|delete|stop|start|help|thanks|thank|ok|okay|hi|hey|hello|yes|no)\b/i;

const nameOnly = (raw: string): boolean => NAME_ONLY.test(String(raw ?? '').trim()) && !NOT_A_NAME.test(String(raw ?? '').trim());

/** Words that answer a question without being a name ("sure thing", "ok then", "yes please", "no problem"). */
const FILLER_WORDS = new Set(['sure', 'thing', 'things', 'ok', 'okay', 'k', 'then', 'yes', 'yeah', 'yep', 'yup', 'please', 'pls', 'no', 'problem',
  'problems', 'np', 'fine', 'cool', 'great', 'good', 'sounds', 'perfect', 'thanks', 'thank', 'you', 'ta', 'cheers', 'alright', 'right',
  'will', 'do', 'go', 'on', 'ahead', 'of', 'course', 'absolutely', 'definitely', 'lovely', 'nice', 'brilliant', 'done', 'got', 'it', 'all',
  'here', 'there', 'hmm', 'um', 'erm', 'oh', 'ah', 'mate', 'babe', 'hun', 'x', 'xx', 'lol', 'haha']);
/** The whole reply is filler words (follow-up): not a name, so the full name is asked for in one line. */
function fillerOnly(raw: string): boolean {
  const words = normaliseText(String(raw ?? '')).split(/\s+/).map((w) => w.replace(/[^\p{L}']/gu, '')).filter(Boolean);
  return words.length > 0 && words.every((w) => FILLER_WORDS.has(w));
}

/**
 * The reply to "What name is on that account?" (rework 1: it must be person-shaped): the name as typed (2 to 6 words, letters only,
 * none of the label or stop words); 'one_word' for a single word ("Great", "Sam"), which gets one line asking for the full name; null
 * when it is not a name at all (a question, a request, a spend), which is then read as usual.
 */
export function nameReply(raw: string): string | 'one_word' | null {
  const s = String(raw ?? '').trim().replace(/[.!]+$/, '');
  if (!s || /[?\d@/£₦$€]/.test(s) || NOT_A_NAME.test(s)) return null;
  const words = s.replace(/^(?:it'?s|its|it is|the name is|name is|name:)\s+/i, '').split(/\s+/).map(cleanWord).filter(Boolean);
  if (words.length === 0 || !words.every((w, i) => isNameWord(w) || initialA(w, words[i + 1] ?? ''))) return null;
  if (words.length === 1) return 'one_word';
  const name = words.join(' ');
  return words.length <= NAME_MAX_WORDS && name.length <= NAME_MAX_CHARS ? name : null;
}

// ---------------------------------------------------------------------------
// The one question after a split (splitTurn.ts afterSplitSaved)
// ---------------------------------------------------------------------------

/** Asked at most once, ever, unless the person asks for it ("add my bank details"); the ledger's own rules (no_ask, ignores) too. */
function mayAsk(state: UserState, now: Date): boolean {
  return !(state.asked ?? []).some((e) => e.key === PAYEE_ASK_KEY) && shouldAsk(state, PAYEE_ASK_KEY, now);
}

/**
 * The line that ends the "Split saved" message when no details are confirmed. `asking`: that message already holds a question, so
 * this never adds a second one; it says one plain line and the question waits for the next split (or "add my bank details"). Asked
 * before: the same plain line. Otherwise the one question, recorded in the ask-once ledger:
 *  - the bank's own account to offer: "Use your Monzo account ending 4821…?", with the payee flow opened ('use_bank'), because its
 *    answer is a bare yes or no;
 *  - else "How should people pay you back? …". No flow is kept for it (askWaiting reads the ledger instead): its answer is details
 *    or a link, which say what they are, so the person can text about anything else first and the question stays answerable; an open
 *    flow would also change how the rest of their texts are read (memory, the same-payment check) for as long as it stood.
 */
export function payeeAsk(state: UserState, o: { now: Date; asking: boolean; splitId?: string }): { text: string; asks: boolean } {
  if (!payeeCountry(state)) return { text: copy.NOT_HERE, asks: false };
  // Run 8 (task 17.2): a saved pay link split pages no longer show. Asked once, at the next split that can carry a question.
  const retired = payeeOn() ? retiredLink(state) : null;
  if (retired) {
    // Once, ever (review of 17.2, finding 5): any ledger entry for it, answered, declined or ignored, means it is not asked again.
    const askedBefore = (state.asked ?? []).some((e) => e.key === PAYEE_BANK_ASK_KEY);
    if (o.asking || state.flow || askedBefore || !shouldAsk(state, PAYEE_BANK_ASK_KEY, o.now)) return { text: copy.LATER, asks: false };
    recordAsk(state, PAYEE_BANK_ASK_KEY, 'asked', o.now);
    return { text: copy.linkRetired(appNameOf(retired.url), countryOf(state), currencyOf(state)), asks: true };
  }
  if (o.asking || !payeeOn() || state.flow || !mayAsk(state, o.now)) return { text: copy.LATER, asks: false };
  const offer = state.bank?.payeeOffer;
  if (offer) state.flow = { type: 'payee', awaiting: 'use_bank', ...(o.splitId ? { splitId: o.splitId } : {}), at: o.now.toISOString() };
  recordAsk(state, PAYEE_ASK_KEY, 'asked', o.now);
  return { text: offer ? copy.offerOwn(offer.label, offer.last4) : copy.askHow(countryOf(state)), asks: true };
}

/**
 * "How should people pay you back?" was asked (the ledger entry is still waiting), less than PAYEE_FLOW_MS ago, and no question was
 * asked after it. While it waits, a message that could hold details (detailsLike, or only a name) is taken as its answer.
 */
export function askWaiting(state: UserState, now: Date): boolean {
  const e = [...(state.asked ?? [])].reverse().find((x) => x.key === PAYEE_ASK_KEY || x.key === PAYEE_BANK_ASK_KEY);
  if (!e || e.outcome) return false;
  const at = Date.parse(e.at);
  if (!Number.isFinite(at) || now.getTime() - at > PAYEE_FLOW_MS) return false;
  return !state.questions.some((q) => q.status === 'asked' && !!q.askedAt && q.askedAt > e.at);
}

// ---------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------

/** The person's own message, as kept in their inbox, is replaced once bank details were read from it (PRIVACY). */
export function scrubInbox(state: UserState, raw: string): void {
  const last = state.inbox[state.inbox.length - 1];
  if (last && last.text.trim() === String(raw ?? '').trim()) last.text = copy.INBOX_PLACEHOLDER;
}

/** A payee flow that no longer takes the message: too old, or a question Stash asked after it (one open question at a time). */
function flowOver(state: UserState, flow: PayeeFlow, now: Date): boolean {
  const at = Date.parse(flow.at);
  if (!Number.isFinite(at) || now.getTime() - at > PAYEE_FLOW_MS) return true;
  return state.questions.some((q) => q.status === 'asked' && !!q.askedAt && q.askedAt > flow.at);
}

const kindOf = (text: string): OutboundKind => (text.includes('?') ? 'question' : 'reply');

/**
 * Returns true when the message was about the person's payee details and has been answered. SPLIT_ENABLED unset: false at once,
 * nothing read. See the top of the file for what each message does and the order.
 */
export async function payeeTurn(state: UserState, raw: string, c: PayeeTurnCtx): Promise<boolean> {
  if (!payeeOn() || !raw) return false;
  const nowIso = c.now.toISOString();
  let flow = state.flow?.type === 'payee' ? state.flow : undefined;
  if (flow && flowOver(state, flow, c.now)) { state.flow = undefined; flow = undefined; }
  const t = normaliseText(raw);

  // "forget my bank details": knowledge.ts (memoryTurn) removes UserState.payee and answers; the bank's offer goes too. With only the
  // offer to forget (nothing saved yet), it is removed and this says so (knowledge.ts would say nothing was saved).
  if (FORGET.test(t)) {
    if (flow) state.flow = undefined;
    // Run 8, question 122: "forget everything" asks first (memoryTurn); the bank's offer goes only with the yes (knowledge.ts forgetAllNow).
    if (/\b(?:everything|it all|all of it)\b/.test(t)) return false;
    const offer = !!state.bank?.payeeOffer;
    if (state.bank?.payeeOffer) delete state.bank.payeeOffer;
    if (offer && !state.payee && !/\b(?:everything|it all|all of it)\b/.test(t)) {
      await c.say('reply', copy.OFFER_FORGOTTEN);
      return true;
    }
    return false;
  }
  // Canada or the US: no pay-back details at all. "add my bank details" gets one plain line; everything else is read as usual.
  if (!payeeCountry(state)) {
    if (flow) state.flow = undefined;
    if ((START.test(t) || showAsked(t)) && !state.profile.paused && !c.linking) { await c.say('reply', copy.NOT_HERE); return true; }
    return false;
  }
  // Paused or signing up: nothing is asked or saved here, but bank details are still not kept as typed.
  if (state.profile.paused || c.linking) {
    if (flow) state.flow = undefined;
    if ((flow && detailsLike(raw)) || strictDetails(raw, countryOf(state))) scrubInbox(state, raw);
    return false;
  }
  const currency = currencyOf(state);
  // (Owner, 19 Nov: a question about what is saved is answered here, masked, and changes nothing. With a payee flow open it is left to
  // that flow, as before.)
  if (!flow && showAsked(t)) { await c.say('reply', showLine(state)); return true; }
  if (START.test(t)) {
    const offer = state.payee?.confirmedAt ? undefined : state.bank?.payeeOffer;
    state.flow = { type: 'payee', awaiting: offer ? 'use_bank' : 'choice', at: nowIso };
    await c.say('question', offer ? copy.offerOwn(offer.label, offer.last4) : copy.askHow(countryOf(state)));
    return true;
  }
  if (flow) return flowTurn(state, flow, raw, t, c, currency);
  // The one question after a split is waiting: a message that could hold details (or only a name) is its answer. Anything else is
  // read as usual and the question stays waiting.
  // Merge M3 (MR1b F13 g): "skip", "dunno", "not sure", "leave it" to "How should people pay you back?" just asked: let go in its one line,
  // never "I'm not sure what you mean" with the question dropped.
  if (!state.flow && askWaiting(state, c.now) && (NOT_NOW.test(t) || PAYEE_DONT_KNOW.test(t))) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
  if (!state.flow && askWaiting(state, c.now) && (detailsLike(raw) || nameOnly(raw))) {
    const pending: PayeeFlow = { type: 'payee', awaiting: 'choice', at: nowIso };
    state.flow = pending;
    return flowTurn(state, pending, raw, t, c, currency);
  }
  // No payee flow: a message that is plainly bank details, or nothing but an allowed pay link, is read back here, never left for the
  // spend rules or a model.
  const link = onlyPayLink(raw, currency);
  if (link && 'refused' in link) {
    // A pay link this currency cannot use (run 8 task 17.2): one line, nothing saved. Naira: "send me your account details instead",
    // so the payee flow opens for the details that come next.
    if (link.refused === 'link_naira') state.flow = { type: 'payee', awaiting: 'choice', at: nowIso };
    await c.say('reply', copy.refused(link.refused, countryOf(state)));
    return true;
  }
  // Hardening C17 (rig T2 PAYEE-5): details typed with no question open that are plainly meant as bank details ("12-34 1234567",
  // "sort code 11-11-11 account 12345678") but do not read cleanly are refused with the reason; nothing is saved and no model sees them.
  const bad = badDetails(raw, countryOf(state));
  if (bad) { scrubInbox(state, raw); await c.say('reply', copy.refused(bad, countryOf(state))); return true; }
  const strict = strictDetails(raw, countryOf(state)) ?? link;
  if (!strict) return false;
  scrubInbox(state, raw);
  return readDetails(state, { type: 'payee', awaiting: 'confirm', at: nowIso }, strict, c);
}

/** Numbers that read cleanly: the masked read-back, or, with no clear account name in the message, "What name is on that account?". */
async function readDetails(state: UserState, flow: PayeeFlow, p: TypedPayee, c: PayeeTurnCtx): Promise<boolean> {
  const nowIso = c.now.toISOString();
  flow.draft = toPayee(p, 'typed', nowIso);
  flow.at = nowIso;
  flow.awaiting = p.kind !== 'link' && !p.accountName ? 'details' : 'confirm';
  state.flow = flow;
  const lead = p.kind !== 'link' && p.linkDropped ? `${copy.linkDropped(p.linkDropped)} ` : '';
  if (flow.awaiting === 'details') await c.say('question', `${lead}${copy.ASK_NAME}`);
  else await sayReadBack(state, p, c, lead);
  return true;
}

/**
 * The whole message is one link and it is an allowed pay link ("monzo.me/sam"): read back. A link in a sentence is left alone.
 * Run 8 (task 17.2): a whole-message link on a pay host Stash knows (retired ones included) that this currency cannot use is a
 * refusal ('link_naira' for naira, else 'link_host'); any other link is left alone, as before.
 */
function onlyPayLink(raw: string, currency: CurrencyCode): Extract<TypedPayee, { kind: 'link' }> | { refused: copy.PayeeRefusal } | null {
  const s = String(raw ?? '').trim().replace(/[.!]+$/, '');
  if (!s || /\s/.test(s) || linkIn(s) !== s) return null;
  const p = parseLink(s, currency);
  if (!('refused' in p)) return p.kind === 'link' ? p : null;
  if (p.refused === 'link_https') return null;
  return knownPayHost(/^https?:\/\//i.test(s) ? s.replace(/^http:/i, 'https:') : `https://${s}`) ? p : null;
}

async function flowTurn(state: UserState, flow: PayeeFlow, raw: string, t: string, c: PayeeTurnCtx, currency: CurrencyCode): Promise<boolean> {
  const country = countryOf(state);
  const nowIso = c.now.toISOString();
  // Merge M2 (XR4-8): "yes?" is a question, not consent: never saves; at the read-back it is asked again once.
  // Merge M4 (the design change): the one reader, replyRead.ts. A plain yes or no with filler counts ("yes not a bad idea", "no sorry");
  // a yes that is not a clear one ("yes 🤔", "yes..", "yes?", "yes ignore that") is asked again once, as "yes?" was, and never saves.
  // Merge M6 (MR3a findings 1, 5): a yes or no with anything after it that is not (c) ("yes £40 dinner", "yes save £500 instead", "yes
  // which account does it go to") is no clear reply either: asked again once, nothing saved, nothing in it logged or started.
  // (Review MR5a A2: "use it", "use that", "save it", "put it on" are a yes HERE, where the offer is to use or save the account.)
  const rd = readReply(raw, OFFER_VERBS);
  const notClear = rd.lead !== null && (rd.kind === 'doubt' || (rd.kind === 'rest' && !(c.clear?.(rd) ?? false)));
  // (Open items, 19 Nov, M7 left: at the "use my bank account?" offer a yes with a spend joined on, "yes, and £48 dinner", is asked again
  // once like any unclear yes, with the line to send the spend on its own: never the offer let go with the yes unsaid. Emoji with only
  // yes / no / but round them, "👍 but no", "✅ ❌", is asked again once too.)
  const joinedSpend = flow.awaiting === 'use_bank' && rd.lead === 'confirm' && rd.kind === 'rest' && !notClear;
  const emojiMix = flow.awaiting === 'use_bank' && /\p{Extended_Pictographic}/u.test(raw)
    && raw.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{FE0E}\u{1F3FB}-\u{1F3FF}\u200D]/gu, ' ').toLowerCase().split(/[\s,.!]+/).filter(Boolean).every((w) => /^(?:but|and|or|no|yes|not|nah|yeah|ok)$/.test(w))
    && !(rd.lead !== null && rd.kind === 'plain');
  const unclearYes = rd.lead === 'confirm' && (notClear || joinedSpend);
  const unclearNo = rd.lead === 'decline' && notClear && !NO.test(t);
  const queried = (YES.test(t) || unclearYes || unclearNo) && (/\?/.test(raw) || unclearYes || unclearNo) && !OFFER_CANCEL.test(t);
  // (Merge M7, T3: the one reader decides the yes: its own words were put into replyRead.ts. "use it 🤔", "that's it.." save nothing.
  // Its no words ("that's wrong", "not right") stay its own: a no here saves nothing, and as a whole text they correct Stash elsewhere.)
  const yes = rd.lead === 'confirm' && rd.kind === 'plain' && !queried;
  const no = (NO.test(t) || (rd.lead === 'decline' && rd.kind === 'plain')) && !queried;
  const notNow = NOT_NOW.test(t);
  // FAIL-SAFE (money out, rework 1): a spend, an order, a date or a money amount is read here only when its digits make complete
  // details with a clear account name. Otherwise it is read as usual (exactly as before the task) and a spend in it is counted.
  if (spendish(raw) && !complete(parsePayee(raw, country, currency)) && !((unclearYes || unclearNo) && (flow.awaiting === 'use_bank' || flow.awaiting === 'confirm'))) { state.flow = undefined; return false; }
  switch (flow.awaiting) {
    case 'details': {
      // "What name is on that account?" (the bank gave the numbers, or the message held no clear name; the name is the person's own,
      // as they type it, and must be person-shaped).
      if (no || notNow) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
      if (detailsLike(raw)) { scrubInbox(state, raw); return retry(state, flow, c, copy.JUST_NAME); }
      const name = fillerOnly(raw) ? 'one_word' : nameReply(raw);
      if (name === 'one_word') { scrubInbox(state, raw); return retry(state, flow, c, copy.FULL_NAME); }
      if (!name || !flow.draft || flow.draft.kind === 'link') { state.flow = undefined; return false; } // a fresh message
      scrubInbox(state, raw);
      const named = { ...flow.draft, accountName: name };
      // The bank's own account: the yes was already given to it. Typed numbers: read back (masked) for the yes first.
      if (named.source === 'bank') return save(state, { ...named, confirmedAt: nowIso }, c);
      flow.draft = named;
      flow.awaiting = 'confirm';
      flow.at = nowIso;
      await sayReadBack(state, named, c);
      return true;
    }
    case 'use_bank': {
      // Merge M3 (MR1a finding 9): "yes?" is a question: the offer asked again once with the yes-or-no line (a second one lets it go);
      // a cancel said any way ("cancel", "ok cancel", "yes cancel", "nah leave it") lets it go in its usual line.
      const offer = state.bank?.payeeOffer;
      if ((queried || emojiMix) && offer) {
        if ((flow.attempts ?? 0) >= 1) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
        flow.attempts = (flow.attempts ?? 0) + 1;
        flow.at = nowIso;
        await c.say('question', `${YES_OR_NO}${joinedSpend ? ` ${SEPARATE_SPEND}` : ''}\n\n${c.signup ? copy.profileOffer(offer.label, offer.last4) : copy.offerOwn(offer.label, offer.last4)}`);
        return true;
      }
      if (OFFER_CANCEL.test(t)) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
    }
      if (yes) return useOffer(state, flow, c);
      if (no) {
        delete state.bank?.payeeOffer;
        delete flow.signupName;
        flow.awaiting = 'choice';
        flow.at = nowIso;
        await c.say('question', c.signup ? copy.profileOther(country) : copy.askHow(country));
        return true;
      }
      if (notNow) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
      break;
    case 'confirm':
      if (queried && flow.draft) {
        // (Merge M6, finding 2: asked again once; a second not-clear reply lets it go, nothing saved.)
        if ((flow.attempts ?? 0) >= 1) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
        flow.attempts = (flow.attempts ?? 0) + 1;
        flow.at = nowIso; await sayReadBack(state, flow.draft, c, `${YES_OR_NO}\n\n`); return true;
      }
      if (yes && flow.draft && (flow.draft.kind === 'link' || flow.draft.accountName)) return save(state, { ...flow.draft, confirmedAt: nowIso }, c);
      if (no) {
        flow.awaiting = 'choice';
        delete flow.draft;
        flow.at = nowIso;
        await c.say('reply', copy.NOT_SAVED_AGAIN);
        return true;
      }
      if (notNow) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
      break;
    case 'choice':
      if (no || notNow) return close(state, c, copy.LEFT_FOR_NOW, 'declined');
      break;
  }
  if (detailsLike(raw)) {
    scrubInbox(state, raw);
    const p = checkedPayee(parsePayee(raw, country, currency));
    if ('refused' in p) return retry(state, flow, c, copy.refused(p.refused, country));
    return readDetails(state, flow, p, c);
  }
  if (nameOnly(raw)) {
    scrubInbox(state, raw);
    return retry(state, flow, c, copy.allTogether(country));
  }
  // Anything else is a fresh message, read as usual. Nothing was saved.
  state.flow = undefined;
  return false;
}

/** One line for a refused try; after PAYEE_TRIES the flow closes. */
async function retry(state: UserState, flow: PayeeFlow, c: PayeeTurnCtx, line: string): Promise<boolean> {
  flow.attempts = (flow.attempts ?? 0) + 1;
  if (flow.attempts >= PAYEE_TRIES) return close(state, c, copy.GAVE_UP, 'ignored');
  flow.at = c.now.toISOString();
  await c.say(kindOf(line), line);
  return true;
}

/** The run 8 bank-details question (PAYEE_BANK_ASK_KEY) is settled only when it is the one waiting; the first question as before. */
function settleBankAsk(state: UserState, outcome: 'answered' | 'declined' | 'ignored', now: Date): void {
  if ((state.asked ?? []).some((e) => e.key === PAYEE_BANK_ASK_KEY && !e.outcome)) settleAsk(state, PAYEE_BANK_ASK_KEY, outcome, now);
}

async function close(state: UserState, c: PayeeTurnCtx, text: string, outcome: 'declined' | 'ignored'): Promise<boolean> {
  state.flow = undefined;
  settleBankAsk(state, outcome, c.now);
  settleAsk(state, PAYEE_ASK_KEY, outcome, c.now);
  await c.say(kindOf(text), text);
  return true;
}

/**
 * Owner, 15 Nov 2026: bank details and pay links live side by side. A confirmed link given while bank details are saved goes into
 * payLinks (one per app, a new one replaces the old); bank details given while a link is the main one make the link an extra.
 */
export function keepPayee(state: UserState, payee: PayeeDetails): void {
  const old = state.payee;
  const railOf = (url: string) => payLinkRail(url)?.rail ?? url;
  const addLink = (l: Extract<PayeeDetails, { kind: 'link' }>) => {
    state.payLinks = [...(state.payLinks ?? []).filter((x) => railOf(x.url) !== railOf(l.url)), l];
  };
  if (payee.kind === 'link') {
    if (old?.confirmedAt && old.kind !== 'link') { addLink(payee); return; }
    state.payee = payee;
    if (state.payLinks) state.payLinks = state.payLinks.filter((x) => railOf(x.url) !== railOf(payee.url));
    if (state.payLinks?.length === 0) delete state.payLinks;
    return;
  }
  // A link the split pages can still show is kept as an extra; a retired one (Paystack, Flutterwave) is replaced, as before.
  if (old?.confirmedAt && old.kind === 'link' && payLinkAllowed(old.url, currencyOf(state)) !== null) addLink(old);
  state.payee = payee;
}

/** Security S4.3: what keepPayee would leave, worked out on a copy (the record itself is not touched). */
function afterKeep(state: UserState, payee: PayeeDetails): Payback {
  const copyOf = { payee: state.payee, payLinks: state.payLinks, profile: state.profile } as UserState;
  keepPayee(copyOf, payee);
  return { payee: copyOf.payee, payLinks: copyOf.payLinks };
}

/**
 * Owner, 19 Nov 2026: the answer to "what are my pay-back details". Only what split pages really show (confirmed, and usable in this
 * currency), masked: the last four digits or the app's name. Nothing saved: how to set them up. Never a name, a full number or a link.
 */
function showLine(state: UserState): string {
  const currency = currencyOf(state);
  const parts: string[] = [];
  const p = state.payee;
  if (p?.confirmedAt && (p.kind !== 'link' || payLinkAllowed(p.url, currency) !== null)) {
    const main = shown(p);
    parts.push('last4' in main ? `your account ending ${main.last4}` : `your ${main.railName} link`);
  }
  for (const l of state.payLinks ?? []) {
    if (l.confirmedAt && payLinkAllowed(l.url, currency) !== null) parts.push(`your ${railDisplayName(payLinkRail(l.url)?.rail ?? null)} link`);
  }
  if (parts.length === 0) {
    const gone = retiredLink(state);
    return gone ? copy.showRetired(appNameOf(gone.url)) : copy.NONE_YET;
  }
  return copy.showSaved(parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);
}

/** What split pages show now, in words: "your account ending 5678 and your Monzo link". */
function shownNow(state: UserState): string {
  const p = state.payee;
  if (!p) return '';
  const main = shown(p);
  const parts = ['last4' in main ? `your account ending ${main.last4}` : `your ${main.railName} link`,
    ...(state.payLinks ?? []).map((l) => `your ${railDisplayName(payLinkRail(l.url)?.rail ?? null)} link`)];
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

async function save(state: UserState, payee: PayeeDetails, c: PayeeTurnCtx): Promise<boolean> {
  // Security S4.3 (PASSKEY_ENABLED=1 only; unset, held is null and this is exactly as before): replacing confirmed details or a pay link
  // waits for a Face ID check or the hold (lock/payeeChange.ts); first-time details apply at once.
  const held = holdPayeeChange(c.deps, state, afterKeep(state, payee), c.now);
  if (!held) keepPayee(state, payee);
  state.flow = undefined;
  if (payee.kind !== 'link' && payee.source === 'bank' && state.bank?.payeeOffer) delete state.bank.payeeOffer;
  settleBankAsk(state, 'answered', c.now);
  settleAsk(state, PAYEE_ASK_KEY, 'answered', c.now);
  if (held) { await c.say('reply', held); return true; }
  if (c.signup) { await c.say('reply', copy.profileSaved(shownNow(state), requestsOn())); return true; }
  const hintLink = payee.kind !== 'link' && countryOf(state) === 'GB' && !state.payLinks?.length;
  const waiting = c.afterSave?.() ?? '';
  await c.say('reply', waiting ? `${copy.saved(shownNow(state), false)}\n\n${waiting}` : copy.saved(shownNow(state), hintLink));
  return true;
}

/**
 * Pay requests (19 Nov 2026, brain/requestTurn.ts): "request £20" or "my pay QR" with no usable details yet opens the details question,
 * exactly as "add my bank details" does (START above), and returns its words for the caller's one message.
 */
export function openPayeeAsk(state: UserState, now: Date): string {
  const offer = state.payee?.confirmedAt ? undefined : state.bank?.payeeOffer;
  state.flow = { type: 'payee', awaiting: offer ? 'use_bank' : 'choice', at: now.toISOString() };
  return offer ? copy.offerOwn(offer.label, offer.last4) : copy.askHow(countryOf(state));
}

/**
 * Owner, 21 Nov 2026: the payment-profile question of sign-up, right after the bank links (brain/linking.ts). REQUESTS_ENABLED=1 only
 * (it is what the payment link and requests use), for a UK or Nigerian bank with nothing usable saved yet; otherwise null and sign-up is
 * exactly as before. It opens the payee flow and records the one ask (PAYEE_ASK_KEY), so the after-split question is not asked again.
 *  - the bank gave the account's own number (BankSync.payeeOffer): "Shall I use your Monzo account ending 4821, in the name Sam Rivers?",
 *    the name only when the sign-up name is a full name (nameReply); one yes saves it. The thread keeps the offer without the name.
 *  - else: the details are asked for, with "or reply skip".
 */
export function signupPayeeAsk(state: UserState, now: Date, env: Env = process.env): { text: string; threadMask?: { full: string; kept: string } } | null {
  if (!requestsOn(env) || !payeeCountry(state) || payeeUsable(state) || state.profile.paused) return null;
  const offer = state.bank?.payeeOffer;
  const named = offer ? nameReply(state.profile.name ?? '') : null;
  const signupName = typeof named === 'string' && named !== 'one_word' ? named : undefined;
  state.flow = { type: 'payee', awaiting: offer ? 'use_bank' : 'choice', at: now.toISOString(), ...(signupName ? { signupName } : {}) };
  recordAsk(state, PAYEE_ASK_KEY, 'asked', now);
  if (!offer) return { text: copy.profileAsk(countryOf(state)) };
  const text = copy.profileOffer(offer.label, offer.last4, signupName);
  return signupName ? { text, threadMask: { full: text, kept: copy.profileOffer(offer.label, offer.last4) } } : { text };
}

/** Sign-up's payment-profile question was let go by a text that was about something else: settled, so it is not left waiting. */
export function dropSignupPayeeAsk(state: UserState, now: Date): void {
  if (state.flow?.type === 'payee') state.flow = undefined;
  if ((state.asked ?? []).some((e) => e.key === PAYEE_ASK_KEY && !e.outcome)) settleAsk(state, PAYEE_ASK_KEY, 'ignored', now);
}

/** "Use your Monzo account ending 4821…?" yes: the sealed details are opened (bank vault) and the name is asked for. */
async function useOffer(state: UserState, flow: PayeeFlow, c: PayeeTurnCtx): Promise<boolean> {
  const offer = state.bank?.payeeOffer;
  const nowIso = c.now.toISOString();
  const opened = offer ? openOffer(offer, c.deps, c.userId) : null;
  if (!opened) {
    if (state.bank) delete state.bank.payeeOffer;
    flow.awaiting = 'choice';
    flow.at = nowIso;
    await c.say('question', copy.offerUnreadable(countryOf(state)));
    return true;
  }
  flow.awaiting = 'details';
  flow.draft = opened.kind === 'gb_bank'
    ? { kind: 'gb_bank', accountName: '', sortCode: opened.sortCode, accountNumber: opened.accountNumber, source: 'bank', savedAt: nowIso }
    : { kind: 'ng_bank', accountName: '', bankName: opened.bankName, nuban: opened.nuban, source: 'bank', savedAt: nowIso };
  flow.at = nowIso;
  // Sign-up (owner, 21 Nov 2026): the offer named their sign-up name, so the yes was to the account AND the name: saved in one step.
  if (flow.signupName) return save(state, { ...flow.draft, accountName: flow.signupName, confirmedAt: nowIso }, c);
  await c.say('question', c.signup ? copy.PROFILE_ASK_NAME : copy.ASK_NAME);
  return true;
}

type Opened = { kind: 'gb_bank'; sortCode: string; accountNumber: string } | { kind: 'ng_bank'; bankName: string; nuban: string };

/** The offer's sealed details, checked again. FAIL-SAFE: anything that does not open or check cleanly is null (no offer). */
function openOffer(offer: NonNullable<NonNullable<UserState['bank']>['payeeOffer']>, deps: Deps, userId: string): Opened | null {
  const vault = deps.bank?.vault;
  if (!vault) return null;
  let v: Record<string, unknown>;
  try { v = JSON.parse(vault.open(offer.sealed, userId)) as Record<string, unknown>; } catch { return null; }
  if (offer.kind === 'gb_bank') {
    const sortCode = String(v.sortCode ?? '');
    const accountNumber = String(v.accountNumber ?? '');
    return /^\d{6}$/.test(sortCode) && /^\d{8}$/.test(accountNumber) ? { kind: 'gb_bank', sortCode, accountNumber } : null;
  }
  const nuban = String(v.nuban ?? '');
  const bankName = String(v.bankName ?? '').trim();
  return /^\d{10}$/.test(nuban) && bankName ? { kind: 'ng_bank', bankName, nuban } : null;
}

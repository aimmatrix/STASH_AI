// "Send £20 to Jay" from the chat (owner question 1, decided 16 Nov 2026). SEND_MONEY_ENABLED=1 only: with the switch unset
// `sendMoneyTurn` returns false before reading anything and the router behaves exactly as before (a saved send flow is then dropped by
// router.ts handleFlow and the message read fresh).
//
// SAFETY PRINCIPLE: Stash never moves money itself. It sets a payment up at Plaid (UK Payment Initiation, bank/plaidPayments.ts) and
// sends the person a link; the money moves only if they open it and approve the payment in their own bank. Every payment is approved
// by the person, at their bank, every time. Nothing is created at Plaid before a bare YES to the read-back, and nothing is logged as a
// spend: the payment reaches the figures once, when the bank sync brings it in (so "what did I spend today" never counts it twice).
//
//   "send £20 to Jay", "pay Jay £20", "transfer £20 to Jay for dinner", "pay Jay back £15" (the WHOLE message: an amount and one name)
//        -> no Plaid-linked UK bank (or Plaid not set up): "Sending money needs a linked UK bank first."
//        -> not pounds / over SEND_MONEY_MAX (default £250) / already SEND_MONEY_PER_DAY (3) today: one plain line
//        -> no saved payee called Jay: "What's Jay's sort code, account number and the name on their account?"
//   "40-47-84 31927729 Jay Smith"  (read by payeeTurn.ts parsePayee, the same rules as "how to pay me")
//        -> "Send £20 to Jay Smith (account ending 7729) for dinner? Reply YES and I'll send you a link to approve it in your bank."
//   "YES" (only a bare yes)
//        -> recipient once per payee, the payment, a hosted Link -> "Tap to approve the £20 to Jay in your bank: <url>"
//        -> then in the background, every 15 s for up to 10 minutes, ONE message: "Sent: £20 to Jay." / "That payment to Jay didn't go
//           through. Nothing was sent." / (no answer either way) "I haven't seen the £20 to Jay go through yet. …"
//   anything else at the read-back, "cancel" or "no" at any step -> "OK, nothing sent." and the flow is gone. A new message at the
//   read-back ("what did I spend today") ends it the same way and is then answered as usual (live test, 17 Nov).
//   (hardening B5, UX-7: "ok", "sure", "go ahead" at the read-back ask once for a plain YES; a second answer that is not YES ends it.
//   UX-6: after the YES, while the payment is pending, "cancel", "don't send it", "stop it" get "I can't pull the link back, but nothing
//   leaves your account unless you approve it in your bank." from brain/stop.ts, before billing or the opt-out read them.)
// STOP and "delete my data" are answered before this (router.ts handleInbound, brain/stop.ts): STOP clears the flow; a deleted or
// stopped person's background check ends without a word.
//
// FAIL-SAFE (a user's sentence): the sentence must read whole by rules (readSendSentence); anything unsure returns null and is routed as
// before, so nothing is ever set up from a guess. Money: an unsure answer from Plaid is never reported as sent, and never as "nothing
// was sent" either.
// PRIVACY: the payee's name, holder name, sort code, account number and Plaid recipient_id are kept only SEALED (UserState.sendPayees,
// the flow's `sealed`); the person's message with the details is replaced in their inbox (payeeTurn.ts scrubInbox); replies show the
// last four digits only; the thread keeps the read-back with the nickname instead of the holder's name and the approval link as a stand-in;
// a log line carries Plaid's error code and the masked user only. None of it ever reaches a model: this runs before parseRules and the
// model, and every message it reads ends here.
// A NEW PAYEE: whoever holds the unlocked phone could save "Mum" pointing at their own account. So a new payee keeps the time it was saved
// (sendPayees[].at) and the reply that goes out then ends with "I've saved Mum as someone you can pay. Not you? Reply NOT ME." (hardening
// B1: whatever PASSKEY_ENABLED is; NOT ME, a rule here (notMeSendTurn) or lock/notMe.ts with the switch on, removes payees younger than
// PASSKEY_TRUST_MS). With PASSKEY_ENABLED=1 too (security audit 16 Nov), a new name that could pass for a saved one once folded
// (foldPayeeName), or mixes alphabets in one word, is refused with one line.
//
// ONE NAME, MORE THAN ONE ACCOUNT (owner, 17 Nov): "Muhammad Usman" may be saved with a Chase, a Monzo and a Santander account. Payees are
// one per name AND account, so a new account under a saved name sits beside the old ones:
//   "send £20 to Muhammad Usman" with one saved account -> the read-back, ending "To pay a different account, send me its details instead."
//        details sent instead of YES -> a NEW account under the same name (a same-account repeat reuses the saved one) -> its read-back
//   with two or more -> "Which Muhammad Usman? Reply with a number: 1. Chase account ending 1234 2. Monzo account ending 5678 …
//        Or send me new details to pay a different account." -> "2" / "the monzo one" / "5678" -> that account's read-back
//        (anything unclear: one line, up to SEND_TRIES; anything else is read as usual and nothing is set up)
//   "my payees", "list all the current payees I have", "who can I pay" -> every saved account, one line each (name, bank, last four).
// The bank is named only when Stash is sure of it (bank/payeeBank.ts); the thread keeps every such line without the bank.
import { personInRecords } from './openChat';
import { randomBytes, randomUUID } from 'node:crypto';
import type { CurrencyCode, Deps, OutboundKind, PayLinkTarget, Pence, ScheduledSend, SendOptions, SendRecord, UserState } from '../types';
import { payLinkPaid } from '../request/payLinkPaid';
import { plaidConfig } from '../bank/plaid';
import { createPlaidPayments, PaymentError, type PlaidPayments } from '../bank/plaidPayments';
import { banksOf, multiBankOn } from '../bank/banks';
import { bankNamedIn, payeeBank } from '../bank/payeeBank';
import { COUNTRIES, timeZoneFor } from '../bank/countries';
import { nextLinkCanPay } from '../bank/linkPays';
import { formatDayShort, toLocalIsoDay } from '../clock';
import { SEND_MONEY_PER_DAY_DEFAULT, balanceOn, sendLaterOn, sendMoneyDayMaxMinor, sendMoneyMaxMinor, sendMoneyNewPayeeMaxMinor, sendMoneyOn, sendMoneyPerDay, sendQuickOn } from '../features';
import { formatExact, moneyMentions, withCurrency } from '../money';
import type { Say } from './linking';
import { bookedPaymentTemplate, deliveryNotSent, renderTemplate } from '../transport/templates';
import { isDormant } from '../lock/dormant';
import { hiddenFormText } from '../lock/hiddenForm';
import { privateProactive } from '../lock/privateMode';
import { passkeyOn } from '../lock/config';
import { errorName, maskUserId } from '../log';
import * as copy from '../copy/sendMoney';
import * as payeeCopy from '../copy/payee';
import { PAYEE_NAME_LOOKALIKE, SCAM_HOLD_LINE, SCAM_PAYEE_NAME } from '../copy/security';
import { scamHoldActive, scamPatternOf, scamPayeeNamed, startScamHold } from './scamGuard';
import { noteScamPaymentRefused } from '../server/securityCounters';
import { isNotMeText, youngPayee } from '../lock/notMe';
import { WINDOW_MS } from '../transport/templates';
import * as later from '../copy/sendLater';
import { bookedChanged, clockWords, MAX_AHEAD_DAYS, NOW_SLACK_MS, readWhen, whenWords } from './sendWhen';
import { detailsLike, nameReply, parsePayee, scrubInbox } from './payeeTurn';
import { sortCodeProblem } from '../split/rails';
import { answerOf, normaliseText, parseBareAmount, parseRules } from './rules';
import { strictYesRaw } from './replyRead';
import { guessCategory } from './intents';
import { ownAccountNamed, payFromBank } from './ownAccounts';
import { ownAccountPay } from '../copy/openChat';
import { detailPieces, fromBankOf, looseHolder, readSendAny, type SendPieces, type SendRead } from './sendRead';
import { accountsAsk, accountsReply, moneyOnHand } from './balanceTurn';
import { privateModeOn } from '../lock/privateMode';
import { editDistance, nearWord } from './ownAccounts';
import type { PayeeBook } from './moneyTalk';
import { readLooseSend } from './sendLoose';

type Flow = Extract<NonNullable<UserState['flow']>, { type: 'send_money' }>;

/** At most this many payments a person may set up from the chat in a rolling 24 hours (every one set up counts, whatever came of it). */
export const SEND_MONEY_PER_DAY = SEND_MONEY_PER_DAY_DEFAULT; // SEND_MONEY_PER_DAY in the environment may change it (features.ts)
/** A send flow takes the person's next messages for this long; older, it is dropped and the message read as usual. */
export const SEND_FLOW_MS = 30 * 60 * 1000;
/** Refused tries for the details in one flow before Stash leaves it. */
export const SEND_TRIES = 3;
/** The background status check: every POLL_MS, POLL_TRIES times (10 minutes). */
export const POLL_MS = 15_000;
export const POLL_TRIES = 40;
/**
 * Plaid's INITIATED: the bank accepted the payment. Some UK banks never move past it, and it can still turn into REJECTED, so once it has
 * been read this many times in a row (about a minute), or when the window ends on it, the person is told the bank accepted it and is
 * sending it (hardening B7, DAT-9: never "Sent").
 */
export const INITIATED_READS = 4;
/** How many payment records are kept (the day limit only needs today's). */
const SENDS_KEPT = 20;

export interface SendMoneyCtx {
  deps: Deps;
  userId: string;
  now: Date;
  /** Signing up (brain/linking.ts isLinking): nothing is read here then. */
  linking: boolean;
  /** `o.threadMask`: the account holder's name goes to the person, the thread keeps the masked words (round 6 X item 8). */
  say: Say;
  /** Security S4.4: the list of saved payees is a locked topic in private mode (router.ts sayLocked). Left out: said as usual. */
  sayPayeeDetails?: Say;
  /**
   * Merge M3 (MR1a finding 1): the read-back ended on a yes or no with a message after it ("yes and how much is left this week"). Only
   * that rest goes on to be read (router.ts routeAll), with nothing open under it able to take it: the leading yes or no answered the
   * read-back, the last thing asked, and nothing older. Left out: the whole text is read on, as before.
   */
  handOver?: (rest: string) => void;
  /** Intent push (brain/offer.ts): the next message said offers this sentence ("add a bank"); a yes to it runs it. */
  offer?: (command: string) => void;
  /**
   * Conversation memory (brain/carryOn.ts): the sentence was put together from the chat, not typed whole. A send to a saved person then
   * keeps its read-back and YES even with SEND_QUICK_ENABLED=1 (toSaved): Stash says back what it joined up before any link is made.
   */
  carried?: boolean;
}

// ---------------------------------------------------------------------------
// Reading the sentence (rules only)
// ---------------------------------------------------------------------------

export interface SendSentence { amountMinor: Pence; currency: CurrencyCode | 'other'; name: string; reason?: string }

const AMOUNT = String.raw`([£₦$€]?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:quid|pounds?|gbp|naira|ngn|euros?|eur|dollars?|usd|bucks))?)`;
/** Words that are never a second name word (so "Jay back £15", "Jay for dinner" read as Jay). */
const NOT_SECOND = String.raw`(?!(?:back|for|to|and|on|now|please|pls)\b)`;
const NAME = String.raw`(\p{L}[\p{L}'’-]*(?:\s+${NOT_SECOND}\p{L}[\p{L}'’-]*)?)`;
const REASON = String.raw`(?:\s+for\s+(\p{L}[\p{L}\p{N}'’ &-]{0,39}))?`;
const LEAD = String.raw`^(?:please\s+|can you\s+|could you\s+)?(?:send|transfer|pay)\s+`;
/** "send £20 to Jay (for dinner)". */
const AMOUNT_FIRST = new RegExp(`${LEAD}${AMOUNT}\\s+to\\s+${NAME}${REASON}$`, 'iu');
/** "pay Jay £20", "pay Jay back £15", "pay Jay £15 back (for dinner)". */
const NAME_FIRST = new RegExp(`${LEAD}${NAME}\\s+(?:back\\s+)?${AMOUNT}(?:\\s+back)?${REASON}$`, 'iu');
/**
 * Live test, 17 Nov 2026: "Jay test send £3" (the name, then the verb) was logged as spending "on jay test send". The name leads, then
 * "send" or "transfer" (never "pay": "Jay pay £3" can mean Jay pays), then the amount. Lead words that are not a name are NOT_LEAD.
 */
const NAME_LEAD = new RegExp(`^${NAME},?\\s+(?:please\\s+)?(?:send|transfer)\\s+(?:them\\s+|him\\s+|her\\s+)?${AMOUNT}${REASON}$`, 'iu');
/** Words that start "… send £3" without being a name ("just send £3", "ok send £3", "can you send £3"). */
const NOT_LEAD = new Set([
  'i', 'we', 'just', 'then', 'ok', 'okay', 'k', 'yes', 'yeah', 'yep', 'no', 'nah', 'so', 'also', 'and', 'but', 'now', 'can', 'could', 'would',
  'will', 'u', 'hey', 'hi', 'hello', 'stash', 'dont', "don't", 'never', 'did', 'didnt', "didn't", 'pls', 'plz', 'please', 'go', 'right', 'sure',
  'lets', "let's", 'cool', 'fine', 'great', 'actually', 'instead', 'again', 'still', 'only',
]);

/**
 * Words that are not a person: their own accounts and cards, bills, a bank, a pronoun. A name holding one is never taken (FAIL-SAFE:
 * "transfer £50 to savings" and "pay rent £600" are routed exactly as before).
 */
const NOT_A_PERSON = new Set([
  'me', 'my', 'myself', 'mine', 'you', 'your', 'him', 'her', 'his', 'them', 'their', 'us', 'our', 'it', 'its', 'this', 'that', 'the', 'a',
  'an', 'back', 'off', 'for', 'to', 'and', 'or', 'with', 'from', 'now', 'savings', 'saving', 'saver', 'isa', 'pot', 'pots', 'account',
  'accounts', 'bank', 'card', 'cards', 'credit', 'debit', 'rent', 'bill', 'bills', 'council', 'tax', 'phone', 'loan', 'mortgage', 'fine',
  'monzo', 'revolut', 'starling', 'barclays', 'hsbc', 'lloyds', 'natwest', 'santander', 'nationwide', 'halifax', 'chase', 'paypal', 'wise',
  'everyone', 'everybody', 'someone', 'somebody', 'people', 'all', 'both', 'each', 'money', 'cash', 'goal', 'goals', 'please', 'pls',
  // SEND_LATER (17 Nov): "send £20 to Jay tomorrow" is never a payee called "Jay Tomorrow" (with SEND_LATER_ENABLED unset it is not a send).
  'today', 'tonight', 'tomorrow', 'tmrw', 'later', 'morning', 'afternoon', 'evening', 'in', 'at', 'by',
]);

/**
 * Hardening B6 (UX-12): a short backstop of very common UK shops, brands and services, for a person whose bank feed has not shown them yet.
 * The main readings are the person's own bank feed and the category guesser (looksLikeAShop). Whole name only, case aside.
 */
const COMMON_SHOPS = new Set([
  'tesco', 'sainsburys', "sainsbury's", 'asda', 'aldi', 'lidl', 'morrisons', 'waitrose', 'ocado', 'iceland', 'boots', 'superdrug', 'argos',
  'primark', 'ikea', 'currys', 'asos', 'shein', 'ebay', 'netflix', 'spotify', 'disney', 'disney plus', 'youtube', 'deliveroo', 'just eat',
  'justeat', 'uber eats', 'greggs', 'mcdonalds', "mcdonald's", 'kfc', 'nandos', "nando's", 'starbucks', 'pret', 'subway', 'dominos',
  "domino's", 'vodafone', 'tfl', 'trainline', 'klarna', 'clearpay', 'google', 'microsoft', 'playstation', 'xbox', 'steam',
]);

/**
 * Hardening B6 (UX-12): the name is a shop, brand, bill or spending category, not a person: one the person's own bank feed paid by card or
 * direct debit (its cleaned name, or the first words of the bank text), a word the category guesser reads as spending ("lunch", "uber",
 * "gym"), or one of COMMON_SHOPS. A name seen only as a bank transfer (a person) is never one.
 */
export function looksLikeAShop(state: UserState, name: string): boolean {
  const n = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (COMMON_SHOPS.has(n) || guessCategory(n) !== 'Other') return true;
  const words = n.split(' ').length;
  const lead = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').trim().split(/\s+/).slice(0, words).join(' ');
  return state.txns.some((t) => t.amount < 0 && (t.type === 'card' || t.type === 'direct_debit') && t.cardProven !== false
    && ((t.counterparty ?? '').trim().toLowerCase().replace(/\s+/g, ' ') === n || lead(t.description) === n));
}

const titled = (w: string): string => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w);

function amountFrom(token: string): { minor: Pence; currency: SendSentence['currency'] } | null {
  const t = token.trim();
  if (/[$€]|euro|eur\b|dollar|usd|bucks/i.test(t)) {
    const n = Number(t.replace(/[^\d.]/g, ''));
    return n > 0 ? { minor: Math.round(n * 100), currency: 'other' } : null;
  }
  const found = moneyMentions(t);
  if (found.length === 1 && found[0].index === 0 && found[0].end === t.length) {
    return found[0].pence > 0 ? { minor: found[0].pence, currency: found[0].currency ?? 'GBP' } : null;
  }
  if (found.length > 0) return null;
  const bare = parseBareAmount(t);
  return bare && bare > 0 ? { minor: bare, currency: 'GBP' } : null;
}

/** The whole message as a send: an amount and one name, an optional reason. Null when it is anything else (read as usual). */
export function readSendSentence(raw: string): SendSentence | null {
  const s = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!s || s.length > 120) return null;
  const a = AMOUNT_FIRST.exec(s);
  const b = a ? null : NAME_FIRST.exec(s);
  const l = a || b ? null : NAME_LEAD.exec(s);
  const [amountTok, typedName, reasonTok] = a ? [a[1], a[2], a[3]] : b ? [b[2], b[1], b[3]] : l ? [l[2], l[1], l[3]] : [];
  if (!amountTok || !typedName) return null;
  // Terra stress test (20 Nov 2026, T3#20): "pay my mum 50 on friday" is a payment to Mum. "my" before a family word is dropped; "my
  // rent", "my card" and the rest still never read as a person (NOT_A_PERSON below).
  const family = /^my\s+(mum|mam|mom|mummy|mother|dad|daddy|father|nan|nana|nanna|gran|granny|grandma|grandad|grandpa|sister|sis|brother|bro|auntie|aunty|aunt|uncle|cousin|wife|husband|partner|boyfriend|girlfriend|son|daughter|stepdad|stepmum|flatmate|housemate)$/i.exec(typedName.trim());
  const nameTok = family ? family[1] : typedName;
  const words = nameTok.split(/\s+/);
  if (l && words.some((w) => NOT_LEAD.has(w.toLowerCase()))) return null;
  if (words.some((w) => NOT_A_PERSON.has(w.toLowerCase()))) return null;
  const amount = amountFrom(amountTok);
  if (!amount) return null;
  const reason = reasonTok?.replace(/\s+/g, ' ').trim();
  return { amountMinor: amount.minor, currency: amount.currency, name: words.map(titled).join(' '), ...(reason ? { reason } : {}) };
}

// ---------------------------------------------------------------------------
// Plaid's answer
// ---------------------------------------------------------------------------

export type PaymentOutcome = 'sent' | 'initiated' | 'not_sent' | 'waiting';

/**
 * Plaid's payment status in Stash's words. FAIL-SAFE (money): only the bank's own "executed / settled" is sent, only a clear failure
 * is "not sent"; anything else (waiting for the person, being authorised, a status Stash does not know) is waiting, never either.
 */
export function paymentOutcome(status: string): PaymentOutcome {
  const s = String(status ?? '').toUpperCase().replace(/^PAYMENT_STATUS_/, '');
  if (s === 'EXECUTED' || s === 'SETTLED' || s === 'COMPLETED') return 'sent';
  if (s === 'INITIATED') return 'initiated';
  if (['FAILED', 'REJECTED', 'CANCELLED', 'BLOCKED', 'INSUFFICIENT_FUNDS'].includes(s)) return 'not_sent';
  return 'waiting';
}

// ---------------------------------------------------------------------------
// Sealed payees and drafts
// ---------------------------------------------------------------------------

/** `bankName`: the bank the person typed beside the details, if any (bank/payeeBank.ts). */
interface Payee { name: string; holderName: string; sortCode: string; accountNumber: string; recipientId?: string; bankName?: string }
/**
 * `choices`: the saved accounts offered at 'pick', in the order shown. `another`: details typed for a different account under a saved name
 * (so the same name is not a lookalike of itself).
 */
interface Draft {
  name: string; amountMinor: Pence; reason?: string; payeeId?: string; holderName?: string; sortCode?: string; accountNumber?: string;
  bankName?: string; choices?: string[]; another?: boolean;
  /** Hardening B2: removing the payee `payeeId` (at 'confirm') or one of `choices` (at 'pick'); never a payment (amountMinor 0). */
  remove?: boolean;
  /** Hardening B7 (OPS-11): the request's reference, made at the read-back: one payment per request (SendRecord.requestRef). */
  ref?: string;
  /** SEND_LATER_ENABLED=1: the link goes at this time (brain/sendWhen.ts); `targetAt`: the time named after "by". */
  dueAt?: string;
  targetAt?: string;
  /** Fast transfer (20 Nov 2026): the bank they said they pay from ("from Monzo"); shown back, picked when the approval link opens. */
  fromBank?: string;
  /** Fast transfer: "save Jay as a payee": the details are saved once complete, no payment (amountMinor 0, never sent). */
  save?: boolean;
  /** "Pay with Stash" (24 Nov 2026, startLinkedSend): the pay page this is for, and its reference (the one the asker looks for). */
  payFor?: PayLinkTarget;
  payRef?: string;
  /** SEND_QUICK_ENABLED=1: set up with no read-back (toSaved), so the approval link names the person on the account. */
  quick?: boolean;
  /** SEND_QUICK_ENABLED=1: the name was matched only by a typo ("jujo" for Juju): the read-back is kept, at "Which …?" too. */
  unsure?: boolean;
}
type Saved = { id: string; payee: Payee };

const keyOf = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');
const pounds = (minor: Pence): string => withCurrency('GBP', () => formatExact(minor));

function seal(c: SendMoneyCtx, value: object): string {
  return c.deps.bank!.vault.seal(JSON.stringify(value), c.userId);
}

/** A sealed value, opened. FAIL-SAFE: anything that does not open or read cleanly is null (the flow is dropped, nothing sent). */
function open<T>(deps: Deps, userId: string, sealed: string): T | null {
  try { return JSON.parse(deps.bank!.vault.open(sealed, userId)) as T; } catch { return null; }
}

const validDetails = (p: Partial<Payee> | null): p is Payee =>
  !!p && typeof p.name === 'string' && typeof p.holderName === 'string' && !!p.holderName.trim()
  && /^\d{6}$/.test(String(p.sortCode)) && /^\d{8}$/.test(String(p.accountNumber));

/** Every saved payee that opens and reads cleanly, in the order saved. FAIL-SAFE: one that does not is left out. */
function savedPayees(state: UserState, c: SendMoneyCtx): Saved[] {
  const out: Saved[] = [];
  for (const e of state.sendPayees ?? []) {
    const p = open<Payee>(c.deps, c.userId, e.sealed);
    if (validDetails(p)) out.push({ id: e.id, payee: p });
  }
  return out;
}

/** Every saved account under this name (case and spaces aside), in the order saved. */
function findPayees(state: UserState, c: SendMoneyCtx, name: string): Saved[] {
  return savedPayees(state, c).filter((s) => keyOf(s.payee.name) === keyOf(name));
}

/**
 * Fast transfer (owner, 20 Nov 2026): the saved accounts a name typed in a send means. "Muhammad" was saved from "send £30 to Muhammad"
 * with the holder "Muhammad Usman": "send £30 to Muhammad Usman" must find it, and so must "send £30 to muhammad" for a payee saved as
 * "Muhammad Usman". In order, the first that finds any: the saved name; the name on the account; for ONE word typed, the first word of
 * either; a one-word typo of five letters or more of either first word. More than one account found: "Which …?" lists them. The read-back shows the
 * holder's name, bank and last four digits before anything is set up, so a wrong match is seen and never paid without a YES.
 */
function matchPayees(state: UserState, c: SendMoneyCtx, name: string): Saved[] {
  return matchHow(state, c, name).found;
}

/** matchPayees, and whether the name was found only by a typo (never sure enough to skip the read-back, SEND_QUICK_ENABLED=1). */
function matchHow(state: UserState, c: SendMoneyCtx, name: string): { found: Saved[]; typo: boolean } {
  const all = savedPayees(state, c);
  const k = keyOf(name);
  const exact = all.filter((s) => keyOf(s.payee.name) === k);
  if (exact.length > 0) return { found: exact, typo: false };
  const holder = all.filter((s) => keyOf(s.payee.holderName) === k);
  if (holder.length > 0) return { found: holder, typo: false };
  if (k.split(' ').length !== 1) return { found: [], typo: false };
  const firsts = (s: Saved): string[] => [keyOf(s.payee.name).split(' ')[0], keyOf(s.payee.holderName).split(' ')[0]];
  const first = all.filter((s) => firsts(s).includes(k));
  if (first.length > 0 || k.length < 5) return { found: first, typo: false };
  const near = all.filter((s) => firsts(s).some((w) => w.length >= 5 && nearWord(k, w)));
  return { found: near, typo: near.length > 0 };
}

/**
 * Money talk (owner, 1 Dec 2026; brain/moneyTalk.ts): who is saved and what was last sent, by NAME only (never a detail), so "send him
 * another 10", "send jay the same again" and "jay 20" can be read. Opened in this process only; nothing leaves it.
 */
export function payeeBook(state: UserState, deps: Deps, userId: string): PayeeBook {
  if (!deps.bank?.vault) return { has: () => false, nameOf: () => undefined, lastTo: () => undefined };
  const c = { deps, userId } as SendMoneyCtx;
  const all = savedPayees(state, c);
  const match = (name: string): Saved[] => matchPayees(state, c, name.trim().replace(/^my\s+/i, ''));
  const sends = (state.sends ?? []).filter((r) => !!r.payeeId && r.status !== 'not_sent' && r.status !== 'creating');
  const lastTo = (name: string): Pence | undefined => {
    const ids = new Set(match(name).map((m) => m.id));
    return [...sends].reverse().find((r) => ids.has(r.payeeId!))?.amountMinor;
  };
  const lastRec = [...sends].reverse().find((r) => all.some((p) => p.id === r.payeeId));
  const last = lastRec
    ? { name: all.find((p) => p.id === lastRec.payeeId)!.payee.name, amountMinor: lastRec.amountMinor }
    : all.length === 1 ? { name: all[0].payee.name } : undefined;
  return {
    has: (name) => match(name).length > 0,
    nameOf: (name) => { const names = [...new Set(match(name).map((m) => m.payee.name))]; return names.length === 1 ? names[0] : undefined; },
    lastTo,
    ...(last ? { last } : {}),
  };
}

/** The name typed at the read-back is this draft's person (its saved name, its holder, or either's first word). */
function samePerson(draft: Draft, holder: string | undefined, typed: string): boolean {
  const k = keyOf(typed);
  const names = [draft.name, holder].filter((n): n is string => !!n).map(keyOf);
  return names.includes(k) || (k.split(' ').length === 1 && names.some((n) => n.split(' ')[0] === k));
}

// Hardening B3 (DAT-3): the basic UK sort-code check lives in split/rails.ts (hardening C17: the pay-back details use it too).
export { sortCodeProblem } from '../split/rails';

const sameAccount = (a: Pick<Payee, 'sortCode' | 'accountNumber'>, b: Pick<Payee, 'sortCode' | 'accountNumber'>): boolean =>
  a.sortCode === b.sortCode && a.accountNumber === b.accountNumber;

/**
 * The payee saved (sealed) after the YES; one per name AND account (owner, 17 Nov: one person may have a Chase, a Monzo and a Santander
 * account), so a new account under a saved name sits beside the others and the same account again replaces its old entry. Security audit
 * (16 Nov, PASSKEY_ENABLED=1 only): a new payee (no `id`) keeps the time it was saved, so NOT ME can remove it while it is younger than
 * PASSKEY_TRUST_MS (lock/notMe.ts); one re-saved under its own id keeps the time it had. PASSKEY_ENABLED unset: the entry is exactly
 * `{ id, sealed }`, as before.
 */
function keepPayee(state: UserState, c: SendMoneyCtx, payee: Payee, id?: string): string {
  const had = id ? (state.sendPayees ?? []).find((e) => e.id === id) : undefined;
  const others = (state.sendPayees ?? []).filter((e) => {
    if (e.id === id) return false;
    const p = open<Payee>(c.deps, c.userId, e.sealed);
    return !(p && keyOf(p.name) === keyOf(payee.name) && sameAccount(p, payee));
  });
  // Hardening B1 (DAT-1, DAT-7): the time is kept whatever PASSKEY_ENABLED is, so NOT ME (notMeSendTurn) can always remove a new one.
  const at = id ? had?.at : c.now.toISOString();
  const kept = id ?? randomUUID();
  state.sendPayees = [...others, { id: kept, sealed: seal(c, payee), ...(at ? { at } : {}) }];
  return kept;
}

// ---------------------------------------------------------------------------
// Lookalike names (security audit 16 Nov, PASSKEY_ENABLED=1 only)
// ---------------------------------------------------------------------------

/**
 * Letters of other alphabets that pass for Latin ones, mapped before lower-casing (a capital and its small letter can pass for different
 * Latin letters: Greek Η is H, η is n). Not every confusable in Unicode: the Cyrillic and Greek ones a name could be faked with.
 */
const PASSES_FOR_LATIN: Record<string, string> = {
  // Cyrillic capitals, then small letters (including the small-capital shapes к м н т в).
  А: 'a', В: 'b', С: 'c', Е: 'e', Н: 'h', І: 'i', Ј: 'j', К: 'k', М: 'm', О: 'o', Р: 'p', Ѕ: 's', Т: 't', Х: 'x', У: 'y', Ү: 'y', Ԛ: 'q', Ԝ: 'w',
  а: 'a', в: 'b', с: 'c', ԁ: 'd', е: 'e', һ: 'h', н: 'h', і: 'i', ј: 'j', к: 'k', ӏ: 'l', м: 'm', о: 'o', р: 'p', ԛ: 'q', ѕ: 's', т: 't',
  х: 'x', у: 'y', ү: 'y', ԝ: 'w',
  // Greek capitals, then small letters.
  Α: 'a', Β: 'b', Ε: 'e', Ζ: 'z', Η: 'h', Ι: 'i', Κ: 'k', Μ: 'm', Ν: 'n', Ο: 'o', Ρ: 'p', Τ: 't', Υ: 'y', Χ: 'x',
  α: 'a', ε: 'e', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x', γ: 'y',
};

/**
 * A payee name as it LOOKS: compatibility forms unfolded (full-width Ｍ is M), accents and marks removed, look-alike letters of other
 * alphabets mapped to Latin, lower case, spaces collapsed. Only for the lookalike check: the saved-payee lookup is keyOf, as before.
 */
export function foldPayeeName(name: string): string {
  const unmarked = String(name ?? '').normalize('NFKD').replace(/\p{M}+/gu, '');
  return [...unmarked].map((ch) => PASSES_FOR_LATIN[ch] ?? ch).join('').toLowerCase().trim().replace(/\s+/g, ' ');
}

/** Scripts a name's letters are counted in. Chinese, Japanese and Korean letters mix in one name as a matter of course: one group. */
const SCRIPTS: readonly [string, RegExp][] = [
  ['latin', /\p{Script=Latin}/u], ['cyrillic', /\p{Script=Cyrillic}/u], ['greek', /\p{Script=Greek}/u], ['armenian', /\p{Script=Armenian}/u],
  ['cherokee', /\p{Script=Cherokee}/u], ['cjk', /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u],
];
const scriptOf = (ch: string): string => SCRIPTS.find(([, re]) => re.test(ch))?.[0] ?? 'other';

/** One word of the name has letters from more than one alphabet ("Jаy" with a Cyrillic а). */
export function mixedScript(name: string): boolean {
  return String(name ?? '').split(/\s+/).some((word) => new Set([...word].filter((ch) => /\p{L}/u.test(ch)).map(scriptOf)).size > 1);
}

/**
 * A NEW payee's name that could pass for a saved one (the same once folded) or mixes alphabets in one word: it is not saved under that
 * name. A saved payee the person names is found by findPayees before this (keyOf, unchanged), so it never reaches here. `another`: a
 * different account the person chose to add under a saved name (Draft.another), so a payee with exactly that name (keyOf) is not a
 * lookalike; one that only folds to it still is.
 */
function lookalikeName(state: UserState, c: SendMoneyCtx, name: string, another = false): boolean {
  if (mixedScript(name)) return true;
  const folded = foldPayeeName(name);
  return (state.sendPayees ?? []).some((e) => {
    const p = open<Payee>(c.deps, c.userId, e.sealed);
    if (!p || typeof p.name !== 'string') return false;
    if (another && keyOf(p.name) === keyOf(name)) return false;
    return foldPayeeName(p.name) === folded;
  });
}

// ---------------------------------------------------------------------------
// Who may send, and the limits
// ---------------------------------------------------------------------------

/** A bank linked through Plaid (with its credential), Plaid set up, a vault, and a pound account. */
export function canSend(state: UserState, deps: Deps): boolean {
  if (!plaidConfig(process.env) || !deps.bank?.vault) return false;
  if ((state.profile.currency ?? 'GBP') !== 'GBP' || (state.profile.country && state.profile.country !== 'GB')) return false;
  return banksOf(state).some((b) => b.provider === 'plaid' && !!b.credential);
}

const dayOf = (state: UserState, now: Date) => toLocalIsoDay(now, timeZoneFor(state.profile));
const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Hardening B4 (DAT-12): the limits read a rolling 24 hours from each record's own time, never a calendar day in the person's time zone
 * (which they can move by saying where they live). A record whose time does not read counts (FAIL-SAFE: never a fresh allowance).
 */
const inLastDay = (at: string, now: Date): boolean => { const t = Date.parse(at); return !Number.isFinite(t) || now.getTime() - t < DAY_MS; };
const recentSends = (state: UserState, now: Date): SendRecord[] => (state.sends ?? []).filter((s) => inLastDay(s.at, now));
/** Hardening B4 (DAT-4): what counts toward the totals: every payment set up in the last 24 hours except one that plainly did not go. */
const countsToward = (s: SendRecord): boolean => s.status !== 'not_sent';
/** The status check's window (10 minutes). Hardening B7: a payment left pending past it with no answer gets the honest line. */
const POLL_WINDOW_MS = POLL_MS * POLL_TRIES;

/**
 * Security audit (send money x security run, 16 Nov): payments past their YES and not yet recorded (the Plaid calls take a moment). They
 * count against the limits (hardening B4: their pounds too), so two YESes in flight at once can never set up more than the limits allow:
 * the record is written only after Plaid answers, and before this a second send confirmed meanwhile read the old count. In this process
 * only, like the status check.
 */
const settingUp = new Map<string, { n: number; minor: number; byPayee: Map<string, number> }>();

/** The one line that stops a send before anything is asked, or null when it may go on. */
function blocked(state: UserState, c: SendMoneyCtx, read: Pick<SendSentence, 'amountMinor' | 'currency'>): string | null {
  // NORTH_AMERICA_BANKS_ENABLED: a Canadian or US person is told plainly it is UK only (never "link a UK bank first").
  const country = state.profile.country;
  if (country === 'CA' || country === 'US') return copy.notHere(COUNTRIES[country].banks);
  // 3 Dec 2026: when the next link could not pay either (UK on Fena), say so plainly instead of offering a link that loops.
  if (!canSend(state, c.deps)) return nextLinkCanPay(state.profile.phone) ? copy.NEEDS_BANK : copy.SEND_NOT_YET;
  if (read.currency !== 'GBP') return copy.NOT_POUNDS;
  const max = sendMoneyMaxMinor();
  if (read.amountMinor > max) return copy.overMax(pounds(max));
  const inFlight = settingUp.get(c.userId);
  const recent = recentSends(state, c.now);
  const perDay = sendMoneyPerDay();
  if (recent.length + (inFlight?.n ?? 0) >= perDay) return copy.dailyCap(perDay);
  // Hardening B4 (DAT-4): the total in pounds over the same 24 hours.
  const dayMax = sendMoneyDayMaxMinor();
  const used = recent.filter(countsToward).reduce((sum, s) => sum + s.amountMinor, 0) + (inFlight?.minor ?? 0);
  if (used + read.amountMinor > dayMax) return copy.dayTotalCap(pounds(dayMax), pounds(Math.max(0, dayMax - used)));
  return null;
}

/**
 * Hardening B4 (DAT-1, DAT-4): a payee saved under 24 hours ago, or being saved now (no `payeeId`), may be sent at most
 * SEND_MONEY_NEW_PAYEE_MAX in total in that time, this payment included. Null when it may go on.
 */
function newPayeeBlocked(state: UserState, c: SendMoneyCtx, amountMinor: Pence, payeeId?: string): string | null {
  const max = sendMoneyNewPayeeMaxMinor();
  if (payeeId) {
    const entry = (state.sendPayees ?? []).find((e) => e.id === payeeId);
    if (!entry?.at || !inLastDay(entry.at, c.now)) return null; // older, or saved before times were kept: the usual limits only
  }
  // Security review, 4 Dec 2026 (second pass; SCAM_GUARD_ENABLED=1 only): for a day after a scam-shaped message nobody new is paid,
  // whatever the amount. Checked wherever the cap is: before a detail is asked, at the read-back, at the YES, when a booking fires.
  if (scamHoldActive(state, c.now)) { noteScamPaymentRefused(); return SCAM_HOLD_LINE; }
  const sentTo = payeeId
    ? recentSends(state, c.now).filter((s) => s.payeeId === payeeId && countsToward(s)).reduce((sum, s) => sum + s.amountMinor, 0)
      + (settingUp.get(c.userId)?.byPayee.get(payeeId) ?? 0)
    : 0;
  return sentTo + amountMinor > max ? copy.newPayeeCap(pounds(max)) : null;
}

/**
 * Security review, 4 Dec 2026 (second pass; SCAM_GUARD_ENABLED=1 only, null with it unset): the one line that refuses to SAVE or pay a
 * person. A name, account name or reason that is a scam's own words ("safe account") is refused and starts the hold; during the hold
 * nobody new is saved. `saved`: the person was saved before (the name is still read: a scam's name is never paid). `typed`: the words
 * as the person sent them, read as well: the details reader drops the word "account" from a name ("Secure Account" is kept as "Secure").
 */
function scamStop(state: UserState, c: SendMoneyCtx, d: Pick<Draft, 'name' | 'holderName' | 'reason'>, saved = false, typed: readonly string[] = []): string | null {
  if (scamPayeeNamed([d.name, d.holderName, d.reason, ...typed])) {
    startScamHold(state, c.now);
    noteScamPaymentRefused();
    return SCAM_PAYEE_NAME;
  }
  if (!saved && scamHoldActive(state, c.now)) { noteScamPaymentRefused(); return SCAM_HOLD_LINE; }
  return null;
}

// ---------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------

/** "no", "cancel", "never mind", "stop that"…: the flow ends and nothing is sent. */
const CANCEL = /^(?:no|n|nope|nah|no thanks|no thank you|cancel|cancel it|cancel that|don'?t|dont|don'?t send it|never ?mind|nevermind|forget it|not now|leave it|stop that)$/;
/** Only a bare yes sends: no "ok", no "sure", no "yes but…". */
// Fix round 3 (H3): "yep send it", "yeah send it please", "yh", "yes go ahead" are a plain yes too: a yes word, then only "send it" or
// "please". Anything with more in it (an amount, a name, a "but") is still no yes.
// (Money talk, 1 Dec 2026: a bare "send", "send now", "go" and a yes with a slip of the thumb, "yse", "yess", "yea", are a yes too.)
const YES = /^(?:(?:yes|y|yeah|yea|yep|yup|yh|yeh|ye|ya|aye|yess+|yass+|yse|ys|yez|yesh|yeas|yeah yeah|yes yes)(?: (?:please|pls|plz))?(?: (?:send it|send|send the money|send the payment|go ahead|do it|go))?(?: (?:please|pls|plz|now|thanks|ta))?|send it(?: please| pls| now)?|send(?: now| please| pls)?|go|lets go|let's go|do it now)$/;
/**
 * Hardening B5 (UX-7): words that most likely mean yes but are not a plain one. At the read-back they keep it open ONCE and ask for a
 * plain YES (never read as one: the strict YES above stays the only way to send).
 */
const NEAR_YES = /^(?:ok|okay|k|kk|okey|sure|sure thing|go ahead|go on|go for it|confirm|confirmed|do it|yes pls|yes plz|yess+|ok send it|okay send it|ok go|approve|approved|alright|all right|fine|please do|looks good|looks right|looks correct|looks fine|sounds good|sounds right|all good|that'?s fine|that works|spot on|that'?s the one|that'?s him|that'?s her|that'?s them)$/;
/**
 * Fix round 4 (H-4): a yes the shared reader takes ("yeah go on", "yes yes") or a yes naming this payee ("yes send it to jay") is a
 * yes, never a cancel: it gets the one-time "I need a plain YES" re-ask. Never one with a figure in it, and never another name.
 */
const YES_TO = /^(?:yes|y|yeah|yea|yep|yup|yh|yeh|ye|ya|aye)(?: (?:please|pls|plz))? send(?: it| the money| the payment| that)? to ([\p{L}][\p{L}'-]*)(?: (?:please|pls|plz|now|thanks))?$/u;
function sharedYes(t: string, payee: string): boolean {
  if (/\d/.test(t)) return false;
  if (answerOf(t)?.type === 'confirm') return true;
  const to = YES_TO.exec(t)?.[1];
  return !!to && to.toLowerCase() === (payee.trim().split(/\s+/)[0] ?? '').toLowerCase();
}

/**
 * Hardening B5 (UX-6): while a payment is pending (pendingSend), these whole messages (brain/stop.ts plain(): lower case, no apostrophes
 * or punctuation) get the truth instead of the billing reply or the opt-out. A bare "stop" is NOT here: it stays the carrier opt-out.
 * Production readiness (R2-12): nor a bare "undo": it stays the spend undo ("undo it", "undo the payment" are still here).
 */
const PENDING_CANCEL = /^(?:please |pls )?(?:cancel(?: it| that| this| the payment| my payment| payment| the transfer| the send| the money)?|stop it|stop that|stop the payment|stop payment|stop the transfer|dont send(?: it| that| the money)?|do not send(?: it| that)?|dont pay(?: it| them| him| her)?|undo(?: it| that| the payment)|i changed my mind|ive changed my mind)(?: please| pls| now)?$/;

/**
 * Hardening B5 (UX-6): the reply to "cancel", "don't send it", "stop it" while a payment is pending and no send question is open (brain/
 * stop.ts handleOptOut asks this FIRST, before STOP and billing read the text). `plainText` is brain/stop.ts plain(raw). Null: not ours.
 * Never for a stopped person or one answering "Reply DELETE to confirm" (their "cancel" keeps their data).
 */
export function pendingCancelReply(state: UserState, plainText: string, now: Date): string | null {
  if (!sendMoneyOn() || state.profile.stopped || state.flags.deleteAskedAt || state.flow?.type === 'send_money') return null;
  if (!PENDING_CANCEL.test(plainText)) return null;
  if (pendingSend(state, now)) return copy.PENDING_NOTHING_MOVES;
  // Money talk (1 Dec 2026): "cancel that", "stop it", "undo the payment" just after the bank SENT it got "Okay 👍". The truth instead:
  // it has gone. Only a wording that points at it (never a bare "cancel", which stays billing's), and only for the half hour after.
  const last = (state.sends ?? []).at(-1);
  const lastSaid = state.outbox.at(-1)?.text ?? '';
  const pointed = /\b(?:it|that|this|payment|transfer|send|money|them|him|her|mind)\b/.test(plainText)
    || /^(?:Tap to approve |Sent: |Your bank has accepted |Here's a fresh link |Yes, the |Nearly\. )/.test(lastSaid);
  if (pointed && last && (last.status === 'sent' || last.status === 'initiated') && now.getTime() - Date.parse(last.at) < GONE_CANCEL_MS) return copy.alreadyGone(pounds(last.amountMinor));
  return null;
}
/** How long after a payment "cancel that" is read as about it. */
const GONE_CANCEL_MS = 30 * 60 * 1000;
/**
 * Hardening B2 (DAT-2): "remove Jay", "forget Jay", "delete payee Jay", "remove Jay from my payees" (normaliseText). Group 1: the payee
 * word ("delete payee Jay"); group 2: the name; group 3: "from my payees". Without a payee word it is taken only for a saved name.
 */
const REMOVE_PAYEE = /^(?:please |can you |could you )?(?:remove|forget|delete)( (?:the )?payee)? (\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*){0,2}?)( (?:from|off) (?:my|the) (?:saved )?(?:payees|payee list|people (?:i can pay|to pay))| as (?:a )?payee)?(?: please| pls)?$/u;
/** "my payees", "list all the current payees I have", "who can I pay" (normaliseText: lower case, no '?'). */
/** Fast transfer: "my papees", "my payee's", "payess", "my payes": the payee list asked with a slip of the thumb. */
const payeeTypos = (t: string): string => t.replace(/\b(?:papees|papee'?s|payes|payess|paeyes|payyes|payeez|payies|pyees|payee'?s|pay ees|payee s)\b/g, 'payees');
const LIST_PAYEES = /^(?:(?:can you |could you |please )?(?:show|list|see|view|give|tell)(?: me)?(?: all)?(?: of)? )?(?:all )?(?:my |the )?(?:saved |current )?(?:payees|people (?:i can pay|to pay|i pay|i(?:'ve| have) saved))(?: i have| i've got| ive got| saved| please| pls)*$|^(?:who|what) (?:are my payees|can i (?:pay|send money to|send to|transfer to))$|^(?:who(?:'?s| is| are| have i| do i have| did i)|whos) (?:saved|i saved|ive saved|i've saved)(?: to pay)?$|^(?:my |show (?:me )?my |list my )?(?:saved (?:people|contacts|accounts)|contacts)$/;

/**
 * True when the message was about sending money and has been answered. SEND_MONEY_ENABLED unset: false at once, nothing read.
 * Router order: after STOP / delete, billing, the trial and the bank gate; BEFORE payeeTurn, the foreign-money check, parseRules and any
 * model, so the details never reach anything else.
 */
/**
 * At the read-back: a message that is not an answer to it but a clear request of its own ("what did I spend today", "send £5 to Sam"):
 * three words or more, not starting with a yes, no, ok or cancel word, and read by the rules as something Stash does (or a send).
 * "yes but £10", "no not now", "ok go ahead then" stay answers (they end it, or ask once); so does anything the rules can't place (the
 * scam guard's warning then rides the one "nothing sent" line, as before).
 */
/** Merge M2 (Part C, principle 2): a yes with politeness round it, "yes sorry for the late reply", "yeah thanks mate": a near-yes. */
const POLITE = /^(?:actually|sorry|so sorry|soz|apologies|thanks a lot|thank you|thanks|thx|ta|cheers|lol|haha+|mate|please|pls|of course|ofc|definitely|absolutely|sure|ok|okay|perfect|great|cool|no worries|no problem|for the late reply|for the delay|for the wait|x+)\b\s*/;
function politeYes(t: string): boolean {
  const m = /^(?:yes|yeah|yea|yep|yup|yh|yeh|ye|ya|aye)\b\s*(.*)$/.exec(t);
  if (!m || !m[1]) return false;
  let rest = m[1];
  for (let i = 0; i < 8 && rest; i++) { const f = POLITE.exec(rest); if (!f || !f[0]) return false; rest = rest.slice(f[0].length); }
  return rest === '';
}

/** Owner test (21 Nov 2026): a text at the read-back that starts as a request of its own ("add my pay back details"). */
const REQUEST_START = /^(?:(?:can|could) (?:you|u) |please |pls )?(?:add|change|update|put|delete|remove|save my|set up|setup|show|give|tell|start|turn|i want|i need|i'?d like|whats|what's|what|how|when|where|why|who|which)\b/;

function freshMessage(state: UserState, raw: string, t: string, now: Date): boolean {
  if (t.split(' ').filter(Boolean).length < 3) return false;
  if (/^(?:yes|yeah|yea|yeh|yh|ye|ya|yep|yup|aye|y|no|nope|nah|n|ok|okay|k|sure|fine|alright|cancel|don'?t|dont|stop|never|forget|leave|not|go|send it|do it|confirm|approve|please)\b/.test(t)) return false;
  if (readSendSentence(raw)) return true;
  const r = parseRules(raw, { today: dayOf(state, now) });
  // (Merge M1: a yes or no the rules read, "yh go on", "aye go on then", is an answer to the read-back, never a new message: a near-yes
  // gets the one plain-YES ask, principle 2; only the strict YES sends.)
  return !['unknown', 'answer', 'confirm', 'decline', 'smalltalk'].includes(r.intent.type) && r.confidence >= 0.8;
}

/**
 * Merge M3 (MR1a finding 7): the rest after a yes or no at the read-back is a message of its own: a request (freshMessage) or a spend the
 * rules are sure of, even in two words ("£5 coffee"). A bare amount ("yes £40", "yes but £40") is never a spend here: it changes the
 * amount read back, and nothing is sent.
 */
function restOwn(state: UserState, raw: string, t: string, now: Date): boolean {
  if (freshMessage(state, raw, t, now)) return true;
  // (Merge M4, MR2a finding 11: a short question or request of its own, "what's my balance", "remind me tomorrow", is a rest too: never
  // lost. It is read as its own message after the one "nothing sent" line.)
  if (/^(?:what|whats|what's|when|where|which|who|how|can|could|should|do|does|did|am|is|are|have|has|remind|tell|show|set|track|help)\b/.test(t.replace(/^(?:and|also|so|plus)\s+/, '')) && t.split(' ').filter(Boolean).length >= 2) return true;
  if (t.split(' ').filter(Boolean).length < 2 || !/[a-z]/.test(t.replace(/\b(?:k|p|quid|pounds?|pence)\b/g, ''))) return false;
  const r = parseRules(raw, { today: dayOf(state, now) });
  return r.intent.type === 'log_spend' && r.confidence >= 0.8;
}

/** Merge M3 (MR1a finding 10): "no wait it was £15", "nah make it £15", "yes but make it £40", "yes £40": the amount said instead. */
function newAmountOf(t: string): number | null {
  const m = /^((?:yes|yeah|yea|yep|yup|yh|ok|okay|no|nope|nah)\b[\s,]*)?((?:(?:but|wait|hang on|hold on|oh|oops|sorry|actually|my bad|no)\s+)*)((?:it was|it'?s|its|it is|that was|should be|it should be|should have been|it should have been|i meant|meant|make it|make that|change it to|change that to|only|just)\s+)?£?(\d[\d,]*(?:\.\d{1,2})?)(?:\s+instead)?$/.exec(t);
  // (A bare amount alone is not read here: one word of a reply word, a filler or an "it was" must say it is the amount changed.)
  if (!m || !(m[1] || m[2] || m[3])) return null;
  // (Merge M4, MR2a finding 11: "yes 1", "yes 2" is no new amount: a lone digit after a reply word is a menu number, not £1.)
  if (!m[2] && !m[3] && !/£/.test(t) && /^\d$/.test(m[4])) return null;
  const pence = parseBareAmount(m[4]);
  return pence !== null && pence > 0 ? pence : null;
}

export async function sendMoneyTurn(state: UserState, raw: string, c: SendMoneyCtx): Promise<boolean> {
  if (!sendMoneyOn() || !raw) return false;
  let flow = state.flow?.type === 'send_money' ? state.flow : undefined;
  if (flow) {
    const at = Date.parse(flow.at);
    if (!Number.isFinite(at) || c.now.getTime() - at > SEND_FLOW_MS) { state.flow = undefined; flow = undefined; }
  }
  // Paused or signing up: nothing is set up; details in an open flow are still not kept as typed.
  if (state.profile.paused || c.linking) {
    if (flow) { if (detailsLike(raw)) scrubInbox(state, raw); state.flow = undefined; }
    return false;
  }
  // "my payees": answered whatever flow is open, which stays as it was (so "Which Muhammad Usman?" can still be answered after it).
  // (Fast transfer: "my papees", "my payee's", "payess" too.)
  if (LIST_PAYEES.test(payeeTypos(normaliseText(raw)))) { await listPayees(state, c); return true; }
  if (await removeTurn(state, raw, c)) return true;
  // A flow that did not take the text has ended (flowTurn returns false only after dropping it): the text is read fresh below, so
  // "send £3 to Jay" after a refused account number is a new send, not passed on to be read as something else (live test, 17 Nov).
  if (flow && await flowTurn(state, flow, raw, c)) return true;
  // Money talk (1 Dec 2026): "did it go through?", "the link doesn't work", "how much have I sent Jay", "what are Jay's details".
  if (!state.flow && await sendTalkTurn(state, raw, c)) return true;
  // Fast transfer: "save Jay as a payee", "add a payee", "save Jay Smith 40-47-84 31927729": saved without paying. Not with another
  // flow open (its question takes the text).
  if (!state.flow && await saveCommandTurn(state, raw, c)) return true;
  // SEND_LATER_ENABLED=1: "send £20 to Jay tomorrow at 11am": the time is read off (brain/sendWhen.ts) and the rest read as a send.
  const book = payeeBook(state, c.deps, c.userId);
  const when = sendLaterOn() ? readWhen(raw, c.now, timeZoneFor(state.profile), (rest) => !!readSendAny(asSend(rest), state, book) || readLooseSend(asSend(rest), state, book)?.kind === 'nameless') : null;
  if (when === 'past') { await c.say('reply', later.PAST); return true; }
  if (when === 'too_far') { await c.say('reply', later.tooFar(MAX_AHEAD_DAYS)); return true; }
  // Fast transfer (owner, 20 Nov 2026): any everyday wording of a send ("Send Muhammad test £30 from Monzo", details in the same text),
  // tidied by brain/sendRead.ts and read by the same strict reader.
  const read = readSendAny(when ? asSend(when.rest) : raw, state, book);
  // Send it however you say it (2 Dec 2026; brain/sendLoose.ts): an amount and bank details with nobody named ("send £20 to 12-21-11
  // 12345678"): the name on the account is the one thing asked for.
  const booking = when && when.dueAt.getTime() - c.now.getTime() > NOW_SLACK_MS ? when : null;
  if (!read) return c.deps.bank?.vault ? namelessSend(state, when ? asSend(when.rest) : raw, raw, booking, c) : false;
  // PRIVACY: details typed in the send itself leave the inbox like those typed at the question.
  if (read.pieces) scrubInbox(state, raw);
  // Hardening B6 (UX-12): a shop, brand or bill is never a person to pay (unless the person saved someone under exactly that name).
  if (read.currency === 'GBP' && looksLikeAShop(state, read.name) && !(c.deps.bank?.vault && findPayees(state, c, read.name).length > 0)) {
    await c.say('reply', copy.notAPerson(read.name, pounds(read.amountMinor)));
    return true;
  }
  // Intent push (20 Nov 2026, owner on the demo): "send £39 to frenway" named their OWN card (with a typo). Said plainly, before any
  // bank question, unless they saved someone to pay under that name.
  // (Intent push: "transfer £20 to holiday" names their Holiday GOAL: a top-up, read by the rules, never a person to pay.)
  const goalNamed = state.goals.some((g) => (g.status === 'active' || g.status === 'paused') && g.name.toLowerCase() === read.name.toLowerCase());
  if (goalNamed && !(c.deps.bank?.vault && findPayees(state, c, read.name).length > 0)) return false;
  const own = read.currency === 'GBP' ? ownAccountNamed(state, read.name) : null;
  if (own && !(c.deps.bank?.vault && findPayees(state, c, read.name).length > 0)) {
    await c.say('reply', ownAccountPay({ bank: own.bank, card: own.card, from: payFromBank(state, own.bank), ...(own.owed ? { owed: formatExact(own.owed) } : {}) }));
    return true;
  }
  const stop = blocked(state, c, read) ?? (booking ? bookingBlocked(state, c, booking.dueAt) : null);
  // Intent push (20 Nov 2026): no bank that can pay yet. Said plainly with the one thing to do, offered (a yes sends the link), and the
  // send is remembered for a short while, so once a bank that can pay is linked Stash offers to carry on with it (bank/sync.ts).
  if (stop === copy.NEEDS_BANK && multiBankOn() && !(state.onboarding && state.onboarding.step !== 'done')) {
    // Production readiness (R2-2): details typed with the send (sort code, account number, the holder's name) are never kept or texted
    // back: what waits is the send in plain words, without them.
    state.sendWaiting = { text: read.pieces ? waitingSentence(read) : raw.trim().slice(0, 200), at: c.now.toISOString() };
    c.offer?.('add a bank');
    await c.say('question', banksOf(state).length > 0 ? copy.NEEDS_PAY_BANK : copy.NEEDS_BANK_LINK);
    return true;
  }
  if (stop) { await c.say('reply', stop); return true; }
  const saved = matchPayees(state, c, read.name);
  // Second pass, 4 Dec 2026 (SCAM_GUARD_ENABLED=1 only): a scam's own name or reason, or someone new during the hold: one line, nothing asked.
  const scam = scamStop(state, c, read, saved.length > 0, [raw]);
  if (scam) { await c.say('reply', scam); return true; }
  // Security audit (16 Nov, PASSKEY_ENABLED=1): a new name that could pass for a saved payee is refused before any detail is asked.
  if (saved.length === 0 && passkeyOn() && lookalikeName(state, c, read.name)) { await c.say('reply', PAYEE_NAME_LOOKALIKE); return true; }
  // Hardening B4: someone new over the new-payee cap is refused before any detail is asked.
  const newStop = saved.length === 0 ? newPayeeBlocked(state, c, read.amountMinor) : null;
  if (newStop) { await c.say('reply', newStop); return true; }
  const draft: Draft = {
    name: read.name, amountMinor: read.amountMinor, ...(read.reason ? { reason: read.reason } : {}),
    ...(booking ? { dueAt: booking.dueAt.toISOString(), ...(booking.targetAt ? { targetAt: booking.targetAt.toISOString() } : {}) } : {}),
    ...(read.fromBank ? { fromBank: read.fromBank } : {}),
  };
  return startWith(state, draft, saved, read.pieces, c);
}

/**
 * Send it however you say it (2 Dec 2026): "send £20 to 12-21-11 12345678", "transfer 20 to this account 40-47-84 31927729". The same
 * limits as any send; an account already saved (under any name) is that payee, read back; otherwise the details are kept (sealed) and
 * the full name on the account is asked for, then the read-back and the YES as ever. False when the text is not one.
 */
async function namelessSend(state: UserState, text: string, raw: string, booking: { dueAt: Date; targetAt?: Date } | null, c: SendMoneyCtx): Promise<boolean> {
  const l = readLooseSend(text, state);
  if (l?.kind !== 'nameless') return false;
  scrubInbox(state, raw);
  const stop = blocked(state, c, { amountMinor: l.amountMinor, currency: 'GBP' }) ?? (booking ? bookingBlocked(state, c, booking.dueAt) : null);
  if (stop === copy.NEEDS_BANK && multiBankOn() && !(state.onboarding && state.onboarding.step !== 'done')) {
    // (The details are never kept or texted back: nothing waits; once a bank that can pay is linked they send it again.)
    c.offer?.('add a bank');
    await c.say('question', banksOf(state).length > 0 ? copy.NEEDS_PAY_BANK : copy.NEEDS_BANK_LINK);
    return true;
  }
  if (stop) { await c.say('reply', stop); return true; }
  const extra = {
    ...(l.reason ? { reason: l.reason } : {}), ...(l.fromBank ? { fromBank: l.fromBank } : {}),
    ...(booking ? { dueAt: booking.dueAt.toISOString(), ...(booking.targetAt ? { targetAt: booking.targetAt.toISOString() } : {}) } : {}),
  };
  const same = l.sortCode && l.accountNumber ? savedPayees(state, c).find((p) => sameAccount(p.payee, { sortCode: l.sortCode!, accountNumber: l.accountNumber! })) : undefined;
  const scam = scamStop(state, c, { name: same?.payee.name ?? '', ...(l.reason ? { reason: l.reason } : {}) }, !!same, [raw]); // second pass, 4 Dec 2026
  if (scam) { await c.say('reply', scam); return true; }
  if (same) return readBack(state, { name: same.payee.name, amountMinor: l.amountMinor, payeeId: same.id, ...extra }, shownOf(same.payee), c);
  const newStop = newPayeeBlocked(state, c, l.amountMinor);
  if (newStop) { await c.say('reply', newStop); return true; }
  return startWith(state, { name: '', amountMinor: l.amountMinor, ...extra }, [], { ...(l.sortCode ? { sortCode: l.sortCode } : {}), ...(l.accountNumber ? { accountNumber: l.accountNumber } : {}) }, c);
}

/**
 * Send it however you say it: "pay Junaid Dikko 12-21-11 12345678" names the person and the account but no amount. The details are
 * sealed here (never kept as typed) while "How much do you want to send Junaid Dikko?" is asked; null with no vault to seal them in.
 */
export function holdSendDetails(deps: Deps, userId: string, d: { sortCode?: string; accountNumber?: string; holderName?: string }): string | null {
  if (!deps.bank?.vault) return null;
  try { return deps.bank.vault.seal(JSON.stringify(d), userId); } catch { return null; }
}

/** The details holdSendDetails sealed, as the words a send carries them in (" 12-21-11 12345678 Junaid Dikko"), or '' (FAIL-SAFE). */
export function heldSendDetails(deps: Deps, userId: string, sealed: string | undefined): string {
  if (!sealed || !deps.bank?.vault) return '';
  const d = open<{ sortCode?: string; accountNumber?: string; holderName?: string }>(deps, userId, sealed);
  if (!d) return '';
  const sort = d.sortCode && /^\d{6}$/.test(d.sortCode) ? ` ${shownSort(d.sortCode)}` : '';
  const account = d.accountNumber && /^\d{8}$/.test(d.accountNumber) ? ` ${d.accountNumber}` : '';
  return `${sort}${account}${(sort || account) && d.holderName && /^[\p{L}' -]{1,60}$/u.test(d.holderName) ? ` ${d.holderName}` : ''}`;
}

/**
 * Fast transfer: a send (or a save) read, with what is saved under its name and what was typed with it, goes straight to the step it
 * still needs: a saved account's read-back, "Which …?", the read-back of details typed in the same text, or ONE question for what is
 * missing. Details typed for an account already saved (under any name) are that saved account.
 */
async function startWith(state: UserState, draft: Draft, saved: Saved[], pieces: SendPieces | undefined, c: SendMoneyCtx): Promise<boolean> {
  if (pieces?.sortCode && pieces.accountNumber) {
    const same = (draft.save ? savedPayees(state, c) : saved).find((s) => sameAccount(s.payee, { sortCode: pieces.sortCode!, accountNumber: pieces.accountNumber! }));
    if (same && draft.save) return cancel(state, c, copy.alreadySaved(same.payee.name, same.payee.accountNumber.slice(-4)));
    if (same) return toSaved(state, { ...draft, name: same.payee.name, payeeId: same.id }, shownOf(same.payee), c);
    const next: Draft = { ...draft, ...(saved.length > 0 ? { another: true } : {}), sortCode: pieces.sortCode, accountNumber: pieces.accountNumber, ...(pieces.holderName ? { holderName: pieces.holderName } : {}) };
    const flow: Flow = { type: 'send_money', awaiting: 'details', sealed: seal(c, next), at: c.now.toISOString() };
    state.flow = flow;
    return completeDetails(state, flow, next, c);
  }
  // SEND_QUICK_ENABLED=1: a name found only by a typo keeps its read-back (and after "Which …?" too).
  const unsure = !draft.save && saved.length > 0 && sendQuickOn() && matchHow(state, c, draft.name).typo;
  if (!draft.save && saved.length === 1) return toSaved(state, { ...draft, name: saved[0].payee.name, payeeId: saved[0].id, ...(unsure ? { unsure: true } : {}) }, shownOf(saved[0].payee), c, { otherAccount: true });
  if (!draft.save && saved.length > 1) return askWhich(state, { ...draft, ...(unsure ? { unsure: true } : {}) }, saved, c);
  const held: Draft = { ...draft, ...(pieces?.sortCode ? { sortCode: pieces.sortCode } : {}), ...(pieces?.accountNumber ? { accountNumber: pieces.accountNumber } : {}) };
  state.flow = { type: 'send_money', awaiting: 'details', sealed: seal(c, held), at: c.now.toISOString() };
  if (held.sortCode) { await c.say('question', copy.needAccount(shownSort(held.sortCode))); return true; }
  if (held.accountNumber) { await c.say('question', copy.needSort(held.accountNumber.slice(-4))); return true; }
  // Owner (20 Nov 2026): a full name in the text is the person's name; the name is asked for only when one word was given.
  await c.say('question', !draft.name ? copy.ASK_SAVE_DETAILS : draft.name.trim().split(/\s+/).length >= 2 ? copy.askNumbers(draft.name) : copy.askDetails(draft.name));
  return true;
}

/**
 * "Pay with Stash" (owner request, 24 Nov 2026; brain/payLinkTurn.ts): a payment to the person behind a pay page, with the details and the
 * amount read from the page's own record (never from the words of the message), or, with no live page (no payFor), the details the
 * payer's own message carried, read back as typed details. The same rules as any send: the limits, the new-payee cap
 * and the lookalike check, then the read-back, and nothing is set up before a bare YES. Details already saved under any name are that
 * saved payee. `waiting`: the message, kept (with `shown`, its first line) to offer again once a bank that can pay is linked.
 */
export async function startLinkedSend(
  state: UserState,
  o: { name: string; holderName: string; sortCode: string; accountNumber: string; amountMinor: Pence; reason?: string; payFor?: PayLinkTarget; payRef?: string; waiting: { text: string; shown: string } },
  c: SendMoneyCtx,
): Promise<boolean> {
  if (!sendMoneyOn()) return false;
  const stop = blocked(state, c, { amountMinor: o.amountMinor, currency: 'GBP' });
  if (stop === copy.NEEDS_BANK && multiBankOn() && !(state.onboarding && state.onboarding.step !== 'done')) {
    state.sendWaiting = { text: o.waiting.text.slice(0, 600), shown: o.waiting.shown.slice(0, 200), at: c.now.toISOString() };
    c.offer?.('add a bank');
    await c.say('question', banksOf(state).length > 0 ? copy.NEEDS_PAY_BANK : copy.NEEDS_BANK_LINK);
    return true;
  }
  if (stop) { await c.say('reply', stop); return true; }
  const draft: Draft = { name: o.name, amountMinor: o.amountMinor, ...(o.reason ? { reason: o.reason } : {}), ...(o.payFor ? { payFor: o.payFor } : {}), ...(o.payRef ? { payRef: o.payRef } : {}) };
  const vault = !!c.deps.bank?.vault;
  const same = vault ? savedPayees(state, c).find((p) => sameAccount(p.payee, o)) : undefined;
  // Second pass, 4 Dec 2026 (SCAM_GUARD_ENABLED=1 only): a pay page is a stranger's page. A scam's own name on it, or anyone new during the hold.
  const scam = scamStop(state, c, { name: o.name, holderName: o.holderName, ...(o.reason ? { reason: o.reason } : {}) }, !!same);
  if (scam) { await c.say('reply', scam); return true; }
  if (same) return readBack(state, { ...draft, name: same.payee.name, payeeId: same.id }, shownOf(same.payee), c);
  const another = vault && findPayees(state, c, o.name).length > 0;
  if (passkeyOn() && lookalikeName(state, c, o.name, another)) { await c.say('reply', PAYEE_NAME_LOOKALIKE); return true; }
  const capped = newPayeeBlocked(state, c, o.amountMinor);
  if (capped) { await c.say('reply', capped); return true; }
  const next: Draft = { ...draft, ...(another ? { another: true } : {}), holderName: o.holderName, sortCode: o.sortCode, accountNumber: o.accountNumber };
  return readBack(state, next, { holderName: o.holderName, accountNumber: o.accountNumber, sortCode: o.sortCode, bank: payeeBank({ sortCode: o.sortCode }) }, c);
}

/**
 * "Pay with Stash" (24 Nov 2026): the payment waiting for its YES right now (a read-back on screen), as far as brain/payLinkTurn.ts needs
 * it: what it pays, for which page, and when it was read back. Null with nothing waiting, or a flow that cannot be read.
 */
export function waitingSend(state: UserState, c: Pick<SendMoneyCtx, 'deps' | 'userId'>): { amountMinor: Pence; payFor?: PayLinkTarget; at: number } | null {
  const flow = state.flow;
  if (flow?.type !== 'send_money' || flow.awaiting !== 'confirm' || !c.deps.bank?.vault) return null;
  const d = open<Draft>(c.deps, c.userId, flow.sealed);
  if (!d || !(d.amountMinor > 0)) return null;
  return { amountMinor: d.amountMinor, ...(d.payFor ? { payFor: d.payFor } : {}), at: Date.parse(flow.at) };
}

/** "Pay with Stash": a payment for this page already handed to the bank and not final yet (its approval link is out), or null. */
export function pendingFor(state: UserState, target: PayLinkTarget, now: Date): SendRecord | null {
  return (state.sends ?? []).find((s) => (s.status === 'pending' || s.status === 'creating') && s.payFor && samePage(s.payFor, target) &&
    now.getTime() - Date.parse(s.at) < PENDING_MS) ?? null;
}

/** The same pay page (a roster name counts: two names on one link are two payments). */
export function samePage(a: PayLinkTarget, b: PayLinkTarget): boolean {
  if (a.kind === 'split') return b.kind === 'split' && a.token === b.token && a.ref === b.ref;
  return b.kind === 'request' && a.token === b.token && (a.name ?? '').toLowerCase() === (b.name ?? '').toLowerCase();
}

/** A payment handed to the bank and not yet final (a link may be out, waiting for the person's approval). */
export function pendingSend(state: UserState, now: Date): boolean {
  return (state.sends ?? []).some((s) => s.status === 'pending' && now.getTime() - Date.parse(s.at) < PENDING_MS);
}
/** Past this a record still 'pending' is not read as waiting for the person (the status check gives up long before). */
const PENDING_MS = 24 * 60 * 60 * 1000;

/**
 * Hardening B1 (DAT-1, DAT-7): NOT ME as a rule, whatever PASSKEY_ENABLED is (router.ts: after lockTurn, so with the switch on the passkey
 * NOT ME of lock/notMe.ts answers first whenever it finds something; this answers when it did not). Never a model. It removes every person
 * to pay saved in the last PASSKEY_TRUST_MS (the same young-payee test as lock/notMe.ts), drops a send waiting for its YES, and says what it
 * removed. A payment already handed to the bank is never touched or claimed stopped: only the person's approval at their bank moves it.
 * With nothing to undo it says so plainly. Signing up: not read (nothing to pay can exist yet).
 */
export async function notMeSendTurn(state: UserState, raw: string, c: Omit<SendMoneyCtx, 'sayPayeeDetails'>): Promise<boolean> {
  if (!raw || c.linking || !isNotMeText(normaliseText(raw))) return false;
  if (!sendMoneyOn()) { await c.say('reply', copy.NOT_ME_NOTHING_GENERAL); return true; }
  const flowGone = state.flow?.type === 'send_money';
  if (flowGone) state.flow = undefined;
  const young = (state.sendPayees ?? []).filter((p) => youngPayee(p, c.now));
  const names: string[] = [];
  for (const e of young) {
    const p = c.deps.bank?.vault ? open<Payee>(c.deps, c.userId, e.sealed) : null;
    if (p && typeof p.name === 'string' && !names.some((n) => keyOf(n) === keyOf(p.name))) names.push(p.name);
  }
  if (young.length > 0) {
    state.sendPayees = (state.sendPayees ?? []).filter((p) => !young.includes(p));
    if (state.sendPayees.length === 0) delete state.sendPayees;
  }
  // Production readiness (R2-4): payments booked for later are cancelled too (they could have been booked by whoever had the phone).
  const booked = cancelBookings(c.deps, state);
  const pending = (booked > 0 ? `\n${copy.bookingsCancelled(booked)}` : '') + (pendingSend(state, c.now) ? `\n${copy.PENDING_NOTHING_MOVES}` : '');
  if (young.length > 0) await c.say('reply', copy.notMeRemoved(names) + pending);
  else if (flowGone) await c.say('reply', copy.NOT_ME_FLOW_ONLY + pending);
  else if (booked > 0) await c.say('reply', copy.notMeBookingsOnly(booked) + (pendingSend(state, c.now) ? `\n${copy.PENDING_NOTHING_MOVES}` : ''));
  else await c.say('reply', copy.NOT_ME_NOTHING + pending);
  return true;
}

async function cancel(state: UserState, c: SendMoneyCtx, line: string = copy.CANCELLED): Promise<boolean> {
  state.flow = undefined;
  await c.say('reply', line);
  return true;
}

async function retry(state: UserState, flow: Flow, c: SendMoneyCtx, line: string): Promise<boolean> {
  flow.attempts = (flow.attempts ?? 0) + 1;
  if (flow.attempts >= SEND_TRIES) return cancel(state, c, copy.GAVE_UP);
  flow.at = c.now.toISOString();
  await c.say(line.includes('?') ? 'question' : 'reply', line);
  return true;
}

// ---------------------------------------------------------------------------
// Money talk (owner, 1 Dec 2026): a question about the send, asked while it waits. The send stays open.
// ---------------------------------------------------------------------------
//
// Before: at the read-back, "wait what's my balance", "hang on", "is that the right Jay?", "from my current account" all got "OK, nothing
// sent." and the YES that followed got "Okay 👍". At the details question, "what's my balance" dropped the send without a word, and the
// friend's sort code typed next was offered as the person's OWN pay-back details. Now each of these is answered and the question it
// interrupted is still open. SAFE DIRECTION: nothing here sets a payment up or reads a yes; the strict YES and the approval in their own
// bank are untouched. An answer is given at most ASIDES_MAX times per send, then the text is read as it always was.

const ASIDES_MAX = 6;
const HOLD = /^(?:wait|wait a (?:sec|second|min|minute|moment)|hang on|hold on|hold up|one sec|1 sec|one second|two secs|2 secs|one min|1 min|one minute|one moment|just a (?:sec|second|min|minute|moment)|give me a (?:sec|second|min|minute|moment)|gimme a (?:sec|second|min|minute)|bear with me|brb|not yet|let me (?:check|think|see)|lemme (?:check|think|see)|let me think about it|hmm+|erm+|umm*|thinking)$/;
const SIDE_LEAD = /^(?:(?:wait|hang on|hold on|one sec|actually|sorry|oh|but|erm|um|hmm|ok|okay|and|so|first|before that|before i do|quick question|quick one|btw|by the way)[,]?\s+)+/;
/** Conversation memory (2 Dec 2026): "wait whats my balance first" at a read-back is the balance question; the payment stays open. */
const SIDE_TAIL = /\s+(?:first|before i do|before that|before i send(?: it)?|real quick|quickly|though|tho)$/;
const LEFT_AFTER = /^(?:(?:how much|what) (?:will|would|does|do) (?:i|that|it|this) (?:have|leave|leave me|leave me with)(?: left)?(?: with)?(?: after(?: that| this| it)?| then)?|(?:how much|what) will i have left(?: over)?(?: after(?: that| this| it)?)?|(?:will|do|would) i (?:still )?have enough(?: (?:for|to cover) (?:it|that|this))?|(?:have i got|do i have|i got|have i) enough(?: (?:for|to cover) (?:it|that|this))?|can i afford (?:it|that|this)|whats? (?:that|it) leave me(?: with)?)$/;
const WHO_IS = /^(?:is (?:that|this|it) (?:the )?(?:right|correct|same) (?:\p{L}+|person|one|account|details)|which (?:\p{L}+|account|one) is (?:that|this|it)|which (?:account|one|bank)|what(?:'?s| are| is) (?:his|her|their|the) (?:details|account|account number|sort code|bank|bank details)|what (?:account|bank|details)(?: is (?:that|it|this))?|who(?:'?s| is) (?:that|this|it)(?: (?:going|go|goin|gonna go)(?: to)?| for| to)?|who(?: am i| is it| are we) (?:sending|paying|transferring)(?: it| this| that)?(?: to)?|who to|where(?:'?s| is) (?:it|that|this) (?:going|goin)|whose account(?: is (?:that|it|this))?|show me the details|what details (?:do you have|have you got)|where is (?:it|that) going)$/u;
const SAFE_ASK = /^(?:is (?:it|this|that) (?:safe|secure|legit|ok|okay)|(?:can|should) i trust (?:this|you|it)|is my money safe|are you sure (?:it'?s|its|this is) safe)$/;
const HOW_LONG_ASK = /^(?:how long (?:will|does|would) (?:it|this|that) take|when (?:will|does|would) (?:he|she|they|it|\p{L}+) (?:get|receive|have|arrive|land|go|go through|be there)(?: it| the money| there)?|is (?:it|that) instant|how (?:fast|quick) is (?:it|that))$/u;
const HOW_WORKS_ASK = /^(?:what happens (?:next|now|then|if i say yes|when i say yes|after)|how does (?:this|it|that) work|what link|why (?:do i need to|must i|do i have to) approve(?: it)?|do i (?:need|have) to do anything(?: else)?|what do i (?:do|need to do)(?: now| next)?)$/;
const FROM_ASK = /^(?:(?:send|pay|take|do) it )?(?:from|out of|using|use|with|via) ((?:my |the )?[\p{L}'&-]+(?: [\p{L}'&-]+){0,3})$/u;
const REF_ASK = /^(?:(?:can you |please |pls )?(?:add|put|use|set|make)(?: (?:a|the))? (?:reference|ref|note|message|label)(?: (?:of|as|to|saying|that says))?[: ]+|(?:the )?(?:reference|ref|note)(?: is| of| should be| should say| as| to be)?[: ]+|(?:say |put )?(?:it'?s|its|it is|this is|that'?s|thats) for )(\p{L}[\p{L}\p{N}' &-]{0,39})$/u;
const OTHER_PERSON = /^(?:(?:actually|no|nah|sorry|wait|oh|oops|not \p{L}[\p{L}'-]*)[,]?\s+)*(?:(?:send|pay|make) (?:it|that) (?:to|for|out to)|(?:send|pay) to|to|i meant?|meant)\s+((?:my )?\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*)?)(?: instead| not \p{L}+)?$/u;
const NO_DETAILS = /^(?:(?:i )?(?:don'?t|dont|do not|havent|haven'?t) (?:have|know|got)(?: (?:his|her|their|them|those|the|it|any|that))?\b.{0,30}|(?:i'?ll|ill|i will|let me|lemme|i need to|i have to|i'?ve got to|gonna|going to) (?:ask|get|find|check|grab|look|text|message)\b.{0,30}|not sure|no idea|i'?m not sure|im not sure|i'?ll send (?:it|them) (?:later|in a bit|in a min|soon))$/;
const WHAT_NEED = /^(?:(?:what|which) (?:do you need|details|info|information|numbers?)\b.{0,30}|what(?:'?s| is) (?:that|a sort code|an account number)|where (?:do i|can i|would i) (?:find|get) (?:that|them|those|it|the sort code|the account number|his details|her details|their details).{0,20})$/;
const WHY_ASK = /^(?:why(?: do you need (?:that|those|them|it|this|his details|her details|their details|all that))?|what for|what do you need (?:that|those|them) for)$/;

/** A UK IBAN typed for the details ("GB29 NWBK 6016 1331 9268 19"): its sort code and account number. */
function ukIban(raw: string): { sortCode: string; accountNumber: string } | null {
  const m = /GB\d{2}[A-Z]{4}(\d{6})(\d{8})(?!\d)/.exec(String(raw ?? '').toUpperCase().replace(/[\s-]/g, ''));
  return m ? { sortCode: m[1], accountNumber: m[2] } : null;
}

/** A UK mobile number and no bank details. */
const phoneOnly = (raw: string): boolean => /(?:\+44\s?7|\b07)\d{3}[\s-]?\d{3}[\s-]?\d{3}\b/.test(raw) && !detailPieces(raw.replace(/(?:\+44\s?7|\b07)\d{3}[\s-]?\d{3}[\s-]?\d{3}\b/g, ' ')).sortCode;

/** One answer given while the send stays open: the flow is stamped again, so the YES after it is still an answer to it. */
async function aside(flow: Flow, c: SendMoneyCtx, text: string, o?: Parameters<Say>[2], say: Say = c.say): Promise<boolean> {
  flow.asides = (flow.asides ?? 0) + 1;
  flow.at = c.now.toISOString();
  await say('question', text, o);
  return true;
}

/** The balance in a sentence, for an answer beside a send: the accounts reply when it is one line, else the total. */
export function balanceLine(state: UserState, now: Date): string | null {
  const whole = accountsReply(state, 'my accounts', { now });
  if (!whole) return null;
  if (whole.length === 1 && !whole[0].includes('\n')) return whole[0];
  const hand = moneyOnHand(state);
  return hand ? `You have ${pounds(hand.total)} across your accounts.` : null;
}

/** The question the details step is waiting on, as it would be asked now. */
function detailsQuestion(d: Draft): string {
  if (d.sortCode && !d.accountNumber) return copy.needAccount(shownSort(d.sortCode));
  if (d.accountNumber && !d.sortCode) return copy.needSort(d.accountNumber.slice(-4));
  if (!d.name) return copy.ASK_SAVE_DETAILS;
  return d.holderName || d.name.trim().split(/\s+/).length >= 2 ? copy.askNumbers(d.name) : copy.askDetails(d.name);
}

/** Words around a number typed again that are not a name ("wait wrong account number its", "sorry the sort code is"). */
const LABEL_TALK = /\b(?:wait|wrong|sorry|oops|actually|no|the|his|her|their|my|its|it'?s|it is|is|should|be|sort ?code|account|acc|acct|number|num|digits?|typo|meant|i meant?|correct|right|one|not|that|was|and|oh)\b/gi;
const NAME_FIX_LEAD = /^(?:(?:no|nope|nah|sorry|oops|wait|actually|oh)[,.!]?\s+)*(?:(?:the |his |her |their )?(?:first |last |sur)?name(?:'s| is| should be| should say)?(?: actually)?(?: spelt| spelled)?|(?:it'?s|its|it is|that'?s|thats) (?:spelt|spelled)|spelt|spelled|i meant?|meant|it should (?:be|say)|should be)\s+/i;

/**
 * A new payee's name put right at the read-back. One word ("Junaid", "the name is spelt Junaid", "Junaid not Juniad") replaces the word
 * of the name it is a near spelling of; a full name is taken only when said as one ("the name is Junaid Dikko"). Null for anything else.
 */
function nameFix(raw: string, holder: string): string | null {
  let s = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!s || s.length > 80 || /[\d?]/.test(s)) return null;
  const led = NAME_FIX_LEAD.test(s);
  s = s.replace(NAME_FIX_LEAD, '').replace(/^(?:no|nope|sorry|oops|wait|actually|oh)[,.!]?\s+/i, '').replace(/^(?:it'?s|its|it is|that'?s|thats)\s+(?=\p{L}[\p{L}'-]*$)/iu, '').replace(/,?\s+not\s+\p{L}[\p{L}' -]*$/iu, '').trim();
  if (!/^\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*){0,3}$/u.test(s)) return null;
  const typed = s.split(' ').map(titled);
  const words = holder.split(/\s+/);
  if (typed.length >= 2) return led && keyOf(typed.join(' ')) !== keyOf(holder) && typeof nameReply(typed.join(' ')) === 'string' ? typed.join(' ') : null;
  const w = typed[0].toLowerCase();
  if (w.length < 3) return null;
  // "Junaid not Juniad" when it already says Junaid: nothing to change, and never a "no" to the send (the read-back is shown again).
  if (s !== String(raw ?? '').trim().replace(/[.!]+$/, '') && words.some((x) => x.toLowerCase() === w)) return holder;
  const at = words.findIndex((x) => { const k = x.toLowerCase(); return k !== w && k.length >= 3 && Math.abs(k.length - w.length) <= 2 && editDistance(k, w) <= (Math.min(k.length, w.length) >= 5 ? 2 : 1); });
  if (at < 0) return null;
  return words.map((x, i) => (i === at ? typed[0] : x)).join(' ');
}

/** A person named instead of this send's ("actually send it to Mum"): as the strict reader writes the name, or null. */
function otherPerson(state: UserState, draft: Draft, holder: string | undefined, t: string): string | null {
  const m = OTHER_PERSON.exec(t);
  const name = m ? readSendSentence(`send £1 to ${m[1]}`)?.name ?? null : null;
  return name && !samePerson(draft, holder, name) && !looksLikeAShop(state, name) ? name : null;
}

/**
 * At the details question (or the holder's name): something said that is not the details. True when it was answered and the question is
 * still open. Never for a save-only flow's amount or a removal.
 */
async function detailsAside(state: UserState, flow: Flow, draft: Draft, raw: string, t: string, c: SendMoneyCtx): Promise<boolean> {
  if ((flow.asides ?? 0) >= ASIDES_MAX) return false;
  const name = draft.name || 'their';
  const amount = pounds(draft.amountMinor);
  const sending = draft.amountMinor > 0 && !draft.save;
  if (phoneOnly(raw)) { scrubInbox(state, raw); return aside(flow, c, copy.notAPhone(name)); }
  if (detailsLike(raw)) return false; // the details themselves (or a try at them): read as details, never as an aside
  const rest = t.replace(SIDE_LEAD, '').replace(SIDE_TAIL, '').trim();
  if (HOLD.test(t) || (!rest && SIDE_LEAD.test(`${t} `)) || NO_DETAILS.test(t)) return aside(flow, c, sending ? copy.detailsWhenReady(name, amount) : copy.whatINeed(name));
  if (WHAT_NEED.test(rest)) return aside(flow, c, copy.whatINeed(name));
  if (WHY_ASK.test(rest)) return aside(flow, c, copy.WHY_DETAILS);
  if (SAFE_ASK.test(rest)) return aside(flow, c, copy.SAFE);
  if (HOW_WORKS_ASK.test(rest)) return aside(flow, c, copy.HOW_IT_WORKS);
  if (HOW_LONG_ASK.test(rest)) return aside(flow, c, copy.HOW_LONG);
  if (!sending) return false;
  if (accountsAsk(rest) && !privateModeOn(state)) {
    const line = balanceLine(state, c.now);
    if (line) return aside(flow, c, `${line}\n${copy.stillNeedDetails(name, amount)}`);
  }
  // A new amount ("make it 25", "actually £30"): kept, and the same question asked again.
  const changed = newAmountOf(t) ?? (/^(?:make it|make that|change it to|actually) £?\d/.test(t) ? parseBareAmount(t.replace(/^(?:make it|make that|change it to|actually)\s+/, '')) : null);
  if (changed && changed !== draft.amountMinor) {
    const stop = blocked(state, c, { amountMinor: changed, currency: 'GBP' }) ?? newPayeeBlocked(state, c, changed, draft.payeeId);
    if (stop) return aside(flow, c, `${stop}\n${copy.stillNeedDetails(name, amount)}`);
    const next: Draft = { ...draft, amountMinor: changed };
    flow.sealed = seal(c, next);
    return aside(flow, c, `${copy.amountNow(pounds(changed))} ${detailsQuestion(next)}`);
  }
  const other = otherPerson(state, draft, draft.holderName, t);
  if (other) { state.flow = undefined; return sendMoneyTurn(state, `send ${amount} to ${other}`, c); }
  return false;
}

/**
 * At the read-back: a question about this payment, "hang on", the bank to pay from, a reference, or another person named. True when it
 * was answered (the read-back is still open, or was read back again with the change).
 */
async function confirmAside(state: UserState, flow: Flow, draft: Draft, raw: string, t: string, c: SendMoneyCtx): Promise<boolean> {
  if ((flow.asides ?? 0) >= ASIDES_MAX) return false;
  const shown = shownFor(state, draft, c);
  if (!shown) return false;
  const holder = holderOf(state, draft, c);
  const amount = pounds(draft.amountMinor);
  const still = (who: string): string => (laterStill(draft, c.now) ? copy.stillSend(amount) : copy.stillSendTo(amount, who));
  /** An answer, then the one line that says the YES is still wanted. The thread keeps the nickname, never the holder's name. */
  const answer = (text: string, say: Say = c.say): Promise<boolean> => {
    const full = `${text}\n${still(shown.holderName)}`;
    return aside(flow, c, full, { threadMask: { full, kept: `${text}\n${still(draft.name)}` } }, say);
  };
  const rest = t.replace(SIDE_LEAD, '').replace(SIDE_TAIL, '').trim();
  if (HOLD.test(t) || (!rest && SIDE_LEAD.test(`${t} `))) {
    const full = copy.noRush(amount, shown.holderName);
    return aside(flow, c, full, { threadMask: { full, kept: copy.noRush(amount, draft.name) } });
  }
  if (LEFT_AFTER.test(rest) && !privateModeOn(state)) {
    const hand = moneyOnHand(state);
    return answer(!hand ? copy.NO_BALANCE_YET : hand.most >= draft.amountMinor ? copy.leftAfterThis(pounds(hand.total), pounds(hand.total - draft.amountMinor)) : copy.shortForThis(pounds(hand.total)));
  }
  if (accountsAsk(rest) && !privateModeOn(state)) {
    const line = balanceLine(state, c.now);
    if (line) return answer(line);
  }
  if (WHO_IS.test(rest)) {
    const full = `${copy.payingTo(shown.holderName, shown.accountNumber.slice(-4), shown.bank, shown.sortCode ?? (draft.payeeId ? undefined : draft.sortCode))}\n${still(shown.holderName)}`;
    return aside(flow, c, full, { threadMask: { full, kept: `${copy.payingTo(draft.name, shown.accountNumber.slice(-4))}\n${still(draft.name)}` } }, c.sayPayeeDetails ?? c.say);
  }
  if (SAFE_ASK.test(rest)) return answer(copy.SAFE);
  if (HOW_LONG_ASK.test(rest)) return answer(copy.HOW_LONG);
  if (HOW_WORKS_ASK.test(rest)) return answer(copy.HOW_IT_WORKS);
  // "from my Monzo", "use my current account": the bank they pay from, read back again.
  const from = FROM_ASK.exec(rest);
  const bank = from ? fromBankOf(from[1], state) : null;
  if (bank) { const { ref: _ref, ...d } = draft; return readBack(state, { ...d, fromBank: bank }, shown, c); }
  // "add a reference: dinner", "it's for dinner": what it is for, read back again.
  const ref = REF_ASK.exec(rest);
  if (ref) { const { ref: _ref, ...d } = draft; return readBack(state, { ...d, reason: ref[1].trim() }, shown, c); }
  // "actually send it to Mum": this one ends (nothing sent) and that send starts, with the same amount.
  const other = otherPerson(state, draft, holder, t);
  if (other) { state.flow = undefined; return sendMoneyTurn(state, `send ${amount} to ${other}`, c); }
  // "tomorrow instead", "send it on Friday": the same payment to a saved person, booked for then (its own read-back follows).
  if (sendLaterOn() && draft.payeeId && !draft.payFor && /\b(?:tomorrow|tmrw|tonight|later|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next week|next month|\d ?(?:am|pm)|in \d+ (?:mins?|minutes?|hours?|days?)|on the \d)\b/.test(rest)) {
    const whenPart = rest.replace(/^(?:(?:can|could) you |please |pls )?(?:(?:send|do|make|schedule|book|pay) (?:it|that|this)(?: for)? )?/, '').replace(/\s+instead$/, '').trim();
    const sentence = `send ${amount} to ${draft.name} ${whenPart}`;
    const when = readWhen(sentence, c.now, timeZoneFor(state.profile), (r) => !!readSendAny(asSend(r), state));
    if (when && typeof when === 'object') { state.flow = undefined; return sendMoneyTurn(state, sentence, c); }
  }
  return false;
}

async function flowTurn(state: UserState, flow: Flow, raw: string, c: SendMoneyCtx): Promise<boolean> {
  const t = normaliseText(raw);
  const draft = open<Draft>(c.deps, c.userId, flow.sealed);
  if (!draft || typeof draft.name !== 'string' || !(draft.amountMinor > 0 || draft.remove || draft.save)) {
    // FAIL-SAFE: a flow that cannot be read is dropped and the message read as usual; nothing is sent.
    state.flow = undefined;
    return false;
  }
  if (detailsLike(raw)) scrubInbox(state, raw);
  // Second pass, 4 Dec 2026 (SCAM_GUARD_ENABLED=1 only): a scam's own words typed at any step of a send ("the name on the account is
  // Safe Account"): nothing more is asked or set up. A message with a scam's whole shape keeps its own reading below (the warning leads).
  if (!draft.remove && !scamPatternOf(raw) && scamPayeeNamed([raw])) {
    startScamHold(state, c.now);
    noteScamPaymentRefused();
    return cancel(state, c, SCAM_PAYEE_NAME);
  }
  switch (flow.awaiting) {
    case 'details': {
      if (CANCEL.test(t)) return cancel(state, c, draft.save ? copy.SAVE_CANCELLED : copy.CANCELLED);
      // Money talk: a UK IBAN holds the sort code and account number; a phone number is not bank details; a question is answered and
      // the details question stays open (detailsAside).
      const iban = ukIban(raw);
      if (iban) { scrubInbox(state, raw); return takeDetails(state, flow, draft, `${iban.sortCode} ${iban.accountNumber}`, c); }
      if (await detailsAside(state, flow, draft, raw, t, c)) return true;
      if (detailsLike(raw)) return takeDetails(state, flow, draft, raw, c);
      const name = nameReply(raw);
      // Fast transfer (owner, 20 Nov 2026): the full name on its own first ("Muhammad Usman") is kept, and only the numbers are asked for.
      if (typeof name === 'string') {
        scrubInbox(state, raw);
        const held: Draft = { ...draft, holderName: name };
        flow.sealed = seal(c, held);
        flow.at = c.now.toISOString();
        await c.say('question', held.sortCode ? copy.needAccount(shownSort(held.sortCode)) : held.accountNumber ? copy.needSort(held.accountNumber.slice(-4)) : copy.needNumbers(draft.name || name));
        return true;
      }
      if (name === 'one_word') return retry(state, flow, c, payeeCopy.allTogether('GB'));
      // Anything else is a fresh message, read as usual. Nothing was set up.
      state.flow = undefined;
      return false;
    }
    case 'holder': {
      if (CANCEL.test(t)) return cancel(state, c, draft.save ? copy.SAVE_CANCELLED : copy.CANCELLED);
      if (!detailsLike(raw) && (flow.asides ?? 0) < ASIDES_MAX) {
        const again = draft.name ? copy.askHolder(draft.name) : payeeCopy.FULL_NAME;
        const rest = t.replace(SIDE_LEAD, '').replace(SIDE_TAIL, '').trim();
        if (HOLD.test(t) || SAFE_ASK.test(rest) || WHY_ASK.test(rest) || NO_DETAILS.test(t)) return aside(flow, c, `${SAFE_ASK.test(rest) ? copy.SAFE : WHY_ASK.test(rest) ? copy.WHY_DETAILS : 'No problem.'} ${again}`);
        const line = accountsAsk(rest) && !privateModeOn(state) ? balanceLine(state, c.now) : null;
        if (line) return aside(flow, c, `${line}\n${again}`);
      }
      if (detailsLike(raw)) return retry(state, flow, c, payeeCopy.JUST_NAME);
      // Fast transfer: the send said again with the full name ("Send Muhammad usman £30"): that name is the one on the account.
      const again = draft.save ? null : readSendAny(raw, state);
      if (again && again.amountMinor === draft.amountMinor && samePerson(draft, undefined, again.name.split(' ')[0]) && again.name.split(' ').length >= 2) {
        return completeDetails(state, flow, { ...draft, holderName: again.name }, c);
      }
      const name = nameReply(raw);
      // Security audit (16 Nov): the holder's name typed on its own leaves the inbox like the numbers do (payeeTurn.ts does the same at
      // its own name question), so it never reaches a model, a later turn or the old-message text (PRIVACY above).
      if (name) scrubInbox(state, raw);
      if (name === 'one_word') return retry(state, flow, c, payeeCopy.FULL_NAME);
      if (!name || !draft.sortCode || !draft.accountNumber) { state.flow = undefined; return false; }
      return completeDetails(state, flow, { ...draft, holderName: name }, c);
    }
    case 'confirm': {
      if (draft.remove) return removeAnswer(state, draft, t, raw, c);
      // A saved account read back: details instead of the YES are a different account under the same name (owner, 17 Nov). A new
      // payee's read-back: details typed again are a correction of them (fast transfer).
      // Send it however you say it (2 Dec 2026): at a NEW payee's read-back, one number typed again ("wrong account number, it's
      // 12345679") changes only that number: the other and the name are kept and it is read back again. (It asked for the sort code again.)
      const one = !draft.payeeId && draft.sortCode && draft.accountNumber && draft.holderName ? piecesIn(raw) : null;
      if (one && !!one.sortCode !== !!one.accountNumber && !/\p{L}{2,} \p{L}{2,}/u.test(raw.replace(LABEL_TALK, ' '))) {
        if (one.sortCode && sortCodeProblem(one.sortCode)) return retry(state, flow, c, copy.badSortCode(one.sortCode));
        const { ref: _ref, ...keep } = draft;
        const next: Draft = { ...keep, ...(one.sortCode ? { sortCode: one.sortCode } : { accountNumber: one.accountNumber! }) };
        return readBack(state, next, { holderName: next.holderName!, accountNumber: next.accountNumber!, sortCode: next.sortCode!, bank: payeeBank({ sortCode: next.sortCode!, bankName: next.bankName }) }, c);
      }
      if (detailsLike(raw)) return takeDetails(state, flow, draft.payeeId ? anotherAccount(draft) : { ...anotherAccount(draft), another: !!draft.another }, raw, c);
      if (CANCEL.test(t)) return cancel(state, c);
      // "the name is spelt Junaid", "Junaid not Juniad", "it's Junaid Dikko": the name on a NEW payee's account put right, read back again.
      const fixed = !draft.payeeId && draft.holderName && draft.sortCode && draft.accountNumber ? nameFix(raw, draft.holderName) : null;
      if (fixed) {
        scrubInbox(state, raw);
        const { ref: _ref, ...keep } = draft;
        const next: Draft = { ...keep, holderName: fixed, name: keyOf(draft.name) === keyOf(draft.holderName!) ? fixed : draft.name };
        return readBack(state, next, { holderName: fixed, accountNumber: next.accountNumber!, sortCode: next.sortCode!, bank: payeeBank({ sortCode: next.sortCode!, bankName: next.bankName }) }, c);
      }
      // Money talk: a question about this payment, "hang on", the bank to pay from or a reference: answered, and the read-back stays open.
      if (await confirmAside(state, flow, draft, raw, t, c)) return true;
      // Merge M2 (XR4-8) / M4 (MR2a finding 1): a yes that is a question or a doubt ("yes?", "yes 🤔", "yes..") is never consent: asked once
      // for a plain YES (replyRead.ts strictYesRaw), and a second one ends it.
      // Fast transfer (owner, 20 Nov 2026): "ok", "sure", "go ahead", "yes please mate", "yes and save them", "👍", and the send said again
      // ("Send Muhammad usman £30") are all a yes. The money still moves only when they approve it in their own bank (SAFETY above).
      // A yes said with a doubt ("ok?", "yes 🤔", "sure..") is a question, as before: asked once, a second one ends it.
      const yesWords = !NOT_YES.test(t) && (YES.test(t) || NEAR_YES.test(t) || YES_SAVE.test(t) || sharedYes(t, draft.name) || politeYes(t));
      const thumbs = /^(?:👍|👌|✅|✔️?|🙏|👍🏻|👍🏼|👍🏽|👍🏾|👍🏿)+$/u.test(String(raw).trim());
      if (yesWords && !thumbs && !strictYesRaw(raw, /\p{L}/u)) return (flow.attempts ?? 0) > 0 ? cancel(state, c) : askPlainYes(state, flow, draft, c);
      const holder = holderOf(state, draft, c);
      const again = readSendAny(raw, state);
      // Production readiness (R2-6): a restated send is the YES (owner rule) only in pounds: "send $20 to Jay" at a £20 read-back is not.
      const restated = !!again && again.currency === 'GBP' && samePerson(draft, holder, again.name);
      if (yesWords || thumbs || (restated && again!.amountMinor === draft.amountMinor)) {
        state.flow = undefined; // before anything at Plaid: a second YES can never set up a second payment
        // SEND_LATER_ENABLED=1: a time still ahead is booked; nothing at Plaid until then. One gone meanwhile goes now, as usual.
        if (laterStill(draft, c.now)) return book(state, draft, c);
        return execute(state, draft, c);
      }
      // Fast transfer: "save them" at the read-back saves the payee and keeps the read-back open for the YES.
      if (SAVE_THEM.test(t)) return saveAtReadBack(state, flow, draft, c);
      // Fast transfer: a new amount ("make it £40", "no wait £15", "send Muhammad £40") is read back again, never a restart.
      const changed = restated ? again!.amountMinor : newAmountOf(t);
      if (changed !== null && changed !== draft.amountMinor) {
        const { ref: _ref, ...rest } = draft;
        const shown = shownFor(state, draft, c);
        if (!shown) return cancel(state, c, copy.COULD_NOT);
        return readBack(state, { ...rest, amountMinor: changed }, shown, c);
      }
      // Fast transfer: a send to someone else at the read-back ("send £5 to Sam", "yes send £50 to jay"): this one ends (nothing sent) and
      // that send starts at once, never passed on to be read as anything else.
      const leadRest = /^(?:yes|yeah|yea|yep|yup|yh|ok|okay|no|nope|nah)\b[\s,]*(?:(?:and|but|also|so|plus|&|\+)\s*)?/i;
      const restSend = !again && leadRest.test(t) ? readSendAny(String(raw).trim().replace(leadRest, ''), state) : null;
      if (restSend && restSend.currency === 'GBP' && samePerson(draft, holder, restSend.name) && restSend.amountMinor !== draft.amountMinor) {
        const { ref: _ref, ...rest } = draft;
        const shown = shownFor(state, draft, c);
        if (!shown) return cancel(state, c, copy.COULD_NOT);
        return readBack(state, { ...rest, amountMinor: restSend.amountMinor }, shown, c);
      }
      if (again || restSend) {
        await cancel(state, c);
        return sendMoneyTurn(state, again ? raw : String(raw).trim().replace(leadRest, ''), c);
      }
      // Live test (17 Nov): a new message at the read-back (not an answer to it) ends it, nothing sent, and is then read as usual.
      if (freshMessage(state, raw, t, c.now)) {
        await cancel(state, c);
        return false;
      }
      // Merge M2 (Part C, principle 4) / M3 (MR1a findings 1, 7, 10): a yes or no with a message of its own after it: the read-back ends
      // in its one line and only the REST is read on (handOver), never the leading yes or no.
      const lead = /^(?:yes|yeah|yea|yep|yup|yh|ok|okay|no|nope|nah)\b[\s,]*(?:(?:and|but|also|so|plus|&|\+)\s*)?(.+)$/.exec(t);
      const restRaw = lead ? String(raw).replace(/^\s*[a-z]+[\s,.!-]*(?:(?:and|but|also|so|plus|&|\+)\s*)?/i, '').trim() : '';
      if (lead && c.handOver && restRaw && restOwn(state, restRaw, lead[1], c.now)) {
        await cancel(state, c);
        c.handOver(restRaw);
        return false;
      }
      // Owner test (21 Nov 2026): "Add my pay back details" at the read-back got "OK, nothing sent." and nothing else: the request was lost.
      // A request or question of its own (restOwn, or one that starts with a request word) ends the read-back and is read as usual; the
      // read-back is kept (brain/shelf.ts), so a reply to it later picks it back up and asks it again.
      if (restOwn(state, raw, t, c.now) || (REQUEST_START.test(t) && t.split(' ').filter(Boolean).length >= 3)) {
        await cancel(state, c);
        return false;
      }
      return cancel(state, c);
    }
    case 'pick': {
      if (CANCEL.test(t)) return draft.remove ? cancel(state, c, copy.payeeKept(draft.name)) : cancel(state, c);
      if (detailsLike(raw)) return draft.remove ? retry(state, flow, c, copy.pickAgain(draft.choices?.length ?? 2)) : takeDetails(state, flow, anotherAccount(draft), raw, c);
      const ids = draft.choices ?? [];
      const saved = savedPayees(state, c);
      const options = ids.map((id) => saved.find((s) => s.id === id));
      // FAIL-SAFE: an account offered and since removed (NOT ME, a lockdown) or unreadable: the flow ends, nothing is set up.
      if (options.length < 2 || options.some((o) => !o)) return cancel(state, c, copy.COULD_NOT);
      const pick = pickFrom(t, options as Saved[]);
      if (pick === 'unclear') return retry(state, flow, c, copy.pickAgain(options.length));
      if (!pick) { state.flow = undefined; return false; } // a fresh message, read as usual; nothing was set up
      const { choices: _offered, ...rest } = draft;
      if (draft.remove) return askRemove(state, { ...rest, payeeId: pick.id }, pick.payee, c);
      return toSaved(state, { ...rest, payeeId: pick.id }, shownOf(pick.payee), c);
    }
  }
}

/** Hardening B5 (UX-7): "To send it I need a plain YES…", the amount and payee stated again; the thread keeps the nickname. */
async function askPlainYes(state: UserState, flow: Flow, draft: Draft, c: SendMoneyCtx): Promise<boolean> {
  const saved = draft.payeeId ? (state.sendPayees ?? []).find((e) => e.id === draft.payeeId) : undefined;
  const fromSaved = saved ? open<Payee>(c.deps, c.userId, saved.sealed) : null;
  const who = fromSaved?.holderName ?? draft.holderName;
  const account = fromSaved?.accountNumber ?? draft.accountNumber;
  if (!who || !account) return cancel(state, c, copy.COULD_NOT); // FAIL-SAFE: nothing readable to read back
  flow.attempts = 1;
  flow.at = c.now.toISOString();
  const amount = pounds(draft.amountMinor);
  const full = copy.plainYes(amount, who, account.slice(-4));
  await c.say('question', full, { threadMask: { full, kept: copy.plainYes(amount, draft.name, account.slice(-4)) } });
  return true;
}

/** The same name, amount and reason, for a different account the person is about to type. */
const anotherAccount = (d: Draft): Draft => ({
  name: d.name, amountMinor: d.amountMinor, ...(d.reason ? { reason: d.reason } : {}), another: true,
  ...(d.dueAt ? { dueAt: d.dueAt, ...(d.targetAt ? { targetAt: d.targetAt } : {}) } : {}),
  ...(d.fromBank ? { fromBank: d.fromBank } : {}), ...(d.save ? { save: true } : {}),
});

/** The name on the account of a draft: its saved payee's, or the one typed for a new payee. */
function holderOf(state: UserState, draft: Draft, c: SendMoneyCtx): string | undefined {
  const e = draft.payeeId ? (state.sendPayees ?? []).find((p) => p.id === draft.payeeId) : undefined;
  const p = e ? open<Payee>(c.deps, c.userId, e.sealed) : null;
  return p?.holderName ?? draft.holderName;
}

/** What a read-back of this draft shows (a saved payee's short form, a new payee's with the sort code), or null when it cannot be read. */
function shownFor(state: UserState, draft: Draft, c: SendMoneyCtx): Shown | null {
  if (draft.payeeId) {
    const e = (state.sendPayees ?? []).find((p) => p.id === draft.payeeId);
    const p = e ? open<Payee>(c.deps, c.userId, e.sealed) : null;
    return validDetails(p) ? shownOf(p) : null;
  }
  if (!draft.holderName || !draft.sortCode || !draft.accountNumber) return null;
  return { holderName: draft.holderName, accountNumber: draft.accountNumber, sortCode: draft.sortCode, bank: payeeBank({ sortCode: draft.sortCode, bankName: draft.bankName }) };
}

/** Fast transfer: a way-out word anywhere ("ok cancel", "yes wait", "sure but not now") means the text is never a yes. */
const NOT_YES = /\b(?:cancel|no|nope|nah|don'?t|dont|stop|wait|hold on|hang on|not|never|later|but)\b/;
/** Fast transfer: "yes and save them", "yes save the payee", "ok save them too": a yes (a new payee is saved at the YES anyway). */
const YES_SAVE = /^(?:yes|yeah|yea|yep|yup|yh|ok|okay|sure|go ahead)(?: please| pls)?(?: (?:and|&|\+|but|also))? (?:save|add|keep)(?: (?:it|them|him|her|this|that|the payee|payee|this payee|their details|the details|the account|as a payee|for next time|too|as well))*(?: please| pls| thanks)?$/;
/** Fast transfer: "save them", "just save the payee", "save them but don't send": saved now, the read-back stays open. */
const SAVE_THEM = /^(?:(?:just|please|pls|can you|could you|can u)\s+)?(?:save|store)(?: (?:it|them|him|her|this|that|the payee|payee|this payee|this person|their details|the details|the account|as a payee|to my payees|for next time|for later|first|for now|instead|but don'?t send(?: it)?|don'?t send(?: it)?|without sending(?: it)?|please|pls))*$|^add (?:them|him|her) (?:as a payee|to my payees)$/;


/**
 * Sort code, account number and (maybe) the holder's name, typed at the details question or, for a different account, at the read-back or
 * the "Which …?" list. A bank named beside them (not inside the holder's name) is kept to tell accounts apart. The same account as one
 * already saved under this name is that saved one (no second recipient at Plaid).
 */
async function takeDetails(state: UserState, flow: Flow, draft: Draft, raw: string, c: SendMoneyCtx): Promise<boolean> {
  // Intent push (20 Nov 2026, owner on the demo): "125423 12312332132" (a good sort code, an account number with too many digits) got
  // "That account number doesn't look right", then "12332123" got "That sort code doesn't look right": the good sort code was lost.
  // Each good piece is now kept (sealed, like the rest of the draft) and only the missing or wrong one is asked for.
  const p = parsePayee(withHeldPieces(raw, draft), 'GB', 'GBP');
  if ('refused' in p) {
    const got = piecesIn(raw);
    const sortCode = draft.sortCode ?? (got.sortCode && !sortCodeProblem(got.sortCode) ? got.sortCode : undefined);
    const accountNumber = draft.accountNumber ?? got.accountNumber;
    const gained = (!draft.sortCode && !!sortCode) || (!draft.accountNumber && !!accountNumber);
    if (gained && (!sortCode || !accountNumber)) {
      // (Fast transfer: a name typed beside the one piece is kept too.)
      const typed = looseHolder(raw);
      flow.sealed = seal(c, { ...draft, ...(sortCode ? { sortCode } : {}), ...(accountNumber ? { accountNumber } : {}), ...(typeof typed === 'string' && !draft.holderName ? { holderName: typed } : {}) });
      const wrong = /\d{5,}/.test(raw.replace(/(?<![\d-])\d{8}(?![\d-])/g, ' ').replace(/(?<![\d-])\d{2}[-. ]?\d{2}[-. ]?\d{2}(?![\d-])/g, ' ')) || /\d{2}[-. ]\d{2}/.test(raw.replace(/(?<![\d-])\d{2}[-. ]?\d{2}[-. ]?\d{2}(?![\d-])/g, ' '));
      return retry(state, flow, c, sortCode ? copy.needAccount(shownSort(sortCode), wrong) : copy.needSort(accountNumber!.slice(-4), wrong));
    }
  }
  if ('refused' in p) return retry(state, flow, c, payeeCopy.refused(p.refused === 'link_host' || p.refused === 'link_https' || p.refused === 'link_naira' ? 'unclear' : p.refused, 'GB'));
  if (p.kind !== 'gb_bank') return retry(state, flow, c, copy.notALink(draft.name || 'their'));
  if (sortCodeProblem(p.sortCode)) return retry(state, flow, c, copy.badSortCode(p.sortCode));
  // The same account as one already saved (under this name, or for a save or a new name: under any name) is that saved one.
  // (A save: under any name, so one account is never saved twice. A send: under this name, as before.)
  const already = (draft.save ? savedPayees(state, c) : draft.name ? findPayees(state, c, draft.name) : []).find((s) => sameAccount(s.payee, p));
  if (already) {
    if (draft.save) return cancel(state, c, copy.alreadySaved(already.payee.name, already.payee.accountNumber.slice(-4)));
    const { another: _another, holderName: _h, sortCode: _s, accountNumber: _a, bankName: _b, ...rest } = draft;
    return toSaved(state, { ...rest, name: already.payee.name, payeeId: already.id }, shownOf(already.payee), c);
  }
  const typedBank = bankNamedIn(p.accountName ? raw.split(p.accountName).join(' ') : raw);
  // Fast transfer (owner, 20 Nov 2026): a name typed in any case ("13426532 muhammad usman") is the name on the account; else a name
  // given earlier in this flow; else (completeDetails) the full name the send used.
  const loose = p.accountName ? '' : looseHolder(raw);
  const holderName = p.accountName || (typeof loose === 'string' ? loose : '') || draft.holderName;
  const next: Draft = { ...draft, sortCode: p.sortCode, accountNumber: p.accountNumber, ...(holderName ? { holderName } : {}), ...(typedBank ? { bankName: typedBank } : {}) };
  if (holderName && holderName !== draft.holderName && holderName !== p.accountName) scrubInbox(state, raw);
  return completeDetails(state, flow, next, c);
}

/**
 * Fast transfer: the numbers are in. The name on the account is the one typed, or the full name the send itself used ("send £30 to
 * Muhammad Usman": two words or more, so it is the account name, not a nickname); otherwise it is asked for, once. Then the read-back
 * (a send) or the payee saved (a save).
 */
async function completeDetails(state: UserState, flow: Flow, next: Draft, c: SendMoneyCtx): Promise<boolean> {
  // (A name typed all in small letters is shown as a name: "its tom baker 20-30-40 87654321" read back "Send £40 to tom baker".)
  const typedHolder = next.holderName ?? (next.name.trim().split(/\s+/).length >= 2 ? next.name : undefined);
  const holderName = typedHolder && typedHolder === typedHolder.toLowerCase() ? typedHolder.split(/\s+/).map(titled).join(' ') : typedHolder;
  if (!holderName || !next.sortCode || !next.accountNumber) {
    flow.awaiting = 'holder';
    flow.sealed = seal(c, next);
    flow.at = c.now.toISOString();
    await c.say('question', next.name ? copy.askHolder(next.name) : payeeCopy.FULL_NAME);
    return true;
  }
  const done: Draft = { ...next, holderName, name: next.name || holderName };
  if (done.save) return saveNow(state, done, c);
  return readBack(state, done, { holderName, accountNumber: done.accountNumber!, sortCode: done.sortCode!, bank: payeeBank({ sortCode: done.sortCode!, bankName: done.bankName }) }, c);
}

/** Fast transfer: a payee saved without a payment ("save Jay as a payee"). The notice and NOT ME rules of a new payee apply (B1). */
async function saveNow(state: UserState, d: Draft, c: SendMoneyCtx): Promise<boolean> {
  state.flow = undefined;
  if (passkeyOn() && lookalikeName(state, c, d.name, d.another)) return cancel(state, c, PAYEE_NAME_LOOKALIKE);
  const scam = scamStop(state, c, d); // second pass, 4 Dec 2026: nobody new is saved during the hold, and never a scam's own name
  if (scam) return cancel(state, c, scam);
  const payee: Payee = { name: d.name, holderName: d.holderName ?? '', sortCode: d.sortCode ?? '', accountNumber: d.accountNumber ?? '', ...(d.bankName ? { bankName: d.bankName } : {}) };
  if (!validDetails(payee)) return cancel(state, c, copy.COULD_NOT_SAVE);
  keepPayee(state, c, payee);
  const last4 = payee.accountNumber.slice(-4);
  const notice = `\n${copy.NOT_YOU}`;
  const full = copy.savedPayee(payee.holderName, d.name, last4, payeeBank(payee)) + notice;
  await c.say('reply', full, { threadMask: { full, kept: copy.savedPayee(d.name, d.name, last4) + notice } });
  return true;
}

/** Fast transfer: "save them" at a read-back. A new payee is saved now (Plaid hears of them at the YES); the read-back stays open. */
async function saveAtReadBack(state: UserState, flow: Flow, draft: Draft, c: SendMoneyCtx): Promise<boolean> {
  const amount = pounds(draft.amountMinor);
  flow.at = c.now.toISOString();
  if (draft.payeeId) { await c.say('question', copy.alreadySavedSend(draft.name, amount)); return true; }
  if (passkeyOn() && lookalikeName(state, c, draft.name, draft.another)) return cancel(state, c, PAYEE_NAME_LOOKALIKE);
  const scam = scamStop(state, c, draft); // second pass, 4 Dec 2026
  if (scam) return cancel(state, c, scam);
  const payee: Payee = { name: draft.name, holderName: draft.holderName ?? '', sortCode: draft.sortCode ?? '', accountNumber: draft.accountNumber ?? '', ...(draft.bankName ? { bankName: draft.bankName } : {}) };
  if (!validDetails(payee)) return cancel(state, c, copy.COULD_NOT_SAVE);
  const id = keepPayee(state, c, payee);
  const { holderName: _h, sortCode: _s, accountNumber: _a, bankName: _b, another: _o, ...rest } = draft;
  flow.sealed = seal(c, { ...rest, payeeId: id });
  const full = `${copy.savedPayee(payee.holderName, draft.name, payee.accountNumber.slice(-4), payeeBank(payee))}\n${copy.NOT_YOU}\n${copy.stillSend(amount)}`;
  await c.say('question', full, { threadMask: { full, kept: `${copy.savedPayee(draft.name, draft.name, payee.accountNumber.slice(-4))}\n${copy.NOT_YOU}\n${copy.stillSend(amount)}` } });
  return true;
}

/** "add a payee", "new payee", "save a contact": no name. */
const SAVE_ASK = /^(?:please |pls |can you |could you |can u |i want to |i wanna |i'?d like to |id like to )?(?:save|add|store|create|set up|setup|make|new)(?: a| an| new| a new| another)? (?:payee|contact|recipient|person to pay|someone to pay|beneficiary|person i pay)(?: for me)?(?: please| pls)?$/;
/** "add Jay as a payee", "save Jay's details", "save Jay Smith as someone I can pay", "add Jay to my payees". */
const SAVE_NAMED = /^(?:please |pls |can you |could you |can u )?(?:save|add|store|keep)(?: a (?:payee|contact) called)? (\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*){0,2}?)(?:'s| s)?(?: (?:bank |account |payment )?details| (?:as|to) (?:a |my |the )?(?:payees?|contacts?|recipients?|saved people|people i (?:can )?pay|someone (?:i can|to) pay|person to pay))(?: please| pls)?$/u;
/** "save them", "save the payee": with no read-back open, about the last person saved or paid. */
const SAVE_THAT = /^(?:(?:please|pls|can you|could you|can u)\s+)?(?:save|add) (?:them|him|her|the payee|that payee|this payee|this person|their details|the details|that account)(?: (?:as a payee|to my payees|for next time|please|pls))*$/;
/** How long after a payee was saved "save them" is answered as about them. */
const SAVE_THAT_MS = 60 * 60 * 1000;

/**
 * Fast transfer (owner, 20 Nov 2026: "I asked it to save the payee, it isn't"): a person to pay saved WITHOUT a payment. "add a payee"
 * asks for the name and details in one question; "add Jay as a payee" asks for Jay's; "save Jay Smith 40-47-84 31927729" saves at once.
 * Not while signing up; never the person's own details ("add my bank details" is payeeTurn's); nothing at Plaid until the first payment.
 */
async function saveCommandTurn(state: UserState, raw: string, c: SendMoneyCtx): Promise<boolean> {
  const plainRaw = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  const pieces = detailPieces(plainRaw);
  const hasPieces = !!(pieces.sortCode || pieces.accountNumber);
  const firstDigit = hasPieces ? plainRaw.search(/\d/) : -1;
  const head = normaliseText(firstDigit > 0 ? plainRaw.slice(0, firstDigit) : plainRaw).replace(/[?!.]+$/, '').trim();
  let name: string | undefined;
  if (SAVE_ASK.test(head)) name = '';
  else {
    const m = SAVE_NAMED.exec(head) ?? (hasPieces ? /^(?:please |pls |can you |could you )?(?:save|add|store)(?: (?:payee|contact))? (\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*){0,3}?)(?: as (?:a )?payee)?$/u.exec(head) : null);
    if (m) {
      const words = m[1].split(' ');
      if (words.some((w) => NOT_A_PERSON.has(w) || /^(?:my|mine|me|our|own|lunch|coffee|spend|spending|goal)$/.test(w))) return false;
      name = words.map(titled).join(' ');
    }
  }
  if (name === undefined) {
    if (!SAVE_THAT.test(head) || hasPieces) return false;
    const recent = (state.sendPayees ?? []).filter((e) => e.at && c.now.getTime() - Date.parse(e.at) < SAVE_THAT_MS).at(-1);
    const p = recent ? open<Payee>(c.deps, c.userId, recent.sealed) : null;
    if (p && validDetails(p)) { await c.say('reply', copy.alreadySaved(p.name, p.accountNumber.slice(-4))); return true; }
    name = '';
  }
  if (c.linking) return false;
  if (!canSend(state, c.deps)) { await c.say('reply', nextLinkCanPay(state.profile.phone) ? copy.NEEDS_BANK : copy.SEND_NOT_YET); return true; }
  if (hasPieces) scrubInbox(state, raw);
  const tail = hasPieces ? plainRaw.slice(plainRaw.search(/\d/)) : '';
  const typed = hasPieces ? looseHolder(tail.replace(/^.*\d/s, '')) : null;
  // A name typed with the details is the account name when the command named no one ("save 40-47-84 31927729 Jay Smith").
  const draft: Draft = { name: name || (typeof typed === 'string' ? typed : ''), amountMinor: 0, save: true };
  const holder = typeof typed === 'string' ? typed : name && name.split(' ').length >= 2 ? name : undefined;
  const scam = scamStop(state, c, { name: draft.name, ...(holder ? { holderName: holder } : {}) }, false, [raw]); // second pass, 4 Dec 2026
  if (scam) { await c.say('reply', scam); return true; }
  return startWith(state, draft, [], hasPieces ? { ...pieces, ...(holder ? { holderName: holder } : {}) } : undefined, c);
}

/** A UK sort code (6 digits, with or without dashes or spaces) and an 8-digit account number in a message, each only when plain. */
function piecesIn(raw: string): { sortCode?: string; accountNumber?: string } {
  const t = String(raw ?? '');
  const accounts = t.match(/(?<![\d-])\d{8}(?![\d-])/g) ?? [];
  const sorts = [...t.replace(/(?<![\d-])\d{8}(?![\d-])/g, ' ').matchAll(/(?<![\d-])(\d{2})[-. ]?(\d{2})[-. ]?(\d{2})(?![\d-])/g)].map((m) => `${m[1]}${m[2]}${m[3]}`);
  return { ...(sorts.length === 1 ? { sortCode: sorts[0] } : {}), ...(accounts.length === 1 ? { accountNumber: accounts[0] } : {}) };
}

/** The message with the pieces already given put back in front of it, when it does not give them again. */
function withHeldPieces(raw: string, draft: Draft): string {
  const got = piecesIn(raw);
  const front = [!got.sortCode && draft.sortCode ? draft.sortCode : '', !got.accountNumber && draft.accountNumber ? draft.accountNumber : ''].filter(Boolean).join(' ');
  return front ? `${front} ${raw}` : raw;
}

const shownSort = (six: string): string => `${six.slice(0, 2)}-${six.slice(2, 4)}-${six.slice(4, 6)}`;

/** What a read-back shows of a saved account. */
const shownOf = (p: Payee): Shown => ({ holderName: p.holderName, accountNumber: p.accountNumber, bank: payeeBank(p) });

const ORDINALS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9 };

/**
 * The account a reply to "Which …?" picks: its number ("2", "number 2", "the 2nd", "second"), "last", its last four digits, or its bank
 * ("monzo", "the monzo one") when only one offered account is at that bank. 'unclear': it reads as a pick but not of exactly one (a
 * number off the list, two Monzo accounts); null: not a pick at all (read as usual).
 */
function pickFrom(t: string, options: Saved[]): Saved | 'unclear' | null {
  const s = t.trim().replace(/^(?:it'?s |its |the |number |no |option )+/, '').replace(/(?: one| account| please| pls| thanks)+$/, '').trim();
  const n = /^([1-9])(?:st|nd|rd|th)?$/.exec(s)?.[1];
  const index = n ? Number(n) : s === 'last' ? options.length : ORDINALS[s];
  if (index) return options[index - 1] ?? 'unclear';
  const last4 = /^(?:ending (?:in )?)?(\d{4})$/.exec(s)?.[1];
  if (last4) {
    const hit = options.filter((o) => o.payee.accountNumber.endsWith(last4));
    return hit.length === 1 ? hit[0] : 'unclear';
  }
  if (s.split(/\s+/).length > 3) return null;
  const banks = options.map((o) => payeeBank(o.payee)?.toLowerCase());
  const named = [...new Set(banks.filter((b): b is string => !!b && new RegExp(`(?<![\\p{L}])${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(s)))];
  if (named.length !== 1) return named.length > 1 ? 'unclear' : null;
  const hit = options.filter((_, i) => banks[i] === named[0]);
  return hit.length === 1 ? hit[0] : 'unclear';
}

/** "Which Muhammad Usman?": the saved accounts under the name, numbered, waiting at 'pick'. The thread keeps the list without the banks. */
async function askWhich(state: UserState, draft: Draft, saved: Saved[], c: SendMoneyCtx): Promise<boolean> {
  state.flow = { type: 'send_money', awaiting: 'pick', sealed: seal(c, { ...draft, choices: saved.map((s) => s.id) }), at: c.now.toISOString() };
  const lines = saved.map((s) => ({ last4: s.payee.accountNumber.slice(-4), bank: payeeBank(s.payee) }));
  const o = { removing: !!draft.remove };
  const full = copy.whichAccount(draft.name, lines, o);
  await c.say('question', full, { threadMask: { full, kept: copy.whichAccount(draft.name, lines.map(({ last4 }) => ({ last4 })), o) } });
  return true;
}

/**
 * Hardening B2 (DAT-2): "remove Jay" and the like. A saved name: one account is asked about at once, several get "Which Jay?" first. No
 * saved name: with a payee word ("delete payee Jay") one line says so; without one (just "forget Jay") it is not ours and is read as usual.
 * Nothing at Plaid: the payee's recipient stays there (no removal call exists in bank/plaidPayments.ts), unused.
 */
async function removeTurn(state: UserState, raw: string, c: SendMoneyCtx): Promise<boolean> {
  const m = REMOVE_PAYEE.exec(normaliseText(raw).replace(/[.!]+$/, '').trim());
  if (!m) return false;
  const name = m[2].split(' ').map(titled).join(' ');
  if (name.split(' ').some((w) => NOT_A_PERSON.has(w.toLowerCase()))) return false;
  const saved = findPayees(state, c, name);
  if (saved.length === 0) {
    if (!m[1] && !m[3]) return false;
    await c.say('reply', copy.noSuchPayee(name));
    return true;
  }
  const draft: Draft = { name: saved[0].payee.name, amountMinor: 0, remove: true };
  if (saved.length > 1) return askWhich(state, draft, saved, c);
  return askRemove(state, { ...draft, payeeId: saved[0].id }, saved[0].payee, c);
}

/** "Remove Jay Smith (account ending 7729) from the people you can pay? Reply YES." The thread keeps the nickname, never the holder's name. */
async function askRemove(state: UserState, draft: Draft, payee: Payee, c: SendMoneyCtx): Promise<boolean> {
  state.flow = { type: 'send_money', awaiting: 'confirm', sealed: seal(c, draft), at: c.now.toISOString() };
  const last4 = payee.accountNumber.slice(-4);
  const full = copy.removeAsk(payee.holderName, last4, payeeBank(payee));
  await c.say('question', full, { threadMask: { full, kept: copy.removeAsk(draft.name, last4) } });
  return true;
}

/** The answer to the removal question: a bare YES removes, a no keeps (and says so), anything else is read as usual. */
async function removeAnswer(state: UserState, draft: Draft, t: string, raw: string, c: SendMoneyCtx): Promise<boolean> {
  if (CANCEL.test(t)) return cancel(state, c, copy.payeeKept(draft.name));
  if (!YES.test(t) || !strictYesRaw(raw, YES)) { state.flow = undefined; return false; }
  state.flow = undefined;
  const entry = (state.sendPayees ?? []).find((e) => e.id === draft.payeeId);
  const payee = entry ? open<Payee>(c.deps, c.userId, entry.sealed) : null;
  if (!entry || !validDetails(payee)) return cancel(state, c, copy.payeeKept(draft.name)); // already gone or unreadable: nothing changed
  state.sendPayees = (state.sendPayees ?? []).filter((e) => e.id !== entry.id);
  if (state.sendPayees.length === 0) delete state.sendPayees;
  // Production readiness (R2-4): payments booked to this account are cancelled with it (by its saved id, or the same details typed in).
  const booked = cancelBookings(c.deps, state, (_b, d) => !!d && (d.payeeId === entry.id
    || (!!d.sortCode && !!d.accountNumber && sameAccount(payee, { sortCode: d.sortCode, accountNumber: d.accountNumber }))));
  await c.say('reply', copy.payeeRemoved(draft.name, payee.accountNumber.slice(-4)) + (booked > 0 ? `\n${copy.bookingsCancelled(booked)}` : ''));
  return true;
}

/** "my payees": every saved account, by name, one line each. A locked topic in private mode. The thread keeps it without the banks. */
async function listPayees(state: UserState, c: SendMoneyCtx): Promise<void> {
  const people = savedPayees(state, c)
    .map((s) => ({ name: s.payee.name, account: { last4: s.payee.accountNumber.slice(-4), bank: payeeBank(s.payee) } }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const full = copy.payeeList(people);
  await (c.sayPayeeDetails ?? c.say)('reply', full, { threadMask: { full, kept: copy.payeeList(people.map((p) => ({ name: p.name, account: { last4: p.account.last4 } }))) } });
}

/**
 * Owner request (2 Dec 2026, SEND_QUICK_ENABLED=1): "when I select, create the payment link, don't ask again if I am sure". A send that
 * has come down to ONE saved account (the only one under the name, the one picked from "Which …?", or details typed that are a saved
 * account) is set up at once: no read-back, no YES. The approval link names the person on the account, the bank and the last four digits
 * (setUp), and the bank's own approval stays the consent (SAFETY above), so a wrong pick is seen and simply not approved. Every limit is
 * checked as at a YES (execute). Kept with their read-back: someone new (typed details are only checked there), a name matched by a typo
 * alone, and "Pay with Stash" (startLinkedSend). A time still ahead is booked at once, the booking line naming the account the same way.
 */
async function toSaved(state: UserState, read: Draft, shown: Shown, c: SendMoneyCtx, o: { otherAccount?: boolean } = {}): Promise<boolean> {
  if (!sendQuickOn() || c.carried || !read.payeeId || read.unsure || read.payFor || read.save || read.remove) {
    const { unsure: _unsure, ...rest } = read;
    return readBack(state, rest, shown, c, o);
  }
  const capped = newPayeeBlocked(state, c, read.amountMinor, read.payeeId);
  if (capped) return cancel(state, c, capped);
  // One request, one reference (hardening B7), as a read-back would have made.
  const draft: Draft = { ...read, quick: true, ref: reference() };
  state.flow = undefined; // before anything at Plaid, as at a YES
  if (laterStill(draft, c.now)) return book(state, draft, c, shown);
  return execute(state, draft, c);
}

/** `sortCode`: only for a NEW payee (hardening B3): its read-back shows it and says the name is unchecked. Never in the thread. */
type Shown = { holderName: string; accountNumber: string; bank?: string; sortCode?: string };

/**
 * The read-back: the holder's name (and the bank, when sure) to the person, the nickname without the bank in the thread (never the
 * holder's name where a model may read it). `otherAccount`: a saved account used without a choice, so the line says how to pay another.
 */
async function readBack(state: UserState, read: Draft, shown: Shown, c: SendMoneyCtx, o: { otherAccount?: boolean } = {}): Promise<boolean> {
  // Hardening B4: a payee saved under 24 hours ago (or a new one) over the new-payee cap is never read back.
  const capped = newPayeeBlocked(state, c, read.amountMinor, read.payeeId);
  if (capped) return cancel(state, c, capped);
  // Hardening B7 (OPS-11): each read-back is one request, with its own reference: a YES to it can set up at most one payment.
  const draft: Draft = { ...read, ref: reference() };
  state.flow = { type: 'send_money', awaiting: 'confirm', sealed: seal(c, draft), at: c.now.toISOString() };
  const base = {
    amount: pounds(draft.amountMinor), last4: shown.accountNumber.slice(-4), ...(draft.reason ? { reason: draft.reason } : {}),
    ...(o.otherAccount ? { otherAccount: true } : {}), ...laterWords(state, draft, c.now), ...(draft.fromBank ? { from: draft.fromBank } : {}),
    ...(draft.payFor ? { fromPage: draft.name } : {}),
  };
  // Money talk (1 Dec 2026): more than any one of their accounts holds, as the bank last said: a heads-up, to the person only (the
  // thread never keeps a balance). Not in private mode (a balance is a locked topic), and never a refusal: the bank decides.
  const hand = balanceOn() && !privateModeOn(state) && !laterStill(draft, c.now) ? moneyOnHand(state) : null;
  const short = hand && hand.most < draft.amountMinor ? `\n${copy.shortfall(pounds(hand.total), hand.accounts)}` : '';
  const full = copy.readBack({ ...base, who: shown.holderName, ...(shown.bank ? { bank: shown.bank } : {}), ...(shown.sortCode ? { sortCode: shown.sortCode } : {}) }) + short;
  await c.say('question', full, { threadMask: { full, kept: copy.readBack({ ...base, who: draft.name }) } });
  return true;
}

/** A Stash reference for the bank statement: 'STASH' and 8 letters or digits (Plaid allows 18; never the 4-character split shape). */
function reference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `STASH${[...randomBytes(8)].map((b) => alphabet[b % alphabet.length]).join('')}`;
}

/**
 * Hardening B7: Plaid plainly refused (its own error code, an HTTP 4xx, or our guard before any call), so nothing was made. No answer, a
 * timeout or a 5xx is NOT a clear refusal: the payment may exist at Plaid.
 */
function clearRefusal(err: unknown): boolean {
  if (!(err instanceof PaymentError)) return false;
  if (err.code === 'NO_ANSWER' || err.code === 'EMPTY_ANSWER' || /^HTTP_(?:5|408|429)/.test(err.code)) return false;
  return /^HTTP_4/.test(err.code) || /^[A-Z_]{1,64}(?::[a-z_.]+)?$/.test(err.code);
}

function logFailure(c: SendMoneyCtx, step: string, err: unknown): void {
  const code = err instanceof PaymentError ? err.code : errorName(err);
  c.deps.log?.(`send money ${maskUserId(c.userId)}: ${step} ${code.slice(0, 64)}`);
}

async function execute(state: UserState, draft: Draft, c: SendMoneyCtx): Promise<boolean> {
  // Hardening B7 (OPS-11): this request was already tried (a turn that failed after it put the read-back back): never a second payment.
  if (draft.ref && (state.sends ?? []).some((s) => s.requestRef === draft.ref)) return cancel(state, c, copy.alreadyTried(pounds(draft.amountMinor), draft.name));
  // Checked again at the yes (another send may have gone through since the read-back).
  const stop = blocked(state, c, { amountMinor: draft.amountMinor, currency: 'GBP' });
  if (stop) return cancel(state, c, stop);
  const saved = draft.payeeId ? (state.sendPayees ?? []).find((e) => e.id === draft.payeeId) : undefined;
  const fromSaved = saved ? open<Payee>(c.deps, c.userId, saved.sealed) : null;
  const payee: Partial<Payee> = fromSaved ?? { name: draft.name, holderName: draft.holderName, sortCode: draft.sortCode, accountNumber: draft.accountNumber, ...(draft.bankName ? { bankName: draft.bankName } : {}) };
  if (!validDetails(payee)) return cancel(state, c, copy.COULD_NOT);
  // Checked again at the YES for a new payee (PASSKEY_ENABLED=1): a lookalike may have been saved since the read-back. Nothing is set up.
  if (!fromSaved && passkeyOn() && lookalikeName(state, c, draft.name, draft.another)) return cancel(state, c, PAYEE_NAME_LOOKALIKE);
  // Second pass, 4 Dec 2026 (SCAM_GUARD_ENABLED=1 only): the last check before anything exists at Plaid. A scam's own name on the payee,
  // the account or the reason is never paid (a saved one included); the hold itself is in newPayeeBlocked just below.
  const scam = scamStop(state, c, { name: payee.name, holderName: payee.holderName, reason: draft.reason }, true);
  if (scam) return cancel(state, c, scam);
  const capped = newPayeeBlocked(state, c, draft.amountMinor, fromSaved ? draft.payeeId : undefined);
  if (capped) return cancel(state, c, capped);

  // Counted against the day's limit from here until the record is written (or nothing was set up): see settingUp.
  const slot = settingUp.get(c.userId) ?? { n: 0, minor: 0, byPayee: new Map<string, number>() };
  const payeeKey = fromSaved ? draft.payeeId : undefined;
  slot.n += 1;
  slot.minor += draft.amountMinor;
  if (payeeKey) slot.byPayee.set(payeeKey, (slot.byPayee.get(payeeKey) ?? 0) + draft.amountMinor);
  settingUp.set(c.userId, slot);
  let reserved = true;
  const unreserve = (): void => {
    if (!reserved) return;
    reserved = false;
    slot.n -= 1;
    slot.minor -= draft.amountMinor;
    if (payeeKey) { const left = (slot.byPayee.get(payeeKey) ?? 0) - draft.amountMinor; if (left > 0) slot.byPayee.set(payeeKey, left); else slot.byPayee.delete(payeeKey); }
    if (slot.n <= 0) settingUp.delete(c.userId);
  };
  try {
    return await setUp(state, draft, payee, saved?.id, c, unreserve);
  } finally {
    unreserve();
  }
}

async function setUp(state: UserState, draft: Draft, payee: Payee, savedId: string | undefined, c: SendMoneyCtx, unreserve: () => void): Promise<boolean> {
  const api = createPlaidPayments(plaidConfig(process.env)!, c.deps.payments?.fetch ?? fetch);
  let recipientId = payee.recipientId;
  let payeeId = savedId;
  // A NEW payee saved here is named, as the last line of the reply that goes out next (the approval link, or "couldn't set up"), never
  // a message of its own. Hardening B1 (DAT-1, DAT-7): always, whatever PASSKEY_ENABLED is.
  let notice = '';
  try {
    if (!recipientId) {
      recipientId = await api.createRecipient({ name: payee.holderName, sortCode: payee.sortCode, accountNumber: payee.accountNumber });
      payeeId = keepPayee(state, c, { ...payee, recipientId }, savedId); // saved only after the YES, and only once Plaid knows them
      if (!savedId) notice = `\n${copy.newPayeeNotice(draft.name)}`;
    }
  } catch (err) {
    logFailure(c, 'recipient', err);
    return cancel(state, c, copy.COULD_NOT);
  }
  let record: SendRecord | undefined;
  let step = 'user';
  try {
    step = 'user';
    const plaidUserId = await api.user({ userId: c.userId, givenName: (state.profile.name ?? '').split(/\s+/)[0] ?? '', familyName: (state.profile.name ?? '').trim().split(/\s+/).slice(1).join(' '), phone: state.profile.phone });
    step = 'payment';
    // Hardening B7 (OPS-11): Plaid's /payment_initiation/payment/create takes no idempotency key (bank/plaidPayments.ts), so the request
    // is recorded, under its stable reference, and SAVED before Plaid is asked: whatever happens next (an answer lost on the way back, a
    // turn that fails and puts the read-back back, a restart), a second create for this request is refused (execute) and the record
    // counts toward the limits.
    const requestRef = draft.ref ?? reference();
    record = { id: randomUUID(), paymentId: '', amountMinor: draft.amountMinor, day: dayOf(state, c.now), at: c.now.toISOString(), status: 'creating', requestRef, ...(payeeId ? { payeeId } : {}), ...(draft.payFor ? { payFor: draft.payFor } : {}) };
    state.sends = [...(state.sends ?? []), record].slice(-SENDS_KEPT);
    unreserve(); // the record counts from here
    if (c.deps.store.get(c.userId) === state) c.deps.store.put(state);
    try {
      // "Pay with Stash": the bank statement shows the page's own reference, so the person who asked can find it.
      record.paymentId = await api.createPayment({ recipientId, reference: draft.payRef ?? requestRef, amountMinor: draft.amountMinor, plaidUserId });
    } catch (err) {
      // A clear refusal from Plaid made nothing; no answer (a timeout, a dropped connection, a 5xx) may have made one. Either way no link
      // was made, so nothing can move: the person is told nothing was sent, and an unsure one stays 'unknown' (counted, never re-tried).
      record.status = clearRefusal(err) ? 'not_sent' : 'unknown';
      throw err;
    }
    record.status = 'pending';
    step = 'link';
    const paymentId = record.paymentId;
    const url = await api.approvalLink({ paymentId, plaidUserId, completionUrl: `${(c.deps.baseUrl ?? 'http://localhost:4400').replace(/\/+$/, '')}/send/back` });
    const amount = pounds(draft.amountMinor);
    // SEND_QUICK_ENABLED=1 (toSaved): no read-back came first, so the link is where the person sees who it pays (the name on the
    // account, bank, last four) and, as the read-back would have said, when it is more than their accounts hold. To the person only.
    const last4 = payee.accountNumber.slice(-4);
    const quick = draft.quick ? { ...(draft.reason ? { reason: draft.reason } : {}) } : null;
    const hand = quick && balanceOn() && !privateModeOn(state) ? moneyOnHand(state) : null;
    const short = hand && hand.most < draft.amountMinor ? `\n${copy.shortfall(pounds(hand.total), hand.accounts)}` : '';
    const full = (quick ? copy.approve(amount, payee.holderName, url, draft.fromBank, { ...quick, account: copy.accountWords(last4, payeeBank(payee)) }) + short : copy.approve(amount, draft.name, url, draft.fromBank)) + notice;
    const kept = (quick ? copy.approve(amount, draft.name, copy.LINK_STAND_IN, draft.fromBank, { ...quick, account: copy.accountWords(last4) }) : copy.approve(amount, draft.name, copy.LINK_STAND_IN, draft.fromBank)) + notice;
    // Production readiness (R2-9): from here the link exists and may reach the person even if the send then fails (a timeout after the
    // provider took it), so a failure below never says "Nothing was sent" and the payment stays pending under its status check.
    step = 'send';
    await c.say('reply', full, { threadMask: { full, kept } });
  } catch (err) {
    logFailure(c, step, err);
    if (record && step === 'link') record.status = 'not_sent'; // never approved: without the link nothing can move
    if (step !== 'send' || !record) return cancel(state, c, copy.COULD_NOT + notice);
    state.flow = undefined;
  }
  const work = watchPayment(c.deps, c.userId, record.id, record.paymentId, { name: draft.name, amountMinor: draft.amountMinor }, api)
    .catch((err) => c.deps.log?.(`send money check failed (${errorName(err)})`));
  c.deps.payments?.onBackground?.(work);
  return true;
}

// ---------------------------------------------------------------------------
// Money talk (owner, 1 Dec 2026): what people say AFTER the link ("did it go through?", "the link doesn't work")
// ---------------------------------------------------------------------------
//
// Before: every one of these got "I'm not sure what you mean" or a menu about the week. Each is now answered from the payment's own
// record (state.sends), and a payment still waiting is checked with the bank at that moment. SAFE DIRECTION: reads only, plus one thing:
// a fresh approval link for the SAME payment still waiting (never a second payment). Whole text only; with no recent payment (or no
// saved person of that name) nothing here answers and the text is read as before.

const TALK_NAME = String.raw`((?:my )?\p{L}[\p{L}'-]*(?: \p{L}[\p{L}'-]*)?)`;
const STATUS_ASK = new RegExp(String.raw`^(?:(?:did|has|have|is|was) (?:it|that|this|the payment|the money|the transfer|my payment|my transfer)(?: to ${TALK_NAME})? (?:go|gone|went|go through|gone through|going through|sent|send|been sent|arrived?|land(?:ed)?|done|work(?:ed)?|there)(?: through| yet| ok| okay)*|(?:has|did|have) ${TALK_NAME} (?:got|get|gotten|received?|had) (?:it|the money|that|the payment|my payment)(?: yet)?|is (?:it|that) (?:sent|done|through|paid)(?: yet)?|where(?:'?s| is) (?:the|my) (?:payment|money|transfer)|what happened (?:to|with) (?:the|my|that) (?:payment|transfer|money)|any update(?: on (?:the|my|that) (?:payment|transfer))?|payment status|status of (?:the|my) payment)$`, 'u');
const STATUS_AMOUNT = new RegExp(String.raw`^(?:did|has|have|is) (?:the|my|that) (£?\d[\d,]*(?:\.\d{1,2})?)(?: quid| pounds?)?(?: payment| transfer)?(?: to ${TALK_NAME})? (?:go|gone|went|go through|gone through|going through|sent|been sent|arrived?|land(?:ed)?)(?: through| yet| ok| okay)*$`, 'u');
const APPROVED_SAID = /^(?:(?:i'?ve|ive|i have|i|just) (?:just )?(?:approved|done|did|authori[sz]ed|confirmed)(?: it| that| the payment)?|approved(?: it)?|done|done it|all done|its done|it'?s done|thats done|that'?s done)$/;
const LINK_TROUBLE = /^(?:(?:the |that |your |this )?link (?:doesn'?t|doesnt|does not|isn'?t|isnt|is not|wont|won'?t|didn'?t|didnt)(?: seem to)? (?:work|working|open|opening|load|loading)|(?:the |that |this )?link(?:'?s| is| has)? (?:expired|broken|dead|not working|gone|timed out|run out)|(?:i )?(?:can'?t|cant|cannot|couldn'?t|couldnt) (?:open|find|see|use|tap|click)(?: on)? (?:the|that) link|(?:send|give|text)(?: me)? (?:the|that|a|another|a new|a fresh) link(?: again)?|resend(?: (?:the|that) link| it)?|(?:new|another|fresh) link|(?:i )?lost the link|where(?:'?s| is) the link|link again|it (?:timed out|expired))$/;
const GET_BACK = /^(?:(?:can|could) (?:i|you|u) |how (?:do|can) i |i (?:want|need) to )?(?:get (?:it|that|the money|my money) back|reverse (?:it|that|the payment)|refund (?:it|that|me)|take (?:it|that) back|recall (?:it|that|the payment))$/;
const SENT_TO_ASK = new RegExp(String.raw`^(?:how much (?:have i|did i|ive|i'?ve) (?:sent|paid|given|transferred)(?: to)? ${TALK_NAME}(?: so far| in total| altogether| recently| lately)?|what (?:have i|did i|ive|i'?ve) (?:sent|send|paid|pay)(?: to)? ${TALK_NAME}|when did i last (?:pay|send(?: money to)?|transfer(?: money)? to) ${TALK_NAME}|when was the last time i (?:paid|sent money to|sent) ${TALK_NAME}|(?:my )?payments to ${TALK_NAME})$`, 'u');
const DETAILS_ASK = new RegExp(String.raw`^(?:(?:what are|whats|what's|what is|show me|show|give me|tell me|can i see|see|check) )?${TALK_NAME}(?:'s|s)? (?:bank |account |payment |saved )?(?:details|account number|sort code|account|bank)$|^what (?:details|account|bank)(?: details)? do you have (?:for|on) ${TALK_NAME}$`, 'u');

/** How long after it was set up a payment is "it" in "did it go through?"; longer when the person is named ("has Jay got it?"). */
const TALK_ABOUT_MS = 6 * 60 * 60 * 1000;
const TALK_ABOUT_NAMED_MS = 48 * 60 * 60 * 1000;

/** The newest payment set up lately: for the person named (a saved one), or the newest of all. */
function recentSend(state: UserState, c: SendMoneyCtx, name?: string, amountMinor?: Pence): SendRecord | null {
  const ids = name ? new Set(matchPayees(state, c, name.replace(/^my\s+/i, '')).map((m) => m.id)) : null;
  if (ids && ids.size === 0) return null;
  const within = ids ? TALK_ABOUT_NAMED_MS : TALK_ABOUT_MS;
  const recs = (state.sends ?? []).filter((r) => r.status !== 'creating' && c.now.getTime() - Date.parse(r.at) < within && (!ids || (!!r.payeeId && ids.has(r.payeeId))));
  // (Conversation memory: "did the £20 to Jay go through" is the newest payment of that amount, never a newer one of another amount.)
  if (amountMinor !== undefined) return recs.filter((r) => r.amountMinor === amountMinor).at(-1) ?? null;
  return recs.at(-1) ?? null;
}

/** The bank's own answer for a payment still pending, asked now (one call). 'waiting' when it does not say, or cannot be asked. */
async function askBankNow(c: SendMoneyCtx, rec: SendRecord): Promise<PaymentOutcome> {
  const cfg = plaidConfig(process.env);
  if (!cfg || !rec.paymentId) return 'waiting';
  try {
    return paymentOutcome(await createPlaidPayments(cfg, c.deps.payments?.fetch ?? fetch).paymentStatus(rec.paymentId));
  } catch (err) {
    logFailure(c, 'status', err);
    return 'waiting';
  }
}

/** A payment's status in one line; a pending one is asked about at the bank first, and settled here when the bank has a final answer. */
async function statusLine(state: UserState, rec: SendRecord, c: SendMoneyCtx, approvedSaid = false): Promise<string> {
  const name = payeeNameOf(c.deps, state, rec);
  const amount = pounds(rec.amountMinor);
  if (rec.status === 'pending') {
    const outcome = await askBankNow(c, rec);
    if (outcome === 'sent' || outcome === 'not_sent') {
      rec.status = outcome;
      const told = await pagePaid(c.deps, state, rec.id, outcome);
      return `${outcome === 'sent' ? copy.statusSent(amount, name) : copy.statusNotSent(amount, name)}${told ? ` ${copy.pageMarked(told)}` : ''}`;
    }
    if (outcome === 'initiated') return copy.statusAccepted(amount, name);
    return approvedSaid ? copy.approvedChecking(amount, name) : copy.statusPending(amount, name);
  }
  if (rec.status === 'sent') return copy.statusSent(amount, name);
  if (rec.status === 'initiated') return copy.statusAccepted(amount, name);
  if (rec.status === 'not_sent') return copy.statusNotSent(amount, name);
  return copy.statusUnknown(amount, name);
}

/** True when the message was about a payment already set up, or a saved person's details or history, and was answered. */
async function sendTalkTurn(state: UserState, raw: string, c: SendMoneyCtx): Promise<boolean> {
  const t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  if (!t || t.length > 90) return false;
  // SEND_QUICK_ENABLED=1: a "yes" out of habit straight after a link that came with no read-back: there is nothing to confirm here.
  if (sendQuickOn() && YES.test(t) && /^Tap to approve /.test(state.outbox.at(-1)?.text ?? '') && recentSend(state, c)?.status === 'pending') {
    await c.say('reply', copy.JUST_TAP);
    return true;
  }
  // Conversation memory (2 Dec 2026): the payment named by its amount ("did the £20 to jay go through", "has the 20 gone through").
  const byAmount = STATUS_AMOUNT.exec(t);
  if (byAmount) {
    const minor = parseBareAmount(byAmount[1]);
    const rec = minor ? recentSend(state, c, byAmount[2], minor) : null;
    if (!rec) return false;
    await c.say('reply', await statusLine(state, rec, c));
    return true;
  }
  const status = STATUS_ASK.exec(t);
  if (status) {
    const named = status[1] ?? status[2];
    const rec = recentSend(state, c, named);
    if (!rec) return false;
    await c.say('reply', await statusLine(state, rec, c));
    return true;
  }
  if (APPROVED_SAID.test(t)) {
    const rec = recentSend(state, c);
    // Only while one is waiting, or settled moments ago: "done" an hour later is about something else.
    if (!rec || !(rec.status === 'pending' || c.now.getTime() - Date.parse(rec.at) < POLL_WINDOW_MS)) return false;
    await c.say('reply', await statusLine(state, rec, c, true));
    return true;
  }
  if (LINK_TROUBLE.test(t)) {
    const rec = recentSend(state, c);
    if (!rec) return false;
    // (Already gone: the link has done its job; say so.)
    const name = payeeNameOf(c.deps, state, rec);
    const amount = pounds(rec.amountMinor);
    if (rec.status === 'sent' || rec.status === 'initiated') { await c.say('reply', copy.linkNotNeeded(amount, name)); return true; }
    const cfg = plaidConfig(process.env);
    if (rec.status === 'pending' && rec.paymentId && cfg && (await askBankNow(c, rec)) === 'waiting') {
      try {
        const api = createPlaidPayments(cfg, c.deps.payments?.fetch ?? fetch);
        const plaidUserId = await api.user({ userId: c.userId, givenName: (state.profile.name ?? '').split(/\s+/)[0] ?? '', familyName: (state.profile.name ?? '').trim().split(/\s+/).slice(1).join(' '), phone: state.profile.phone });
        const url = await api.approvalLink({ paymentId: rec.paymentId, plaidUserId, completionUrl: `${(c.deps.baseUrl ?? 'http://localhost:4400').replace(/\/+$/, '')}/send/back` });
        const full = copy.freshLink(amount, name, url);
        await c.say('reply', full, { threadMask: { full, kept: copy.freshLink(amount, name, copy.LINK_STAND_IN) } });
        return true;
      } catch (err) {
        logFailure(c, 'fresh link', err);
      }
    }
    if (rec.status === 'pending') { await c.say('reply', await statusLine(state, rec, c)); return true; }
    await c.say('reply', rec.status === 'not_sent' || rec.status === 'unknown' ? copy.linkGone(amount, name) : await statusLine(state, rec, c));
    return true;
  }
  if (GET_BACK.test(t)) {
    const rec = recentSend(state, c);
    if (!rec) return false;
    await c.say('reply', rec.status === 'sent' || rec.status === 'initiated' ? copy.alreadyGone(pounds(rec.amountMinor)) : rec.status === 'pending' ? copy.PENDING_NOTHING_MOVES : await statusLine(state, rec, c));
    return true;
  }
  const sentTo = SENT_TO_ASK.exec(t);
  if (sentTo) {
    const typed = sentTo.slice(1).find(Boolean)!;
    const found = matchPayees(state, c, typed.replace(/^my\s+/i, ''));
    if (found.length === 0) return false;
    const ids = new Set(found.map((f) => f.id));
    const recs = (state.sends ?? []).filter((r) => !!r.payeeId && ids.has(r.payeeId) && (r.status === 'sent' || r.status === 'initiated'));
    // Nothing through Stash: the bank feed may still show a payment to them, so that answer (brain/openChat.ts) is left to give it.
    if (recs.length === 0) return false;
    // Live retest, 3 Dec 2026: "how much have I sent Muhammad Usman" got "Through me you've sent Muhammad £30" and left out what the
    // bank shows. A payment sent through Stash leaves their bank too, so when the bank's payments hold this person, that fuller answer
    // (every payment to them, whichever way it was sent) is the one given (brain/openChat.ts personPaymentsReply).
    if (personInRecords(state, typed.replace(/^my\s+/i, ''))) return false;
    const tz = timeZoneFor(state.profile);
    const shownRecs = recs.slice(-5).reverse();
    const lines = shownRecs.map((r) => `${pounds(r.amountMinor)} ${r.day === toLocalIsoDay(c.now, tz) ? 'today' : `on ${formatDayShort(r.day)}`}`);
    const total = pounds(shownRecs.reduce((sum, r) => sum + r.amountMinor, 0));
    await (c.sayPayeeDetails ?? c.say)('reply', copy.sentTo(found[0].payee.name, total, lines, recs.length - shownRecs.length));
    return true;
  }
  const details = DETAILS_ASK.exec(t);
  if (details) {
    const typed = (details[1] ?? details[2]).replace(/^my\s+/i, '');
    if (/^(?:bank|account|card|payment|saved|payee|my|the)$/.test(typed)) return false;
    // ("jay's details": the name is read with or without its 's.)
    const found = [typed, typed.replace(/'s$|s'$/, ''), typed.replace(/'?s$/, '')].map((n) => matchPayees(state, c, n)).find((f) => f.length > 0) ?? [];
    if (found.length === 0) return false;
    const line = (who: (s: Saved) => string, withSort: boolean): string => found.map((f) => copy.payeeDetails(f.payee.name, who(f), f.payee.accountNumber.slice(-4), payeeBank(f.payee), withSort ? f.payee.sortCode : undefined)).join('\n');
    const full = line((f) => f.payee.holderName, true);
    await (c.sayPayeeDetails ?? c.say)('reply', full, { threadMask: { full, kept: line((f) => f.payee.name, false) } });
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Booked for later (SEND_LATER_ENABLED=1, owner request 17 Nov 2026; brain/sendLater.ts fires them)
// ---------------------------------------------------------------------------

/** At most this many payments booked and not yet due, per person. */
export const SEND_LATER_MAX_WAITING = 5;

/** "schedule £20 to Jay", "schedule a payment of £20 to Jay": read as "send £20 to Jay" (only ever with a time, brain/sendWhen.ts). */
const asSend = (rest: string): string => rest.replace(/^(?:please\s+|can you\s+|could you\s+)?schedule\s+(?:a\s+)?(?:(?:payment|transfer)\s+(?:of\s+)?)?/i, 'send ');

/** Production readiness (R2-2): a send read with bank details in it, said again without them ("send £30 to Muhammad Usman for rent"). */
function waitingSentence(read: SendRead): string {
  return `send ${pounds(read.amountMinor)} to ${read.name}${read.reason ? ` for ${read.reason}` : ''}${read.fromBank ? ` from ${read.fromBank}` : ''}`.slice(0, 200);
}

/** The draft's time, still far enough ahead to book (not gone meanwhile, e.g. after a slow YES). */
const laterStill = (d: Draft, now: Date): boolean => !!d.dueAt && sendLaterOn() && Date.parse(d.dueAt) - now.getTime() > NOW_SLACK_MS;

/** The waiting bookings, soonest first. */
/** The template a booked payment goes as at its time on WhatsApp with the 24-hour window closed. */
const BOOKED_TEMPLATE = 'stash_booked_payment_due';

/** Bookings the person can still list or cancel: not yet due, or due and waiting for their "Send the link" tap. */
export function openBookings(state: UserState): ScheduledSend[] {
  return (state.scheduledSends ?? []).filter((b) => b.status === 'waiting' || b.status === 'asked').sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

/**
 * Owner, 3 Dec 2026: a booking's time has come on WhatsApp with the 24-hour window closed. The approved template goes ("It's time for
 * the £20 to Jay you booked", with a "Send the link" button) and the booking waits for the tap ('asked'): nothing is set up at the bank
 * until then. False when it could not go (private mode, a dormant number, no approved id, the sender refused): the caller marks it
 * missed, as before. The template is outside the one-a-day limit (they booked it).
 */
export async function askBooking(deps: Deps, state: UserState, b: ScheduledSend, now: Date): Promise<boolean> {
  const userId = state.profile.userId;
  if (privateModeOn(state) || isDormant(state, now)) return false;
  const label = bookingLabel(deps, userId, b);
  const template = label ? bookedPaymentTemplate({ amount: label.amount, name: label.name }) : null;
  const route = deps.send.route?.(userId);
  if (!template || route?.via !== 'template' || !route.ready(template.name)) return false;
  const m = await deps.send(userId, 'reply', renderTemplate(template), { template });
  if (deliveryNotSent(m)) return false;
  b.status = 'asked';
  b.askedAt = now.toISOString();
  return true;
}

export function waitingBookings(state: UserState): ScheduledSend[] {
  return (state.scheduledSends ?? []).filter((b) => b.status === 'waiting').sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
}

/**
 * Production readiness (R2-4): STOP, NOT ME and removing a payee end the payments booked for later. Every waiting booking (or the ones
 * `which` picks, given the booking and its opened draft, null when unreadable) is cancelled; how many. Never touches one already firing
 * or done. The caller saves the record.
 */
export function cancelBookings(deps: Deps, state: UserState, which?: (b: ScheduledSend, d: Draft | null) => boolean): number {
  let n = 0;
  for (const b of state.scheduledSends ?? []) {
    if (b.status !== 'waiting') continue;
    if (which && !which(b, deps.bank?.vault ? open<Draft>(deps, state.profile.userId, b.sealed) : null)) continue;
    b.status = 'cancelled';
    n += 1;
  }
  if (n > 0) bookedChanged();
  return n;
}

/**
 * The one line that stops a booking, or null: too many waiting already, or on WhatsApp a time past the 24-hour window (Stash could not
 * text the link then: transport/templates.ts). iMessage has no window.
 */
function bookingBlocked(state: UserState, c: SendMoneyCtx, dueAt: Date): string | null {
  if (waitingBookings(state).length >= SEND_LATER_MAX_WAITING) return later.tooMany(SEND_LATER_MAX_WAITING);
  // Only a person really reached on WhatsApp (the real sender, the WhatsApp app, a text from them on record); tests and the simulator: free.
  const last = Date.parse(state.flags.lastInboundAt ?? '');
  if (c.deps.send.route && (state.flags.channel ?? 'whatsapp') === 'whatsapp' && Number.isFinite(last)) {
    const closes = last + WINDOW_MS;
    // Owner, 3 Dec 2026: past the window it goes as the approved "It's time for..." template with a "Send the link" button (askBooking),
    // so it is no longer refused. Refused as before while that template has no approved id, and in private mode (it names the payee).
    const byTemplate = !privateModeOn(state) && c.deps.send.templateReady?.(state.profile.userId, BOOKED_TEMPLATE) === true;
    if (dueAt.getTime() >= closes - 60_000 && !byTemplate) return later.whatsappWindow(whenWords(new Date(closes - 5 * 60_000), c.now, timeZoneFor(state.profile)));
  }
  return null;
}

/** "by 11am tomorrow", "by 6pm today", "by 9am on Friday", "by 7pm" (under an hour away). */
function byWords(target: Date, now: Date, tz: string): string {
  const w = whenWords(target, now, tz);
  const at = w.lastIndexOf(' at ');
  return at > 0 && !w.startsWith('in ') ? `by ${w.slice(at + 4)} ${w.slice(0, at)}` : `by ${clockWords(target, tz)}`;
}

/** The read-back's time words for a booked draft ({} for an ordinary send). */
function laterWords(state: UserState, d: Draft, now: Date): { later?: { when: string; ending: string } } {
  if (!laterStill(d, now)) return {};
  const tz = timeZoneFor(state.profile);
  const due = new Date(d.dueAt!);
  const target = d.targetAt ? new Date(d.targetAt) : undefined;
  const when = target ? byWords(target, now, tz) : whenWords(due, now, tz);
  return { later: { when, ending: later.laterEnding(whenWords(due, now, tz), target ? clockWords(target, tz) : undefined) } };
}

/**
 * The YES to a booked read-back: checked again (bank, amount, the waiting count, the WhatsApp window), then kept, sealed, until its time.
 * Nothing is asked of Plaid now; at the time the same execute() runs as for "send £20 to Jay" (every limit checked again then).
 */
async function book(state: UserState, draft: Draft, c: SendMoneyCtx, shown?: Shown): Promise<boolean> {
  const due = new Date(draft.dueAt!);
  const stop = blocked(state, c, { amountMinor: draft.amountMinor, currency: 'GBP' }) ?? bookingBlocked(state, c, due);
  if (stop) return cancel(state, c, stop);
  const item: ScheduledSend = {
    id: randomUUID(), dueAt: due.toISOString(), ...(draft.targetAt ? { targetAt: draft.targetAt } : {}), amountMinor: draft.amountMinor,
    sealed: seal(c, draft), at: c.now.toISOString(), status: 'waiting',
  };
  // Done bookings are history only: the last few are kept.
  const kept = (state.scheduledSends ?? []).filter((b) => b.status === 'waiting' || b.status === 'firing');
  const old = (state.scheduledSends ?? []).filter((b) => b.status !== 'waiting' && b.status !== 'firing').slice(-10);
  state.scheduledSends = [...old, ...kept, item];
  if (c.deps.store.get(c.userId) === state) c.deps.store.put(state);
  bookedChanged();
  const amount = pounds(draft.amountMinor);
  const when = whenWords(due, c.now, timeZoneFor(state.profile));
  // SEND_QUICK_ENABLED=1 (toSaved): booked with no read-back, so the line names the account; the thread keeps the nickname.
  if (shown) {
    const full = later.booked(amount, draft.name, when, `${shown.holderName} (${copy.accountWords(shown.accountNumber.slice(-4), shown.bank)})`);
    await c.say('reply', full, { threadMask: { full, kept: later.booked(amount, draft.name, when) } });
    return true;
  }
  await c.say('reply', later.booked(amount, draft.name, when));
  return true;
}

/** A booking's name and amount for the list and the cancel line. Null when its draft cannot be opened. */
export function bookingLabel(deps: Deps, userId: string, b: ScheduledSend): { name: string; amountMinor: Pence; amount: string } | null {
  if (!deps.bank?.vault) return null;
  const d = open<Draft>(deps, userId, b.sealed);
  return d && typeof d.name === 'string' && d.amountMinor > 0 ? { name: d.name, amountMinor: d.amountMinor, amount: pounds(d.amountMinor) } : null;
}

/**
 * The due time came (brain/sendLater.ts, which has already marked it 'firing' and saved, so it runs at most once): the same execute()
 * as a YES to "send £20 to Jay", now, every limit checked again, its messages sent unprompted (tell(): the quiet-number and private-mode
 * rules), the first one led by "It's time for the £20 to Jay you booked." A flow the person has open meanwhile is left as it was.
 */
export async function fireBooking(deps: Deps, state: UserState, b: ScheduledSend, now: Date): Promise<void> {
  const userId = state.profile.userId;
  const draft = deps.bank?.vault ? open<Draft>(deps, userId, b.sealed) : null;
  if (!draft || typeof draft.name !== 'string' || !(draft.amountMinor > 0)) { deps.log?.(`send later ${maskUserId(userId)}: booking unreadable`); return; }
  const lead = later.due(pounds(draft.amountMinor), draft.name);
  let first = true;
  // Production readiness (R2-8): the approval link's thread mask is kept, so the thread holds the stand-in, never the link.
  const say = async (_kind: OutboundKind, text: string, opts?: Pick<SendOptions, 'threadMask'>): Promise<void> => {
    const lead1 = first ? `${lead}\n` : '';
    first = false;
    const mask = opts?.threadMask ? { threadMask: { full: lead1 + opts.threadMask.full, kept: lead1 + opts.threadMask.kept } } : undefined;
    await tell(deps, state, lead1 + text, mask);
  };
  const flowBefore = state.flow;
  const { dueAt: _due, targetAt: _target, ...asNow } = draft;
  try {
    await execute(state, asNow, { deps, userId, now, linking: false, say });
  } finally {
    if (flowBefore && state.flow === undefined) state.flow = flowBefore;
    if (deps.store.get(userId) === state) deps.store.put(state);
  }
}

/**
 * Production readiness (R2-3): did this booking's firing get as far as a payment at Plaid? (A send record under the draft's own reference
 * with a payment id: its status check then says what happened.) False: no payment, so no link, so nothing can move.
 */
export function bookingStarted(deps: Deps, state: UserState, b: ScheduledSend): boolean {
  const d = deps.bank?.vault ? open<Draft>(deps, state.profile.userId, b.sealed) : null;
  return !!d?.ref && (state.sends ?? []).some((s) => s.requestRef === d.ref && !!s.paymentId);
}

/** A booking that missed its time by too long (brain/sendLater.ts LATE_MAX_MS): one line, nothing set up. */
export async function tellMissed(deps: Deps, state: UserState, b: ScheduledSend, now: Date): Promise<void> {
  const label = bookingLabel(deps, state.profile.userId, b);
  if (!label) return;
  await tell(deps, state, later.missed(label.amount, label.name, `at ${clockWords(new Date(b.targetAt ?? b.dueAt), timeZoneFor(state.profile))}`));
}

/**
 * The status check's one message, sent unprompted, so under the same rule as every other proactive message (brain/events.ts, urgent.ts,
 * scheduler.ts): a quiet number (security S4.5, DORMANT_GUARD=1) gets the hidden form only; a person in private mode (S4.4,
 * PASSKEY_ENABLED=1) gets the hidden form and the real line is held as a locked 'payments' topic (it names a payee and an amount, like a
 * large-payment note), released behind a link on their next text. Neither switch on: exactly the line, as before.
 */
async function tell(deps: Deps, state: UserState, text: string, opts?: Pick<SendOptions, 'threadMask'>): Promise<void> {
  const at = deps.clock.now();
  if (isDormant(state, at)) { await deps.send(state.profile.userId, 'reply', hiddenFormText('reply')); return; }
  const hidden = privateProactive(state, at, 'reply', { locked: text });
  if (!hidden) { await deps.send(state.profile.userId, 'reply', text, opts); return; }
  const m = await deps.send(state.profile.userId, 'reply', hidden.text);
  // Kept only when the hidden form really went, and only on the record still in the store (removed or replaced meanwhile: nothing kept).
  if (deliveryNotSent(m) || deps.store.get(state.profile.userId) !== state) return;
  hidden.hold();
  deps.store.put(state);
}

/**
 * The background status check: Plaid is asked every POLL_MS, up to POLL_TRIES times, and ONE message goes when it ends. A deleted or
 * stopped person, or a record no longer pending, ends it without a word. A failed read just waits for the next one. It lives in this
 * process only; hardening B7 (DAT-14): after a restart the scheduler's tick picks a still-pending payment up again (sendMoneyTick).
 */
/** Hardening B7 (DAT-14): the payments a status check in THIS process is watching, so the scheduler's tick leaves them to it. */
const watching = new Set<string>();

/** The record, while it is still pending. */
function livePending(deps: Deps, userId: string, sendId: string): { state: UserState; rec: SendRecord } | null {
  const state = deps.store.get(userId);
  const rec = state?.sends?.find((s) => s.id === sendId);
  return state && rec && rec.status === 'pending' ? { state, rec } : null;
}

/** The record is settled (once). True when this call settled it (it was still pending). */
function markSettled(deps: Deps, userId: string, sendId: string, status: SendRecord['status']): UserState | null {
  const now = livePending(deps, userId, sendId);
  if (!now) return null;
  now.rec.status = status;
  deps.store.put(now.state);
  return now.state;
}

/** 17 Nov fix: the same "haven't seen it" line already went to this person this recently: it is not sent again. */
const REPEAT_QUIET_MS = 60 * 60 * 1000;
/** A payment still unanswered this long past the check's window when it is picked up (after a restart): settled without a word. */
const STALE_QUIET_MS = 60 * 60 * 1000;

function toldRecently(state: UserState, text: string, now: Date): boolean {
  return state.outbox.slice(-40).some((m) => m.text === text && now.getTime() - Date.parse(m.at) < REPEAT_QUIET_MS);
}

/** The one message of a status check: the record is settled (once) and the line told, unless the person is stopped. */
async function settle(deps: Deps, userId: string, sendId: string, status: SendRecord['status'], text: string): Promise<void> {
  const state = markSettled(deps, userId, sendId, status);
  if (!state) return;
  const told = await pagePaid(deps, state, sendId, status);
  if (told) text = `${text} ${copy.pageMarked(told)}`;
  if (state.profile.stopped) return; // stopped: nothing is sent
  // 17 Nov fix: two payments to the same payee for the same amount both unseen: the second line would be word for word the first.
  if (status === 'unknown' && toldRecently(state, text, deps.clock.now())) return;
  await tell(deps, state, text);
}

/**
 * "Pay with Stash": a payment for a pay page that the bank sent (or accepted) marks the payer paid on that page and tells the person who
 * asked (request/payLinkPaid.ts). The asker's first name when it was marked, else null. FAIL-SAFE: a failure here never stops the payer's
 * own message.
 */
async function pagePaid(deps: Deps, state: UserState, sendId: string, status: SendRecord['status']): Promise<string | null> {
  if (status !== 'sent' && status !== 'initiated') return null;
  const rec = state.sends?.find((s) => s.id === sendId);
  if (!rec?.payFor) return null;
  try {
    return await payLinkPaid(deps, state, rec.payFor, rec.amountMinor);
  } catch (err) {
    deps.log?.(`pay link mark failed (${errorName(err)})`);
    return null;
  }
}

/** Plaid's answer as the one message (or null: still waiting). INITIATED is "accepted and sending", never "Sent" (hardening B7). */
function outcomeLine(outcome: Exclude<PaymentOutcome, 'waiting'>, about: { name: string; amountMinor: Pence }): { status: SendRecord['status']; text: string } {
  if (outcome === 'sent') return { status: 'sent', text: copy.sent(pounds(about.amountMinor), about.name) };
  if (outcome === 'initiated') return { status: 'initiated', text: copy.accepted(pounds(about.amountMinor), about.name) };
  return { status: 'not_sent', text: copy.notSent(about.name) };
}

async function watchPayment(deps: Deps, userId: string, sendId: string, paymentId: string, about: { name: string; amountMinor: Pence }, api: PlaidPayments): Promise<void> {
  watching.add(sendId);
  try {
    await watchLoop(deps, userId, sendId, paymentId, about, api);
  } finally {
    watching.delete(sendId);
  }
}

async function watchLoop(deps: Deps, userId: string, sendId: string, paymentId: string, about: { name: string; amountMinor: Pence }, api: PlaidPayments): Promise<void> {
  const sleep = deps.payments?.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let initiated = 0;
  const finish = (o: { status: SendRecord['status']; text: string }) => settle(deps, userId, sendId, o.status, o.text);
  for (let i = 0; i < POLL_TRIES; i++) {
    await sleep(POLL_MS);
    const now = livePending(deps, userId, sendId);
    if (!now) return;
    if (now.state.profile.stopped) { now.rec.status = 'unknown'; deps.store.put(now.state); return; }
    let outcome: PaymentOutcome;
    try {
      outcome = paymentOutcome(await api.paymentStatus(paymentId));
    } catch (err) {
      deps.log?.(`send money ${maskUserId(userId)}: status ${(err instanceof PaymentError ? err.code : errorName(err)).slice(0, 64)}`);
      continue;
    }
    if (outcome === 'initiated') { initiated += 1; if (initiated < INITIATED_READS) continue; }
    if (outcome !== 'waiting') return finish(outcomeLine(outcome, about));
  }
  if (initiated > 0) return finish(outcomeLine('initiated', about));
  return finish({ status: 'unknown', text: copy.notSeen(pounds(about.amountMinor), about.name) });
}

/** The name a status message uses for a record: its saved payee's, or a plain stand-in when that payee is gone or unreadable. */
function payeeNameOf(deps: Deps, state: UserState, rec: SendRecord): string {
  const e = rec.payeeId && deps.bank?.vault ? (state.sendPayees ?? []).find((p) => p.id === rec.payeeId) : undefined;
  const p = e ? open<Payee>(deps, state.profile.userId, e.sealed) : null;
  return p && typeof p.name === 'string' ? p.name : copy.SOMEONE;
}

/**
 * Hardening B7 (DAT-14): run from the scheduler's own tick (scheduler.ts tickAll, about once a minute; no timer per payment). A payment
 * still pending that no check in this process watches (the process restarted, or its check died) is read ONCE per tick: a final answer
 * settles it with its one message, as the in-process check would; still waiting past the check's window gets the honest "haven't seen it"
 * line. A request recorded before Plaid was asked and never answered ('creating', no payment id) is never re-tried: past the window it
 * is 'unknown' (no link was made, so nothing can move), silently. SEND_MONEY_ENABLED unset or Plaid not set up: nothing is read.
 * FAIL-SAFE: one person's failure never stops the next, and an unsure answer is never "sent" or "nothing was sent".
 */
export async function sendMoneyTick(deps: Deps, now: Date = deps.clock.now()): Promise<void> {
  if (!sendMoneyOn()) return;
  const cfg = plaidConfig(process.env);
  if (!cfg) return;
  let api: PlaidPayments | undefined;
  for (const { profile } of deps.store.list()) {
    const userId = profile.userId;
    // 17 Nov fix (the demo after a deploy: three "I haven't seen the £1 to your payee go through yet" in two seconds): every payment
    // this tick settles for one person is told in ONE message, never one identical line per payment.
    const lines: string[] = [];
    const unseen: { amount: string; name: string }[] = [];
    try {
      const state = deps.store.get(userId);
      const due = (state?.sends ?? []).filter((r) => (r.status === 'pending' || r.status === 'creating') && !watching.has(r.id));
      for (const rec of due) {
        const current = deps.store.get(userId);
        if (!current) break;
        const age = now.getTime() - Date.parse(rec.at);
        const late = !Number.isFinite(age) || age > POLL_WINDOW_MS;
        if (rec.status === 'creating' || !rec.paymentId) {
          if (late) { rec.status = 'unknown'; deps.store.put(current); }
          continue;
        }
        if (current.profile.stopped) { rec.status = 'unknown'; deps.store.put(current); continue; }
        const about = { name: payeeNameOf(deps, current, rec), amountMinor: rec.amountMinor };
        api ??= createPlaidPayments(cfg, deps.payments?.fetch ?? fetch);
        let outcome: PaymentOutcome = 'waiting';
        try {
          outcome = paymentOutcome(await api.paymentStatus(rec.paymentId));
        } catch (err) {
          deps.log?.(`send money ${maskUserId(userId)}: status ${(err instanceof PaymentError ? err.code : errorName(err)).slice(0, 64)}`);
        }
        if (outcome !== 'waiting') {
          const o = outcomeLine(outcome, about);
          const settled = markSettled(deps, userId, rec.id, o.status);
          const told = settled ? await pagePaid(deps, settled, rec.id, o.status) : null;
          const line = told ? `${o.text} ${copy.pageMarked(told)}` : o.text;
          if (settled && !lines.includes(line)) lines.push(line);
        } else if (late && markSettled(deps, userId, rec.id, 'unknown') && age <= POLL_WINDOW_MS + STALE_QUIET_MS) {
          unseen.push({ amount: pounds(rec.amountMinor), name: about.name });
        }
      }
    } catch (err) {
      deps.log?.(`send money tick failed for ${maskUserId(userId)} (${errorName(err)})`);
    }
    try {
      const state = deps.store.get(userId);
      if (!state || state.profile.stopped) continue; // stopped: nothing is sent
      const unseenLine = unseen.length > 0 ? copy.notSeenMany(unseen) : '';
      const text = [...lines, ...(unseenLine && !toldRecently(state, unseenLine, now) ? [unseenLine] : [])].join('\n');
      if (text) await tell(deps, state, text);
    } catch (err) {
      deps.log?.(`send money tick message failed for ${maskUserId(userId)} (${errorName(err)})`);
    }
  }
}

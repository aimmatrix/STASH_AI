// Match a refund to the purchase it gives money back for (task 2.2, REFUND_RULE in engine/filters.ts).
//
// A bank marks some credits as refunds (type 'refund': a credit on a credit card account, a merchant's refund). A refund only
// lowers spending when there is a purchase of the same merchant, in the REFUND_LOOKBACK_DAYS before it, big enough to be given
// back. Several refunds may share one purchase (a £50 purchase, £20 back and £30 back) until the purchase is used up.
// With no purchase to match, the refund stays as it is (neither spending nor income): Stash does not guess what it is for.
// Pure: no I/O, no clock.
import { diffDays } from '../clock';
import type { Txn } from '../types';
import { lookupMerchant } from '../fixtures/merchants';
import { BANK_PREFIX, merchantName, normaliseKey, REFUND_WORDS } from './normalise';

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

// ---------------------------------------------------------------------------------------------------------------------------------
// Review fix 5 (findings 1, 2, 7): a merchant's own name, as words, the one reading behind refund matching and shop questions.
// ---------------------------------------------------------------------------------------------------------------------------------

/** Card processors a bank writes before the shop's own name: "PAYPAL *EBAY", "SQ *CAFE BLUE", "SUMUP *JOES BARBERS". */
const PROCESSOR_PREFIX = /^(PAYPAL|PP|SQ|SQUARE|SUMUP|SUM UP|ZETTLE|IZETTLE|IZ|GOOGLE|STRIPE)\s*\*\s*/i;
/**
 * Review fix 8 (XR7 finding 3): PayPal written without its "*", "PAYPAL EBAY", "PP EBAY REFUND", is through PayPal as the star form is,
 * when a name follows. Never a payment to PayPal itself: "PAYPAL", "PAYPAL PAYMENT", "PAYPAL TRANSFER", "PAYPAL CREDIT", "PAYPAL PAY IN 3".
 */
const PAYPAL_SPACE = /^(PAYPAL|PP) (?!(?:PAYMENTS?|TRANSFER|TRANSFERS|PAY|CREDIT|EUROPE|UK|LTD|INSTANT|WITHDRAWAL|BALANCE)\b)(?=[A-Z])/i;
const VIA: Record<string, string> = { paypal: 'paypal', pp: 'paypal', sq: 'square', square: 'square', sumup: 'sumup', 'sum up': 'sumup',
  zettle: 'zettle', izettle: 'zettle', iz: 'zettle', google: 'google', stripe: 'stripe' };
/** The processors, as a shop word says them: "paypal" asked alone is every payment made through PayPal (askAnswers.ts shopPayments). */
export const PROCESSOR_NAMES: ReadonlySet<string> = new Set(Object.values(VIA));
/** Apple's billing name (App Store, Apple Music, iCloud): a subscription, never the Apple Store. */
const APPLE_BILL = /^(?:APPLE|ITUNES)\.COM\/BILL\b/i;
/**
 * The known short forms of a few shops, read as the shop (finding 7). Kept small on purpose: when unsure, a name is its own shop.
 * Leading words of the whole name first, then the first word alone.
 */
const LEADING_ALIASES: [RegExp, string][] = [
  [/^marks\s*(?:&|and)\s*spencers?\b/, 'm&s'],
  [/^transport for(?: london)?$/, 'tfl'], // (the bank's cleaning drops a last LONDON)
  [/^amzn\s+mktp\b/, 'amazon'],
  [/^sainsbury'?s?\b/, 'sainsburys'],
  [/^mc ?donald'?s?\b/, 'mcdonalds'],
  [/^co[\s-]op\b/, 'coop'],
];
const FIRST_ALIASES: Record<string, string> = { amzn: 'amazon', amz: 'amazon', mcd: 'mcdonalds', mcdonalds: 'mcdonalds', sainsbury: 'sainsburys',
  sainsburys: 'sainsburys', marksandspencer: 'm&s', '02': 'o2', '3': 'three', h3g: 'three' };
/** "JS" is Sainsbury's only alone or before a Sainsbury's word ("JS ONLINE"), never "JS AUTOS". */
const JS_NEXT = new Set(['online', 'smkts', 'smkt', 'supermarket', 'supermarkets', 'grocery', 'groceries', 'local']);
/**
 * Review fix 7 (finding B): how it was paid, beside a refund word or as a card type, is never part of the name: "ARGOS LTD CARD REFUND",
 * "CARD REFUND NEXT DIRECTORY", "REFUND TO CARD", "TESCO STORES 3317 VISA CARD", "VISA DEBIT". Never CREDIT CARD: a credit card is its own
 * business ("SAINSBURYS CREDIT CARD REFUND" stays "SAINSBURYS CARD", not Sainsbury's the shop), so CARD stays a separate-business word.
 * Review fix 8 (XR7 findings 1, 2, 5, 6; run on text with its spaces collapsed, see ownName):
 * - a named card product keeps its CARD: CREDIT CARD, STORE CARD, PARTNERSHIP CARD, MASTER CARD, and VISA CARD after a bare name ("JOHN LEWIS PARTNERSHIP CARD REFUND" is
 *   the card, not John Lewis); "<SHOP> CARD REFUND", "<SHOP> LTD CARD REFUND" is refund wording (the shop), as on e201f0a9;
 * - CARD after a refund word only at the end or before a number ("REFUND TO CARD", "REFUND CARD 1234"), never a name's own first word
 *   ("REFUND CARD FACTORY" is Card Factory);
 * - VISA CARD, DEBIT CARD, VISA DEBIT only at the start, after a store number or after a refund word ("TESCO STORES 3317 VISA CARD",
 *   "TESCO STORES REFUND VISA DEBIT"); straight after a bare name it stays ("TESCO VISA CARD REFUND" is Tesco Bank's card: CARD stays).
 */
const RW = REFUND_WORDS.source;
// (Review fix 9, XR8 N1, N2: "REFUND TO CARD ENDING 1234", "REFUND TO CARD XXXX1234", "REFUND TO VISA CARD" are refund wording too; and
// MASTERCARD after a store number or a refund word says how it was paid, "TESCO STORES 3317 VIA MASTERCARD", as VISA CARD does. Straight
// after a bare name it stays a card product, "TESCO MASTERCARD REFUND".)
const CARD_WORDING = new RegExp(String.raw`(?<!\b(?:CREDIT|STORE|PARTNERSHIP|MASTER|VISA|DEBIT) )\bCARD (?=${RW})|(?<=${RW}) (?:TO )?(?:(?:VISA|DEBIT) )?CARD\b(?= ?$| \d| ENDING\b| [X*]+\d)|(?:^|(?<=\d |${RW} ))(?:VIA )?(?:(?:VISA|DEBIT) CARD|VISA DEBIT|MASTERCARD)\b`, 'gi');
/**
 * Review fix 7 (finding D): a payment-method word a bank writes before the name ("CONTACTLESS PAYMENT TESCO STORES", "APPLE PAY ASDA",
 * "GOOGLE PAY", "DEBIT CARD", "VISA", "))) PRET"): never the shop's first word.
 */
const PAY_METHOD_LEAD = /^(?:CONTACTLESS(?:\s+PAYMENT)?|APPLE\s*PAY|GOOGLE\s*PAY|DEBIT\s+CARD|VISA(?:\s+DEBIT)?|\)+)\s+/i;
/**
 * Review fix 7 (findings A, D): the text from where the name starts: the bank's prefix ("CARD PAYMENT TO", "VIS", "POS": normalise.ts
 * BANK_PREFIX), a "FROM" ("REFUND FROM PAYPAL *EBAY", once the refund word is gone) and a payment-method word are dropped from the start,
 * so a processor ("PAYPAL *EBAY") is read after them as it is at the very start. Never empties the text.
 */
function fromNameStart(d: string): string {
  let s = d;
  for (let i = 0; i < 4; i += 1) {
    const u = s.toUpperCase();
    const m = BANK_PREFIX.exec(u) ?? /^FROM\s+(?=\S)/.exec(u) ?? PAY_METHOD_LEAD.exec(s);
    if (!m || m[0].length >= s.length) break;
    s = s.slice(m[0].length);
  }
  return s;
}
/** Review fix 7 (findings C, G): one word for a petrol station, however the bank writes it ("TESCO PFS", "MORRISONS FUEL", "ASDA PETROL"). */
const PETROL_WORDS: Record<string, string> = { pfs: 'petrol', fuel: 'petrol' };
/** The library's group of petrol-only brands (Shell, BP, Esso, Texaco): their own petrol words and "CONNECT" (BP Connect) are the brand itself. */
const FORECOURT_KEY = 'PETROL';
const FORECOURT_WORDS = new Set(['petrol', 'connect']);
/** Review fix 8 (XR7 finding 7): a word that is a petrol-only brand's own ("BP CONNECT" is BP), so a shop answer never reads it as another business. */
export function forecourtOwnWord(line: string, word: string): boolean {
  return FORECOURT_WORDS.has(word) && lookupMerchant(line)?.key === FORECOURT_KEY;
}
/** Endings a bank adds after the name: never the name's own word (and never its first word: "CO-OP", "O2" are names). */
const NAME_TAILS = new Set(['co', 'uk', 'com', 'www', 'ltd', 'plc', 'gb', 'gbr', 'net', 'org', 'limited']);

/**
 * Words after a shop's name that make it a different business from the shop (finding 1): "SHELL ENERGY" is not Shell petrol, "TESCO BANK"
 * is not Tesco, "UBER EATS" is not an Uber trip, "AMAZON PRIME" is a subscription. For refund matching only: a refund and a purchase are
 * the same business only when both have the same of these words (or neither has any).
 */
export const SEPARATE_BUSINESS_WORDS = new Set(['bank', 'loan', 'loans', 'energy', 'mobile', 'prime', 'eats', 'trip', 'one', 'opticians',
  'optician', 'petrol', 'pfs', 'fuel', 'insurance', 'finance', 'credit', 'card', 'mortgage', 'broadband', 'money', 'pet', 'vet',
  'vets', 'hearingcare', 'funeralcare', 'fresh', 'music', 'tv', 'video', 'connect', 'sim', 'clubcard',
  // (Review fix 8, findings 1, 7: a card product however it is spaced, "TESCO CREDITCARD", "SAINSBURYS CC", "TESCO MASTERCARD"; BP Pulse,
  // EV charging, is not BP petrol.)
  'cc', 'creditcard', 'storecard', 'mastercard', 'pulse',
  // (Review fix 9, XR8 A, C: "ARGOS FINANCIAL" is Argos's credit, not the shop; "SHELL RECHARGE", EV charging, is not Shell petrol.)
  'financial', 'recharge']);

export interface OwnName {
  /** The name's own words, lower case, short forms read as the shop ("AMZN MKTP UK*AB12C" -> ["amazon"]; "CO-OP GROUP FOOD" -> ["coop", "group", "food"]). */
  words: string[];
  /** The card processor the payment went through ("paypal" for "PAYPAL *EBAY"), when the bank wrote one before the shop's name. */
  via?: string;
  /** The bank's own name for it, without card references or refund words ("AMAZON.CO.UK", "PAYPAL EBAY", "UBER TRIP JACV"): one line each. */
  line: string;
}

/**
 * A name, or a shop word someone typed, as words: what ownName gives for a merchant. `alias` false: the bank's own words, short forms
 * kept as written (a line of a shop's answer: "AMZN MKTP UK" is its own line beside "AMAZON.CO.UK").
 */
export function nameWords(name: string, alias = true): string[] {
  let s = name.toLowerCase().replace(/[’`]/g, "'").trim();
  if (alias) for (const [re, to] of LEADING_ALIASES) s = s.replace(re, to);
  else s = s.replace(/^co[\s-]op\b/, 'coop');
  s = s.replace(/\s*&\s*/g, '&');
  const raw = s.split(/[\s*]+/).filter(Boolean);
  const out: string[] = [];
  raw.forEach((tok) => {
    if (out.length === 0) {
      // (The first word is always the name's own, digits and all: "O2", "7-ELEVEN", "CO-OP"; a web name is its first part, "AMAZON.CO.UK".)
      const w = (/^[a-z][a-z0-9&-]*\./.test(tok) && !/\/bill$/.test(tok) ? tok.split('.')[0] : tok).replace(/[^a-z0-9&]/g, '');
      if (w) out.push(w);
      return;
    }
    const w = tok.replace(/[^a-z0-9&]/g, '');
    // (After the name: a store number or reference with a digit, "3317", "R245", and the bank's endings, "UK", "LTD".)
    if (!w || /\d/.test(w) || NAME_TAILS.has(w)) return;
    // (Review fix 8: a web name after the first word is its first part too, "JUST EAT.CO.UK" -> "just eat", so "JUSTEAT" is the same name.)
    const v = /^[a-z][a-z0-9&-]*\.(?:co\.uk|com|co|uk|net|org)$/.test(tok) ? tok.split('.')[0].replace(/[^a-z0-9&]/g, '') : w;
    out.push(alias ? PETROL_WORDS[v] ?? v : v);
  });
  if (out[0] === 'the' && out.length > 1) out.shift();
  if (!alias) return out;
  const a = out[0] === 'js' ? (out.length === 1 || JS_NEXT.has(out[1]) ? 'sainsburys' : undefined) : FIRST_ALIASES[out[0] ?? ''];
  if (a) out[0] = a;
  return out;
}

/** The merchant's own name (see OwnName). */
export function ownName(t: Pick<Txn, 'description' | 'counterparty'>): OwnName {
  // (Review fix 7, findings A, B, D: card wording beside a refund word first, then the refund words, then the bank's prefix, FROM and a
  // payment-method word before the name.)
  // (Review fix 8, finding 1: spaces collapsed before any wording rule, so "CREDIT  CARD" is CREDIT CARD.)
  const d = fromNameStart(withoutCardRef(t.description ?? '').replace(/\s+/g, ' ').trim().replace(CARD_WORDING, ' ').replace(MONEY_BACK_WORDS, ' ').replace(/\s+/g, ' ').trim()) || (t.description ?? '');
  // (The bank's cleaning drops a last LONDON, normalise.ts TRAILING_NOISE: said in full on a line.)
  const cleaned = merchantName({ description: d, counterparty: t.counterparty });
  const line = cleaned === 'TRANSPORT FOR' ? 'TRANSPORT FOR LONDON' : cleaned;
  if (APPLE_BILL.test(d)) return { words: ['apple.com/bill'], line };
  const pm = PROCESSOR_PREFIX.exec(d) ?? PAYPAL_SPACE.exec(d);
  if (pm) {
    const via = VIA[pm[1].toLowerCase()] as string;
    const behind = d.slice(pm[0].length).trim();
    const w = behind ? nameWords(merchantName({ description: behind })) : t.counterparty ? nameWords(merchantName({ description: t.counterparty })) : [];
    if (w.length > 0) return { words: w, via, line };
    if (!/\*/.test(pm[0])) return { words: nameWords(line), line }; // (no-star form with nothing readable behind it: the name as written)
    return { words: [via], line };
  }
  return { words: nameWords(line), line };
}

/** Back-compatible readers (review fix 4): the own name's words, and those words as one key. */
export function merchantNameWords(t: Pick<Txn, 'description' | 'counterparty'>): string[] {
  return ownName(t).words;
}
export function merchantNameKey(t: Pick<Txn, 'description' | 'counterparty'>): string {
  return merchantNameWords(t).join(' ');
}

/**
 * Review fix 5 (finding 1): a refund and a purchase are the same business: the same first word of the own name (short forms read as the
 * shop, processor prefixes and a leading THE dropped) and the same SEPARATE_BUSINESS_WORDS ("TESCO BANK" is not "TESCO PETROL"; "PAYPAL
 * *DEPOP" is not "PAYPAL *EBAY"; "THE BODY SHOP" is not "THE WORKS"). Narrows the purchases e201f0a9's same-key rule may pick (see sameKeyMatches).
 */
export function sameBusiness(a: Pick<Txn, 'description' | 'counterparty'>, b: Pick<Txn, 'description' | 'counterparty'>): boolean {
  const x = ownName(a);
  const y = ownName(b);
  if (x.words.length === 0 || y.words.length === 0) return x.line === y.line;
  let xw = x.words;
  let yw = y.words;
  // (Review fix 8, finding 3: a no-star "PAYPAL EBAY" is read as through PayPal by ownName itself, PAYPAL_SPACE.)
  // (Review fix 7: a name written as one word on one side, "NOWTV.COM" beside "NOW TV REFUND", is the same first word.)
  if (xw[0] !== yw[0] && xw.length > 1 && xw[0] + xw[1] === yw[0]) xw = [yw[0], ...xw.slice(2)];
  else if (xw[0] !== yw[0] && yw.length > 1 && yw[0] + yw[1] === xw[0]) yw = [xw[0], ...yw.slice(2)];
  if (xw[0] !== yw[0]) return false;
  // (Review fix 9, XR8 B: a payment to PayPal itself that names a shop after a word ownName does not read past, "PAYPAL PAYMENT ZARA",
  // "PAYPAL INSTANT H&M": the same business only when every word is the same. Unsure which shop: no match.)
  if ((xw[0] === 'paypal' || xw[0] === 'pp') && !x.via && !y.via) return xw.join(' ') === yw.join(' ');
  // (Review fix 7, finding C: at a petrol-only brand, "SHELL PETROL", "ESSO FUEL", "BP CONNECT" are the brand itself. A supermarket's petrol
  // station stays apart from its store: "TESCO PFS" is not "TESCO STORES", as review fix 5 decided; "TESCO PFS" is "TESCO PETROL".)
  const forecourt = lookupMerchant(x.line)?.key === FORECOURT_KEY && lookupMerchant(y.line)?.key === FORECOURT_KEY;
  // (Review fix 9, XR8 A: "<SHOP> PAY", the shop's own credit, "NEXT PAY", "VERY PAY", is not the shop. Only as the word straight after
  // the name: a payment-method tail, "TESCO STORES 3317 APPLE PAY", is not a credit product.)
  const sep = (w: string[]) => [...new Set([...w.slice(1).filter((v) => SEPARATE_BUSINESS_WORDS.has(v) && !(forecourt && FORECOURT_WORDS.has(v))), ...(w[1] === 'pay' ? ['pay'] : [])])].sort().join(' ');
  return sep(xw) === sep(yw);
}

function isPurchase(t: Txn): boolean {
  return t.amount < 0 && t.type !== 'transfer_own' && t.type !== 'atm' && t.type !== 'cash_manual';
}

/**
 * e201f0a9's rule (task 2.2), narrowed to the same business (review fix X6): each refund (oldest first) to the latest purchase with the
 * same merchant key AND the same business (sameBusiness), in the lookback, with enough left to give back. sameBusiness is applied before
 * the latest candidate is picked, so a refund e201f0a9 put on another business's purchase goes to its own shop's purchase when one
 * qualifies, else stays unmatched. Refund id -> purchase id.
 */
function sameKeyMatches(txns: readonly Txn[], refunds: readonly Txn[]): Map<string, string> {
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
      .filter((p) => p.date <= r.date && diffDays(p.date, r.date) <= REFUND_LOOKBACK_DAYS && (left.get(p.id) ?? -p.amount) >= r.amount && sameBusiness(r, p))
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    const p = candidates[0];
    if (!p) continue;
    left.set(p.id, (left.get(p.id) ?? -p.amount) - r.amount);
    matched.set(r.id, p.id);
  }
  return matched;
}

/**
 * The txns with `refundOf` set on each refund that matches a purchase. Input is not changed.
 *
 * Review fix X6 (corrects review fix 5, finding 1): a refund matches the latest purchase with the same merchant key that is the same
 * business, in the lookback, with enough left (sameKeyMatches). Fix 5 took e201f0a9's match and dropped it when the two were different
 * businesses, so a refund e201f0a9 crossed (H&M's on Zara's purchase) was left unmatched even when its own shop's purchase was there,
 * and the person never saw that money back. Now the same-business test is part of choosing the purchase: every match is still one
 * e201f0a9's rule allows (same key, lookback, enough left), never a different business; a refund with no same-business purchase that
 * qualifies is left unmatched (neither spending nor income), as before.
 */
export function matchRefunds(txns: readonly Txn[]): Txn[] {
  const refunds = txns.filter((t) => t.type === 'refund' && t.amount > 0 && t.refundOf === undefined);
  if (refunds.length === 0) return [...txns];
  const matched = sameKeyMatches(txns, refunds);
  if (matched.size === 0) return [...txns];
  return txns.map((t) => (matched.has(t.id) ? { ...t, refundOf: matched.get(t.id) } : t));
}

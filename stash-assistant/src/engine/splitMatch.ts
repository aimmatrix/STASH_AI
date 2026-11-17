// Did they pay? (task 11.4). Pure: no I/O, no clock reads (every time is passed in).
//
// The nudge timing is ported from supabase/functions/_shared/splitReminderLogic.ts at 1b789c56 (isNudgeDue: first nudge 3 days after
// the bill was made, then every 7 days, at most 3; one share at a time, the oldest bill first, as planSends sends one per person).
//
// Which share a credit pays, as rules only. Run 8 task 17.1 (owner question 146, which replaces run 7 fix N3 "a name is never enough"):
// checked at every bank sync, no tap needed, a credit is SURE to be a share, and marks it paid with no question, when either
//   1. its bank text carries that share's own reference ('STASH-AB12') and the amount is exactly what is left to pay; or
//   2. its amount is exactly what is left on ONE open share, the provider marks it a bank transfer (faster payment or standing order,
//      never bacs: CreditIn.transfer), the payer has not been seen in the person's history as a shop or bill they paid (CreditIn.seen),
//      and either the payer is shaped like a person by both rules (payerShape: no business word, legal form, shop or brand name; and
//      engine/normalise.ts isPersonToPerson) with the friend's first name as its FIRST name (after an optional title: 'JAY OKAFOR',
//      'MRS JAY SMITH'; firstNameIs); or the payer is a bank name the person already confirmed for that friend ("Max pays as A SMITH"),
//      on any credit kind (a bacs credit too, when the name has a full first name: it is that exact name);
// and in both cases the spend the share belongs to can still be found (or the split never had one). Everything else that could be a
// share asks ONE question: the amount fits one share but the name is not the first name ('A SMITH', 'J OKAFOR', 'SMITH JAY', a bare
// 'MAX'), the payer is a business ('BLUE JAY CAFE', 'JAY PLUMBER', 'UBER BV', 'JOHN LEWIS') or was seen as one, two open shares fit the
// amount, a part amount from someone whose name agrees, a reference with another amount, a spend that cannot be found. Anything further
// off is not a share at all, and the credit goes to the normal money-in rules. FAIL-SAFE (money in): a business-shaped payer is never
// SURE except by its own reference (run 7 tester defect 1); a business word wrongly on a person's name only costs a question. An amount
// alone never marks anything paid.
import type { CurrencyCode, IsoDay, Pence } from '../types';
import { addDays } from '../clock';

/** A credit is only matched to shares made in the last this many days. */
export const SPLIT_MATCH_DAYS = 30;
/** Ported from splitReminderLogic.ts FIRST_REMINDER_AFTER_DAYS / REPEAT_REMINDER_AFTER_DAYS / MAX_REMINDERS. */
export const FIRST_NUDGE_AFTER_DAYS = 3;
export const REPEAT_NUDGE_AFTER_DAYS = 7;
export const MAX_NUDGES = 3;
/**
 * Run 8 task 17.1 (owner question 146): with a linked bank the credit itself decides (rules 1 and 2 above, checked at every sync), so this
 * is only the fallback: someone tapped "I've paid" on the page and no matching credit has appeared after this long, so "Has it arrived?"
 * is asked. With no linked bank there is nothing to check, and it is asked at once.
 */
export const SPLIT_CLAIM_WAIT_HOURS = 24;
/**
 * A "Jay's £20 for dinner came in." note waits for a message going out anyway for at most this long, then is dropped. Not with
 * URGENT_NOTES_ENABLED=1 (run 8 task 17.1, owner question 147): the note is then its own message and is never dropped.
 */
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
  /** Bank names the person confirmed for this friend ("Max pays as A SMITH": a yes to "Is this from Max?"), as normalPayer gives them. */
  aliases?: readonly string[];
}

export interface CreditIn {
  amount: Pence;
  date: IsoDay;
  /** The credit's bank text (description and counterparty), read for a reference. */
  text: string;
  /** The payer as the bank shows it ('J OKAFOR'), read for the first name. */
  payer: string;
  /**
   * Run 8 review finding 1c: the person's own history shows this payer name as a shop or bill they paid by card or direct debit. Then
   * the credit is never sure, by name or by a remembered name: it asks.
   */
  seen?: boolean;
  /** Run 8 re-review 3: the provider marks it a bank transfer (faster payment or standing order), not a bacs credit (pay, a payout). */
  transfer?: boolean;
  /** The engine's own "is this a person?" rule agrees (engine/normalise.ts isPersonToPerson), so the two rules never disagree. */
  person?: boolean;
}

export type AskWhy = 'two' | 'name' | 'part' | 'ref_amount' | 'spend_lost' | 'business';

/**
 * The asks that are "Is this from Max?" (run 8 task 17.1): the amount fits a share and only who sent it is in doubt. A yes marks the
 * share paid (and, for a person-shaped name, remembers it: aliasLearned); these may go as their own message (URGENT_NOTES_ENABLED) and
 * a yes or no to them is read for 24 hours. The others ('part', 'ref_amount', 'spend_lost') keep run 7's question and its rules.
 */
export const CHECK_WHYS: ReadonlySet<AskWhy> = new Set<AskWhy>(['name', 'two', 'business']);
export type CreditMatch = { kind: 'sure'; share: OpenShare } | { kind: 'ask'; share: OpenShare; why: AskWhy } | { kind: 'none' };

/** The reference's own code, with or without the dash or a space ('STASH-AB12', 'STASH AB12', 'STASHAB12'), as a whole word. */
export function refInText(text: string, ref: string): boolean {
  const code = /^STASH-([A-Z0-9]{4})$/i.exec(ref.trim())?.[1];
  if (!code) return false;
  return new RegExp(`(?<![A-Z0-9])STASH[\\s-]?${code}(?![A-Z0-9])`, 'i').test(text);
}

/**
 * Review of the 17.1 follow-up, finding 2: accents folded away, for the split rules only ('CAFÉ' reads as CAFE, so the business list
 * catches 'JAY CAFÉ'; 'JOSÉ', decomposed 'JOSÉ' and 'JOSE' are one name). Decomposed, combining marks dropped, upper case. The engine's
 * own name rules (engine/normalise.ts) are untouched, so nothing changes with SPLIT_ENABLED unset.
 */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/\p{M}+/gu, '').toUpperCase();
}

const tokens = (s: string): string[] => fold(s).split(/[^\p{L}]+/u).filter(Boolean);

/** A payer's bank name as one key: upper case, no dots, single spaces ('Mr. A  Smith' -> 'MR A SMITH'). */
export function normalPayer(payer: string): string {
  return fold(payer).replace(/\./g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Does the payer's bank name agree with the share's first name? 'full': the whole first name is one of its words ('JAY OKAFOR', 'OKAFOR
 * JAY'); 'initial': only its first letter stands alone ('J OKAFOR'), which is not enough to be sure; 'none' otherwise. This only says
 * the name COULD be theirs (it picks which share a question is about, and lets a part amount ask). It never makes a match SURE: only
 * firstNameIs does (the first name in first place), with the other conditions of rule 2.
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
 * Business words, by their base: a token is a business word when it is a base, or a base with one of BUSINESS_SUFFIXES ('PLUMB' covers
 * PLUMBER, PLUMBERS, PLUMBING; 'ELECTRIC' covers ELECTRICIAN, ELECTRICS; 'CONSULT' covers CONSULTANCY, CONSULTANTS, CONSULTING; 'PROPERTY'
 * covers PROPERTIES). Trades, services, shops, sectors, public bodies and refund wording. FAIL-SAFE (money in): a word here that is
 * also someone's surname ('JAY BAKER') only means that credit is asked about ("Is this from Jay?"), never marked paid on its own; a
 * business word missing from here is the unsafe direction, so the list is wide.
 */
const BUSINESS_BASES = new Set([
  // Legal and company words (the short legal forms are LEGAL_FORMS below)
  'COMPANY', 'CORP', 'CORPORATION', 'GROUP', 'HOLDING', 'PARTNER', 'PARTNERSHIP', 'ASSOCIATE', 'ASSOCIATION', 'ENTERPRISE', 'VENTURE',
  'INTERNATIONAL', 'GLOBAL', 'INDUSTRY', 'INDUSTRIES', 'SERVICE', 'SOLUTION', 'TRAD', 'TRADE', 'AGENCY', 'AGENCIES', 'CONSULT', 'MANAGE',
  'MANAGEMENT', 'DEVELOP', 'DEVELOPMENT', 'INVEST', 'INVESTMENT', 'CAPITAL', 'FINANCE', 'FINANCIAL', 'ACCOUNT', 'ACCOUNTANCY', 'LOGISTIC',
  'SONS', 'BROS', 'BROTHERS', 'UK', 'EUROPE', 'DIRECT', 'ONLINE', 'EXPRESS', 'WHOLESALE', 'SUPPLY', 'SUPPLIES', 'IMPORT', 'EXPORT',
  'RECRUIT', 'RECRUITMENT', 'STAFFING', 'LEGAL', 'LAW', 'SOLICITOR', 'ADVIS', 'ADVISORY',
  // Trades and services
  'PLUMB', 'BUILD', 'CONSTRUCT', 'CONSTRUCTION', 'CLEAN', 'ROOF', 'WINDOW', 'GLAZ', 'GLAZING', 'JOIN', 'JOINERY', 'CARPENT', 'CARPENTRY',
  'DECORAT', 'DECORATING', 'HEAT', 'GARDEN', 'LANDSCAP', 'LANDSCAPE', 'REMOVAL', 'TAXI', 'CAB', 'CATER', 'LAUNDRY', 'LAUNDERETTE', 'REPAIR',
  'AUTO', 'TYRE', 'TIRE', 'MOTOR', 'CAR', 'GARAGE', 'VALET', 'MECHANIC', 'ELECTRIC', 'ELECTRICAL', 'ENGINEER', 'MAINTENANCE', 'INSTALL',
  'INSTALLATION', 'HANDYMAN', 'SCAFFOLD', 'PAINT', 'PLASTER', 'TILE', 'TILING', 'FLOOR', 'FLOORING', 'BATHROOM', 'LOCKSMITH', 'COURIER',
  'DELIVERY', 'DELIVERIES', 'FREIGHT', 'HAULAGE', 'TRANSPORT', 'TRAVEL', 'TOUR', 'HIRE', 'RENTAL', 'SECURITY', 'PHOTO', 'PHOTOGRAPH',
  'PHOTOGRAPHY', 'DESIGN', 'MEDIA', 'PRINT', 'MARKET', 'MARKETING', 'ADVERTIS', 'ADVERTISING', 'EVENT', 'PRODUCTION', 'FILM', 'MUSIC',
  'ENTERTAINMENT', 'STUDIO', 'TECH', 'TECHNOLOGY', 'TECHNOLOGIES', 'DIGITAL', 'SOFTWARE', 'SYSTEM', 'COMPUTER', 'NETWORK', 'WEB', 'TELECOM',
  'MOBILE', 'PHONE', 'PROPERTY', 'ESTATE', 'LETTING', 'HOME', 'HOUSING', 'INSURANCE', 'INSURE', 'ENERGY', 'TUTOR', 'TUITION', 'LESSON',
  'TRAINING', 'COACHING', 'ACADEMY', 'SCHOOL', 'COLLEGE', 'UNIVERSITY', 'NURSERY', 'NURSERIES', 'CHILDCARE', 'CARE', 'HEALTHCARE',
  'MEDICAL', 'CLINIC', 'SURGERY', 'PHARMACY', 'PHARMAC', 'CHEMIST', 'DENTAL', 'DENTIST', 'OPTIC', 'OPTICAL', 'VET', 'VETS', 'VETERINARY',
  'HAIR', 'HAIRDRESS', 'BARBER', 'SALON', 'BEAUTY', 'NAIL', 'SPA', 'TATTOO', 'FITNESS', 'GYM', 'YOGA', 'LEISURE', 'CLUB',
  // Shops, food and places
  'SHOP', 'STORE', 'MART', 'SUPERMARKET', 'CAFE', 'COFFEE', 'RESTAURANT', 'BAR', 'PUB', 'INN', 'TAVERN', 'KITCHEN', 'BAKERY', 'BAKER',
  'BUTCHER', 'DELI', 'GRILL', 'PIZZA', 'PIZZERIA', 'BURGER', 'KEBAB', 'TAKEAWAY', 'FOOD', 'FOODS', 'HOTEL', 'HOSTEL', 'LODGE', 'VILLA',
  'COTTAGE', 'HOLIDAY', 'FARM', 'CREPERIE', 'CREPE', 'PATISSERIE', 'PATISSIER', 'BOULANGERIE', 'BRASSERIE', 'BISTRO', 'TRATTORIA', 'OSTERIA',
  'TAQUERIA', 'CANTINA', 'CHOCOLATIER', 'FROMAGERIE', 'GELATERIA', 'CHARCUTERIE', 'CONFISERIE', 'DINER', 'CANTEEN', 'FLORIST', 'FLOWER', 'JEWEL', 'JEWELLER', 'JEWELLERY', 'BOUTIQUE', 'FASHION', 'CLOTHING', 'CENTRE',
  'CENTER', 'BANK', 'COUNCIL', 'BOROUGH', 'GOVERNMENT', 'HMRC', 'DWP', 'NHS', 'GOV', 'GOVUK', 'ORG', 'CHARITY', 'FOUNDATION', 'SOCIETY',
  'MINISTRY',
  // (Run 8 review 2: HEALTH, CHURCH, TRUST and WISE came off: mostly surnames, rarely a trade on their own.)
  // Money words (a refund, a reward, pay, a loan)
  'REFUND', 'REVERSAL', 'REVERSE', 'REVERSED', 'RETURN', 'CHARGEBACK', 'CASHBACK', 'REWARD', 'PAYMENT', 'PAYROLL', 'SALARY', 'WAGE',
  'PENSION', 'BENEFIT', 'LOAN', 'CREDIT', 'MORTGAGE', 'DIVIDEND', 'INTEREST',
]);
/** Endings that keep a base a business word (PLUMB + ER, CONSULT + ANCY, PROPERT + IES -> PROPERTY handled apart). */
const BUSINESS_SUFFIXES = ['S', 'ES', 'ING', 'INGS', 'ER', 'ERS', 'ERY', 'ERIES', 'IAN', 'IANS', 'ANCY', 'ANT', 'ANTS', 'IST', 'ISTS', 'OR', 'ORS', 'IER', 'IERS', 'ED'];
/** Short legal forms, UK and abroad ('UBER BV', 'AMAZON EU SARL'). */
const LEGAL_FORMS = new Set([
  'LTD', 'LIMITED', 'PLC', 'LLP', 'CIC', 'INC', 'LLC', 'CO', 'BV', 'NV', 'SA', 'AG', 'AB', 'GMBH', 'SARL', 'SRL', 'SAS', 'PTY', 'AS', 'OY',
  'SPA', 'SL', 'KG', 'EU',
]);
/** Endings of one long word that make it a trading name ('PIXELWORKS', 'FIXITWARE', 'CODEHUB'): seven letters or more. */
const COMPOUND_ENDINGS = ['WORKS', 'WARE', 'TECH', 'SOFT', 'LABS', 'LAB', 'HUB', 'ZONE', 'WORLD', 'MART', 'SHOP', 'STORE', 'DIRECT', 'ONLINE', 'EXPRESS'];
/** Shops and brands, as their words in order, that look like a person's name or are one word ('JOHN LEWIS', 'TESCO'). A modest list. */
const BRANDS: readonly (readonly string[])[] = [
  ['JOHN', 'LEWIS'], ['TED', 'BAKER'], ['JACK', 'WILLS'], ['JAMES', 'VILLAS'], ['MARKS', 'SPENCER'], ['MARKS', 'AND', 'SPENCER'],
  ['LAURA', 'ASHLEY'], ['KAREN', 'MILLEN'], ['PAUL', 'SMITH'], ['ANN', 'SUMMERS'], ['ROBERT', 'DYAS'], ['HARVEY', 'NICHOLS'],
  ['DOROTHY', 'PERKINS'], ['BEN', 'SHERMAN'], ['MARTIN', 'MCCOLL'], ['HOLLAND', 'BARRETT'], ['TIM', 'HORTONS'], ['RONNIE', 'SCOTTS'],
  ['JOE', 'BROWNS'], ['JD', 'SPORTS'], ['SAINSBURY'], ['SAINSBURYS'], ['MORRISONS'], ['TESCO'], ['ASDA'], ['ALDI'], ['LIDL'], ['WAITROSE'],
  ['AMAZON'], ['ARGOS'], ['BOOTS'], ['CURRYS'], ['GREGGS'], ['PRIMARK'], ['UBER'], ['DELIVEROO'], ['JUSTEAT'], ['PAYPAL'], ['MONZO'],
  ['REVOLUT'], ['STARLING'], ['KLARNA'], ['CLEARPAY'], ['VINTED'], ['EBAY'], ['ETSY'], ['AIRBNB'], ['NETFLIX'], ['SPOTIFY'],
  ['APPLE'], ['GOOGLE'], ['STRIPE'], ['SUMUP'], ['ZETTLE'], ['SELFRIDGES'], ['HARRODS'], ['DEBENHAMS'], ['WILKO'], ['POUNDLAND'],
];

/** The base a token is a business word for, if any (as BUSINESS_BASES reads: the base itself, -IES for -Y, or a base and an ending). */
function businessBase(t: string): string | null {
  if (BUSINESS_BASES.has(t)) return t;
  if (t.endsWith('IES') && BUSINESS_BASES.has(`${t.slice(0, -3)}Y`)) return `${t.slice(0, -3)}Y`;
  for (const suffix of BUSINESS_SUFFIXES) {
    const base = t.slice(0, -suffix.length);
    // Review 2: an ending other than a plain -S needs a base of four letters or more ('INNES' is not INN + ES).
    if (t.length > suffix.length + 1 && t.endsWith(suffix) && (suffix === 'S' || base.length >= 4) && BUSINESS_BASES.has(base)) return base;
  }
  return null;
}

/** What makes a token a business word: a legal form, a business base (BUSINESS_BASES), or a trading-name ending. */
function businessKind(t: string): 'legal' | 'base' | 'compound' | null {
  if (LEGAL_FORMS.has(t)) return 'legal';
  if (businessBase(t)) return 'base';
  return t.length >= 7 && COMPOUND_ENDINGS.some((e) => t.endsWith(e) && t.length - e.length >= 3) ? 'compound' : null;
}

function businessToken(t: string): boolean {
  return businessKind(t) !== null;
}

function hasBrand(words: readonly string[]): boolean {
  return BRANDS.some((b) => words.some((_w, i) => b.every((x, j) => words[i + j] === x)));
}

/** Is any word of the payer's bank name a business word, a legal form or a known shop or brand? */
export function businessName(payer: string): boolean {
  const words = tokens(payer);
  return words.some(businessToken) || hasBrand(words);
}

const TITLES = new Set(['MR', 'MRS', 'MS', 'MISS', 'DR', 'MX']);

/**
 * The payer's bank name as a shape: 'business' (businessName: 'BLUE JAY CAFE', 'JAY BEE REFUNDS LTD', 'TOM PLUMBER', 'UBER BV',
 * 'JOHN LEWIS'), 'person' (after a title, two or three words of letters whose last is a surname of 2+ letters, or all initials: 'JAY
 * OKAFOR', 'MR JAY OKAFOR', 'J OKAFOR'), or 'other' (one word, four or more, a lone-letter surname: 'JAY', 'MR JAY O').
 */
export function payerShape(payer: string): 'person' | 'business' | 'other' {
  if (businessName(payer)) return 'business';
  const raw = fold(payer).replace(/\./g, '').split(/\s+/).filter(Boolean);
  const words = raw.length > 0 && TITLES.has(raw[0]) ? raw.slice(1) : raw;
  if (words.length < 2 || words.length > 3 || !words.every((w) => /^\p{L}[\p{L}'-]*$/u.test(w))) return 'other';
  return words[words.length - 1].length >= 2 || words.every((w) => w.length === 1) ? 'person' : 'other';
}

/** The payer's words of letters after an optional title, or null when a word is not plain letters (as payerShape reads them). */
function nameWords(payer: string): string[] | null {
  const raw = fold(payer).replace(/\./g, '').split(/\s+/).filter(Boolean);
  const words = raw.length > 0 && TITLES.has(raw[0]) ? raw.slice(1) : raw;
  return words.every((w) => /^\p{L}[\p{L}'-]*$/u.test(w)) ? words : null;
}

/** Trade words that are also ordinary surnames (re-review 2). A place or a shop ('CAFE', 'BAR', 'PLUMBING') is never one. */
const SURNAME_TRADES = new Set([
  'BAKER', 'BANKS', 'FARMER', 'PAINTER', 'BUTCHER', 'FLOWERS', 'GARDENER', 'JOINER', 'BARBER', 'HOMES', 'TRADER', 'PARTNER', 'GLAZIER',
  'CARPENTER', 'PRINTER',
]);

/**
 * Review 2: the only business sign is ONE trade word that is also an ordinary surname, as the last word of a two- or three-word name
 * ('JAY BANKS', 'JAY BAKER', 'MAX FARMER'). Still asked about the first time (it may be a trade), but a yes may remember it for the
 * friend. Never with a legal form, a brand, a trading-name ending, a company / public / money word, a shop or place word ('BLUE JAY
 * CAFE'), or a trade word anywhere but the last place.
 */
export function tradeSurnameOnly(payer: string): boolean {
  const words = nameWords(payer);
  if (!words || words.length < 2 || words.length > 3 || hasBrand(tokens(payer))) return false;
  const last = words[words.length - 1];
  return SURNAME_TRADES.has(last) && words.slice(0, -1).every((w) => businessKind(w.replace(/['-]/g, '')) === null);
}

/**
 * Follow-up to the 17.1 review: may a yes to "Is this from Max?" remember this payer name for the friend? A name shaped like a person
 * (after a title, two or three words of letters whose last is 2+ letters, or all initials), with no legal form, brand or trading-name
 * ending, and whose only business words (if any) are the friend's own first name in first place ('CHARITY OKAFOR' for Charity) or a
 * trade word that is also a surname in last place ('JAY BANKS'). Whether the first name already matches does not matter: a friend who
 * can never be sure for another reason ('JOSÉ GARCIA', 'JAY TRUST', a bacs credit) is confirmed once, not asked every time.
 */
export function confirmableName(payer: string, firstName: string): boolean {
  const words = nameWords(payer);
  if (!words || words.length < 2 || words.length > 3 || hasBrand(tokens(payer))) return false;
  if (words[words.length - 1].length < 2 && !words.every((w) => w.length === 1)) return false;
  const name = tokens(firstName)[0];
  return words.every((w, i) => {
    const kind = businessKind(w.replace(/['-]/g, ''));
    if (kind === null) return true;
    if (kind !== 'base') return false; // a legal form or a trading-name ending: never
    return (i === 0 && w === name) || (i === words.length - 1 && SURNAME_TRADES.has(w));
  });
}

/** The payer's first word after an optional title ('MRS JAY SMITH' -> 'JAY'). */
function firstWord(payer: string): string {
  const raw = fold(payer).replace(/\./g, '').split(/\s+/).filter(Boolean);
  return (TITLES.has(raw[0]) ? raw[1] : raw[0]) ?? '';
}

/**
 * Run 8 review finding 1b: is the friend's first name the payer's FIRST name (after an optional title), whole? 'JAY OKAFOR', 'MRS JAY
 * SMITH', 'jay okafor' are Jay; 'SMITH JAY', 'OKAFOR J', 'J OKAFOR' (an initial) and 'JAYDEN SMITH' are not, and 'JAMES SCOTT' is not
 * Scott. Only this (or a confirmed alias) can make rule 2 sure.
 */
export function firstNameIs(payer: string, firstName: string): boolean {
  const name = tokens(firstName)[0];
  return !!name && name.length >= 2 && firstWord(payer) === name;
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
  const first = firstWord(payer);
  return first === name || (first.length === 1 && first === name.charAt(0));
}

const RANK = { full: 0, initial: 1, none: 2 } as const;

/** Is the payer this share's person by name: the first name in first place, or a bank name confirmed for them (an alias)? */
function nameIs(payer: string, s: OpenShare): boolean {
  return firstNameIs(payer, s.name) || (s.aliases ?? []).includes(normalPayer(payer));
}

const agreement = (payer: string, s: OpenShare): 'full' | 'initial' | 'none' => (nameIs(payer, s) ? 'full' : nameAgreement(payer, s.name));

/** The share a question asks about: the name that agrees best, then the oldest split, then the reference (stable). */
function best(credit: CreditIn, list: OpenShare[]): OpenShare {
  return [...list].sort((a, b) => RANK[agreement(credit.payer, a)] - RANK[agreement(credit.payer, b)]
    || a.createdAt.localeCompare(b.createdAt) || a.ref.localeCompare(b.ref))[0];
}

/** Shares a credit on `date` can pay: made on or before that day and at most SPLIT_MATCH_DAYS before it, with something left. */
export function sharesFor(date: IsoDay, shares: readonly OpenShare[]): OpenShare[] {
  const from = addDays(date, -SPLIT_MATCH_DAYS);
  return shares.filter((s) => s.leftMinor > 0 && s.createdDay <= date && s.createdDay >= from);
}

/** Which share (if any) one credit pays. See the note at the top (rules 1 and 2, and the asks). */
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

  const shape = payerShape(credit.payer);
  // 2. The exact amount left on a share. Two shares of that amount: asked, whoever sent it.
  const exact = shares.filter((s) => s.leftMinor === credit.amount);
  if (exact.length > 1) return { kind: 'ask', share: best(credit, exact), why: 'two' };
  if (exact.length === 1) {
    const share = exact[0];
    const aliased = (share.aliases ?? []).includes(normalPayer(credit.payer));
    // A shop or bill in the person's own history is never sure, even by a remembered name (review 1c).
    if (credit.seen) return { kind: 'ask', share, why: 'business' };
    // A business-shaped payer is never sure by name or amount (run 7 tester defect 1): "Is this from Jay?" is asked instead. The one
    // exception (review 2): a name whose only business sign is a trade word as its surname, which the person confirmed for this friend.
    if (shape === 'business' && !(aliased && confirmableName(credit.payer, share.name))) return { kind: 'ask', share, why: 'business' };
    if (!share.spendKnown) return { kind: 'ask', share, why: 'spend_lost' };
    // Owner answer 146, only on a bank transfer from a person (re-review 3: never a bacs credit, which is pay or a payout): a payer whose
    // first name is the friend's, by both "is this a person?" rules, or a name the person confirmed for them, is sure; anyone else asks.
    // A name the person confirmed for this friend is sure on any credit kind, a bacs credit too (the 17.1 review follow-up): it is that
    // exact name, and they said it is theirs.
    const byName = shape === 'person' && firstNameIs(credit.payer, share.name) && credit.person === true;
    // Review of the follow-up, finding 3: on a bacs credit a remembered name is sure only with a full first name ('MAX POWER'), never
    // initials ('J SMITH': too many payers share them).
    const aliasSure = aliased && (credit.transfer === true || firstWord(credit.payer).length >= 2);
    return aliasSure || (credit.transfer === true && byName) ? { kind: 'sure', share } : { kind: 'ask', share, why: 'name' };
  }

  // 3. Part of a share, from someone whose name at least starts the same (a part amount from anyone at all would be any small credit).
  // Never from a business-shaped payer: its credit goes to the normal money-in rules.
  if (shape === 'business') return { kind: 'none' };
  const part = shares.filter((s) => credit.amount < s.leftMinor && agreement(credit.payer, s) !== 'none');
  if (part.length > 0) return { kind: 'ask', share: best(credit, part), why: 'part' };
  return { kind: 'none' };
}

/** Is this a "Is this from Max?" question (CHECK_WHYS)? */
export function isCheckAsk(a: Pick<SplitAsk, 't' | 'why'>): boolean {
  return a.t === 'match' && a.why !== undefined && CHECK_WHYS.has(a.why);
}

/**
 * Does a yes to this question teach Stash a bank name for the friend ("Max pays as A SMITH")? Only for "Is this from Max?" about the whole
 * share, from a name confirmableName allows (person-shaped; a business word only as the friend's own first name or a surname trade),
 * even when its first name already matches. FAIL-SAFE: a legal form, a brand, a trading-name ending, any other business word, or a name
 * the history shows as a shop (`nb`), is never remembered, nor a part amount.
 */
export function aliasLearned(a: Pick<SplitAsk, 't' | 'why' | 'payer' | 'name' | 'amt' | 'left'> & Partial<Pick<SplitAsk, 'nb'>>): boolean {
  if (!isCheckAsk(a) || !a.payer || a.amt !== a.left || a.nb) return false;
  return confirmableName(a.payer, a.name);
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
  cur: CurrencyCode;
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
  /** match: the payer was seen in the history as a shop or bill (CreditIn.seen): a yes never remembers it as the friend. */
  nb?: boolean;
  /** Run 8 review finding 2: the id of the message that carried this question (its own "?" never closes the 24-hour answer window). */
  m?: string;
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

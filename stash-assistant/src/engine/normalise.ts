// Turn raw bank text into a stable payer/merchant key, and spot people.
// 'UBER *EATS 8H2K' -> 'UBER EATS', 'SPOTIFY P1A2B3' -> 'SPOTIFY',
// 'ACME LTD SALARY' -> 'ACME LTD', 'APPLE.COM/BILL' + 'Apple Music' -> 'APPLE MUSIC'.
// Pure: no I/O, no clock.
import type { Txn } from '../types';
import { lookupMerchant } from '../fixtures/merchants';

/** The bank's own words before a name ("CARD PAYMENT TO", "VIS", "POS"): upper case, at the start of the text. */
export const BANK_PREFIX = new RegExp(
  '^(?:(?:CARD )?PAYMENT (?:TO|FROM)|FASTER PAYMENTS? RECEIVED(?: FROM)?|FASTER PAYMENTS?(?: (?:TO|FROM))?|STANDING ORDER(?: (?:TO|FROM))?|' +
  'DIRECT DEBIT(?: (?:TO|FROM))?|BANK TRANSFER(?: (?:TO|FROM))?|TRANSFER (?:TO|FROM)|BACS(?: CREDIT)?|' +
  'BGC|FPI|FPO|FP|STO|DD|CRV|POS|VIS|CD)\\s+',
);

/** Card descriptors that hide the real service; the bank's counterparty names it. */
const PROCESSOR = /^(?:APPLE\.COM\/BILL|ITUNES\.COM\/BILL|GOOGLE\s*\*|PAYPAL\s*\*|PP\s*\*|SQ\s*\*|AMZN\s|PAYMENT\b)/i;

const TRAILING_NOISE = new Set(['GB', 'GBR', 'LONDON']);
/**
 * Live retest, 3 Dec 2026 (Monzo through Fena writes "Transport for London"): the trailing place was dropped and the name read
 * "Transport For". A place after a joining word is part of the name ("TRANSPORT FOR LONDON", "UNIVERSITY OF LONDON"), never noise.
 */
const JOINING_WORDS = new Set(['FOR', 'OF', 'AND', '&', 'THE', 'AT', 'IN', 'DE', 'TO']);
/**
 * REFUND_WORDS: the ONE list of words that say money in is money back (task 2.2), read by the TrueLayer adapter (a refund at the
 * door), engine/moves.ts (a card credit that is not a payment) and engine/refunds.ts (dropped to find the merchant). Upper case.
 */
export const REFUND_WORDS = /\b(?:REFUND(?:ED|S)?|REVERSAL|REVERSED|RVSL|RETURN(?:ED|S)?|CHARGEBACK)\b/;
/** ' REF DINNER', ' REFERENCE 4412', ' REF: X' at the end, after a name: the payment's reference. */
const PAYMENT_REFERENCE = /(?<=\S)\s+REF(?:ERENCE)?\b.*$/;
const SUFFIX_WORDS = /\s+(?:SALARY|WAGES|PAYROLL)$/;

/**
 * The month named in a bill reference: 'RENT MAR', 'COUNCIL TAX NOV 26', 'RENT MARCH 2026'. The month is part of the
 * reference, not of the bill's name, so six months of rent is ONE bill (task 2.2 rule MONTH_WORD_RULE: stripped only at the end, only after a bill word or beside a year).
 */
const MONTH_WORD = /^(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC|JANUARY|FEBRUARY|MARCH|APRIL|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)$/;
const MONTH_WITH_YEAR = /^(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[/.\-']\d{2,4}$/;
const YEAR_TOKEN = /^(?:'?\d{2}|\d{4})$/;
/** Words that make the rest of the text a bill's name, so a month after it is the billing month. */
export const BILL_REFERENCE_WORDS = new Set([
  'RENT', 'MORTGAGE', 'LANDLORD', 'LETTINGS', 'COUNCIL', 'TAX', 'WATER', 'GAS', 'ELECTRIC', 'ELECTRICITY', 'ENERGY', 'INSURANCE',
  'BROADBAND', 'INTERNET', 'PHONE', 'MOBILE', 'LICENCE', 'LICENSE', 'TV', 'SERVICE', 'CHARGE', 'GROUND', 'LEASE', 'FEES', 'FEE',
  'SUBSCRIPTION', 'MEMBERSHIP', 'GYM', 'NURSERY', 'CHILDCARE', 'PARKING', 'STORAGE', 'HALLS', 'SCHOOL', 'INSTALMENT', 'INSTALMENTS',
  'LOAN', 'STUDENT', 'PCP', 'HIRE', 'PURCHASE', 'BILL', 'BILLS',
]);

/** Pay words: a month beside one is the pay month ('ACME LTD SALARY JUN', 'SALARY NOV 2026 ACME NIG LTD', 'MAY SALARY'). */
const PAY_WORDS = new Set(['SALARY', 'WAGES', 'WAGE', 'PAYROLL']);
/** A month word ('JUL', 'AUGUST') or a month with its year ('JUL/26', 'NOV-2026'). Upper case. */
export const isMonth = (tok: string): boolean => MONTH_WORD.test(tok) || MONTH_WITH_YEAR.test(tok);

/** Markers a bank adds after the name on a payment ('J SMITH FP 10/11/26 14:32'): they are never part of who it is with. */
const BANK_REF_TOKENS = new Set(['FP', 'FPI', 'FPO', 'BGC', 'CHAPS', 'BACS']);

/**
 * Drops the month beside a pay word, wherever it is (MONTH_WORD_RULE for pay): next to SALARY, WAGES or PAYROLL, or at either
 * end of the text next to PAY. 'SARAH MAY', 'APRIL JONES' and 'JUNE BURGER' have no pay word beside the month and stay.
 */
function dropPayMonths(kept: string[]): string[] {
  if (!kept.some((w) => PAY_WORDS.has(w) || w === 'PAY')) return kept;
  const edge = (i: number) => i === 0 || i === kept.length - 1;
  return kept.filter((tok, i) => {
    if (!isMonth(tok)) return true;
    const near = [kept[i - 1], kept[i + 1]];
    if (near.some((w) => w !== undefined && PAY_WORDS.has(w))) return false;
    return !(edge(i) && near.some((w) => w === 'PAY'));
  });
}

/**
 * Drops a month (and year) word at the end of a bill reference. Safe by construction: only the LAST word, never the first,
 * and only after a bill word ('RENT', 'COUNCIL TAX', a known bill or subscription) or with a year beside it: 'SARAH MAY' stays.
 */
function stripMonthWord(kept: string[], rawTokens: string[]): string[] {
  if (kept.length < 2) return kept;
  const last = kept[kept.length - 1];
  const head = kept.slice(0, -1);
  if (MONTH_WITH_YEAR.test(last)) return head;
  if (!MONTH_WORD.test(last)) return kept;
  const at = rawTokens.lastIndexOf(last);
  const yearBeside = at >= 0 && YEAR_TOKEN.test(rawTokens[at + 1] ?? '');
  const billHead = head.some((w) => BILL_REFERENCE_WORDS.has(w)) || !!lookupMerchant(head.join(' '))?.kind;
  // Months that are also names (May, June, April, Mar...) make this check necessary for every month alike.
  if (!billHead && !yearBeside) return kept;
  return head;
}

function isNoiseToken(tok: string): boolean {
  if (/^\d+$/.test(tok)) return true;                                  // 3317
  if (/^\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?$/.test(tok)) return true; // 14/03
  if (/^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{4,}$/.test(tok)) return true;      // 8H2K, P1A2B3
  if (/^(?=.*\d)[A-Z0-9-]{5,}$/.test(tok)) return true;                // 12345-6
  return false;
}

function clean(raw: string): string {
  let s = raw.toUpperCase().replace(/\*/g, ' ').replace(/[,;:'"`]/g, '').replace(/\s+/g, ' ').trim();
  s = s.replace(BANK_PREFIX, '');
  // The payment's reference says what this one payment was for, not who it is with ('J SMITH REF DINNER', 'FROM J SMITH REF
  // RENT'): dropped, so a friend's money has the friend's key (and is asked about, task 2.2 item 4), whatever they typed.
  s = s.replace(PAYMENT_REFERENCE, '').replace(/^FROM\s+(?=\S)/, '') || s;
  s = s.replace(/\s+\d+\s+OF\s+\d+$/, '').replace(/\s+\d+\/\d+$/, '');
  const tokens = s.split(' ').filter(Boolean);
  let kept = tokens.filter((tok, i) => i === 0 || !(isNoiseToken(tok) || BANK_REF_TOKENS.has(tok)));
  while (kept.length > 1 && TRAILING_NOISE.has(kept[kept.length - 1]) && !JOINING_WORDS.has(kept[kept.length - 2])) kept.pop();
  kept = stripMonthWord(dropPayMonths(kept), tokens);
  let out = kept.join(' ');
  const stripped = out.replace(SUFFIX_WORDS, '');
  if (stripped) out = stripped;
  return out;
}

/** "To <name>" / "From <name>": a bank's wording for a transfer, before the name the provider also gives as the counterparty. */
const TO_FROM_PARTY = /^\s*(?:to|from)\s+(?=\S)/i;

/**
 * The payer or merchant name as the bank wrote it, cleaned of bank prefixes and card references, WITHOUT the merchant
 * library's grouping ('SHELL 4412' -> 'SHELL', 'BP CONNECT 1234' -> 'BP CONNECT', where normaliseKey gives both 'PETROL').
 */
export function merchantName(t: Pick<Txn, 'description' | 'counterparty'>): string {
  let source = t.description ?? '';
  const cp = t.counterparty?.trim();
  if (cp && (PROCESSOR.test(source.trim()) || !source.trim())) source = cp;
  // Lunch Flow review, 2 Dec 2026 (Chase UK writes a transfer as "To Junaid Dikko" / "From A Usman" and the provider names the same
  // person as the counterparty): the name is who it is with, without the bank's "To". It was keyed "TO JUNAID DIKKO", so one person had
  // two keys (money out and money in) and a three-word name ("TO ASMA YAHAYA SANI", four words) was not read as a person at all.
  else if (cp && TO_FROM_PARTY.test(source) && source.trim().replace(TO_FROM_PARTY, '').trim().toLowerCase() === cp.toLowerCase()) source = cp;
  return clean(source);
}

/** Stable key for a transaction's payer or merchant. */
export function normaliseKey(t: Pick<Txn, 'description' | 'counterparty'>): string {
  const cleaned = merchantName(t);
  // A bank transfer to or from someone whose name happens to contain a shop's
  // name ('LEON SMITH', 'R COSTA') is a person, never the shop.
  const type = (t as Partial<Txn>).type;
  if ((type === 'faster_payment' || type === 'standing_order') && (isFamilyKey(cleaned) || looksLikePersonName(cleaned))) return withoutPaymentReference(cleaned);
  const info = lookupMerchant(cleaned);
  // Everyday merchants and subscriptions get their canonical key so card refs
  // ('AMAZON.CO.UK*2K4LM', 'SHELL 4412') never split one merchant into many.
  if (info && (info.kind === undefined || info.kind === 'subscription')) return info.key;
  return cleaned;
}

/**
 * Words people type as the reference on a payment to or from a friend ('J SMITH BIRTHDAY', 'K AHMED THANKS'). They say what this
 * one payment was for, not who it is with, so a person's key is the same on every payment and an answer about them is remembered.
 * Only the third word of a three-word name, and only these words (never RENT or BILLS: those say what the payment is).
 */
const PAYMENT_REFERENCE_WORDS = new Set([
  'BIRTHDAY', 'BDAY', 'DINNER', 'LUNCH', 'BREAKFAST', 'DRINKS', 'FOOD', 'PIZZA', 'TAKEAWAY', 'GROCERIES', 'SHOPPING', 'TAXI', 'UBER', 'FUEL',
  'PETROL', 'TICKETS', 'TICKET', 'HOLIDAY', 'TRIP', 'GIFT', 'PRESENT', 'XMAS', 'CHRISTMAS', 'WEDDING', 'THANKS', 'THANK', 'CHEERS',
  'SPLIT', 'SHARE', 'BACK', 'PAYBACK', 'REPAYMENT', 'LOAN', 'CASH', 'MONEY', 'FOR', 'REF', 'REFERENCE', 'PAYMENT', 'TRANSFER', 'EBAY', 'DEPOSIT',
  'FAMILY', 'FRIEND', 'HELP', 'SORRY', 'OWED', 'DEBT', 'CINEMA', 'GIG', 'MATCH', 'FOOTBALL', 'GYM', 'PARTY', 'NIGHT', 'WEEKEND',
]);

function withoutPaymentReference(name: string): string {
  const words = name.split(' ');
  return words.length === 3 && PAYMENT_REFERENCE_WORDS.has(words[2]) ? words.slice(0, 2).join(' ') : name;
}

/** Lowercase slug for ids: 'ACME LTD' -> 'acme_ltd'. */
export function slugKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** 'R JONES' -> 'R Jones', 'BEAN THERE CAFE LTD' -> 'Bean There Cafe Ltd'. */
export function titleCaseKey(key: string): string {
  return key
    .toLowerCase()
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

const FAMILY = new RegExp(
  '^(?:MY )?(?:MUM|MUMMY|MOM|MOTHER|DAD|DADDY|FATHER|PARENTS?|MUM (?:AND|&|/) DAD|MUM/DAD|NAN|NANA|NANNA|NANNY|' +
  'GRAN|GRANNY|GRANDAD|GRANDMA|GRANDPA|GRANDMOTHER|GRANDFATHER|BRO|BROTHER|SIS|SISTER|AUNT|AUNTY|UNCLE|PARENT|FAMILY)' +
  '(?: (?:ALLOWANCE|POCKET MONEY|TOP UP|MONEY))?$',
);

/** MUM, DAD, PARENTS, NAN, GRAN, MUM AND DAD... */
export function isFamilyKey(key: string): boolean {
  return FAMILY.test(key.toUpperCase().replace(/\s+/g, ' ').trim());
}

const ORG_WORDS = new Set([
  'LTD', 'LIMITED', 'PLC', 'LLP', 'LP', 'INC', 'CORP', 'CO', 'COMPANY', 'BANK', 'CAFE', 'RESTAURANT', 'SHOP',
  'STORES', 'STORE', 'SERVICES', 'SOLUTIONS', 'GROUP', 'HOLDINGS', 'COUNCIL', 'TAX', 'RENT', 'MORTGAGE',
  'INSURANCE', 'ENERGY', 'WATER', 'GAS', 'FINANCE', 'LETTINGS', 'ESTATES', 'PROPERTIES', 'PROPERTY', 'HOMES',
  'HOUSING', 'TRUST', 'ASSOCIATION', 'SOCIETY', 'CHARITY', 'SCHOOL', 'COLLEGE', 'UNIVERSITY', 'GYM', 'FITNESS',
  'MOBILE', 'MEDIA', 'PAYMENTS', 'PAYMENT', 'SAVINGS', 'ACCOUNT', 'TRANSFER', 'SALARY', 'WAGES', 'PAYROLL',
  'CASH', 'WITHDRAWAL', 'HALLS', 'MEMBERSHIP', 'CLUB', 'UK', 'GB', 'DIRECT', 'ONLINE', 'PAY', 'CARD', 'TRAVEL',
  'CHARGE', 'CH', 'STUDENT', 'LOAN', 'LOANS', 'CREDIT', 'POT', 'ISA', 'BILL', 'BILLS', 'SUPERMARKET', 'MARKET',
  // (New-user review, 3 Dec 2026: a short-term lender, "Wage Day Advance", was listed as money "sent to people".)
  'ADVANCE', 'WAGE', 'PAYDAY', 'LENDING', 'LENDER', 'LENDERS',
]);
const TITLES = new Set(['MR', 'MRS', 'MS', 'MISS', 'DR', 'MX']);

/** Legal forms and public-sector markers: a name with one of these is an organisation, whatever else it says. */
const LEGAL_FORMS = new Set(['LTD', 'LIMITED', 'PLC', 'LLP', 'LP', 'INC', 'CORP', 'LLC', 'CIC', 'ORG', 'GOV', 'GOVUK']);
/** The departments and agencies that pay benefits and pensions. */
const AGENCIES = new Set(['DWP', 'HMRC', 'NHS', 'SLC', 'DVLA', 'TFL']);
/** Benefit codes: they mark an organisation only beside an agency ('DWP UC', 'NHS BSA') or standing alone ('UC'); 'PIP JONES' is a person. */
const BENEFIT_CODES = new Set(['UC', 'PIP', 'ESA', 'JSA', 'DLA', 'CSA', 'BSA']);
/** Words that are only SOMETIMES an organisation word ('TRUST', 'HOMES', 'STATE', 'CO', 'POTS', 'SAVER' are also surnames): they count only with another organisation signal. */
const PUBLIC_PAYER_WORDS = new Set([
  'DEPARTMENT', 'MINISTRY', 'AUTHORITY', 'BENEFIT', 'BENEFITS', 'PENSION', 'PENSIONS', 'REVENUE', 'CUSTOMS', 'UNIVERSAL', 'HOSPITAL',
  'ENTERPRISE', 'ENTERPRISES', 'SAVER', 'SAVERS', 'VAULT', 'NIG', 'NIGERIA', 'FEDERAL', 'STATE', 'POTS',
]);

const isInitial = (w: string): boolean => w.length === 1;
const noVowel = (w: string): boolean => w.length >= 3 && /^[A-Z]+$/.test(w) && !/[AEIOUY]/.test(w);

const CARD_COMPANY = /^(?:AMERICAN EXP(?:RESS)?|AMEX|CAPITAL ONE|BARCLAYCARD|MBNA|VANQUIS|NEWDAY)\b/;

/**
 * The text names an organisation, not a person. In order: a legal form or agency (LTD, PLC, ORG, GOV, HMRC, DWP, NHS) is one;
 * a benefit code alone is one; a name shaped like a person (initials then one word: 'J PIP', 'MRS D SAVER', 'K STATE', 'M CO',
 * 'MR J SMTH') is not, whatever the last word is; otherwise an acronym with no vowel (never right after a title) or an
 * organisation word (COUNCIL, GAS, RENT, TRUST...) makes it one. 'PIP JONES' and 'ESA KOSKINEN' are people.
 */
export function isOrganisationName(name: string): boolean {
  const all = name.toUpperCase().replace(/\./g, '').split(/\s+/).filter(Boolean);
  const titled = all.length > 0 && TITLES.has(all[0]);
  const words = titled ? all.slice(1) : all;
  if (words.some((w) => LEGAL_FORMS.has(w) || AGENCIES.has(w))) return true;
  // Card companies a card bill is paid to by bank transfer ("To AMERICAN EXP 3773", "To Capital One"): two plain words, but never a
  // person (Lunch Flow review, 2 Dec 2026: a card repayment was listed as money "sent to people").
  if (CARD_COMPANY.test(words.join(' '))) return true;
  if (words.length === 1 && BENEFIT_CODES.has(words[0])) return true;
  if (words.length >= 2 && words.slice(0, -1).every(isInitial)) return false;
  return words.some((w, i) => ORG_WORDS.has(w) || PUBLIC_PAYER_WORDS.has(w) || (noVowel(w) && !(i === 0 && titled)));
}

/** Words that make a name a company or a public body (not the generic bank wording like ONLINE or PAYMENT that ORG_WORDS also holds). */
const COMPANY_WORDS = new Set([
  'LTD', 'LIMITED', 'PLC', 'LLP', 'LP', 'INC', 'CORP', 'CO', 'COMPANY', 'GROUP', 'HOLDINGS', 'SERVICES', 'SOLUTIONS', 'STORES', 'STORE',
  'SHOP', 'CAFE', 'RESTAURANT', 'LETTINGS', 'ESTATES', 'PROPERTIES', 'PROPERTY', 'HOMES', 'HOUSING', 'TRUST', 'ASSOCIATION', 'SOCIETY',
  'CHARITY', 'SCHOOL', 'COLLEGE', 'UNIVERSITY', 'GYM', 'FITNESS', 'COUNCIL', 'MEDIA', 'SUPERMARKET', 'MARKET', 'FINANCE', 'INSURANCE',
  'ENERGY', 'WATER', 'GAS', 'MORTGAGE', 'TRAVEL', 'ENTERPRISE', 'ENTERPRISES', 'DEPARTMENT', 'MINISTRY', 'AUTHORITY', 'HMRC', 'DWP',
  'NHS', 'SLC', 'DVLA', 'TFL', 'GOV', 'GOVUK', 'ORG', 'LLC', 'CIC', 'NIG', 'NIGERIA', 'BENEFIT', 'BENEFITS', 'PENSION', 'PENSIONS',
]);

/** The text names a company, shop, public body or bill payer (LTD, PLC, COUNCIL, HMRC...): money to it is spending, never a move to the user's own account. */
export function isCompanyName(name: string): boolean {
  return name.toUpperCase().replace(/\./g, '').split(/\s+/).filter(Boolean)
    .some((w) => COMPANY_WORDS.has(w) || (w.length >= 3 && /^[A-Z]+$/.test(w) && !/[AEIOUY]/.test(w)));
}

const NOT_IN_A_NAME = new Set(['FOR', 'OF', 'AND', 'THE', 'AT', 'TO', 'FROM', 'WITH']);
function looksLikePersonName(key: string): boolean {
  const words = key.toUpperCase().replace(/\./g, '').split(' ').filter(Boolean);
  if (words.length && TITLES.has(words[0])) words.shift();
  if (words.length < 2 || words.length > 3) return false;
  if (isOrganisationName(words.join(' '))) return false;
  // (Live retest, 3 Dec 2026: a 10p credit from "Transport for London" read as a person. A joining word is in no person's name.)
  if (words.some((w) => NOT_IN_A_NAME.has(w))) return false;
  if (!words.every((w) => /^[A-Z][A-Z'-]*$/.test(w))) return false;
  // Initials alone ('B S A') are a name too: asked about, never silently counted. Otherwise the surname is a word.
  return words[words.length - 1].length >= 2 || words.every(isInitial);
}

/** The text names a person ('J SMITH', 'MUM'), not a company or a shop. The bank's payment type is not looked at. */
export function looksLikePerson(t: Pick<Txn, 'description' | 'counterparty'>): boolean {
  const name = merchantName(t);
  return !!name && (isFamilyKey(name) || looksLikePersonName(name));
}

/**
 * True for faster payments and standing orders to or from what looks like a
 * person ('J SMITH', 'K AHMED', 'R JONES', 'MUM'): not a company, not a known merchant.
 */
export function isPersonToPerson(t: Txn): boolean {
  if (t.type !== 'faster_payment' && t.type !== 'standing_order') return false;
  const key = normaliseKey(t);
  if (!key) return false;
  if (isFamilyKey(key) || looksLikePersonName(key)) return true; // a name wins over a shop match ('R COSTA')
  return false;
}

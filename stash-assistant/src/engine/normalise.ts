// Turn raw bank text into a stable payer/merchant key, and spot people.
// 'UBER *EATS 8H2K' -> 'UBER EATS', 'SPOTIFY P1A2B3' -> 'SPOTIFY',
// 'ACME LTD SALARY' -> 'ACME LTD', 'APPLE.COM/BILL' + 'Apple Music' -> 'APPLE MUSIC'.
// Pure: no I/O, no clock.
import type { Txn } from '../types';
import { lookupMerchant } from '../fixtures/merchants';

const BANK_PREFIX = new RegExp(
  '^(?:(?:CARD )?PAYMENT (?:TO|FROM)|FASTER PAYMENTS?(?: (?:TO|FROM))?|STANDING ORDER(?: (?:TO|FROM))?|' +
  'DIRECT DEBIT(?: (?:TO|FROM))?|BANK TRANSFER(?: (?:TO|FROM))?|TRANSFER (?:TO|FROM)|BACS(?: CREDIT)?|' +
  'BGC|FPI|FPO|FP|STO|DD|CRV|POS|VIS|CD)\\s+',
);

/** Card descriptors that hide the real service; the bank's counterparty names it. */
const PROCESSOR = /^(?:APPLE\.COM\/BILL|ITUNES\.COM\/BILL|GOOGLE\s*\*|PAYPAL\s*\*|PP\s*\*|SQ\s*\*|AMZN\s|PAYMENT\b)/i;

const TRAILING_NOISE = new Set(['GB', 'GBR', 'LONDON']);
const SUFFIX_WORDS = /\s+(?:SALARY|WAGES|PAYROLL)$/;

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
  s = s.replace(/\s+\d+\s+OF\s+\d+$/, '').replace(/\s+\d+\/\d+$/, '');
  const tokens = s.split(' ').filter(Boolean);
  const kept = tokens.filter((tok, i) => i === 0 || !isNoiseToken(tok));
  while (kept.length > 1 && TRAILING_NOISE.has(kept[kept.length - 1])) kept.pop();
  let out = kept.join(' ');
  const stripped = out.replace(SUFFIX_WORDS, '');
  if (stripped) out = stripped;
  return out;
}

/**
 * The payer or merchant name as the bank wrote it, cleaned of bank prefixes and card references, WITHOUT the merchant
 * library's grouping ('SHELL 4412' -> 'SHELL', 'BP CONNECT 1234' -> 'BP CONNECT', where normaliseKey gives both 'PETROL').
 */
export function merchantName(t: Pick<Txn, 'description' | 'counterparty'>): string {
  let source = t.description ?? '';
  const cp = t.counterparty?.trim();
  if (cp && (PROCESSOR.test(source.trim()) || !source.trim())) source = cp;
  return clean(source);
}

/** Stable key for a transaction's payer or merchant. */
export function normaliseKey(t: Pick<Txn, 'description' | 'counterparty'>): string {
  const cleaned = merchantName(t);
  // A bank transfer to or from someone whose name happens to contain a shop's
  // name ('LEON SMITH', 'R COSTA') is a person, never the shop.
  const type = (t as Partial<Txn>).type;
  if ((type === 'faster_payment' || type === 'standing_order') && (isFamilyKey(cleaned) || looksLikePersonName(cleaned))) return cleaned;
  const info = lookupMerchant(cleaned);
  // Everyday merchants and subscriptions get their canonical key so card refs
  // ('AMAZON.CO.UK*2K4LM', 'SHELL 4412') never split one merchant into many.
  if (info && (info.kind === undefined || info.kind === 'subscription')) return info.key;
  return cleaned;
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
]);
const TITLES = new Set(['MR', 'MRS', 'MS', 'MISS', 'DR', 'MX']);

function looksLikePersonName(key: string): boolean {
  const words = key.toUpperCase().replace(/\./g, '').split(' ').filter(Boolean);
  if (words.length && TITLES.has(words[0])) words.shift();
  if (words.length < 2 || words.length > 3) return false;
  if (words.some((w) => ORG_WORDS.has(w))) return false;
  if (!words.every((w) => /^[A-Z][A-Z'-]*$/.test(w))) return false;
  return words[words.length - 1].length >= 2;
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

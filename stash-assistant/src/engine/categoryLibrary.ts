// The category library: bank wording -> category, learned once and reused, per country.
//
// Banks word the same shop many ways, and Mono (Nigeria) sends no categories at
// all. The first time Stash sees a description it can't place with its own rules,
// it asks the AI once and keeps the answer here, keyed by country and the cleaned
// wording (normaliseKey), so the next user in that country with the same shop gets
// it from the library with no AI call.
//
// Three kinds of answer, kept apart (task 2.5):
//  - A USER'S OWN ANSWER ("that's food") lives with that user only (their `rules`, UserState.rules). It applies to them at once and is
//    never read by anyone else. It reaches other users only through PROMOTION: PROMOTION_MIN_USERS distinct users in the same country
//    gave the same category for the same key, and the most recent answer on that key is that category (a later disagreement withdraws
//    it). The votes are kept with their user ids, so a deleted user's votes can be taken back (forgetUser).
//  - A PROMOTED answer is the shared result of that rule. It beats an AI label.
//  - An AI LABEL is shared per country, only at or above MIN_AI_CONFIDENCE, only when the key is a merchant (SHAREABLE below).
//
// Privacy and the safe direction (RULES.md): a key that is too specific is safe (one more question, one more AI call); a key that is too
// broad (one answer applied to another payee, or a person's name written to a shared file) is unsafe. Every rule below that decides
// whether a key may be shared falls toward NOT sharing when unsure.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AnswerRule, Category, CategoriseItem, CountryCode, DescriptionKind, IsoTime, LlmClient, Txn, TxnType } from '../types';
import { categorise } from './categorise';
import { lookupMerchant } from '../fixtures/merchants';
import { isCompanyName, isFamilyKey, isPersonToPerson, looksLikePerson, normaliseKey } from './normalise';

export interface LibraryEntry {
  category: Category;
  kind: DescriptionKind;
  /** 'ai': a model label. 'user': an answer promoted from PROMOTION_MIN_USERS users in this country (never one user's answer). */
  source: 'ai' | 'user';
  confidence: number;
  /** How many times a lookup used it. */
  hits: number;
  /** The cleaned merchant wording it was learned from (the key itself). Never a raw bank description. */
  example: string;
  country: CountryCode;
  updatedAt: IsoTime;
  /** A promoted entry: the ids of the users who gave this answer, so a deleted user's part can be taken back. */
  contributors?: string[];
}

/** One user's answer on one key: the user's latest answer replaces their earlier one, so a user counts once. */
interface Vote { category: Category; at: IsoTime }

export interface CategoryLibrary {
  /** The SHARED answer for this key in this country: a promoted user answer, else an AI label. Never one user's own answer. */
  get(key: string, country: CountryCode): LibraryEntry | undefined;
  /**
   * Saves an AI label (source 'ai' only; anything else is ignored). Kept only when it is safe to share (see shareableAiLabel):
   * a merchant, confident enough, from a card or direct debit, and not a person's name or an account. A promoted user answer is
   * never replaced by it.
   */
  set(key: string, entry: Omit<LibraryEntry, 'hits' | 'contributors'> & { hits?: number; bankType?: TxnType; /** The provider said card (Txn.cardProven is not false). Unset = unproven. */ cardProven?: boolean }): void;
  /**
   * Records one user's category answer toward promotion. Nothing is stored unless the key is safe to share (shareableUserKey).
   * Returns true when the answer was recorded.
   */
  recordAnswer(a: { userId: string; country: CountryCode; key: string; category: Category; at: IsoTime; bankTypes?: readonly TxnType[] }): boolean;
  /** Takes back everything one user contributed (delete / re-sign-up). Returns how many answers were removed. */
  forgetUser(userId: string): number;
  /** The users whose answers back the promoted entry for this key (empty when it is not promoted). */
  contributors(key: string, country: CountryCode): string[];
  /** Counts a use (in memory; saved with the next write). */
  touch(key: string, country: CountryCode): void;
  /** Entries a lookup can return: AI labels and promoted answers. */
  size(): number;
  entries(): [string, LibraryEntry][];
}

export const CATEGORIES: Category[] = [
  'Food', 'Transport', 'Housing', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Subscriptions', 'Savings', 'Other',
];

/** AI answers below this are not trusted: the item stays uncategorised and becomes a question. */
export const MIN_AI_CONFIDENCE = 0.6;
/**
 * PROMOTION_MIN_USERS (N): how many distinct users in one country must give the same category for the same key before it reaches
 * other users. OWNER QUESTION: 3 is the default. Higher is safer (fewer wrong spreads, slower learning); 1 would be the old behaviour.
 */
export const PROMOTION_MIN_USERS = 3;
/** The file format. 1: one shared map keyed by wording only (no country, one user's answers shared). 2: per country, with votes. */
export const LIBRARY_FILE_VERSION = 2;
/** The rules' confidence at or above which the library and AI are not consulted: an answer rule (1) or the merchant table (0.95). Keyword guesses (0.7) still go to the library. */
const RULES_GOOD_ENOUGH = 0.9;
/** Descriptions sent per AI call. */
const BATCH = 40;

// CA and US (NORTH_AMERICA_BANKS_ENABLED): their own rows, like GB and NG; a Canadian's answer never reaches a UK user or the other way.
const COUNTRIES: readonly CountryCode[] = ['GB', 'NG', 'CA', 'US'];
const isCountry = (c: unknown): c is CountryCode => c === 'GB' || c === 'NG' || c === 'CA' || c === 'US';
const isCategory = (c: unknown): c is Category => typeof c === 'string' && (CATEGORIES as string[]).includes(c);

// ---------------------------------------------------------------------------
// Which keys may be shared
// ---------------------------------------------------------------------------

/**
 * SHAREABLE_BANK_TYPES: only a card payment or a direct debit is a payment to a merchant. A faster payment, standing order, bacs
 * payment or transfer may be to a person or to the user's own account, so its key is never shared. SAFE DIRECTION: any other or
 * unknown payment type keeps the key with the one user.
 */
const SHAREABLE_BANK_TYPES: ReadonlySet<TxnType> = new Set<TxnType>(['card', 'direct_debit']);
/** Longest key shared: a longer text is probably a sentence or a reference, not a merchant. */
const MAX_SHARED_KEY = 60;
/** Wording of a transfer or an own-account move: a key with one of these words is a transfer key, never a merchant. */
const TRANSFER_WORDS = /\b(?:TRANSFERS?|TRF|TFR|NIP|FASTER|STANDING|SORT|ACCOUNT|ACCT|A\/C|OWN|SELF|MYSELF|SAVINGS?|POTS?|ISA|PAYMENTS?|REF|REFERENCE|ONLINE|SENT|OUTWARD|INWARD|CHAPS|BACS|FPO|FPI)\b|^(?:TO|FROM)\s/;

/**
 * HARD_PRIVATE_KEY: a key that carries an account number, sort code, NUBAN, phone number, email or web address, that is transfer
 * wording, or that names family, is NEVER shared, whatever else is true. SAFE DIRECTION: not sharing (one more question). It
 * reads the key only, so it holds however the key reached the library.
 */
export function isHardPrivateKey(key: string): boolean {
  if (!key || key.length < 2 || key.length > MAX_SHARED_KEY) return true;
  if (/[@\u0000-\u001f]/.test(key) || /https?:|www\./i.test(key)) return true;
  const digits = key.replace(/\D/g, '').length;
  // Sort code (20-45-45), account number (8), NUBAN (10), phone (11+): any run of 5+ digits, or 6+ digits in all ('0803 123 4567').
  if (/\d{5,}/.test(key) || digits >= 6 || /\b\d{2}-\d{2}-\d{2}\b/.test(key) || /\+\d/.test(key)) return true;
  if (TRANSFER_WORDS.test(key.toUpperCase())) return true;
  return isFamilyKey(key);
}

/**
 * A name shaped like a person ('CHIDI EZE', 'J SMITH'): two or three plain words and no company word. A shop can look like this
 * ('SHOPRITE LEKKI'), so it is only "maybe a person". SAFE DIRECTION: treated as a person (not shared) unless a second signal says merchant.
 */
export function isPersonShapedKey(key: string): boolean {
  return looksLikePerson({ description: key });
}

/**
 * SHAREABLE_USER_KEY: may one user's answer on this key count toward promotion? Not if the key is hard private, not if it is shaped
 * like a person (a user's answer has no second signal, so a maybe-person stays with that user), and only when every payment the
 * answer was about was a card payment or direct debit (an unknown type or none is unsure: keep it per user).
 */
export function shareableUserKey(key: string, bankTypes: readonly TxnType[] | undefined): boolean {
  if (isHardPrivateKey(key) || isPersonShapedKey(key)) return false;
  return !!bankTypes && bankTypes.length > 0 && bankTypes.every((t) => SHAREABLE_BANK_TYPES.has(t));
}

/** Kinds a model label may be shared as: a shop or service, or a bank fee wording. Person, own transfer, cash and "other" (unsure) are not. */
const SHAREABLE_AI_KINDS: ReadonlySet<DescriptionKind> = new Set<DescriptionKind>(['merchant', 'fee']);

/**
 * AI_PERSON_SHAPED_CARD_EXEMPTION: OWNER QUESTION, default true. A key shaped like a person ('SHOPRITE LEKKI', 'CHICKEN REPUBLIC') is
 * shared as a model label only when the model says 'merchant' AND the payment was a card payment (two independent signals). Without
 * this every small shop with a two-word name and no company word stays out of the shared library. The risk it accepts: Mono types a
 * plain debit as 'card' (marked Txn.cardProven = false), and the exemption refuses that unproven 'card': only a provider-proven card
 * payment (Mono POS/WEB/CARD narration, TrueLayer PURCHASE or a card account) can use it. What it still accepts: a person the model
 * wrongly calls a merchant on a PROVEN card payment (a TrueLayer PURCHASE to 'JOHN SMITH', a Nigerian POS agent under a personal
 * name). Set false to never share such a key.
 */
export const AI_PERSON_SHAPED_CARD_EXEMPTION = true;

/**
 * SHAREABLE_AI_LABEL: may this model label be written to the shared library? Only when the model says merchant (or fee) with at least
 * MIN_AI_CONFIDENCE, the bank type is a card payment or direct debit, and the key is not hard private. A person-shaped key is shared only
 * under AI_PERSON_SHAPED_CARD_EXEMPTION; every other person-shaped key stays out.
 * SAFE DIRECTION: when unsure the label still applies to the one user's payment but is not kept for others.
 */
export function shareableAiLabel(key: string, o: { kind: DescriptionKind; confidence: number; bankType: TxnType | undefined; cardProven?: boolean }): boolean {
  if (!SHAREABLE_AI_KINDS.has(o.kind) || !(o.confidence >= MIN_AI_CONFIDENCE)) return false;
  if (!o.bankType || !SHAREABLE_BANK_TYPES.has(o.bankType)) return false;
  if (isHardPrivateKey(key)) return false;
  return !isPersonShapedKey(key) || (AI_PERSON_SHAPED_CARD_EXEMPTION && o.kind === 'merchant' && o.bankType === 'card' && o.cardProven === true);
}

// ---------------------------------------------------------------------------
// What may leave for the AI labelling call (task 8.4)
// ---------------------------------------------------------------------------

/** An email address: any word with an @ in it. */
const EMAIL_TEXT = /[^\s@<>()"']+@[^\s@<>()"']+/g;
/**
 * No digit run starts right after a digit or a pound or naira sign, nor at a thousands group or decimals ('£1,234.56',
 * '₦1,250,000.50': a dot or comma after a digit followed by one to three digits), so money is never read as an account or a phone.
 * A longer number after a comma is not money ('07700900111,07700900222'), a dot or comma after a WORD protects nothing
 * ('acc no.31204455', 'call me,07700900123'), and '$' or '€' protects nothing (Stash only uses £ and ₦).
 */
const NOT_AFTER = String.raw`(?<!\d|[£₦])(?!(?<=\d[.,])\d{1,3}(?!\d))`;
/**
 * DIGIT_RUN: eight or more digits in one run, the groups joined by up to three spaces, dots, dashes or brackets, with an optional
 * '+' in front: a phone ('(020) 7946 0018', '07700  900123', '07700.900.123', '+234 803 123 4567'), a UK account number
 * ('31204455', '1234 5678'), a NUBAN, a card number, or an account with its sort code.
 */
const DIGIT_RUN = new RegExp(String.raw`${NOT_AFTER}(?:\+\s?)?\(?\d(?:[\s.\-()]{0,3}\d){7,}\)?`, 'g');
/** A sort code written in three pairs with the same space or dash between them ('20-45-45', '20 45 45'). */
const SORT_CODE = new RegExp(String.raw`${NOT_AFTER}\b\d{2}([ -])\d{2}\1\d{2}\b`, 'g');
/**
 * A sort code written as six digits ('ACME LTD 204545'), or any 6 or 7 digit number on its own. A number followed by a currency
 * word ('250000 naira') is money and stays. SAFE DIRECTION: an unmarked six-digit number is treated as account-like.
 */
const SIX_DIGITS = new RegExp(String.raw`${NOT_AFTER}\b\d{6,7}\b(?!\s?(?:naira|ngn|pounds?|quid|gbp|k)\b)`, 'gi');
/** An ISO date ('2026-11-12'): taken out before the digit patterns are read, so a date is never masked. */
const ISO_DATE = /\b\d{4}-\d{2}-\d{2}\b/g;
const ACCOUNT_LIKE: readonly RegExp[] = [EMAIL_TEXT, DIGIT_RUN, SORT_CODE, SIX_DIGITS];

/**
 * ACCOUNT_LIKE_TEXT: the text carries an email, a phone number, an account number, a NUBAN, a card number or a sort code, in any of
 * the usual ways of writing them (spaces, dots, dashes, brackets). Store numbers, dates and money ('TESCO STORES 3317', '14/03',
 * '2026-11-12', '£1,234.56') are not caught. SAFE DIRECTION: a long digit run is treated as account-like whatever it really is (a
 * payment then stays with the question system instead of going to a model).
 */
export function hasAccountLikeText(text: string): boolean {
  const t = text.replace(ISO_DATE, ' ');
  return ACCOUNT_LIKE.some((re) => { re.lastIndex = 0; return re.test(t); });
}

/**
 * The same text with every email, phone, account number, NUBAN, card number and sort code replaced by '[email]', '[phone]' or
 * '[number]'. For text that goes to a model (the conversation, a question's wording). Money figures ('£1,250', '₦150,000', '£20 30')
 * and dates ('2026-11-12', '12 Nov') are kept.
 */
export function maskAccountLike(text: string): string {
  const phoneOr = (m: string) => {
    const digits = m.replace(/\D/g, '').length;
    return /^(?:\+|\(?0)/.test(m) && digits >= 10 && digits <= 13 ? '[phone]' : '[number]';
  };
  const dates: string[] = [];
  return text
    .replace(ISO_DATE, (d) => `\u0000${dates.push(d) - 1}\u0000`)
    .replace(EMAIL_TEXT, '[email]')
    .replace(DIGIT_RUN, phoneOr)
    .replace(SORT_CODE, '[number]')
    .replace(SIX_DIGITS, '[number]')
    .replace(/\u0000(\d+)\u0000/g, (_m, i: string) => dates[Number(i)]);
}

/**
 * MAY_LABEL_WITH_AI (task 8.4): may this payment's bank wording go to the AI labelling call? The AI only ever sees wording that is
 * very likely a business. Not sent, whatever else is true:
 *  - wording with an email, phone, account number, NUBAN, card number or sort code (in the description, the counterparty or the key);
 *  - a hard-private key (transfer or own-account wording, family words, digits, a key over 60 characters: isHardPrivateKey);
 *  - a payment to or from a person ('J SMITH' by faster payment or standing order);
 *  - a key shaped like a person's name, unless the payment is a provider-proven card payment and AI_PERSON_SHAPED_CARD_EXEMPTION
 *    is on (the same two-signal rule the shared library uses: 'SHOPRITE LEKKI' on a POS payment);
 *  - a bank transfer, standing order, bacs payment, an unknown type or an UNPROVEN card payment (Mono's plain debit), unless the
 *    name has a company word (LTD, COUNCIL, ENERGY...) or is a known merchant.
 * A provider-proven card payment or a direct debit under a name that is not person-shaped is sent.
 * SAFE DIRECTION: when unsure it is NOT sent. The payment is still counted as spending and stays with the question system (an
 * "unknown shop" question), exactly as when no model is set; the cost is one question, never a name or an account at a model provider.
 */
export function mayLabelWithAi(t: Txn, key: string): boolean {
  if (hasAccountLikeText(t.description ?? '') || hasAccountLikeText(t.counterparty ?? '') || hasAccountLikeText(key)) return false;
  if (isHardPrivateKey(key) || isPersonToPerson(t)) return false;
  if (isPersonShapedKey(key) || looksLikePerson(t)) return AI_PERSON_SHAPED_CARD_EXEMPTION && t.type === 'card' && t.cardProven !== false;
  // UNPROVEN_CARD: a 'card' payment the provider did not prove (Mono's type for a plain debit, Txn.cardProven === false) is as unsure
  // as a transfer: it may be to a person ('OKAFOR CHIDI EMEKA JOHN', 'OLUWASEUN'), so it goes only under a company word or a known merchant.
  if ((t.type === 'card' && t.cardProven !== false) || t.type === 'direct_debit') return true;
  return isCompanyName(key) || !!lookupMerchant(key);
}

// ---------------------------------------------------------------------------
// Promotion
// ---------------------------------------------------------------------------

/**
 * PROMOTION_RULE: the shared answer made of users' votes on one key in one country. The key is promoted to a category when at least
 * PROMOTION_MIN_USERS distinct users' current answers are that category AND the most recent answer on the key is that category (no
 * user disagreed more recently). Two different categories at the very latest instant is a tie and promotes nothing.
 * SAFE DIRECTION: any later disagreement withdraws the promotion (other users fall back to the AI label, the rules or a question);
 * only the disagreeing user's own answer keeps applying to them.
 */
function promoted(votes: ReadonlyMap<string, Vote> | undefined): { category: Category; contributors: string[]; at: IsoTime } | undefined {
  if (!votes || votes.size < PROMOTION_MIN_USERS) return undefined;
  let latestMs = -Infinity;
  for (const v of votes.values()) latestMs = Math.max(latestMs, Date.parse(v.at));
  const latest = new Set<Category>();
  let latestAt = '';
  for (const v of votes.values()) if (Date.parse(v.at) === latestMs) { latest.add(v.category); latestAt = v.at; }
  if (latest.size !== 1) return undefined;
  const category = [...latest][0];
  const contributors = [...votes.entries()].filter(([, v]) => v.category === category).map(([u]) => u).sort();
  return contributors.length >= PROMOTION_MIN_USERS ? { category, contributors, at: latestAt } : undefined;
}

// ---------------------------------------------------------------------------
// The library
// ---------------------------------------------------------------------------

type ByCountry<T> = Map<CountryCode, Map<string, T>>;
const slot = <T>(m: ByCountry<T>, country: CountryCode): Map<string, T> => {
  let inner = m.get(country);
  if (!inner) { inner = new Map(); m.set(country, inner); }
  return inner;
};

/** A library kept in a JSON file (null file = memory only, for tests). */
export function createCategoryLibrary(o: { file?: string | null } = {}): CategoryLibrary {
  const file = o.file ?? null;
  const ai: ByCountry<LibraryEntry> = new Map();
  const votes: ByCountry<Map<string, Vote>> = new Map();

  if (file && existsSync(file)) {
    try {
      load(JSON.parse(readFileSync(file, 'utf8')));
    } catch {
      try { renameSync(file, `${file}.corrupt`); } catch { /* best effort */ }
    }
  }

  /**
   * OLD_FILE_RULE (task 2.5), the fail-safe migration. A version 1 file (or none) is read like this:
   *  - an entry with no country is DROPPED (not treated as GB): it cannot be shown to be safe for any country, and dropping costs
   *    one AI call;
   *  - an entry whose source is 'user' is DROPPED: it was one user's answer, shared, with no way to tell how many users agreed;
   *  - an AI entry with a country is kept for that country, but only if it passes today's sharing rules (merchant, confident, no
   *    person's name or account number); its raw `example` is replaced by its key;
   *  - a file from a newer version than this code is not read (and is moved aside rather than overwritten).
   */
  function load(parsed: unknown): void {
    if (!parsed || typeof parsed !== 'object') throw new Error('not a library');
    const p = parsed as { version?: unknown; entries?: unknown; votes?: unknown };
    const version = typeof p.version === 'number' ? p.version : 1;
    if (version > LIBRARY_FILE_VERSION) throw new Error('newer library file');
    if (version === 1) {
      for (const [key, raw] of Object.entries((p.entries ?? {}) as Record<string, Partial<LibraryEntry>>)) keepAi(key, raw, undefined, 'direct_debit');
      return;
    }
    for (const [country, entries] of Object.entries((p.entries ?? {}) as Record<string, Record<string, Partial<LibraryEntry>>>)) {
      if (!isCountry(country)) continue;
      for (const [key, raw] of Object.entries(entries ?? {})) keepAi(key, raw, country, 'card');
    }
    for (const [country, keys] of Object.entries((p.votes ?? {}) as Record<string, Record<string, Record<string, Partial<Vote>>>>)) {
      if (!isCountry(country)) continue;
      for (const [key, users] of Object.entries(keys ?? {})) {
        if (isHardPrivateKey(key) || isPersonShapedKey(key)) continue;
        for (const [userId, v] of Object.entries(users ?? {})) {
          if (!userId || !isCategory(v?.category) || typeof v?.at !== 'string' || !Number.isFinite(Date.parse(v.at))) continue;
          const inner = slot(votes, country);
          const byUser = inner.get(key) ?? new Map<string, Vote>();
          byUser.set(userId, { category: v.category, at: v.at });
          inner.set(key, byUser);
        }
      }
    }
  }

  function keepAi(key: string, raw: Partial<LibraryEntry> | undefined, fileCountry: CountryCode | undefined, evidence: TxnType): void {
    const country = fileCountry ?? raw?.country;
    if (!raw || !isCountry(country) || raw.source !== 'ai' || !isCategory(raw.category) || typeof raw.kind !== 'string') return;
    const confidence = typeof raw.confidence === 'number' ? raw.confidence : 0;
    // The payment type is not stored with an entry. A version 2 file was written by this code, which checked the type then, so it is
    // re-checked as 'card'. A version 1 file was not checked: it is read as 'direct_debit' (a shareable type with no card evidence), so
    // a key shaped like a person's name is dropped from it. SAFE DIRECTION: dropping costs one AI call.
    if (!shareableAiLabel(key, { kind: raw.kind, confidence, bankType: evidence, cardProven: evidence === 'card' })) return;
    slot(ai, country).set(key, {
      category: raw.category, kind: raw.kind, source: 'ai', confidence, hits: typeof raw.hits === 'number' ? raw.hits : 0,
      example: key, country, updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
    });
  }

  const persist = () => {
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.tmp`;
    const entries: Record<string, Record<string, LibraryEntry>> = {};
    for (const [c, m] of ai) entries[c] = Object.fromEntries(m);
    const v: Record<string, Record<string, Record<string, Vote>>> = {};
    for (const [c, m] of votes) v[c] = Object.fromEntries([...m].map(([k, users]) => [k, Object.fromEntries(users)]));
    writeFileSync(tmp, JSON.stringify({ version: LIBRARY_FILE_VERSION, entries, votes: v }, null, 1));
    renameSync(tmp, file);
  };

  const promotedEntry = (key: string, country: CountryCode): LibraryEntry | undefined => {
    const p = promoted(votes.get(country)?.get(key));
    return p ? { category: p.category, kind: 'merchant', source: 'user', confidence: 1, hits: 0, example: key, country, updatedAt: p.at, contributors: p.contributors } : undefined;
  };

  return {
    get(key, country) {
      if (!isCountry(country)) return undefined;
      const shared = promotedEntry(key, country);
      if (shared) {
        const hits = ai.get(country)?.get(key)?.hits ?? 0;
        return { ...shared, hits };
      }
      return ai.get(country)?.get(key);
    },
    set(key, entry) {
      if (!key || entry.source !== 'ai' || !isCountry(entry.country) || !isCategory(entry.category)) return;
      if (!shareableAiLabel(key, { kind: entry.kind, confidence: entry.confidence, bankType: entry.bankType, cardProven: entry.cardProven })) return;
      const inner = slot(ai, entry.country);
      const prior = inner.get(key);
      const { bankType: _evidence, cardProven: _proven, ...rest } = entry;
      // A promoted answer is never replaced: it lives apart from the AI label and get() prefers it.
      inner.set(key, { ...rest, source: 'ai', example: key, hits: entry.hits ?? prior?.hits ?? 0 });
      persist();
    },
    recordAnswer(a) {
      if (!a.userId || !isCountry(a.country) || !isCategory(a.category) || !Number.isFinite(Date.parse(a.at))) return false;
      if (!shareableUserKey(a.key, a.bankTypes)) return false;
      const inner = slot(votes, a.country);
      const byUser = inner.get(a.key) ?? new Map<string, Vote>();
      byUser.set(a.userId, { category: a.category, at: a.at });
      inner.set(a.key, byUser);
      persist();
      return true;
    },
    forgetUser(userId) {
      let removed = 0;
      for (const [, keys] of votes) {
        for (const [key, users] of keys) {
          if (users.delete(userId)) removed += 1;
          if (users.size === 0) keys.delete(key);
        }
      }
      if (removed > 0) persist();
      return removed;
    },
    contributors: (key, country) => (isCountry(country) ? promotedEntry(key, country)?.contributors ?? [] : []),
    touch(key, country) {
      const e = ai.get(country)?.get(key);
      if (e) e.hits += 1;
    },
    size() {
      let n = 0;
      for (const c of COUNTRIES) {
        const keys = new Set<string>([...(ai.get(c)?.keys() ?? []), ...(votes.get(c)?.keys() ?? [])]);
        for (const k of keys) if (promotedEntry(k, c) || ai.get(c)?.has(k)) n += 1;
      }
      return n;
    },
    entries() {
      const out: [string, LibraryEntry][] = [];
      for (const c of COUNTRIES) {
        const keys = new Set<string>([...(ai.get(c)?.keys() ?? []), ...(votes.get(c)?.keys() ?? [])]);
        for (const k of keys) {
          const e = promotedEntry(k, c) ?? ai.get(c)?.get(k);
          if (e) out.push([k, e]);
        }
      }
      return out;
    },
  };
}

/** Kinds that are someone's name or their own money moving: never kept in the shared library. */
function isPrivate(kind: DescriptionKind): boolean {
  return kind === 'person' || kind === 'own_transfer';
}

export interface LibraryStats { fromRules: number; fromLibrary: number; fromAi: number; unresolved: number; aiCalls: number }

/**
 * Sets `.category` on spending the rules can't place confidently: from the user's own answers (their `rules`), then the library for
 * this country, otherwise one batched AI call. A confident, shareable AI label is saved for the next user in this country; a label
 * that is not safe to share still applies to this user's payment but is not kept. Money in, own transfers, cash and anything still
 * unknown are left alone (the engine and its questions handle them).
 */
export async function categoriseWithLibrary(
  txns: Txn[],
  o: { library: CategoryLibrary; llm: LlmClient | null; country: CountryCode; now: Date; /** The user's own answers: they win over everything, for this user only. */ rules?: AnswerRule[] },
): Promise<{ txns: Txn[]; stats: LibraryStats }> {
  const stats: LibraryStats = { fromRules: 0, fromLibrary: 0, fromAi: 0, unresolved: 0, aiCalls: 0 };
  const needs = new Map<string, {
    example: string; types: Set<TxnType>; /** Some payment under this key was typed 'card' only as the bank adapter's fallback. */ unprovenCard: boolean;
    /** Every payment under this key may go to the labelling call (mayLabelWithAi). One that may not keeps the whole key away from the AI. */
    sendable: boolean;
  }>();
  const keyOf = new Map<string, string>();
  const rules = o.rules ?? [];

  for (const t of txns) {
    if (t.category || t.amount >= 0 || t.type === 'transfer_own' || t.type === 'atm' || t.type === 'cash_manual') continue;
    // The user's own answer is a rule (confidence 1): it applies to them at once, and the library and AI are not asked.
    if (categorise(t, rules).confidence >= RULES_GOOD_ENOUGH) { stats.fromRules += 1; continue; }
    const key = normaliseKey(t);
    if (!key) continue;
    keyOf.set(t.id, key);
    const known = needs.get(key);
    const unproven = t.type === 'card' && t.cardProven === false;
    const sendable = mayLabelWithAi(t, key);
    // A person-shaped key that may be sent (a proven card payment) goes as its cleaned key only: its raw bank text is never sent.
    const example = isPersonShapedKey(key) || looksLikePerson(t) ? key : t.description;
    if (known) { known.types.add(t.type); known.unprovenCard ||= unproven; known.sendable &&= sendable; }
    else if (!o.library.get(key, o.country)) needs.set(key, { example, types: new Set([t.type]), unprovenCard: unproven, sendable });
  }

  // Ask the AI about wording the library hasn't seen, in batches (one call for up to BATCH new keys; each key at most once a run).
  // Only keys whose every payment passed MAY_LABEL_WITH_AI are sent; the rest stay unresolved for the question system.
  const learned = new Map<string, { category: Category; kind: DescriptionKind }>();
  const askable = [...needs.entries()].filter(([, v]) => v.sendable);
  if (o.llm?.categorise && askable.length > 0) {
    const items: CategoriseItem[] = askable.map(([key, v]) => ({ key, example: v.example, direction: 'out', country: o.country }));
    for (let i = 0; i < items.length; i += BATCH) {
      const batch = items.slice(i, i + BATCH);
      stats.aiCalls += 1;
      const results = await o.llm.categorise(batch).catch(() => null);
      if (!results) continue;
      const asked = new Set(batch.map((b) => b.key));
      for (const r of results) {
        if (!asked.has(r.key) || !CATEGORIES.includes(r.category)) continue;
        if (r.confidence < MIN_AI_CONFIDENCE || isPrivate(r.kind)) continue;
        learned.set(r.key, { category: r.category, kind: r.kind });
        // Saved for others only if safe to share: every payment type seen under this key must be a card or direct debit
        // (SHAREABLE_BANK_TYPES), and the library applies the rest (shareableAiLabel). One unsafe type keeps it out.
        const types = [...(needs.get(r.key)?.types ?? [])];
        const unsafe = types.find((x) => !SHAREABLE_BANK_TYPES.has(x));
        const bankType: TxnType | undefined = unsafe ?? (types.length > 0 && types.every((x) => x === 'card') ? 'card' : types[0]);
        // CARD_EVIDENCE_RULE: 'card' counts as evidence of a merchant only when the provider said card (Txn.cardProven). One unproven
        // payment under the key makes the whole key unproven. SAFE DIRECTION: unproven keeps a person-shaped key per user.
        const cardProven = bankType === 'card' && !needs.get(r.key)?.unprovenCard;
        o.library.set(r.key, {
          category: r.category, kind: r.kind, source: 'ai', confidence: r.confidence, bankType, cardProven,
          example: r.key, country: o.country, updatedAt: o.now.toISOString(),
        });
      }
    }
  }

  const out = txns.map((t) => {
    const key = keyOf.get(t.id);
    if (!key) return t;
    const label = learned.get(key);
    if (label) {
      stats.fromAi += 1;
      return { ...t, category: label.category, categoryFrom: 'library' as const };
    }
    const entry = o.library.get(key, o.country);
    if (entry && !isPrivate(entry.kind)) {
      stats.fromLibrary += 1;
      o.library.touch(key, o.country);
      return { ...t, category: entry.category, categoryFrom: 'library' as const };
    }
    stats.unresolved += 1;
    return t;
  });
  return { txns: out, stats };
}

/**
 * A user's category answer ("that's food"). It applies to that user through their own rules (the caller keeps those). Here it only
 * counts toward PROMOTION for other users in the same country, and only when the key is safe to share (shareableUserKey):
 * `bankTypes` are the payment types of the user's payments under that key. Returns true when the answer was recorded as a vote.
 */
export function learnFromUser(
  library: CategoryLibrary,
  a: { userId: string; country: CountryCode; key: string; category: Category; now: Date; bankTypes: readonly TxnType[] },
): boolean {
  if (!a.key || !CATEGORIES.includes(a.category)) return false;
  return library.recordAnswer({ userId: a.userId, country: a.country, key: a.key, category: a.category, at: a.now.toISOString(), bankTypes: a.bankTypes });
}

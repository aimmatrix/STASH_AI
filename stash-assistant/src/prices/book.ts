// The shared price book (run 7, task 9.2): what an item cost at a shop, learned from people's receipts and the prices they typed,
// so the next person who buys the same thing at the same shop gets an answer without a search (BUILD-LOOP-RESUME-4 sections 5 and 12).
//
// WHAT IS IN IT (and what never is)
//  - One row per country, shop key, item key, day seen and regular price, with the loyalty price ("Clubcard Price") apart from the
//    regular one, the item's label and size, the currency, where it came from (receipt | typed) and its CONTRIBUTORS.
//  - Contributors are keyed hashes (HMAC-SHA256 with the store's index key, the keying of `users.id_key`), never a user id. Each hash
//    is made from the user id AND the row's country, shop and item, so one person's rows cannot be joined to each other or to their
//    `users` row by anyone holding the file without the key; `forgetUser` re-makes the hash per item to find them. The prefix says
//    how that person gave it ('r.' a reconciled receipt, 't.' typed), so a delete can tell whether a row is still backed by a receipt.
//    A loyalty price comes ONLY from a reconciled receipt and is written in that person's own entry ('r.<hash>.120.clubcard'), so the
//    row's loyalty price is always traceable to someone still in it and leaves with the last person who gave it.
//  - No user id, no phone, no name, no free text beyond the item label (and the label is refused when it carries an email, a phone,
//    an account-like number or a link: hasAccountLikeText). A shop key shaped like a person's name is refused.
//
// RULE B (run 8, owner question 151; made opt-in in run 9, task 20.2, question 184): a price Parallel found may be stored and reused
// for other people ONLY when switched on: shareSearchPrices(env) is true when SEARCH_ENABLED=1 AND SHARE_SEARCH_PRICES is exactly '1'.
// Unset, empty, '0', 'true' or anything else: off, no read and no write of the searched rows (run 7's behaviour), because Parallel
// has not agreed to price reuse. Searched prices never enter the receipt/typed rows: `add` refuses source 'search'
// always ('search_not_shared'); they have rows of their own (addSearched / findSearched, schema v3 `searched_prices`), one per
// country, MAIN shop, item key and loyalty flag, holding only the price, the page address, the day seen and the offer's end date.
// No contributor, no user key, no query text. Source 'book' is refused always (a price read from the book is never written back).
//
// SHARING (who can read a row)
//  - A line from a receipt that reconciles (task 10.3) is readable by everyone in that country at once.
//  - A typed price only once TYPED_PRICE_MIN_PEOPLE different people gave the same amount for the same country, shop and item, within
//    PRICE_FRESH_DAYS of each other. One person typing it twice is one person.
//  - A price seen more than PRICE_FRESH_DAYS before `today` is returned marked stale: shown only as "last seen", never as current.
//
// KEYS LEAN SPECIFIC (AGENT-RULES fail-safe: a remembered answer). A key that is too specific costs one search; a key that is too broad
// shows one product's price for another. So the item key keeps every word and the size ("semi skimmed milk 1.13l"), and the shop key is
// the merchant library's key only when that key names ONE shop (TESCO for 'TESCO STORES 3317'), never a group (PETROL for 'SHELL').
//
// RUN 8: searched prices (task 16.1, rule B above) are rows of their own, schema v3 (SearchedPriceRow).
// RUN 8: small-format shops (question 118) are keys of their own ('TESCO EXPRESS', formatShopKeyOf; same column, no schema change),
// and a typed label loses a "for <name>" tail and possessive names before it can be shared, or is refused if a name is left
// (question 120, shareableTypedLabel).
//
// Money is integer minor units with its currency on every row; the currency must be the country's. Rule A: a book price is evidence
// for a shown item price, never a plan figure. Nothing here changes the week, the day or a logged amount.
import { COUNTRIES } from '../bank/countries';
import { addDays, diffDays } from '../clock';
import { hasAccountLikeText } from '../engine/categoryLibrary';
import { isFamilyKey, looksLikePerson, merchantName, titleCaseKey } from '../engine/normalise';
import { lookupMerchant, MERCHANTS } from '../fixtures/merchants';
import type { CountryCode, CurrencyCode, IsoDay, LoyaltyScheme, Pence, PriceEvidence, PriceSource } from '../types';

// ---- owner-tunable rules (BUILD-LOOP-RESUME-4 section 12 defaults) -------------------------------------------------------------
/** OWNER QUESTION 12: how many different people must type the same price before it is shared. A reconciled receipt is shared at once. */
export const TYPED_PRICE_MIN_PEOPLE = 2;
/** OWNER QUESTION 12: a price is current for this many days; older ones are returned stale ("last seen"). */
export const PRICE_FRESH_DAYS = 30;
/** RULE B: the environment variable that turns sharing searched prices ON (exactly '1'). Read only by shareSearchPrices. */
export const SHARE_SEARCH_PRICES_ENV = 'SHARE_SEARCH_PRICES';
/**
 * RULE B (run 8, question 151; opt-in since run 9, task 20.2, question 184). Searched prices are stored and read back for everyone
 * only when SEARCH_ENABLED is exactly '1' AND SHARE_SEARCH_PRICES is exactly '1' (no trimming, no case folding). Unset, empty, '0',
 * 'true', ' 1' or anything else is off. FAIL-SAFE: an unclear value is read as off, because sharing a Parallel price without
 * agreement is the failure to avoid; the cost of a wrong "off" is one more search. Off: nothing is written to or read from the
 * searched rows, exactly as run 7.
 */
export function shareSearchPrices(env: Record<string, string | undefined>): boolean {
  return env.SEARCH_ENABLED === '1' && env[SHARE_SEARCH_PRICES_ENV] === '1';
}
/** Task 16.1: a searched regular price is used without a new search while seen at most this many days before today. */
export const SEARCH_PRICE_FRESH_DAYS = 7;
/** The longest page address kept (characters). */
export const SEARCHED_URL_MAX = 300;
/** The largest price for one item the book takes, per currency (a typo or a misread total stays out). */
export const PRICE_MAX_MINOR: Record<CurrencyCode, Pence> = { GBP: 100_000, NGN: 100_000_000, USD: 125_000, CAD: 175_000 };
/** The longest label kept (characters) and the longest item key (characters). */
export const PRICE_LABEL_MAX = 60;
export const ITEM_KEY_MAX = 80;
/** The longest shop key. */
export const SHOP_KEY_MAX = 40;

const LOYALTY_SCHEMES: readonly LoyaltyScheme[] = ['clubcard', 'nectar', 'more', 'lidl_plus', 'asda_rewards'];

// ---- keys ------------------------------------------------------------------------------------------------------------------------
/** Unit words people and receipts use, folded to one spelling. */
const UNIT: Record<string, string> = {
  ml: 'ml', mls: 'ml', millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml',
  cl: 'cl', l: 'l', lt: 'l', ltr: 'l', ltrs: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l',
  g: 'g', gm: 'g', gms: 'g', gr: 'g', grm: 'g', gram: 'g', grams: 'g', gramme: 'g', grammes: 'g',
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  pt: 'pint', pts: 'pint', pint: 'pint', pints: 'pint',
  pk: 'pack', pck: 'pack', pack: 'pack', packs: 'pack',
  oz: 'oz', lb: 'lb', lbs: 'lb',
};
const NUM = String.raw`\d+(?:\.\d+)?`;
const UNIT_WORDS = Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|');
/** '1.13 l', '500g', '4 pints', '6 x 330ml', '6x330 ml' (a number with its unit, or a multipack). */
const SIZE_IN_TEXT = new RegExp(String.raw`\b(?:(\d+)\s*x\s*)?(${NUM})\s*(${UNIT_WORDS})\b`, 'g');
/** A size token as it is in a key: '1.13l', '500g', '4pint', '6x330ml'. */
const SIZE_TOKEN = /^(?:\d+x)?\d+(?:\.\d+)?(?:ml|cl|l|g|kg|pint|pack|oz|lb)$/;

/**
 * The item key: lower-case words with the size kept and written one way. 'Semi-Skimmed Milk 1.13 Litre' -> 'semi skimmed milk 1.13l',
 * 'Heinz Beans 4 x 415g' -> 'heinz beans 4x415g', "Sainsbury's Bread & Butter" -> 'sainsburys bread and butter'. Every word stays
 * (a brand, 'organic', 'free range'): too specific is the safe side. null when nothing usable is left (no letter, or too long).
 */
export function itemKeyOf(label: string): string | null {
  const s = keyWords(label);
  if (!s || !/[a-z]/.test(s) || s.length > ITEM_KEY_MAX) return null;
  return s;
}

/** itemKeyOf's words with no length or letter check (a page title can be longer than a key). */
function keyWords(label: string): string {
  let s = String(label ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/&/g, ' and ').replace(/['‘’`]/g, '');
  // A decimal point between digits is part of a size; every other mark is a word break.
  s = s.replace(/(\d)\.(\d)/g, '$1\u0000$2').replace(/[^a-z0-9\u0000]+/g, ' ').replace(/\u0000/g, '.');
  s = s.replace(SIZE_IN_TEXT, (_m, packs: string | undefined, n: string, unit: string) => {
    const amount = n.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    return ` ${packs ? `${Number(packs)}x` : ''}${amount}${UNIT[unit] ?? unit} `;
  });
  return s.replace(/\s+/g, ' ').trim();
}

/** The size in an item key ('1.13l', '6x330ml'), or null when the key names none. */
export function sizeOfItemKey(itemKey: string): string | null {
  const sizes = itemKey.split(' ').filter((t) => SIZE_TOKEN.test(t));
  return sizes.length ? sizes.join(' ') : null;
}

/** True when the pattern has a '|' outside every group: it matches several different names (DOMINO|PIZZA HUT, SHELL|BP|ESSO). */
function hasTopLevelAlternation(source: string): boolean {
  let depth = 0;
  let inClass = false;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (c === '\\') { i += 1; continue; }
    if (inClass) { if (c === ']') inClass = false; continue; }
    if (c === '[') inClass = true;
    else if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    else if (c === '|' && depth === 0) return true;
  }
  return false;
}

const containsWords = (text: string, words: string): boolean => ` ${text} `.includes(` ${words} `);
/** Merchant kinds that are never a shop with a price list. */
const NOT_A_SHOP = new Set<string>(['savings', 'debt', 'gig', 'student_loan', 'benefit', 'housing']);

/**
 * The shop key for a shop name or a bank payment: the merchant library's key when it names ONE shop and that name is in the text
 * ('TESCO STORES 3317', 'Tesco Express' -> 'TESCO'; "Sainsbury's" -> 'SAINSBURYS'), else the cleaned name itself ('SHELL 4412' ->
 * 'SHELL', never the group 'PETROL'; 'Pizza Hut' -> 'PIZZA HUT', never 'PIZZA'). FAIL-SAFE: null (not a shop, nothing is kept) for a
 * person's name, a family word, account-like text, or a name that is empty or too long.
 */
export function shopKeyOf(shop: string | { description?: string; counterparty?: string }): string | null {
  const t = typeof shop === 'string' ? { description: shop } : { description: shop.description ?? '', counterparty: shop.counterparty };
  const raw = `${t.description ?? ''} ${t.counterparty ?? ''}`;
  if (hasAccountLikeText(raw)) return null;
  const cleaned = merchantName(t as { description: string; counterparty?: string });
  if (!cleaned || isFamilyKey(cleaned)) return null;
  let key = cleaned;
  const info = lookupMerchant(cleaned);
  if (!info) {
    // An unknown name shaped like a person's ('J SMITH', 'BEAN THERE' too: one search more is the safe side) is never a shop key.
    if (looksLikePerson({ description: cleaned })) return null;
  } else if (info.kind === undefined) {
    const entry = MERCHANTS.find((m) => m.info === info);
    const oneShop = entry !== undefined && !hasTopLevelAlternation(entry.pattern.source);
    if ((oneShop && containsWords(cleaned, info.key)) || cleaned === info.key) key = info.key;
  } else if (NOT_A_SHOP.has(info.kind)) {
    return null; // savings, loans, benefits, pay, rent: never a shop
  }
  if (key.length > SHOP_KEY_MAX || !/[A-Z]/.test(key)) return null;
  return key;
}

// ---- small-format shops (run 8, question 118: "separate shops when prices differ") ---------------------------------------------
// Tesco Express, Sainsbury's Local, Morrisons Daily and Asda Express charge more than the big shops, so a price seen at one is kept
// under its own key. The Co-op stays one key (its shops share one price list). shopKeyOf itself is unchanged (habits, basket
// questions and loyalty still group every Tesco under 'TESCO'): formatShopKeyOf is the price book's finer key, used where a receipt or
// a bank line NAMES the format. FAIL-SAFE: a line that does not name the format ('TESCO STORES 3317') is the main shop, as before.

export interface SmallFormat {
  /** The price-book shop key ('TESCO EXPRESS'). */
  key: string;
  /** The main shop's key ('TESCO'). */
  main: string;
  /** How a reply names it ('Tesco Express'). */
  label: string;
  /** The format's own word, for "Tesco price; Express can be higher". */
  word: string;
}

export const SMALL_FORMATS: readonly SmallFormat[] = [
  { key: 'TESCO EXPRESS', main: 'TESCO', label: 'Tesco Express', word: 'Express' },
  { key: 'SAINSBURYS LOCAL', main: 'SAINSBURYS', label: "Sainsbury's Local", word: 'Local' },
  { key: 'MORRISONS DAILY', main: 'MORRISONS', label: 'Morrisons Daily', word: 'Daily' },
  { key: 'ASDA EXPRESS', main: 'ASDA', label: 'Asda Express', word: 'Express' },
];

/** The small format a shop key names, or null ('TESCO EXPRESS' -> Tesco Express; 'TESCO' -> null). */
export function smallFormatOf(shopKey: string | null | undefined): SmallFormat | null {
  return SMALL_FORMATS.find((f) => f.key === shopKey) ?? null;
}

/** The main shop's key for a small-format key ('TESCO EXPRESS' -> 'TESCO'); any other key as it is. */
export function mainShopKeyOf(shopKey: string): string {
  return smallFormatOf(shopKey)?.main ?? shopKey;
}

/**
 * The price book's shop key: shopKeyOf, except that a receipt or bank line that names a small format gets that format's key
 * ('TESCO EXPRESS 1234', 'Tesco Express' -> 'TESCO EXPRESS'; "Sainsbury's Local" -> 'SAINSBURYS LOCAL'; 'TESCO STORES 3317' -> 'TESCO';
 * 'Co-op' -> 'CO-OP'). A format key gives itself back. null exactly when shopKeyOf is null.
 */
export function formatShopKeyOf(shop: string | { description?: string; counterparty?: string }): string | null {
  const key = shopKeyOf(shop);
  if (!key) return null;
  const formats = SMALL_FORMATS.filter((f) => f.main === key);
  if (formats.length === 0) return key;
  const t = typeof shop === 'string' ? { description: shop } : { description: shop.description ?? '', counterparty: shop.counterparty };
  const cleaned = merchantName(t as { description: string; counterparty?: string });
  return formats.find((f) => containsWords(cleaned, f.key))?.key ?? key;
}

/** How a shop key reads in a reply: the merchant library's name for its own key ('Tesco', "Sainsbury's"), else title case. */
export function shopLabel(shopKey: string): string {
  const format = smallFormatOf(shopKey);
  if (format) return format.label;
  const info = lookupMerchant(shopKey);
  return info && info.key === shopKey ? info.label : titleCaseKey(shopKey);
}

// ---- rows ------------------------------------------------------------------------------------------------------------------------
/** One price someone gave: a reconciled receipt line or a price they typed. */
export interface PriceObservation {
  country: CountryCode;
  /** Must be the country's currency. */
  currency: CurrencyCode;
  /** From shopKeyOf. */
  shopKey: string;
  /** The item as the receipt or the person wrote it, tidied ('Semi Skimmed Milk 1.13L'). */
  label: string;
  /** From itemKeyOf(label) when absent. When given it must already be a key (itemKeyOf(itemKey) === itemKey). */
  itemKey?: string;
  /** The regular price for one unit. */
  amountMinor: Pence;
  /**
   * The loyalty price for one unit, below the regular one, with its scheme. Taken from a reconciled receipt ONLY: a typed loyalty price
   * is ignored (one person's unverified figure would otherwise reach everyone). Dropped (the regular price is still kept) when not valid.
   */
  loyaltyMinor?: Pence;
  loyaltyScheme?: LoyaltyScheme;
  seenDay: IsoDay;
  /** The giver's today. A seenDay more than one day after it is refused (a misread or mistyped date never lands as "current"). */
  today: IsoDay;
  source: PriceSource;
  /** Receipt lines only: the receipt reconciled (task 10.3). A receipt line without it is refused. */
  reconciled?: boolean;
  /**
   * The names the giver uses (their own names, their contacts). Typed prices (run 8, question 120): a "for Jay" tail or "Jay's" is taken
   * off the label before it is shared. Receipt lines (security run S1): a line naming one is refused whole. Read for that check only:
   * never stored, never in a row.
   */
  personNames?: readonly string[];
}

/**
 * A row as both stores keep it. `contributors` are 't.<hash>' (typed), 'r.<hash>' (a reconciled receipt) or 'r.<hash>.<minor>.<scheme>'
 * (a reconciled receipt that printed that loyalty price), never a user id. `loyaltyMinor` / `loyaltyScheme` are a cache of
 * rowLoyalty(contributors): the loyalty price is always traceable to a receipt from someone still in the row.
 */
export interface StoredPriceRow {
  country: CountryCode;
  shopKey: string;
  itemKey: string;
  label: string;
  size: string | null;
  priceMinor: Pence;
  currency: CurrencyCode;
  loyaltyMinor: Pence | null;
  loyaltyScheme: LoyaltyScheme | null;
  seenDay: IsoDay;
  source: 'receipt' | 'typed';
  contributors: string[];
}

/**
 * Task 16.1: one searched price, as both stores keep it (table `searched_prices`, schema v3). One row per country, MAIN shop, item and
 * loyalty flag: 'regular' (the shelf price) or a scheme (the Clubcard / Nectar price), never both in one row. Nothing about a person:
 * no user key, no contributor, no query text, no label beyond the item key.
 */
export interface SearchedPriceRow {
  country: CountryCode;
  /** Always a main shop's key ('TESCO', never 'TESCO EXPRESS'): an online price is the main shop's. */
  shopKey: string;
  itemKey: string;
  loyalty: 'regular' | LoyaltyScheme;
  priceMinor: Pence;
  currency: CurrencyCode;
  /** The page the price was read from (scheme, host and path only: a query string is never kept). */
  url: string;
  seenDay: IsoDay;
  /** The loyalty offer's end date when the page printed one; null otherwise (and always null for 'regular'). */
  endsDay: IsoDay | null;
}

/** A rule-A-checked searched price to keep (search/service.ts, after grocery.ts checked the amount stands in the page text). */
export interface SearchedPriceObservation {
  country: CountryCode;
  shopKey: string;
  itemKey: string;
  /** The searched evidence: source 'search', its regular price, and its loyalty price with its scheme when one was read. */
  evidence: PriceEvidence;
  /** The loyalty offer's end date, when the page printed one. */
  loyaltyEnds?: IsoDay | null;
  today: IsoDay;
  /**
   * The matched page's own title (and heading): every word and the size of the item key must stand in it (titleCoversItemKey), so a
   * price for another product or size is never kept under the asker's words. Read for that check only, never stored.
   */
  title: string;
  /** The asker's words for the item, before cleaning: refused when 15.4's typed-label rules would refuse them. Never stored. */
  said?: string;
  /** The asker's own names (first name, surname, contacts): an item key or words holding one is not kept. Never stored. */
  personNames?: readonly string[];
}

export type SearchedAddRefusal = 'source' | 'country' | 'currency' | 'shop' | 'item' | 'title' | 'amount' | 'url' | 'day';

/** The primary key: country, shop, item, day, regular price. */
export type PriceRowKey = Pick<StoredPriceRow, 'country' | 'shopKey' | 'itemKey' | 'seenDay' | 'priceMinor'>;

/** What a store gives the book. Every method is synchronous; `tx` makes all of `fn` one transaction. */
export interface PriceBookBackend {
  tx<T>(fn: () => T): T;
  get(key: PriceRowKey): StoredPriceRow | undefined;
  /** Insert, or replace the row with the same key. */
  put(row: StoredPriceRow): void;
  delete(key: PriceRowKey): void;
  /** Every row for this item in this country, for one shop or (shopKey absent) every shop. */
  byItem(country: CountryCode, itemKey: string, shopKey?: string): StoredPriceRow[];
  /** The distinct (country, shop, item) triples, for forgetUser. */
  itemGroups(): Pick<StoredPriceRow, 'country' | 'shopKey' | 'itemKey'>[];
  /** Every row of one (country, shop, item). */
  group(country: CountryCode, shopKey: string, itemKey: string): StoredPriceRow[];
  count(): number;
  /** Task 16.1 (schema v3): every searched row of one (country, shop, item), one per loyalty flag. */
  searchedGroup(country: CountryCode, shopKey: string, itemKey: string): SearchedPriceRow[];
  /** Insert, or replace the row with the same (country, shop, item, loyalty). */
  searchedPut(row: SearchedPriceRow): void;
  searchedDelete(key: Pick<SearchedPriceRow, 'country' | 'shopKey' | 'itemKey' | 'loyalty'>): void;
  searchedCount(): number;
  /** Run 9 task 24.1: deletes every searched row seen before this day. Returns how many went. */
  searchedDeleteBefore(day: IsoDay): number;
}

/** The keyed hash of one person for one (country, shop, item). The store supplies it (its index key). */
export type ContributorHash = (userId: string, country: CountryCode, shopKey: string, itemKey: string) => string;

export type PriceAddRefusal =
  | 'search_not_shared' // rule B
  | 'source'            // 'book', or anything that is not receipt / typed
  | 'not_reconciled'    // a receipt line from a receipt that does not reconcile
  | 'user'
  | 'country'
  | 'currency'          // not the country's currency
  | 'shop'
  | 'label'
  | 'item'
  | 'amount'
  | 'day';

export type PriceAddResult =
  | { ok: true; status: 'added' | 'already'; /** Readable by other people now. */ shared: boolean }
  | { ok: false; reason: PriceAddRefusal };

export interface PriceQuery {
  country: CountryCode;
  /** One shop; absent = every shop (the "cheaper elsewhere" insight, task 10.4). */
  shopKey?: string;
  itemKey: string;
  /** Rows seen before this day are not returned at all. */
  onOrAfterDay: IsoDay;
  /** The asker's today: decides stale and the typed-price window. Rows dated after it are not returned. */
  today: IsoDay;
  /** The asker, when known: each hit then says whether they are one of its contributors (`mine`). Never widens what is returned. */
  userId?: string;
}

/** One shared price. No contributor key leaves the book: only how many people back it. */
export interface PriceHit {
  country: CountryCode;
  shopKey: string;
  /** The shop as a reply shows it ('Tesco'). */
  shop: string;
  itemKey: string;
  label: string;
  size: string | null;
  priceMinor: Pence;
  currency: CurrencyCode;
  loyaltyMinor?: Pence;
  loyaltyScheme?: LoyaltyScheme;
  seenDay: IsoDay;
  source: 'receipt' | 'typed';
  /** How many different people gave this price. */
  people: number;
  /** Seen more than PRICE_FRESH_DAYS before `today`: show only as "last seen". */
  stale: boolean;
  /** The asker is one of the contributors (false when no userId was given). */
  mine: boolean;
  /** The same price as PriceEvidence (source 'book'), ready for a reply (rule A). */
  evidence: PriceEvidence;
}

export interface PriceBook {
  /** Adds one price from one person. Refused (nothing stored) unless every rule above holds. */
  add(observation: PriceObservation, userId: string): PriceAddResult;
  /** The prices other people may read for this item, fresh first, then newest, receipts before typed, more people first. */
  find(query: PriceQuery): PriceHit[];
  /** Takes the person's key off every row and deletes each row left with no contributor. Returns how many rows changed. */
  forgetUser(userId: string): number;
  /**
   * Run 8 (question 118 rework): this person's RECEIPT entries for one item on one day move from a main shop to its small format
   * ('TESCO' -> 'TESCO EXPRESS'), because the receipt's bank payment named the format after the lines were shared. Same label, item,
   * day, price and their own loyalty price; nothing else changes. Returns how many rows moved (0 when `to` is not `from`'s format).
   */
  moveReceiptShop(userId: string, m: { country: CountryCode; from: string; to: string; itemKey: string; seenDay: IsoDay; today: IsoDay }): number;
  /** How many rows are kept (shared or not). */
  size(): number;
  /**
   * Task 16.1: keeps one searched price (the caller checks shareSearchPrices first). The regular row is replaced; the loyalty row is
   * replaced by the new one, or removed when the page showed none. Refused (nothing written) unless every rule holds.
   */
  addSearched(o: SearchedPriceObservation): { ok: true } | { ok: false; reason: SearchedAddRefusal };
  /**
   * Task 16.1: the searched price for an item at a main shop that may be used without a new search, or null: the regular price seen at
   * most SEARCH_PRICE_FRESH_DAYS before `today`, with the loyalty price only while it is current (until its end date, or
   * SEARCH_PRICE_FRESH_DAYS when none was read). An ended loyalty price is never returned.
   */
  findSearched(q: { country: CountryCode; shopKey: string; itemKey: string; today: IsoDay }): PriceEvidence | null;
  /** How many searched rows are kept. */
  searchedSize(): number;
  /**
   * Run 9 task 24.1 (privacy, always on): deletes every searched row seen more than PRICE_ROW_DAYS before `today` (store/retention.ts
   * runs it). Such a row is never reused (SEARCH_PRICE_FRESH_DAYS is shorter), so this changes no reply. Returns how many went.
   */
  pruneSearched(today: IsoDay): number;
}

/** Run 9 task 24.1: a searched price row is deleted once it was seen more than this many days ago (privacy policy section 2). */
export const PRICE_ROW_DAYS = 30;

const isDay = (d: unknown): d is IsoDay => {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
};
const isMinor = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;

/** A UK postcode anywhere in the text ('SW1A 1AA', 'm1 1ae', 'B338TH'): an address is never a label. */
const UK_POSTCODE = /\b(?:GIR ?0AA|[A-Z]{1,2}\d[A-Z\d]? ?\d[ABD-HJLNP-UW-Z]{2})\b/i;

/** A card or account number with its middle masked ('634004XXXXXX4821', '****4821', '••••4821'). */
const MASKED_DIGITS = /[X*•]{3,}\s*\d{2,}/i;
/**
 * Receipt lines about a person or the sale, never a product ('Customer Ammad Khan', 'Served by Sarah', 'Cashier 12', 'Table 4',
 * 'Ref 4821', 'No. 4821', 'Receipt no 1234', 'Transaction 99'). Task 10.3 rework.
 */
const PERSONAL_LINE = /^(?:customer|member|served by|cashier|server|operator|staff|host|ref(?:erence)?\b|receipt\s*(?:no|number|#)|transaction|table\s*(?:no\.?\s*|#\s*)?\d|no\.?\s*:?\s*\d|#\s*\d)/i;
/**
 * Words that make a two- or three-word label a product rather than a person's name ('Hovis Bread', 'Flat White', 'Coca Cola').
 * A label shaped like a name with none of these is refused (task 10.3 rework: 'Sarah Jones' printed on a receipt). FAIL-SAFE (the
 * shared book): an unusual product name with no word here costs one price; a name let through would be shown to everyone.
 */
const PRODUCT_WORDS = new Set([
  'milk', 'bread', 'loaf', 'rolls', 'roll', 'bun', 'buns', 'bagel', 'bagels', 'wrap', 'wraps', 'baguette', 'croissant', 'croissants', 'toast',
  'butter', 'cheese', 'cheddar', 'mozzarella', 'yoghurt', 'yogurt', 'cream', 'eggs', 'egg', 'spread', 'margarine',
  'chicken', 'beef', 'pork', 'lamb', 'mince', 'bacon', 'ham', 'sausage', 'sausages', 'turkey', 'fish', 'salmon', 'tuna', 'cod', 'prawns', 'steak', 'burger', 'burgers', 'fillets', 'breast', 'thighs', 'wings', 'nuggets',
  'beans', 'peas', 'rice', 'pasta', 'spaghetti', 'noodles', 'flour', 'sugar', 'salt', 'pepper', 'oil', 'vinegar', 'sauce', 'ketchup', 'mayo', 'mayonnaise', 'soup', 'stock', 'oats', 'cereal', 'granola', 'muesli', 'cornflakes',
  'apple', 'apples', 'banana', 'bananas', 'orange', 'oranges', 'grapes', 'berries', 'strawberries', 'blueberries', 'raspberries', 'lemon', 'lemons', 'lime', 'limes', 'pear', 'pears', 'melon', 'mango', 'avocado', 'avocados', 'pineapple', 'fruit',
  'potato', 'potatoes', 'chips', 'fries', 'onion', 'onions', 'carrot', 'carrots', 'tomato', 'tomatoes', 'lettuce', 'salad', 'cucumber', 'broccoli', 'spinach', 'mushrooms', 'peppers', 'garlic', 'veg', 'vegetables', 'sweetcorn', 'leaves',
  'tea', 'coffee', 'latte', 'cappuccino', 'americano', 'espresso', 'mocha', 'flat', 'white', 'juice', 'water', 'cola', 'lemonade', 'squash', 'smoothie', 'beer', 'lager', 'cider', 'wine', 'gin', 'vodka', 'whisky', 'drink', 'drinks', 'soda', 'tonic',
  'crisps', 'chocolate', 'biscuits', 'biscuit', 'cookies', 'cookie', 'cake', 'cakes', 'muffin', 'muffins', 'sweets', 'snack', 'snacks', 'popcorn', 'nuts', 'cashews', 'peanuts', 'bar', 'bars', 'ice', 'pie', 'pizza', 'sandwich', 'meal', 'deal', 'curry', 'kebab', 'sushi',
  'nappies', 'wipes', 'tissues', 'toilet', 'tissue', 'roll', 'kitchen', 'shampoo', 'conditioner', 'soap', 'toothpaste', 'deodorant', 'detergent', 'washing', 'liquid', 'bleach', 'bags', 'bag', 'foil', 'batteries',
  'free', 'range', 'organic', 'large', 'small', 'medium', 'fresh', 'frozen', 'whole', 'semi', 'skimmed', 'wholemeal', 'brown', 'red', 'green', 'sweet', 'sliced', 'pack', 'mix', 'original', 'classic', 'light', 'diet', 'zero',
]);

/** Two or three plain words shaped like a person's name, with no product word among them. */
function personShapedLabel(s: string): boolean {
  const words = s.split(' ');
  if (words.length < 2 || words.length > 3 || !words.every((w) => /^\p{L}[\p{L}'’-]*$/u.test(w))) return false;
  if (words.some((w) => PRODUCT_WORDS.has(w.toLowerCase().replace(/['’]/g, '')))) return false;
  return looksLikePerson({ description: s.toUpperCase() });
}

/**
 * Common given names (lower case). Task 10.4: in the person's OWN basket a two- or three-word name-shaped label is refused only when
 * it starts with one of these ('Sarah Jones' printed on a receipt), so real two-word products ('Warburtons Toastie', 'Pepsi Max') are
 * kept. The shared book keeps the stricter rule (tidyLabel: every name-shaped label without a product word is refused).
 */
const GIVEN_NAMES = new Set([
  'adam', 'adebayo', 'ade', 'aisha', 'alex', 'alice', 'amaka', 'amelia', 'ammad', 'amy', 'andrew', 'anna', 'ben', 'bola', 'charlie', 'chidi',
  'chinedu', 'chloe', 'chris', 'daniel', 'dave', 'david', 'ella', 'emeka', 'emily', 'emma', 'fatima', 'funmi', 'george', 'grace', 'hannah',
  'harry', 'ibrahim', 'isla', 'jack', 'jacob', 'james', 'jane', 'jay', 'jessica', 'joe', 'john', 'jordan', 'joseph', 'josh', 'kate', 'kemi',
  'laura', 'leo', 'liam', 'lily', 'lucy', 'mark', 'mary', 'matt', 'mia', 'michael', 'mike', 'mohammed', 'muhammad', 'ngozi', 'noah', 'olivia',
  'oliver', 'paul', 'peter', 'priya', 'rachel', 'rebecca', 'richard', 'rob', 'robert', 'ryan', 'sam', 'samuel', 'sara', 'sarah', 'sophie',
  'steve', 'tayo', 'thomas', 'tom', 'tunde', 'william', 'yusuf', 'zara', 'zainab',
]);

function cleanLabel(label: string): string | null {
  const s = String(label ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || s.length > PRICE_LABEL_MAX) return null;
  // Plain product words only: no email, phone, account-like number, link or postcode, anywhere (the book and the person's own basket).
  if (hasAccountLikeText(s) || /@|https?:|www\.|\.(?:com|co\.uk|ng)\b/i.test(s) || UK_POSTCODE.test(s)) return null;
  if (!/^[\p{L}\p{N} &.,'’%()\/+-]+$/u.test(s)) return null;
  // Task 10.3 rework: a masked card number, or a line about a person or the sale ('Customer …', 'Served by …', 'Ref 4821').
  if (MASKED_DIGITS.test(s) || PERSONAL_LINE.test(s)) return null;
  return s;
}

/**
 * The label as the SHARED BOOK keeps it: one line, single spaces, at most PRICE_LABEL_MAX characters of plain product text. null when
 * refused. The label is the one piece of text other people read, so a label shaped like a person's name is refused too (task 10.3
 * rework; FAIL-SAFE for the shared book: an unusual two-word product costs one shared price).
 */
export function tidyLabel(label: string): string | null {
  const s = cleanLabel(label);
  if (!s || personShapedLabel(s)) return null;
  return s;
}

/**
 * The label as the person's OWN basket keeps it (task 10.4, the 10.3 reviewer's limit): every refusal of tidyLabel except the
 * name-shaped one, which here refuses only a label led by a common given name (GIVEN_NAMES). So 'Warburtons Toastie' and 'Pepsi Max'
 * stay in the person's own basket (and are priced) while the shared book still refuses them. FAIL-SAFE (the person's own, sealed
 * state, never shared): a product kept is worth more than a rare unknown name kept; a phone, email, card number or postcode is still
 * refused everywhere.
 */
export function tidyOwnLabel(label: string): string | null {
  const s = cleanLabel(label);
  if (!s) return null;
  if (personShapedLabel(s) && GIVEN_NAMES.has(s.split(' ')[0].toLowerCase().replace(/['’]/g, ''))) return null;
  return s;
}

// ---- a typed label before it is shared (run 8, question 120: "tighter") -----------------------------------------------------------
// A price someone typed carries their own words ("nappies for Jay", "mum's cake"). Before such a label can enter the shared book, a
// "for <person>" tail and a possessive name are taken off; if a name is still left anywhere, the label is refused. The person's own
// basket keeps their words (basketTurn.ts keeps the item as typed; only the book's copy is changed). FAIL-SAFE (the shared book): an
// unknown word after "for" might be a name, so the label is refused (one shared price fewer), never kept with it.

/** Words after "for" that say who it is for: taken off with the tail. Family words are matched apart (FAMILY_WORDS). */
const FOR_PERSON_WORDS = new Set([
  'me', 'myself', 'him', 'her', 'them', 'us', 'son', 'daughter', 'wife', 'husband', 'partner', 'boyfriend', 'girlfriend', 'bf', 'gf',
  'friend', 'friends', 'mate', 'mates', 'flatmate', 'flatmates', 'housemate', 'housemates', 'boss', 'neighbour', 'neighbours',
  'nephew', 'niece', 'cousin', 'cousins', 'fiance', 'fiancee', 'bestie', 'hubby',
]);
/** Family words: a person, never a product ('mum', 'nan', 'uncle'). 'family' and 'parent' are left out ('family pack'). */
const FAMILY_WORDS = new Set([
  'mum', 'mummy', 'mom', 'mother', 'dad', 'daddy', 'father', 'nan', 'nana', 'nanna', 'nanny', 'gran', 'granny', 'grandad', 'grandma',
  'grandpa', 'grandmother', 'grandfather', 'bro', 'brother', 'sis', 'sister', 'aunt', 'aunty', 'auntie', 'uncle',
]);
/** Little words in a "for" tail that name nobody ('for my mum' -> mum; 'for the week'). */
const TAIL_FILLER = new Set(['my', 'the', 'a', 'an', 'our', 'his', 'their', 'your', 'and', '&', 'of']);
/** Words after "for" that describe the product, not a person: the label is kept whole ('bags for life', 'food for dogs'). */
const FOR_NOT_A_PERSON = new Set([
  'life', 'dog', 'dogs', 'cat', 'cats', 'pet', 'pets', 'puppy', 'puppies', 'kitten', 'kittens', 'baby', 'babies', 'kids', 'children',
  'toddlers', 'men', 'women', 'adults', 'lunch', 'lunches', 'dinner', 'dinners', 'breakfast', 'supper', 'party', 'parties', 'school',
  'work', 'office', 'week', 'weekend', 'tonight', 'today', 'tomorrow', 'christmas', 'xmas', 'easter', 'birthday', 'bbq', 'picnic',
  'house', 'home', 'garden', 'car', 'cooking', 'baking', 'roasting', 'frying', 'cleaning', 'dishwasher', 'hair', 'skin', 'face',
  'body', 'sensitive', 'two', 'one', 'four', 'six', 'everyone', 'all', 'later', 'sharing', 'microwave', 'oven',
]);

/** A word as matched: lower case, the possessive and every mark taken off ("Jay's" -> 'jay', '(mum)' -> 'mum'). */
const wordBase = (w: string): string => w.toLowerCase().replace(/['’]s(?=[^\p{L}\p{N}]*$)/u, '').replace(/[^\p{L}\p{N}&]/gu, '');
const isPossessive = (w: string): boolean => /\p{L}['’]s[^\p{L}\p{N}]*$/u.test(w);

/** 'jays' / 'mums' (a word base with no apostrophe): a name's or family word's possessive typed without the apostrophe. */
const bareNamePossessive = (base: string, names: ReadonlySet<string>): boolean =>
  base.length > 2 && base.endsWith('s') && !GIVEN_NAMES.has(base) && !names.has(base) && isNameWord(base.slice(0, -1), names);

/** A word that IS a name or a family word: never left in a shared label. */
function isNameWord(base: string, names: ReadonlySet<string>): boolean {
  return base !== '' && (GIVEN_NAMES.has(base) || names.has(base) || FAMILY_WORDS.has(base));
}

// Run 8 rework (question 120, review findings 3 and 4). A possessive word in a typed label is either a known UK grocery brand (kept
// whole, its words never read as a name: "Ella's Kitchen pouches", "Jacob's cream crackers"), a common noun ("goat's cheese",
// "shepherd's pie"), a name or family word (taken off: "Jay's birthday cake" -> 'birthday cake'), or unknown ("Siobhan's cake"): an
// unknown possessive might be a person, so the label is refused. Capital letters carry no signal (a phone capitalises the first word), so
// "jay's cake" and "Jay's cake" are judged alike. FAIL-SAFE (the shared book): one shared price fewer, never a name shown to everyone.

/** A brand as matched: its words, letters and digits only ("Kellogg's" -> 'kelloggs'); `next` = it is the brand only before one of these. */
interface PossessiveBrand { words: readonly string[]; next?: ReadonlySet<string> }
const brandWord = (w: string): string => w.toLowerCase().replace(/[^\p{L}\p{N}&]/gu, '');
const brand = (name: string, next?: readonly string[]): PossessiveBrand => ({
  words: name.split(' ').map(brandWord).filter(Boolean), ...(next ? { next: new Set(next) } : {}),
});
/**
 * UK grocery brands written with a possessive (checked: each is sold in UK supermarkets). A brand that is also a common given name on its
 * own ("Jacob's") counts only before one of its products, so "Jacob's cake" is still read as a person's.
 */
const POSSESSIVE_BRANDS: readonly PossessiveBrand[] = [
  brand("Kellogg's"), brand("McVitie's"), brand("Sainsbury's"), brand("Hellmann's"),
  brand("Jacob's", ['cream', 'crackers', 'cracker', 'mini', 'cheddars', 'twiglets', 'biscuits', 'savours', 'crinkly', 'crinklys', 'oatcakes', 'thins', 'flatbreads', 'snack', 'snacks']),
  brand("Jordan's", ['cereal', 'cereals', 'granola', 'muesli', 'country', 'crunchy', 'crisp', 'oat', 'oats', 'porridge', 'bar', 'bars', 'frusli', 'simply', 'super', 'honey', 'luxury', 'original']),
  brand("Ella's Kitchen"), brand("Ben's Original"), brand("Lily's Kitchen"), brand("Tony's Chocolonely"), brand("Hartley's"),
  brand("Lyle's"), brand("Nando's"), brand("Walker's"), brand("Uncle Ben's"), brand("Aunt Bessie's"), brand("Ben & Jerry's"),
  brand("Ben and Jerry's"), brand("Mother's Pride"), brand("Colman's"), brand("Patak's"), brand("Sharwood's"), brand("Tunnock's"),
  brand("Rowntree's"), brand("Green & Black's"), brand("Green and Black's"), brand("McCoy's"), brand("Fisherman's Friend"),
  // Not possessive, but its first word is a given name with an 's' ('marks' -> mark): protected so it is never read as one (rework 2).
  brand('Marks & Spencer'), brand('Marks and Spencer'),
];
/** Possessives of common nouns, never a person ("goat's cheese", "shepherd's pie", "today's special"). */
const COMMON_POSSESSIVES = new Set([
  'shepherd', 'shepherds', 'lamb', 'lambs', 'goat', 'goats', 'cow', 'cows', 'sheep', 'ewe', 'ewes', 'hen', 'hens', 'pig', 'pigs', 'calf',
  'farmer', 'farmers', 'baker', 'bakers', 'butcher', 'butchers', 'brewer', 'brewers', 'chef', 'chefs', 'cook', 'cooks', 'miller',
  'ploughman', 'ploughmans', 'fisherman', 'gardener', 'gardeners', 'children', 'child', 'kid', 'kids', 'men', 'women', 'lady', 'ladies',
  'devil', 'devils', 'angel', 'angels', 'bird', 'birds', 'nature', 'natures', 'today', 'world', 'worlds', 'dog', 'dogs', 'cat', 'cats',
]);
/**
 * Words that, right after a name taken off, would leave a different product's name ("Ella's Kitchen" -> 'Kitchen pouches', "Bob's
 * Original" -> 'Original rice'): the label is refused instead of stripped.
 */
const BRAND_TAIL_WORDS = new Set([
  'kitchen', 'kitchens', 'original', 'originals', 'own', 'finest', 'best', 'choice', 'recipe', 'recipes', 'farm', 'farms', 'bakery',
  'deli', 'pantry', 'garden', 'table', 'famous', 'favourite', 'favourites', 'secret', 'special', 'selection', 'signature', 'cuisine',
  'pride', 'friend', 'friends', 'cream', 'golden', 'country', 'traditional',
]);

/** The word positions that belong to a known possessive brand. A one-word brand that is one of the giver's own names is not one. */
function brandPositions(words: readonly string[], names: ReadonlySet<string>): Set<number> {
  const keys = words.map(brandWord);
  const out = new Set<number>();
  for (let i = 0; i < keys.length; i += 1) {
    for (const b of POSSESSIVE_BRANDS) {
      if (i + b.words.length > keys.length || !b.words.every((w, k) => keys[i + k] === w)) continue;
      if (b.next && !b.next.has(keys[i + b.words.length] ?? '')) continue;
      if (b.words.length === 1 && !b.next && names.has(wordBase(words[i]))) continue;
      for (let k = 0; k < b.words.length; k += 1) out.add(i + k);
    }
  }
  return out;
}

/**
 * The known possessive brand a label starts with, as its matched words ("McVitie's digestives" -> ['mcvities'], "Ben & Jerry's ice
 * cream" -> ['ben', '&', 'jerrys']), after any leading "a / the / some". [] when it starts with none (an unknown possessive, a person's).
 * For the grocery search (search/grocery.ts): a brand is the product, where any other leading possessive is taken off as a person's.
 */
export function leadingBrand(label: string): { words: string[]; skip: number } {
  const words = String(label ?? '').trim().split(/\s+/).filter(Boolean);
  let start = 0;
  while (start < words.length && LEAD_FILLER.has(words[start].toLowerCase())) start += 1;
  const at = brandPositions(words.slice(start), new Set());
  let n = 0;
  while (at.has(n)) n += 1;
  return { words: words.slice(start, start + n).map(brandWord), skip: start + n };
}
const LEAD_FILLER = new Set(['a', 'an', 'the', 'some', 'my', 'any']);
/** A word as a brand is matched ("McVitie's" and "Mcvities" are both 'mcvities'). */
export function brandKey(word: string): string { return brandWord(word); }

/**
 * The typed label as the shared book may take it, or null (refused). 'nappies for Jay' -> 'nappies'; 'cake for my mum' -> 'cake';
 * "Jay's nappies" -> 'nappies'; 'bags for life' -> 'bags for life'; "Ella's Kitchen pouches" kept whole (a brand); 'nappies for Jayden'
 * -> null (an unknown word after "for"); "Siobhan's cake" -> null (an unknown possessive); "Bob's Kitchen pouches" -> null (stripping
 * would leave another product's name); 'Jack Daniels' -> null (a name left). `personNames` are the giver's own first name and contacts
 * (matched whatever their case).
 */
export function shareableTypedLabel(label: string, personNames: readonly string[] = []): string | null {
  const names = new Set(personNames.map((n) => wordBase(String(n ?? ''))).filter(Boolean));
  let words = String(label ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  // 1. A "for ..." tail (the last "for" that has words before it).
  const at = words.map(wordBase).lastIndexOf('for');
  if (at > 0) {
    const tail = words.slice(at + 1).map(wordBase).filter((w) => w && !TAIL_FILLER.has(w));
    const person = tail.length === 0 || tail.some((w) => isNameWord(w, names) || FOR_PERSON_WORDS.has(w));
    if (person) words = words.slice(0, at);
    else if (!tail.every((w) => FOR_NOT_A_PERSON.has(w) || PRODUCT_WORDS.has(w) || /^\d/.test(w))) return null;
  }
  // 2. Possessives: a brand is kept whole; a common noun is kept; a name or family word is taken off (unless what follows would then
  //    read as another product); anything else is refused. A word that is a name, a family word or one of the giver's contacts plus an
  //    's' with no apostrophe ("Jays cake", "mums cake", "Jordans cereal") is refused (rework 2 and its follow-up); an unknown word
  //    ending in 's' is an ordinary plural or brand ("Pringles", "Hobnobs") and is kept.
  const brands = brandPositions(words, names);
  const kept: { w: string; brand: boolean }[] = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    if (brands.has(i)) { kept.push({ w, brand: true }); continue; }
    const base = wordBase(w);
    if (isPossessive(w)) {
      if (COMMON_POSSESSIVES.has(base)) { kept.push({ w, brand: false }); continue; }
      if (!isNameWord(base, names)) return null;
    } else if (bareNamePossessive(base, names)) {
      // Name + 's' with no apostrophe is refused, never stripped (follow-up): it is as often a brand ("Jordans cereal", "Harrys
      // razors", "Georges jeans") as a person's, and stripping it would give a brand's price to the bare product ('cereal').
      return null;
    } else {
      kept.push({ w, brand: false });
      continue;
    }
    // A name's possessive is taken off only where it leads the label ("Jay's birthday cake"). Anywhere else it is part of a longer
    // name ("St John's wort" would leave 'St wort'): refused. So is one before a word that would then name another product.
    if (i > 0) return null;
    const next = words[i + 1];
    if (next !== undefined && !brands.has(i + 1) && BRAND_TAIL_WORDS.has(wordBase(next))) return null;
  }
  // 3. A name still left anywhere outside a brand: refused. So is a remainder with no word of two letters or more.
  if (kept.length === 0 || kept.some((k) => !k.brand && isNameWord(wordBase(k.w), names))) return null;
  if (!kept.some((k) => /\p{L}{2,}/u.test(k.w))) return null;
  const out = kept.map((k) => k.w).join(' ').replace(/^[\s,.&+-]+|[\s,.&+-]+$/g, '');
  return out || null;
}

// ---- a receipt line before it is shared (security run S1 fix, always on: a cross-person leak is a defect) --------------------------
// A receipt line is printed text, but a custom order carries the buyer's words ("Birthday cake for Ottoline", "Zebedee card", "Mum's
// flowers"). Unlike a typed label, nothing is taken off: a line that names anyone is refused whole and stays in the person's own basket
// only (the custom item's price is no use to anyone else). FAIL-SAFE (the shared book): when unsure whether a word is a person's name,
// the line is not shared (one shared price fewer), never kept with the name.

/**
 * Words a receipt prints with a capital mid-line that are a shop's or an own-label range's, never a person ('Tesco Finest bread',
 * 'Sainsbury's Taste the Difference ham'). Matched lower case, letters only.
 */
const RECEIPT_CAPITAL_WORDS = new Set([
  'tesco', 'sainsburys', 'asda', 'morrisons', 'aldi', 'lidl', 'waitrose', 'coop', 'iceland', 'ocado', 'm&s', 'ms', 'boots', 'superdrug',
  'finest', 'extra', 'special', 'taste', 'difference', 'essentials', 'everyday', 'value', 'basics', 'smartprice', 'deluxe', 'specially',
  'selected', 'by', 'the', 'and', 'of', 'with', 'in',
]);

/**
 * The receipt line as the shared book may take it, or null (refused). Refused when the typed-label check (shareableTypedLabel, with the
 * person's own names and contacts) would take or refuse anything (a "for <someone>" tail, a name's possessive, a given name, a family
 * word, a contact anywhere), and when a line written in mixed case has a capitalised word after its first that is not a product, shop or
 * range word or part of a known brand ("Birthday cake for Ottoline", "Card Zebedee"). A line printed all in capitals, or in title case,
 * says nothing by its capitals, so only the name checks apply. 'Hovis wholemeal bread', 'Semi Skimmed Milk 2.272L' and 'Ben & Jerry's
 * ice cream' are kept.
 */
export function shareableReceiptLabel(label: string, personNames: readonly string[] = []): string | null {
  const s = String(label ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[\s,.&+-]+|[\s,.&+-]+$/g, '');
  if (!s) return null;
  if (!/\p{L}{2,}/u.test(s)) return s; // no word at all ('12345'): no name in it; the book's other rules decide (it has no item key)
  if (shareableTypedLabel(s, personNames) !== s) return null; // something person-shaped was found: refused whole, never stripped
  const words = s.split(' ');
  const mixedCase = words.some((w) => /^\p{Ll}/u.test(w));
  if (!mixedCase) return s;
  const names = new Set(personNames.map((n) => wordBase(String(n ?? ''))).filter(Boolean));
  const brands = brandPositions(words, names);
  for (let i = 1; i < words.length; i += 1) {
    const w = words[i];
    if (brands.has(i) || !/^\p{Lu}/u.test(w)) continue;
    if (/^\p{Lu}{1,3}$/u.test(w)) continue; // a short code printed in capitals ('UHT', 'XL', 'BBQ')
    const base = wordBase(w);
    if (base === '' || /\d/.test(base)) continue; // a size or count ('2.272L', '6PK')
    if (PRODUCT_WORDS.has(base) || RECEIPT_CAPITAL_WORDS.has(base) || FOR_NOT_A_PERSON.has(base) || COMMON_POSSESSIVES.has(base)) continue;
    return null;
  }
  return s;
}

type Checked = { row: Omit<StoredPriceRow, 'contributors' | 'source'>; source: 'receipt' | 'typed' };

/** Every rule an observation must pass. FAIL-SAFE: anything not sure is refused (nothing is shared). */
function check(o: PriceObservation, userId: string): Checked | PriceAddRefusal {
  if (o?.source === 'search') return 'search_not_shared'; // searched prices have rows of their own (addSearched), never these
  if (o?.source !== 'receipt' && o?.source !== 'typed') return 'source';
  if (o.source === 'receipt' && o.reconciled !== true) return 'not_reconciled';
  if (typeof userId !== 'string' || !userId) return 'user';
  const info = COUNTRIES[o.country as CountryCode];
  if (!info || !Object.prototype.hasOwnProperty.call(COUNTRIES, o.country)) return 'country';
  if (o.currency !== info.currency) return 'currency';
  // A small-format key ('TESCO EXPRESS', question 118) is a shop key of its own; every other key must be shopKeyOf's.
  if (typeof o.shopKey !== 'string' || formatShopKeyOf(o.shopKey) !== o.shopKey) return 'shop';
  // Question 120: a typed label loses a "for <name>" tail and a possessive name first, and is refused if a name is still left.
  const names = Array.isArray(o.personNames) ? o.personNames : [];
  // Security run S1 fix: a receipt line that names anyone is refused whole (shareableReceiptLabel). FAIL-SAFE: one shared price fewer.
  const given = o.source === 'typed' ? shareableTypedLabel(o.label, names) : shareableReceiptLabel(o.label, names);
  if (given === null) return 'label';
  const label = tidyLabel(given);
  if (!label) return 'label';
  const stripped = o.source === 'typed' && label !== tidyLabel(o.label);
  let itemKey: string | null;
  if (o.itemKey === undefined || stripped) itemKey = itemKeyOf(label); // a stripped label's key is made from what is left, never the words taken off
  else if (itemKeyOf(o.itemKey) !== o.itemKey) itemKey = null;
  else if (shareableTypedLabel(o.itemKey, names) !== o.itemKey) return 'label'; // a key (typed or from a receipt) that carries a name
  else itemKey = o.itemKey;
  if (!itemKey) return 'item';
  if (!isMinor(o.amountMinor) || o.amountMinor > PRICE_MAX_MINOR[o.currency]) return 'amount';
  if (!isDay(o.seenDay) || !isDay(o.today) || diffDays(o.today, o.seenDay) > 1) return 'day';
  // A loyalty price is kept only when it is a real one: from a reconciled receipt, a whole amount below the regular price, with a scheme
  // Stash knows. A typed one is ignored (FAIL-SAFE: one price fewer, never one person's figure shown to everyone).
  const loyaltyOk = o.source === 'receipt' && isMinor(o.loyaltyMinor) && o.loyaltyMinor < o.amountMinor
    && LOYALTY_SCHEMES.includes(o.loyaltyScheme as LoyaltyScheme);
  return {
    source: o.source,
    row: {
      country: o.country, shopKey: o.shopKey, itemKey, label, size: sizeOfItemKey(itemKey), priceMinor: o.amountMinor, currency: o.currency,
      loyaltyMinor: loyaltyOk ? (o.loyaltyMinor as number) : null, loyaltyScheme: loyaltyOk ? (o.loyaltyScheme as LoyaltyScheme) : null,
      seenDay: o.seenDay,
    },
  };
}

/** The person's hash in a contributor entry ('r.<hash>.120.clubcard' -> '<hash>'). */
export const contributorHashOf = (c: string): string => c.slice(2).split('.')[0];
const hashOf = contributorHashOf;

/**
 * The loyalty price of a row, from its receipt contributors only: each receipt that printed one says so in its own entry. None when no
 * remaining receipt printed one, or when the receipts disagree on the scheme; two loyalty prices for one scheme keep the HIGHER (never
 * promise a bigger saving than someone paid). So a loyalty price leaves with the last person who gave it.
 */
export function rowLoyalty(contributors: readonly string[], priceMinor: Pence): { loyaltyMinor: Pence | null; loyaltyScheme: LoyaltyScheme | null } {
  let minor: number | null = null;
  let scheme: LoyaltyScheme | null = null;
  for (const c of contributors) {
    if (!c.startsWith('r.')) continue;
    const [, m, sc] = c.slice(2).split('.');
    if (m === undefined) continue;
    const n = Number(m);
    if (!isMinor(n) || n >= priceMinor || !LOYALTY_SCHEMES.includes(sc as LoyaltyScheme)) continue;
    if (scheme !== null && scheme !== sc) return { loyaltyMinor: null, loyaltyScheme: null };
    scheme = sc as LoyaltyScheme;
    minor = minor === null ? n : Math.max(minor, n);
  }
  return minor === null ? { loyaltyMinor: null, loyaltyScheme: null } : { loyaltyMinor: minor, loyaltyScheme: scheme };
}

/** A row with its source and loyalty cache made again from its contributors. */
function withContributors(r: StoredPriceRow, contributors: string[]): StoredPriceRow {
  return { ...r, contributors, source: rowSource(contributors), ...rowLoyalty(contributors, r.priceMinor) };
}
const people = (contributors: readonly string[]): Set<string> => new Set(contributors.map(hashOf));
const rowSource = (contributors: readonly string[]): 'receipt' | 'typed' => (contributors.some((c) => c.startsWith('r.')) ? 'receipt' : 'typed');

/**
 * Is this row readable by people who did not give it? A receipt row: yes. A typed row: only when TYPED_PRICE_MIN_PEOPLE different
 * people typed this same price for this country, shop and item within PRICE_FRESH_DAYS of this row's day. `siblings` are every row of
 * the same (country, shop, item).
 */
export function rowShared(row: StoredPriceRow, siblings: readonly StoredPriceRow[]): boolean {
  if (rowSource(row.contributors) === 'receipt') return true;
  const typed = new Set<string>();
  for (const r of siblings) {
    if (r.priceMinor !== row.priceMinor || r.shopKey !== row.shopKey || r.country !== row.country || r.itemKey !== row.itemKey) continue;
    if (Math.abs(diffDays(r.seenDay, row.seenDay)) > PRICE_FRESH_DAYS) continue;
    for (const c of r.contributors) if (c.startsWith('t.')) typed.add(hashOf(c));
  }
  return typed.size >= TYPED_PRICE_MIN_PEOPLE;
}

// ---- searched prices (run 8, task 16.1) ---------------------------------------------------------------------------------------

/**
 * The page address as a searched row keeps it: https only, host and path (no query string, no fragment, no credentials: a query string
 * can carry the search words), at most SEARCHED_URL_MAX characters. null when it is not such an address.
 */
export function searchedUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname)) return null;
  const out = `https://${u.hostname.toLowerCase()}${u.pathname}`;
  return out.length <= SEARCHED_URL_MAX ? out : null;
}

/**
 * The item key a searched row may be kept under: a valid key that the shared book would take as a label, with no name, family word,
 * possessive or "for <person>" tail left (tidyLabel and shareableTypedLabel, with the asker's own names). FAIL-SAFE: anything doubtful
 * is not kept (one search more).
 */
export function searchedItemKey(itemKey: unknown, personNames: readonly string[] = []): string | null {
  if (typeof itemKey !== 'string' || itemKeyOf(itemKey) !== itemKey) return null;
  if (tidyLabel(itemKey) === null || shareableTypedLabel(itemKey, personNames) !== itemKey) return null;
  return itemKey;
}

/** Little words a page title may leave out. */
const TITLE_FILLER = new Set(['and', 'of', 'the', 'a', 'an', 'with', 'in', 'x']);
/** A word with a plain plural 's' taken off ('pints' -> 'pint', 'pizzas' -> 'pizza'); short words and 'ss' are left. */
const singularWord = (w: string): string => (/^[a-z]+$/.test(w) && w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
/** Millilitres in a pint, as UK shops print it ('4 Pints' = '2.272L'). */
const ML_PER_PINT = 568;
/** A size token written one way: volume in ml, weight in g, a pint as ml; a multipack keeps its count ('4x415g', '1pint' -> '568ml'). */
function canonicalSize(token: string): string | null {
  const m = /^(?:(\d+)x)?(\d+(?:\.\d+)?)(ml|cl|l|g|kg|pint|pack|oz|lb)$/.exec(token);
  if (!m) return null;
  const n = Number(m[2]);
  const [value, unit] = m[3] === 'l' ? [n * 1000, 'ml'] : m[3] === 'cl' ? [n * 10, 'ml'] : m[3] === 'pint' ? [n * ML_PER_PINT, 'ml']
    : m[3] === 'kg' ? [n * 1000, 'g'] : [n, m[3]];
  return `${m[1] ? `${Number(m[1])}x` : ''}${Math.round(value * 1000) / 1000}${unit}`;
}

/**
 * Task 16.1 review finding 1: does the matched page's title name exactly this item? Every word of the key (bar TITLE_FILLER; a plain
 * plural 's' ignored) and every size in it (units written one way: '1pint' = '568ml', '1l' = '1000ml', '1kg' = '1000g') must stand in
 * the title. 'semi skimmed milk 1pint' is not covered by 'Semi Skimmed Milk 2.272L, 4 Pints'; 'chicken breast fillets 1kg' is not
 * covered by 'Chicken Thighs 1kg'; 'kwabenas milk' is not covered by any shop's title. FAIL-SAFE: not covered = not kept (the person
 * still gets their own answer).
 */
export function titleCoversItemKey(itemKey: string, title: string): boolean {
  const have = keyWords(title).split(' ').filter(Boolean);
  if (have.length === 0) return false;
  const words = new Set(have.filter((t) => !SIZE_TOKEN.test(t)).map(singularWord));
  const sizes = new Set(have.map(canonicalSize).filter((x): x is string => x !== null));
  const want = String(itemKey ?? '').split(' ').filter(Boolean);
  if (!want.some((t) => !SIZE_TOKEN.test(t))) return false;
  return want.every((t) => (SIZE_TOKEN.test(t)
    ? (canonicalSize(t) !== null && sizes.has(canonicalSize(t) as string))
    : TITLE_FILLER.has(t) || words.has(singularWord(t))));
}

/** A main shop's key as a searched row keeps it: shopKeyOf's own key, never a small format ('TESCO EXPRESS'). */
const searchedShopOk = (shopKey: unknown): shopKey is string =>
  typeof shopKey === 'string' && shopKeyOf(shopKey) === shopKey && smallFormatOf(shopKey) === null;

/** A searched regular price is used while seen at most SEARCH_PRICE_FRESH_DAYS before today (and never one dated after it). */
const searchedFresh = (seen: IsoDay, today: IsoDay): boolean => seen <= today && diffDays(seen, today) <= SEARCH_PRICE_FRESH_DAYS;
/** A loyalty price is current until its end date, or SEARCH_PRICE_FRESH_DAYS when none was read. */
const loyaltyCurrent = (r: SearchedPriceRow, today: IsoDay): boolean =>
  r.seenDay <= today && (r.endsDay !== null ? today <= r.endsDay : diffDays(r.seenDay, today) <= SEARCH_PRICE_FRESH_DAYS);

/** Every rule a searched price must pass. Returns the rows to keep, or why not. */
function checkSearched(o: SearchedPriceObservation): { regular: SearchedPriceRow; loyalty: SearchedPriceRow | null } | SearchedAddRefusal {
  const e = o?.evidence;
  if (!e || e.source !== 'search') return 'source';
  if (!Object.prototype.hasOwnProperty.call(COUNTRIES, o.country)) return 'country';
  if (e.currency !== COUNTRIES[o.country].currency) return 'currency';
  if (!searchedShopOk(o.shopKey)) return 'shop';
  const names = Array.isArray(o.personNames) ? o.personNames : [];
  const itemKey = searchedItemKey(o.itemKey, names);
  if (!itemKey) return 'item';
  // Review finding 4: the asker's own words pass the same typed-label rules as a typed price (question 120): "Kwabena's milk", "milk
  // for Jayden" are refused here even when the cleaned key ('milk') is plain. Read only, never stored.
  if (o.said !== undefined && shareableTypedLabel(String(o.said), names) === null) return 'item';
  if (typeof o.title !== 'string' || !titleCoversItemKey(itemKey, o.title)) return 'title';
  if (!isMinor(e.amountMinor) || e.amountMinor > PRICE_MAX_MINOR[e.currency]) return 'amount';
  const url = searchedUrl(e.url);
  if (!url) return 'url';
  if (!isDay(o.today) || !isDay(e.seenDay) || !searchedFresh(e.seenDay, o.today)) return 'day';
  const base = { country: o.country, shopKey: o.shopKey, itemKey, currency: e.currency, url, seenDay: e.seenDay };
  const regular: SearchedPriceRow = { ...base, loyalty: 'regular', priceMinor: e.amountMinor, endsDay: null };
  // A loyalty price is its own row (never mixed with the regular one), kept only when it is a real one; anything else drops it. An end
  // date already past drops it too (review finding 3: never 7 more days for an offer that has ended); no end date read = 7 days.
  const ends = isDay(o.loyaltyEnds) ? o.loyaltyEnds : null;
  const loyaltyOk = isMinor(e.loyaltyMinor) && e.loyaltyMinor < e.amountMinor && LOYALTY_SCHEMES.includes(e.loyaltyScheme as LoyaltyScheme)
    && (ends === null || ends >= o.today);
  const loyalty: SearchedPriceRow | null = loyaltyOk
    ? { ...base, loyalty: e.loyaltyScheme as LoyaltyScheme, priceMinor: e.loyaltyMinor as number, endsDay: ends }
    : null;
  return { regular, loyalty };
}

/** The book over a store's backend. Both stores (SQLite, the in-memory JSON one) use this, so the rules are the same in both. */
export function createPriceBook(backend: PriceBookBackend, contributorHash: ContributorHash): PriceBook {
  /** Writes one checked observation for one person. Runs inside the caller's `backend.tx`. */
  const putChecked = (c: Checked, userId: string): { ok: true; status: 'added' | 'already'; shared: boolean } => {
    const { row } = c;
    const tag = c.source === 'receipt' ? 'r' : 't';
    const hash = contributorHash(userId, row.country, row.shopKey, row.itemKey);
    // A receipt that printed a loyalty price carries it in this person's own entry (so it leaves with them on delete).
    const me = `${tag}.${hash}${tag === 'r' && row.loyaltyMinor !== null ? `.${row.loyaltyMinor}.${row.loyaltyScheme}` : ''}`;
    const existing = backend.get(row);
    let status: 'added' | 'already' = 'added';
    let saved: StoredPriceRow;
    if (!existing) {
      saved = withContributors({ ...row, source: c.source, contributors: [] }, [me]);
      backend.put(saved);
    } else {
      // This person's earlier entry of the same kind is replaced (the same receipt sent again counts once). The first label is kept.
      const mine = existing.contributors.filter((x) => x.startsWith(`${tag}.`) && hashOf(x) === hash);
      if (mine.length > 0) status = 'already';
      const contributors = [...existing.contributors.filter((x) => !mine.includes(x)), me];
      saved = withContributors(existing, contributors);
      if (!(mine.length === 1 && mine[0] === me)) backend.put(saved);
    }
    const shared = rowShared(saved, backend.group(saved.country, saved.shopKey, saved.itemKey));
    return { ok: true as const, status, shared };
  };

  return {
    add(observation, userId) {
      const c = check(observation, userId);
      if (typeof c === 'string') return { ok: false, reason: c };
      return backend.tx(() => putChecked(c, userId));
    },

    moveReceiptShop(userId, m) {
      if (typeof userId !== 'string' || !userId || !m || typeof m.from !== 'string' || typeof m.to !== 'string') return 0;
      // Only a main shop to its own small format (never sideways, never back): the receipt's payment named the format.
      const format = smallFormatOf(m.to);
      if (!format || format.main !== m.from || !Object.prototype.hasOwnProperty.call(COUNTRIES, m.country)) return 0;
      return backend.tx(() => {
        const h = contributorHash(userId, m.country, m.from, m.itemKey);
        let moved = 0;
        for (const r of backend.group(m.country, m.from, m.itemKey)) {
          if (r.seenDay !== m.seenDay) continue;
          const mine = r.contributors.filter((c) => c.startsWith('r.') && hashOf(c) === h);
          if (mine.length === 0) continue;
          const left = r.contributors.filter((c) => !mine.includes(c));
          if (left.length === 0) backend.delete(r);
          else backend.put(withContributors(r, left));
          const own = rowLoyalty(mine, r.priceMinor); // this person's own loyalty price only
          const c = check({
            country: r.country, currency: r.currency, shopKey: m.to, label: r.label, itemKey: r.itemKey, amountMinor: r.priceMinor,
            ...(own.loyaltyMinor !== null && own.loyaltyScheme !== null ? { loyaltyMinor: own.loyaltyMinor, loyaltyScheme: own.loyaltyScheme } : {}),
            seenDay: r.seenDay, today: m.today, source: 'receipt', reconciled: true,
          }, userId);
          if (typeof c === 'string') continue; // FAIL-SAFE: a row that no longer passes is simply not kept at the format
          putChecked(c, userId);
          moved += 1;
        }
        return moved;
      });
    },

    find(q) {
      if (!q || !Object.prototype.hasOwnProperty.call(COUNTRIES, q.country) || !isDay(q.today) || !isDay(q.onOrAfterDay)) return [];
      if (typeof q.itemKey !== 'string' || itemKeyOf(q.itemKey) !== q.itemKey) return []; // a key that is not a key matches nothing
      const rows = backend.byItem(q.country, q.itemKey, q.shopKey);
      const hits: PriceHit[] = [];
      const myHash = new Map<string, string>();
      for (const r of rows) {
        if (r.itemKey !== q.itemKey || r.country !== q.country || (q.shopKey !== undefined && r.shopKey !== q.shopKey)) continue;
        if (r.seenDay < q.onOrAfterDay || r.seenDay > q.today) continue;
        if (!rowShared(r, rows)) continue;
        let mine = false;
        if (q.userId) {
          if (!myHash.has(r.shopKey)) myHash.set(r.shopKey, contributorHash(q.userId, r.country, r.shopKey, r.itemKey));
          mine = people(r.contributors).has(myHash.get(r.shopKey) as string);
        }
        const stale = diffDays(r.seenDay, q.today) > PRICE_FRESH_DAYS;
        const shop = shopLabel(r.shopKey);
        const evidence: PriceEvidence = { amountMinor: r.priceMinor, currency: r.currency, source: 'book', seenDay: r.seenDay, shop };
        const loyalty = rowLoyalty(r.contributors, r.priceMinor); // from the contributors, never only the cached column
        if (loyalty.loyaltyMinor !== null && loyalty.loyaltyScheme !== null) { evidence.loyaltyMinor = loyalty.loyaltyMinor; evidence.loyaltyScheme = loyalty.loyaltyScheme; }
        if (stale) evidence.stale = true;
        const hit: PriceHit = {
          country: r.country, shopKey: r.shopKey, shop, itemKey: r.itemKey, label: r.label, size: r.size, priceMinor: r.priceMinor,
          currency: r.currency, seenDay: r.seenDay, source: rowSource(r.contributors), people: people(r.contributors).size, stale, mine, evidence,
        };
        if (evidence.loyaltyMinor !== undefined) { hit.loyaltyMinor = evidence.loyaltyMinor; hit.loyaltyScheme = evidence.loyaltyScheme; }
        hits.push(hit);
      }
      return hits.sort((a, b) =>
        Number(a.stale) - Number(b.stale)
        || (a.seenDay < b.seenDay ? 1 : a.seenDay > b.seenDay ? -1 : 0)
        || Number(a.source !== 'receipt') - Number(b.source !== 'receipt')
        || b.people - a.people
        || a.priceMinor - b.priceMinor
        || (a.shopKey < b.shopKey ? -1 : a.shopKey > b.shopKey ? 1 : 0));
    },

    forgetUser(userId) {
      if (typeof userId !== 'string' || !userId) return 0;
      return backend.tx(() => {
        let changed = 0;
        for (const g of backend.itemGroups()) {
          const h = contributorHash(userId, g.country, g.shopKey, g.itemKey);
          for (const r of backend.group(g.country, g.shopKey, g.itemKey)) {
            const left = r.contributors.filter((c) => hashOf(c) !== h);
            if (left.length === r.contributors.length) continue;
            changed += 1;
            if (left.length === 0) backend.delete(r);
            else backend.put(withContributors(r, left)); // the loyalty price is made again from who is left: gone if only they gave it
          }
        }
        return changed;
      });
    },

    size: () => backend.count(),

    addSearched(o) {
      const c = checkSearched(o);
      if (typeof c === 'string') return { ok: false, reason: c };
      backend.tx(() => {
        backend.searchedPut(c.regular);
        // The new search replaces every loyalty row: an older offer the page no longer shows is not kept beside the new price.
        for (const r of backend.searchedGroup(c.regular.country, c.regular.shopKey, c.regular.itemKey)) {
          if (r.loyalty !== 'regular' && r.loyalty !== c.loyalty?.loyalty) backend.searchedDelete(r);
        }
        if (c.loyalty) backend.searchedPut(c.loyalty);
      });
      return { ok: true };
    },

    findSearched(q) {
      if (!q || !Object.prototype.hasOwnProperty.call(COUNTRIES, q.country) || !isDay(q.today)) return null;
      if (!searchedShopOk(q.shopKey) || searchedItemKey(q.itemKey) === null) return null;
      const rows = backend.searchedGroup(q.country, q.shopKey, q.itemKey);
      const regular = rows.find((r) => r.loyalty === 'regular');
      if (!regular || regular.currency !== COUNTRIES[q.country].currency || !searchedFresh(regular.seenDay, q.today)) return null;
      const evidence: PriceEvidence = {
        amountMinor: regular.priceMinor, currency: regular.currency, source: 'search', seenDay: regular.seenDay, shop: shopLabel(regular.shopKey), url: regular.url,
      };
      // An ended loyalty price is never shown (its end date passed, or it is older than SEARCH_PRICE_FRESH_DAYS with none read).
      const loyal = rows.find((r) => r.loyalty !== 'regular' && r.priceMinor < regular.priceMinor && loyaltyCurrent(r, q.today));
      if (loyal) { evidence.loyaltyMinor = loyal.priceMinor; evidence.loyaltyScheme = loyal.loyalty as LoyaltyScheme; }
      return evidence;
    },

    searchedSize: () => backend.searchedCount(),

    pruneSearched(today) {
      if (!isDay(today)) return 0; // FAIL-SAFE: no day we can trust, nothing deleted
      return backend.searchedDeleteBefore(addDays(today, -PRICE_ROW_DAYS));
    },
  };
}

// ---- the in-memory backend (the JSON store: tests and the demo) -----------------------------------------------------------------
const rowId = (k: PriceRowKey): string => JSON.stringify([k.country, k.shopKey, k.itemKey, k.seenDay, k.priceMinor]);
const copyRow = (r: StoredPriceRow): StoredPriceRow => ({ ...r, contributors: [...r.contributors] });

/** The same backend in memory. A write that throws inside `tx` leaves the rows as they were before it. */
export function memoryPriceBackend(): PriceBookBackend {
  let rows = new Map<string, StoredPriceRow>();
  let searched = new Map<string, SearchedPriceRow>();
  const searchedId = (k: Pick<SearchedPriceRow, 'country' | 'shopKey' | 'itemKey' | 'loyalty'>): string => JSON.stringify([k.country, k.shopKey, k.itemKey, k.loyalty]);
  return {
    tx(fn) {
      const before = new Map(rows);
      const searchedBefore = new Map(searched);
      try { return fn(); } catch (e) { rows = before; searched = searchedBefore; throw e; }
    },
    get: (k) => { const r = rows.get(rowId(k)); return r ? copyRow(r) : undefined; },
    put: (r) => { rows.set(rowId(r), copyRow(r)); },
    delete: (k) => { rows.delete(rowId(k)); },
    byItem: (country, itemKey, shopKey) => [...rows.values()]
      .filter((r) => r.country === country && r.itemKey === itemKey && (shopKey === undefined || r.shopKey === shopKey)).map(copyRow),
    itemGroups: () => {
      const seen = new Map<string, Pick<StoredPriceRow, 'country' | 'shopKey' | 'itemKey'>>();
      for (const r of rows.values()) seen.set(JSON.stringify([r.country, r.shopKey, r.itemKey]), { country: r.country, shopKey: r.shopKey, itemKey: r.itemKey });
      return [...seen.values()];
    },
    group: (country, shopKey, itemKey) => [...rows.values()]
      .filter((r) => r.country === country && r.shopKey === shopKey && r.itemKey === itemKey).map(copyRow),
    count: () => rows.size,
    searchedGroup: (country, shopKey, itemKey) => [...searched.values()]
      .filter((r) => r.country === country && r.shopKey === shopKey && r.itemKey === itemKey).map((r) => ({ ...r })),
    searchedPut: (r) => { searched.set(searchedId(r), { ...r }); },
    searchedDelete: (k) => { searched.delete(searchedId(k)); },
    searchedCount: () => searched.size,
    searchedDeleteBefore(day) {
      let n = 0;
      for (const [id, r] of searched) if (r.seenDay < day) { searched.delete(id); n += 1; }
      return n;
    },
  };
}

// Pricing a basket (task 10.4): the price ladder for one item at one shop, and the evidence rules for the reply.
//
// THE LADDER (per item, stopping at the first hit):
//   1. a price the person typed in this answer ("chicken 5.50")                         -> 'typed'
//   2. the person's OWN receipts at that shop, seen within PRICE_FRESH_DAYS               -> 'receipt'
//   3. the shared price book (receipts, then prices typed by TYPED_PRICE_MIN_PEOPLE people; book.ts), fresh rows only -> 'book'
//   4. search/service.ts lookupGroceryPrice, which (run 8, task 16.1, while shareSearchPrices(env) is on) first reads the shared
//      book's SEARCHED rows (a fresh price at the main shop: no request, nothing spent), then Parallel within the person's quota,
//      keeping what it finds there for everyone                                            -> 'search'
//   5. unknown: listed as unknown, NEVER estimated ("No price yet").
// Rungs 1 to 3 are synchronous and read only what is stored; rung 4 runs after the webhook returns (brain/basketTurn.ts). So a receipt
// price (the person's own, or the shared book's) always beats a searched one for the same item and shop: rung 4 is reached only when
// rungs 1 to 3 found nothing, and a searched price is never mixed into a receipt's row (searched prices have rows of their own).
//
// RULE A: every price here is evidence (PriceEvidence) from exactly one of those sources; nothing here changes the week, the day or a
// logged amount, and the bank's amount stays the truth for a total. RULE B (run 8): a searched price is kept on the person's own
// basket record and, while sharing is on, in the book's searched rows (nothing about the person). Rung 2 reads only baskets that came
// from a RECEIPT (source 'receipt'), never a typed basket; rung 3 and cheaperElsewhere never read searched rows (book.ts find).
//
// KEYS LEAN SPECIFIC (AGENT-RULES fail-safe, a remembered answer): an item matches by its whole item key, with only a plural 's' on
// the last word ignored ('pizzas' / 'pizza'). The person's own receipts also match when every typed word is in exactly ONE kept receipt
// product at that shop ("milk" -> their 'Semi Skimmed Milk 2.272L'): that price is still theirs, but it is shown as "about".
//
// SMALL-FORMAT SHOPS (run 8, question 118): at Tesco Express, Sainsbury's Local, Morrisons Daily or Asda Express (book.ts SMALL_FORMATS)
// rungs 2 and 3 read that format's own rows first; only then the main shop's, and a price taken from the main shop is marked
// (`fallback`) so the reply says "Tesco price; Express can be higher". A searched online price is always the main shop's and is marked
// the same way at a small format. A main-shop visit never reads a small format's rows.
import type { Basket, BasketItem, CountryCode, CurrencyCode, IsoDay, LoyaltyScheme, Pence, PriceEvidence, UserState } from '../types';
import { addDays, diffDays } from '../clock';
import { formatShopKeyOf, itemKeyOf, mainShopKeyOf, PRICE_FRESH_DAYS, shopLabel, smallFormatOf, type PriceBook, type PriceHit } from './book';

/** The most items of one basket that are looked up through Parallel (each lookup is at most two Parallel requests). */
export const BASKET_SEARCH_MAX = 6;
/** "Cheaper elsewhere" needs the other shop at least this share cheaper per unit... */
export const CHEAPER_SHARE_MIN = 0.15;
/** ...and at least this much cheaper for the line, per currency (£1; ₦2,000, the THRESHOLDS ratio). */
export const CHEAPER_MIN_MINOR: Record<CurrencyCode, Pence> = { GBP: 100, NGN: 200_000, USD: 100, CAD: 200 };

/** The shop each loyalty scheme belongs to, by price-book shop key (the same table as brain/knowledge.ts LOYALTY_SHOP). */
const SCHEME_OF_SHOP: Record<string, LoyaltyScheme> = {
  TESCO: 'clubcard', SAINSBURYS: 'nectar', MORRISONS: 'more', LIDL: 'lidl_plus', ASDA: 'asda_rewards',
};

/** The loyalty scheme of a shop key, or null. */
export function schemeOfShop(shopKey: string): LoyaltyScheme | null {
  return SCHEME_OF_SHOP[mainShopKeyOf(shopKey.toUpperCase())] ?? null; // a small format takes its main shop's card (Clubcard at Express)
}

// ---- small-format shops (question 118) ------------------------------------------------------------------------------------------

/** A price at a small-format visit that came from the main shop: "Tesco price; Express can be higher". */
export interface ShopFallback {
  /** The main shop as replies name it ('Tesco'). */
  main: string;
  /** The format's own word ('Express'). */
  format: string;
}

/** The fallback mark for a visit at this shop key, or undefined when the shop is not a small format. */
export function smallFormatFallback(shopKey: string): ShopFallback | undefined {
  const f = smallFormatOf(shopKey);
  return f ? { main: shopLabel(f.main), format: f.word } : undefined;
}

/**
 * The shop a basket visit is priced at: the visit's own key, or the small format its bank line names ('TESCO EXPRESS 1234' on a visit
 * the habit keyed 'TESCO' -> Tesco Express). FAIL-SAFE: a payment that is not found, or names another shop, leaves the visit as it is.
 */
export function visitShop(state: UserState, visit: { shopKey: string; shop: string; txnId?: string }): { shopKey: string; shop: string } {
  const txn = visit.txnId ? state.txns.find((t) => t.id === visit.txnId) : undefined;
  const key = txn ? formatShopKeyOf(txn) : null;
  const f = key ? smallFormatOf(key) : null;
  return f && f.main === visit.shopKey ? { shopKey: f.key, shop: f.label } : { shopKey: visit.shopKey, shop: visit.shop };
}

// ---- keys -----------------------------------------------------------------------------------------------------------------------

/** The key with a plural 's' on its last plain word taken off ('frozen pizzas' -> 'frozen pizza'); sizes and short words are left. */
export function singularKey(key: string): string {
  const w = key.split(' ');
  const last = w[w.length - 1];
  if (/^[a-z]+$/.test(last) && last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) w[w.length - 1] = last.slice(0, -1);
  return w.join(' ');
}

/** The keys an item is looked up under in the book: as typed, and with or without the plural 's'. Each is a valid book key. */
export function keyForms(itemKey: string): string[] {
  const one = singularKey(itemKey);
  const last = one.split(' ').pop() ?? '';
  const many = /^[a-z]+$/.test(last) && !last.endsWith('s') ? `${one}s` : one;
  return [...new Set([itemKey, one, many])].filter((k) => itemKeyOf(k) === k);
}

const sameItem = (a: string, b: string): boolean => singularKey(a) === singularKey(b);
const wordsOf = (key: string): string[] => singularKey(key).split(' ').filter(Boolean).map((w) => singularKey(w));

// ---- what the ladder works on ---------------------------------------------------------------------------------------------------

/** One item the person said they got (brain/basketTurn.ts parseBasketText). */
export interface WantedItem {
  /** As the person wrote it, tidied ('pizzas', 'warburtons toastie'). */
  name: string;
  itemKey: string;
  quantity: number;
  /** A price the person typed for this line ("chicken 5.50", "2 pizzas £6"), in minor units. */
  typedLineMinor?: Pence;
  /** The typed price of one, only when it is certain (one item, "each", or a line that divides exactly). */
  typedUnitMinor?: Pence;
  /** The words that may be searched for (names taken out), '' when it may not be searched. */
  searchText?: string;
}

export type Rung = 'typed' | 'receipt' | 'book' | 'search' | 'unknown';

export interface PricedItem extends WantedItem {
  rung: Rung;
  /** The price of ONE (receipt, book, search; typed when certain). Absent for 'unknown'. */
  evidence?: PriceEvidence;
  /** Rung 2 matched by its words, not its whole key: shown as "about". */
  approx: boolean;
  /** Question 118: at a small-format shop this price is the main shop's (its rows, its receipt, or online). */
  fallback?: ShopFallback;
}

export interface LadderCtx {
  state: UserState;
  book: PriceBook;
  userId: string;
  country: CountryCode;
  currency: CurrencyCode;
  shopKey: string;
  /** The shop as replies name it ('Tesco'). */
  shop: string;
  /** The visit's day (typed prices are dated by it). */
  day: IsoDay;
  today: IsoDay;
}

const fresh = (seen: IsoDay, today: IsoDay): boolean => seen <= today && diffDays(seen, today) <= PRICE_FRESH_DAYS;

/** The person's own receipt baskets at a shop, seen within PRICE_FRESH_DAYS, newest first. Typed baskets are never read (rule B). */
function ownReceipts(state: UserState, shopKey: string | null, today: IsoDay, currency: CurrencyCode): Basket[] {
  return (state.baskets ?? [])
    .filter((b) => b.source === 'receipt' && b.currency === currency && b.shopKey && (shopKey === null || b.shopKey === shopKey) && fresh(b.day, today))
    .sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
}

/** One unit's regular and loyalty price from a receipt line, only when both divide exactly. */
function receiptUnit(item: BasketItem, scheme: LoyaltyScheme | null): { amountMinor: Pence; loyaltyMinor?: Pence } | null {
  const qty = item.quantity;
  if (!item.lineMinor || !Number.isInteger(qty) || qty < 1 || item.lineMinor % qty !== 0) return null;
  const unit = item.lineMinor / qty;
  const saving = item.loyaltySavingMinor ?? 0;
  if (scheme && saving > 0 && saving % qty === 0 && unit - saving / qty > 0) return { amountMinor: unit, loyaltyMinor: unit - saving / qty };
  return { amountMinor: unit };
}

function receiptEvidence(b: Basket, item: BasketItem): PriceEvidence | null {
  const scheme = schemeOfShop(b.shopKey);
  const unit = receiptUnit(item, scheme);
  if (!unit) return null;
  const e: PriceEvidence = { amountMinor: unit.amountMinor, currency: b.currency, source: 'receipt', seenDay: b.day, shop: b.shop };
  if (unit.loyaltyMinor !== undefined && scheme) { e.loyaltyMinor = unit.loyaltyMinor; e.loyaltyScheme = scheme; }
  return e;
}

/**
 * Rung 2: the item on the person's own receipts at this shop (newest first). The whole key first; then, when every typed word is in
 * exactly one distinct kept product at the shop, that product (approx). FAIL-SAFE: two different products could be meant -> no price.
 */
export function ownReceiptPrice(state: UserState, o: { shopKey: string; itemKey: string; today: IsoDay; currency: CurrencyCode }): { evidence: PriceEvidence; approx: boolean } | null {
  const baskets = ownReceipts(state, o.shopKey, o.today, o.currency);
  for (const b of baskets) {
    for (const i of b.items) {
      if (!i.itemKey || !sameItem(i.itemKey, o.itemKey)) continue;
      const e = receiptEvidence(b, i);
      if (e) return { evidence: e, approx: false };
    }
  }
  const want = wordsOf(o.itemKey);
  if (want.length === 0 || !want.some((w) => /[a-z]/.test(w))) return null;
  const matches = new Map<string, { b: Basket; i: BasketItem }>();
  for (const b of baskets) {
    for (const i of b.items) {
      if (!i.itemKey) continue;
      const have = new Set(wordsOf(i.itemKey));
      if (!want.every((w) => have.has(w))) continue;
      const k = singularKey(i.itemKey);
      if (!matches.has(k)) matches.set(k, { b, i }); // newest first, so the first seen is the newest
    }
  }
  if (matches.size !== 1) return null;
  const [{ b, i }] = [...matches.values()];
  const e = receiptEvidence(b, i);
  return e ? { evidence: e, approx: true } : null;
}

/** Rung 3: the freshest shared price for the item at this shop (book.ts find: fresh rows only, in the person's currency). */
export function bookPrice(book: PriceBook, o: { country: CountryCode; shopKey: string; itemKey: string; today: IsoDay; userId: string; currency: CurrencyCode }): PriceEvidence | null {
  for (const key of keyForms(o.itemKey)) {
    let hits: PriceHit[];
    try {
      hits = book.find({ country: o.country, shopKey: o.shopKey, itemKey: key, onOrAfterDay: addDays(o.today, -PRICE_FRESH_DAYS), today: o.today, userId: o.userId });
    } catch {
      return null; // the book is evidence, never needed: a store error is "no price"
    }
    const hit = hits.find((h) => !h.stale && h.currency === o.currency);
    if (hit) return { ...hit.evidence };
  }
  return null;
}

/** Rungs 1 to 3 for every item. Items left 'unknown' may go to rung 4 (searchRung). */
export function priceFromStore(items: readonly WantedItem[], c: LadderCtx): PricedItem[] {
  return items.map((w): PricedItem => {
    if (w.typedLineMinor !== undefined) {
      const evidence: PriceEvidence | undefined = w.typedUnitMinor !== undefined
        ? { amountMinor: w.typedUnitMinor, currency: c.currency, source: 'typed', seenDay: c.day, shop: c.shop }
        : undefined;
      return { ...w, rung: 'typed', ...(evidence ? { evidence } : {}), approx: false };
    }
    // A small format reads its own rows first (rungs 2 and 3), then the main shop's, marked (question 118).
    const fallback = smallFormatFallback(c.shopKey);
    const shops: [string, ShopFallback | undefined][] = fallback ? [[c.shopKey, undefined], [mainShopKeyOf(c.shopKey), fallback]] : [[c.shopKey, undefined]];
    for (const [shopKey, mark] of shops) {
      const extra = mark ? { fallback: mark } : {};
      const own = ownReceiptPrice(c.state, { shopKey, itemKey: w.itemKey, today: c.today, currency: c.currency });
      if (own) return { ...w, rung: 'receipt', evidence: own.evidence, approx: own.approx, ...extra };
      const shared = bookPrice(c.book, { country: c.country, shopKey, itemKey: w.itemKey, today: c.today, userId: c.userId, currency: c.currency });
      if (shared) return { ...w, rung: 'book', evidence: shared, approx: false, ...extra };
    }
    return { ...w, rung: 'unknown', approx: false };
  });
}

/** One searched price (search/service.ts lookupGroceryPrice, bound to the person, the shop and the day by the caller). */
export type SearchOne = (searchText: string) => Promise<{ status: string; evidence: PriceEvidence | null }>;

/**
 * Rung 4: up to BASKET_SEARCH_MAX unknown items that may be searched, all at once. A price is taken only when the search core
 * returned it as checked evidence (source 'search', the person's currency); anything else leaves the item unknown. Returns how many
 * lookups were started. `fallback` (a small-format visit, question 118): an online price is the main shop's, so it carries the mark.
 */
export async function searchRung(items: PricedItem[], search: SearchOne, currency: CurrencyCode, max = BASKET_SEARCH_MAX, fallback?: ShopFallback): Promise<{ items: PricedItem[]; searched: number }> {
  const todo = items.filter((i) => i.rung === 'unknown' && !!i.searchText).slice(0, Math.max(0, max));
  const found = await Promise.all(todo.map((i) => search(i.searchText as string).catch(() => null)));
  const byItem = new Map<PricedItem, PriceEvidence>();
  todo.forEach((i, n) => {
    const r = found[n];
    const e = r && r.status === 'ok' ? r.evidence : null;
    if (e && e.source === 'search' && e.currency === currency && Number.isSafeInteger(e.amountMinor) && e.amountMinor > 0) byItem.set(i, e);
  });
  return {
    items: items.map((i) => (byItem.has(i) ? { ...i, rung: 'search', evidence: byItem.get(i), ...(fallback ? { fallback } : {}) } : i)),
    searched: todo.length,
  };
}

// ---- what the person pays, and the share of the bank's total --------------------------------------------------------------------

/** Does the person pay this evidence's loyalty price? Only when they said (or a receipt showed) they have that card. */
export type HasCard = (scheme: LoyaltyScheme) => boolean;

/** The unit price the person pays: the loyalty price when they have the card, else the regular one. Null when there is none. */
export function paidUnit(i: PricedItem, hasCard: HasCard): Pence | null {
  if (!i.evidence) return null;
  const e = i.evidence;
  return e.loyaltyMinor !== undefined && e.loyaltyScheme && hasCard(e.loyaltyScheme) ? e.loyaltyMinor : e.amountMinor;
}

/** What one line comes to at the price the person pays: the typed line as typed, else the unit times the quantity. Null = unknown. */
export function paidLine(i: PricedItem, hasCard: HasCard): Pence | null {
  if (i.rung === 'unknown') return null;
  if (i.rung === 'typed') return i.typedLineMinor ?? null;
  const unit = paidUnit(i, hasCard);
  return unit === null ? null : unit * i.quantity;
}

/** The sum of the lines that have a price. It is what the lines come to, never the bank's total. */
export function coveredMinor(items: readonly PricedItem[], hasCard: HasCard): Pence {
  return items.reduce((s, i) => s + (paidLine(i, hasCard) ?? 0), 0);
}

// ---- the one insight ------------------------------------------------------------------------------------------------------------

export interface CheaperElsewhere { item: PricedItem; shop: string; amountMinor: Pence; seenDay: IsoDay; source: 'book' | 'receipt' }

/**
 * The same item cheaper at ANOTHER shop, from the shared book or the person's own receipts only (never a searched price), seen
 * within PRICE_FRESH_DAYS: at least CHEAPER_SHARE_MIN cheaper per unit and CHEAPER_MIN_MINOR cheaper for the line. The biggest saving
 * wins. Null when the evidence does not support it.
 */
export function cheaperElsewhere(items: readonly PricedItem[], c: LadderCtx, hasCard: HasCard): CheaperElsewhere | null {
  let best: { found: CheaperElsewhere; saving: number } | null = null;
  for (const i of items) {
    const here = i.rung === 'typed' ? (i.typedUnitMinor ?? null) : paidUnit(i, hasCard);
    if (here === null || here <= 0) continue;
    // A price that is already the main shop's (question 118 fallback) is never compared with the main shop itself.
    const skip = i.fallback ? mainShopKeyOf(c.shopKey) : null;
    const others: { shop: string; amountMinor: Pence; seenDay: IsoDay; source: 'book' | 'receipt' }[] = [];
    for (const key of keyForms(i.itemKey)) {
      let hits: PriceHit[];
      try {
        hits = c.book.find({ country: c.country, itemKey: key, onOrAfterDay: addDays(c.today, -PRICE_FRESH_DAYS), today: c.today });
      } catch {
        hits = [];
      }
      for (const h of hits) if (!h.stale && h.shopKey !== c.shopKey && h.shopKey !== skip && h.currency === c.currency) others.push({ shop: h.shop, amountMinor: h.priceMinor, seenDay: h.seenDay, source: 'book' });
    }
    for (const b of ownReceipts(c.state, null, c.today, c.currency)) {
      if (b.shopKey === c.shopKey || b.shopKey === skip) continue;
      for (const x of b.items) {
        if (!x.itemKey || !sameItem(x.itemKey, i.itemKey)) continue;
        const e = receiptEvidence(b, x);
        if (e) others.push({ shop: b.shop, amountMinor: e.amountMinor, seenDay: b.day, source: 'receipt' });
      }
    }
    for (const o of others) {
      const perUnit = here - o.amountMinor;
      const saving = perUnit * i.quantity;
      if (perUnit <= 0 || perUnit < here * CHEAPER_SHARE_MIN || saving < CHEAPER_MIN_MINOR[c.currency]) continue;
      if (!best || saving > best.saving) best = { found: { item: i, ...o }, saving };
    }
  }
  return best?.found ?? null;
}

/** The priced line that comes to the most, when at least two lines have a price; null otherwise. */
export function biggestLine(items: readonly PricedItem[], hasCard: HasCard): PricedItem | null {
  const priced = items.filter((i) => paidLine(i, hasCard) !== null);
  if (priced.length < 2) return null;
  const sorted = [...priced].sort((a, b) => (paidLine(b, hasCard) ?? 0) - (paidLine(a, hasCard) ?? 0));
  return (paidLine(sorted[0], hasCard) ?? 0) > (paidLine(sorted[1], hasCard) ?? 0) ? sorted[0] : null;
}

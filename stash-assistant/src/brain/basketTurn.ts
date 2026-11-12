// Pricing a basket and the reply (task 10.4). BASKETS_ENABLED=1 only (the Parallel rung also needs SEARCH_ENABLED=1, a
// PARALLEL_API_KEY and a model that can read pages). With the flag unset nothing here runs: no basket question exists, and every
// entry returns at once.
//
// When a basket question ("You were at Tesco again, £15.20. What did you get?") is answered with words (a list, or a yes to "Same as
// usual (…)?"), the router sends its usual acknowledgement at once ("Got it, I've noted what you got at Tesco. Your week stays £230.")
// and calls startBasketPricing. The pricing runs AFTER the webhook returns, like task 10.1's search: it reads the list
// (parseBasketText), prices each item up the ladder (prices/lookup.ts: typed -> own receipts -> shared book -> Parallel -> unknown),
// keeps the result as a typed Basket in the person's own state, saves the prices the person typed to the shared book as 'typed', and
// sends ONE more reply (two messages in a row, the existing limit), only when at least one line has a price:
//   Here's what I could price from your Tesco shop:
//   Chicken £5.50 (you said)
//   Milk £1.65 (your receipt, 3 Nov)
//   Bread about £1.40, or £1.10 with Clubcard (seen 5 Nov)
//   No price yet for eggs.
//   That comes to about £8.55 of your £15.20 at Tesco.
//   Bread was £1.00 at Aldi on 3 Nov.
//   Do you have a Clubcard?
// At most one insight, at most one '?' (the loyalty question, asked once per scheme through the ask-once ledger, saved as knowledge
// when answered), inside LIMITS.default (600). The reply is composed in code from checked evidence: no model writes any of it.
//
// RULES. A (an outside price is evidence, never a plan figure): nothing here changes the week, the day or a logged spend; the bank's
// amount stays the truth for the total ("of your £15.20", never "you spent"). B (searched prices are for the person who asked): a
// searched price is kept only on this person's basket record, never in the shared book, and is never read again to skip a search
// (lookup.ts reads only receipt baskets). PRIVACY: only the item words go to Parallel (the person's own first name and their
// contacts' first names taken out first, then search/grocery.ts groceryQuery masks and cleans them), with the shop and the country.
// FAIL-SAFE (a user's sentence): the rules read every amount; an amount that is not clearly one item's price is not used ("milk and
// bread for £5" prices neither); an item no evidence prices is listed as unknown, never estimated.
import type { Basket, BasketItem, CurrencyCode, Deps, FlowState, Intent, IsoDay, LoyaltyScheme, Pence, Question, UserState } from '../types';
import { featureOn } from '../features';
import { toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { currentCurrency, moneyMentions, withCurrency } from '../money';
import { itemKeyOf, tidyOwnLabel } from '../prices/book';
import {
  biggestLine, cheaperElsewhere, coveredMinor, paidLine, priceFromStore, schemeOfShop, searchRung, smallFormatFallback, visitShop,
  type HasCard, type LadderCtx, type PricedItem, type WantedItem,
} from '../prices/lookup';
import { keepBasket } from '../receipts/receipt';
import { findGroceryShop } from '../search/grocery';
import { isSupportedMarket } from '../search/offers';
import { lookupGroceryPrice } from '../search/service';
import { checkMessage } from '../copy/format';
import * as copy from '../copy/basket';
import { basketsOn, basketSpendReading } from './basketAsk';
import { ownNames, withoutNames } from './findTurn';
import { knowledgeOn, loyaltyOf, readKnowledge, recordAsk, setLoyalty, settleAsk, shouldAsk } from './knowledge';
import { parseRules } from './rules';

type Env = Record<string, string | undefined>;

/** The most items read from one answer (the rest are left out of the reply and of the basket). */
export const BASKET_ITEMS_MAX = 10;
/** The longest item name kept (characters). */
const ITEM_NAME_MAX = 40;

// ---------------------------------------------------------------------------
// Reading the list (rules only)
// ---------------------------------------------------------------------------

const LEAD = /^(?:(?:i|we) (?:got|bought|picked up|grabbed|had)|got|bought|just|some|a few|a couple of|a|an|the|few|couple of|my|our|also|plus|then)\s+/i;
/** Words that name no product ("some bits", "the usual"): never priced, never searched. */
const NOT_AN_ITEM = new Set([
  'stuff', 'things', 'thing', 'bits', 'bobs', 'groceries', 'grocery', 'shopping', 'food', 'usual', 'same', 'nothing', 'everything',
  'essentials', 'lot', 'lots', 'various', 'misc', 'random', 'odds', 'ends', 'etc', 'other', 'others', 'more', 'same as usual',
]);
/** A part that says the amount is for more than this item ("bread for £5", "£12 in total"): its amount prices nothing. */
const NOT_ONE_PRICE = /\b(?:for|total|altogether|all|together|in all|in total|overall|roughly|about|around|approx|ish)\b|~|≈/i;
const TAIL = /\s+(?:for|at|about|around|roughly|approx|total|in total|altogether|all|together|overall|ish|in all)$/i;
/** Pence typed as "80p". */
const PENCE = /(?<![\d.£₦$€])(\d{1,3})\s?p\b/i;

/**
 * The items in a typed basket answer: "milk, bread, 2 pizzas and chicken 5.50" -> milk; bread; pizzas x2; chicken (typed £5.50).
 * Rules read every amount (a model never does): a typed price is the part's one amount written as money ("£5.50", "5.50", "80p"),
 * with nothing that says it covers more than the item ("for", "total", "about"). It is the LINE's price unless "each" follows. A
 * price above the visit's bank amount is not this item's (FAIL-SAFE: not used). Quantities are a leading "2", "2x", or a trailing
 * "x2" (1 to 20). Names keep the person's words (book.ts tidyOwnLabel refuses a phone, an email, a card or account number, a postcode
 * or a line about a person); a part with two amounts, an amount in another currency, or no product word gets no typed price.
 */
export function parseBasketText(text: string, o: { currency: CurrencyCode; visitMinor: Pence }): WantedItem[] {
  const out: WantedItem[] = [];
  const seen = new Set<string>();
  const parts = String(text ?? '').replace(/[’‘`]/g, "'").split(/,|;|\n|&|\+|\band\b|\bplus\b/i);
  for (const raw of parts) {
    let p = raw.replace(/\s+/g, ' ').trim();
    if (!p) continue;
    // Amounts: money mentions in the account's currency, else one "80p".
    const mentions = moneyMentions(p);
    const foreign = mentions.some((m) => m.currency && m.currency !== o.currency);
    let price: Pence | undefined;
    let cut: { index: number; end: number } | null = null;
    if (mentions.length === 1 && !foreign) {
      price = mentions[0].pence;
      cut = mentions[0];
    } else if (mentions.length === 0) {
      const m = PENCE.exec(p);
      if (m) { price = Number(m[1]); cut = { index: m.index, end: m.index + m[0].length }; }
    }
    const ambiguous = mentions.length > 1 || foreign || NOT_ONE_PRICE.test(p);
    if (cut) p = `${p.slice(0, cut.index)} ${p.slice(cut.end)}`;
    if (mentions.length > 1 || foreign) {
      // Every amount out of the name, none used.
      for (const m of [...mentions].sort((a, b) => b.index - a.index)) p = `${p.slice(0, m.index)} ${p.slice(m.end)}`;
    }
    const each = /\b(?:each|ea)\b/i.test(p);
    p = p.replace(/\b(?:each|ea)\b/gi, ' ').replace(/[£₦$€]/g, ' ').replace(/[:=@]/g, ' ').replace(/\s-\s|\s-$|^-\s/g, ' ').replace(/\s+/g, ' ').trim();
    // Quantity.
    let quantity = 1;
    // ("4 pints milk", "2 litre coke": a number before a size word is the size, not how many.)
    const sizeNext = /^\d{1,2}\s*(?:pints?|pts?|litres?|liters?|ltrs?|l|ml|cl|kgs?|kilos?|g|grams?|packs?|pk|oz|lbs?)\b/i.test(p);
    const lead = sizeNext ? null : (/^(\d{1,2})\s*x?\s+(?=\p{L})/iu.exec(p) ?? /^(\d{1,2})x(?=\p{L})/iu.exec(p));
    const tail = /\s+x\s?(\d{1,2})$/i.exec(p);
    if (lead) { quantity = Number(lead[1]); p = p.slice(lead[0].length); } else if (tail) { quantity = Number(tail[1]); p = p.slice(0, tail.index); }
    if (!(quantity >= 1 && quantity <= 20)) continue;
    for (let n = 0; n < 3 && LEAD.test(p); n += 1) p = p.replace(LEAD, '').trim();
    // The words that were about the amount ("bread for", "chicken about") are not part of the name.
    for (let n = 0; n < 3 && TAIL.test(p); n += 1) p = p.replace(TAIL, '').trim();
    p = p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})%]+$/gu, '').trim().toLowerCase();
    if (!p || p.length > ITEM_NAME_MAX || NOT_AN_ITEM.has(p) || !/\p{L}{2}/u.test(p)) continue;
    const name = tidyOwnLabel(p);
    const itemKey = name ? itemKeyOf(name) : null;
    if (!name || !itemKey || seen.has(itemKey)) continue;
    seen.add(itemKey);
    const item: WantedItem = { name, itemKey, quantity };
    if (price !== undefined && !ambiguous && price > 0 && price <= o.visitMinor) {
      const line = each ? price * quantity : price;
      if (line <= o.visitMinor) {
        item.typedLineMinor = line;
        if (each || quantity === 1) item.typedUnitMinor = price;
        else if (price % quantity === 0) item.typedUnitMinor = price / quantity;
      }
    }
    out.push(item);
    if (out.length >= BASKET_ITEMS_MAX) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The 10.2 reviewer notes, for the router
// ---------------------------------------------------------------------------

const BARE_YES = /^(?:yes|yeah|yea|yep|yup|ya|y|sure|ok|okay|k|done|right)[.!]*$/i;

/**
 * Note a: a bare "1" (or any option number) or a bare "yes" / "ok" to the open "What did you get?", which has no options, says
 * nothing about what they got. It is asked once more plainly (basketWhatAgain) rather than "Just reply with the number, or SKIP".
 * A "no" / "nothing" is an answer ("I'll leave that one"), as before.
 */
export function isBareBasketReply(q: Question, input: { optionKey?: string; freeText?: string }): boolean {
  if (q.kind !== 'basket' || q.options.length > 0) return false;
  if (input.optionKey !== undefined && input.optionKey !== '') return true;
  return BARE_YES.test(String(input.freeText ?? '').trim());
}

/**
 * Note b: a text in the basket question's own free-text flow, read as a spend (with no question or flow in mind). 'other' (more than
 * the visit and not naming its shop, "spent £40 on a taxi"): it is a spend of its own and is logged as usual, never kept as the list.
 * 'ask': it may be the same shopping ("Is that part of the £15.20 at Tesco?"). 'answer' or null: the words are the list.
 */
export function basketFlowSpend(q: Question, raw: string, today: IsoDay): 'answer' | 'ask' | 'other' | null {
  if (q.kind !== 'basket' || !q.basket) return null;
  return basketSpendReading(q.basket, raw, parseRules(raw, { today }));
}

// ---------------------------------------------------------------------------
// "Do you have a Clubcard?"
// ---------------------------------------------------------------------------

export function loyaltyLedgerKey(scheme: LoyaltyScheme): string {
  return `loyalty:${scheme}`;
}

type BasketFlow = Extract<FlowState, { type: 'basket' }>;

/**
 * The answer to the reply's "Do you have a Clubcard?" (flow 'basket', awaiting 'loyalty'). A yes or a no (or "I've got a Clubcard" /
 * "no Clubcard") is saved as knowledge and closes the ledger entry; the reply line is returned. Anything else: null (the flow is
 * dropped by the router and the text read fresh; nothing saved, FAIL-SAFE a user's sentence).
 */
export function basketLoyaltyAnswer(state: UserState, flow: BasketFlow, raw: string, intent: Intent['type'], now: Date): string | null {
  const scheme = schemeOfShop(flow.shopKey);
  if (!scheme) return null;
  const said = readKnowledge(raw).finds.find((f) => f.kind === 'loyalty' && f.scheme === scheme);
  const has = said && said.kind === 'loyalty' ? said.value === 'has' : intent === 'confirm' ? true : intent === 'decline' ? false : null;
  if (has === null) return null;
  setLoyalty(state, scheme, has ? 'has' : 'has_not', 'answer', now);
  settleAsk(state, loyaltyLedgerKey(scheme), 'answered', now);
  return copy.loyaltyNoted({ scheme, has });
}

/** Asked once per scheme, ever: never asked before (whatever happened), allowed by the ledger, and nothing else open. */
function mayAskLoyalty(state: UserState, scheme: LoyaltyScheme, now: Date, env: Env): boolean {
  if (!knowledgeOn(env) || loyaltyOf(state, scheme) !== undefined) return false;
  if (state.flow || state.questions.some((q) => q.status === 'asked')) return false;
  const key = loyaltyLedgerKey(scheme);
  if ((state.asked ?? []).some((e) => e.key.toLowerCase() === key)) return false;
  return shouldAsk(state, key, now);
}

// ---------------------------------------------------------------------------
// The reply
// ---------------------------------------------------------------------------

function lineView(i: PricedItem, hasCard: HasCard): copy.BasketLineView | null {
  if (i.rung === 'unknown') return null;
  if (i.rung === 'typed') return { name: i.name, quantity: i.quantity, from: 'typed', about: false, typedLine: i.typedLineMinor, leadLoyalty: false };
  const e = i.evidence;
  if (!e) return null;
  const loyal = e.loyaltyMinor !== undefined && e.loyaltyScheme !== undefined;
  return {
    name: i.name, quantity: i.quantity, from: i.rung, about: i.rung !== 'receipt' || i.approx,
    regular: e.amountMinor, ...(loyal ? { loyalty: e.loyaltyMinor, scheme: e.loyaltyScheme } : {}),
    leadLoyalty: loyal && hasCard(e.loyaltyScheme as LoyaltyScheme), seen: e.seenDay,
    ...(i.fallback ? { fallback: i.fallback } : {}), // question 118: "Tesco price; Express can be higher"
  };
}

const passes = (text: string): boolean => checkMessage(text, 'reply').length === 0;

export interface BasketReply { text: string; ask: LoyaltyScheme | null }

/**
 * The priced reply, or null when no line has a price. Kept inside LIMITS.default by dropping, in turn: the insight, the unknown names
 * (then their count), then priced lines from the end (the share then covers only the lines shown). A line that would break a copy rule
 * on its own (a banned word in the person's own item name) is left out, never rewritten. One '?' at most: the loyalty question, last.
 */
export function composeBasketReply(o: {
  items: readonly PricedItem[]; shop: string; bankTotal: Pence; hasCard: HasCard; ladder: LadderCtx;
  askScheme: (schemes: LoyaltyScheme[]) => LoyaltyScheme | null;
}): BasketReply | null {
  const priced = o.items.filter((i) => paidLine(i, o.hasCard) !== null && (() => { const v = lineView(i, o.hasCard); return !!v && passes(copy.basketLine(v)); })());
  if (priced.length === 0) return null;
  const unknown = o.items.filter((i) => i.rung === 'unknown' && passes(copy.shownItem(i.name))).map((i) => i.name);
  for (let n = priced.length; n >= 1; n -= 1) {
    const shown = priced.slice(0, n);
    const lines = shown.map((i) => copy.basketLine(lineView(i, o.hasCard) as copy.BasketLineView));
    const about = shown.some((i) => i.rung !== 'typed' && (i.rung !== 'receipt' || i.approx));
    const covered = copy.basketCovered({ covered: coveredMinor(shown, o.hasCard), bankTotal: o.bankTotal, shop: o.shop, about });
    const cheaper = cheaperElsewhere(shown, o.ladder, o.hasCard);
    const big = cheaper ? null : biggestLine(shown, o.hasCard);
    const insight = cheaper ? copy.basketCheaperAt({ name: cheaper.item.name, shop: cheaper.shop, amount: cheaper.amountMinor, seen: cheaper.seenDay })
      : big ? copy.basketBiggest({ name: big.name }) : null;
    const schemes = [...new Set(shown.flatMap((i) => (i.evidence?.loyaltyScheme && i.evidence.loyaltyMinor !== undefined ? [i.evidence.loyaltyScheme] : [])))];
    const ask = o.askScheme(schemes);
    const unknownLines = unknown.length === 0 ? [null]
      : [copy.basketUnknown({ names: unknown, more: 0 }), copy.basketUnknown({ names: unknown.slice(0, 2), more: unknown.length - 2 }), copy.basketUnknown({ names: [], more: unknown.length })];
    for (const withInsight of insight ? [true, false] : [false]) {
      for (const u of unknownLines) {
        const text = [copy.basketPricedHead({ shop: o.shop }), ...lines, ...(u ? [u] : []), covered, ...(withInsight && insight ? [insight] : []), ...(ask ? [copy.loyaltyAsk(ask)] : [])].join('\n');
        if (passes(text)) return { text, ask };
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// The hook and the late reply
// ---------------------------------------------------------------------------

export interface BasketPricingCtx {
  deps: Deps;
  userId: string;
  env?: Env;
}

/** Pricing jobs still running, so a test (or a clean shutdown) can wait for their reply. */
const inFlight = new Set<Promise<void>>();

/** Resolves when every pricing job started so far has sent (or dropped) its reply. */
export async function basketsSettled(): Promise<void> {
  while (inFlight.size > 0) await Promise.all([...inFlight]);
}

let seq = 0;
function basketId(now: Date): string {
  seq = (seq + 1) % 1_000_000;
  return `bk_${now.getTime().toString(36)}_t${seq.toString(36)}`;
}

/**
 * The router's hook, called after a basket question was answered and acknowledged. Starts the late pricing job when the answer kept
 * words (answerText) and BASKETS_ENABLED=1; returns whether it did. The job waits until the turn is over (the webhook has returned),
 * then reads the person again from the store: removed, stopped or paused meanwhile -> nothing priced, nothing sent (FAIL-SAFE: no
 * late reply when unsure it is still wanted). It never throws into the turn.
 */
export function startBasketPricing(state: UserState, q: Question, c: BasketPricingCtx): boolean {
  const env = c.env ?? process.env;
  if (!basketsOn(env) || q.kind !== 'basket' || q.status !== 'answered' || !q.basket || !q.answerText) return false;
  const visit = q.basket;
  const words = q.answerText;
  const job = (async () => {
    await new Promise<void>((resolve) => setImmediate(resolve));
    await priceAndReply(state, q.id, visit, words, c, env);
  })().catch(() => { c.deps.log?.('basket: the priced reply could not be sent'); });
  inFlight.add(job);
  void job.finally(() => inFlight.delete(job));
  return true;
}

/** Still there, still the same person, not stopped, not paused. */
function stillWanted(deps: Deps, userId: string, state: UserState): boolean {
  const fresh = deps.store.get(userId);
  return !!fresh && fresh === state && !fresh.profile.stopped && !fresh.profile.paused;
}

async function priceAndReply(state: UserState, questionId: string, visit: NonNullable<Question['basket']>, words: string, c: BasketPricingCtx, env: Env): Promise<void> {
  const { deps, userId } = c;
  if (!stillWanted(deps, userId, state)) return;
  const currency: CurrencyCode = state.profile.currency ?? visit.currency ?? currentCurrency();
  if (currency !== visit.currency) return; // CURRENCY_FOLLOWS_ACCOUNT: a visit in another currency is never priced
  const country = state.profile.country ?? 'GB';
  const now = deps.clock.now();
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const wanted = parseBasketText(words, { currency, visitMinor: visit.amountMinor });
  if (wanted.length === 0) return;
  const names = ownNames(state);
  for (const w of wanted) if (w.typedLineMinor === undefined) w.searchText = withoutNames(w.name, names);

  // Question 118: a bank line that names a small format (TESCO EXPRESS) is priced at that format first (prices/lookup.ts visitShop).
  const at = visitShop(state, visit);
  const ladder: LadderCtx = { state, book: deps.store.prices, userId, country, currency, shopKey: at.shopKey, shop: at.shop, day: visit.day, today };
  let items = priceFromStore(wanted, ladder);

  // Rung 4: Parallel, only with SEARCH_ENABLED=1, a market and a grocer it covers. The service spends the person's own count and
  // checks the key, the model, the pause and the ceiling before any fetch.
  if (featureOn(env, 'SEARCH_ENABLED') && isSupportedMarket(country, currency) && findGroceryShop(visit.shop) && items.some((i) => i.rung === 'unknown')) {
    const searchDeps = { env, store: deps.store, llm: deps.llm, log: deps.log ?? (() => {}), now: () => deps.clock.now().getTime() };
    // An online price is always the main shop's (visit.shop is the habit's shop, 'Tesco'): marked at a small format (question 118).
    const r = await searchRung(items, (item) => lookupGroceryPrice(userId, { item, shop: visit.shop, country, today }, searchDeps), currency, undefined, smallFormatFallback(at.shopKey));
    items = r.items;
    // The service wrote the person's count to the store while it ran: read them again before writing anything back.
    if (!stillWanted(deps, userId, state)) return;
  }

  // The prices the person typed go to the shared book as 'typed' (shared only once TYPED_PRICE_MIN_PEOPLE people typed the same).
  // Only a price for one that is certain, dated by the visit. A refusal (an old visit, a name-shaped label) keeps nothing.
  for (const i of items) {
    if (i.rung !== 'typed' || i.typedUnitMinor === undefined) continue;
    try {
      // personNames (question 120): the book takes "for Jay" / "Jay's" off its own copy of the label, or refuses it; never stored.
      deps.store.prices.add({ country, currency, shopKey: at.shopKey, label: i.name, amountMinor: i.typedUnitMinor, seenDay: visit.day, today, source: 'typed', personNames: names }, userId);
    } catch {
      // The book is shared evidence, never needed for the reply.
    }
  }

  // The person's own record of what they were told (searched prices live only here, rule B). No txnId: a typed list never holds the
  // payment, so a receipt of the same visit still links to it silently (receiptTurn.ts nearPayments skips held payments).
  const basket: Basket = {
    id: basketId(now), shop: at.shop, shopKey: at.shopKey, day: visit.day, currency, source: 'typed',
    items: items.map((i): BasketItem => ({
      name: i.name, itemKey: i.itemKey, quantity: i.quantity,
      ...(i.typedLineMinor !== undefined ? { lineMinor: i.typedLineMinor } : {}),
      ...(i.evidence ? { evidence: { ...i.evidence } } : {}),
    })),
    questionId, at: now.toISOString(),
  };
  state.baskets = keepBasket((state.baskets ?? []).filter((b) => !(b.source === 'typed' && b.questionId === questionId)), basket);

  const hasCard: HasCard = (scheme) => loyaltyOf(state, scheme) === 'has';
  const reply = withCurrency(currency, () => composeBasketReply({
    items, shop: at.shop, bankTotal: visit.amountMinor, hasCard, ladder,
    askScheme: (schemes) => schemes.find((s) => s === schemeOfShop(visit.shopKey) && mayAskLoyalty(state, s, now, env)) ?? null,
  }));
  deps.store.put(state);
  if (!reply) return;
  await deps.send(userId, reply.ask ? 'question' : 'reply', reply.text);
  if (reply.ask && deps.store.get(userId) === state) {
    // Asked once, ever: the ledger keeps it whatever happens next. The flow that reads a bare "yes" is opened only when nothing else
    // took the conversation while the reply went (FAIL-SAFE: one open question at a time; a missed yes costs one answer, no figure).
    recordAsk(state, loyaltyLedgerKey(reply.ask), 'asked', deps.clock.now());
    if (!state.flow) state.flow = { type: 'basket', awaiting: 'loyalty', shop: visit.shop, shopKey: visit.shopKey, basketId: basket.id, at: deps.clock.now().toISOString() };
    deps.store.put(state);
  }
}

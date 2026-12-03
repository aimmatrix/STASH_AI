// Atlas search in the chat (task 10.1). SEARCH_ENABLED=1 only: with the flag unset every entry here returns at once (false / null)
// and the router behaves exactly as before.
//
//   "find me running shoes under £60", "where's cheapest for an air fryer", "any good headphones up to £40"
//     -> "Looking now." at once (the turn's reply), then the result as a second reply when the search returns: up to 3 checked
//        options, one per line (name, price, shop, link), then the engine's own line on what the cheapest leaves this week when it fits.
//   "can I afford a £60 air fryer?" (it fits) -> the afford answer may end "Want me to find some?" (asked once per item, through
//        the ask-once ledger, and only with no other question open); a "yes" then searches that item, kept to that price.
//
// Two messages in a row at most (the existing limit). Both are replies to the person's own text, sent through the normal sender
// (deps.send, the same way the 9.4 photo path sends its late line), so STOP, pause and the sender's own refusals apply exactly as for
// every other reply: the late reply is not sent when the person stopped, paused or was removed while the search ran.
//
// Rule A: every price shown comes from an offer the search core (src/search/) checked against the page text; this file checks that
// again (priceTextSupports) and composes the reply from copy, so no model writes a figure. Rule B (run 8, task 16.2): while
// shareSearchPrices(env) is on, a find's checked options are kept under a key of cleaned product words, cap and scope, and the same
// key within FIND_REUSE_HOURS is answered from there for anyone (search/service.ts keptFind): no request, nothing spent, "prices
// checked yesterday" when checked on an earlier day in the person's time zone, "earlier today" when the same day and over 12 hours
// (keptNote); the leave line is still the asker's own week. Off: run 7 exactly. Privacy: only the
// item words and a limit the person typed leave (search/intent.ts); the
// person's own first name and the first names of their contacts are taken out of the text first.
//
// FAIL-SAFE (a user's sentence): a sentence that is not plainly a request to find something to buy is not a find (null, the router
// reads it as before); a blocked item, an unreadable limit, a market Stash cannot search, search off or the person's daily count spent
// each get one line and make no fetch.
//
// HOME_COUNTRY_ENABLED=1 (owner request, 17 Nov 2026): the search market follows where the person lives (findMarket: what they told
// us, else what their linked bank's currency says), in the currency its shops price in, for the markets search/offers.ts can read
// (WIDE_MARKETS); any other place gets one line naming it and no fetch. A search in another currency than the person's own shows
// its prices in that currency, has no leave line (one note instead; nothing is ever converted), reads a typed limit in that currency
// (one in another currency is asked for again) and is never offered from an afford answer. The one-time "where do you live"
// question (homeTurn.ts homeQuestionFor) rides as the last paragraph of the first result that shows options. Off: as before.
import type { Deps, Intent, OutboundKind, Pence, Snapshot, UserState } from '../types';
import { featureOn, homeCountryOn, searchLimits } from '../features';
import { TZ, diffDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { homeCountryOf, homeMarket, marketCurrency } from '../bank/markets';
import { currentCurrency } from '../money';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../search/contract';
import { buildShoppingRequest, findRequestFromText, itemFromPhrase, maskForSearch, type ShoppingIntentResult } from '../search/intent';
import { ADULT_FIND_RE, BLOCKED_FIND_RE } from '../search/blocked';
import { isSupportedMarket } from '../search/offers';
import { globalLeft, personLeft, searchKey, searchPaused } from '../search/quota';
import { FIND_CHECKED_NOTE_HOURS, checkedOffer, findOptions, keptFind, offerSeenDay, type FindResult } from '../search/service';
import type { KeptFindOption } from '../store/finds';
import { WRAPPED_REPLY_MAX, affiliateOn, wrapFindReply } from '../search/affiliate';
import * as copy from '../copy/find';
import { formatMoney as formatAnyCurrency, minorUnitFactor } from '../search/money';
import { LIMITS } from '../copy/format';
import { refresh } from './context';
import { capByBalance } from '../engine/balanceCap';
import { homeQuestionFor } from './homeTurn';
import { activeKnowledge, recordAsk, shouldAsk } from './knowledge';
import { detectTopic, findPhrase, isAdviceRequest } from './rules';

type Env = Record<string, string | undefined>;

/** Search in the chat is on only when SEARCH_ENABLED is exactly '1' (features.ts). */
export function findOn(env: Env = process.env): boolean {
  return featureOn(env, 'SEARCH_ENABLED');
}

/**
 * Items Stash never searches for, whatever was asked: adult products, and (task 15.2, owner question 130) weapons, vapes and tobacco,
 * alcohol and gambling products, with near-misses (kitchen knives, "wine glass") still searched. The list lives in search/blocked.ts
 * so the grocery lookup can refuse the same lines; it keeps its name here. The search core also rejects adult products on the page
 * (offers.ts ADULT_PRODUCT_RE). Advice (investing, loans, credit cards, tax...) is not here: it never reaches this file's search, it
 * gets the usual "can't advise" line (rules.ts isAdviceRequest).
 */
export { BLOCKED_FIND_RE } from '../search/blocked';

/**
 * The last word of an item that is the person's own money or records, not something to buy: "find the payment from Tesco", "find out
 * what I spent", "find a way to save", "what's the cheapest day to shop", "any good news". Such a sentence is not a find.
 */
const NOT_AN_ITEM: ReadonlySet<string> = new Set([
  'receipt', 'receipts', 'payment', 'payments', 'transaction', 'transactions', 'transfer', 'transfers', 'card', 'cards', 'bill', 'bills',
  'balance', 'spending', 'budget', 'statement', 'statements', 'account', 'accounts', 'money', 'cash', 'pay', 'salary', 'income',
  'way', 'ways', 'time', 'day', 'days', 'week', 'weeks', 'out', 'job', 'jobs', 'work', 'news', 'idea', 'ideas', 'tip', 'tips', 'advice',
  'deal', 'deals', 'tariff', 'tariffs', 'energy', 'broadband', 'insurance', 'contract', 'refund', 'subscription', 'subscriptions',
  'help', 'info', 'information', 'answer', 'answers', 'reason', 'place', 'places', 'one',
]);

/** How long after the offer a "yes" still takes it up: the router's OPEN_QUESTION_MS (30 minutes), kept here to avoid an import cycle. */
export const FIND_OFFER_MS = 30 * 60 * 1000;

/** The ask-once ledger key for an item ("find:air fryer"), one per item. */
export function findKey(item: string): string {
  return `find:${item.trim().toLowerCase()}`;
}

// ---------------------------------------------------------------------------
// Reading a find sentence
// ---------------------------------------------------------------------------

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The person's own first name and the first names of their contacts (knowledge 'contact'), as Stash knows them. */
export function ownNames(state: UserState): string[] {
  const first = String(state.profile.name ?? '').trim().split(/\s+/)[0] ?? '';
  const contacts = activeKnowledge(state, 'contact').map((k) => k.key);
  return [first, ...contacts].map((n) => n.trim()).filter((n) => /^[\p{L}][\p{L}'’-]+$/u.test(n));
}

/**
 * The text with those names taken out, whatever their case, with a possessive ("Sam's") going too. PRIVACY: a name never reaches a
 * search, even one the rules would not see as a name ("find sarah nice socks"). The cost is a word that is also a name ("Rose").
 */
export function withoutNames(text: string, names: readonly string[]): string {
  let out = text;
  for (const name of names) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?:['’]s)?(?![\\p{L}\\p{N}])`, 'giu'), ' ');
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * An amount written with a gap the search's reader would cut short ("under £ 1 500", "£1 500" read as £1). FAIL-SAFE: such a
 * sentence gets the "couldn't read that limit" line, never a search with a guessed cap.
 */
const SPLIT_AMOUNT_RE = /[£₦$€]\s+\d|\d[ \u00a0]\d{3}(?!\d)/;

/** The first word of the phrase after "a / an / the / some", lower-cased: "find a way to…" is about a way, not a product. */
function firstWord(phrase: string): string {
  const words = phrase.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter(Boolean);
  return words.find((w) => !['a', 'an', 'the', 'some', 'any'].includes(w)) ?? '';
}

/** The head word of an item (its last word), lower-cased. */
function headWord(item: string): string {
  const words = item.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words[words.length - 1] ?? '';
}

export type FindReading =
  | { kind: 'search'; request: ShoppingRequestV1 }
  | { kind: 'blocked' }
  | { kind: 'skip'; reason: Exclude<ShoppingIntentResult, { kind: 'search' }>['reason'] };

/**
 * Is this text a find, and what would be searched? Null = not a find (the router reads it as before). Pure, given a market.
 * `names` are taken out before anything is read (ownNames); `currency` and `country` are the search's market, or `state` (and `env`)
 * to use findMarket's, the market every find call site uses (the router's two calls pass the state).
 */
export function readFindSentence(
  raw: string,
  given: { names: readonly string[]; currency: string; country: string } | { names: readonly string[]; state: UserState; env?: Env },
): FindReading | null {
  const o = 'state' in given ? { names: given.names, ...findMarket(given.state, given.env) } : given;
  const phrase = findPhrase(raw);
  if (!phrase) return null;
  // Advice ("find me the best shares") is never searched: the router gives its usual line.
  if (isAdviceRequest(raw)) return null;
  const text = withoutNames(phrase, o.names);
  // Adult items, before anything else, as run 7.
  if (ADULT_FIND_RE.test(text)) return { kind: 'blocked' };
  const read = readFindText(text, o);
  // Not a find at all ("find out how much I spent on beer", "find the payment from Majestic Wine", "find time to quit vaping"): the
  // router reads it exactly as before task 15.2. Only a sentence that IS a find is checked against the rest of the list (task 15.2).
  if (read === null) return null;
  // ...except a blocked product whose own last word is a money word: "scratch cards" (a card) is the product, not a record.
  if (read.kind === 'not_an_item') return BLOCKED_AT_END_RE.test(read.item) ? { kind: 'blocked' } : null;
  if (BLOCKED_FIND_RE.test(text)) return { kind: 'blocked' };
  if (read.kind === 'search' && BLOCKED_FIND_RE.test(read.request.query)) return { kind: 'blocked' };
  return read;
}

/** A blocked word or phrase that ends the item ("scratch cards"), not one inside it ("beer transactions"). */
const BLOCKED_AT_END_RE = new RegExp(`(?:${BLOCKED_FIND_RE.source})\\s*$`, 'i');

/**
 * The run 7 reading of a find's text (names taken out, adult items already refused). Null = not a find (its first word is a money
 * or time word); 'not_an_item' = not a find, its item's head word is one ("the payment from Tesco"). Pure.
 */
function readFindText(text: string, o: { currency: string; country: string }): FindReading | { kind: 'not_an_item'; item: string } | null {
  // "find out what I spent", "find time for the gym", "any good ideas for dinner": not a find at all.
  if (NOT_AN_ITEM.has(firstWord(text))) return null;
  if (SPLIT_AMOUNT_RE.test(text)) return { kind: 'skip', reason: 'unclear_amount' };
  const read = findRequestFromText({ text, currency: o.currency, country: o.country });
  if (read.kind === 'skip') {
    // "find me something", "look for it": a find with nothing named. "find the payment from Tesco" is not a find at all.
    const item = itemFromPhrase(maskForSearch(text)) || text;
    if (read.reason === 'no_query' && NOT_AN_ITEM.has(headWord(item))) return { kind: 'not_an_item', item };
    return { kind: 'skip', reason: read.reason };
  }
  if (NOT_AN_ITEM.has(headWord(read.request.query))) return { kind: 'not_an_item', item: read.request.query };
  if (ADULT_FIND_RE.test(read.request.query)) return { kind: 'blocked' };
  return read;
}

// ---------------------------------------------------------------------------
// May a search run now? (all before any fetch)
// ---------------------------------------------------------------------------

type Gate = 'ok' | 'off' | 'market' | 'quota';

function gate(state: UserState, deps: Deps, today: string, env: Env, market: FindMarket): Gate {
  const nowMs = Date.now();
  const limits = searchLimits(env);
  if (!searchKey(env) || typeof deps.llm?.structured !== 'function' || searchPaused(deps.store, nowMs) || globalLeft(deps.store, nowMs, limits) <= 0) return 'off';
  if (!isSupportedMarket(market.country, market.currency, homeCountryOn(env))) return 'market';
  if (personLeft(state.searchUse, today, 'finds', limits) <= 0) return 'quota';
  return 'ok';
}

/** Where a find searches: an ISO country and the currency its shops price in. */
export interface FindMarket { country: string; currency: string }

/**
 * Where a find searches, for every find call site (the turn, the afford offer and a "yes" to it, and the router's two
 * readFindSentence calls). HOME_COUNTRY_ENABLED off: today's answer exactly (the country they bank in, GB when unknown, in their
 * account's currency). On: the country they live in (bank/markets.ts homeCountryOf: what they told us, else what their linked bank's
 * currency says, else the country they bank in), in the currency its shops price in; a country with no row in the market table keeps
 * today's answer. Grocery and basket prices never come here: they follow the bank's own shops (basketTurn.ts, receiptTurn.ts).
 */
export function findMarket(state: UserState, env: Env = process.env): FindMarket {
  const today = { country: state.profile.country ?? 'GB', currency: currentCurrency() };
  if (!homeCountryOn(env)) return today;
  const country = homeCountryOf(state);
  const currency = marketCurrency(country);
  return currency ? { country, currency } : today;
}

/** The sign a typed limit is read in on each search currency (search/intent.ts): "$" is the market's own dollar on a dollar search. */
const LIMIT_SIGNS: Readonly<Record<string, string>> = {
  GBP: '£', NGN: '₦', USD: '$', CAD: '$', AUD: '$', NZD: '$', EUR: '€', CHF: 'CHF ',
};

/**
 * The sign to write a limit with in a sentence built for the find market (open chat's shopSentence, router.ts). HOME_COUNTRY_ENABLED
 * off: today's '£' or '₦' (the account's). On: the market's own ("$" on a Canadian search, which search/intent.ts reads as CA$).
 */
export function findLimitSign(state: UserState, env: Env = process.env): string {
  const own = currentCurrency() === 'NGN' ? '₦' : '£';
  return homeCountryOn(env) ? LIMIT_SIGNS[findMarket(state, env).currency] ?? own : own;
}

/** A market's name as it reads after "in" ('Canada', 'the US'); the code itself for one not in the table. */
function placeName(country: string): string {
  return homeMarket(country)?.name ?? country;
}

/** The line for a market search cannot serve: today's UK-only line with the flag off, the place named with it on. */
function marketLine(env: Env, country: string): string {
  return homeCountryOn(env) ? copy.findNotThere(placeName(country)) : copy.findOnlyUk();
}

/** HOME_COUNTRY_ENABLED=1: the one line for a find sentence that cannot be searched as typed, in the market's own currency. */
function skipLine(reason: Exclude<FindReading, { kind: 'search' } | { kind: 'blocked' }>['reason'], market: FindMarket): string {
  if (reason === 'no_query') return copy.findWhat(market.currency);
  if (reason === 'unsupported_market') return copy.findNotThere(placeName(market.country));
  // A limit in another currency than the shops there price in, when that is not the person's own: ask for it in theirs.
  if (reason === 'foreign_currency' && market.currency !== currentCurrency()) return copy.findLimitIn(placeName(market.country), market.currency);
  return copy.findUnclearAmount(market.currency);
}

/**
 * Room kept for the one-time home question (brain/homeTurn.ts homeQuestionFor) before it is asked: asking records it, so it is asked
 * only when a result with this much room after it can be sent.
 */
export const HOME_QUESTION_ROOM = 240;

// ---------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------

export interface FindCtx {
  deps: Deps;
  userId: string;
  snap: Snapshot;
  now: Date;
  /** The rules' reading of the text: a confirm or decline may answer "Want me to find some?". */
  intent: Intent['type'];
  /** The router's say: records and sends through deps.send. */
  say: (kind: OutboundKind, text: string) => Promise<void>;
  env?: Env;
  /** Live findings L5: the person's own words (who the gift is for), when `raw` is a sentence built from a model's shop reading. */
  giftText?: string;
  /** Live findings L5: the limit the shop reading took from their words, as "£25". */
  giftLimit?: string;
}

/** A gift, present or "something for" someone, with no thing named. */
const GIFT_RE = /\b(?:gifts?|presents?|stocking fillers?|something (?:nice )?for (?:my|her|him|them|a))\b/i;
const SHE = /\b(?:mum|mom|mam|mother|sister|sis|nan|nana|gran|granny|grandma|girlfriend|gf|wife|fiancee|fiancée|auntie|aunty|aunt|niece|daughter|her)\b/i;
const HE = /\b(?:dad|father|brother|bro|grandad|granddad|grandpa|boyfriend|bf|husband|fiance|fiancé|uncle|nephew|son|him)\b/i;
/**
 * Live findings L5: the one question for a gift with no thing named ("a birthday present for my mum, about 25 quid"), and the gift kept
 * (state.findFollow) so their answer ("she likes gardening") is searched as "<that> gifts" at the same limit. Null: not a gift.
 */
export function giftQuestion(state: UserState, text: string, now: Date, limit?: string): string | null {
  if (!GIFT_RE.test(text)) return null;
  const typed = limit ?? (text.match(/[£₦$€]\s?\d[\d,]*(?:\.\d{1,2})?/)?.[0] ?? (text.match(/\b(\d[\d,]*)\s?(?:quid|pounds?)\b/i) ? `£${text.match(/\b(\d[\d,]*)\s?(?:quid|pounds?)\b/i)![1]}` : undefined));
  const who = SHE.test(text) ? 'she' : HE.test(text) ? 'he' : 'they';
  state.findFollow = { phrase: 'gift ideas', at: now.toISOString(), gift: typed ? { limit: typed.replace(/\s+/g, '') } : {} };
  return copy.findGiftWhat(who, typed?.replace(/\s+/g, ''));
}

/** What they said the person likes, after the gift question: "she likes gardening", "he's into football", or just "gardening". */
const LIKES_RE = /^(?:(?:she|he|they|mum|dad|my\s+\w+)(?:'s|s| is| are)?\s+(?:really\s+)?(?:likes?|loves?|into|enjoys?|a fan of|mad about|obsessed with)\s+|(?:something\s+)?(?:for|with|about)\s+)?([a-z][a-z' &-]{1,40}?)$/i;

/**
 * The router's find hook. True when the text was a find (or a yes to the find offer) and is fully answered here, false to route it
 * as usual. With SEARCH_ENABLED unset it returns false before reading anything.
 */
export async function findTurn(state: UserState, raw: string, ctx: FindCtx): Promise<boolean> {
  const env = ctx.env ?? process.env;
  if (!findOn(env)) return false;

  const pending = activeFinds.get(ctx.deps.store)?.get(ctx.userId);
  // Terra round 2 (R4): "any cheaper?" while the search still runs is never a second search (live: it dropped the £30 limit and showed a
  // £48 kettle): the running one is the answer, and it keeps to the limit said.
  const running = pending?.size ? latestRequest.get(ctx.deps.store)?.get(ctx.userId) : undefined;
  if (running && CHEAPER_RE.test(String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s?.!]+$/, '').replace(/^(?:ok(?:ay)?|so|and|well|hmm|actually|sorry)[,!.]?\s+/i, ''))) {
    await ctx.say('reply', copy.stillLookingCheaper(searchedFor(running), running.budgetSource !== 'unknown' && !!running.priceMax));
    return true;
  }
  if (pending?.size && /^(?:any (?:update|updates|luck|results|news)(?: on (?:the |my )?search)?|(?:are you |you )?still (?:searching|looking)|what about (?:the |my )?search|is (?:the |my )?search (?:done|ready)|(?:what'?s|what is) (?:the |my )?search status|(?:have|did) you (?:found|find) (?:anything|it|anything yet)|where (?:are|is) (?:the |my )?(?:results|search)|(?:how'?s|how is) (?:the |my )?search(?: going)?)[?!.\s]*$/i.test(raw.trim())) {
    await ctx.say('reply', copy.stillSearching());
    return true;
  }

  // A yes or a no to "Want me to find some?" (the latest thing Stash said, within FIND_OFFER_MS).
  const offer = pendingFindOffer(state, ctx.now);
  if (offer && (ctx.intent === 'confirm' || ctx.intent === 'decline')) {
    if (ctx.intent === 'decline') {
      recordAsk(state, offer.key, 'declined', ctx.now);
      return false; // the usual short answer to a "no"
    }
    recordAsk(state, offer.key, 'answered', ctx.now);
    const request = offerRequest(state, offer, env);
    if (!request) return false;
    // The afford price is the item's price, not a cap the person typed for a search: it is enforced, never sent (typedCap false).
    await runFind(state, request, ctx, env, false);
    return true;
  }

  const market = findMarket(state, env);
  // "my limit is £80", "under £50", "£30 to £50" just after a find: the same item again with that limit (live test, 17 Nov 2026).
  const followed = followUpFind(state, raw, ctx.now);
  // (Terra test, 20 Nov 2026: "find me a cheap kettle under 30" showed a £48 kettle: a bare number after "under" is the limit.)
  const said = withLimitSign(followed ?? raw, market.currency);
  const reading = readFindSentence(said, { names: ownNames(state), ...market });
  if (!reading) return false;
  rememberFind(state, said, reading, ctx.now);
  if (reading.kind === 'blocked') { await ctx.say('reply', copy.findBlocked()); return true; }
  const wide = homeCountryOn(env);
  // HOME_COUNTRY_ENABLED=1: a place Stash cannot search yet gets its one line before anything else about the sentence. No fetch.
  if (wide && !isSupportedMarket(market.country, market.currency, true)) { await ctx.say('reply', marketLine(env, market.country)); return true; }
  // (Live findings L5, 19 Nov 2026: "i need a birthday present for my mum, about 25 quid" got "What should I look for? Try "find me
  // running shoes…"". A gift with no thing named gets one question, what they like; the answer is searched as gift ideas at that limit.)
  if (reading.kind === 'skip' && reading.reason === 'no_query') {
    const gift = giftQuestion(state, ctx.giftText ?? said, ctx.now, ctx.giftLimit);
    if (gift) { await ctx.say('reply', gift); return true; }
  }
  if (reading.kind === 'skip') {
    await ctx.say('reply', wide ? skipLine(reading.reason, market)
      : reading.reason === 'no_query' ? copy.findWhat() : reading.reason === 'unsupported_market' ? copy.findOnlyUk() : copy.findUnclearAmount());
    return true;
  }
  // A cap in the person's own find sentence ("under £50", "around £50"): it may be sent to the search (search/pipeline.ts
  // SEND_CAP_TO_SEARCH, task 15.2).
  await runFind(state, reading.request, ctx, env, true);
  return true;
}

/** "any cheaper?", "anything cheaper", "got any cheaper ones", "cheaper ones pls", "something cheaper": the last find, cheaper. */
const CHEAPER_RE = /^(?:(?:any|anything|something|got any|have you got any|are there any|is there anything|can you find|find|show me|any more|got anything)\s+)?(?:a bit\s+|even\s+|any\s+)?cheaper(?:\s+(?:ones?|options?|ones? pls|ones? please|stuff|alternatives?|versions?))?(?:\s+than (?:that|those|these|them))?(?:\s+(?:pls|please|mate))?$/i;

const SIGN: Record<string, string> = { GBP: '£', USD: '$', CAD: '$', AUD: '$', NZD: '$', EUR: '€', NGN: '₦' };
/**
 * "under 30", "up to 50", "max 25", "less than 40 quid": a bare number after a limit word is an amount in the search's currency, given its
 * sign so the search reads it as the limit. Never a size or a count ("under 50 inches", "for 2 people", "under 10kg"). Pure.
 */
export function withLimitSign(text: string, currency: string): string {
  const sign = SIGN[currency];
  if (!sign) return text;
  return text.replace(/\b(under|below|less than|up to|upto|max(?:imum)?|no more than|at most|cheaper than|around|about|roughly|budget(?: of| is)?)\s+(\d[\d,]*(?:\.\d{1,2})?)(?:\s?(?:quid|pounds?|bucks|dollars?|euros?))?(?!\s*(?:%|percent|cm|mm|m\b|kg|g\b|lbs?|litres?|liters?|l\b|inch|inches|in\b|"|'|w\b|watts?|gb|tb|mb|hz|v\b|volts?|packs?|pk|x\b|pcs|pieces|items|people|persons|years?|yrs?|months?|days?|hours?|hrs?|mins?|minutes|seconds|calories|kcal|miles?|km|ft|feet|metres?|meters?|-?\s?(?:year|month|day|hour|inch|seat|piece|cup)))(?![\d.,]|k\b)/gi,
    (_m, word: string, n: string) => `${word} ${sign}${n}`);
}

/** How long after a find a limit on its own ("my limit is £80") still refines it. */
export const FIND_FOLLOW_MS = 30 * 60 * 1000;

const AMT_FOLLOW = String.raw`[£₦$€]\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?k)?`;
/** "my limit is £80", "budget £80", "max £80", "£80 max", "£80 tops", "no more than £80": the most, inclusive. */
const FOLLOW_MAX_RE = new RegExp(String.raw`^(?:(?:my|the|our|a)\s+)?(?:(?:price\s+)?limit|budget|max(?:imum)?|top\s+price)(?:\s+(?:is|of|would\s+be|will\s+be|=|:))?\s*(?:about\s+|around\s+)?(${AMT_FOLLOW})(?:\s+(?:max|tops))?$|^(?:max(?:imum)?|no\s+more\s+than|at\s+most|up\s*to)\s+(${AMT_FOLLOW})$|^(${AMT_FOLLOW})\s+(?:max|tops|or\s+less|or\s+under|limit|budget)$`, 'i');
/** "under £50", "below £50", "less than £50", "around £50", "£30 to £50", "between £30 and £50": read as typed. */
const FOLLOW_AS_TYPED_RE = new RegExp(String.raw`^(?:(?:under|below|less\s+than|cheaper\s+than|around|about|roughly)\s+${AMT_FOLLOW}|(?:between\s+)?${AMT_FOLLOW}\s*(?:-|–|to|and)\s*${AMT_FOLLOW})$`, 'i');
const FOLLOW_BARE_RE = new RegExp(String.raw`^(${AMT_FOLLOW})$`, 'i');

/**
 * The find sentence a limit on its own stands for, just after a find (state.findFollow, within FIND_FOLLOW_MS): "find <item> up to £80".
 * A bare "£80" only when Stash asked for the limit. Null: not a limit on its own, or no find to refine. Pure.
 */
export function followUpFind(state: UserState, raw: string, now: Date): string | null {
  const f = state.findFollow;
  if (!f) return null;
  const at = Date.parse(f.at);
  if (!Number.isFinite(at) || now.getTime() - at > FIND_FOLLOW_MS || now.getTime() < at) return null;
  const t = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s?.!]+$/, '').replace(/^(?:ok(?:ay)?|so|and|well|hmm|actually|sorry)[,!.]?\s+/i, '');
  // (Live findings L5: the answer to the gift question, the last thing Stash said: "<what they like> gifts" at the limit typed.)
  if (f.gift) {
    const lastOut = state.outbox[state.outbox.length - 1];
    const likes = lastOut?.text.startsWith(copy.GIFT_ASK_LEAD) ? LIKES_RE.exec(t) : null;
    const what = likes?.[1]?.trim().replace(/^(?:a|an|the)\s+/i, '');
    if (what && what.split(' ').length <= 4 && !/\b(?:spent|spend|paid|left|owe|budget|bill|bills|week|today|money|nothing|no|not|dont|don't|idk|dunno|never ?mind|cancel)\b/i.test(what))
      return `find ${what} gifts${f.gift.limit ? ` up to ${f.gift.limit}` : ''}`;
    return null;
  }
  // (Terra test, 20 Nov 2026: "any cheaper?" after a result: the same thing, under the cheapest price it showed. Before any result,
  // "cheap <item>" again, which the search reads as wanting the low end.)
  if (CHEAPER_RE.test(t)) {
    // (Terra round 2, R4: never "cheap a cheap kettle", and never past the limit the last search was given.)
    const item = f.phrase.replace(/^(?:(?:a|an|the|some)\s+)?(?:(?:cheap|cheapest|budget|affordable)\s+)+/i, '').trim() || f.phrase;
    if (f.cheapest && f.cheapest > 0) return `find ${item} under ${formatAnyCurrency(f.cheapest / minorUnitFactor(f.currency ?? 'GBP'), f.currency ?? 'GBP').replace(/\.00$/, '')}`;
    return `find cheap ${item}${f.limit ? ` under ${f.limit}` : ''}`;
  }
  const max = FOLLOW_MAX_RE.exec(t);
  if (max) return `find ${f.phrase} up to ${(max[1] ?? max[2] ?? max[3]).replace(/\s+/g, '')}`;
  if (FOLLOW_AS_TYPED_RE.test(t)) return `find ${f.phrase} ${t}`;
  const bare = FOLLOW_BARE_RE.exec(t);
  if (bare && f.askedLimit) return `find ${f.phrase} up to ${bare[1].replace(/\s+/g, '')}`;
  return null;
}

/** Amount phrases taken out of a find's words before they are kept: the kept words are the item only. */
const KEPT_AMOUNT_RE = /\b(?:under|below|less than|cheaper than|up to|upto|around|about|roughly|within|max(?:imum)?|no more than|at most|between|for|budget(?: of| is)?)?\s*[£₦$€]\s?\d[\d,]*(?:\.\d+)?(?:\s?k)?(?:\s*(?:-|–|to|and)\s*[£₦$€]?\s?\d[\d,]*(?:\.\d+)?(?:\s?k)?)?/gi;

/**
 * Keeps the item words of a find just read (state.findFollow), or clears them when the text was not a search Stash could refine. The
 * person's own and their contacts' first names are taken out (as before any search); a blocked item is never kept.
 */
function rememberFind(state: UserState, text: string, reading: FindReading, now: Date): void {
  if (reading.kind === 'blocked' || (reading.kind === 'skip' && reading.reason !== 'unclear_amount' && reading.reason !== 'foreign_currency')) {
    delete state.findFollow;
    return;
  }
  const phrase = findPhrase(text);
  const item = phrase ? withoutNames(phrase, ownNames(state)).replace(KEPT_AMOUNT_RE, ' ').replace(/\s+/g, ' ').replace(/[\s,:-]+$/, '').trim() : '';
  if (!item) { delete state.findFollow; return; }
  const cap = reading.kind === 'search' && reading.request.budgetSource !== 'unknown' && reading.request.priceMax ? reading.request.priceMax.minor : null;
  const limit = cap && reading.kind === 'search' ? formatAnyCurrency(cap / minorUnitFactor(reading.request.currency), reading.request.currency).replace(/\.00$/, '') : undefined;
  state.findFollow = { phrase: item, at: now.toISOString(), ...(reading.kind === 'skip' ? { askedLimit: true } : {}), ...(limit ? { limit } : {}) };
}

/** Searches still running, so a test (or a clean shutdown) can wait for their second reply. */
const inFlight = new Set<Promise<void>>();
// Scoped to the store and person: another account's search can never answer a
// status request or suppress this person's request. Removed in finally on failure too.
const activeFinds = new WeakMap<Deps['store'], Map<string, Set<string>>>();
const requestKey = (r: ShoppingRequestV1): string => JSON.stringify({ ...r, query: r.query.toLowerCase(), mustHaves: [...r.mustHaves].sort() });
/**
 * Terra test (20 Nov 2026): each person's latest search. A new search replaces the one before it: an older search still running sends
 * nothing when it returns ("i need a birthday present" got the kettle list). Scoped to the store, as activeFinds.
 */
const latestFind = new WeakMap<Deps['store'], Map<string, string>>();
/** Terra round 2 (R4): each person's latest search request (what "any cheaper?" during it is told it keeps to). Scoped as latestFind. */
const latestRequest = new WeakMap<Deps['store'], Map<string, ShoppingRequestV1>>();
/** How many texts the person has sent, trimmed ones counted (a late result is one with a text after its own, whatever the clock says). */
const textsIn = (s: UserState): number => (s.inbox?.length ?? 0) + (s.threadTrimmed?.inbox ?? 0);

/** Resolves when every search started so far has sent (or dropped) its second reply. */
export async function findsSettled(): Promise<void> {
  while (inFlight.size > 0) await Promise.all([...inFlight]);
}

/**
 * Gates (all before any fetch), "Looking now.", then the search and its result as a second reply.
 *
 * The search runs OUTSIDE the turn: the turn ends with "Looking now." and the person's next text is read at once (server/inbound.ts
 * handles one text at a time per person, so a search inside the turn would hold a STOP sent meanwhile until after the result went).
 * The person's daily count is still spent inside the turn: findOptions takes it before its first await (service.ts spendPerson).
 * When the search returns, the result goes through deps.send as a 'reply' (the normal sender, as the 9.4 photo line does), only if
 * the person is still there, not stopped and not paused: a STOP, a pause or a delete while it ran means no second message. The
 * sender itself also refuses a stopped number.
 */
async function runFind(state: UserState, request: ShoppingRequestV1, ctx: FindCtx, env: Env, typedCap: boolean): Promise<void> {
  const { deps, userId } = ctx;
  const today = ctx.snap.today;
  const key = requestKey(request);
  let people = activeFinds.get(deps.store);
  if (!people) { people = new Map(); activeFinds.set(deps.store, people); }
  let pending = people.get(userId);
  if (pending?.has(key)) return ctx.say('reply', copy.stillSearching());
  // Task 16.2: a find kept in memory (sharing on) answers without a search, so the gates for a search do not apply to it; off, this is
  // null without the store's `finds` being read.
  const kept = keptFind(userId, request, { env, store: deps.store });
  const g = kept ? 'ok' : gate(state, deps, today, env, { country: request.country, currency: request.currency });
  if (g === 'off') return ctx.say('reply', copy.findOff());
  if (g === 'market') return ctx.say('reply', marketLine(env, request.country));
  if (g === 'quota') return ctx.say('reply', copy.findQuotaUsed());

  if (!pending) { pending = new Set(); people.set(userId, pending); }
  pending.add(key);
  let latest = latestFind.get(deps.store);
  if (!latest) { latest = new Map(); latestFind.set(deps.store, latest); }
  latest.set(userId, key);
  let requests = latestRequest.get(deps.store);
  if (!requests) { requests = new Map(); latestRequest.set(deps.store, requests); }
  requests.set(userId, request);
  // (Terra round 2, R4: counted by texts, not by the clock: a rig or a quick burst stamps several texts with the same time.)
  const textsAtStart = textsIn(state);
  const phraseAtStart = state.findFollow?.phrase;
  const clear = () => { pending!.delete(key); if (!pending!.size) people!.delete(userId); };
  try { await ctx.say('reply', copy.lookingNow()); } catch (e) { clear(); throw e; }
  const job = (async () => {
    let result: FindResult | null = kept;
    if (!result) {
      try {
        result = await findOptions(userId, request, today, { env, store: deps.store, llm: deps.llm, log: deps.log ?? (() => {}) }, { typedCap });
      } catch {
        result = null;
      }
    }
    // Read the person again from the store (the search wrote their count there, and the turn has long been saved). Removed, stopped
    // or paused while it ran: nothing more is sent (FAIL-SAFE: no late reply when unsure it is still wanted).
    const fresh = deps.store.get(userId);
    if (!fresh || fresh !== state || fresh.profile.stopped || fresh.profile.paused) return;
    // (A newer search replaced this one: its result would answer something they no longer asked.)
    if (latestFind.get(deps.store)?.get(userId) !== key) return;
    // (They texted again while it ran: the result says what it was for, so it never reads as the answer to that text.)
    const late = textsIn(fresh) > textsAtStart;
    // The week as it is NOW, not at the start of the turn: the person may have logged a spend, or a bank payment may have landed,
    // while the search ran. Read from the re-read state when the reply is composed; if it cannot be read, no leave line at all.
    let remainingWeek: Pence | null;
    try {
      remainingWeek = capByBalance(fresh, refresh(fresh, deps.clock.now()).day).day.remainingWeek; // (never more than the money in their current accounts)
    } catch {
      remainingWeek = null;
    }
    const wide = homeCountryOn(env);
    const nowMs = Date.now();
    const tz = timeZoneFor(fresh.profile);
    let text = resultText(result, request, remainingWeek, nowMs, tz, { wide, late });
    // HOME_COUNTRY_ENABLED=1: the one-time "where do you live" question rides on the first result that shows options, as its last
    // paragraph (never on a refusal, "Looking now." or a "nothing passed my checks"). Asking records it, so it is asked only when a
    // result with HOME_QUESTION_ROOM after it fits (options are dropped from the end to make room, inside FIND_LIMIT).
    let tail: string | undefined;
    // (Terra round 2, R4: never on a late result: a question riding under an unrelated text reads as a reply to that text.)
    if (wide && !late) {
      const probe = 'x'.repeat(HOME_QUESTION_ROOM);
      if (resultText(result, request, remainingWeek, nowMs, tz, { wide, late, tail: probe }).endsWith(`\n\n${probe}`)) {
        const question = homeQuestionFor(fresh, deps.clock.now(), env);
        if (question) {
          deps.store.put(fresh);
          const asked = resultText(result, request, remainingWeek, nowMs, tz, { wide, late, tail: question });
          if (asked.endsWith(`\n\n${question}`)) { text = asked; tail = question; }
        }
      }
    }
    // ("any cheaper?" next refines this search below its cheapest price shown: kept with the search's words, when those are still the last.)
    const cheapest = shownPrices(result, request);
    if (cheapest !== null && fresh.findFollow && fresh.findFollow.phrase === phraseAtStart && !fresh.findFollow.gift) {
      fresh.findFollow = { ...fresh.findFollow, cheapest, currency: request.currency };
      deps.store.put(fresh);
    }
    // Task 23.2 (AFFILIATE_ENABLED=1 with SKIMLINKS_ID): the reply is final above; only now are its product links wrapped, for the
    // person only. Off: the reply goes exactly as before.
    if (!affiliateOn(env)) {
      await deps.send(userId, 'reply', text);
      return;
    }
    await sendWithAffiliate(fresh, text, resultLinks(result, request), { deps, userId, env, tail });
  })().catch(() => { deps.log?.('find: the second reply could not be sent'); });
  inFlight.add(job);
  void job.finally(() => { inFlight.delete(job); clear(); });
}

/**
 * The second reply for a search's result. Pure (`nowMs` and `timeZone` only date a find answered from memory). A find answered from
 * memory shows its kept options (each passed rule A when kept) with keptNote's note, and the leave line from THIS person's week, worked
 * out now.
 */
export function resultText(
  result: FindResult | null, request: ShoppingRequestV1, remainingWeek: Pence | null, nowMs: number = Date.now(), timeZone: string = TZ,
  extra: ResultExtra = {},
): string {
  if (!result || result.status === 'error') return copy.findFailed();
  if (result.status === 'rate_limited') return copy.findQuotaUsed();
  if (result.status === 'disabled' || result.status === 'ceiling') return copy.findOff();
  if (result.status === 'busy') return copy.findBusy(); // (R7-6: the minute's burst, or another of their finds still running)
  if (result.status === 'unsupported_market') return extra.wide ? copy.findNotThere(placeName(request.country)) : copy.findOnlyUk();
  // HOME_COUNTRY_ENABLED=1, a search in another currency than the person's own (a UK bank, living in Canada): prices show in that
  // currency, and the leave line (their week is in their own currency; Stash never converts) gives way to one note saying so.
  const foreign = extra.wide === true && request.currency !== currentCurrency();
  const inMarket = (v: copy.FindOptionView): copy.FindOptionView => (foreign ? { ...v, currency: request.currency } : v);
  const shown = {
    remainingWeek: foreign ? null : remainingWeek,
    ...(foreign ? { note: copy.findPricesIn(request.currency) } : {}),
    ...(extra.tail ? { tail: extra.tail } : {}),
    ...(extra.late ? { forWhat: searchedFor(request) } : {}),
  };
  const cap = request.budgetSource !== 'unknown' && request.priceMax ? request.priceMax : null;
  const nothing = copy.findNothing({ cap: cap?.minor ?? null, inclusive: cap?.inclusive, ...(foreign ? { currency: request.currency } : {}) });
  if (result.status !== 'ok' && result.status !== 'partial') return nothing;
  if (result.kept) {
    const checked = keptNote(result.kept.checkedAt, nowMs, timeZone);
    return copy.findResult({ options: result.kept.options.filter((o) => o.priceMinor > 0).map(keptView).map(inMarket), checked, ...shown }) ?? nothing;
  }
  const options = [...result.offers, ...result.unconfirmedDelivery]
    .filter((o) => checkedOffer(o, request))
    .map(toView)
    .map(inMarket);
  return copy.findResult({ options, ...shown }) ?? nothing;
}

/** What resultText adds with HOME_COUNTRY_ENABLED=1 (`wide`): the market's own currency and line, and an optional last paragraph. */
export interface ResultExtra {
  /** HOME_COUNTRY_ENABLED=1 (features.ts homeCountryOn). */
  wide?: boolean;
  /** A last paragraph (the home question), kept inside FIND_LIMIT by dropping options; left off when even one option leaves no room. */
  tail?: string;
  /** Terra test (20 Nov 2026): the result is late (they texted again meanwhile): the head says what it was for (copy/find.ts findResult). */
  late?: boolean;
}

/** The cheapest price among the options a result shows (the first three that pass the checks), or null when it shows none. */
function shownPrices(result: FindResult | null, request: ShoppingRequestV1): number | null {
  if (!result || (result.status !== 'ok' && result.status !== 'partial')) return null;
  const prices = result.kept
    ? result.kept.options.filter((o) => o.priceMinor > 0).slice(0, 3).map((o) => o.priceMinor)
    : [...result.offers, ...result.unconfirmedDelivery].filter((o) => checkedOffer(o, request)).slice(0, 3).map((o) => o.itemPriceMinor);
  const ok = prices.filter((p) => Number.isFinite(p) && p > 0);
  return ok.length > 0 ? Math.min(...ok) : null;
}

/** What a search was for, as a late result's head says it: "kettle", "kettle under £30". */
export function searchedFor(request: ShoppingRequestV1): string {
  const max = request.budgetSource !== 'unknown' && request.priceMax ? request.priceMax.minor : null;
  return `${request.query}${max ? ` ${request.priceMax?.inclusive ? 'up to' : 'under'} ${formatAnyCurrency(max / minorUnitFactor(request.currency), request.currency)}` : ''}`;
}

/**
 * Task 23.2: the product links a result's reply can show (copy/find.ts showableLink of every option it was built from), and nothing
 * else: the only links search/affiliate.ts wrapFindReply may touch. Pure.
 */
export function resultLinks(result: FindResult | null, request: ShoppingRequestV1): string[] {
  if (!result || (result.status !== 'ok' && result.status !== 'partial')) return [];
  const urls = result.kept
    ? result.kept.options.map((o) => o.url)
    : [...result.offers, ...result.unconfirmedDelivery].filter((o) => checkedOffer(o, request)).map((o) => o.url);
  return urls.map((u) => copy.showableLink(u)).filter((u): u is string => u !== null);
}

/**
 * Task 23.2: sends a find reply with its product links wrapped (search/affiliate.ts wrapFindReply), and the disclosure line on the
 * first such reply of the person's local day. The thread keeps the RAW links (transport/outbox.ts maskInThread: the outbox, the disk
 * and so a model's thread never hold a wrapped link). The day is recorded only once the message was recorded for the person (not a
 * stopped number). Nothing is logged here: the ID never reaches a log line.
 */
async function sendWithAffiliate(
  state: UserState, text: string, links: string[], c: { deps: Deps; userId: string; env: Env; tail?: string },
): Promise<void> {
  const { deps, userId, env, tail } = c;
  const today = toLocalIsoDay(deps.clock.now(), timeZoneFor(state.profile));
  // The home question (HOME_COUNTRY_ENABLED=1) stays the last paragraph: the result is wrapped without it, and it goes after the
  // disclosure line. Too long for one message with it, and the raw reply goes, exactly as wrapFindReply's own fail-safe.
  const body = tail ? text.slice(0, text.length - tail.length - 2) : text;
  const w = wrapFindReply(body, links, { env, baseUrl: deps.baseUrl, disclosedToday: state.flags.affiliateNoteDay === today });
  const out = tail ? { ...w, sent: `${w.sent}\n\n${tail}`, kept: `${w.kept}\n\n${tail}` } : w;
  if (!out.wrapped || out.sent.length > WRAPPED_REPLY_MAX) {
    await deps.send(userId, 'reply', text);
    return;
  }
  // Round 6 X item 8 (review DAT-11): the raw links are kept in the thread by a mask that travels with this message.
  const sent = await deps.send(userId, 'reply', out.sent, { threadMask: { full: out.sent, kept: out.kept } });
  if (!out.disclosed || sent?.delivery?.status === 'stopped') return;
  const now = deps.store.get(userId);
  if (!now) return;
  now.flags.affiliateNoteDay = today;
  deps.store.put(now);
}

/**
 * Rule A, checked again here: the price shown is the one the page text shows (priceTextSupports), in the person's currency, read
 * from the product page itself (never a search excerpt), inside the limit. FAIL-SAFE: an offer that fails any of these is left out.
 * (Lives in search/service.ts since task 16.2, which also checks every option it keeps with it.)
 */
export { checkedOffer };

/**
 * Review finding 2: the note for a find answered from memory, by calendar day in the person's own time zone. Checked on an earlier day
 * -> 'yesterday' (the day itself when 2 or more days back); the same day and more than FIND_CHECKED_NOTE_HOURS ago -> 'today' ("prices
 * checked earlier today"); otherwise no note.
 */
export function keptNote(checkedAt: string, nowMs: number, timeZone: string): copy.FindChecked | undefined {
  const at = Date.parse(checkedAt);
  if (!Number.isFinite(at) || !Number.isFinite(nowMs)) return undefined;
  const checkedDay = toLocalIsoDay(new Date(at), timeZone);
  const days = diffDays(checkedDay, toLocalIsoDay(new Date(nowMs), timeZone));
  if (days === 1) return 'yesterday';
  if (days >= 2) return { day: checkedDay };
  return days === 0 && nowMs - at > FIND_CHECKED_NOTE_HOURS * 3_600_000 ? 'today' : undefined;
}

const deliveryOf = (minor: number | null): copy.FindOptionView['delivery'] =>
  (minor === 0 ? 'free' : typeof minor === 'number' && minor > 0 ? 'extra' : 'unknown');

/** A kept option (task 16.2) as the reply shows it. */
function keptView(o: KeptFindOption): copy.FindOptionView {
  return { title: o.title, price: o.priceMinor, shop: o.shop, url: o.url, seen: o.seenDay, delivery: deliveryOf(o.deliveryMinor), total: o.totalMinor };
}

function toView(o: ShoppingOfferV1): copy.FindOptionView {
  return {
    title: o.title,
    price: o.itemPriceMinor,
    shop: o.merchant,
    url: o.url,
    seen: offerSeenDay(o),
    delivery: deliveryOf(o.deliveryMinor),
    total: o.totalComplete && o.totalMinor !== null ? o.totalMinor : null,
  };
}

// ---------------------------------------------------------------------------
// "Want me to find some?" after a "can I afford it" that fits
// ---------------------------------------------------------------------------

/**
 * The ledger key to offer a search with, or null. Only when search could run now (flag, key, model, market, the person's count), the
 * afford question named an item, no other question is open or waiting, and the ledger allows it for this item (asked once per item;
 * an item declined or ignored twice is never offered again). Called only for an item that FITS: one that does not fit gets the
 * written answer alone, as before (rule 2).
 */
export function findOfferFor(state: UserState, topic: { amount: Pence; label?: string }, o: { deps: Deps; snap: Snapshot; now: Date; env?: Env }): string | null {
  const env = o.env ?? process.env;
  if (!findOn(env) || !topic.label) return null;
  if (state.flow || state.questions.some((q) => q.status === 'asked')) return null;
  const market = findMarket(state, env);
  // HOME_COUNTRY_ENABLED=1: the afford answer's price is in the person's own currency, so a search in another currency is never offered
  // from it. (Off, the market is always in their own currency.)
  if (market.currency !== currentCurrency()) return null;
  if (gate(state, o.deps, o.snap.today, env, market) !== 'ok') return null;
  const item = itemFromPhrase(maskForSearch(withoutNames(topic.label, ownNames(state))));
  // The whole label too: "a £20 bottle of vodka" names a "bottle" as its item (task 15.2).
  if (!item || NOT_AN_ITEM.has(headWord(item)) || BLOCKED_FIND_RE.test(item) || BLOCKED_FIND_RE.test(topic.label) || isAdviceRequest(item)) return null;
  const key = findKey(item);
  return shouldAsk(state, key, o.now) ? key : null;
}

/**
 * The afford answer with the offer on the end, when it fits the copy rules (no other '?', inside the reply limit), and the ask
 * recorded in the ledger. Otherwise the answer exactly as it was, and nothing recorded.
 */
export function withFindOffer(state: UserState, key: string, text: string, now: Date): string {
  const out = `${text} ${copy.FIND_OFFER_LINE}`;
  if (text.includes('?') || out.length > LIMITS.default) return text;
  recordAsk(state, key, 'asked', now);
  return out;
}

interface PendingOffer { key: string; item: string; sentAt: string }

/** The find offer the person may be answering: Stash's latest message ends with it, within FIND_OFFER_MS, and its ledger entry waits. */
export function pendingFindOffer(state: UserState, now: Date): PendingOffer | null {
  const last = state.outbox[state.outbox.length - 1];
  if (!last || !last.text.trim().endsWith(copy.FIND_OFFER_LINE)) return null;
  const sent = Date.parse(last.at);
  if (!Number.isFinite(sent) || now.getTime() - sent < 0 || now.getTime() - sent > FIND_OFFER_MS) return null;
  const entry = [...(state.asked ?? [])].reverse().find((e) => e.key.startsWith('find:') && !e.outcome);
  if (!entry) return null;
  const at = Date.parse(entry.at);
  if (!Number.isFinite(at) || now.getTime() - at > FIND_OFFER_MS) return null;
  return { key: entry.key, item: entry.key.slice('find:'.length), sentAt: last.at };
}

/**
 * What a "yes" searches: the item, kept to the price the person asked about when their afford question can be read again and names
 * the same item (an enforced limit that never leaves for the search: search/intent.ts budgetSource 'suggested'). Null = nothing to
 * search (then the "yes" is routed as usual).
 */
function offerRequest(state: UserState, offer: PendingOffer, env: Env): ShoppingRequestV1 | null {
  const { country, currency } = findMarket(state, env);
  let price: number | null = null;
  // The afford question is the person's latest text before the offer (the current "yes" is the last one in the inbox).
  for (let i = state.inbox.length - 2; i >= 0; i--) {
    const m = state.inbox[i];
    if (m.at > offer.sentAt) continue;
    const topic = detectTopic(m.text);
    if (topic?.kind === 'afford' && topic.label
      && findKey(itemFromPhrase(maskForSearch(withoutNames(topic.label, ownNames(state))))) === offer.key) price = topic.amount / 100;
    break;
  }
  const built = buildShoppingRequest({ atlas: { price, item_query: offer.item, item_label: null, intent: 'find' }, currencyCode: currency, country });
  return built.kind === 'search' ? built.request : null;
}

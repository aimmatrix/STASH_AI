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
import type { Deps, Intent, OutboundKind, Pence, Snapshot, UserState } from '../types';
import { featureOn, searchLimits } from '../features';
import { TZ, diffDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { currentCurrency } from '../money';
import type { ShoppingOfferV1, ShoppingRequestV1 } from '../search/contract';
import { buildShoppingRequest, findRequestFromText, itemFromPhrase, maskForSearch, type ShoppingIntentResult } from '../search/intent';
import { ADULT_FIND_RE, BLOCKED_FIND_RE } from '../search/blocked';
import { isSupportedMarket } from '../search/offers';
import { globalLeft, personLeft, searchKey, searchPaused } from '../search/quota';
import { FIND_CHECKED_NOTE_HOURS, checkedOffer, findOptions, keptFind, offerSeenDay, type FindResult } from '../search/service';
import type { KeptFindOption } from '../store/finds';
import { affiliateOn, wrapFindReply } from '../search/affiliate';
import { clearThreadMask, maskInThread } from '../transport/outbox';
import * as copy from '../copy/find';
import { LIMITS } from '../copy/format';
import { refresh } from './context';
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
 * Is this text a find, and what would be searched? Null = not a find (the router reads it as before). Pure.
 * `names` are taken out before anything is read (ownNames); `currency` and `country` are the person's account's.
 */
export function readFindSentence(raw: string, o: { names: readonly string[]; currency: string; country: string }): FindReading | null {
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

function gate(state: UserState, deps: Deps, today: string, env: Env, market: { country: string; currency: string }): Gate {
  const nowMs = Date.now();
  const limits = searchLimits(env);
  if (!searchKey(env) || typeof deps.llm?.structured !== 'function' || searchPaused(deps.store, nowMs) || globalLeft(deps.store, nowMs, limits) <= 0) return 'off';
  if (!isSupportedMarket(market.country, market.currency)) return 'market';
  if (personLeft(state.searchUse, today, 'finds', limits) <= 0) return 'quota';
  return 'ok';
}

function marketOf(state: UserState): { country: string; currency: string } {
  return { country: state.profile.country ?? 'GB', currency: currentCurrency() };
}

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
}

/**
 * The router's find hook. True when the text was a find (or a yes to the find offer) and is fully answered here, false to route it
 * as usual. With SEARCH_ENABLED unset it returns false before reading anything.
 */
export async function findTurn(state: UserState, raw: string, ctx: FindCtx): Promise<boolean> {
  const env = ctx.env ?? process.env;
  if (!findOn(env)) return false;

  const pending = activeFinds.get(ctx.deps.store)?.get(ctx.userId);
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
    const request = offerRequest(state, offer);
    if (!request) return false;
    // The afford price is the item's price, not a cap the person typed for a search: it is enforced, never sent (typedCap false).
    await runFind(state, request, ctx, env, false);
    return true;
  }

  const reading = readFindSentence(raw, { names: ownNames(state), ...marketOf(state) });
  if (!reading) return false;
  if (reading.kind === 'blocked') { await ctx.say('reply', copy.findBlocked()); return true; }
  if (reading.kind === 'skip') {
    await ctx.say('reply', reading.reason === 'no_query' ? copy.findWhat() : reading.reason === 'unsupported_market' ? copy.findOnlyUk() : copy.findUnclearAmount());
    return true;
  }
  // A cap in the person's own find sentence ("under £50", "around £50"): it may be sent to the search (search/pipeline.ts
  // SEND_CAP_TO_SEARCH, task 15.2).
  await runFind(state, reading.request, ctx, env, true);
  return true;
}

/** Searches still running, so a test (or a clean shutdown) can wait for their second reply. */
const inFlight = new Set<Promise<void>>();
// Scoped to the store and person: another account's search can never answer a
// status request or suppress this person's request. Removed in finally on failure too.
const activeFinds = new WeakMap<Deps['store'], Map<string, Set<string>>>();
const requestKey = (r: ShoppingRequestV1): string => JSON.stringify({ ...r, query: r.query.toLowerCase(), mustHaves: [...r.mustHaves].sort() });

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
  if (g === 'market') return ctx.say('reply', copy.findOnlyUk());
  if (g === 'quota') return ctx.say('reply', copy.findQuotaUsed());

  if (!pending) { pending = new Set(); people.set(userId, pending); }
  pending.add(key);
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
    // The week as it is NOW, not at the start of the turn: the person may have logged a spend, or a bank payment may have landed,
    // while the search ran. Read from the re-read state when the reply is composed; if it cannot be read, no leave line at all.
    let remainingWeek: Pence | null;
    try {
      remainingWeek = refresh(fresh, deps.clock.now()).day.remainingWeek;
    } catch {
      remainingWeek = null;
    }
    const text = resultText(result, request, remainingWeek, Date.now(), timeZoneFor(fresh.profile));
    // Task 23.2 (AFFILIATE_ENABLED=1 with SKIMLINKS_ID): the reply is final above; only now are its product links wrapped, for the
    // person only. Off: the reply goes exactly as before.
    if (!affiliateOn(env)) {
      await deps.send(userId, 'reply', text);
      return;
    }
    await sendWithAffiliate(fresh, text, resultLinks(result, request), { deps, userId, env });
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
): string {
  if (!result || result.status === 'error') return copy.findFailed();
  if (result.status === 'rate_limited') return copy.findQuotaUsed();
  if (result.status === 'disabled') return copy.findOff();
  if (result.status === 'unsupported_market') return copy.findOnlyUk();
  const cap = request.budgetSource !== 'unknown' && request.priceMax ? request.priceMax : null;
  const nothing = copy.findNothing({ cap: cap?.minor ?? null, inclusive: cap?.inclusive });
  if (result.status !== 'ok' && result.status !== 'partial') return nothing;
  if (result.kept) {
    const checked = keptNote(result.kept.checkedAt, nowMs, timeZone);
    return copy.findResult({ options: result.kept.options.filter((o) => o.priceMinor > 0).map(keptView), remainingWeek, checked }) ?? nothing;
  }
  const options = [...result.offers, ...result.unconfirmedDelivery]
    .filter((o) => checkedOffer(o, request))
    .map(toView);
  return copy.findResult({ options, remainingWeek }) ?? nothing;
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
async function sendWithAffiliate(state: UserState, text: string, links: string[], c: { deps: Deps; userId: string; env: Env }): Promise<void> {
  const { deps, userId, env } = c;
  const today = toLocalIsoDay(deps.clock.now(), timeZoneFor(state.profile));
  const w = wrapFindReply(text, links, { env, baseUrl: deps.baseUrl, disclosedToday: state.flags.affiliateNoteDay === today });
  if (!w.wrapped) {
    await deps.send(userId, 'reply', text);
    return;
  }
  maskInThread(userId, w.sent, w.kept);
  let sent;
  try {
    sent = await deps.send(userId, 'reply', w.sent);
  } finally {
    clearThreadMask(userId);
  }
  if (!w.disclosed || sent?.delivery?.status === 'stopped') return;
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
  if (gate(state, o.deps, o.snap.today, env, marketOf(state)) !== 'ok') return null;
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
function offerRequest(state: UserState, offer: PendingOffer): ShoppingRequestV1 | null {
  const { country, currency } = marketOf(state);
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

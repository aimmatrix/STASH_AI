// The basket question (task 10.2): when a new payment lands at a shop the person goes back to on a rhythm (engine/habits.ts) and
// that habit matters to the week, ONE question of kind 'basket' is queued:
//   "You were at Tesco again, £15.20. What did you get? A quick list or a photo of the receipt works."
// or, once two baskets at the shop share most items,
//   "Tesco again, £15.20. Same as usual (milk, bread, chicken)?"
//
// It is a QUEUED question only. Nothing here sends anything: it rides a message that is going out anyway under the existing rules
// (scheduler.ts withQuestion: one question per message, one open at a time, one queued question a day, never in quiet hours, never
// as a template), or a reply in the first chat. It never becomes its own extra message (events.ts leaves it out of the questions it
// sends on their own). It ranks after every money question (engine/questions.ts rankOf), and none is queued while any other
// question is waiting.
//
// Limits, all through the ask-once ledger (brain/knowledge.ts), key `basket:<shop key>:<visit day>`, family `basket:<shop key>`:
//  - BASKET_ASKS_PER_WEEK basket questions asked in any 7 days, for all shops together;
//  - the same shop at most every BASKET_ASK_GAP_DAYS;
//  - a shop's question ignored IGNORES_TO_STOP (2) times is never asked again (silence: the 24-hour skip in context.ts, or the
//    ledger's own 24 hours);
//  - "stop asking about Tesco" (or "about my shopping") stops it for good and closes a waiting one.
// The answer is stored on the question (engine/answers.ts answerText) for task 10.4 to price; it adds no rule and changes no figure.
//
// Gate: BASKETS_ENABLED. With it unset nothing here runs and no basket question ever exists.
import type { CurrencyCode, Intent, IsoDay, Question, Snapshot, Txn, UserState } from '../types';
import { QUESTION_OPTION_KEYS } from '../types';
import { featureOn } from '../features';
import { addDays, diffDays, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { currentCurrency, withCurrency } from '../money';
import { detectHabits, habitMatters, type Habit, type HabitMatter } from '../engine/habits';
import { obligationTxnIds } from '../engine/analyse';
import { BASKET_QUEUE_DAYS, questionId } from '../engine/questions';
import { mainShopKeyOf, shopKeyOf } from '../prices/book';
import { ASK_IGNORED_AFTER_MS, isNoAsk, recordAsk, settleAsk, shouldAsk, usualBasket } from './knowledge';
import * as copy from '../copy/basket';

type Env = Record<string, string | undefined>;

/** Basket questions asked in any 7 days, all shops together. */
export const BASKET_ASKS_PER_WEEK = 1;
/** The same shop is asked about at most every this many days. */
export const BASKET_ASK_GAP_DAYS = 14;
/** "Share most items": at least this many items in common, and more than half of each basket. */
export const BASKET_USUAL_MIN_SHARED = 2;


export function basketsOn(env: Env = process.env): boolean {
  return featureOn(env, 'BASKETS_ENABLED');
}

/** The ledger key of one visit's question ('basket:tesco:2026-11-12'). */
export function basketLedgerKey(shopKey: string, day: IsoDay): string {
  return `basket:${shopKey.toLowerCase()}:${day}`;
}

/** The ledger family of a shop's questions ('basket:tesco'): ignores and declines are counted under it. */
export function basketFamily(shopKey: string): string {
  return `basket:${shopKey.toLowerCase()}`;
}

function latestEntry(state: UserState, key: string) {
  const k = key.toLowerCase();
  const list = state.asked ?? [];
  for (let n = list.length - 1; n >= 0; n -= 1) if (list[n].key.toLowerCase() === k) return list[n];
  return undefined;
}

/**
 * Brings the ledger up to date with the basket questions themselves. The question is asked by the scheduler or the first chat and
 * answered through the router, none of which knows the ledger, so this runs before every check:
 *  - a question that was asked gets its ledger entry, stamped with the time it was asked;
 *  - answered -> 'answered'; skipped (SKIP, or 24 hours of silence) -> 'ignored';
 *  - a waiting question a "stop asking about …" now covers is closed (skipped) and, if it was asked, 'declined'.
 * Idempotent: an entry that already has an outcome is left as it is.
 */
export function syncBasketLedger(state: UserState, now: Date): void {
  for (const q of state.questions) {
    if (q.kind !== 'basket' || !q.basket) continue;
    const key = basketLedgerKey(q.basket.shopKey, q.basket.day);
    if (q.askedAt && !latestEntry(state, key)) recordAsk(state, key, 'asked', new Date(q.askedAt));
    // Silence: asked more than ASK_IGNORED_AFTER_MS ago and never answered is skipped, the same 24 hours as context.ts
    // releaseStaleQuestion (basket questions only: a money question is left to its own rules).
    if (q.status === 'asked' && q.askedAt && now.getTime() - Date.parse(q.askedAt) > ASK_IGNORED_AFTER_MS) {
      q.status = 'skipped';
      q.answeredAt = now.toISOString();
      if (state.flow?.type === 'free_text_answer' && state.flow.questionId === q.id) state.flow = undefined;
    }
    const entry = latestEntry(state, key);
    if ((q.status === 'queued' || q.status === 'asked') && isNoAsk(state, key)) {
      q.status = 'skipped';
      q.answeredAt = now.toISOString();
      if (entry && !entry.outcome) settleAsk(state, key, 'declined', now);
      continue;
    }
    if (!entry || entry.outcome) continue;
    if (q.status === 'answered') settleAsk(state, key, 'answered', now);
    else if (q.status === 'skipped') settleAsk(state, key, 'ignored', now);
  }
}

// ---- the usual basket -------------------------------------------------------------------------------------------------------------

interface ListItem { key: string; shown: string }

const LEAD_WORDS = /^(?:(?:i|we) (?:got|bought|picked up|grabbed)|got|bought|just|some|a few|a couple of|a|an|the|few|couple of|my|our)\s+/;

/** One item's matching key: lower case, no amounts, no quantities, the last word without a plural 's' ('2 pizzas' -> 'pizza'). */
function itemKey(words: string): string {
  const w = words.split(' ').filter(Boolean);
  if (w.length === 0) return '';
  const last = w[w.length - 1];
  if (last.length > 3 && last.endsWith('s') && !last.endsWith('ss')) w[w.length - 1] = last.slice(0, -1);
  return w.join(' ');
}

/**
 * The items in a typed list ("milk, bread, 2 pizzas and chicken 5.50"), each as its matching key and as the person wrote it (amounts
 * and quantities taken out). Used only to see whether two baskets at a shop share most items; it reads no amount for any figure.
 */
export function basketListItems(text: string): ListItem[] {
  const out: ListItem[] = [];
  const seen = new Set<string>();
  const parts = String(text ?? '').toLowerCase().replace(/[’‘`]/g, "'").split(/,|;|\n|&|\+|\band\b|\bplus\b/);
  for (const raw of parts) {
    let p = raw.replace(/[£₦$€]\s?\d[\d,]*(?:\.\d+)?/g, ' ').replace(/\b\d+(?:\.\d+)?\s*(?:x|p|kg|g|l|ml|pack|packs)?\b/g, ' ')
      .replace(/[^\p{L}' -]/gu, ' ').replace(/\s+/g, ' ').trim();
    for (let n = 0; n < 3 && LEAD_WORDS.test(p); n += 1) p = p.replace(LEAD_WORDS, '').trim();
    if (!p || p.length > 40) continue;
    const key = itemKey(p);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, shown: p });
  }
  return out;
}

/**
 * The person's usual items at a shop, or null: the usual basket they told Stash (knowledge), else the items the two newest baskets
 * at the shop share, when they share most of them (at least BASKET_USUAL_MIN_SHARED, and more than half of each). The baskets are
 * the shop's saved baskets (tasks 10.3 / 10.4) and the answers to earlier basket questions at the shop that no saved basket already
 * holds. A usual basket the person told Stash to forget is never worked out again from the same baskets.
 */
export function usualItems(state: UserState, shopKey: string): string[] | null {
  const said = usualBasket(state, shopKey);
  if (said && said.length > 0) return said;
  const k = shopKey.toLowerCase();
  if ((state.knowledge ?? []).some((x) => x.kind === 'usual_basket' && x.key.toLowerCase() === k && x.status === 'forgotten')) return null;
  const lists: { day: IsoDay; at: string; items: ListItem[] }[] = [];
  const held = new Set<string>();
  for (const b of state.baskets ?? []) {
    if (mainShopKeyOf(b.shopKey).toLowerCase() !== k) continue; // a Tesco Express basket is a Tesco one here (question 118)
    if (b.questionId) held.add(b.questionId);
    lists.push({ day: b.day, at: b.at, items: basketListItems(b.items.map((i) => i.name).join(', ')) });
  }
  for (const q of state.questions) {
    if (q.kind !== 'basket' || q.status !== 'answered' || !q.answerText || !q.basket || held.has(q.id)) continue;
    if (q.basket.shopKey.toLowerCase() !== k) continue;
    lists.push({ day: q.basket.day, at: q.answeredAt ?? '', items: basketListItems(q.answerText) });
  }
  const full = lists.filter((l) => l.items.length > 0).sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
  if (full.length < 2) return null;
  const [newest, before] = full;
  const keys = new Set(before.items.map((i) => i.key));
  const shared = newest.items.filter((i) => keys.has(i.key));
  if (shared.length < BASKET_USUAL_MIN_SHARED) return null;
  if (shared.length * 2 <= newest.items.length || shared.length * 2 <= before.items.length) return null;
  return shared.map((i) => i.shown);
}

// ---- queueing the question --------------------------------------------------------------------------------------------------------

export interface BasketCheck {
  habit: Habit;
  visit: Txn;
  why: HabitMatter;
}

/**
 * The person's local days on which basket questions were asked (ledger entries), newest last; `family` limits it to one shop.
 * Days, not hours: "every 14 days" and "one a week" are counted in the person's own calendar, so an evening ask and a morning ask
 * 14 days later are 14 days apart.
 */
function askDays(state: UserState, family?: string): IsoDay[] {
  const tz = timeZoneFor(state.profile);
  const prefix = family ? `${family.toLowerCase()}:` : 'basket:';
  const out: IsoDay[] = [];
  for (const e of state.asked ?? []) {
    if (!e.key.toLowerCase().startsWith(prefix)) continue;
    const t = Date.parse(e.at);
    if (Number.isFinite(t)) out.push(toLocalIsoDay(new Date(t), tz));
  }
  return out.sort();
}

/** Basket questions asked in the 7 local days up to today (today and the 6 before), all shops. */
function asksInLastWeek(state: UserState, today: IsoDay): number {
  return askDays(state).filter((d) => d <= today && diffDays(d, today) < 7).length;
}

/**
 * The visit a basket question would be about, or null. Pure apart from reading the state. FAIL-SAFE (a question): any doubt means no
 * question (a question not asked costs nothing; a figure is never touched either way).
 */
export function basketCandidate(
  state: UserState, snap: Snapshot, newTxns: readonly Txn[], now: Date, o: { categoryOverTarget?: (habit: Habit) => boolean } = {},
): BasketCheck | null {
  const today = snap.today;
  const oldest = addDays(today, -(BASKET_QUEUE_DAYS - 1));
  const visits = newTxns
    .filter((t) => t.amount < 0 && t.type === 'card' && t.date >= oldest && t.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || a.amount - b.amount || a.id.localeCompare(b.id));
  if (visits.length === 0) return null;
  const currency: CurrencyCode = state.profile.currency ?? currentCurrency();
  const habits = detectHabits({ txns: snap.analysis.txns, asOf: today, currency, obligationTxnIds: obligationTxnIds(snap.analysis) });
  if (habits.length === 0) return null;
  for (const visit of visits) {
    const key = shopKeyOf(visit);
    if (!key) continue;
    const habit = habits.find((h) => h.shopKey === key && h.txnIds.includes(visit.id));
    if (!habit) continue;
    const why = habitMatters({ habit, visit, plan: snap.plan, day: snap.day, today, categoryOverTarget: o.categoryOverTarget?.(habit) });
    if (!why) continue;
    const ledgerKey = basketLedgerKey(key, visit.date);
    if (!shouldAsk(state, ledgerKey, now, { family: basketFamily(key) })) continue;
    const last = askDays(state, basketFamily(key)).pop();
    if (last && diffDays(last, today) < BASKET_ASK_GAP_DAYS) continue;
    return { habit, visit, why };
  }
  return null;
}

/**
 * Called by events.ts afterNewTxns after new payments land (BASKETS_ENABLED only). Queues at most one basket question and returns
 * it, or null. Never sends. Not while: the person is still in sign-up, any question is queued or waiting (money questions first, one
 * open at a time), or a basket question was asked in the last 7 days (BASKET_ASKS_PER_WEEK).
 */
export function queueBasketQuestion(
  state: UserState, snap: Snapshot, newTxns: readonly Txn[], now: Date,
  o: { env?: Env; categoryOverTarget?: (habit: Habit) => boolean } = {},
): Question | null {
  if (!basketsOn(o.env)) return null;
  // NORTH_AMERICA_BANKS_ENABLED: basket prices are for UK grocers (and Nigerian shops' typed prices); nobody banking in Canada or the
  // US is asked what they bought, so no UK shop is ever searched for them.
  if (state.profile.country === 'CA' || state.profile.country === 'US' || state.profile.currency === 'CAD' || state.profile.currency === 'USD') return null;
  if (state.onboarding && state.onboarding.step !== 'done') return null;
  syncBasketLedger(state, now);
  if (state.questions.some((q) => q.status === 'queued' || q.status === 'asked')) return null;
  if (asksInLastWeek(state, snap.today) >= BASKET_ASKS_PER_WEEK) return null;
  const found = basketCandidate(state, snap, newTxns, now, o);
  if (!found) return null;
  const { habit, visit } = found;
  const currency: CurrencyCode = state.profile.currency ?? currentCurrency();
  const usual = usualItems(state, habit.shopKey);
  const amount = -visit.amount;
  const keys = QUESTION_OPTION_KEYS.basket;
  const env = o.env ?? process.env;
  const prompt = withCurrency(currency, () => (usual
    ? copy.basketSameAsUsual({ shop: habit.shop, amount, items: usual })
    : copy.basketQuestion({ shop: habit.shop, amount, photos: featureOn(env, 'MEDIA_ENABLED') })));
  const subject = basketLedgerKey(habit.shopKey, visit.date);
  const q: Question = {
    id: questionId('basket', subject),
    kind: 'basket',
    subjectId: subject,
    prompt,
    options: usual
      ? [{ key: keys[0].key, label: copy.SAME_AS_USUAL_OPTIONS[0], effect: { type: 'none' } }, { key: keys[1].key, label: copy.SAME_AS_USUAL_OPTIONS[1], effect: { type: 'none' } }]
      : [],
    allowFreeText: true,
    impactWeekly: 0,
    status: 'queued',
    basket: {
      shop: habit.shop, shopKey: habit.shopKey, day: visit.date, txnId: visit.id, amountMinor: amount, currency,
      ...(usual ? { usual } : {}),
    },
  };
  // One question per visit, ever: an id already in the list (answered, skipped or waiting) is never raised again.
  if (state.questions.some((x) => x.id === q.id)) return null;
  state.questions.push(q);
  return q;
}


// ---- a typed spend while the question waits (rework round 1, finding 3) ------------------------------------------------------------

/** How long after a basket question was asked a typed spend is checked against it (the same 24 hours after which it is skipped). */
export const BASKET_SPEND_WINDOW_MS = ASK_IGNORED_AFTER_MS;

export interface BasketSpendCheck {
  /** The waiting basket question. */
  q: Question;
  /**
   * 'answer': a list of items with prices, kept as the answer (nothing logged); 'ask': the visit's own amount, "Is that part of the
   * £15.20 at Tesco?" first and nothing logged (the bank's payment already counts it); 'log_ask': logged now, then the same question
   * (a yes takes that log back out and keeps the words as the answer). See basketSpendPlan.
   */
  how: 'answer' | 'ask' | 'log_ask';
}

/**
 * The plan for a typed spend while a basket question waits (run 7 final review, finding 1: COUNT, THEN ASK). FAIL-SAFE (money out):
 * a typed spend is counted unless it is surely the visit's own payment, which the bank already counts.
 *  - null: no spend amount in it (the words are the list, or something else: routed as usual);
 *  - 'answer': a priced list ("milk £2 and bread £1.50"), no more than the visit or naming its shop: clearly the basket, kept as the
 *    answer, nothing logged (BASKET_SPEND_ASKS lists what may be asked);
 *  - 'ask': the visit's own amount (within SAME_VISIT_TOLERANCE_MINOR, or within one whole pound or naira when it names the visit's
 *    shop: "spent 15.20 at tesco", "spent £15 at tesco"): the bank's payment already counts it, so it is NOT logged (never a double
 *    count); "Is that part of the £15.20 at Tesco?", and a no logs it;
 *  - 'log_ask': it names the visit's shop with another amount ("spent £5 at tesco"): logged now, then asked; a yes takes it out;
 *  - 'log_ask' too for any other spend no more than the visit ("spent 5 on coffee") while ASK_PART_OF_ANY_SMALLER_SPEND is on;
 *  - 'log': anything else ("spent £40 on a taxi"): logged as usual, nothing asked.
 */
export function basketSpendPlan(
  b: NonNullable<Question['basket']>, raw: string, rr: { intent: Intent; alternatives?: Intent[] },
): 'answer' | 'ask' | 'log_ask' | 'log' | null {
  const amounts = [rr.intent, ...(rr.alternatives ?? [])].flatMap((i) => (i.type === 'log_spend' ? [i.amount] : []));
  if (amounts.length === 0) return null;
  const total = Math.max(...amounts);
  const shop = namesShop(raw, b);
  if (total > b.amountMinor && !shop) return 'log';
  if (isPricedList(raw)) return 'answer';
  const diff = Math.abs(total - b.amountMinor);
  if (diff <= SAME_VISIT_TOLERANCE_MINOR || (shop && diff < WHOLE_UNIT_MINOR)) return 'ask';
  if (shop || (ASK_PART_OF_ANY_SMALLER_SPEND && total <= b.amountMinor)) return 'log_ask';
  return 'log';
}

/** The visit's own amount, give or take this (1p / 1 kobo): a typed spend this close is the bank's payment, never logged on top. */
export const SAME_VISIT_TOLERANCE_MINOR = 1;
/** One whole pound or naira: a typed spend naming the visit's shop this close ("£15" for £15.20) is the visit rounded. */
const WHOLE_UNIT_MINOR = 100;
/**
 * Run 7 final review, finding 1 (orchestrator decision, 12 Nov): "Is that part of the £15.20 at Tesco?" is asked after EVERY logged
 * spend no more than the visit ("got milk and bread for £5", "spent 5 on coffee"), within the 24 hours the basket question waits.
 * A double count left unasked is the unsafe direction; counting, then asking covers both directions at the cost of one question.
 * Off: only a spend naming the visit's shop is asked about (a part of the shopping typed without the shop's name counts twice).
 */
export const ASK_PART_OF_ANY_SMALLER_SPEND = true;

const shopWords = (s: string): string => ` ${s.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}&]+/gu, ' ').trim()} `;

/** The text names the visit's shop ("spent £15 at tesco", "sainsburys"). */
function namesShop(raw: string, b: NonNullable<Question['basket']>): boolean {
  const t = shopWords(raw);
  return [b.shop, b.shopKey].some((name) => { const w = shopWords(name).trim(); return w.length > 0 && t.includes(` ${w} `); });
}

/** "milk £2 and bread £1.50", "chicken 5.50, milk 1.20": two or more parts, each an item with its own price. */
export function isPricedList(raw: string): boolean {
  const parts = String(raw ?? '').split(/,|;|\n|&|\+|\band\b/i).map((p) => p.trim()).filter(Boolean);
  return parts.length >= 2 && parts.every((p) => /\p{L}/u.test(p) && /\d/.test(p));
}

/**
 * A typed spend while a recent basket question is waiting (the latest question Stash asked, asked within BASKET_SPEND_WINDOW_MS, no
 * flow open): basketSpendPlan says what to do. null: routed (and so logged) as usual. `rr` is the rules' reading: its log_spend
 * amount, or the largest log_spend among its alternatives (the sum of a priced list).
 */
export function basketSpendCheck(
  state: UserState, raw: string, rr: { intent: Intent; alternatives?: Intent[] }, now: Date, env: Env = process.env,
): BasketSpendCheck | null {
  if (!basketsOn(env) || state.flow) return null;
  let latest: Question | undefined;
  for (const q of state.questions) if (q.status === 'asked' && (!latest || (q.askedAt ?? '') > (latest.askedAt ?? ''))) latest = q;
  if (!latest || latest.kind !== 'basket' || !latest.basket || !latest.askedAt) return null;
  const age = now.getTime() - Date.parse(latest.askedAt);
  if (!(age >= 0 && age <= BASKET_SPEND_WINDOW_MS)) return null;
  const how = basketSpendPlan(latest.basket, raw, rr);
  if (!how || how === 'log') return null;
  return { q: latest, how };
}

/**
 * How a text that may be a spend reads against one basket question's visit (the rule basketSpendCheck uses; task 10.4 also runs it on
 * the basket question's own free-text flow, reviewer note b). null: no spend amount in it (the words are the list). 'other': more than
 * the visit AND not naming its shop ("spent £40 on a taxi"): a spend of its own, logged as usual, never kept as the list. Otherwise
 * 'answer' for a priced list, 'ask' for anything else ("Is that part of the £15.20 at Tesco?").
 * FAIL-SAFE (a user's sentence): only 'other' logs; a spend that may be the same shopping is asked about, never logged on top.
 */
export function basketSpendReading(
  b: NonNullable<Question['basket']>, raw: string, rr: { intent: Intent; alternatives?: Intent[] },
): 'answer' | 'ask' | 'other' | null {
  const amounts = [rr.intent, ...(rr.alternatives ?? [])].flatMap((i) => (i.type === 'log_spend' ? [i.amount] : []));
  if (amounts.length === 0) return null;
  const total = Math.max(...amounts);
  if (total > b.amountMinor && !namesShop(raw, b)) return 'other';
  return isPricedList(raw) ? 'answer' : 'ask';
}

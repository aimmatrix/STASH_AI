// Run 10 task 28 (CONVO_TOPIC_ENABLED=1 only; off unless the value is exactly '1'): a kept subject. The owner, 16 Nov 2026: "I say I
// want to go to Dubai, it asks me when, and it should remember I said Dubai; maybe a time frame of memory."
//
// Pure: every function here takes the text, the subject and the day or instant it needs (the router passes c.now and snap.today);
// nothing reads the clock, the store or a model. The router (brain/router.ts topicStep) decides when to call these and says the words.
//
// FAIL-SAFE (a user's sentence): nothing here logs, saves or changes money. A sentence that is not plainly about something the person
// wants or is weighing (a spend, money they hold, a bill, a goal, bank details, an amount, advice) opens nothing; a reply that is
// not plainly a time or a price fills nothing. The worst a wrong reading costs is one more question.
import type { IsoDay, IsoTime, Pence, UserState } from '../types';
import { addDays, diffDays } from '../clock';
import { moneyMentions } from '../money';
import { addMonthsTo, amountOf, isAdviceRequest, normaliseText, parseTargetDate } from './rules';
import { hasBankDetails } from './prompt';
import * as afford from '../copy/afford';

export type ConversationTopic = NonNullable<UserState['topic']>;
export type TopicWhen = NonNullable<ConversationTopic['when']>;

/**
 * TOPIC_LIVE_MS (owner question 8): for this long after the subject was last touched (a message either way about it), a bare or
 * unclear reply ("in March", "about a grand", "with my mates") belongs to it.
 */
export const TOPIC_LIVE_MS = 30 * 60 * 1000;
/**
 * TOPIC_KEEP_MS (owner question 8): after the live window and up to this long since it was last touched, the subject is picked up
 * only when the text points at it ("the Dubai trip", "can I afford it", "what about June instead"). After it, it is DELETED from the
 * state (route start and every refresh, context.ts build), not just ignored.
 */
export const TOPIC_KEEP_MS = 24 * 60 * 60 * 1000;
/** THREAD_WINDOW_MS: the messages a model is given are the ones from this long before the newest (at most THREAD_MAX_TURNS). */
export const THREAD_WINDOW_MS = 6 * 60 * 60 * 1000;
/** The most messages a model is given with the switch on (the subject's opening sentence counts as one of them). */
export const THREAD_MAX_TURNS = 8;
/** Owner question 9: once the cost is known, Stash offers once to make the subject a savings goal (the goal flow; nothing saved without yes). */
export const TOPIC_GOAL_OFFER = true;
/** A cost is spread over the weeks until it only when it is at least this many weeks away (the same bounds as router.ts weeksAway). */
export const SPREAD_MIN_WEEKS = 2;
export const SPREAD_MAX_WEEKS = 104;

type Env = Record<string, string | undefined>;

/** CONVO_TOPIC_ENABLED: off unless exactly '1'. */
export function topicOn(env: Env = process.env): boolean {
  return env.CONVO_TOPIC_ENABLED === '1';
}

const ageMs = (at: IsoTime, now: Date): number => now.getTime() - Date.parse(at);

/** Words that close the subject ("never mind", "forget it"), on normalised text. */
export const TOPIC_CLOSE = /\b(?:never ?mind|forget it|cancel|leave it|doesn'?t matter)\b/;

/** Touched within TOPIC_LIVE_MS. */
export function topicLive(t: ConversationTopic, now: Date): boolean {
  const a = ageMs(t.lastAt, now);
  return Number.isFinite(a) && a <= TOPIC_LIVE_MS;
}

/** Deletes a subject last touched more than TOPIC_KEEP_MS ago (or with no readable time). True when one went. */
export function expireTopic(state: UserState, now: Date): boolean {
  const t = state.topic;
  if (!t) return false;
  const a = ageMs(t.lastAt, now);
  if (Number.isFinite(a) && a <= TOPIC_KEEP_MS) return false;
  state.topic = undefined;
  return true;
}

/** The subject was touched just now (a reply read against it, or Stash's answer about it). */
export function touchTopic(t: ConversationTopic, now: Date): void {
  t.lastAt = now.toISOString();
}

// ---------------------------------------------------------------------------
// Opening a subject (rules only)
// ---------------------------------------------------------------------------

/** "I want to", "I'd like to", "I'm thinking of", "planning to", "should I", "can I", "is it smart to" and the like. */
const WANT = String.raw`(?:i\s+(?:really\s+)?(?:want|wanna|would\s+(?:really\s+)?like|'d\s+(?:really\s+)?like|fancy|might|may)(?:\s+to)?|id\s+like\s+to|(?:i'm\s+|im\s+|i\s+am\s+)?(?:thinking|planning|hoping)\s+(?:of|about|on|to)|should\s+i|can\s+i|could\s+i|is\s+it\s+(?:a\s+)?(?:smart|good|bad|wise|sensible|ok|okay)(?:\s+(?:move|idea))?\s+(?:for\s+(?:me|us)\s+)?to|would\s+it\s+be\s+(?:smart|wise|sensible|a\s+good\s+idea)\s+(?:for\s+(?:me|us)\s+)?to)`;
const WORDS3 = String.raw`([a-z][a-z'-]*(?:\s+[a-z][a-z'-]*){0,3})`;
/** go / fly / travel / head / visit, then a place: "go to Dubai", "going dubai", "fly out to New York". */
const TRAVEL = new RegExp(String.raw`\b${WANT}\s+(?:go|going|fly|flying|travel|travelling|traveling|head|heading|visit|visiting|get\s+away)\s+(?:(?:off|out|over|back|away)\s+)?(?:(?:to|in)\s+)?${WORDS3}`);
/** a trip, a holiday: "a trip to Dubai", "go on holiday", "book a holiday in Spain", "I'm planning a trip to Rome". */
const TRIP = new RegExp(String.raw`\b(?:${WANT}\s+(?:(?:go|going|book|booking|take|taking|do|doing|have|having|plan|planning|afford)\s+)?|(?:i'm\s+|im\s+|i\s+am\s+|we're\s+)?(?:planning|booking)\s+)(?:on\s+)?(?:a\s+|an\s+|my\s+|our\s+)?(trip|holiday|getaway|city\s+break|weekend\s+away)(?:\s+(?:to|in)\s+${WORDS3})?`);
/** a thing: "can I afford a new phone", "thinking of getting a car", "should I buy a PS5" ("can I get a coffee" is ordering, not a subject). */
const BUY = new RegExp(String.raw`\b(?:${WANT})\s+(?:afford|buy|buying|get|getting|treat\s+myself\s+to|upgrade\s+to)\s+${WORDS3}`);
const ORDERING = /\b(?:can|could)\s+i\s+get\b/;
/** a plan: "I'm planning a wedding", "planning our honeymoon". */
const PLAN = new RegExp(String.raw`\b(?:i'm\s+|im\s+|i\s+am\s+|we're\s+|were\s+)?planning\s+(?:a|an|my|our)\s+${WORDS3}`);

/** Where a place or a thing ends: a time, a reason or a filler word. */
const STOP = new Set([
  'in', 'on', 'for', 'at', 'by', 'with', 'next', 'this', 'these', 'that', 'around', 'before', 'after', 'and', 'or', 'but', 'soon',
  'sometime', 'tomorrow', 'tonight', 'today', 'later', 'again', 'now', 'please', 'pls', 'then', 'if', 'when', 'because', 'cos', 'so',
  'to', 'from', 'till', 'until', 'during', 'over', 'mid', 'early', 'late', 'end', 'week', 'weekend', 'month', 'year', 'is', 'it', 'or',
  'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'christmas', 'xmas', 'easter', 'summer', 'winter',
  'spring', 'autumn', 'would', 'will', 'do', 'you', 'think', 'right', 'too', 'as', 'well', 'still', 'though', 'lol', 'haha',
]);
/** Not a place to go ("go out", "go to the gym", "go home"): no trip opens. */
const NOT_PLACE = new Set([
  'out', 'home', 'back', 'there', 'here', 'bed', 'sleep', 'work', 'uni', 'school', 'college', 'gym', 'shops', 'shop', 'shopping', 'pub',
  'club', 'bar', 'cinema', 'doctor', 'doctors', 'dentist', 'hospital', 'church', 'mosque', 'town', 'party', 'it', 'that', 'this',
  'somewhere', 'anywhere', 'a', 'an', 'the', 'my', 'our', 'his', 'her', 'their', 'some', 'see', 'get', 'buy', 'eat', 'for', 'lunch',
  'dinner', 'breakfast', 'drinks', 'tesco', 'asda', 'aldi', 'lidl', 'sainsburys', 'nandos', 'mcdonalds',
]);
/** Not a thing to weigh up (small daily things, or not a thing at all): no purchase opens. */
const NOT_ITEM = new Set([
  'it', 'that', 'this', 'one', 'something', 'anything', 'help', 'more', 'money', 'paid', 'back', 'out', 'away', 'home', 'there',
  'rid', 'ready', 'coffee', 'lunch', 'dinner', 'breakfast', 'drink', 'drinks', 'takeaway', 'food', 'snack', 'snacks', 'pizza', 'some',
  'a', 'an', 'the', 'my', 'another', 'them', 'these', 'those', 'stuff', 'things',
]);
/**
 * A spend, money held, a bill, pay or a goal: never opens a subject (router.ts SPEND_WORDS, HELD_MONEY and OWN_LINE, plus saving words;
 * "buy" is allowed here: "should I buy a car" is weighing, not spending).
 */
const NOT_OPENING = /\b(?:spent|spend|spending|paid|pay|paying|bought|ordered|grabbed|treated|splashed|cost me|saved|savings|save|saving|balance|have|i've got|ive got|got|left|withdrew|took out|in my account|in the bank|earn|earned|salary|paid me|rent|mortgage|council tax|bills?|wages?|income|loan|debt|owe|owed|lent|goal|pot|split)\b/;

export interface Opening { kind: ConversationTopic['kind']; label: string; when?: TopicWhen }

/** The first words of `captured` up to a stop word, at most 3. */
function headWords(captured: string | undefined): string[] {
  const out: string[] = [];
  for (const w of (captured ?? '').split(/\s+/)) {
    if (!w || STOP.has(w) || out.length === 3) break;
    out.push(w);
  }
  return out;
}

/** The words as the person typed them when they used capitals ("New York", "iPhone"), else each word with a capital ('dubai' -> 'Dubai'). */
function placeName(words: string[], original: string): string {
  return words.map((w) => {
    const typed = original.match(new RegExp(`(?<![\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu'))?.[0];
    return typed && /\p{Lu}/u.test(typed) ? typed : w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ');
}

/** The thing as typed ("new phone", "PS5"), articles dropped. */
function itemName(words: string[], original: string): string {
  return words.map((w) => original.match(new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu'))?.[0] ?? w).join(' ');
}

/**
 * A sentence about something the person wants or is weighing, in the future, that is not a spend: the subject it opens, with any time
 * it says. Null for anything else (FAIL-SAFE: a sentence we are not sure of opens nothing). The router also keeps a find sentence, a
 * goal with a figure and a saved plan away from this (they are answered as themselves before it is asked).
 */
export function readOpening(raw: string, today: IsoDay): Opening | null {
  const t = normaliseText(raw);
  if (!t || NOT_OPENING.test(t) || hasBankDetails(raw) || isAdviceRequest(raw)) return null;
  // An amount in the sentence ("can I afford a £60 jacket") is answered as it always was (an afford or a "not a spend" line).
  if (moneyMentions(t).length > 0 || amountOf(t) !== null) return null;
  const when = whenAnswer(raw, today) ?? undefined;
  const withWhen = (o: Opening): Opening => (when ? { ...o, when } : o);
  const trip = t.match(TRIP);
  if (trip) {
    const words = headWords(trip[2]);
    const named = words.length > 0 && words.every((w) => !NOT_PLACE.has(w));
    return withWhen({ kind: 'trip', label: named ? `${placeName(words, raw)} trip` : trip[1].replace(/\s+/g, ' ') });
  }
  const travel = t.match(TRAVEL);
  if (travel) {
    const words = headWords(travel[1]);
    if (words.length > 0 && !NOT_PLACE.has(words[0]) && words.every((w) => !NOT_PLACE.has(w))) return withWhen({ kind: 'trip', label: `${placeName(words, raw)} trip` });
  }
  const buy = ORDERING.test(t) ? null : t.match(BUY);
  if (buy) {
    const words = headWords(buy[1]).filter((w, i) => !(i === 0 && ['a', 'an', 'the', 'some', 'my', 'another'].includes(w)));
    if (words.length > 0 && !NOT_ITEM.has(words[0]) && !NOT_ITEM.has(words[words.length - 1])) return withWhen({ kind: 'purchase', label: itemName(words, raw) });
  }
  const plan = t.match(PLAN);
  if (plan) {
    const words = headWords(plan[1]);
    if (words.length > 0 && !NOT_ITEM.has(words[0])) return withWhen({ kind: 'plan', label: itemName(words, raw) });
  }
  return null;
}

/** A new subject from an opening sentence. */
export function newTopic(o: Opening, opening: string, now: Date): ConversationTopic {
  const at = now.toISOString();
  return {
    id: `tp_${now.getTime().toString(36)}`, kind: o.kind, label: o.label, opening: opening.trim().slice(0, 300), at, lastAt: at,
    ...(o.when ? { when: o.when } : {}),
  };
}

/** Two subjects are the same one when their labels are ("I want to go to Dubai in June" while the Dubai trip is kept). */
export function sameSubject(a: ConversationTopic, o: Opening): boolean {
  return a.label.toLowerCase() === o.label.toLowerCase();
}

// ---------------------------------------------------------------------------
// Reading a reply against the subject
// ---------------------------------------------------------------------------

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = `(${MONTH_NAMES.join('|')}|sept)`;
const COUNT_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  'a couple of': 2, 'a few': 3,
};
const cap = (w: string): string => w.charAt(0).toUpperCase() + w.slice(1);

/**
 * When the subject is, from a reply or the opening sentence: "in March", "June instead", "next month", "in 3 weeks", "at Christmas",
 * "this summer" (the text only, no day), "this weekend" (no weeks: it is this week). Days are counted on calendar days (clock.ts
 * addDays / diffDays and rules.ts addMonthsTo), never in milliseconds, so a clock change cannot move them. Null when there is no time.
 */
export function whenAnswer(raw: string, today: IsoDay): TopicWhen | null {
  const t = normaliseText(raw);
  let text: string | undefined;
  let day: IsoDay | undefined;
  let weeks: number | undefined;
  let m: RegExpMatchArray | null;
  if ((m = t.match(/\bin\s+(\d{1,2}|a couple of|a few|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(days?|weeks?|months?)\b/))) {
    const n = /^\d/.test(m[1]) ? Number(m[1]) : COUNT_WORDS[m[1]];
    text = `in ${m[1]} ${m[2]}`;
    if (m[2].startsWith('day')) { day = addDays(today, n); weeks = Math.floor(n / 7); }
    else if (m[2].startsWith('week')) { day = addDays(today, n * 7); weeks = n; }
    else { day = addMonthsTo(today, n); weeks = Math.round((n * 52) / 12); }
  } else if (/\bnext month\b/.test(t)) {
    text = 'next month'; day = addMonthsTo(today, 1); weeks = 4;
  } else if (/\bnext week\b/.test(t)) {
    text = 'next week'; day = addDays(today, 7); weeks = 1;
  } else if ((m = t.match(/\b(this weekend|next weekend|this week|tomorrow|tonight|today)\b/))) {
    text = m[1]; weeks = 0;
    if (m[1] === 'tomorrow') day = addDays(today, 1);
    if (m[1] === 'today' || m[1] === 'tonight') day = today;
  } else if ((m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH}\\b|\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`)))) {
    day = parseTargetDate(m[0], today);
    text = m[0].replace(/[a-z]+/g, (w) => (MONTH_NAMES.includes(w) || w === 'sept' ? cap(w) : w));
  } else if ((m = t.match(new RegExp(`(?:\\b(in|by|around|about|for|from|early|late|mid|end of|before|after)\\s+(?:the\\s+)?)?\\b${MONTH}\\b`)))) {
    // "may" alone is a word ("I may go"): only with a lead-in word, or as the whole reply.
    if (m[2] === 'may' && !m[1] && !/^(?:in |by )?may(?: instead)?$/.test(t)) return null;
    const month = m[2] === 'sept' ? 'september' : m[2];
    day = parseTargetDate(`in ${month}`, today);
    text = `${m[1] ?? 'in'} ${cap(month)}`;
  } else if (/\bchristmas\b|\bxmas\b/.test(t)) {
    text = 'at Christmas'; day = parseTargetDate('christmas', today);
  } else if (/\bnext year\b/.test(t)) {
    text = 'next year'; day = parseTargetDate('next year', today);
  } else if ((m = t.match(/\b(?:(this|next|in the|over the|at)\s+)?(summer|spring|autumn|winter|easter|half term|new year)\b/))) {
    // A season is kept as said, with no day: rules.ts parseTargetDate does not know Easter, and "summer" is a span, not a day.
    text = `${m[1] ? `${m[1]} ` : ''}${m[2] === 'easter' ? 'Easter' : m[2]}`;
  } else {
    return null;
  }
  if (weeks === undefined && day) weeks = Math.max(0, Math.floor(diffDays(today, day) / 7));
  return { text: text ?? t, ...(day ? { day } : {}), ...(weeks !== undefined ? { weeks } : {}) };
}

/**
 * Two figures given as a range or a choice ("£800 or £1000", "800-1000", "between 800 and 1,000", "£800 or maybe £1000"): the two,
 * lower first. Null otherwise. Never added up and never picked for the person (the router asks which).
 */
export function costRange(raw: string): { low: Pence; high: Pence } | null {
  const s = normaliseText(raw)
    .replace(/\b(?:a|one) grand\b/g, '1000')
    .replace(/\b(\d+(?:\.\d+)?)\s*(?:grand|k)\b/g, (_m, n: string) => String(Math.round(Number(n) * 1000)));
  const num = String.raw`[£₦]?\s?(\d[\d,]*(?:\.\d{1,2})?)`;
  const notTime = String.raw`(?![\d,.])(?!\s*(?:days?|weeks?|months?|years?|st|nd|rd|th|am|pm)\b)`;
  const m = s.match(new RegExp(`${num}\\s*(?:-|to|or|or maybe|/)\\s*${num}${notTime}`)) ?? s.match(new RegExp(`\\bbetween\\s+${num}\\s+and\\s+${num}${notTime}`));
  if (!m) return null;
  const a = Math.round(Number(m[1].replace(/,/g, '')) * 100);
  const b = Math.round(Number(m[2].replace(/,/g, '')) * 100);
  if (!(a > 0) || !(b > 0) || a === b) return null;
  return { low: Math.min(a, b), high: Math.max(a, b) };
}

/** "can I afford it", "can I still go", "is it affordable": asks for the answer against the subject. */
export const ASKS_AFFORD = /\b(?:afford|affordable|can i (?:still )?(?:go|do it|get it|buy it|manage it)|enough for (?:it|that|the))\b/;
/** "how long would I need to save for it", "make it a goal": the goal flow with the subject as its seed. */
export const ASKS_SAVE = /\b(?:how long|how many weeks|how much a week)\b.*\bsav|\bsave (?:up )?for (?:it|that|the)\b|\bmake (?:it|that) a (?:savings )?goal\b|\bset (?:it|that) up as a goal\b/;

/**
 * The text points at the kept subject: its name ("Dubai"), "the trip", "that holiday", "it" or "that" in an afford or savings
 * question. A "what about … instead" or "and if I went …" counts only when it also gives a time or a price (`fills`), so "what about
 * last week" after a spending answer is not taken.
 */
export function pointsAt(raw: string, t: ConversationTopic, fills: boolean): boolean {
  const s = normaliseText(raw);
  const words = t.label.toLowerCase().replace(/\btrip\b/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !['new', 'the', 'and'].includes(w));
  if (words.length > 0 && words.every((w) => new RegExp(`(?<![\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').test(s))) return true;
  if (/\b(?:the|that|this|my|our)\s+(?:trip|holiday|getaway|break|plan|purchase)\b/.test(s)) return true;
  if ((ASKS_AFFORD.test(s) || ASKS_SAVE.test(s)) && /\b(?:it|that|there|this)\b/.test(s)) return true;
  return fills && /\b(?:what|how)\s+about\b|\binstead\b|\band\s+if\s+(?:i|we)\b|\bactually\b|\bmake (?:it|that)\b|\bchange (?:it|that)\b|\bi meant\b|\bsorry\b/.test(s);
}

/** What Stash's own message asked about the subject, read from its words (a model's question too): 'cost', 'when' or nothing. */
export function askedIn(text: string): 'when' | 'cost' | undefined {
  const s = text.trim();
  if (!/\?[\s"'”’)\p{Extended_Pictographic}]*$/u.test(s)) return undefined;
  if (/\b(?:cost|costs|how much|price|budget|spend)\b/i.test(s)) return 'cost';
  if (/\b(?:when|what dates?|how soon|which month|what month)\b/i.test(s)) return 'when';
  return undefined;
}

// ---------------------------------------------------------------------------
// The answer once the cost is known (deterministic: the engine's figures, copy/afford.ts words)
// ---------------------------------------------------------------------------

/** The whole weeks the cost is spread over, or undefined (no time, this week, or out of bounds). */
export function spreadWeeks(t: ConversationTopic): number | undefined {
  const w = t.when?.weeks;
  return w !== undefined && w >= SPREAD_MIN_WEEKS && w <= SPREAD_MAX_WEEKS ? w : undefined;
}

/** The per-week figure the answer says (a regular cost as a week, or the cost spread over the weeks), rounded up to a whole unit. */
export function perWeekOf(t: ConversationTopic): Pence | undefined {
  const cost = t.costMinor;
  if (cost === undefined) return undefined;
  if (t.per) {
    if (t.per === 'week') return cost;
    const exact = t.per === 'month' ? (cost * 12) / 52 : cost / 52;
    return Math.ceil(exact / 100) * 100;
  }
  const weeks = spreadWeeks(t);
  return weeks ? Math.ceil(cost / weeks / 100) * 100 : undefined;
}

export interface WeekFigures { weekBudget: Pence; remainingWeek: Pence; daysLeft: number }

/**
 * The cost answer (rules 4: no model): a regular cost against each week (affordRegular), a cost weeks away spread over them
 * (affordSpread), otherwise the afford answer for what is left this week (afford).
 */
export function costReply(t: ConversationTopic, f: WeekFigures): string {
  const amount = t.costMinor ?? 0;
  const perWeek = perWeekOf(t);
  if (t.per && perWeek !== undefined) return afford.affordRegular({ amount, per: t.per, weekly: perWeek, weekBudget: f.weekBudget });
  const weeks = spreadWeeks(t);
  if (weeks && perWeek !== undefined) return afford.affordSpread({ amount, label: t.label, weeks, perWeek, weekBudget: f.weekBudget });
  return afford.afford({ amount, label: t.label, remainingWeek: f.remainingWeek, daysLeft: f.daysLeft });
}

/** Production readiness (R4-3): costReply answers from what is left this week (not a regular cost, not one spread over weeks). */
export function costUsesWeekLeft(t: ConversationTopic): boolean {
  const perWeek = perWeekOf(t);
  if (t.per && perWeek !== undefined) return false;
  return !(spreadWeeks(t) && perWeek !== undefined);
}

/** "save £500 for it", "a goal towards that": the goal's name is a thing said just before. */
const FOR_IT = /\b(?:for|towards?)\s+(?:it|that|this|that one|this one)\b/;

/**
 * Run 10 live retest (C10): "I want to buy a new phone" is answered as a find (it opens no subject), so "save £500 for it by March"
 * asked "What's it for?". The name for a goal that says "for it": the live subject's label, else the newest of the person's own
 * messages within TOPIC_LIVE_MS before this one that opens a subject ("I want to buy a new phone" -> "New phone"). Rules only; the
 * text before must be the person's own (never a model's words). FAIL-SAFE: unsure, undefined, and the goal flow asks the name as before.
 */
export function goalNameFromBefore(state: UserState, raw: string, now: Date, today: IsoDay): string | undefined {
  if (!FOR_IT.test(normaliseText(raw))) return undefined;
  const cap = (l: string): string => l.charAt(0).toUpperCase() + l.slice(1);
  // The NEWEST thing named wins (live check, 16 Nov: a Paris trip still live from 29 min before named "save £500 for it" after "I want
  // to buy a new phone"). A kept subject was opened by one of these messages, so the newest opening sentence is it or something newer.
  const mine = raw.trim();
  for (let i = state.inbox.length - 1; i >= 0; i--) {
    const m = state.inbox[i];
    const a = ageMs(m.at, now);
    if (!Number.isFinite(a) || a > TOPIC_LIVE_MS) break;
    if (m.text.trim() === mine && a <= 5_000) continue; // this message itself
    // Open item A6: an opening a later "never mind" / "forget it" / "forget the Rome trip" closed names nothing (the goal asks its name).
    const t = normaliseText(m.text);
    if (TOPIC_CLOSE.test(t) || /\b(?:forget|scrap|drop)\b/.test(t)) return undefined;
    const o = readOpening(m.text, today);
    if (o) return cap(o.label);
  }
  return state.topic && topicLive(state.topic, now) ? cap(state.topic.label) : undefined;
}

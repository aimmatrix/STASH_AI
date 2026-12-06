// NOTICING_ENABLED=1 only (owner, 5 Dec 2026: "have the users explain what they want to do… habits they want to start or break"):
// a habit the person tells Stash they want to change, in their own words.
//
//   "I want fewer takeaways", "help me cut down on coffee", "I want to eat out less"   -> an aim (less)
//   "I want to stop getting takeaways", "no more Uber"                                -> an aim (stop)
//   "one takeaway a week", "limit coffee to £10 a week", "max £20 a week on takeaways" -> an aim with a weekly limit
//   "I want to eat out once a week"                                                     -> the same
//   "limit coffee to 10 a week"                                                        -> £10 or 10 times is ASKED, never guessed
//   "I want to spend less at Amazon", "no more Greggs"                                 -> an aim for one shop they pay at
//   "I want to cook at home more", "I want to start bringing lunch"                    -> proposed as less of something, and ASKED
//   "I want to spend less", "help me be better with money"                            -> which spending is ASKED, never guessed
//   "my aims", "how am I doing with takeaways"                                         -> how each is going
//   "drop takeaways"                                                                    -> the aim is removed
//   "stop telling me about coffee", "tell me about coffee again"                       -> a subject Stash no longer brings up
//   "2 no-spend days a week", "I want a no spend day each week"                        -> days with no card payment, counted each week
//   "I want more no-spend days"                                                        -> how many a week is ASKED, never guessed
//
// Rules only: every shape covers the whole text, and the subject is one of a fixed list or a shop the person already pays at, so
// nothing a person types is stored (only the kind or the shop, less or none, a limit and the day) and nothing reaches a model.
// Saving for something is a goal, read elsewhere: no shape here has the word "save". An aim is only ever COUNTED and SAID: it never
// changes the week, the day or what is set aside.
import type { Analysis, IsoDay, Pence, UserState } from '../types';
import { addDays, diffDays } from '../clock';
import { shopKeyOf, shopLabel } from '../prices/book';
import { NOTICE_TOPICS, firstDayOf, shopSpent, shopsPaid, spendDays, topicSpent, type NoticeTopic } from './noticing';
import { normaliseText } from './rules';

/** The most aims at once. */
export const AIMS_MAX = 3;
/** What an aim is set against: this many days before the day it was said. */
export const AIM_BASELINE_DAYS = 56;
/** A shop can be aimed at only when they paid there in this many days (so a name Stash cannot see in their money is never counted). */
export const AIM_SHOP_SEEN_DAYS = 120;
/** The most times a week a limit can be. */
export const AIM_TIMES_MAX = 21;
/** A bare number up to this is a count ("limit takeaways to 2 a week"); a bigger one with no £ could be either, so it is asked. */
export const AIM_BARE_COUNT_MAX = 7;

/** An aim's `topic` for no-spend days: `target.times` is then how many a week they are after (at LEAST that many, where a limit is at most). */
export const NO_SPEND = 'no_spend';
/** How far back the usual number of no-spend days is read, and the least of it that must be there to say a usual number at all. */
export const NO_SPEND_BASELINE_DAYS = 56;
export const NO_SPEND_MIN_DAYS = 14;

export interface AimTarget { times?: number; amount?: Pence }
/**
 * `topic`: a kind of spending, 'shop:<key>' (then `shop` is its name), or NO_SPEND. For NO_SPEND `usualTimes` is how many no-spend
 * days a week they were having before (-1: too little of their bank had been read to say) and `usualWeek` is 0.
 */
export interface Aim { topic: string; shop?: string; mode: 'less' | 'stop'; since: IsoDay; usualWeek: Pence; usualTimes: number; target?: AimTarget }

const SUBJECTS: [NoticeTopic, RegExp][] = [
  ['takeaway', /^(?:takeaways?|take aways?|take-aways?|takeaway food|takeaway orders?|deliveroo|uber ?eats|just ?eat|ordering in|order in|ordering food|food deliver(?:y|ies)|delivery food|order(?:ing)? takeaways?|get(?:ting)? takeaways?)$/],
  ['meal_out', /^(?:eating out|eat out|dining out|dine out|restaurants?|meals? out|going out to eat|go out to eat|going out for (?:food|dinner|meals|lunch))$/],
  ['coffee', /^(?:coffees?|coffees? out|coffee shops?|costa|starbucks|pret|buy(?:ing)? coffees?|lattes?|flat whites?)$/],
  ['taxis', /^(?:taxis?|ubers?|cabs?|bolts?|tak(?:e|ing) (?:taxis|ubers|cabs)|uber rides?)$/],
  ['shopping', /^(?:shopping|online shopping|shop|shop online|clothes|clothes shopping|buying clothes|impulse buys?|impulse buying|impulse shopping|buying stuff|buying things)$/],
  ['entertainment', /^(?:entertainment|nights? out|cinema|the cinema|cinema trips?|gaming|games|video games)$/],
  ['groceries', /^(?:groceries|food shopping|the food shop|food shop|supermarkets?|supermarket shops?)$/],
];

const strip = (words: string): string =>
  words.trim().replace(/^(?:on |at |from |in |getting |buying |having |ordering |going to |spending on |spending at |paying for |going for |so many |so much |all the |all these |the |my |these |those )+/, '').trim();

/** The kind of spending these words name, or null: the whole of them, from the fixed list. */
export function topicNamed(words: string): NoticeTopic | null {
  const w = strip(words);
  return SUBJECTS.find(([, re]) => re.test(w))?.[0] ?? null;
}

/** A subject Stash can be told not to bring up, from the fixed list: a kind of spending, or one of the notices by its kind. */
export function muteSubject(words: string): string | null {
  const w = strip(words).replace(/^(?:your |any )/, '');
  const topic = topicNamed(w);
  if (topic) return topic;
  if (/^(?:bank )?(?:fees|charges|fees and interest|interest|overdraft fees?)$/.test(w)) return 'charges';
  if (/^(?:payday|pay day|week after payday|the week after payday)$/.test(w)) return 'after_pay';
  if (/^(?:big(?:gest)? (?:spending )?days?|weekends?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)$/.test(w)) return 'big_day';
  if (/^(?:price rises?|prices? going up|subscriptions? going up)$/.test(w)) return 'price_up';
  return null;
}

const PRE = String.raw`(?:(?:hey|hi|ok|okay|so|and|stash|please|pls) )*`;
const WANT = String.raw`${PRE}(?:(?:i|we) ?(?:really |do |just |only )?(?:want|wanna|need|would like|'d like|d like|have|ought|should|am trying|'m trying|m trying|am going|'m going|m going|'m gonna|m gonna)(?: to)? |help me (?:to )?|can (?:you|u) help me (?:to )?|trying to |my (?:goal|aim) is (?:to )?)?(?:try (?:to|and) )?`;
/** A wish said as one: "I have one takeaway a week" is a fact about them, never a limit. */
const INTENT = String.raw`(?:(?:i|we) ?(?:really |do |just |only )?(?:want(?: to)?|wanna|need(?: to)?|would like(?: to)?|'d like(?: to)?|d like(?: to)?|have to|ought to|should|am trying to|'m trying to|m trying to|am going to|'m going to|m going to|'m gonna|m gonna) |help me (?:to )?|can (?:you|u) help me (?:to )?|trying to |my (?:goal|aim) is (?:to )?|let'?s (?:do |say |try )?)`;
const STOP = String.raw`(?:stop|quit|give up|cut out|kick|break|no more)`;
const LESS = String.raw`(?:cut down on|cut back on|cut down|cut back|cut|reduce|spend less(?: money)?(?: on| at)?|stop spending (?:so much|too much)(?: money)? (?:on|at)|not spend so much (?:on|at)|do less|have (?:fewer|less)|get (?:fewer|less)|order (?:fewer|less)|buy (?:fewer|less)|go easy on|ease up on|ease off(?: on)?|fewer|less)`;
const TAIL = String.raw`(?: habit| habits)?(?: so much| as much| so often| altogether| completely| for good| please| pls)*`;
const SET_STOP = new RegExp(`^${WANT}(${STOP}) (.+?)${TAIL}$`);
const SET_LESS = new RegExp(`^${WANT}(${LESS}) (.+?)${TAIL}$`);
/** "I want to eat out less", "I want to shop less often". */
const SET_LESS_AFTER = new RegExp(`^${WANT}(.+?) (?:less|less often|a bit less|a lot less|not so much|not as much)$`);
/** A wish to change with nothing named: asked about, never guessed. */
const WHICH = new RegExp(`^${WANT}(?:(?:${LESS}|${STOP}) (?:a |my |this |that |the |some |these )?(?:bad |money |spending )?(?:habits?|spending|spending habits?|impulse spending)`
  + String.raw`|(?:start|build|make|get into) (?:a |some )?(?:new |good |better |healthy )*(?:money |spending )?habits?`
  + String.raw`|be (?:better|more careful|more responsible|smarter|good|more sensible) with (?:my )?money|get better with (?:my )?money`
  + String.raw`|sort (?:out )?my (?:spending|money|finances)(?: out)?|change (?:a |my |some )?(?:spending |money )?habits?|spend less(?: money)?)${TAIL}$`);

// ---- a weekly limit ---------------------------------------------------------------------------------------------------------------------
const WORD_NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const NUM_WORD = String.raw`(a|an|one|two|three|four|five|six|seven)`;
const MAX = String.raw`(?:only |just |max |maximum |at most |no more than |up to |a maximum of |a max of )?`;
const WEEK = String.raw`(?:a|per|each|every) week`;
const DIGITS = String.raw`(?:\d{1,3}(?:,\d{3})+|\d{1,7})(?:\.\d{1,2})?`;
const SIGNED = String.raw`(?:[£$₦](${DIGITS})|(${DIGITS}) ?(?:pounds|quid|naira|dollars))`;
const BARE_NUM = String.raw`(${DIGITS})`;
/** "one takeaway a week", "I want to have only 2 coffees a week". (1 a word number, 2 a bare number, 3 what) */
const LIMIT_TIMES = new RegExp(`^${PRE}(?:${INTENT})?(?:(?:have|get|buy|order|do|allow myself|stick to) )?${MAX}(?:${NUM_WORD}|(\\d{1,2})) (.+?) ${WEEK}$`);
/** "limit takeaways to one a week", "keep coffee under £10 a week". (1 what, 2|3 an amount with its sign, 4 a word number, 5 a bare number, 6 "times") */
const LIMIT_TO = new RegExp(`^${PRE}(?:${INTENT})?(?:limit|keep|cap|hold) (?:my |the )?(.+?) (?:to|at|under|below|down to) ${MAX}(?:${SIGNED}|${NUM_WORD}|${BARE_NUM})( times?)? ${WEEK}$`);
/** "max £20 a week on takeaways", "I want to spend no more than 15 a week on coffee". (1|2 signed, 3 bare, 4 what) */
const LIMIT_AMOUNT = new RegExp(`^${PRE}(?:${INTENT})?(?:spend )?(?:under |less than )?${MAX}(?:${SIGNED}|${BARE_NUM}) ${WEEK} (?:on|for|at) (.+)$`);

/** "I want to eat out once a week", "takeaways twice a week at most". (1 what, 2 once or twice, 3 a word number, 4 a bare number) */
const LIMIT_ONCE = new RegExp(`^${PRE}(?:${INTENT})?(?:only |just )?(.+?) ${MAX}(?:(once|twice)|(?:${NUM_WORD}|(\\d{1,2})) times?) ${WEEK}(?: at most| max| tops)?$`);
const DOING = /^(?:get|have|order|buy|take|do|grab|go to|go for|go) (?:a |an )?/;

const countOf = (n: number): number | null => (Number.isInteger(n) && n >= 1 && n <= AIM_TIMES_MAX ? n : null);
const amountOf = (w: string): Pence | null => {
  const n = Math.round(Number(w.replace(/,/g, '')) * 100);
  return Number.isFinite(n) && n > 0 ? n : null;
};

// ---- a habit to START that shows up as less of something -----------------------------------------------------------------------------
const START = String.raw`(?:start|begin|get into|get better at|try) `;
const LEAD = `${PRE}(?:${INTENT}(?:${START})?|${START})`;
const PROPOSALS: [NoticeTopic, RegExp][] = [
  ['takeaway', new RegExp(`^${LEAD}(?:cook(?:ing)?(?: more| at home| my own (?:food|meals|dinners?)| for myself)+|mak(?:e|ing) (?:my own )?(?:food|meals|dinners?) at home(?: more)?|eat(?:ing)? (?:at home|in)(?: more)?)$`)],
  ['meal_out', new RegExp(`^${LEAD}(?:bring(?:ing)?|mak(?:e|ing)|pack(?:ing)?|tak(?:e|ing)) (?:my own |a |my )?(?:packed )?lunch(?:es)?(?: to work| in| from home| at home)?(?: more)?$`)],
  ['coffee', new RegExp(`^${LEAD}(?:mak(?:e|ing) (?:my (?:own )?)?coffee at home|bring(?:ing)? my own coffee)(?: more)?$`)],
];

const LIST = /^(?:(?:show|tell) me |what are |what're |what's |whats |how are |how's |hows |see |list )?(?:my|the) (?:aims?|habit goals?|habits? (?:i'?m|i am) (?:changing|breaking|working on))(?: going| doing| looking| so far)*$/;
const PROGRESS = /^how (?:am i|are we|is it) (?:doing|getting on|going)(?: so far)? (?:on|with|at) (?:my |the )?(.+?)(?: aim| goal| habit)?$/;
// ("forget the night out" is a note being forgotten, "cancel deliveroo" a subscription: those verbs need the word "aim", "goal" or "habit".)
// (A shop's aim is not dropped by "cancel my holiday goal": that is a goal being cancelled, so a shop needs the word "aim" or "habit".)
const DROP = /^(?:(?:drop|stop tracking|stop watching|stop counting)(?: the| my)? (.+?)(?: aim| goal| one| habit)?|(?:forget|remove|cancel|delete)(?: the| my)? (.+?) (aim|goal|habit))$/;
const MUTE = /^(?:please )?(?:stop (?:telling|texting|messaging|reminding) me about|don'?t (?:tell|text|message|remind) me about|stop mentioning|don'?t mention|i don'?t (?:want|need) to (?:hear|know) about|no more (?:texts|messages) about|stop going on about) (.+?)(?: any ?more| again| please| pls)*$/;
const UNMUTE = /^(?:you can |please )?(?:tell|text|message) me about (.+?) again$|^start (?:telling|texting) me about (.+?)(?: again)?$/;
// ---- no-spend days ------------------------------------------------------------------------------------------------------------------
const NS = String.raw`(?:no[- ]?spend(?:ing)?|spend[- ]free|zero[- ]spend) days?`;
const NS_DO = String.raw`(?:(?:have|do|get|manage|aim for|try for|try|go for|start|start doing|start having) )?`;
/** "2 no-spend days a week", "I want a no spend day each week", "at least three no spending days a week". (1 a word number, 2 a digit) */
const NS_SET = new RegExp(`^${PRE}(?:${INTENT})?${NS_DO}(?:at least |a minimum of |min |minimum )?(?:${NUM_WORD}|(\\d)) ${NS} ${WEEK}$`);
/** "I want more no-spend days", "help me do no spend days": how many is asked. */
const NS_ASK = new RegExp(`^${PRE}${INTENT}${NS_DO}(?:more |some |a few |regular )?${NS}$`);
const NS_ONLY = new RegExp(`^${NS}$`);
/** The answer to "How many no-spend days a week?": a number by itself ("2", "two", "2 a week", "two days"). */
const NS_ANSWER = new RegExp(`^(?:(one|two|three|four|five|six|seven)|(\\d))(?: days?)?(?: ${WEEK})?(?: please| pls)?$`);
const noSpendDaysOf = (word: string | undefined, digit: string | undefined): number | null => {
  const n = word !== undefined ? WORD_NUM[word] : Number(digit);
  return Number.isInteger(n) && n >= 1 && n <= 7 ? n : null;
};

/** A kind of spending or a shop named by itself: the answer to "Which spending would you like to change?". */
const BARE = /^(?:(?:the|my) )?(.+?)(?: one| please| pls)*$/;

export type AimRead =
  /** `topic` when the words name a kind of spending; otherwise `words` may name a shop they pay at (brain/noticingTurn.ts looks). */
  | { kind: 'set'; topic?: NoticeTopic; words: string; mode: 'less' | 'stop'; target?: AimTarget }
  /** A limit whose number could be money or a count ("limit coffee to 10 a week"): asked. */
  | { kind: 'unclear'; topic?: NoticeTopic; words: string; n: number }
  | { kind: 'which'; mode: 'less' | 'stop' }
  | { kind: 'propose'; topic: NoticeTopic }
  | { kind: 'list' }
  | { kind: 'progress'; topic?: NoticeTopic; words: string }
  | { kind: 'drop'; topic?: NoticeTopic; words: string }
  /** `subject` when the words name one of the fixed list; otherwise `words` may name a shop. */
  | { kind: 'mute'; subject?: string; words: string; on: boolean }
  /** No-spend days: `days` a week, or (absent) they did not say how many, so it is asked. */
  | { kind: 'no_spend'; days?: number }
  /** How the no-spend days are going, or dropping them. */
  | { kind: 'no_spend_progress' } | { kind: 'no_spend_drop' };

/** Words that may name a shop: short, and something a shop key can be made from (never a person's name, prices/book.ts). */
const mayBeShop = (words: string): boolean => { const w = strip(words); return w.length >= 2 && w.split(' ').length <= 4 && shopKeyOf(w) !== null; };
/**
 * What the words name: a kind of spending from the fixed list, or (only where `shopOk`) words that may be a shop's name.
 * FAIL-SAFE: a shop is only looked for where the text is plainly about a place to spend ("less AT Amazon", "stop going to Greggs",
 * "no more Greggs", "limit Greggs to £10 a week"). A bare "stop X" or "less X" never is: "stop" is how a person stops Stash, and
 * "less chat" is how they ask for shorter replies.
 */
const named = (words: string, shopOk: boolean): { topic?: NoticeTopic; words: string } | null => {
  const topic = topicNamed(words);
  return topic ? { topic, words: strip(words) } : shopOk && mayBeShop(words) ? { words: strip(words) } : null;
};
const setOf = (words: string, mode: 'less' | 'stop', shopOk: boolean, target?: AimTarget): AimRead | null => {
  const what = named(words, shopOk);
  if (!what) return null;
  return { kind: 'set', ...what, mode: what.topic === 'groceries' || target ? 'less' : mode, ...(target ? { target } : {}) };
};
const unclearOf = (words: string, n: number): AimRead | null => { const what = named(words, true); return what ? { kind: 'unclear', ...what, n } : null; };
/** The words start with going somewhere or buying from somewhere. */
const AT_A_PLACE = /^(?:going to|go to|shopping at|shop at|buying from|buy from|buying at|buy at|ordering from|order from|spending at|spend at|eating at|eat at) /;

/** A weekly limit in this text, or null. A number that could be pounds or a count is not guessed. */
function readLimit(t: string): AimRead | null {
  const to = LIMIT_TO.exec(t);
  if (to) {
    const signed = to[2] ?? to[3];
    if (signed !== undefined) { const amount = amountOf(signed); return amount ? setOf(to[1], 'less', true, { amount }) : null; }
    if (to[4] !== undefined) return setOf(to[1], 'less', true, { times: WORD_NUM[to[4]] });
    const n = Number(to[5].replace(/,/g, ''));
    if (!Number.isInteger(n) || n < 1) return null;
    // ("10 times a week" is a count; a bare "10 a week" could be £10.)
    if (to[6] !== undefined) { const times = countOf(n); return times ? setOf(to[1], 'less', true, { times }) : null; }
    return n <= AIM_BARE_COUNT_MAX ? setOf(to[1], 'less', true, { times: n }) : unclearOf(to[1], n);
  }
  const am = LIMIT_AMOUNT.exec(t);
  if (am) {
    const signed = am[1] ?? am[2];
    if (signed !== undefined) { const amount = amountOf(signed); return amount ? setOf(am[4], 'less', true, { amount }) : null; }
    const n = Number(am[3].replace(/,/g, ''));
    if (!(n > 0)) return null;
    // ("5 a week on coffee" could be five coffees: asked.)
    if (Number.isInteger(n) && n <= AIM_BARE_COUNT_MAX) return unclearOf(am[4], n);
    const amount = amountOf(am[3]);
    return amount ? setOf(am[4], 'less', true, { amount }) : null;
  }
  const on = LIMIT_ONCE.exec(t);
  if (on) {
    const n = countOf(on[2] !== undefined ? (on[2] === 'once' ? 1 : 2) : on[3] !== undefined ? WORD_NUM[on[3]] : Number(on[4]));
    if (!n) return null;
    // ("go to Costa once a week": the kind of spending under the doing word is tried before the words are taken as a shop's name.)
    const bare = on[1].replace(DOING, '');
    // (A shop only when the words go somewhere: "go to Greggs once a week", never "remind me once a week".)
    return setOf(topicNamed(on[1]) || !topicNamed(bare) ? on[1] : bare, 'less', AT_A_PLACE.test(on[1]), { times: n }) ?? setOf(bare, 'less', AT_A_PLACE.test(on[1]), { times: n });
  }
  const ti = LIMIT_TIMES.exec(t);
  if (ti) {
    const n = countOf(ti[1] !== undefined ? WORD_NUM[ti[1]] : Number(ti[2]));
    return n ? setOf(ti[3], 'less', true, { times: n }) : null;
  }
  return null;
}

/**
 * What this text says about an aim, or null. `raw` as the person typed it. `asked`: "Which spending would you like to change?" is
 * open, so a kind of spending or a shop named by itself is the answer.
 */
export function readAim(raw: string, asked?: { mode: 'less' | 'stop'; topic?: string }): AimRead | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?.!]+$/g, '').trim();
  if (!t || t.length > 90 || /\bsav(?:e|ing|ings)\b/.test(t)) return null;
  if (LIST.test(t)) return { kind: 'list' };
  // No-spend days, before every other shape ("2 no spend days a week" is not a limit on a shop called No Spend Days).
  const ns = NS_SET.exec(t);
  if (ns) { const days = noSpendDaysOf(ns[1], ns[2]); return days ? { kind: 'no_spend', days } : null; }
  if (NS_ASK.test(t)) return { kind: 'no_spend' };
  if (asked?.topic === NO_SPEND) {
    const a = NS_ANSWER.exec(t);
    if (a) { const days = noSpendDaysOf(a[1], a[2]); if (days) return { kind: 'no_spend', days }; }
  }
  const p = PROGRESS.exec(t);
  if (p) {
    if (/^aims?$/.test(p[1])) return { kind: 'list' };
    if (NS_ONLY.test(strip(p[1]))) return { kind: 'no_spend_progress' };
    const what = named(p[1], true);
    return what ? { kind: 'progress', ...what } : null;
  }
  const mute = MUTE.exec(t);
  if (mute) {
    const subject = muteSubject(mute[1]);
    return subject ? { kind: 'mute', subject, words: strip(mute[1]), on: true } : mayBeShop(mute[1]) ? { kind: 'mute', words: strip(mute[1]), on: true } : null;
  }
  const unmute = UNMUTE.exec(t);
  if (unmute) {
    const words = unmute[1] ?? unmute[2];
    const subject = muteSubject(words);
    return subject ? { kind: 'mute', subject, words: strip(words), on: false } : mayBeShop(words) ? { kind: 'mute', words: strip(words), on: false } : null;
  }
  const d = DROP.exec(t);
  if (d) {
    if (NS_ONLY.test(strip(d[1] ?? d[2]))) return { kind: 'no_spend_drop' };
    const what = named(d[1] ?? d[2], d[3] !== 'goal'); if (what) return { kind: 'drop', ...what };
  }
  for (const [topic, re] of PROPOSALS) if (re.test(t)) return { kind: 'propose', topic };
  // A weekly limit, before the plain shapes ("no more than one takeaway a week" is not "no more takeaways").
  const limit = readLimit(t);
  if (limit) return limit;
  // Nothing named, before the plain shapes ("spend less money" names no shop).
  if (WHICH.test(t)) return { kind: 'which', mode: new RegExp(`^${WANT}${STOP} `).test(t) ? 'stop' : 'less' };
  const stop = SET_STOP.exec(t);
  if (stop) {
    // ("no more Greggs", "quit Amazon", "stop going to Greggs"; never a bare "stop X".)
    const r = setOf(stop[2], 'stop', /^(?:no more|quit|give up|cut out)$/.test(stop[1]) || AT_A_PLACE.test(stop[2]));
    if (r) return r;
  }
  const less = SET_LESS.exec(t);
  if (less) {
    // ("spend less at Amazon", "cut down on Greggs"; never a bare "less X".)
    const r = setOf(less[2], 'less', / (?:on|at)$/.test(less[1]) || AT_A_PLACE.test(less[2]));
    if (r) return r;
  }
  const after = SET_LESS_AFTER.exec(t);
  if (after) { const r = setOf(after[1], 'less', AT_A_PLACE.test(after[1])); if (r) return r; }
  if (asked && asked.topic !== NO_SPEND) {
    const b = BARE.exec(t);
    if (b) { const r = setOf(b[1], asked.mode, true); if (r) return r; }
  }
  return null;
}

const isTopic = (s: string): s is NoticeTopic => (NOTICE_TOPICS as readonly string[]).includes(s);

/** The aims they have set (a stored one this build cannot read is left out). */
export function aimsOf(state: UserState): Aim[] {
  return (state.flags.noticedAims ?? []).filter((a) => isTopic(a.topic) || (a.topic.startsWith('shop:') && !!a.shop) || (a.topic === NO_SPEND && !!a.target?.times));
}

function spentOn(a: Analysis, subject: string, from: IsoDay, to: IsoDay): { total: Pence; times: number } {
  return isTopic(subject) ? topicSpent(a, subject, from, to) : shopSpent(a, subject.slice('shop:'.length), from, to);
}

/**
 * The shop these words name, when the person paid there in the last AIM_SHOP_SEEN_DAYS: its subject ('shop:<key>') and its name. The
 * words may be the start of the bank's own name for it ("amazon" for 'AMAZON.CO.UK'); with several such shops it is the one paid at
 * most. Null for anything else: a shop Stash cannot see in their everyday payments is never counted (and "stop Netflix", a
 * subscription, is left to what reads it).
 */
export function shopAimed(a: Analysis, words: string, today: IsoDay): { topic: string; shop: string } | null {
  const key = shopKeyOf(words);
  if (!key) return null;
  const said = key.split(/[^A-Z0-9]+/).filter(Boolean);
  if (said.length === 0) return null;
  const starts = (paid: string): boolean => { const parts = paid.split(/[^A-Z0-9]+/).filter(Boolean); return said.every((w, i) => parts[i] === w); };
  const paid = [...shopsPaid(a, addDays(today, -AIM_SHOP_SEEN_DAYS), addDays(today, -1)).entries()]
    .filter(([k]) => k === key || starts(k)).sort((x, y) => Number(y[0] === key) - Number(x[0] === key) || y[1] - x[1] || x[0].localeCompare(y[0]))[0];
  return paid ? { topic: `shop:${paid[0]}`, shop: shopLabel(paid[0]) } : null;
}

/** Do these words name the shop of a stored subject ('shop:<key>')? The key itself, or the start of it ("amazon" for 'AMAZON.CO.UK'). */
export function sameShop(words: string, subject: string): boolean {
  const key = shopKeyOf(words);
  if (!key || !subject.startsWith('shop:')) return false;
  const stored = subject.slice('shop:'.length);
  const said = key.split(/[^A-Z0-9]+/).filter(Boolean);
  const parts = stored.split(/[^A-Z0-9]+/).filter(Boolean);
  return stored === key || (said.length > 0 && said.every((w, i) => parts[i] === w));
}

/**
 * How many of the days from `from` to `to` (both counted) had no everyday card payment. A day before the first payment Stash knows of
 * is not one (nothing was being read then): `days` is how many days were looked at.
 */
export function noSpendDays(a: Analysis, from: IsoDay, to: IsoDay): { count: number; days: number } {
  const first = firstDayOf(a);
  if (!first) return { count: 0, days: 0 };
  const start = first > from ? first : from;
  const days = diffDays(start, to) + 1;
  if (days <= 0) return { count: 0, days: 0 };
  return { count: days - spendDays(a, start, to).size, days };
}

/** A new no-spend aim as of `today`, with how many no-spend days a week they were having before (-1 when too little is known). */
export function newNoSpendAim(a: Analysis, days: number, today: IsoDay): Aim {
  const before = noSpendDays(a, addDays(today, -NO_SPEND_BASELINE_DAYS), addDays(today, -1));
  const usual = before.days >= NO_SPEND_MIN_DAYS ? Math.floor(before.count / (before.days / 7)) : -1;
  return { topic: NO_SPEND, mode: 'less', since: today, usualWeek: 0, usualTimes: usual, target: { times: days } };
}

/** A new aim as of `today`: set against what that spending came to a week over the AIM_BASELINE_DAYS before. */
export function newAim(a: Analysis, subject: { topic: string; shop?: string }, mode: 'less' | 'stop', today: IsoDay, target?: AimTarget): Aim {
  const before = spentOn(a, subject.topic, addDays(today, -AIM_BASELINE_DAYS), addDays(today, -1));
  return {
    topic: subject.topic, ...(subject.shop ? { shop: subject.shop } : {}), mode, since: today,
    usualWeek: Math.floor(before.total / (AIM_BASELINE_DAYS / 7) / 100) * 100, usualTimes: before.times, ...(target ? { target } : {}),
  };
}

/** How an aim stands as of `today`: the days since it was set (7 at most, never today's own) with what went on it in them. */
export function aimNow(a: Analysis, aim: Aim, today: IsoDay): { days: number; total: Pence; times: number } {
  const days = Math.max(0, Math.min(7, diffDays(aim.since, today)));
  if (days === 0) return { days, total: 0, times: 0 };
  // (No-spend days: `times` is how many of those days had no card payment.)
  if (aim.topic === NO_SPEND) return { days, total: 0, times: noSpendDays(a, addDays(today, -days), addDays(today, -1)).count };
  return { days, ...spentOn(a, aim.topic, addDays(today, -days), addDays(today, -1)) };
}

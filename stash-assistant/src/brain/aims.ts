// NOTICING_ENABLED=1 only (owner, 5 Dec 2026: "have the users explain what they want to do… habits they want to start or break"):
// a habit the person tells Stash they want to change, in their own words.
//
//   "I want fewer takeaways", "help me cut down on coffee", "I want to eat out less"   -> an aim (less)
//   "I want to stop getting takeaways", "no more Uber"                                -> an aim (stop)
//   "I want to spend less", "help me be better with money"                            -> which spending is ASKED, never guessed
//   "my aims", "how am I doing with takeaways"                                         -> how each is going
//   "drop takeaways"                                                                    -> the aim is removed
//
// Rules only: every shape covers the whole text and the kind of spending is one of a fixed list, so nothing a person types is stored
// (only the kind, less or none, and the day) and nothing reaches a model. Saving for something is a goal, read elsewhere: no shape here
// has the word "save". An aim is only ever COUNTED and SAID: it never changes the week, the day or what is set aside.
import type { Analysis, IsoDay, Pence, UserState } from '../types';
import { addDays, diffDays } from '../clock';
import { NOTICE_TOPICS, topicSpent, type NoticeTopic } from './noticing';
import { normaliseText } from './rules';

/** The most aims at once. */
export const AIMS_MAX = 3;
/** What an aim is set against: this many days before the day it was said. */
export const AIM_BASELINE_DAYS = 56;

export interface Aim { topic: NoticeTopic; mode: 'less' | 'stop'; since: IsoDay; usualWeek: Pence; usualTimes: number }

const SUBJECTS: [NoticeTopic, RegExp][] = [
  ['takeaway', /^(?:takeaways?|take aways?|take-aways?|takeaway food|takeaway orders?|deliveroo|uber ?eats|just ?eat|ordering in|order in|ordering food|food deliver(?:y|ies)|delivery food|order(?:ing)? takeaways?|get(?:ting)? takeaways?)$/],
  ['meal_out', /^(?:eating out|eat out|dining out|dine out|restaurants?|meals out|going out to eat|go out to eat|going out for (?:food|dinner|meals|lunch))$/],
  ['coffee', /^(?:coffees?|coffees? out|coffee shops?|costa|starbucks|pret|buy(?:ing)? coffees?|lattes?|flat whites?)$/],
  ['taxis', /^(?:taxis?|ubers?|cabs?|bolts?|tak(?:e|ing) (?:taxis|ubers|cabs)|uber rides?)$/],
  ['shopping', /^(?:shopping|online shopping|shop|shop online|clothes|clothes shopping|buying clothes|impulse buys?|impulse buying|impulse shopping|buying stuff|buying things)$/],
  ['entertainment', /^(?:entertainment|nights? out|cinema|the cinema|gaming|games|video games)$/],
  ['groceries', /^(?:groceries|food shopping|the food shop|food shop|supermarkets?|supermarket shops?)$/],
];

/** The kind of spending these words name, or null: the whole of them, from the fixed list. */
export function topicNamed(words: string): NoticeTopic | null {
  const w = words.trim().replace(/^(?:on |at |from |getting |buying |having |ordering |spending on |paying for |going for |so many |so much |all the |all these |the |my |these |those )+/, '').trim();
  return SUBJECTS.find(([, re]) => re.test(w))?.[0] ?? null;
}

const WANT = String.raw`(?:(?:hey|hi|ok|okay|so|and|stash|please|pls) )*(?:(?:i|we) ?(?:really |do |just )?(?:want|wanna|need|would like|'d like|d like|have|ought|should|am trying|'m trying|m trying|am going|'m going|m going|'m gonna|m gonna)(?: to)? |help me (?:to )?|can (?:you|u) help me (?:to )?|trying to |my (?:goal|aim) is (?:to )?)?(?:try (?:to|and) )?`;
const STOP = String.raw`(?:stop|quit|give up|cut out|kick|break|no more)`;
const LESS = String.raw`(?:cut down on|cut back on|cut down|cut back|cut|reduce|spend less(?: money)? on|stop spending (?:so much|too much)(?: money)? on|not spend so much on|do less|have (?:fewer|less)|get (?:fewer|less)|order (?:fewer|less)|buy (?:fewer|less)|go easy on|ease up on|ease off(?: on)?|fewer|less)`;
const TAIL = String.raw`(?: habit| habits)?(?: so much| as much| so often| altogether| completely| for good| please| pls)*`;
const SET_STOP = new RegExp(`^${WANT}${STOP} (.+?)${TAIL}$`);
const SET_LESS = new RegExp(`^${WANT}${LESS} (.+?)${TAIL}$`);
/** "I want to eat out less", "I want to shop less often". */
const SET_LESS_AFTER = new RegExp(`^${WANT}(.+?) (?:less|less often|a bit less|a lot less|not so much|not as much)$`);
/** A wish to change with nothing named: asked about, never guessed. */
const WHICH = new RegExp(`^${WANT}(?:(?:${LESS}|${STOP}) (?:a |my |this |that |the |some |these )?(?:bad |money |spending )?(?:habits?|spending|spending habits?|impulse spending)`
  + String.raw`|(?:start|build|make|get into) (?:a |some )?(?:new |good |better |healthy )*(?:money |spending )?habits?`
  + String.raw`|be (?:better|more careful|more responsible|smarter|good|more sensible) with (?:my )?money|get better with (?:my )?money`
  + String.raw`|sort (?:out )?my (?:spending|money|finances)(?: out)?|change (?:a |my |some )?(?:spending |money )?habits?|spend less(?: money)?)${TAIL}$`);
const LIST = /^(?:(?:show|tell) me |what are |what're |what's |whats |how are |how's |hows |see |list )?(?:my|the) (?:aims?|habit goals?|habits? (?:i'?m|i am) (?:changing|breaking|working on))(?: going| doing| looking| so far)*$/;
const PROGRESS = /^how (?:am i|are we|is it) (?:doing|getting on|going)(?: so far)? (?:on|with) (?:my |the )?(.+?)(?: aim| goal| habit)?$/;
const DROP = /^(?:drop|forget|remove|cancel|delete|stop tracking|stop watching|stop counting)(?: the| my)? (.+?)(?: aim| goal| one| habit)?$/;
/** A kind of spending named by itself: the answer to "Which spending would you like to change?". */
const BARE = /^(?:(?:the|my) )?(.+?)(?: one| please| pls)*$/;

export type AimRead =
  | { kind: 'set'; topic: NoticeTopic; mode: 'less' | 'stop' }
  | { kind: 'which'; mode: 'less' | 'stop' }
  | { kind: 'list' }
  | { kind: 'progress'; topic: NoticeTopic }
  | { kind: 'drop'; topic: NoticeTopic };

/**
 * What this text says about an aim, or null. `raw` as the person typed it. `asked`: "Which spending would you like to change?" is
 * open, so a kind of spending named by itself is the answer.
 */
export function readAim(raw: string, asked?: { mode: 'less' | 'stop' }): AimRead | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?.!]+$/g, '').trim();
  if (!t || t.length > 90 || /\bsav(?:e|ing|ings)\b/.test(t)) return null;
  if (LIST.test(t)) return { kind: 'list' };
  const p = PROGRESS.exec(t);
  if (p) { const topic = topicNamed(p[1]); return topic ? { kind: 'progress', topic } : /^aims?$/.test(p[1]) ? { kind: 'list' } : null; }
  const d = DROP.exec(t);
  if (d) { const topic = topicNamed(d[1]); if (topic) return { kind: 'drop', topic }; }
  const stop = SET_STOP.exec(t);
  if (stop) { const topic = topicNamed(stop[1]); if (topic) return { kind: 'set', topic, mode: topic === 'groceries' ? 'less' : 'stop' }; }
  for (const re of [SET_LESS, SET_LESS_AFTER]) {
    const m = re.exec(t);
    if (m) { const topic = topicNamed(m[1]); if (topic) return { kind: 'set', topic, mode: 'less' }; }
  }
  if (WHICH.test(t)) return { kind: 'which', mode: new RegExp(`^${WANT}${STOP} `).test(t) ? 'stop' : 'less' };
  if (asked) {
    const b = BARE.exec(t);
    const topic = b ? topicNamed(b[1]) : null;
    if (topic) return { kind: 'set', topic, mode: topic === 'groceries' ? 'less' : asked.mode };
  }
  return null;
}

const isTopic = (s: string): s is NoticeTopic => (NOTICE_TOPICS as readonly string[]).includes(s);

/** The aims they have set (a stored one whose kind this build does not know is left out). */
export function aimsOf(state: UserState): Aim[] {
  return (state.flags.noticedAims ?? []).filter((a): a is Aim => isTopic(a.topic));
}

/** A new aim as of `today`: set against what that kind of spending came to a week over the AIM_BASELINE_DAYS before. */
export function newAim(a: Analysis, topic: NoticeTopic, mode: 'less' | 'stop', today: IsoDay): Aim {
  const before = topicSpent(a, topic, addDays(today, -AIM_BASELINE_DAYS), addDays(today, -1));
  return { topic, mode, since: today, usualWeek: Math.floor(before.total / (AIM_BASELINE_DAYS / 7) / 100) * 100, usualTimes: before.times };
}

/** How an aim stands as of `today`: the days since it was set (7 at most, never today's own) with what went on it in them. */
export function aimNow(a: Analysis, aim: Aim, today: IsoDay): { days: number; total: Pence; times: number } {
  const days = Math.max(0, Math.min(7, diffDays(aim.since, today)));
  if (days === 0) return { days, total: 0, times: 0 };
  return { days, ...topicSpent(a, aim.topic, addDays(today, -days), addDays(today, -1)) };
}

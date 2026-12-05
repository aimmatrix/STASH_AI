// NOTICING_ENABLED=1 only (owner request, 5 Dec 2026): where what Stash notices (brain/noticing.ts) is said.
//
//   "what have you noticed", "my habits", "any patterns in my spending"   -> the list, the costliest first (noticingTurn)
//   about once a week, Wednesday to Saturday                              -> ONE notice not said before, in the day's one message
//                                                                            (noticedDue; the scheduler sends it under the daily rule)
//   a question a reply model answers                                      -> the same notices as facts it may use (habitFacts)
//
// Rules only: the ask is read by fixed shapes that cover the whole text, so nothing a person types is an instruction to a model, and
// "what did I spend on takeaways" is never read here. With the switch unset every function returns null before reading anything.
import type { IsoDay, Pence, Snapshot, UserState } from '../types';
import { addDays, toLocalIsoDay, weekStartOf, weekdayOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { noticingOn, notifyPrefsOn } from '../features';
import { privateModeOn } from '../lock/privateMode';
import * as copy from '../copy/noticing';
import { RHYTHM_MIN_HISTORY_DAYS, detectNotices, markTold, noticeAmounts, noticeCounts, pickNotice, type Notice } from './noticing';
import { wants } from './notifyPrefs';
import { normaliseText } from './rules';

/** The most notices one list shows. */
export const NOTICED_LIST_MAX = 4;
/** The most notices a reply model is given. */
export const HABIT_FACTS_MAX = 5;
/** The first of these many notices sent by themselves end with where the rest are and how to stop them. */
export const HOW_TO_TIMES = 2;
/** The weekdays a notice may go by itself (3 Wednesday to 6 Saturday): Monday has the week's message and Sunday the recap. */
export const NOTICED_FROM_WEEKDAY = 3;
export const NOTICED_TO_WEEKDAY = 6;
/** A new person hears nothing by itself for this many days (the first look and the first week's messages come first). */
export const NOTICED_AFTER_JOIN_DAYS = 3;

const PRE = String.raw`(?:(?:hey|hi|ok|okay|so|and|stash|please|pls|can you|could you|can u) )*`;
const TAIL = String.raw`(?: (?:so far|lately|recently|this week|this month|at the moment|right now|then|again|please|pls))*`;
const MINE = String.raw`(?:me|my (?:spending|money|finances|payments|bank|account|habits|spending habits))`;
const SEEN = String.raw`(?:noticed?|spott?ed|spot|picked up|pick up|seen|see|found|find)`;
const THINGS = String.raw`(?:habits|patterns|trends|insights?)`;
const KINDS = String.raw`(?:(?:spending|money|bad|worst|biggest|main|little) )*`;

const ASKS: RegExp[] = [
  // "what have you noticed", "what did you notice about my spending", "what have you spotted lately"
  String.raw`what (?:have |did |do |'ve |ve )?(?:you|u) (?:noticed?|spott?ed|picked up)(?: (?:about|in|with|from) ${MINE})?`,
  String.raw`what (?:have |did |do |'ve |ve )?(?:you|u) ${SEEN} (?:about|in|with|from) ${MINE}`,
  // "have you noticed anything", "noticed anything about my spending", "anything you've noticed"
  String.raw`(?:have (?:you|u) )?(?:noticed|spotted|seen|found) anything(?: (?:about|in|with|from) ${MINE})?`,
  String.raw`anything (?:you|u)(?:'ve| have|ve)? (?:noticed|spotted|seen|found)(?: (?:about|in|with|from) ${MINE})?`,
  // "my habits", "what are my spending habits", "show me my patterns", "any patterns in my spending", "give me an insight"
  String.raw`(?:(?:show|tell|give) me |what are |what're |whats |what's |what is |list |see )?(?:my |the )${KINDS}${THINGS}`,
  String.raw`(?:any|got any|do (?:you|u) have any|have (?:you|u) got any|(?:give|tell|show) me (?:an?|some|any))? ?${KINDS}${THINGS}(?: (?:in|about|on|for|from) ${MINE})?`,
  // "what am i like with money", "what's my spending like", "what do you know about my spending"
  String.raw`what am i like with (?:my )?money`,
  String.raw`(?:whats|what's|what is) my spending like`,
  String.raw`what do (?:you|u) (?:know|think|make) (?:about|of) my (?:spending|spending habits|money habits|habits)`,
  String.raw`(?:tell|show) me (?:something|what (?:you|u)(?:'ve| have|ve)? noticed|what (?:you|u) see)(?: (?:about|in) ${MINE})?`,
  String.raw`(?:is there )?anything i (?:should|need to|ought to) know(?: about ${MINE})?`,
].map((s) => new RegExp(`^${PRE}${s}${TAIL}$`));

/** Is this text asking what Stash has noticed? Fixed shapes over the whole text; `raw` as the person typed it. */
export function noticedAsked(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[?.!]+$/g, '').trim();
  if (!t || t.length > 90) return false;
  return ASKS.some((re) => re.test(t));
}

/** What Stash notices for this person right now, the costliest first. */
export function noticesFor(state: UserState, snap: Snapshot): Notice[] {
  return detectNotices(snap.analysis, state.profile.currency ?? 'GBP');
}

/** The name of the goal a notice is put in terms of: the first one being saved into. */
function goalNamed(state: UserState): string | undefined {
  return state.goals.find((g) => g.status === 'active' && g.weeklyContribution > 0)?.name;
}

export interface NoticingTurnResult {
  reply: string;
  /** The reply names shops and what was paid at them (in private mode that goes behind the link, lock/privateMode.ts 'payments'). */
  namesPayments: boolean;
}

/**
 * The reply to "what have you noticed", or null when the text is not that (routed as before). The notices shown are marked told, so
 * the weekly one is something new. Nothing is read while a flow is open, while linking a bank, paused or stopped.
 */
export function noticingTurn(state: UserState, raw: string, o: { snap: Snapshot; linking: boolean }): NoticingTurnResult | null {
  if (!noticingOn() || !raw || o.linking || state.flow || state.profile.paused || state.profile.stopped) return null;
  if (!noticedAsked(raw)) return null;
  const notices = noticesFor(state, o.snap).slice(0, NOTICED_LIST_MAX);
  if (notices.length === 0) {
    const thin = o.snap.analysis.txns.length === 0 || o.snap.analysis.historyDays < RHYTHM_MIN_HISTORY_DAYS;
    return { reply: thin ? copy.NOT_YET : copy.NOTHING, namesPayments: false };
  }
  state.flags.noticedTold = markTold(state.flags.noticedTold, notices, o.snap.today);
  return { reply: copy.noticedList(notices), namesPayments: true };
}

export interface NoticedDue {
  notice: Notice;
  text: string;
  /** The notice is in the message that is about to go: it is marked told, and this week has had its one. */
  done: () => void;
}

/**
 * The notice to send by itself today, or null: the switch is on, they want these texts, it is Wednesday to Saturday, this week has
 * not had one, they joined a few days ago, and something not said in the last weeks is there to say. Not in private mode (a shop and
 * an amount are not put in a message that arrives by itself). The scheduler decides whether the day has room (the daily rule).
 */
export function noticedDue(state: UserState, snap: Snapshot, day: IsoDay): NoticedDue | null {
  if (!noticingOn() || !wants(state, 'noticed') || privateModeOn(state)) return null;
  const wd = weekdayOf(day);
  if (wd < NOTICED_FROM_WEEKDAY || wd > NOTICED_TO_WEEKDAY) return null;
  const week = weekStartOf(day);
  if (state.flags.noticedWeek === week) return null;
  const joined = toLocalIsoDay(new Date(state.profile.joinedAt), timeZoneFor(state.profile));
  if (!(joined <= addDays(day, -NOTICED_AFTER_JOIN_DAYS))) return null;
  const told = state.flags.noticedTold ?? [];
  const notice = pickNotice(noticesFor(state, snap), told, day);
  if (!notice) return null;
  const goal = goalNamed(state);
  return {
    notice,
    text: copy.noticeText(notice, { ...(goal ? { goal } : {}), howTo: (state.flags.noticedSent ?? 0) < HOW_TO_TIMES && (notifyPrefsOn() ? true : 'list_only') }),
    done: () => {
      state.flags.noticedTold = markTold(state.flags.noticedTold, [notice], day);
      state.flags.noticedWeek = week;
      state.flags.noticedSent = (state.flags.noticedSent ?? 0) + 1;
    },
  };
}

export interface HabitFacts {
  /** One plain sentence a notice, the costliest first. */
  lines: string[];
  /** Every amount the sentences carry, in minor units. */
  amounts: Pence[];
  /** Every count the sentences carry. */
  counts: number[];
}

/**
 * What Stash has noticed, for a reply model's facts (brain/openChat.ts): so "how do I spend less" is answered from this person's own
 * habits. Null with the switch unset, in private mode, or with nothing noticed.
 */
export function habitFacts(state: UserState, snap: Snapshot): HabitFacts | null {
  if (!noticingOn() || privateModeOn(state)) return null;
  const notices = noticesFor(state, snap).slice(0, HABIT_FACTS_MAX);
  if (notices.length === 0) return null;
  return { lines: notices.map(copy.noticeFact), amounts: notices.flatMap(noticeAmounts), counts: notices.flatMap(noticeCounts) };
}

// NOTICING_ENABLED=1 only (owner request, 5 Dec 2026): where what Stash notices (brain/noticing.ts) is said.
//
//   "what have you noticed", "my habits", "any patterns in my spending"   -> the list, the costliest first (noticingTurn)
//   about once a week, Wednesday to Saturday                              -> ONE notice not said before, in the day's one message
//                                                                            (noticedDue; the scheduler sends it under the daily rule)
//   a question a reply model answers                                      -> the same notices as facts it may use (habitFacts)
//   a habit Stash is NOT sure about                                       -> asked ("Is that a regular thing for you?"), never said as
//                                                                            a fact; a yes makes it one, a no drops it for good
//   "that's not right" after a notice                                     -> that notice is dropped
//   "I want fewer takeaways", "my aims", "drop takeaways"                 -> a habit they want to change (brain/aims.ts), counted each week
//   "one takeaway a week", "less at Amazon"                               -> the same with a weekly limit, or for one shop they pay at
//   "I want to cook at home more"                                         -> proposed as fewer takeaways and ASKED; a yes sets it
//   "stop telling me about coffee"                                        -> that subject is never brought up again (until they say so)
//   the bank has not been read lately                                     -> nothing is sent by itself, and an aim is not counted
//   "2 no-spend days a week"                                              -> days with no card payment, counted each week
//   Monday's week message                                                 -> one line when a habit usually comes round this week
//   WhatsApp after 24 hours                                               -> "your update is ready" as a template; their tap gets it
//
// Rules only: the ask is read by fixed shapes that cover the whole text, so nothing a person types is an instruction to a model, and
// "what did I spend on takeaways" is never read here. With the switch unset every function returns null before reading anything.
import type { IsoDay, IsoTime, Pence, Snapshot, UserState } from '../types';
import { addDays, diffDays, toLocalIsoDay, weekStartOf, weekdayOf } from '../clock';
import { banksOf } from '../bank/banks';
import { timeZoneFor } from '../bank/countries';
import { noticingOn, notifyPrefsOn } from '../features';
import { privateModeOn } from '../lock/privateMode';
import * as copy from '../copy/noticing';
import { shopLabel } from '../prices/book';
import { checkMessage } from '../copy/format';
import { AIMS_MAX, AIM_BASELINE_DAYS, NO_SPEND, aimNow, aimsOf, newAim, newNoSpendAim, readAim, shopAimed, sameShop, type Aim, type AimRead } from './aims';
import { RHYTHM_MIN_HISTORY_DAYS, detectNotices, freshNotices, habitDueIn, markTold, noticeAmounts, noticeCounts, noticeSubject, pickNotice, type Notice, type NoticeTopic } from './noticing';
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

/** A yes, a no or "that's not right" is about the last notice only this long after it was said. */
export const NOTICED_ANSWER_MS = 48 * 60 * 60 * 1000;
/** A notice they said is wrong is left out for this many days. */
export const NOTICE_NO_DAYS = 365;
/** How many answers are remembered. */
export const NOTICED_ANSWERS_KEEP = 40;
/** How many switched-off subjects are remembered. */
export const NOTICED_MUTED_KEEP = 20;
/** A bank read this many days ago or more is too old to count from. */
export const BANK_STALE_DAYS = 2;
/** With no payment of any kind in this many days, the bank is not showing Stash what is being spent. */
export const BANK_QUIET_DAYS = 7;

const dayOf = (state: UserState, at: Date): IsoDay => toLocalIsoDay(at, timeZoneFor(state.profile));

/**
 * What Stash notices for this person right now, the costliest first, with what they have said about each applied: one they said is
 * wrong or asked not to hear about is left out, and one Stash was not sure about that they said yes to is a habit like any other.
 */
export function noticesFor(state: UserState, snap: Snapshot): Notice[] {
  const answers = state.flags.noticedAnswers ?? [];
  const no = new Set(answers.filter((a) => a.answer === 'no' && diffDays(a.day, snap.today) < NOTICE_NO_DAYS).map((a) => a.key));
  const yes = new Set(answers.filter((a) => a.answer === 'yes').map((a) => a.key));
  const muted = new Set(state.flags.noticedMuted ?? []);
  return detectNotices(snap.analysis, state.profile.currency ?? 'GBP').filter((n) => !no.has(n.key) && !muted.has(noticeSubject(n))).map((n) => {
    if (n.kind !== 'rhythm' || !n.unsure || !yes.has(n.key)) return n;
    const { unsure: _asked, ...sure } = n;
    return sure;
  });
}

const isUnsure = (n: Notice): n is Extract<Notice, { kind: 'rhythm' }> => n.kind === 'rhythm' && n.unsure === true;
/** The notices Stash may say as facts. */
const sureOf = (list: readonly Notice[]): Notice[] => list.filter((n) => !isUnsure(n));

/** The name of the goal a notice is put in terms of: the first one being saved into. */
function goalNamed(state: UserState): string | undefined {
  return state.goals.find((g) => g.status === 'active' && g.weeklyContribution > 0)?.name;
}

/** Has Stash asked anything else since `at` (so a bare yes or no is not about ours)? */
function askedSince(state: UserState, at: IsoTime, mark: string): boolean {
  if ((state.outbox ?? []).some((m) => m.at > at && m.text.includes('?') && !m.text.includes(mark))) return true;
  return (state.questions ?? []).some((q) => q.status === 'asked' && (q.askedAt ?? '') > at);
}

/** The notice a yes, a no or "that's not right" is about: said or asked in the last NOTICED_ANSWER_MS, with nothing else asked since. */
export function openNoticeAsk(state: UserState, now: Date): NonNullable<UserState['flags']['noticedAsk']> | undefined {
  const ask = state.flags.noticedAsk;
  if (!ask) return undefined;
  const age = now.getTime() - Date.parse(ask.at);
  if (!Number.isFinite(age) || age < 0 || age > NOTICED_ANSWER_MS || askedSince(state, ask.at, copy.ASK_MARK)) return undefined;
  return ask;
}

const SAYS_YES = /^(?:(?:yes|yeah|yep|yup) )?(?:it is|that'?s right|that is right|that'?s true|correct|pretty much|mostly|usually|i do|i guess so|i think so|sounds right|about right)$/;
/** Plain words that a notice is wrong: read after any notice. */
const SAYS_WRONG = /^(?:(?:no|nope|nah) )?(?:(?:that'?s|that is|it'?s|it is|this is) (?:not right|wrong|not true|not correct|incorrect|not a habit|not a regular thing|not regular|a one off|a one-off)|not a habit|not a regular thing|that was a one off|that was a one-off|it was a one off|it was a one-off|that'?s not me)$/;
/** Shorter ones, read only as the answer to a question. */
const SAYS_NO_SHORT = /^(?:(?:no|nope|nah) )?(?:not really|i don'?t|i don'?t think so|not a regular thing|not regular|not usually|not normally|rarely|hardly ever)$/;

function answerOf(raw: string, plain: 'yes' | 'no' | null, asked: boolean): 'yes' | 'no' | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?.!]+$/g, '').trim();
  if (SAYS_WRONG.test(t)) return 'no';
  if (!asked) return null;
  if (plain) return plain;
  return SAYS_YES.test(t) ? 'yes' : SAYS_NO_SHORT.test(t) ? 'no' : null;
}

function remember(state: UserState, key: string, answer: 'yes' | 'no', day: IsoDay): void {
  state.flags.noticedAnswers = [...(state.flags.noticedAnswers ?? []).filter((a) => a.key !== key), { key, answer, day }].slice(-NOTICED_ANSWERS_KEEP);
}

export interface NoticingTurnResult {
  reply: string;
  /** The reply names shops and what was paid at them (in private mode that goes behind the link, lock/privateMode.ts 'payments'). */
  namesPayments: boolean;
}

export interface NoticingTurnInput {
  snap: Snapshot;
  linking: boolean;
  now: Date;
  /** The text is a plain yes or a plain no (brain/replyRead.ts), as the router reads it for every question. */
  answer?: 'yes' | 'no' | null;
}

const said = (a: Aim): copy.AimSaid =>
  ({ topic: a.topic, ...(a.shop ? { shop: a.shop } : {}), mode: a.mode, usualWeek: a.usualWeek, usualTimes: a.usualTimes, ...(a.target ? { target: a.target } : {}) });

/**
 * Can what was spent lately be counted as of `day`? No when a bank needs linking again, when one was last read BANK_STALE_DAYS ago or
 * more, or when no payment of any kind has come in for BANK_QUIET_DAYS: then "nothing on takeaways this week" would be a guess, so an
 * aim is not counted and nothing is sent by itself.
 */
export function bankReadable(state: UserState, snap: Snapshot, day: IsoDay): boolean {
  if (banksOf(state).some((b) => b.status !== 'ok' || (b.lastSyncDay !== undefined && diffDays(b.lastSyncDay, day) >= BANK_STALE_DAYS))) return false;
  const from = addDays(day, -BANK_QUIET_DAYS);
  return snap.analysis.txns.some((t) => t.date >= from);
}

/** How an aim stands as of `day`, for the words: not counted (`stale`) when the bank cannot be read. */
function standing(state: UserState, snap: Snapshot, a: Aim, day: IsoDay): copy.AimNow {
  const now = aimNow(snap.analysis, a, day);
  return now.days > 0 && !bankReadable(state, snap, day) ? { ...now, stale: true } : now;
}

/** The regular kinds of spending Stash is sure of, the costliest first, for "Which spending would you like to change?". */
function seenTopics(state: UserState, snap: Snapshot): { topic: NoticeTopic; monthly: Pence }[] {
  const out: { topic: NoticeTopic; monthly: Pence }[] = [];
  for (const n of sureOf(noticesFor(state, snap))) {
    if (n.kind === 'rhythm' && !('shop' in n.subject)) out.push({ topic: n.subject.id, monthly: n.monthly });
    else if (n.kind === 'small' && !('shop' in n.subject)) out.push({ topic: n.subject.id, monthly: Math.floor(n.total / 100) * 100 });
  }
  return out.slice(0, 2);
}

/** "Which spending would you like to change?" is open: asked in the last NOTICED_ANSWER_MS, with nothing else asked since. */
function openAimAsk(state: UserState, now: Date): NonNullable<UserState['flags']['noticedAimAsk']> | undefined {
  const pending = state.flags.noticedAimAsk;
  if (!pending) return undefined;
  const age = now.getTime() - Date.parse(pending.at);
  const mark = pending.topic === NO_SPEND ? copy.NO_SPEND_MARK : pending.topic ? copy.PROPOSE_MARK : copy.WHICH_MARK;
  return Number.isFinite(age) && age >= 0 && age <= NOTICED_ANSWER_MS && !askedSince(state, pending.at, mark) ? pending : undefined;
}

/** The aim these words are about, among the ones set. */
function aimFor(aims: readonly Aim[], read: { topic?: NoticeTopic; words: string }): Aim | undefined {
  return read.topic ? aims.find((x) => x.topic === read.topic) : aims.find((x) => sameShop(read.words, x.topic));
}

/** Sets an aim (or changes the one already set for that spending) and gives the reply. */
function setAim(state: UserState, o: NoticingTurnInput, subject: { topic: string; shop?: string }, mode: 'less' | 'stop', target?: Aim['target']): NoticingTurnResult {
  const aims = aimsOf(state);
  delete state.flags.noticedAimAsk;
  const have = aims.find((x) => x.topic === subject.topic);
  if (have) {
    // (Said again: the day it was set and what it is set against stay; a new limit replaces the old one, and one already set is kept.)
    const next: Aim = target ? { ...have, mode: 'less', target } : have.target ? have : { ...have, mode };
    state.flags.noticedAims = aims.map((x) => (x === have ? next : x));
    const now = standing(state, o.snap, next, o.snap.today);
    return { reply: target ? copy.aimChanged(said(next), now) : copy.aimLine(said(next), now), namesPayments: true };
  }
  if (aims.length >= AIMS_MAX) return { reply: copy.aimsFull(aims.length), namesPayments: false };
  const aim = newAim(o.snap.analysis, subject, mode, o.snap.today, target);
  state.flags.noticedAims = [...aims, aim];
  return { reply: copy.aimSet(said(aim)), namesPayments: aim.usualWeek > 0 || !!aim.shop };
}

/** No-spend days: set (or changed), or how many a week asked when they did not say. */
function noSpendTurn(state: UserState, o: NoticingTurnInput, days: number | undefined): NoticingTurnResult {
  const aims = aimsOf(state);
  const have = aims.find((x) => x.topic === NO_SPEND);
  if (days === undefined) {
    // (One already being counted is just shown; a number is asked for only when there is none.)
    if (have) return { reply: copy.aimLine(said(have), standing(state, o.snap, have, o.snap.today)), namesPayments: false };
    if (aims.length >= AIMS_MAX) return { reply: copy.aimsFull(aims.length), namesPayments: false };
    state.flags.noticedAimAsk = { at: o.now.toISOString() as IsoTime, mode: 'less', topic: NO_SPEND };
    return { reply: copy.NO_SPEND_ASK, namesPayments: false };
  }
  delete state.flags.noticedAimAsk;
  if (have) {
    const next: Aim = { ...have, target: { times: days } };
    state.flags.noticedAims = aims.map((x) => (x === have ? next : x));
    return { reply: copy.aimChanged(said(next), standing(state, o.snap, next, o.snap.today)), namesPayments: false };
  }
  if (aims.length >= AIMS_MAX) return { reply: copy.aimsFull(aims.length), namesPayments: false };
  const aim = newNoSpendAim(o.snap.analysis, days, o.snap.today);
  state.flags.noticedAims = [...aims, aim];
  return { reply: copy.aimSet(said(aim)), namesPayments: false };
}

/** A subject they do or do not want to hear about. Null when the words name nothing Stash knows. */
function muteTurn(state: UserState, read: Extract<AimRead, { kind: 'mute' }>, o: NoticingTurnInput): NoticingTurnResult | null {
  const muted = state.flags.noticedMuted ?? [];
  let subject = read.subject;
  let name = subject ? copy.MUTE_SAID[subject] : undefined;
  if (!subject) {
    // A shop: one they pay at, or (to undo) one already switched off.
    const shop = shopAimed(o.snap.analysis, read.words, o.snap.today);
    const stored = muted.find((m) => sameShop(read.words, m));
    if (shop) { subject = shop.topic; name = shop.shop; }
    else if (!read.on && stored) { subject = stored; name = shopLabel(stored.slice('shop:'.length)); }
  }
  if (!subject || !name) return null;
  const rest = muted.filter((m) => m !== subject);
  if (read.on) state.flags.noticedMuted = [...rest, subject].slice(-NOTICED_MUTED_KEEP);
  else if (rest.length > 0) state.flags.noticedMuted = rest;
  else delete state.flags.noticedMuted;
  return { reply: read.on ? copy.muted(name) : copy.unmuted(name), namesPayments: !read.subject };
}

/** A habit they want to change: set, asked about, listed or dropped. Null when the text is none of those. */
function aimTurn(state: UserState, raw: string, o: NoticingTurnInput): NoticingTurnResult | null {
  const read = readAim(raw, openAimAsk(state, o.now));
  if (!read) return null;
  const aims = aimsOf(state);
  const line = (a: Aim): string => copy.aimLine(said(a), standing(state, o.snap, a, o.snap.today));
  /** What the words name: a kind of spending, or a shop they pay at. */
  const subjectOf = (r: { topic?: NoticeTopic; words: string }): { topic: string; shop?: string } | null =>
    (r.topic ? { topic: r.topic } : shopAimed(o.snap.analysis, r.words, o.snap.today));
  switch (read.kind) {
    case 'list':
      return aims.length === 0 ? { reply: copy.AIMS_NONE, namesPayments: false } : { reply: copy.aimsList(aims.map(line)), namesPayments: true };
    case 'progress': {
      const a = aimFor(aims, read);
      return a ? { reply: line(a), namesPayments: true } : null;
    }
    case 'drop': {
      const a = aimFor(aims, read);
      if (!a) return null;
      state.flags.noticedAims = aims.filter((x) => x !== a);
      return { reply: copy.aimDropped(said(a)), namesPayments: !!a.shop };
    }
    case 'mute':
      return muteTurn(state, read, o);
    case 'no_spend':
      return noSpendTurn(state, o, read.days);
    case 'no_spend_progress': {
      const a = aims.find((x) => x.topic === NO_SPEND);
      return a ? { reply: line(a), namesPayments: false } : null;
    }
    case 'no_spend_drop': {
      const a = aims.find((x) => x.topic === NO_SPEND);
      if (!a) return null;
      state.flags.noticedAims = aims.filter((x) => x !== a);
      return { reply: copy.aimDropped(said(a)), namesPayments: false };
    }
    case 'which':
      state.flags.noticedAimAsk = { at: o.now.toISOString() as IsoTime, mode: read.mode };
      { const seen = seenTopics(state, o.snap); return { reply: copy.aimWhich(seen), namesPayments: seen.length > 0 }; }
    case 'propose': {
      // A habit to start that Stash can only see as less of something: said so, and asked. One already being counted is just shown.
      const have = aims.find((x) => x.topic === read.topic);
      if (have) return { reply: line(have), namesPayments: true };
      if (aims.length >= AIMS_MAX) return { reply: copy.aimsFull(aims.length), namesPayments: false };
      state.flags.noticedAimAsk = { at: o.now.toISOString() as IsoTime, mode: 'less', topic: read.topic };
      return { reply: copy.aimPropose(read.topic), namesPayments: false };
    }
    case 'unclear': {
      const subject = subjectOf(read);
      return subject ? { reply: copy.limitUnclear(read.topic ? { topic: read.topic } : { shop: subject.shop }, read.n), namesPayments: !!subject.shop } : null;
    }
    case 'set': {
      const subject = subjectOf(read);
      return subject ? setAim(state, o, subject, read.mode, read.target) : null;
    }
  }
}

/**
 * The reply to a text about what Stash has noticed, or null when the text is not one (routed as before):
 *  - a yes or a no to "Is that a regular thing for you?", or "that's not right" after a notice;
 *  - a yes or a no to "Shall I keep count of that?";
 *  - a habit they want to change ("I want fewer takeaways", "one takeaway a week", "my aims", "drop takeaways"), or a subject they do not
 *    want to hear about ("stop telling me about coffee");
 *  - "what have you noticed": the list. The notices shown are marked told, so the weekly one is something new; one Stash is not sure
 *    about is asked at the end, not listed.
 * Nothing is read while a flow is open, while linking a bank, paused or stopped.
 */
export function noticingTurn(state: UserState, raw: string, o: NoticingTurnInput): NoticingTurnResult | null {
  if (!noticingOn() || !raw || o.linking || state.flow || state.profile.paused || state.profile.stopped) return null;
  const ask = openNoticeAsk(state, o.now);
  if (ask) {
    const answer = answerOf(raw, o.answer ?? null, ask.asked);
    if (answer) {
      remember(state, ask.key, answer, o.snap.today);
      delete state.flags.noticedAsk;
      if (answer === 'no') return { reply: copy.ASK_NO, namesPayments: false };
      const n = noticesFor(state, o.snap).find((x) => x.key === ask.key);
      return n?.kind === 'rhythm' ? { reply: copy.askYes(n), namesPayments: true } : { reply: copy.ASK_YES_PLAIN, namesPayments: false };
    }
  }
  // "Shall I keep count of that?" (a habit they want to start): a yes sets it, a no leaves it.
  const proposed = openAimAsk(state, o.now);
  if (proposed?.topic && proposed.topic !== NO_SPEND) {
    const answer = answerOf(raw, o.answer ?? null, true);
    if (answer) {
      delete state.flags.noticedAimAsk;
      return answer === 'yes' ? setAim(state, o, { topic: proposed.topic }, 'less') : { reply: copy.PROPOSE_NO, namesPayments: false };
    }
  }
  const aim = aimTurn(state, raw, o);
  if (aim) return aim;
  if (!noticedAsked(raw)) return null;
  // The week's update went as "it's ready, tap the button" (WhatsApp outside the 24-hour window): their tap, or their next "my
  // habits", gets the update that was waiting, worked out again now. Nothing left to say by now: the list, as for any "my habits".
  if (state.flags.noticedOwed) {
    const owed = state.flags.noticedOwed;
    delete state.flags.noticedOwed;
    const age = o.now.getTime() - Date.parse(owed.at);
    const due = Number.isFinite(age) && age >= 0 && age <= NOTICED_OWED_MS ? updateFor(state, o.snap, o.snap.today, o.now) : null;
    if (due) { due.done(); return { reply: due.text, namesPayments: true }; }
  }
  const all = noticesFor(state, o.snap);
  const notices = sureOf(all).slice(0, NOTICED_LIST_MAX);
  // One Stash is not sure about, not asked in the last weeks: asked at the end of the list (or by itself when there is no list).
  const unsure = freshNotices(all.filter(isUnsure), state.flags.noticedTold ?? [], o.snap.today)[0] as Extract<Notice, { kind: 'rhythm' }> | undefined;
  if (notices.length === 0 && !unsure) {
    const thin = o.snap.analysis.txns.length === 0 || o.snap.analysis.historyDays < RHYTHM_MIN_HISTORY_DAYS;
    return { reply: thin ? copy.NOT_YET : copy.NOTHING, namesPayments: false };
  }
  state.flags.noticedTold = markTold(state.flags.noticedTold, unsure ? [...notices, unsure] : notices, o.snap.today);
  if (unsure) state.flags.noticedAsk = { key: unsure.key, at: o.now.toISOString() as IsoTime, asked: true };
  return { reply: copy.noticedList(notices, unsure), namesPayments: true };
}

/**
 * Read EARLY in a turn (brain/router.ts, before the general money guidance and the undo reader), and only for the two texts that are
 * this file's and would otherwise be taken as something else:
 *  - a habit they want to change ("I want to stop getting takeaways" is answered from their own figures, not with general advice);
 *  - "that's not right" straight after a notice (it is about that notice, not about a change to undo).
 * The week is worked out (`snap`) only once the text is one of those.
 */
export function noticingEarly(state: UserState, raw: string, o: { snap: () => Snapshot; linking: boolean; now: Date }): NoticingTurnResult | null {
  if (!noticingOn() || !raw || o.linking || state.flow || state.profile.paused || state.profile.stopped) return null;
  const t = normaliseText(String(raw)).replace(/[?.!]+$/g, '').trim();
  const wrong = SAYS_WRONG.test(t) && !!openNoticeAsk(state, o.now);
  if (!wrong && !readAim(raw, openAimAsk(state, o.now))) return null;
  return noticingTurn(state, raw, { snap: o.snap(), linking: o.linking, now: o.now, answer: null });
}

export interface NoticedDue {
  /** The notice in the message, if one is (a week with only an aim's count has none). */
  notice?: Notice;
  text: string;
  /** The message asks its own question (a habit Stash is not sure about): no other question rides with it. */
  asks: boolean;
  /** The message is about to go: the notice is marked told, and this week has had its one. */
  done: () => void;
  /**
   * WhatsApp outside the 24-hour window: may "your update is ready" go as its template? Not while an earlier one is still waiting
   * for a tap (a person who does not open them is not sent one a week for ever: each costs money).
   */
  mayTemplate: boolean;
  /** The template went in place of the text: this week has had its one, and the update itself waits for their tap. Nothing is marked told. */
  templateDone: () => void;
}

/** An update that went as its template waits this long for a tap; after that "my habits" is the list again. */
export const NOTICED_OWED_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * This week's update as of `day`, whatever the weekday: how each habit they want to change went over the last 7 days (once it has been
 * set that long), and one notice not said in the last weeks. Null with nothing to say, in private mode, or while the bank cannot be read.
 */
function updateFor(state: UserState, snap: Snapshot, day: IsoDay, at: Date): Pick<NoticedDue, 'notice' | 'text' | 'asks' | 'done'> | null {
  if (privateModeOn(state) || !bankReadable(state, snap, day)) return null;
  const week = weekStartOf(day);
  const aims = aimsOf(state).filter((a) => diffDays(a.since, day) >= 7);
  const aimsText = aims.length > 0 ? copy.aimsList(aims.map((a) => copy.aimLine(said(a), aimNow(snap.analysis, a, day)))) : '';
  const told = state.flags.noticedTold ?? [];
  const picked = pickNotice(noticesFor(state, snap), told, day);
  if (!picked && !aimsText) return null;
  const goal = goalNamed(state);
  const first = (state.flags.noticedSent ?? 0) < HOW_TO_TIMES;
  const noticeText = !picked ? '' : isUnsure(picked) ? copy.noticeAsk(picked)
    : copy.noticeText(picked, { ...(goal ? { goal } : {}), howTo: first && !aimsText && (notifyPrefsOn() ? true : 'list_only') });
  // The aims come first (they asked for them); the notice rides when the two fit one message, and waits a week when they do not.
  const both = aimsText && noticeText ? `${aimsText}\n\n${noticeText}` : '';
  const withNotice = !aimsText || (both !== '' && checkMessage(both, 'noticed').length === 0);
  const notice = picked && withNotice ? picked : undefined;
  const text = aimsText ? (notice ? both : aimsText) : noticeText;
  return {
    ...(notice ? { notice } : {}),
    text,
    asks: !!notice && isUnsure(notice),
    done: () => {
      state.flags.noticedWeek = week;
      delete state.flags.noticedOwed;
      if (!notice) return;
      state.flags.noticedTold = markTold(state.flags.noticedTold, [notice], day);
      state.flags.noticedSent = (state.flags.noticedSent ?? 0) + 1;
      state.flags.noticedAsk = { key: notice.key, at: at.toISOString() as IsoTime, asked: isUnsure(notice) };
    },
  };
}

/**
 * What to send by itself today, or null: the switch is on, they want these texts, it is Wednesday to Saturday, this week has not had
 * one, they joined a few days ago, and there is something to say:
 *  - how each habit they want to change went over the last 7 days (once it has been set that long);
 *  - one notice not said in the last weeks: as a fact when Stash is sure, as a question when it is not.
 * Not in private mode (a shop and an amount are not put in a message that arrives by itself), and not while the bank cannot be read. The scheduler decides whether the day
 * has room (the daily rule).
 */
export function noticedDue(state: UserState, snap: Snapshot, day: IsoDay, at: Date = new Date(`${day}T12:00:00Z`)): NoticedDue | null {
  if (!noticingOn() || !wants(state, 'noticed') || privateModeOn(state)) return null;
  // (A bank that has not been read lately: "nothing on takeaways this week" would be a guess, and so would any habit.)
  if (!bankReadable(state, snap, day)) return null;
  const wd = weekdayOf(day);
  if (wd < NOTICED_FROM_WEEKDAY || wd > NOTICED_TO_WEEKDAY) return null;
  const week = weekStartOf(day);
  if (state.flags.noticedWeek === week) return null;
  const joined = toLocalIsoDay(new Date(state.profile.joinedAt), timeZoneFor(state.profile));
  if (!(joined <= addDays(day, -NOTICED_AFTER_JOIN_DAYS))) return null;
  const due = updateFor(state, snap, day, at);
  if (!due) return null;
  return {
    ...due,
    mayTemplate: !state.flags.noticedOwed,
    templateDone: () => { state.flags.noticedWeek = week; state.flags.noticedOwed = { at: at.toISOString() as IsoTime }; },
  };
}

/**
 * Monday's line for the week message (scheduler.ts weekStart), or null: a habit Stash is sure of that usually comes round this week
 * (brain/noticing.ts habitDueIn). The scheduler records the week it was said in (flags.noticedDueWeek). Not for one they are working on (its own count says how it is going, and "this is a week you get a
 * takeaway" beside "no more takeaways" would read as a push), not in private mode (the line names what they spend on), not while the
 * bank cannot be read, and not when they turned the habit texts off.
 */
export function habitDueLine(state: UserState, snap: Snapshot, day: IsoDay): string | null {
  if (!noticingOn() || !wants(state, 'noticed') || privateModeOn(state) || !bankReadable(state, snap, day)) return null;
  const week = weekStartOf(day);
  // (Never two Mondays running: with a few habits something is due most weeks, and a line every week stops being read.)
  if (state.flags.noticedDueWeek !== undefined && diffDays(state.flags.noticedDueWeek, week) < 14) return null;
  const aimed = new Set(aimsOf(state).map((a) => a.topic));
  const due = habitDueIn(sureOf(noticesFor(state, snap)).filter((n) => !aimed.has(noticeSubject(n))), week, addDays(week, 6), state.profile.currency ?? 'GBP');
  return due ? copy.dueThisWeek(due) : null;
}

export interface HabitFacts {
  /** One plain sentence a notice (only ones Stash is sure of), the costliest first, then one a habit they want to change. */
  lines: string[];
  /** Every amount the sentences carry, in minor units. */
  amounts: Pence[];
  /** Every count the sentences carry. */
  counts: number[];
}

/**
 * What Stash has noticed and what they told it they want to change, for a reply model's facts (brain/openChat.ts): so "how do I spend
 * less" is answered from this person's own habits and aims. Null with the switch unset, in private mode, or with nothing to say.
 * A habit Stash is not sure about is never given: a model would say it as a fact.
 */
export function habitFacts(state: UserState, snap: Snapshot): HabitFacts | null {
  if (!noticingOn() || privateModeOn(state)) return null;
  const notices = sureOf(noticesFor(state, snap)).slice(0, HABIT_FACTS_MAX);
  const aims = aimsOf(state).map((a) => ({ a, now: standing(state, snap, a, snap.today) }));
  if (notices.length === 0 && aims.length === 0) return null;
  return {
    lines: [...notices.map(copy.noticeFact), ...aims.map(({ a, now }) => copy.aimFact(said(a), now))],
    amounts: [...notices.flatMap(noticeAmounts), ...aims.flatMap(({ a, now }) => [a.usualWeek, now.total, Math.max(0, Math.floor((a.usualWeek - now.total) / 100) * 100), ...(a.target?.amount !== undefined ? [a.target.amount] : [])])],
    counts: [...notices.flatMap(noticeCounts), ...aims.flatMap(({ a, now }) => [a.usualTimes, now.times, now.days, 7, AIM_BASELINE_DAYS / 7, ...(a.target?.times !== undefined ? [a.target.times] : [])])],
  };
}

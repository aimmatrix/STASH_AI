// Conversation push (17 Nov 2026, tester D). Answers worked out by code for the questions the fixed replies got wrong: a kind of spending
// in a named period, where the money went, today's total, what is left this week, ONE goal (and whether it is on track), the bills due
// before payday, "how much have I even got", and "is that bad?" about a today or week figure. Each one says the period it is about and
// leads with exactly what was asked. They are what the catalogue's new sentences run (brain/commandList.ts), and the answer when no model
// reads the question (the rules' fallback). Nothing here logs, saves or changes anything. Null: not this question, and the text goes on
// as before (to the model if there is one, else the rules).
//
// Review fix 1 (17 Nov 2026): a code answer has figures no guard checks, so it is held to the standard of the existing fixed replies:
//   - the engine's figures: spending net of matched refunds, own moves and card payments out (openChat.ts spendingBetween uses
//     engine/filters.ts spendEffect); today and the week capped by the balance exactly as the fixed replies (engine/balanceCap.ts);
//   - the same private-mode locks (lock/privateMode.ts LOCKED_TOPICS): each answer says which it is (CodeReply.lock) and the router
//     sends it through sayLocked, as the fixed reply for that topic is sent;
//   - its period, and what it can see: never "Nothing" for days before the oldest payment Stash holds (heldFrom);
//   - only the question asked: the text must ask (a question, a follow-up or "show me"), never report a spend ("spent twenty quid on
//     food"), never be an afford question, and must be about that thing (ask()).
import type { Category, Goal, IsoDay, Snapshot, UserState } from '../types';
import { addDays, formatDayMonth, formatDayShort } from '../clock';
import { billAmount, bold, money, plural } from '../copy/format';
import { formatExact } from '../money';
import { planOn } from './planTurn';
import { normaliseText } from './rules';
import { billDatesUntil, goalPace, moneyInBetween, nextPayOf, spendingBetween } from './openChat';
import { balancesOf, type BalanceRow } from '../bank/balances';
import { banksOf } from '../bank/banks';
import { balanceOn } from '../features';
import { accountAmount, balanceCapLine, safeAccountName } from '../copy/balance';
import { balancesAsOf } from './balanceTurn';
import { capByBalance } from '../engine/balanceCap';
import { correctionShape, followUpShape, kindsOf, oneGoalAsked, periodOf, questionShape, tidyAsk, type PeriodKey } from './askRead';
import * as askCopy from '../copy/ask';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A code answer and the private-mode lock it goes out under (router.ts sayLocked), exactly as the fixed reply for that topic:
 * 'balance' (a bank balance, or a figure capped by one), 'income' (money in, or the pay day). No lock: open in chat.
 */
export interface CodeReply { text: string; lock?: 'balance' | 'income' }

// ---------------------------------------------------------------------------------------------------------------------------------
// Does the text ask this? (review fix 1, findings 2, 7 and 12)
// ---------------------------------------------------------------------------------------------------------------------------------

/** A figure typed by the person: these questions never carry one (a figure is a spend, a goal top-up or a price: other handlers). */
const TYPED_FIGURE = /\d/;
/** "show me", "tell me", "break down my spending": asking, as an imperative. */
const IMPERATIVE = /^(?:(?:and|ok|so|now|pls|please)\s+)?(?:show|tell|give|list|break ?down|let me (?:see|know)|remind me)\b/;
/** An amount said in words ("twenty quid", "a fiver", "two hundred"). */
const AMOUNT_WORDS = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|grand|fiver|tenner|quid|pounds?|bucks|dollars?|euros?)\b/;
const SPENT_VERB = /\b(?:spent|paid|bought|blew|dropped|splashed out|forked out|shelled out|put)\b/;

/** "spent twenty quid on food today?": a spend being reported (a spending verb and an amount), never a spending question. */
export function reportsSpend(raw: string): boolean {
  const t = tidyAsk(raw);
  if (!SPENT_VERB.test(t) || !(TYPED_FIGURE.test(t) || AMOUNT_WORDS.test(t))) return false;
  return !/^(?:(?:and|so|but|ok)\s+)?(?:how much|how many|what|which|where|when|why)\b/.test(t);
}

/** "can I afford", "should I buy": the afford answer's (or the model's), never a code answer's. */
const AFFORD = /\b(?:afford|can i buy|should i buy|should i get|is it worth|worth it)\b/;

/** The text asks something: a question, a follow-up, a correction, or "show me". */
export function asksSomething(raw: string): boolean {
  return questionShape(raw) || followUpShape(raw) || correctionShape(raw) || IMPERATIVE.test(tidyAsk(raw));
}

/** Every code answer's gate: it asks, carries no figure, reports no spend and is not an afford question. */
function ask(raw: string): boolean {
  return !TYPED_FIGURE.test(raw) && asksSomething(raw) && !reportsSpend(raw) && !AFFORD.test(tidyAsk(raw));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Periods, and what Stash can see
// ---------------------------------------------------------------------------------------------------------------------------------

function monthStart(day: IsoDay): IsoDay { return `${day.slice(0, 8)}01` as IsoDay; }
function monthEnd(start: IsoDay): IsoDay {
  const y = Number(start.slice(0, 4)); const m = Number(start.slice(5, 7));
  return `${start.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` as IsoDay;
}
function shiftMonths(start: IsoDay, n: number): IsoDay {
  const y = Number(start.slice(0, 4)); const m = Number(start.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12); const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}-01` as IsoDay;
}

/** A spending period as days, with how a reply names it. Null for "before payday" and a typical amount (not a spending period). */
export function periodRange(p: { key: PeriodKey } | { month: number }, snap: Snapshot): { from: IsoDay; to: IsoDay; words: string; key: PeriodKey | 'month' } | null {
  const today = snap.today;
  const ms = monthStart(today);
  if ('month' in p) {
    const now = Number(today.slice(5, 7));
    if (p.month === now) return { from: ms, to: today, words: 'this month so far', key: 'this_month' };
    const back = (now - p.month + 12) % 12;
    const start = shiftMonths(ms, -back);
    // (A month after this one is last year's: said with its year, so "December" in November is never read as this December.)
    const year = start.slice(0, 4) !== today.slice(0, 4) ? ` ${start.slice(0, 4)}` : '';
    return { from: start, to: monthEnd(start), words: `in ${MONTH_NAMES[p.month - 1]}${year}`, key: 'month' };
  }
  switch (p.key) {
    case 'today': return { from: today, to: today, words: 'today', key: p.key };
    case 'yesterday': { const y = addDays(today, -1); return { from: y, to: y, words: 'yesterday', key: p.key }; }
    case 'this_week': return { from: snap.plan.weekStart, to: today, words: 'this week so far', key: p.key };
    case 'last_week': return { from: addDays(snap.plan.weekStart, -7), to: addDays(snap.plan.weekStart, -1), words: 'last week', key: p.key };
    case 'last_7_days': return { from: addDays(today, -6), to: today, words: 'in the last 7 days', key: p.key };
    case 'last_30_days': return { from: addDays(today, -29), to: today, words: 'in the last 30 days', key: p.key };
    case 'this_month': return { from: ms, to: today, words: 'this month so far', key: p.key };
    case 'last_month': { const s = shiftMonths(ms, -1); return { from: s, to: monthEnd(s), words: `last month (${MONTH_NAMES[Number(s.slice(5, 7)) - 1]})`, key: p.key }; }
    case 'same_days_last_month': {
      const s = shiftMonths(ms, -1);
      const days = Math.round((Date.parse(today) - Date.parse(ms)) / 86_400_000);
      const to = addDays(s, days) > monthEnd(s) ? monthEnd(s) : addDays(s, days);
      return { from: s, to, words: `the same days last month (${formatDayMonth(s)} to ${formatDayMonth(to)})`, key: p.key };
    }
    case 'before_pay': return null;
    case 'typical': return null;
  }
}

/**
 * Review fix 1 (finding 4): the first day Stash can see their spending: the oldest payment it holds (a bank's history goes back before
 * the link); with no bank linked, the day they joined (what they log is all there is). Never "Nothing" for a day before it.
 */
export function heldFrom(state: UserState, snap: Snapshot): IsoDay {
  const txns = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  let first: IsoDay | null = null;
  for (const t of txns) if (!first || t.date < first) first = t.date;
  const banks = banksOf(state);
  const linked = banks.map((b) => b.linkedAt?.slice(0, 10)).filter(Boolean).sort()[0] as IsoDay | undefined;
  const joined = state.profile.joinedAt?.slice(0, 10) as IsoDay | undefined;
  const since = banks.length === 0 ? joined : linked ?? joined;
  if (!first) return since ?? snap.today;
  return banks.length === 0 && joined && joined < first ? joined : first;
}

/** The days of a range Stash can see: null when none (the range ends before heldFrom), else from where it starts seeing. */
function seen(range: { from: IsoDay; to: IsoDay }, held: IsoDay): { from: IsoDay; part: boolean } | null {
  if (held > range.to) return null;
  return held > range.from ? { from: held, part: true } : { from: range.from, part: false };
}

/** How a category is said back: the word they used when it is the category's own, else the category's plain name. */
const CAT_NAME: Record<string, string> = { Food: 'food', Transport: 'transport', Shopping: 'shopping', Entertainment: 'going out', Health: 'health', Subscriptions: 'subscriptions', Bills: 'bills', Housing: 'rent and housing', Other: 'other things' };
const FOOD_OUT = ['eating out', 'restaurants', 'takeaways', 'takeaway', 'coffee', 'dining out', 'meals out', 'lunches', 'takeout', 'takeouts', 'coffees'];

// ---------------------------------------------------------------------------------------------------------------------------------
// The answers
// ---------------------------------------------------------------------------------------------------------------------------------

/** "how much have I spent", "what did I blow", "food last month?": asking for an amount spent. */
const SPEND_ASK = /\b(?:spen[dt]|spending|blow|blew|blown|go(?:ne)? on|went on|how much|what did|what have|what'?s|whats)\b|^(?:and |what about |how about )?(?:food|transport|shopping|going out|health|subscriptions|groceries|eating out|travel|clothes)\b/;
const NOT_SPEND_ASK = /\b(?:budget for|left for|limit|set|cut|target|save|saving|savings|goal|afford|plan|should|could|would|enough|normal|usual|compared?|than|vs|why)\b/;

/**
 * "how much on shopping this month", "what did I blow on eating out this month", "food last month?": each kind named, in the period
 * named. With a plan in use, "this week" is the plan's own answer (planTurn), so it is left to it. A typical amount ("a month",
 * "usually") is not a period: left to the model.
 */
export function kindPeriodReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  if (!SPEND_ASK.test(t) || NOT_SPEND_ASK.test(t)) return null;
  const kinds = kindsOf(raw).filter((k) => k.category !== 'Bills' && k.category !== 'Housing');
  const p = periodOf(raw);
  if (kinds.length === 0 || kinds.length > 3 || !p) return null;
  const range = periodRange(p, snap);
  if (!range) return null;
  if (range.key === 'this_week' && planOn()) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const sp = spendingBetween(state, snap, view.from, range.to);
  const part = view.part ? ` (from ${formatDayMonth(view.from)})` : '';
  const lines = kinds.map((k) => {
    const v = sp.byCat.get(k.category as Category) ?? 0;
    const said = FOOD_OUT.includes(k.word) ? 'food' : CAT_NAME[k.category] ?? k.word;
    return v > 0 ? `${money(v)} on ${said} ${range.words}${part}.` : `Nothing on ${said} ${range.words}${part}.`;
  });
  const extra: string[] = [];
  if (view.part) extra.push(askCopy.heldNote(formatDayMonth(view.from)));
  if (kinds.length === 1 && range.key === 'this_month') {
    const s = shiftMonths(monthStart(snap.today), -1);
    const days = Math.round((Date.parse(snap.today) - Date.parse(monthStart(snap.today))) / 86_400_000);
    const to = addDays(s, days) > monthEnd(s) ? monthEnd(s) : addDays(s, days);
    // (Only when Stash saw all of those days last month: a part it could not see is no "less than".)
    if (held <= s) {
      const now = sp.byCat.get(kinds[0].category as Category) ?? 0;
      const before = spendingBetween(state, snap, s, to).byCat.get(kinds[0].category as Category) ?? 0;
      if (now !== before) extra.push(`That's ${money(Math.abs(now - before))} ${now > before ? 'more' : 'less'} than the same days last month (${money(before)}).`);
    }
  }
  if (kinds.some((k) => FOOD_OUT.includes(k.word))) extra.push(askCopy.FOOD_TOGETHER);
  return { text: [lines.join('\n'), extra.join(' ')].filter(Boolean).join('\n\n') };
}

const WHERE_GOES = /\b(?:where (?:is|does|did|has|do) (?:all |most |all of |most of )?(?:my|the|me) money (?:actually |really |even )?(?:go|going|gone|went)|where (?:am i|do i|did i) spend(?:ing)? (?:the )?most|where (?:am i|do i) spending|what (?:do|did|am) i spend(?:ing)? (?:the )?most (?:money )?on|(?:biggest|top|main|largest) (?:spending )?(?:categories|kinds|areas|things i spend on)|spending (?:by|per) (?:category|kind)|break ?down (?:of )?(?:my )?spending|what (?:am i|do i|did i) spend(?:ing)? (?:all )?my money on|where did my money go)\b/;

/** "where is my money actually going", "what are my biggest spending categories this month": spending by kind in a period (this month unless named). */
export function breakdownReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  if (!WHERE_GOES.test(t) || /\b(?:should|cut|usually|normally|average|compared?|than|why)\b/.test(t)) return null;
  const p = periodOf(raw) ?? { key: 'this_month' as const };
  const range = periodRange(p, snap);
  if (!range) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const sp = spendingBetween(state, snap, view.from, range.to);
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  const rows = [...sp.byCat.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return { text: [askCopy.nothingSpent(words), view.part ? askCopy.heldNote(formatDayMonth(view.from)) : null].filter(Boolean).join(' ') };
  const shown = rows.slice(0, 6);
  const rest = rows.slice(6).reduce((s, [, v]) => s + v, 0);
  const lines = shown.map(([c, v]) => `${askCopy.capital(CAT_NAME[c] ?? c.toLowerCase())} ${money(v)}`);
  if (rest > 0) lines.push(`Everything else ${money(rest)}`);
  const everyday = rows.filter(([c]) => c !== 'Bills' && c !== 'Housing');
  const top = everyday[0];
  const text = askCopy.breakdown(words, lines, money(sp.total), top ? { what: CAT_NAME[top[0]] ?? top[0].toLowerCase(), amount: money(top[1]) } : null);
  return { text: view.part ? `${text}\n\n${askCopy.heldNote(formatDayMonth(view.from))}` : text };
}

/** Today and the week as the fixed replies give them: capped by the money in their current accounts (then a locked topic). */
function dayOf(state: UserState, snap: Snapshot): { day: Snapshot['day']; cap?: number } {
  const capped = capByBalance(state, snap.day);
  return capped.cap !== undefined ? { day: capped.day, cap: capped.cap } : { day: snap.day };
}
/** A today or week answer: locked and with the cap line when the balance capped it, exactly as the spend_today and week_status replies. */
function dayReply(text: string, cap: number | undefined): CodeReply {
  return cap !== undefined ? { text: `${text}\n${balanceCapLine(cap)}`, lock: 'balance' } : { text };
}

// (A total: "how much". "what did I spend today" asks for the payments, which the spend list answers by code, payees named as before.)
const SPENT_TODAY = /\b(?:how much (?:have i|did i|i'?ve|i have|ive) (?:spent|spend|blown|blew|gone through)|how much (?:is|was) my (?:spend|spending)|what'?s my (?:total )?(?:spend|spending) (?:so far )?today|total (?:spent|spend|spending) today)\b/;

/** "how much have I spent today (then)": today's total first, then what is left for today. */
export function todaySpentReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  const p = periodOf(raw);
  if (!SPENT_TODAY.test(t) || !p || !('key' in p) || p.key !== 'today' || kindsOf(raw).length > 0) return null;
  if (/\b(?:should|could|enough|normal|usual|compared?|than|why|afford)\b/.test(t)) return null;
  const { day: d, cap } = dayOf(state, snap);
  // (To the penny: "how much have I spent today" is asked to add up what they logged, £4.50 and £8 make £12.50, never "£13". The
  // payments themselves are not listed: "what did I spend today" is the spend list's, which names payees the private way.)
  return dayReply(askCopy.spentToday(formatExact(d.spentToday), [], d.spentToday > d.allowanceToday ? { over: formatExact(d.spentToday - d.allowanceToday) } : { left: formatExact(Math.max(0, d.allowanceToday - d.spentToday)) }), cap);
}

const LEFT_WEEK = /^(?:and |so |ok )?(?:how much (?:is |have i got |do i have |have i |money is |money have i got |can i still spend|more can i spend)?(?:left|remaining)?|what'?s left|what have i got left|how much more can i spend|how much can i still spend)(?: to spend| of my (?:budget|week|weekly amount|weekly budget))?(?: this week| for the week| for this week)?$/;

/** "how much is left this week": what is left first (never "£0 of £197 spent", which leaves them to subtract). */
export function weekLeftReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  if (!/\b(?:left|remaining|still spend|more can i spend)\b/.test(t) || !LEFT_WEEK.test(t)) return null;
  const p = periodOf(raw);
  if (p && !('key' in p && p.key === 'this_week')) return null;
  if (!p && !/\bweek\b/.test(t)) return null;
  const { day: d, cap } = dayOf(state, snap);
  const spent = d.spentBeforeToday + d.spentToday;
  const days = d.daysLeftIncludingToday;
  if (d.remainingWeek < 0) return dayReply(askCopy.weekOver(money(-d.remainingWeek), money(spent), money(snap.plan.available), snap.plan.prorated), cap);
  const perDay = days > 0 ? Math.floor(d.remainingWeek / days / 100) * 100 : 0;
  return dayReply(askCopy.weekLeft(money(d.remainingWeek), perDay > 0 ? money(perDay) : null, money(spent), money(snap.plan.available), snap.plan.prorated, days), cap);
}

const GOAL_ASK = /\b(?:goal|saved|save|saving|savings|track|target|left|more|need|to go|reach|hit|make it|get there|doing|going|how much|progress|put away|on course|done)\b/;
const GOAL_CHANGE = /\b(?:cancel|delete|remove|scrap|drop|change|set|edit|rename|top up|add|move|pause|stop|start|create|new)\b/;
/**
 * Review fix 1 (finding 7): a question about spending ON the thing a goal is named after ("how much did I spend on my holiday", "how much
 * did the holiday cost me") is not about the goal: the goal answer is only for saved, to go, on track, a week's amount, when.
 */
const NOT_THE_GOAL = /\b(?:spen[dt]|spending|cost|costs|costing|paid|bought|buy|price|afford|blow|blew|booked|booking|flights?|hotels?|tickets?|card|put (?:it |that |this )?on)\b/;

/** ONE goal: "am I on track for italy", "how much have I saved for italy", "how much left on the other goal", "how is my Holiday goal doing". */
export function goalReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  if (!GOAL_ASK.test(t) || GOAL_CHANGE.test(t) || NOT_THE_GOAL.test(t)) return null;
  const g = oneGoalAsked(raw, state);
  if (!g) return null;
  return { text: goalText(g, t, snap.today) };
}

function goalText(g: Goal, t: string, today: IsoDay): string {
  const toGo = Math.max(0, g.target - g.saved);
  const by = g.targetDate ? formatDayMonth(g.targetDate) : null;
  if (toGo === 0) return askCopy.goalDone(g.name, money(g.saved), money(g.target));
  const facts = askCopy.goalFacts(money(g.saved), money(g.target), by);
  // (Review fix 1, finding 10: a paused goal is not being added to, so no pace; a goal whose day has passed has no track left to be on.)
  if (g.status === 'paused') return [askCopy.goalPaused(g.name, money(toGo)), facts].join('\n\n');
  if (g.targetDate && g.targetDate < today) return [askCopy.goalPast(g.name, by!, money(toGo)), askCopy.goalFacts(money(g.saved), money(g.target), null)].join('\n\n');
  const pace = goalPace(g, today);
  const paceLine = pace && by ? (pace.onTrack
    ? askCopy.goalOnPace(money(g.weeklyContribution), by)
    : askCopy.goalOffPace(money(g.weeklyContribution), money(pace.projected), pace.neededPerWeek !== null ? money(pace.neededPerWeek) : null)) : null;
  let lead: string;
  if (/\b(?:track|on course|make it|get there|hit it|reach|on target|enough|in time)\b/.test(t)) {
    if (!pace || !by) lead = askCopy.goalNoDate(g.name, money(toGo));
    else return [pace.onTrack ? askCopy.goalTrackYes(g.name, money(g.weeklyContribution), money(g.target), by) : askCopy.goalTrackNo(g.name, money(g.weeklyContribution), money(pace.projected), by, money(Math.max(0, g.target - pace.projected)), money(g.target)),
      pace.onTrack ? facts : [facts, pace.neededPerWeek !== null ? askCopy.goalNeed(money(pace.neededPerWeek)) : null].filter(Boolean).join(' ')].join('\n\n');
  } else if (/\b(?:each|a|per|every) week\b|\bweekly\b/.test(t) && /\b(?:need|should|have to|put away|save|saving)\b/.test(t)) {
    if (!pace || pace.neededPerWeek === null || !by) return [askCopy.goalLeft(g.name, money(toGo)), facts].join('\n\n');
    return [askCopy.goalNeedLead(money(pace.neededPerWeek), g.name, money(g.target), by), askCopy.goalNowPace(money(g.weeklyContribution), money(pace.projected))].join('\n\n');
  } else if (/\b(?:left|more|to go|still need|remaining|how far|need)\b/.test(t)) lead = askCopy.goalLeft(g.name, money(toGo));
  else if (/\b(?:saved|have i got|put in|in it|so far)\b/.test(t)) lead = askCopy.goalSaved(g.name, money(g.saved), money(g.target));
  else lead = askCopy.goalStatus(g.name, money(g.saved), money(g.target), money(toGo));
  return [lead, [facts, paceLine].filter(Boolean).join(' ')].join('\n\n');
}

const PAY_TALK = /\b(?:paid|payday|pay day|salary|wages?|income|pay)\b/i;
/** A day said in a message ("Mon 30 Nov", "30 Nov", "tomorrow"): "before then" points at the pay day only when Stash named its day. */
const A_DAY = /\b(?:\d{4}-\d{2}-\d{2}|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w* \d{1,2} [A-Z][a-z]{2}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*|tomorrow|on (?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/;

/**
 * "any bills before then?" (after the pay day was said), "what's due before payday": the bills between now and the next pay. It names
 * the pay day, which private mode keeps behind the link with the rest of their income (review fix 1: lock 'income').
 */
export function billsBeforePayReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  const p = periodOf(raw);
  if (!p || !('key' in p) || p.key !== 'before_pay') return null;
  if (!/\b(?:bills?|due|coming out|direct debits?|anything|payments?|go out|going out|leave|leaving|come out|owe)\b/.test(t) && !/^(?:and |any )?(?:before|till|until) then$/.test(t)) return null;
  if (/\b(?:afford|enough|left|should|could|spend)\b/.test(t)) return null;
  // "before then" is the pay day only when Stash's last message was about pay.
  if (/\bthen\b/.test(t)) {
    const last = [...(state.outbox ?? [])].reverse().find((m) => m.kind !== 'system');
    // (Review fix 1, self-attack: a question about one payment that says "income" is not the pay day; Stash must have said WHEN pay is.)
    if (!last || !PAY_TALK.test(last.text) || !A_DAY.test(last.text)) return null;
  }
  const pay = nextPayOf(snap);
  if (!pay) return null;
  const before = billDatesUntil(snap, addDays(pay.on, -1));
  const after = billDatesUntil(snap, addDays(pay.on, 3)).filter((b) => b.iso >= pay.on);
  return { lock: 'income', text: askCopy.billsBeforePay(formatDayShort(pay.on), before.map((b) => `${b.what} ${billAmount(b.amount)}, ${formatDayShort(b.iso)}`),
    before.length > 1 ? money(before.reduce((s, b) => s + b.amount, 0)) : null, after.map((b) => `${b.what} ${billAmount(b.amount)} on ${formatDayShort(b.iso)}`)) };
}

/**
 * "how much have I even got", "how much money have I got": what is left to spend (today and the week, capped by the balance as the
 * fixed replies are). The router adds what is in the accounts behind the balance lock (router.ts askedAnswerTurn).
 */
export function gotLead(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const t = tidyAsk(raw);
  if (!/^(?:and |but )?how much (?:money )?(?:have i|do i have|i have|i'?ve|have i) (?:even |actually |really |honestly |realistically |actually even )?(?:got|have)?(?: then)?$/.test(t)) return null;
  if (!/\b(?:even|actually|really|honestly|realistically|money)\b/.test(t)) return null;
  const { day: d, cap } = dayOf(state, snap);
  return dayReply(askCopy.gotLead(money(Math.max(0, d.allowanceToday - d.spentToday)), d.remainingWeek >= 0 ? money(d.remainingWeek) : null), cap);
}

/**
 * Review fix 1 (finding 8): what Stash's last message was a figure FOR. Only a today figure (what can I spend today, today's total, a
 * spend just logged) or a this-week figure (what is left, the week's status) can be judged; anything else ("£330 on food last month",
 * a goal, a balance) cannot be judged from today and the week, so it is not.
 */
function lastFigureOf(text: string): 'today' | 'week' | null {
  const flat = text.replace(/[*_]/g, '').trim();
  const first = flat.split(/\n|(?<=[.!?])\s/)[0] ?? '';
  if (!/[£$€₦]\s?\d/.test(flat)) return null;
  if (/\b(?:month|last week|yesterday|goal|saved|account|balance|bills?)\b/i.test(first)) return null;
  if (/^Got it, [£$€₦]\d/.test(first)) return 'today';
  if (/\bon [a-z]/i.test(first) && !/^You've spent/.test(first)) return null; // a kind of spending ("£12 on food today"): not the day
  if (/\b(?:to spend today|left to spend today|left for today|spent today|over today's)\b/i.test(first)) return 'today';
  if (/\b(?:left this week|past this week's amount|of this week's amount|spent since you joined|spent this week|Nothing left this week)\b/i.test(first)
    || /\bof [£$€₦][\d,.]+ spent\b/i.test(first)) return 'week';
  return null;
}

/** "is that bad?" right after a today or this-week figure: judged on THAT figure. After anything else: plainly, it cannot judge it. */
export function judgeReply(raw: string, state: UserState, snap: Snapshot, now: Date): CodeReply | null {
  const t = normaliseText(raw).replace(/[?!.]+/g, '').trim();
  if (!/^(?:so |and |but |hmm )?(?:is|was|isnt|isn't) (?:that|it|this) (?:bad|good|ok|okay|alright|too much|a lot|normal|fine)$/.test(t)) return null;
  const last = [...(state.outbox ?? [])].reverse().find((m) => m.kind !== 'system');
  if (!last || now.getTime() - Date.parse(last.at) > 30 * 60_000) return null;
  const about = lastFigureOf(last.text);
  if (!about) return { text: askCopy.CANT_JUDGE };
  const { day: d, cap } = dayOf(state, snap);
  if (about === 'week') {
    if (d.remainingWeek < 0) return dayReply(askCopy.judgeOverWeek(money(-d.remainingWeek)), cap);
    return dayReply(askCopy.judgeWeekFine(money(d.spentBeforeToday + d.spentToday), money(snap.plan.available), money(d.remainingWeek)), cap);
  }
  if (d.remainingWeek < 0) return dayReply(askCopy.judgeOverWeek(money(-d.remainingWeek)), cap);
  // (Today's figures to the penny, as the today answer gives them: £12.50 spent is never "£13" here.)
  if (d.spentToday > d.allowanceToday) return dayReply(askCopy.judgeOverToday(formatExact(d.spentToday - d.allowanceToday), money(d.remainingWeek)), cap);
  return dayReply(askCopy.judgeFine(formatExact(d.spentToday), formatExact(d.allowanceToday - d.spentToday), money(d.remainingWeek)), cap);
}

const COMPARE_ACCOUNTS = /^(?:so |and |ok )?(?:which|what) (?:account|bank|one|of them|of my accounts)(?: of them)? (?:has|is|holds|got|has got) (?:the )?(most|least|more|less|biggest|smallest|lowest|highest)(?: money| in it| balance)?$|^where(?:'s| is) (?:the )?(most|least) (?:money|cash)$/;

/**
 * "which account has the most", "which one has less" (after the accounts list). BALANCE_ENABLED only; always the balance lock.
 * Review fix 1 (finding 3): ranked only among accounts in their own currency that hold money (an account in another currency is named
 * apart in its own currency; an overdrawn one is said as overdrawn; cards owe, so they are not in it), with the accounts reply's own
 * "as of". "which one" needs the accounts list to be the latest list Stash sent (not the goals).
 */
export function accountCompareReply(raw: string, state: UserState, now: Date): CodeReply | null {
  if (!balanceOn() || !ask(raw)) return null;
  const t = tidyAsk(raw);
  const m = COMPARE_ACCOUNTS.exec(t);
  if (!m) return null;
  if (/\b(?:one|of them)\b/.test(t) && !/\b(?:account|bank)\b/.test(t)) {
    const lists = [...(state.outbox ?? [])].reverse().slice(0, 8);
    const accounts = lists.findIndex((x) => /^Your accounts:/m.test(x.text) || /\bhas £[\d,.]+ \(as of/.test(x.text));
    const goals = lists.findIndex((x) => /^Your goals:/m.test(x.text));
    if (accounts < 0 || (goals >= 0 && goals < accounts)) return null;
  }
  const b = balancesOf(state);
  const own = state.profile.currency ?? 'GBP';
  const accounts = b.rows.filter((r) => !r.card);
  const ownRows = accounts.filter((r) => r.currency === own);
  const holding = ownRows.filter((r) => r.balance >= 0);
  const overdrawn = ownRows.filter((r) => r.balance < 0);
  const foreign = accounts.filter((r) => r.currency !== own);
  if (holding.length === 0 || ownRows.length < 2) return null;
  const most = /most|more|biggest|highest/.test(m[1] ?? m[2] ?? '');
  const sorted = [...holding].sort((x, y) => (most ? y.balance - x.balance : x.balance - y.balance));
  const name = (r: BalanceRow) => `${r.bank === 'your bank' ? '' : `${r.bank} `}${safeAccountName(r.account)}`;
  const amount = (r: BalanceRow) => accountAmount({ balance: r.balance, own: r.currency === own, currency: r.currency });
  const asOf = balancesAsOf(state, now);
  return {
    lock: 'balance',
    text: askCopy.accountCompare({
      top: name(sorted[0]), amount: amount(sorted[0]), most, asOf: asOf ?? null,
      rest: sorted.slice(1).map((r) => `${name(r)} ${amount(r)}`),
      overdrawn: overdrawn.map((r) => ({ name: name(r), amount: amount(r) })),
      foreign: foreign.map((r) => `${name(r)} ${amount(r)}`), foreignCurrencies: [...new Set(foreign.map((r) => r.currency))],
      hasCard: b.rows.some((r) => r.card),
    }),
  };
}

/** Review fix 1 (finding 2): only a question about money in against money out ("am I spending more than I earn", "why am I always broke"). */
const IN_VS_OUT = /\b(?:spend(?:ing)? more than i (?:earn|make|get paid|get|bring in|have coming in)|(?:earn|make|earning|making) (?:less|more) than i spend|earn(?:ing)? (?:vs|versus|against|compared to|compared with) (?:what i )?spen[dt]|money in (?:vs|versus|and|against|compared to) (?:money )?(?:out|spending)|in (?:vs|versus) out|living beyond my means|where does my (?:pay|salary|wage|wages) go|why (?:am i|do i|i'?m|im) (?:always |so |still |constantly |forever )?(?:broke|skint)|how come (?:i'?m|i am|im) (?:always |so |still )?(?:broke|skint))\b/;

/**
 * "am I spending more than I earn", "why am I always broke": money in beside spending, a month at a time, by the engine. Money in is a
 * locked topic: in private mode the whole answer goes behind the link, as the money-in breakdown does (lock 'income').
 */
export function inVsOutReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !IN_VS_OUT.test(tidyAsk(raw))) return null;
  const ms = monthStart(snap.today);
  const held = heldFrom(state, snap);
  const rows: string[] = [];
  for (const back of [2, 1]) {
    const start = shiftMonths(ms, -back);
    const view = seen({ from: start, to: monthEnd(start) }, held);
    if (!view) continue;
    const sp = spendingBetween(state, snap, view.from, monthEnd(start));
    const inn = moneyInBetween(state, snap, view.from, monthEnd(start));
    if (sp.total === 0 && inn === 0) continue;
    const label = `${MONTH_NAMES[Number(start.slice(5, 7)) - 1]}${view.part ? ` (from ${formatDayMonth(view.from)})` : ''}`;
    rows.push(askCopy.inOutRow(label, money(inn), money(sp.total), sp.total > inn));
  }
  const nowView = seen({ from: ms, to: snap.today }, held);
  if (nowView) {
    const now = spendingBetween(state, snap, nowView.from, snap.today);
    rows.push(askCopy.inOutRow(`${MONTH_NAMES[Number(ms.slice(5, 7)) - 1]} so far`, money(moneyInBetween(state, snap, nowView.from, snap.today)), money(now.total), false, true));
  }
  const now = spendingBetween(state, snap, nowView?.from ?? ms, snap.today);
  const pay = nextPayOf(snap);
  const bills = now.total - now.everyday;
  return { lock: 'income', text: askCopy.inVsOut(rows, pay ? formatDayShort(pay.on) : null, bills > 0 ? money(bills) : null) };
}

/**
 * The code answer for a question, if one fits (the order matters: one goal before the week, before payday before the bills list…).
 * Reads only. "is that bad?" is judged by code only when no model is asked (`withModel` false) or its answer was not usable.
 */
export function codeAnswer(raw: string, state: UserState, snap: Snapshot, now: Date, withModel: boolean): CodeReply | null {
  return goalReply(raw, state, snap) ?? billsBeforePayReply(raw, state, snap) ?? todaySpentReply(raw, state, snap) ?? weekLeftReply(raw, state, snap)
    ?? kindPeriodReply(raw, state, snap) ?? breakdownReply(raw, state, snap) ?? inVsOutReply(raw, state, snap)
    ?? (withModel ? null : judgeReply(raw, state, snap, now));
}

export const _test = { periodRange, bold, plural, lastFigureOf };

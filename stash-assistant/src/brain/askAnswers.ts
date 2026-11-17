// Conversation push (17 Nov 2026, tester D). Answers worked out by code for the questions the fixed replies got wrong: a kind of spending
// in a named period, where the money went, today's total, what is left this week, ONE goal (and whether it is on track), the bills due
// before payday, "how much have I even got", and (with no model) "is that bad?". Each one says the period it is about and leads with
// exactly what was asked. They are what the catalogue's new sentences run (brain/commandList.ts), and the answer when no model reads the
// question (the rules' fallback). Every figure is the engine's (openChat.ts spendingBetween, the day and the week, the goals); nothing
// here logs, saves or changes anything. Null: not this question, and the text goes on as before.
import type { Category, IsoDay, Pence, Snapshot, UserState } from '../types';
import { addDays, formatDayMonth, formatDayShort } from '../clock';
import { billAmount, bold, money, plural } from '../copy/format';
import { formatExact } from '../money';
import { planOn } from './planTurn';
import { normaliseText } from './rules';
import { billDatesUntil, goalPace, moneyInBetween, nextPayOf, spendingBetween } from './openChat';
import { balancesOf } from '../bank/balances';
import { balanceOn } from '../features';
import { safeAccountName } from './../copy/balance';
import { correctionShape, followUpShape, kindsOf, oneGoalAsked, periodOf, questionShape, tidyAsk, type PeriodKey } from './askRead';
import * as askCopy from '../copy/ask';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A figure typed by the person: these questions never carry one (a figure is a spend, a goal top-up or a price: other handlers). */
const TYPED_FIGURE = /\d/;

function asks(raw: string): boolean {
  return questionShape(raw) || followUpShape(raw) || correctionShape(raw);
}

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

/** A spending period as days, with how a reply names it. Null for "before payday" (not a spending period). */
export function periodRange(p: { key: PeriodKey } | { month: number }, snap: Snapshot): { from: IsoDay; to: IsoDay; words: string; key: PeriodKey | 'month' } | null {
  const today = snap.today;
  const ms = monthStart(today);
  if ('month' in p) {
    const now = Number(today.slice(5, 7));
    if (p.month === now) return { from: ms, to: today, words: 'this month so far', key: 'this_month' };
    const back = (now - p.month + 12) % 12;
    const start = shiftMonths(ms, -back);
    return { from: start, to: monthEnd(start), words: `in ${MONTH_NAMES[p.month - 1]}`, key: 'month' };
  }
  switch (p.key) {
    case 'today': return { from: today, to: today, words: 'today', key: p.key };
    case 'yesterday': { const y = addDays(today, -1); return { from: y, to: y, words: 'yesterday', key: p.key }; }
    case 'this_week': return { from: snap.plan.weekStart, to: today, words: 'this week so far', key: p.key };
    case 'last_week': return { from: addDays(snap.plan.weekStart, -7), to: addDays(snap.plan.weekStart, -1), words: 'last week', key: p.key };
    case 'this_month': return { from: ms, to: today, words: 'this month so far', key: p.key };
    case 'last_month': { const s = shiftMonths(ms, -1); return { from: s, to: monthEnd(s), words: `last month (${MONTH_NAMES[Number(s.slice(5, 7)) - 1]})`, key: p.key }; }
    case 'same_days_last_month': {
      const s = shiftMonths(ms, -1);
      const days = Math.round((Date.parse(today) - Date.parse(ms)) / 86_400_000);
      const to = addDays(s, days) > monthEnd(s) ? monthEnd(s) : addDays(s, days);
      return { from: s, to, words: `the same days last month (${formatDayMonth(s)} to ${formatDayMonth(to)})`, key: p.key };
    }
    case 'before_pay': return null;
  }
}

/** How a category is said back: the word they used when it is the category's own, else the category's plain name. */
const CAT_NAME: Record<string, string> = { Food: 'food', Transport: 'transport', Shopping: 'shopping', Entertainment: 'going out', Health: 'health', Subscriptions: 'subscriptions', Bills: 'bills', Housing: 'rent and housing', Other: 'other things' };

/**
 * "how much on shopping this month", "what did I blow on eating out this month", "food last month?": each kind named, in the period named.
 * With a plan in use, "this week" is the plan's own answer (planTurn), so it is left to it.
 */
export function kindPeriodReply(raw: string, state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw) || !asks(raw)) return null;
  const t = tidyAsk(raw);
  if (!/\b(?:spen[dt]|spending|blow|blew|blown|cost|go(?:ne)? on|went on|paid|how much|what did|what have|on)\b/.test(t)) return null;
  if (/\b(?:afford|budget for|left for|limit|set|cut|target)\b/.test(t)) return null;
  const kinds = kindsOf(raw).filter((k) => k.category !== 'Bills' && k.category !== 'Housing');
  const p = periodOf(raw);
  if (kinds.length === 0 || kinds.length > 3 || !p) return null;
  const range = periodRange(p, snap);
  if (!range) return null;
  if (range.key === 'this_week' && planOn()) return null;
  const sp = spendingBetween(state, snap, range.from, range.to);
  const lines = kinds.map((k) => {
    const v = sp.byCat.get(k.category as Category) ?? 0;
    const said = k.word === 'eating out' || k.word === 'restaurants' || k.word === 'takeaways' || k.word === 'takeaway' || k.word === 'coffee' ? 'food' : CAT_NAME[k.category] ?? k.word;
    return v > 0 ? `${money(v)} on ${said} ${range.words}.` : `Nothing on ${said} ${range.words}.`;
  });
  const extra: string[] = [];
  if (kinds.length === 1 && range.key === 'this_month') {
    const s = shiftMonths(monthStart(snap.today), -1);
    const days = Math.round((Date.parse(snap.today) - Date.parse(monthStart(snap.today))) / 86_400_000);
    const to = addDays(s, days) > monthEnd(s) ? monthEnd(s) : addDays(s, days);
    const now = sp.byCat.get(kinds[0].category as Category) ?? 0;
    const before = spendingBetween(state, snap, s, to).byCat.get(kinds[0].category as Category) ?? 0;
    if (now !== before) extra.push(`That's ${money(Math.abs(now - before))} ${now > before ? 'more' : 'less'} than the same days last month (${money(before)}).`);
  }
  if (kinds.some((k) => ['eating out', 'restaurants', 'takeaways', 'takeaway', 'coffee'].includes(k.word))) extra.push(askCopy.FOOD_TOGETHER);
  return [lines.join('\n'), extra.join(' ')].filter(Boolean).join('\n\n');
}

const WHERE_GOES = /\b(?:where (?:is|does|did|has|do) (?:all )?(?:my|the|me) money (?:actually |really |even )?(?:go|going|gone|went)|where (?:am i|do i|did i) spend(?:ing)? (?:the )?most|where (?:am i|do i) spending|what (?:do|did|am) i spend(?:ing)? (?:the )?most (?:money )?on|(?:biggest|top|main|largest) (?:spending )?(?:categories|kinds|areas|things i spend on)|spending (?:by|per) (?:category|kind)|break ?down (?:of )?(?:my )?spending|what (?:am i|do i|did i) spend(?:ing)? (?:all )?my money on|where did my money go)\b/;

/** "where is my money actually going", "what are my biggest spending categories this month": spending by kind in a period (this month unless named). */
export function breakdownReply(raw: string, state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw)) return null;
  const t = tidyAsk(raw);
  if (!WHERE_GOES.test(t)) return null;
  const p = periodOf(raw) ?? { key: 'this_month' as const };
  const range = periodRange(p, snap);
  if (!range) return null;
  const sp = spendingBetween(state, snap, range.from, range.to);
  const rows = [...sp.byCat.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return askCopy.nothingSpent(range.words);
  const shown = rows.slice(0, 6);
  const rest = rows.slice(6).reduce((s, [, v]) => s + v, 0);
  const lines = shown.map(([c, v]) => `${askCopy.capital(CAT_NAME[c] ?? c.toLowerCase())} ${money(v)}`);
  if (rest > 0) lines.push(`Everything else ${money(rest)}`);
  const everyday = rows.filter(([c]) => c !== 'Bills' && c !== 'Housing');
  const top = everyday[0];
  return askCopy.breakdown(range.words, lines, money(sp.total), top ? { what: CAT_NAME[top[0]] ?? top[0].toLowerCase(), amount: money(top[1]) } : null);
}

// (A total: "how much". "what did I spend today" asks for the payments, which the spend list answers by code, payees named as before.)
const SPENT_TODAY = /\b(?:how much (?:have i|did i|i'?ve|i have|ive) (?:spent|spend|blown|blew|gone through)|how much (?:is|was) my (?:spend|spending)|what'?s my (?:total )?(?:spend|spending) (?:so far )?today|total (?:spent|spend|spending) today)\b/;

/** "how much have I spent today (then)": today's total first, what it was on, then what is left for today. */
export function todaySpentReply(raw: string, state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw) || !asks(raw)) return null;
  const t = tidyAsk(raw);
  const p = periodOf(raw);
  if (!SPENT_TODAY.test(t) || !p || !('key' in p) || p.key !== 'today' || kindsOf(raw).length > 0) return null;
  const d = snap.day;
  // (To the penny: "how much have I spent today" is asked to add up what they logged, £4.50 and £8 make £12.50, never "£13". The
  // payments themselves are not listed: "what did I spend today" is the spend list's, which names payees the private way.)
  void state;
  return askCopy.spentToday(formatExact(d.spentToday), [], d.spentToday > d.allowanceToday ? { over: formatExact(d.spentToday - d.allowanceToday) } : { left: formatExact(Math.max(0, d.allowanceToday - d.spentToday)) });
}

const LEFT_WEEK = /^(?:and |so |ok )?(?:how much (?:is |have i got |do i have |have i |money is |money have i got |can i still spend|more can i spend)?(?:left|remaining)?|what'?s left|what have i got left|how much more can i spend|how much can i still spend)(?: to spend| of my (?:budget|week|weekly amount))?(?: this week| for the week| for this week)?$/;

/** "how much is left this week": what is left first (never "£0 of £197 spent", which leaves them to subtract). */
export function weekLeftReply(raw: string, _state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw)) return null;
  const t = tidyAsk(raw);
  if (!/\b(?:left|remaining|still spend|more can i spend)\b/.test(t) || !LEFT_WEEK.test(t)) return null;
  const p = periodOf(raw);
  if (p && !('key' in p && p.key === 'this_week')) return null;
  if (!p && !/\bweek\b/.test(t)) return null;
  const d = snap.day;
  const spent = d.spentBeforeToday + d.spentToday;
  const days = d.daysLeftIncludingToday;
  if (d.remainingWeek < 0) return askCopy.weekOver(money(-d.remainingWeek), money(spent), money(snap.plan.available), snap.plan.prorated);
  const perDay = days > 0 ? Math.floor(d.remainingWeek / days / 100) * 100 : 0;
  return askCopy.weekLeft(money(d.remainingWeek), perDay > 0 ? money(perDay) : null, money(spent), money(snap.plan.available), snap.plan.prorated, days);
}

const GOAL_ASK = /\b(?:goal|saved|save|saving|savings|track|target|left|more|need|to go|reach|hit|make it|get there|doing|going|how much|progress|put away|on course|done)\b/;
const GOAL_CHANGE = /\b(?:cancel|delete|remove|scrap|drop|change|set|edit|rename|top up|add|move|pause|stop|start|create|new)\b/;

/** ONE goal: "am I on track for italy", "how much have I saved for italy", "how much left on the other goal", "how is my Holiday goal doing". */
export function goalReply(raw: string, state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw) || !asks(raw)) return null;
  const t = tidyAsk(raw);
  if (!GOAL_ASK.test(t) || GOAL_CHANGE.test(t)) return null;
  const g = oneGoalAsked(raw, state);
  if (!g) return null;
  const toGo = Math.max(0, g.target - g.saved);
  const by = g.targetDate ? formatDayMonth(g.targetDate) : null;
  if (toGo === 0) return askCopy.goalDone(g.name, money(g.saved), money(g.target));
  const pace = goalPace(g, snap.today);
  const paceLine = pace && by ? (pace.onTrack
    ? askCopy.goalOnPace(money(g.weeklyContribution), by)
    : askCopy.goalOffPace(money(g.weeklyContribution), money(pace.projected), pace.neededPerWeek !== null ? money(pace.neededPerWeek) : null)) : null;
  const facts = askCopy.goalFacts(money(g.saved), money(g.target), by);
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

/** "any bills before then?" (after the pay day was said), "what's due before payday": the bills between now and the next pay. */
export function billsBeforePayReply(raw: string, state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw)) return null;
  const t = tidyAsk(raw);
  const p = periodOf(raw);
  if (!p || !('key' in p) || p.key !== 'before_pay') return null;
  if (!/\b(?:bills?|due|coming out|direct debits?|anything|payments?|go out|going out|leave|leaving|come out|owe)\b/.test(t) && !/^(?:and |any )?(?:before|till|until) then$/.test(t)) return null;
  // "before then" is the pay day only when Stash's last message was about pay.
  if (/\bthen\b/.test(t)) {
    const last = [...(state.outbox ?? [])].reverse().find((m) => m.kind !== 'system');
    if (!last || !PAY_TALK.test(last.text)) return null;
  }
  const pay = nextPayOf(snap);
  if (!pay) return null;
  const before = billDatesUntil(snap, addDays(pay.on, -1));
  const after = billDatesUntil(snap, addDays(pay.on, 3)).filter((b) => b.iso >= pay.on);
  return askCopy.billsBeforePay(formatDayShort(pay.on), before.map((b) => `${b.what} ${billAmount(b.amount)}, ${formatDayShort(b.iso)}`),
    before.length > 1 ? money(before.reduce((s, b) => s + b.amount, 0)) : null, after.map((b) => `${b.what} ${billAmount(b.amount)} on ${formatDayShort(b.iso)}`));
}

/** "how much have I even got", "how much money have I got": what is left to spend, then (balances on) what is in the accounts. */
export function gotLead(raw: string, snap: Snapshot): string | null {
  const t = tidyAsk(raw);
  if (!/^(?:and |but )?how much (?:money )?(?:have i|do i have|i have|i'?ve|have i) (?:even |actually |really |honestly |realistically |actually even )?(?:got|have)?(?: then)?$/.test(t)) return null;
  if (!/\b(?:even|actually|really|honestly|realistically|money)\b/.test(t)) return null;
  const d = snap.day;
  return askCopy.gotLead(money(Math.max(0, d.allowanceToday - d.spentToday)), d.remainingWeek >= 0 ? money(d.remainingWeek) : null);
}

/** With no model only: "is that bad?" right after Stash spoke, judged from today and the week as they stand. */
export function judgeReply(raw: string, state: UserState, snap: Snapshot, now: Date): string | null {
  const t = normaliseText(raw).replace(/[?!.]+/g, '').trim();
  if (!/^(?:so |and |but |hmm )?(?:is|was|isnt|isn't) (?:that|it|this) (?:bad|good|ok|okay|alright|too much|a lot|normal|fine)$/.test(t)) return null;
  const last = [...(state.outbox ?? [])].reverse().find((m) => m.kind !== 'system');
  if (!last || now.getTime() - Date.parse(last.at) > 30 * 60_000) return null;
  const d = snap.day;
  if (d.remainingWeek < 0) return askCopy.judgeOverWeek(money(-d.remainingWeek));
  if (d.spentToday > d.allowanceToday) return askCopy.judgeOverToday(money(d.spentToday - d.allowanceToday), money(d.remainingWeek));
  return askCopy.judgeFine(money(d.spentToday), money(d.allowanceToday - d.spentToday), money(d.remainingWeek));
}

const COMPARE_ACCOUNTS = /^(?:so |and |ok )?(?:which|what) (?:account|bank|one|of them|of my accounts)(?: of them)? (?:has|is|holds|got|has got) (?:the )?(most|least|more|less|biggest|smallest|lowest|highest)(?: money| in it| balance)?$|^where(?:'s| is) (?:the )?(most|least) (?:money|cash)$/;

/**
 * "which account has the most", "which one has less" (after the accounts list): the accounts that hold money, most first (cards owe, so
 * they are not in it). BALANCE_ENABLED only. "which one" needs the accounts list to be the latest list Stash sent (not the goals).
 */
export function accountCompareReply(raw: string, state: UserState): string | null {
  if (!balanceOn() || TYPED_FIGURE.test(raw)) return null;
  const t = tidyAsk(raw);
  const m = COMPARE_ACCOUNTS.exec(t);
  if (!m) return null;
  if (/\b(?:one|of them)\b/.test(t) && !/\b(?:account|bank)\b/.test(t)) {
    const lists = [...(state.outbox ?? [])].reverse().slice(0, 8);
    const accounts = lists.findIndex((x) => /^Your accounts:/m.test(x.text) || /\bhas £[\d,.]+ \(as of/.test(x.text));
    const goals = lists.findIndex((x) => /^Your goals:/m.test(x.text));
    if (accounts < 0 || (goals >= 0 && goals < accounts)) return null;
  }
  const rows = balancesOf(state).rows.filter((r) => !r.card);
  if (rows.length < 2) return null;
  const most = /most|more|biggest|highest/.test(m[1] ?? m[2] ?? '');
  const sorted = [...rows].sort((a, b) => (most ? b.balance - a.balance : a.balance - b.balance));
  const name = (r: (typeof rows)[number]) => `${r.bank === 'your bank' ? '' : `${r.bank} `}${safeAccountName(r.account)}`;
  return askCopy.accountCompare(name(sorted[0]), formatExact(sorted[0].balance), most, sorted.slice(1).map((r) => `${name(r)} ${formatExact(r.balance)}`), balancesOf(state).rows.some((r) => r.card));
}

const IN_VS_OUT = /\b(?:(?:always |so )?broke|skint|spend(?:ing)? more than i (?:earn|make|get|bring in|have coming in)|earn(?:ing)? (?:vs|versus|against|compared to) (?:what i )?spen[dt]|money in (?:vs|versus|and|against) (?:money )?(?:out|spending)|living beyond my means|where does my (?:pay|salary|wage|wages) go)\b/;

/** "am I spending more than I earn", "why am I always broke": money in beside spending, a month at a time, by the engine. */
export function inVsOutReply(raw: string, state: UserState, snap: Snapshot): string | null {
  if (TYPED_FIGURE.test(raw) || !IN_VS_OUT.test(tidyAsk(raw))) return null;
  const ms = monthStart(snap.today);
  const rows: string[] = [];
  for (const back of [1, 2]) {
    const start = shiftMonths(ms, -back);
    const sp = spendingBetween(state, snap, start, monthEnd(start));
    const inn = moneyInBetween(state, snap, start, monthEnd(start));
    if (sp.total === 0 && inn === 0) continue;
    rows.push(askCopy.inOutRow(MONTH_NAMES[Number(start.slice(5, 7)) - 1], money(inn), money(sp.total), sp.total > inn));
  }
  const now = spendingBetween(state, snap, ms, snap.today);
  rows.push(askCopy.inOutRow(`${MONTH_NAMES[Number(ms.slice(5, 7)) - 1]} so far`, money(moneyInBetween(state, snap, ms, snap.today)), money(now.total), false, true));
  const pay = nextPayOf(snap);
  const bills = now.total - now.everyday;
  return askCopy.inVsOut(rows, pay ? formatDayShort(pay.on) : null, bills > 0 ? money(bills) : null);
}

/**
 * The code answer for a question, if one fits (the order matters: one goal before the week, before payday before the bills list…).
 * Reads only. `withModel`: "is that bad?" is the model's to judge when there is one.
 */
export function codeAnswer(raw: string, state: UserState, snap: Snapshot, now: Date, withModel: boolean): string | null {
  return goalReply(raw, state, snap) ?? billsBeforePayReply(raw, state, snap) ?? todaySpentReply(raw, state, snap) ?? weekLeftReply(raw, state, snap)
    ?? kindPeriodReply(raw, state, snap) ?? breakdownReply(raw, state, snap) ?? inVsOutReply(raw, state, snap)
    ?? (withModel ? null : judgeReply(raw, state, snap, now));
}

export const _test = { periodRange, bold, plural };

// Terra test (20 Nov 2026): data questions the model answered with figures that did not add up, or answered about another period or
// thing ("what was my most expensive day" said £59 then listed £64; "how does this week compare to my average" compared last week;
// "how much will i have left before payday" gave this week; "is my income down" gave spending; "im paid every 4 weeks, does my budget
// know that" got the week's status; "how long will my money last" said Stash cannot track it; "do i have any subscriptions" listed
// Klarna and insurance; "show me everything over 100 this month" was not understood; "netflix went up again" got three months of £13).
// Each is answered here by code, from the engine's own figures, model or not (router.ts runs firstDataAnswer before any model, as it does
// the pay day). Every list's lines add up to the figure it leads with; every answer says its period. Reads only: nothing is logged,
// saved or changed. Null: not this question, and the text goes on as before.
//
// The same gates as askAnswers.ts: the WHOLE text is the question (askWhole.ts shapes), a figure is never read as a question unless the
// shape takes one (the over-£X filter), and a locked topic (private mode) is said with its lock: single payments 'payments', money in and
// the pay day 'income', a balance 'balance'.
import { OCCURRENCES_PER_YEAR, type IsoDay, type Obligation, type Pence, type Snapshot, type Txn, type UserState } from '../types';
import { addDays, diffDays, formatDayMonth, formatDayShort } from '../clock';
import { billAmount, dueWhen, money, moneyLeft } from '../copy/format';
import { formatExact, floorToPound } from '../money';
import { obligationTxnIds } from '../engine/analyse';
import { isPersonToPerson, looksLikePerson, merchantName } from '../engine/normalise';
import { shapes, wholeAsk, wholeMatch } from './askWhole';
import { correctionShape, periodOf, tidyAsk } from './askRead';
import {
  ask, askBare, billsInPeriodReply, dayOf, followPeriodReply, shopReply, heldFrom, lineFormat, MONTH_NAMES, monthEnd, monthStart, notesFor, periodIn, periodRange, seen, seesMoneyIn, shiftMonths,
  type CodeReply,
} from './askAnswers';
import { billDatesUntil, moneyInBetween, nextPayOf, shownName, spendingBetween } from './openChat';
import { balancesOf } from '../bank/balances';
import { runwayOn } from './runwayTurn';
import { inBank, namedBank } from './bankScope';

// ---------------------------------------------------------------------------------------------------------------------------------
// "why is my daily amount so low": how the week was worked out (the fixed explain reply), model or not.
// ---------------------------------------------------------------------------------------------------------------------------------

const AMOUNT_WORD = "(?:daily |weekly |week'?s |today'?s |day'?s )?(?:budget|amount|allowance|spending money|limit|figure)";
const BUDGET_WHY_SHAPES = shapes([
  `(?:but |so |and )?why(?: is|'s| has) (?:my|the|this week'?s|today'?s) ${AMOUNT_WORD}(?: (?:so|this|that|too|really|gone|got|been|always|only|still))*(?: (?:low|small|little|tight|high|big|much|down|less))?(?: (?:this week|today|now))?`,
  `(?:but |so |and )?why (?:do|have) i (?:only )?(?:get|got|have) (?:so little|such a (?:low|small) (?:budget|amount))(?: (?:a day|a week|today|this week))?`,
  `(?:but |so |and )?how (?:is|did you work out|do you work out|was) my ${AMOUNT_WORD}(?: worked out| work out| calculated)?`,
]);

/** "why is my daily amount so low", "why is my budget so tight": the explain reply's question. (The router runs that reply.) */
export function budgetWhyAsked(raw: string): boolean {
  return wholeMatch(raw, BUDGET_WHY_SHAPES) && !/\d/.test(raw);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The most expensive day in a period (this month unless named).
// ---------------------------------------------------------------------------------------------------------------------------------

const TOP_DAY_SHAPES = shapes([
  `(?:and )?(?:what|which)(?:'s| was| is| has been| day was| day is)? (?:my|the) (?:most expensive|priciest|biggest|worst|dearest|biggest spending|highest spending) day(?: {P})?`,
  `(?:and )?(?:what|which) day (?:did|have) i spend (?:the )?most(?: money)?(?: on)?(?: {P})?`,
  `(?:and )?(?:my )?(?:most expensive|biggest spending|priciest) day(?: {P})?`,
  `(?:and )?when did i spend (?:the )?most(?: money)?(?: {P})?`,
]);

/**
 * "what was my most expensive day": the day with the most everyday spending in the period (bills and rent left out: rent day would win
 * every month), and the next two, biggest first, so the figure said first is the biggest one shown.
 */
export function topDayReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, TOP_DAY_SHAPES)) return null;
  if (periodOf(raw) && !periodIn(raw, state)) return null;
  const p = periodIn(raw, state) ?? { key: 'this_month' as const };
  const range = periodRange(p, snap);
  if (!range || range.from === range.to) return null;
  const view = seen(range, heldFrom(state, snap));
  if (!view) return null;
  // (One read of the period: each everyday payment, net of refunds matched to it, by its day. Bills and rent are left out.)
  const bills = obligationTxnIds(snap.analysis);
  const byDay = new Map<IsoDay, Pence>();
  for (const x of spendingBetween(state, snap, view.from, range.to).txns) {
    if (bills.has(x.id) || x.category === 'Housing') continue;
    byDay.set(x.date, (byDay.get(x.date) ?? 0) - x.amount);
  }
  const days = [...byDay.entries()].filter(([, v]) => v > 0).map(([d, v]) => ({ d, v }));
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  if (days.length === 0) return { text: `Nothing spent ${words}, leaving out bills.` };
  days.sort((a, b) => b.v - a.v || (a.d < b.d ? -1 : 1));
  const [top, ...rest] = days.slice(0, 3);
  const lead = `Your most expensive day ${words} was ${formatDayShort(top.d)}: ${money(top.v)}, leaving out bills and rent.`;
  const next = rest.length > 0 ? `Next biggest:\n${rest.map((x) => `• ${formatDayShort(x.d)}: ${money(x.v)}`).join('\n')}` : null;
  return { text: [lead, next, notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "show me everything over 100 this month": each payment out over an amount in a period (this month unless named).
// ---------------------------------------------------------------------------------------------------------------------------------

const AMT = "(?:£\\s?)?(\\d[\\d,]*(?:\\.\\d{1,2})?)(k)?(?: ?(?:quid|pounds|pound|gbp|squid))?";
const OVER = '(?:over|above|more than|bigger than|larger than|greater than|at least|>)';
const OVER_HEADS = [
  `(?:(?:can you |could you )?(?:show me|list|give me|tell me|what are|what were|what's|what is|find|get me)(?: all)? )?(?:everything|anything|all|any|all the|any of the|the)?(?: payments?| spends?| spending| purchases?| transactions?| things| stuff| items?| bills?)?(?: (?:i(?:'ve)? (?:spent|bought|paid)|i spent|that went out|that cost|costing|going out))?`,
  `(?:what|which) (?:did|have) i (?:spend|spent|buy|bought|pay|paid)(?: on anything)?`,
  `(?:did|have) i (?:spend|spent|buy|bought|pay|paid) (?:anything|any)`,
];
const OVER_RES = OVER_HEADS.map((h) => new RegExp(`^${h} ${OVER} ${AMT}(?: (?:each|a time))?(?: (.+))?$`));

/** The payments out over a typed amount in a period: every one (bills too), biggest first, with their total. Single payments: locked. */
export function overAmountReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = wholeAsk(raw).replace(/£ /g, '£');
  let m: RegExpExecArray | null = null;
  for (const re of OVER_RES) { m = re.exec(t); if (m) break; }
  if (!m) return null;
  const rest = (m[3] ?? '').trim();
  if (rest && !periodOf(rest)) return null; // (only a period may follow the amount)
  if (rest && periodOf(rest) && !wholeMatch(rest, shapes(['{P}']))) return null;
  const amount = Math.round(Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1) * 100);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const p = rest ? periodIn(rest, state) : { key: 'this_month' as const };
  if (!p) return null;
  const range = periodRange(p, snap);
  if (!range) return null;
  const view = seen(range, heldFrom(state, snap));
  if (!view) return null;
  const sp = spendingBetween(state, snap, view.from, range.to);
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  const big = sp.txns.filter((x) => -x.amount > amount).sort((a, b) => a.amount - b.amount || (a.date < b.date ? -1 : 1));
  if (big.length === 0) return { lock: 'payments', text: `Nothing over ${money(amount)} ${words}.` };
  const shown = big.slice(0, 8);
  const total = big.reduce((s, x) => s - x.amount, 0);
  const f = lineFormat(big.map((x) => -x.amount), total);
  const lines = shown.map((x) => `• ${formatDayShort(x.date)}: ${f(-x.amount)} ${nameOf(x)}`);
  if (big.length > shown.length) lines.push(`• and ${big.length - shown.length} more, ${f(big.slice(shown.length).reduce((s, x) => s - x.amount, 0))} in all`);
  const head = `${big.length === 1 ? 'One payment' : `${big.length} payments`} over ${money(amount)} ${words}${big.length > 1 ? `, ${f(total)} in all` : ''}:`;
  return { lock: 'payments', text: `${head}\n\n${lines.join('\n')}` };
}

/** A payment's name in a list: a logged spend as they said it, a payment to a person as "Bank transfer" (openChat.ts payLabel). */
function nameOf(x: Txn): string {
  if (x.type === 'cash_manual') return merchantName(x) || x.description;
  if (isPersonToPerson(x) || (x.type !== 'card' && looksLikePerson(x))) return 'Bank transfer';
  return (merchantName(x) || x.description).replace(/\b([A-Za-z0-9-]+)\.(?:co\.uk|com|net|org|io|uk|co)\b/gi, '$1');
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "how does this week compare to my average": this week (or month) so far beside the same days of the weeks (months) before.
// ---------------------------------------------------------------------------------------------------------------------------------

const AVG = "(?:my |the )?(?:average|usual|normal|typical)(?: week| month| spending| spend)?";
const AVG_SHAPES = shapes([
  `(?:and )?how (?:does|is|has) (?:this|my) (week|month)(?: so far)? (?:compare|comparing|compared|stack up|stacking up|looking|look|gone|going)(?: (?:to|with|against|next to|beside))? ${AVG}`,
  `(?:and )?how (?:does|is) (?:my )?spending (?:this )?(week|month)(?: so far)? (?:compare|compared|looking)(?: (?:to|with|against))? ${AVG}`,
  `(?:and )?(?:is|am) (?:this )?(week|month)?(?:i )?(?:spending )?(?:above|below|over|under|more than|less than) ${AVG}(?: this (week|month))?`,
  `(?:and )?this (week|month)(?: so far)? (?:vs|versus|v|compared to|compared with|against) ${AVG}`,
  `(?:and )?am i (?:spending )?(?:above|below|over|under|more than|less than) ${AVG} this (week|month)`,
]);

/**
 * Everyday spending this week (or month) so far beside the average of the same days over the last four weeks (three months) Stash saw.
 * Bills are left out (they fall on their own days). The difference is worked out from the two figures shown, so they add up.
 */
export function averageCompareReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw)) return null;
  const t = wholeAsk(raw);
  let unit: 'week' | 'month' | null = null;
  for (const re of AVG_SHAPES) { const m = re.exec(t); if (m) { unit = (m.slice(1).find(Boolean) as 'week' | 'month' | undefined) ?? 'week'; break; } }
  if (!unit) return null;
  const held = heldFrom(state, snap);
  const today = snap.today;
  const from = unit === 'week' ? snap.plan.weekStart : monthStart(today);
  const span = diffDays(from, today);
  const now = spendingBetween(state, snap, from, today).everyday;
  const before: Pence[] = [];
  for (let i = 1; i <= (unit === 'week' ? 4 : 3); i++) {
    const s = unit === 'week' ? addDays(from, -7 * i) : shiftMonths(from, -i);
    if (s < held) break;
    // (Production readiness, R4-7: the same days of a shorter month stop at its end: 31 Mar never reads 1 to 3 March as "February".)
    const end = unit === 'month' && addDays(s, span) > monthEnd(s) ? monthEnd(s) : addDays(s, span);
    before.push(spendingBetween(state, snap, s, end).everyday);
  }
  if (before.length === 0) return null;
  const avg = Math.round(before.reduce((a, b) => a + b, 0) / before.length);
  const days = unit === 'week' ? `${formatDayShort(from).slice(0, 3)} to ${formatDayShort(today).slice(0, 3)}` : `${formatDayMonth(from)} to ${formatDayMonth(today)}`;
  const n = before.length;
  const over = unit === 'week' ? `the last ${n === 1 ? 'week' : `${n} weeks`}` : `the last ${n === 1 ? 'month' : `${n} months`}`;
  const [a, b] = [money(now), money(avg)];
  const gap = Math.round(Math.abs(Number(a.replace(/[^\d.]/g, '')) - Number(b.replace(/[^\d.]/g, ''))) * 100);
  const gapSaid = gap % 100 === 0 ? money(gap) : formatExact(gap);
  const verdict = gap === 0 ? 'about the same as usual' : `${gapSaid} ${now > avg ? 'more' : 'less'} than usual`;
  return { text: `${a} spent this ${unit} so far (${days}). Your average for the same days over ${over} is ${b}, so that's ${verdict}.\n\nBills aren't included.` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "how much will i have left before payday": what is left to spend from today until the day before the next pay.
// ---------------------------------------------------------------------------------------------------------------------------------

const PAY_WORDS = "(?:payday|pay day|i get paid|i'm paid|im paid|my (?:next )?pay(?: day)?|my (?:next )?salary|my (?:next )?wages|pay comes in|i next get paid)";
const BEFORE_PAY_SHAPES = shapes([
  `(?:and )?how much (?:will|do|would|have) i (?:have|got|get)(?: got)?(?: left)?(?: to spend)? (?:before|till|until|til|up to|to last till|to last until) ${PAY_WORDS}`,
  `(?:and )?how much (?:money )?(?:is|will be|will i have) left (?:before|till|until|til) ${PAY_WORDS}`,
  `(?:and )?how much can i (?:still )?spend (?:before|till|until|til) ${PAY_WORDS}`,
  `(?:and )?what(?:'s| is| will be| will i have) left (?:before|till|until|til) ${PAY_WORDS}`,
  `(?:and )?what can i spend (?:before|till|until|til) ${PAY_WORDS}`,
  // 3 Dec 2026: the worry said as a worry ("am i ok till payday" got "I can't work that one out right now" from the model path).
  `(?:and |so )?(?:am i|will i be|are we|will we be) (?:going to be )?(?:ok|okay|alright|all right|good|fine|sorted|covered) (?:before|till|until|til|up to|for) ${PAY_WORDS}`,
  `(?:and |so )?(?:will|can|do) i (?:make it|last|manage|survive|get by|have enough|got enough)(?: money)?(?: to last)? (?:to|till|until|til|before) ${PAY_WORDS}`,
  `(?:and |so )?(?:will|does|is) my money (?:going to |gonna )?(?:last|stretch|enough)(?: me)? (?:to|till|until|til) ${PAY_WORDS}`,
  `(?:and |so )?(?:have i got|do i have|i've got|ive got|i have) enough (?:money )?(?:to last )?(?:to|till|until|til|before|for) ${PAY_WORDS}`,
]);

/**
 * What is left to spend before the next pay: what is left this week, plus each later week's share for its days before pay day (the full
 * week's amount over seven days, rounded down). The bills are already set aside in both, so this is spending money. Says the pay day,
 * so it goes as income (private mode).
 */
export function leftBeforePayReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, BEFORE_PAY_SHAPES)) return null;
  if (!seesMoneyIn(state)) return null;
  const pay = nextPayOf(snap);
  const { day: d, cap } = dayOf(state, snap);
  if (!pay) {
    // Live on the owner's account, 3 Dec 2026 (their income is money from family, no regular pay): "am i ok till payday" got "I can't
    // work that one out right now" on WhatsApp and a model's guess on iMessage. No pay day known: say so, and where this week stands.
    const week = d.remainingWeek < 0
      ? `You're ${money(floorToPound(-d.remainingWeek))} over this week's amount.`
      : `You have ${moneyLeft(floorToPound(d.remainingWeek))} left to spend this week.`;
    const text = ["I can't see a regular payday for you yet, so I can't count the days to it.", `${week} Your bills are already set aside.`].join('\n\n');
    return cap !== undefined ? { text, lock: 'balance' } : { text };
  }
  if (pay.on <= snap.today) return null;
  const lastDay = addDays(pay.on, -1);
  const weekEnd = snap.plan.weekEnd;
  const left = Math.max(0, d.remainingWeek);
  const parts: { line: string; v: Pence }[] = [];
  if (lastDay <= weekEnd) {
    // (Pay lands this week: the days before it, out of the days left.)
    const share = floorToPound(Math.floor((left * (diffDays(snap.today, lastDay) + 1)) / Math.max(1, d.daysLeftIncludingToday)));
    parts.push({ line: `Today to ${formatDayShort(lastDay)}: ${money(share)}`, v: share });
  } else {
    const thisWeek = floorToPound(left);
    parts.push({ line: `Left this week: ${money(thisWeek)}`, v: thisWeek });
    for (let s = addDays(weekEnd, 1); s <= lastDay; s = addDays(s, 7)) {
      const e = addDays(s, 6) < lastDay ? addDays(s, 6) : lastDay;
      const days = diffDays(s, e) + 1;
      const v = floorToPound(Math.floor((snap.plan.budget * days) / 7));
      parts.push({ line: days === 7 ? `Week of ${formatDayMonth(s)}: ${money(v)}` : `${formatDayShort(s)} to ${formatDayShort(e)}: ${money(v)}`, v });
    }
  }
  const total = parts.reduce((s, x) => s + x.v, 0);
  const lead = `About ${moneyLeft(total)} to spend before your next pay on ${formatDayShort(pay.on)}.`;
  const lines = parts.length > 1 ? parts.map((x) => `• ${x.line}`).join('\n') : null;
  const text = [lead, lines, 'Your bills are already set aside.'].filter(Boolean).join('\n\n');
  return cap !== undefined ? { text, lock: 'balance' } : { text, lock: 'income' };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "is my income down compared to last month": money in this month so far beside the same days last month.
// ---------------------------------------------------------------------------------------------------------------------------------

const INCOME_WORD = '(?:income|pay|earnings|wages|money coming in|money in)';
const INCOME_CMP_SHAPES = shapes([
  `(?:and )?(?:is|has) my ${INCOME_WORD} (?:gone )?(?:down|up|lower|higher|less|more|dropped|fallen|risen)(?: (?:compared to|compared with|than|on|from|vs|versus|against) last month)?`,
  `(?:and )?(?:have|did) i (?:earned?|made|got paid|been paid) (?:more|less)(?: this month)? (?:than|compared to|compared with|vs) last month`,
  `(?:and )?am i (?:earning|making|getting paid) (?:more|less)(?: this month)? (?:than|compared to|compared with|vs) last month`,
  `(?:and )?how (?:does|is) my ${INCOME_WORD}(?: this month)? (?:compare|comparing|compared|looking)(?: (?:to|with|against))? last month`,
  `(?:and )?${INCOME_WORD} this month (?:vs|versus|compared to|compared with) last month`,
]);

/** Money in this month so far, the same days last month, and all of last month. Income: locked in private mode. */
export function incomeCompareReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, INCOME_CMP_SHAPES)) return null;
  if (!seesMoneyIn(state)) return null;
  const today = snap.today;
  const ms = monthStart(today);
  const last = shiftMonths(ms, -1);
  const lastEnd = addDays(ms, -1);
  if (heldFrom(state, snap) > last) return null;
  const span = diffDays(ms, today);
  const sameTo = addDays(last, span) > lastEnd ? lastEnd : addDays(last, span);
  const notIncome = new Set(snap.analysis.incomes.filter((s) => s.status === 'excluded').flatMap((s) => s.txnIds));
  const now = moneyInBetween(state, snap, ms, today, notIncome);
  const same = moneyInBetween(state, snap, last, sameTo, notIncome);
  const whole = moneyInBetween(state, snap, last, lastEnd, notIncome);
  const [a, b] = [money(now), money(same)];
  const gap = Math.round(Math.abs(Number(a.replace(/[^\d.]/g, '')) - Number(b.replace(/[^\d.]/g, ''))) * 100);
  const gapSaid = gap % 100 === 0 ? money(gap) : formatExact(gap);
  const lastName = MONTH_NAMES[Number(last.slice(5, 7)) - 1];
  const lead = gap === 0 ? `About the same: ${a} has come in this month so far, as by the same day last month.`
    : now < same ? `Yes, it's down so far: ${a} has come in this month, ${gapSaid} less than by the same day last month (${b}).`
      : `No, it's up so far: ${a} has come in this month, ${gapSaid} more than by the same day last month (${b}).`;
  const pay = nextPayOf(snap);
  const tail = [`In all of ${lastName}, ${money(whole)} came in.`, pay && pay.on > today && pay.on <= addDays(monthStart(shiftMonths(ms, 1)), -1) ? `Your next pay is due ${formatDayShort(pay.on)}.` : null].filter(Boolean).join(' ');
  return { lock: 'income', text: `${lead}\n\n${tail}` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "im paid every 4 weeks, does my budget know that": how often Stash sees their main pay, and how the week counts it.
// ---------------------------------------------------------------------------------------------------------------------------------

const CADENCE_SAID: [RegExp, string][] = [
  [/\b(?:every (?:4|four) weeks|four[- ]?weekly|4[- ]?weekly|every 28 days)\b/, 'four_weekly'],
  [/\b(?:every (?:2|two) weeks|fortnightly|every fortnight|bi-?weekly)\b/, 'fortnightly'],
  [/\b(?:weekly|every week|each week|once a week)\b/, 'weekly'],
  [/\b(?:monthly|every month|each month|once a month)\b/, 'monthly'],
];
const CADENCE_WORDS: Record<string, string> = { weekly: 'every week', fortnightly: 'every two weeks', semi_monthly: 'twice a month', four_weekly: 'every four weeks', monthly: 'every month', quarterly: 'every three months', termly: 'once a term', yearly: 'once a year' };
const PAY_CADENCE_RE = /^(?:(?:i'?m|im|i am|i get|i'?m getting|i get|we'?re|we get) paid (every (?:4|four|2|two) weeks|four[- ]?weekly|4[- ]?weekly|fortnightly|every fortnight|bi-?weekly|weekly|every week|monthly|every month|once a month)(?:,? (?:so )?(?:does|do|is|has|did) (?:my (?:budget|week|weekly amount|plan)|stash|you|it) (?:know|knows|get|account for|take(?:s)? that into account|work that out|counted|count it)(?: (?:that|this|it))?(?: (?:right|properly|correctly))?)?|(?:do|does) (?:you|stash|my budget) know (?:i'?m|im|i am|i get) paid (every (?:4|four|2|two) weeks|four[- ]?weekly|fortnightly|weekly|monthly)|how often (?:do|am) i (?:get )?paid|how often (?:does|is) my (?:pay|salary|wages) (?:come in|paid))$/;

/** Reads only. Income: locked in private mode. */
export function payCadenceReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = tidyAsk(raw);
  const m = PAY_CADENCE_RE.exec(t);
  if (!m) return null;
  if (!seesMoneyIn(state)) return null;
  const main = snap.analysis.incomes.filter((x) => x.status !== 'excluded' && x.kind !== 'person').sort((a, b) => b.weeklyEstimate - a.weeklyEstimate)[0];
  if (!main) return null;
  const said = m[1] ?? m[2];
  const theirs = said ? CADENCE_SAID.find(([re]) => re.test(said))?.[1] : undefined;
  const who = main.label.replace(/^(?:salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
  const how = CADENCE_WORDS[main.cadence];
  const next = main.nextExpected && main.nextExpected >= snap.today ? `, next on ${formatDayShort(main.nextExpected)}` : '';
  const seenLine = how ? `I see your pay from ${who} ${how}, about ${money(main.typicalAmount)}${next}.` : `I see your pay from ${who}, about ${money(main.typicalAmount)}${next}, but not yet on a regular day.`;
  const week = `Your weekly amount counts it as about ${money(snap.plan.incomeWeekly)} a week.`;
  if (!theirs) return { lock: 'income', text: `${seenLine} ${week}` };
  if (main.cadence === theirs) return { lock: 'income', text: `Yes. ${seenLine} ${week}` };
  return { lock: 'income', text: `Not quite: ${seenLine.charAt(0).toLowerCase()}${seenLine.slice(1)} If it really comes ${CADENCE_WORDS[theirs]}, I'll pick that up as the next ones land. ${week}` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "how long will my money last (if i dont work next week)": what Stash can say, and the runway sentence it can work out.
// ---------------------------------------------------------------------------------------------------------------------------------

/** R4-10: savings by whole word (type 'savings', "Easy Saver", "Cash ISA"), never the letters inside a name ("Louisa", "Isabel"). */
const SAVINGS_WORDS = /\b(?:savings?|saver|isa|lisa)\b/i;

const LAST_RE = /^(?:and |so |but )?(?:how long (?:will|would|is|does|can|could) (?:my (?:money|cash|savings|balance)|what i(?:'ve| have) got|it) (?:last|go|stretch|keep me going|be enough)(?: me)?|how long can i (?:last|survive|go|manage|get by|keep going)(?: (?:on|with) (?:what i(?:'ve| have)(?: got)?|my money))?|how many (?:days|weeks) (?:will|would|can) (?:my money|it|i) (?:last|go|manage))(?: (?:for|if|when|without|with no|once) .+)?$/;

/**
 * RUNWAY_ENABLED=1 only. Stash works out a runway from what they have and till when ("£300 has to last till Fri 4 Dec", runwayTurn.ts);
 * it does not guess their balance. With a balance read from their bank, that figure is said; without, it says it can't see one. Then the
 * sentence to send, and the bills due in the next week.
 */
export function runwayAskReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!runwayOn() || !LAST_RE.test(tidyAsk(raw))) return null;
  // (Production readiness, R4-10: a savings account by its type, or by whole words in its name: "Louisa's account" is not an ISA.)
  const bal = balancesOf(state).rows.filter((r) => !r.card && r.currency === (state.profile.currency ?? 'GBP') && !SAVINGS_WORDS.test(`${r.type ?? ''} ${r.account}`));
  const total = bal.reduce((s, r) => s + r.balance, 0);
  const has = bal.length > 0 && total > 0;
  const until = formatDayShort(addDays(snap.today, 14));
  const ask = `Tell me what you've got and till when, like "${has ? moneyLeft(total) : '£300'} has to last till ${until}", and I'll work out what that gives you a day.`;
  const bills = billDatesUntil(snap, addDays(snap.today, 6));
  const billLine = bills.length > 0 ? `Bills due in the next week: ${bills.map((b) => `${b.what} ${billAmount(b.amount)} ${b.iso === snap.today ? 'today' : formatDayShort(b.iso)}`).join(', ')}.` : null;
  const lead = has
    ? `You've ${moneyLeft(total)} in your current account${bal.length > 1 ? 's' : ''}.`
    : `I can't see how much you've got in the bank, so I can't say how long it lasts.`;
  const text = [`${lead} ${ask}`, billLine].filter(Boolean).join('\n\n');
  return has ? { lock: 'balance', text } : { text };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Subscriptions: the regular payments the engine reads as subscriptions, never every bill.
// ---------------------------------------------------------------------------------------------------------------------------------

const MONTHS_ALT = 'january|february|march|april|may|june|july|august|september|october|november|december';
const SUBS = '(?:subscriptions|subs|subscription services|streaming services|memberships|recurring payments|recurring subscriptions)';
// WhatsApp tester, 3 Dec 2026: "check my subscriptions" fell through to the carry-on read, which took it as "scheduled payments" and
// said "You have no payments booked". A look at them in any everyday verb, and over a month or what is coming up, is this list too.
const SUBS_WHEN = "(?: (?:this|next|for the|for this|for the whole|for the next|over the|in the) (?:whole )?(?:month|week)| (?:coming up|coming out|due)(?: soon| this month)?)?";
const SUBS_SHAPES = shapes([
  `(?:and )?(?:can you |could you |can u |will you )?(?:check|look at|look through|go through|find|pull up|get|tell me|give me|see)(?: me)?(?: all)? (?:on |at |for )?(?:my |the |all my )?${SUBS}(?: i have| i pay(?: for)?| i'?m paying(?: for)?)?${SUBS_WHEN}`,
  `(?:and )?(?:list|show me|show)(?: all)? my ${SUBS}${SUBS_WHEN}`,
  `(?:and )?(?:my )?${SUBS}${SUBS_WHEN}`,
  `(?:and )?(?:what|which) ${SUBS} (?:are|r|have i got|do i have) (?:due|coming up|coming out)(?: soon)?${SUBS_WHEN}`,
  `(?:and )?when (?:are|do) my ${SUBS} (?:due|come out|go out|renew)`,
  `(?:and )?(?:do i have|have i got|am i paying for|am i paying) (?:any )?${SUBS}(?: (?:that )?i (?:don'?t|do not|never|barely|hardly) use| i'?m not using| i forgot about)?`,
  `(?:and )?(?:what|which) ${SUBS} (?:do i have|have i got|am i paying(?: for)?|do i pay(?: for)?|are there)(?: (?:that )?i (?:don'?t|do not|never|barely|hardly) use)?`,
  `(?:and )?(?:what|which) (?:are|r) my ${SUBS}`,
  `(?:and )?(?:list|show me|show)(?: all)? my ${SUBS}`,
  `(?:and )?(?:my )?${SUBS}`,
  `(?:and )?how much (?:is going|goes|do i spend|am i spending|do i pay|am i paying|is spent|do i put|have i got going out) on ${SUBS}(?: (?:a|per|each|every) month| in total| altogether)?`,
  `(?:and )?how much (?:are|do) my ${SUBS} cost(?: me)?(?: (?:a|per|each|every) month| in total| altogether)?`,
  `(?:and )?what do i spend on ${SUBS}(?: (?:a|per|each|every) month)?`,
  // (Sol round 4: these went to the model, which called Claude "a payment".)
  `(?:and )?how much (?:are|is|do) my ${SUBS}(?: (?:cost|come to|add up to))?(?: me)?(?: (?:a|per|each|every) month| in total| altogether)?`,
  `(?:and )?(?:what(?:'s| is| are)|whats|which is|which are) my (?:biggest|most expensive|largest|priciest|dearest) ${SUBS.replace('subscriptions', 'subscriptions?')}`,
  `(?:and )?(?:my )?(?:biggest|most expensive|largest|priciest|dearest) ${SUBS.replace('subscriptions', 'subscriptions?')}`,
  `(?:and )?(?:which|what) (?:subscription|sub|one) (?:costs?|is costing) me (?:the )?most`,
  `(?:and )?(?:which|what) (?:subscription|sub) (?:costs?|is) (?:the )?most(?: expensive)?`,
]);
const PER: Record<string, string> = { weekly: 'a week', fortnightly: 'every two weeks', four_weekly: 'every four weeks', monthly: 'a month', quarterly: 'a quarter', yearly: 'a year', termly: 'a term' };

// ---------------------------------------------------------------------------------------------------------------------------------
// Sol's live test (3 Dec 2026), each answered by a model that missed some or mixed in bills: one subscription by name, the next one,
// the ones due in a period, one subscription's price a year or a month. All the code's, from the subscriptions list's own payments.
// ---------------------------------------------------------------------------------------------------------------------------------

/** The subscriptions they pay now (as the list): still coming out, not left out by them. */
function currentSubs(snap: Snapshot): Obligation[] {
  return snap.analysis.obligations.filter((o) => o.status !== 'excluded' && o.kind === 'subscription' && !!o.nextDue);
}
function nextDueWords(o: Obligation, today: IsoDay): string {
  return o.nextDue && o.nextDue >= today ? `, next due ${dueWhen(o.nextDue as IsoDay, today, false)}` : '';
}
/** The regular payments (subscriptions first, then bills) whose name holds what they typed ("netflix", "google cloud", "prime"). */
function byName(snap: Snapshot, name: string): Obligation[] {
  const n = name.toLowerCase().replace(/\s+/g, ' ').trim();
  if (n.length < 3) return [];
  const all = snap.analysis.obligations.filter((o) => o.status !== 'excluded' && o.kind !== 'savings' && !!o.nextDue);
  const hit = all.filter((o) => { const l = o.label.toLowerCase(); return l.includes(n) || (n.includes(l) && l.length >= 3); });
  return hit.sort((a, b) => (a.kind === 'subscription' ? 0 : 1) - (b.kind === 'subscription' ? 0 : 1));
}
const NAME_SLOT = "([a-z][a-z0-9+&' .-]{1,30}?)";
const ON_LIST = [
  new RegExp(`^(?:is|are) ${NAME_SLOT} (?:on|in|one of|part of|among) my (?:subscriptions?|subs)(?: list)?$`),
  new RegExp(`^(?:am i|are we) (?:still )?(?:subscribed|signed up) to ${NAME_SLOT}$`),
  new RegExp(`^do i (?:still )?(?:have|pay for|pay) (?:a |an )?${NAME_SLOT} (?:subscription|sub|membership)$`),
  new RegExp(`^(?:do i have|have i got) ${NAME_SLOT} on my (?:subscriptions?|subs)(?: list)?$`),
];
const PRICE_PER = new RegExp(`^how much (?:do i pay|am i paying|do i spend|does|is|am i spending)(?: for| on)? ${NAME_SLOT}(?: cost)?(?: me)? (?:a|each|every|per|in a) (year|month)$`);
const NEXT_SUB = /^(?:what(?:'s| is)?|whats|which(?: is)?|when(?:'s| is)?|whens) (?:my |the )?next (?:subscription|sub)(?: (?:due|coming out|to come out|payment|to renew|renewing))?$/;
const SUBS_IN = new RegExp(`^(?:what|which|any)(?: ${SUBS})? (?:are |is |do i have )?(?:due|renew(?:ing)?|coming out|going out|come out|go out|coming up) (before christmas|before (?:the )?end of (?:the |this )?month|this month|(?:the )?rest of (?:the |this )?month|next month|(?:in |for )?(?:${MONTHS_ALT}))$`);
const SUBS_IN_2 = new RegExp(`^(?:what|which) ${SUBS} (?:renew|come out|go out|are due|are coming out) (before christmas|this month|next month|(?:in |for )?(?:${MONTHS_ALT}))$`);

/** "before christmas", "this month", "in january": the days from today, or null when it is past or more than three months on. */
function subsRange(words: string, today: IsoDay): { from: IsoDay; to: IsoDay; said: string } | null {
  const ms = monthStart(today);
  if (/christmas/.test(words)) {
    const xmas = `${today.slice(0, 4)}-12-24` as IsoDay;
    return xmas >= today ? { from: today, to: xmas, said: 'before Christmas' } : null;
  }
  if (/next month/.test(words)) { const s = shiftMonths(ms, 1); return { from: s, to: monthEnd(s), said: `in ${MONTH_NAMES[Number(s.slice(5, 7)) - 1]}` }; }
  if (/this month|rest of|end of/.test(words)) return { from: today, to: monthEnd(ms), said: 'for the rest of this month' };
  const m = MONTH_NAMES.findIndex((n) => new RegExp(`\\b${n.toLowerCase()}\\b`).test(words));
  if (m < 0) return null;
  const ahead = (m - (Number(today.slice(5, 7)) - 1) + 12) % 12;
  if (ahead > 3) return null;
  const s = shiftMonths(ms, ahead);
  return { from: ahead === 0 ? today : s, to: monthEnd(s), said: ahead === 0 ? `for the rest of ${MONTH_NAMES[m]}` : `in ${MONTH_NAMES[m]}` };
}

/** Subscriptions only (never a bill), each day one comes out from `from` to `to`, soonest first. */
function subsDueIn(snap: Snapshot, from: IsoDay, to: IsoDay): { what: string; amount: Pence; iso: IsoDay }[] {
  const labels = new Set(currentSubs(snap).map((o) => o.label));
  const out = billDatesUntil(snap, to).filter((b) => b.iso >= from && labels.has(b.what));
  // (A quarterly or yearly one is listed once, on its next day, by billDatesUntil; one further on than `to` is not due then.)
  return out.sort((a, b) => (a.iso < b.iso ? -1 : 1));
}
function subsDueList(snap: Snapshot, range: { from: IsoDay; to: IsoDay; said: string }): CodeReply {
  const due = subsDueIn(snap, range.from, range.to);
  if (due.length === 0) return { text: `No subscriptions due ${range.said} that I can see.` };
  const total = due.reduce((a, b) => a + b.amount, 0);
  const f = due.length > 1 ? formatExact : billAmount;
  const lines = due.map((b) => `• ${b.what} ${f(b.amount)}, ${formatDayShort(b.iso)}`).join('\n');
  return { text: [`Subscriptions due ${range.said}:`, lines, due.length > 1 ? `That's ${formatExact(total)} in all.` : null].filter(Boolean).join('\n\n') };
}

/** One subscription by name, the next one, the ones due in a period, one's price a year or a month. Null for anything else. */
export function oneSubReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = wholeAsk(raw).replace(/[?]+$/, '').trim();
  if (!t || /\d/.test(raw)) return null;
  const today = snap.today;
  if (NEXT_SUB.test(t)) {
    const next = [...currentSubs(snap)].filter((o) => o.nextDue! >= today).sort((a, b) => (a.nextDue! < b.nextDue! ? -1 : a.nextDue! > b.nextDue! ? 1 : b.amount - a.amount))[0];
    if (!next) return { text: "I can't see any subscriptions (like Netflix or Spotify) coming out of your bank." };
    return { text: `Your next subscription is ${next.label}, ${formatExact(next.amount)} ${dueWhen(next.nextDue as IsoDay, today)}.` };
  }
  const inP = SUBS_IN.exec(t) ?? SUBS_IN_2.exec(t);
  if (inP) { const r = subsRange(inP[1]!, today); return r ? subsDueList(snap, r) : null; }
  const price = PRICE_PER.exec(t);
  if (price) {
    const o = byName(snap, price[1]!)[0];
    if (!o || o.cadence === 'irregular') return null;
    const per = OCCURRENCES_PER_YEAR[o.cadence as Exclude<Obligation['cadence'], 'irregular'>];
    if (!per) return null;
    const how = `${formatExact(o.amount)} ${PER[o.cadence] ?? ''}`.trimEnd();
    if (price[2] === 'year') return { text: o.cadence === 'yearly' ? `${o.label} is ${how}${nextDueWords(o, today)}.` : `${o.label} is ${how}, so ${formatExact(o.amount * per)} a year.` };
    return { text: o.cadence === 'monthly' ? `${o.label} is ${how}${nextDueWords(o, today)}.` : `${o.label} is ${how}, about ${formatExact(Math.round(o.amount * per / 12))} a month.` };
  }
  for (const re of ON_LIST) {
    const m = re.exec(t);
    if (!m) continue;
    const name = m[1]!.replace(/^(?:the|my|a|an) /, '');
    const found = byName(snap, name).filter((o) => o.kind === 'subscription');
    if (found.length > 0) {
      const lines = found.map((o) => `${o.label}, ${formatExact(o.amount)} ${PER[o.cadence] ?? ''}`.trimEnd() + nextDueWords(o, today));
      return { text: found.length === 1 ? `Yes, ${lines[0]}.` : `Yes:\n\n${lines.map((l) => `• ${l}`).join('\n')}` };
    }
    const list = subscriptionsReply('my subscriptions', state, snap);
    const shown = name.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
    const bill = byName(snap, name)[0];
    if (bill) return { text: `${bill.label} isn't a subscription, it's one of your regular bills: ${formatExact(bill.amount)} ${PER[bill.cadence] ?? ''}`.trimEnd() + `${nextDueWords(bill, today)}.` };
    return { text: [`${shown} isn't one of the subscriptions I can see.`, list && /^Your subscriptions/.test(list.text) ? list.text : null].filter(Boolean).join('\n\n') };
  }
  return null;
}

/**
 * Owner's friend on WhatsApp, 3 Dec 2026: a subscriptions question in words no shape above held went to the model, which said "there
 * are no payments booked for this month" (copying Stash's earlier line from the thread). Any question or request about their
 * subscriptions, however it is worded, is the code's list: it names subscriptions (plural), "subscribed to" or recurring payments, asks
 * (a question word, a doing word, or "?"), and is not about doing something to one (cancel, a reminder, a price rise, Stash Pro).
 */
const SUBS_NAMED = /\b(?:subscriptions|subs|memberships|streaming services|subscribed to|(?:any|which|what) subscription|recurring (?:payments?|charges?|subscriptions?)|regular payments?)\b/;
const SUBS_NOT_A_LOOK = /\b(?:cancel\w*|stop\w*|unsubscribe\w*|end|pause|remind\w*|notif\w*|alerts?|add|added|adding|track|forget|ignore|isn'?t|aren'?t|not a|wrong|mistake|stash|pro|trial|billing|bill me|charged? me|went up|gone up|going up|price|prices|rise|risen|increase\w*|switch|change|move|split|share|send|request|refund\w*)\b/;
const SUBS_ASKS = /^(?:(?:and|so|ok|okay|yes|yeah|now|but|also|hey) )*(?:can|could|would|will|pls|please|do|does|did|have|has|am|are|is|what|what's|whats|which|how|when|where|show|list|check|look|see|find|tell|give|get|pull|go|let|any|my|i want|i need|i'd like|id like)\b/;
const SUBS_PAID_VERB = /\b(?:spent|paid|payments?|transactions?|charged|taken|came out|went out|gone out|did i (?:pay|spend)|have i (?:paid|spent))\b/;
const SUBS_PAID_PERIOD = /\b(today|yesterday|(?:this|last) (?:week|month)|january|february|march|april|may|june|july|august|september|october|november|december)\b/;
/**
 * "what subscriptions have i paid this month", "show my subscription payments last month", "which subscriptions came out in october":
 * what was paid for subscriptions in a time asked, as the one question the payments list answers (openChat.ts spendListReply), or
 * null. Never a total ("how much..."), never what is still to come ("due", "next", "renew").
 */
export function subsPaidAsk(raw: string): string | null {
  const t = wholeAsk(raw);
  if (!t || t.split(' ').length > 16 || !/\b(?:subscriptions?|subs|memberships?)\b/.test(t) || !SUBS_PAID_VERB.test(t) || SUBS_NOT_A_LOOK.test(t)) return null;
  if (/^how much\b/.test(t) || /\b(?:due|next|upcoming|coming up|renew\w*|will|going to|tomorrow|left|still)\b/.test(t)) return null;
  const when = t.match(SUBS_PAID_PERIOD)?.[1];
  if (!when) return null;
  return `list everything i spent on subscriptions ${/^(?:today|yesterday|this|last)\b/.test(when) ? when : `in ${when}`}`;
}

function subsAskedLoosely(raw: string): boolean {
  const t = wholeAsk(raw);
  if (!t || t.split(' ').length > 18 || !SUBS_NAMED.test(t) || SUBS_NOT_A_LOOK.test(t)) return false;
  // (Live, 3 Dec 2026: "list everything i spent on subscriptions in october" got today's list. What was paid in a named time is that
  // time's payments, openChat.ts spendListReply.)
  if (/\b(?:spent|paid|payments|transactions)\b/.test(t) && /\b(?:today|yesterday|(?:this|last) (?:week|month)|(?:last|past) \d{1,2} days|in (?:january|february|march|april|may|june|july|august|september|october|november|december))\b/.test(t)) return false;
  // ("how's subscriptions" is that category's week against its plan, planTurn.ts.)
  if (/^(?:how's|how is|hows)\b/.test(t)) return false;
  return SUBS_ASKS.test(t) || /\?\s*$/.test(String(raw ?? '').trim());
}

/** How far back a payment filed under Subscriptions, in no regular payment yet, is still shown under the list; and how many lines. */
const NOT_REGULAR_YET_DAYS = 45;
const NOT_REGULAR_YET_MAX = 8;
/**
 * Owner, 3 Dec 2026 ("go through the previous months and see what are recurring"), live: Stash said £276 went on subscriptions in
 * November while its list came to £115 a month. A regular payment needs two sightings, and a bank linked this week often gives about a
 * month of payments, so a new person's subscriptions were each seen once and the list said there were none. Payments filed under
 * Subscriptions in the last NOT_REGULAR_YET_DAYS days that are in no regular payment, one line a company, dearest first.
 */
function notRegularYet(state: UserState, snap: Snapshot, fits?: (t: Txn) => boolean): { name: string; amount: Pence; iso: IsoDay; count: number }[] {
  const txns = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  const regular = new Set(snap.analysis.obligations.flatMap((o) => o.txnIds));
  const refunded = new Set(txns.filter((t) => t.refundOf && t.amount > 0).map((t) => t.refundOf as string));
  const since = addDays(snap.today, -NOT_REGULAR_YET_DAYS);
  const by = new Map<string, Txn[]>();
  for (const t of txns) {
    if (t.amount >= 0 || t.date < since || t.date > snap.today || t.category !== 'Subscriptions') continue;
    if (regular.has(t.id) || refunded.has(t.id) || t.type === 'transfer_own' || t.type === 'refund' || (fits && !fits(t))) continue;
    // (Live, 3 Dec 2026: Apple came up twice, "Apple / iTunes" from one bank and "Apple/bill ON" from another: one company, one line.)
    const shown = shownName(t);
    const name = /^apple(?:\.com)?\s*\/\s*(?:bill|itunes)\b|^itunes\b/i.test(shown) ? 'Apple' : shown;
    (by.get(name) ?? by.set(name, []).get(name)!).push(t);
  }
  // (One payment: its amount and day. Several at one company (Apple's many small ones): how many and what they came to.)
  return [...by.entries()].map(([name, xs]) => {
    const latest = [...xs].sort((a, b) => b.date.localeCompare(a.date))[0]!;
    return { name, amount: xs.reduce((sum, t) => sum - t.amount, 0), iso: latest.date, count: xs.length };
  }).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name)).slice(0, NOT_REGULAR_YET_MAX);
}
function notRegularLines(rows: { name: string; amount: Pence; iso: IsoDay; count: number }[]): string {
  return rows.map((r) => (r.count > 1 ? `• ${r.name}: ${r.count} payments, ${formatExact(r.amount)} in all` : `• ${r.name} ${formatExact(r.amount)} on ${formatDayMonth(r.iso)}`)).join('\n');
}
const NOT_REGULAR_END = 'Once I see one come out regularly, I add it to your subscriptions and set it aside.';

/** The subscriptions the engine sees, each with its price and how often, and their monthly total when every one is monthly. */
export function subscriptionsReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  // Owner, 30 Nov 2026: "what are my subscriptions on my Chase bank" / "my chase subscriptions": that bank's only (brain/bankScope.ts).
  const scope = namedBank(raw, state);
  const ask = scope ? scope.rest : raw;
  if (!askBare(ask) || !(wholeMatch(ask, SUBS_SHAPES) || subsAskedLoosely(ask))) return null;
  let all = snap.analysis.obligations.filter((o) => o.status !== 'excluded' && o.kind !== 'savings');
  if (scope) {
    const fits = inBank(state, scope.bank);
    const byId = new Map((snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns).map((x) => [x.id, x]));
    all = all.filter((o) => {
      const xs = o.txnIds.map((id) => byId.get(id)).filter((x): x is Txn => !!x);
      return xs.length > 0 && xs.filter(fits).length * 2 > xs.length;
    });
  }
  // (A subscription that stopped coming out, no next date, is not one they pay now: left out of the list and its total.)
  const subs = all.filter((o) => o.kind === 'subscription' && !!o.nextDue).sort((a, b) => b.amount - a.amount);
  const from = scope ? ` on ${scope.label}` : '';
  const unused = /\b(?:don'?t|do not|never|barely|hardly|not) (?:use|using)\b|\bforgot about\b/.test(wholeAsk(raw));
  if (/\b(?:biggest|most expensive|largest|priciest|dearest|costs? (?:me )?(?:the )?most)\b/.test(wholeAsk(ask)) && subs.length > 0) {
    const top = [...subs].sort((a, b) => b.weeklyEquivalent - a.weeklyEquivalent)[0]!;
    const next = top.nextDue && top.nextDue >= snap.today ? `, next due ${dueWhen(top.nextDue as IsoDay, snap.today, false)}` : '';
    return { text: `Your biggest subscription${from} is ${top.label}, ${formatExact(top.amount)} ${PER[top.cadence] ?? ''}`.trimEnd() + next + '.' };
  }
  const lately = notRegularYet(state, snap, scope ? inBank(state, scope.bank) : undefined);
  if (subs.length === 0 && lately.length > 0) {
    return { text: [`I can't see a regular subscription${from} yet, but these came out in the last 6 weeks:`, notRegularLines(lately), NOT_REGULAR_END].join('\n\n') };
  }
  if (subs.length === 0) {
    const bills = all.filter((o) => o.kind !== 'housing').sort((a, b) => b.amount - a.amount).slice(0, 4);
    const tail = bills.length > 0 ? ` Your regular bills are ${bills.map((o) => `${o.label} ${billAmount(o.amount)}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}, but those aren't subscriptions.` : '';
    return { text: `I can't see any subscriptions (like Netflix or Spotify) coming out of ${scope ? scope.label : 'your bank'}.${tail}` };
  }
  const monthly = subs.every((o) => o.cadence === 'monthly');
  // (With a total, every line in pounds and pence, so the lines add up to it.)
  const f = monthly && subs.length > 1 ? formatExact : billAmount;
  // (Sol, 30 Nov 2026: "Apple / iTunes" three times read as a mistake. Plans at one company are one line: "Apple / iTunes: 3 plans, £15,
  // £6.99 and £1.90 a month".)
  const byLabel = new Map<string, Obligation[]>();
  for (const o of subs) (byLabel.get(o.label) ?? byLabel.set(o.label, []).get(o.label)!).push(o);
  // (WhatsApp tester, 3 Dec 2026: each one says when it next comes out, read from their payments, so the list answers "when is it due".)
  const due = (os: Obligation[]): string => {
    const next = os.map((o) => o.nextDue).filter((d): d is string => !!d && d >= snap.today).sort()[0];
    return next ? `, next due ${dueWhen(next as IsoDay, snap.today, false)}` : '';
  };
  const lines = [...byLabel.entries()].map(([label, os]) => {
    if (os.length === 1) return `• ${label} ${f(os[0]!.amount)} ${PER[os[0]!.cadence] ?? ''}`.trimEnd() + due(os);
    const same = os.every((o) => o.cadence === os[0]!.cadence);
    const prices = os.map((o) => `${f(o.amount)}${same ? '' : ` ${PER[o.cadence] ?? ''}`}`.trimEnd()).join(', ').replace(/, ([^,]*)$/, ' and $1');
    return `• ${label}: ${os.length} plans, ${prices}${same ? ` ${PER[os[0]!.cadence] ?? ''}` : ''}`.trimEnd() + due(os);
  });
  const total = subs.reduce((s, o) => s + o.amount, 0);
  // Not all monthly: still one figure, "about £X a month" (each price spread over the year), so the person sees what they all cost.
  const perMonth = Math.round(subs.reduce((s2, o) => s2 + o.weeklyEquivalent, 0) * 52 / 12);
  const totalWords = monthly ? `${formatExact(total)} a month in all` : `about ${billAmount(perMonth)} a month in all`;
  const head = unused
    ? `I can't tell which ones you use, but these are your subscriptions${from}:`
    : `Your subscriptions${from}, ${totalWords}:`;
  const end = unused ? `Cancel any you don't use with the company itself; once it stops coming out, I stop setting it aside.` : null;
  const totalLine = unused && monthly ? `${formatExact(total)} a month in all.` : null;
  const also = !unused && lately.length > 0 ? `Also paid in the last 6 weeks, not regular yet:\n${notRegularLines(lately)}\n\n${NOT_REGULAR_END}` : null;
  return { text: [head, lines.join('\n'), [totalLine, end].filter(Boolean).join(' '), also].filter(Boolean).join('\n\n') };
}

/**
 * WhatsApp tester, 3 Dec 2026, live retest: right after the subscriptions list, "check for the whole month" went to the model, whose
 * "Your bills for December" left out two of the five due that month. A month asked about straight after Stash's subscriptions or
 * bills list is every bill and subscription due in it, by code (askAnswers.ts billsInPeriodReply). Only then: on its own, "check the
 * whole month" could be about spending.
 */
const SUBS_OR_BILLS_SAID = /^(?:\*?Your subscriptions|Your biggest subscription|I can't tell which ones you use|I can't see any subscriptions|Subscriptions due|No subscriptions due|\*?Due (?:for the rest of|in|next|the week)|\*?Nothing due )/;
const MONTH_FOLLOW = shapes([
  `(?:and |ok |okay |yes |yeah |now |can you |could you |what about |how about )*(?:check|look|show me|show|list|do|give me|tell me)?(?: it| them)?(?: at| for| over| through)? (?:the |this )?(?:whole |full |entire |rest of the |rest of this )?(month|next month|${MONTHS_ALT})`,
  `(?:and |ok |okay |yes |yeah |what about |how about )*(?:for |in )?(?:the |this )?(?:whole |full |entire |rest of the |rest of this )?(month|next month|${MONTHS_ALT})`,
  `(?:and |ok |okay |so )*(?:which|what)(?: ones?| of them| of those| of these)? (?:are|is) (?:due|coming out|going out|renewing|coming up)(?: in| for)? (?:the |this )?(?:whole |rest of the |rest of this )?(month|next month|${MONTHS_ALT})`,
]);
/**
 * Sol's live test (3 Dec 2026): straight after the subscriptions list, "how much is that a year" and "which is the most expensive" went
 * to the model, which answered in amounts a week. Both are the code's, from the same subscriptions. And "is there anything i can cancel"
 * (any time) is the list said as "I can't tell which ones you use" (the same as "do i have any subscriptions i dont use").
 */
const A_YEAR = /^(?:(?:ok|okay|and|so|yeah|yes|right|cool) )*(?:how much|what)(?: is| does| do| are)?(?: that| this| it| they| them| those| all| that all| all that| in total| altogether)*(?: come to| cost| add up to| work out)?(?: me)? (?:a|per|each|every|in a) year$|^(?:(?:ok|okay|and|so) )*(?:yearly|per year|a year|annually|for the year)$/;
const PRICIEST = /^(?:(?:ok|okay|and|so|yeah|yes|right|cool) )*(?:which|what)(?: one)?(?: is| s|'s)? (?:the )?(?:most expensive|biggest|priciest|dearest|largest)(?: one)?$/;
const CAN_CANCEL = /^(?:(?:ok|okay|and|so) )*(?:is there |are there |have i got |do i have )?(?:anything|any|what|which)(?: subscriptions?| subs| ones?| of them| of these)? (?:can i|could i|should i|i can|i could|i should|to)? ?cancel(?: to save(?: money)?)?$/;
export function subsFollowUp(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = wholeAsk(raw);
  if (!t || /\d/.test(raw)) return null;
  if (CAN_CANCEL.test(t)) return subscriptionsReply("do i have any subscriptions i don't use", state, snap);
  const last = [...state.outbox].reverse().find((m) => m.delivery?.status !== 'duplicate' && m.text.trim() !== '');
  if (!last || !/^\*?(?:Your subscriptions|Your biggest subscription|I can't tell which ones you use)/.test(last.text.trim())) return null;
  if (PRICIEST.test(t)) return subscriptionsReply("what's my biggest subscription", state, snap);
  if (!A_YEAR.test(t)) return null;
  const subs = snap.analysis.obligations.filter((o) => o.status !== 'excluded' && o.kind === 'subscription' && !!o.nextDue);
  if (subs.length === 0) return null;
  const monthly = subs.every((o) => o.cadence === 'monthly');
  const perYear = Math.round(subs.reduce((a, o) => a + o.weeklyEquivalent, 0) * 52);
  const perMonth = subs.reduce((a, o) => a + o.amount, 0);
  return { text: monthly
    ? `Your subscriptions come to ${formatExact(perMonth)} a month, so about ${billAmount(perMonth * 12)} a year.`
    : `Your subscriptions come to about ${billAmount(perYear)} a year (about ${billAmount(Math.round(perYear / 12))} a month).` };
}

export function subsMonthFollowUp(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const last = [...state.outbox].reverse().find((m) => m.delivery?.status !== 'duplicate' && m.text.trim() !== '');
  if (!last || !SUBS_OR_BILLS_SAID.test(last.text.trim()) || /\d/.test(raw)) return null;
  const t = wholeAsk(raw);
  const hit = MONTH_FOLLOW.map((re) => re.exec(t)).find(Boolean);
  if (!hit) return null;
  const m = hit[1]!;
  const period = m === 'month' ? 'this month' : m;
  // (Sol, 3 Dec: after the SUBSCRIPTIONS list, "which ones are due this month" is about those, not the bills too.)
  if (/^\*?(?:Your subscriptions|Your biggest subscription|I can't tell which ones you use|Subscriptions due|No subscriptions due)/.test(last.text.trim())) {
    const r = subsRange(period, snap.today);
    if (r) return subsDueList(snap, r);
  }
  return billsInPeriodReply(`what's due ${period}`, state, snap);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "netflix went up again": the price Stash last saw for that bill, and what it does when the new one comes out.
// ---------------------------------------------------------------------------------------------------------------------------------

const ROSE = /\b(?:(?:went|gone|has gone|is going|have gone|are going|going) up|has risen|rose|risen|increased|put (?:the|their|its|my) prices? up|price (?:rise|increase|hike|went up)|more expensive|costs? more|hiked)\b/;

/** One bill or subscription named, said to have gone up: acknowledged, its last price and day said, nothing changed. */
export function priceRiseReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = ` ${tidyAsk(raw)} `;
  if (!ROSE.test(t) || /\d/.test(raw)) return null;
  const named = snap.analysis.obligations.filter((o) => o.status !== 'excluded' && namesBill(t, o));
  if (named.length !== 1) return null;
  const o = named[0];
  const byId = new Map((snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns).map((x) => [x.id, x]));
  const last = o.txnIds.map((id) => byId.get(id)).filter((x): x is Txn => !!x).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  const seenAt = last ? ` (${formatDayShort(last.date)})` : '';
  return { text: `That's annoying. ${o.label} last came out at ${billAmount(last ? -last.amount : o.amount)}${seenAt}. When it comes out at the new price, I'll spot it and set that aside instead.` };
}

/** Does the text name this bill: its label's words, or the merchant key's first word ("netflix", "spotify", "sky")? */
function namesBill(t: string, o: Obligation): boolean {
  const words = [o.label.toLowerCase(), o.key.toLowerCase(), o.key.toLowerCase().split(' ')[0]].filter((w) => w.length >= 2);
  return words.some((w) => t.includes(` ${w} `) || t.includes(` ${w}'s `) || t.includes(` ${w.replace(/\+$/, '')} `));
}

// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * The answers above, in order, for the router to send before any model reads the text (router.ts: as the pay day). Each one only when
 * the whole text is its question. (budgetWhyAsked is the router's own: it runs the fixed explain reply.)
 */
export function firstDataAnswer(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  // ("and last weekend?" straight after a question a code answer took: the same question for that period, by code too, so its figures
  // are the code's, never a model's from the thread.)
  // (Not a correction, "no, this month", which the router answers with "that was already for this month"; not today or yesterday, whose
  // follow-up to a spend list is a list, read by the model with the thread.)
  const p = periodOf(raw);
  const follow = !correctionShape(raw) && !(p && 'key' in p && (p.key === 'today' || p.key === 'yesterday'));
  return oneSubReply(raw, state, snap) ?? subsFollowUp(raw, state, snap) ?? subsMonthFollowUp(raw, state, snap) ?? topDayReply(raw, state, snap) ?? (follow ? followPeriodReply(raw, state, snap) : null) ?? overAmountReply(raw, state, snap) ?? averageCompareReply(raw, state, snap)
    ?? leftBeforePayReply(raw, state, snap) ?? incomeCompareReply(raw, state, snap) ?? payCadenceReply(raw, state, snap)
    ?? runwayAskReply(raw, state, snap) ?? subscriptionsReply(raw, state, snap) ?? priceRiseReply(raw, state, snap)
    // ("how much on uber eats this month" while a subject was live went to the model, which said "£0 on food so far this week": one
    // shop's payments are the code's whatever else is going on.)
    ?? shopReply(raw, state, snap);
}

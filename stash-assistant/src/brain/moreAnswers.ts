// Terra stress test, round 3 (20 Nov 2026, FINDINGS-ROUND3 S6): answers that came out for the wrong period, the wrong scope or with sums
// that did not add up, because the question was worded in a way no fixed shape covered and the model answered it from its facts:
//   "whats coming out of my account next week" got this week's bills; "list my bills" and "What are my regular bills?" got part of the
//   list (and a different part next time); "when is my tax bill" got this week's bills; "how much have i made this week" said £278 and
//   listed £349 + £259; "whats my average month income" listed three months and no average; "total spent on food last week" gave this
//   week; "Is that more or less than October?" after a groceries question switched to all food; "if i spend a tenner now what is left
//   today", "what if i only spend 40" and "can i afford to go out saturday, probably about 60" got the week's status; "how much will i
//   have at christmas" could not be worked out; "How much exactly have I spent today, in pounds and pence?" said £14 (it was £14.20);
//   "When will my next pension payment arrive?" got the can't-advise line; "I am worried about the energy bills this winter" got a list.
//
// THE MECHANISM (not one string per finding): each reader below takes a question by its PARTS, not its whole wording. A reader names the
// words that make the question (a bill word and a period; an income word and a period; a kind, a spend word and a period; an amount and
// a "what if"), drops them and the words any question has (what, how, my, the, is, please…), and takes the text only when nothing else
// is left over. "whats coming out of my account next week", "what's leaving my bank next week" and "anything going out next week?" are
// one question to it; "how much can I spend next week" is not (its "spend" is left over). Where an answer already exists (bills in a
// period, a kind in a period, all spending in a period, one named bill) the reader hands it a plain wording of the question and the
// existing code answers; the rest are worked out here from the engine's own figures.
//
// The router runs moreAnswer before any model and before the worry and small-talk lines (only when no flow is open). Reads only: nothing
// is logged, saved or changed. Null: not one of these, and the text goes on exactly as before.
import type { FlowState, IsoDay, Obligation, Pence, Snapshot, Txn, UserState } from '../types';
import { addDays, diffDays, formatDayMonth, formatDayShort } from '../clock';
import { billAmount, bold, money, moneyLeft, ordinal } from '../copy/format';
import { formatExact, moneyMentions } from '../money';
import { moneyWords } from './moneyWords';
import { amountWords } from './actionWords';
import { isRefundCredit } from '../engine/filters';
import { merchantName } from '../engine/normalise';
import { occurrencesBetween } from '../engine/week';
import { semiMonthlyBetween } from '../engine/cadence';
import { PERIOD, wholeAsk } from './askWhole';
import { kindsOf, periodOf, questionShape, tidyAsk } from './askRead';
import {
  billsInPeriodReply, dayOf, dayReply, heldFrom, incomeReply, kindPeriodReply, kindSaid, kindSpent, lineFormat, MONTH_NAMES, monthEnd, monthStart, notesFor,
  periodIn, periodRange, periodSpentReply, seen, seesMoneyIn, shiftMonths, type CodeReply,
} from './askAnswers';
import { billDatesUntil, spendingBetween } from './openChat';
import { billNamed, billReply, billsNamed } from './billTurn';
import { detectTopic, normaliseText, parseTargetDate } from './rules';
import * as afford from '../copy/afford';
import { balancesOf } from '../bank/balances';
import { balanceOn } from '../features';
import { countryFor } from '../bank/countries';

// ---------------------------------------------------------------------------------------------------------------------------------
// Reading a question by its parts
// ---------------------------------------------------------------------------------------------------------------------------------

/** Words any question may hold that change nothing about which question it is. */
const ANY_QUESTION = new Set(['what', "what's", 'whats', 'how', 'is', 'are', 'am', 'was', 'were', 'do', 'does', 'did', 'have', 'has', 'had', 'i', "i'm",
  "i've", 'me', 'my', 'the', 'a', 'an', 'any', 'there', "there's", 'can', 'could', 'would', 'will', 'you', 'u', 'ya', 'tell', 'show', 'give', 'list',
  'let', 'know', 'please', 'all', 'of', 'in', 'on', 'for', 'to', 'it', 'be', 'from', 'at', 'with', 'by', 'get', 'got', 'just', 'right', 'so', 'yet',
  'again', 'then', 'still', 'hey', 'hi', 'ok', 'okay', 'and', 'but', 'like', 'currently', 'roughly', 'about', 'gonna', 'going', 'mate', 'quick',
  'question', 'wondering', 'want', 'need', 'see', 'remind', 'kindly', 'possibly', 'which', 'when']);

/** The words of `t` left once every pattern in `take` and every word in `also` and ANY_QUESTION are dropped. */
function leftOver(t: string, take: readonly RegExp[], also: ReadonlySet<string> = new Set()): string[] {
  let s = ` ${t} `;
  for (const re of take) s = s.replace(new RegExp(re.source, 'g'), ' ');
  return s.split(/\s+/).filter((w) => w && !ANY_QUESTION.has(w) && !also.has(w));
}

/** The text as the readers see it: wholeAsk's (lower case, no end punctuation, filler gone), "last week's" as "last week". */
function words(raw: string): string {
  return wholeAsk(raw.replace(/\b(?:wots|wats|whatz)\b/gi, "what's")).replace(/\b(when|where|how|who)'s\b/g, '$1 is').replace(/\b(this|last|next) (week|month|year)'?s\b/g, '$1 $2').replace(/\b(today|yesterday)'?s\b/g, '$1').replace(/\s+/g, ' ').trim();
}

/** The text asks: a question in form, or "list my bills" style asking. */
function asks(raw: string): boolean {
  const t = words(raw);
  return questionShape(raw) || questionShape(t) || /\b(?:list|show me|tell me|let me (?:see|know))\b/.test(t) || /^(?:show|tell|give|list|remind|break ?down|let me (?:see|know)|what(?:'s| is| are)?|have|has|had|was|were|am|do|does|did|is|are|can|could|will|would|should|wot|wat|r)\b/.test(t)
    || /\b(?:how much|how many|what(?:'s| is| are| was| were| did| do)?|when|which|whats)\b/.test(t) || /\?\s*$/.test(String(raw ?? ''));
}

const PERIOD_RE = new RegExp(`(?:^| )(?:${PERIOD})(?= |$)`);

// ---------------------------------------------------------------------------------------------------------------------------------
// Bills: in a period ahead, all of them, one by name
// ---------------------------------------------------------------------------------------------------------------------------------

const MONTH_WORDS = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const BILL_AHEAD = new RegExp(`\\b(?:the week after next|next week|next month|(?:the )?rest of (?:this|the) month|(?:in |for |during )?${MONTH_WORDS})\\b`);
const BILL_GOING = /\b(?:bills?|direct debits?|dds|standing orders?|payments?|subscriptions?|outgoings|coming out|going out|comes? out|goes? out|went out|leaving|leaves?|due|taken|being taken|taking|debited|to pay|paying|pay)\b/;
const BILL_PLACE = new Set(['account', 'accounts', 'acc', 'acct', 'bank', 'current', 'out', 'anything', 'everything', 'money', 'regular', 'my', 'have', 'got']);

/** "whats coming out of my account next week", "what's leaving my bank next month", "any direct debits in december": the bills due then. */
function billsAheadReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  const when = BILL_AHEAD.exec(t);
  if (!when || !BILL_GOING.test(t) || !asks(raw) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  if (leftOver(t, [BILL_AHEAD, BILL_GOING], BILL_PLACE).length > 0) return null;
  // (Sol, 3 Dec 2026: "what subscriptions are due in january" is subscriptions only, dataAnswers.ts oneSubReply.)
  if (/\b(?:subscriptions?|subs)\b/.test(t)) return null;
  return billsInPeriodReply(`what's due ${when[0].trim()}`, state, snap);
}

// (Subscriptions alone have their own answer, brain/dataAnswers.ts subscriptionsReply; "bills coming up" is this week's fixed list.)
const BILL_LIST = /\b(?:bills?|direct debits?|dds|standing orders?|regular payments?|recurring payments?|monthly payments?|outgoings|commitments)\b/;
const BILL_LIST_ALSO = new Set(['come', 'comes', 'add', 'adds', 'regular', 'monthly', 'usual', 'recurring', 'fixed', 'every', 'each', 'month', 'per', 'pay', 'paying', 'ones', 'them', 'r', 'wot', 'whole', 'full', 'complete', 'much', 'many', 'altogether', 'total', 'in', 'all', 'current', 'have', 'got',
  'list', 'show', 'tell', 'remind', 'everything', 'that', 'this', 'mine', 'our']);
const CADENCE_SAID: Partial<Record<string, string>> = { weekly: 'a week', fortnightly: 'every 2 weeks', semi_monthly: 'twice a month', four_weekly: 'every 4 weeks', monthly: 'a month', quarterly: 'a quarter', termly: 'a term', yearly: 'a year' };

/** "Sky", "Sky and Netflix", "Sky, Netflix and Now". */
const joinNames = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

/** Every bill Stash counts, biggest first: the one complete list, so two asks never get two different lists. */
export function billsKept(snap: Snapshot): Obligation[] {
  return (snap.analysis.obligations ?? []).filter((o) => o.status !== 'excluded' && o.kind !== 'savings')
    .sort((a, b) => b.weeklyEquivalent - a.weeklyEquivalent || b.amount - a.amount || (a.label < b.label ? -1 : 1));
}

/**
 * 3 Dec 2026: the same list asked with no bill word ("what am i paying for every month", "what comes out monthly", "what goes out of my
 * account each month"): the model answered with three of six. Whole message only.
 */
const MONTHLY_OUT = /^(?:and |so |ok |okay )?(?:what|wot|which things?|what things|what stuff)(?: else)? (?:am i paying(?: for| out)?|do i pay(?: for| out)?|comes? out|goes? out|is coming out|is going out|leaves?)(?: of (?:my|the) (?:account|bank|money))? (?:every|each|a|per) month|^(?:and |so |ok |okay )?(?:what|wot)(?: else)? (?:am i paying(?: for| out)?|do i pay(?: for| out)?|comes? out|goes? out)(?: of (?:my|the) (?:account|bank))? monthly$/;
function monthlyOutReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  if (!MONTHLY_OUT.test(t) || /\d/.test(t)) return null;
  if (!/(?:month|monthly)$/.test(t)) return null;
  return allBillsReply('what are my regular bills', state, snap);
}

/** "list my bills", "What are my regular bills?", "what direct debits have i got", "how much are my bills": all of them, with the month's total. */
function allBillsReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  const per = periodOf(t);
  if (!BILL_LIST.test(t) || !asks(raw) || /\d/.test(raw) || (per && !('key' in per && per.key === 'typical')) || BILL_AHEAD.test(t)) return null;
  if (leftOver(t, [BILL_LIST], BILL_LIST_ALSO).length > 0) return null;
  // ("is that all my bills": a follow-up about the last list, which is this list too.)
  const bills = billsKept(snap);
  if (bills.length === 0) return { text: "I can't see any regular bills going out of your bank yet. When one goes out twice, I'll spot it and set it aside for you." };
  // (Production readiness, R4-8: the total is the bills the week sets aside. One Stash has stopped counting (it hasn't gone out lately)
  // is still listed, but not added, and the reply says so, so the total never contradicts the weekly amount.)
  const counted = bills.filter((o) => o.counted);
  const left = bills.filter((o) => !o.counted);
  const monthly = Math.round(counted.reduce((s, o) => s + o.weeklyEquivalent, 0) * 52 / 12);
  const set = left.length === 0 ? 'All set aside before your weekly amount.' : `Not in that total: ${joinNames(left.map((o) => o.label))}. I haven't seen ${left.length === 1 ? 'it' : 'them'} go out lately.`;
  const head = counted.length === 0 ? "I haven't seen any of your regular bills go out lately, so none is set aside."
    : counted.length === 1 ? `Your 1 regular bill comes to about ${money(monthly)} a month.` : `Your ${counted.length} regular bills come to about ${money(monthly)} a month.`;
  return { text: [head, ...billMonths(bills, snap.today), counted.length === 0 ? null : set].filter(Boolean).join('\n\n') };
}

/**
 * The bills as a calendar (owner, 22 Nov 2026: the old list read "Rent: £850 a month, next Tue 1 Dec" on every line, so each bill
 * wrapped over two lines in iMessage, every date was underlined by the phone, and "Rent", "Insurance" and "Insurance" could not be told
 * apart). Now: soonest first under a month name, one short line each, the day at the start so the lines line up ("• 1st: Rent £850"),
 * "a month" said once in the heading and only other cadences on the line, and a name two bills share gets the payee after it.
 */
function billMonths(bills: Obligation[], today: IsoDay): string[] {
  const names = new Map<string, number>();
  for (const o of bills) names.set(o.label, (names.get(o.label) ?? 0) + 1);
  const nameOf = (o: Obligation) => {
    if ((names.get(o.label) ?? 0) < 2) return o.label;
    const payee = titleOf(o.key);
    return payee && payee.toLowerCase() !== o.label.toLowerCase() && !payee.toLowerCase().includes(o.label.toLowerCase()) ? `${o.label} (${payee})` : o.label;
  };
  const line = (o: Obligation) => `${nameOf(o)} ${billAmount(o.amount)}${o.cadence !== 'monthly' && CADENCE_SAID[o.cadence] ? ` ${CADENCE_SAID[o.cadence]}` : ''}`;
  const dated = bills.filter((o) => o.nextDue && o.nextDue >= today)
    .sort((a, b) => (a.nextDue! < b.nextDue! ? -1 : a.nextDue! > b.nextDue! ? 1 : b.amount - a.amount || (a.label < b.label ? -1 : 1)));
  const undated = bills.filter((o) => !(o.nextDue && o.nextDue >= today));
  const blocks: string[] = [];
  let month = '';
  let rows: string[] = [];
  for (const o of dated) {
    const [y, m, d] = o.nextDue!.split('-').map(Number);
    const name = `${MONTH_NAMES[m - 1]}${y !== Number(today.slice(0, 4)) ? ` ${y}` : ''}`;
    if (name !== month) {
      if (rows.length) blocks.push(`${month}\n${rows.join('\n')}`);
      month = name; rows = [];
    }
    rows.push(`• ${ordinal(d)}: ${line(o)}`);
  }
  if (rows.length) blocks.push(`${month}\n${rows.join('\n')}`);
  if (undated.length) blocks.push(`No date yet\n${undated.map((o) => `• ${line(o)}`).join('\n')}`);
  return blocks;
}

/** "when is my tax bill", "when's the vodafone payment", "how much is my phone bill": that one bill (brain/billTurn.ts), before any model. */
function oneBillReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!billNamed(raw)) return null;
  const text = billReply(raw, state, snap);
  return text ? { text } : null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Money in: a period, the average month, one income by name (pension, loan, benefits, salary)
// ---------------------------------------------------------------------------------------------------------------------------------

const EARN = /\b(?:made|make|making|earned|earnt|earn|earning|earnings|got paid|been paid|get paid|was paid|came in|come in|comes in|gone in|went in|received|receive|income|money in|brought in|bring in|took home|take home|taken home|pulled in|banked|turnover|takings)\b/;
const EARN_ALSO = new Set(['total', 'altogether', 'overall', 'money', 'far', 'much', 'in', 'cash', 'did', 'have', 'has', 'been', 'gone', 'paid', 'bank', 'account']);
/** Words that make it another question: spending, what is left, saving, tax, an amount wanted. */
const NOT_EARN = /\b(?:spen[dt]|spending|left|save|saved|saving|tax|need|should|bills?|owe|owed|lend|lent|borrow|after|when|what day|due|next)\b/;

interface MoneyInRow { label: string; amount: number }

/** Money in between two days by who paid it, as moneyInBetween counts it (askAnswers moneyInReply), biggest first. */
function moneyInRows(state: UserState, snap: Snapshot, from: IsoDay, to: IsoDay): MoneyInRow[] {
  const txns = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  const streamOf = new Map<string, string>();
  for (const s of snap.analysis.incomes) for (const id of s.txnIds) streamOf.set(id, cleanIncome(s.label));
  const by = new Map<string, number>();
  for (const t of txns) {
    if (!(t.amount > 0 && t.date >= from && t.date <= to && t.type !== 'transfer_own' && t.category !== 'Savings' && !isRefundCredit(t))) continue;
    const label = streamOf.get(t.id) ?? titleOf(merchantName(t) || t.counterparty || 'Other');
    by.set(label, (by.get(label) ?? 0) + t.amount);
  }
  return [...by.entries()].map(([label, amount]) => ({ label, amount })).sort((a, b) => b.amount - a.amount || (a.label < b.label ? -1 : 1));
}

/** The newest money in before a day, as moneyInRows counts it, with who paid it. */
function lastMoneyIn(state: UserState, snap: Snapshot, before: IsoDay): { amount: number; label: string; date: IsoDay } | null {
  const txns = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  const x = txns.filter((t) => t.amount > 0 && t.date < before && t.type !== 'transfer_own' && t.category !== 'Savings' && !isRefundCredit(t))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.amount - a.amount))[0];
  if (!x) return null;
  const stream = snap.analysis.incomes.find((s) => s.txnIds.includes(x.id));
  return { amount: x.amount, label: stream ? cleanIncome(stream.label) : titleOf(merchantName(x) || x.counterparty || 'someone'), date: x.date as IsoDay };
}

const cleanIncome = (label: string) => label.replace(/^(?:salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
function titleOf(s: string): string {
  return s.trim().split(/\s+/).map((w) => (w.length <= 3 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(' ');
}

/** "how much have i made this week", "what did i earn last month", "how much came in in october": the total and who paid it. */
function earnedReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  if (!EARN.test(t) || NOT_EARN.test(t) || !asks(raw) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  const p = periodIn(t, state);
  if (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
  const pm = PERIOD_RE.exec(t);
  if (!pm || leftOver(t.replace(pm[0], ' '), [EARN], EARN_ALSO).length > 0) return null;
  if (!seesMoneyIn(state)) return { text: "I can't see money coming in without a bank linked. Text \"link bank\" to add one." };
  const range = periodRange(p, snap);
  if (!range) return null;
  const view = seen(range, heldFrom(state, snap));
  if (!view) return null;
  const rows = moneyInRows(state, snap, view.from, range.to);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const words2 = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  if (total <= 0) {
    const last = lastMoneyIn(state, snap, view.from);
    return { lock: 'income', text: [`Nothing came in ${words2}.${last ? ` The last money in was ${formatExact(last.amount)} from ${last.label} on ${formatDayShort(last.date)}.` : ''}`, notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
  }
  const shown = rows.length > 5 ? [...rows.slice(0, 4), { label: 'Everything else', amount: rows.slice(4).reduce((s, r) => s + r.amount, 0) }] : rows;
  const f = lineFormat(shown.map((r) => r.amount), total);
  const lines = shown.length > 1 ? `\n\n${shown.map((r) => `• ${r.label}: ${f(r.amount)}`).join('\n')}` : ` (${shown[0].label})`;
  return { lock: 'income', text: [`${bold(`${f(total)} came in ${words2}.`)}${lines}`, notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
}

const AVERAGE = /\b(?:average|avg|averages|typical|typically|usual|usually|normal|normally|on average|mean|regular|roughly|generally)\b/;
const AVG_ALSO = new Set(['month', 'monthly', 'months', 'a', 'per', 'each', 'every', 'week', 'weekly', 'much', 'money', 'total', 'pay', 'paid', 'wage', 'wages', 'salary']);

/** "whats my average month income", "how much do i usually earn a month", "typical monthly income?": the average of the last full months. */
function averageIncomeReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  if (!AVERAGE.test(t) || !(EARN.test(t) || /\b(?:wages?|salary|pay)\b/.test(t)) || NOT_EARN.test(t) || !asks(raw) || /\d/.test(raw)) return null;
  if (PERIOD_RE.test(t) && !/\b(?:a|per|each|every) (?:month|week)\b/.test(t)) return null;
  if (leftOver(t, [EARN, AVERAGE, /\b(?:wages?|salary|pay)\b/], AVG_ALSO).length > 0) return null;
  if (!seesMoneyIn(state)) return { text: "I can't see money coming in without a bank linked. Text \"link bank\" to add one." };
  const held = heldFrom(state, snap);
  const months: { name: string; v: number }[] = [];
  for (const back of [3, 2, 1]) {
    const s = shiftMonths(monthStart(snap.today), -back);
    if (held > s) continue;
    months.push({ name: MONTH_NAMES[Number(s.slice(5, 7)) - 1], v: moneyInRows(state, snap, s, monthEnd(s)).reduce((x, r) => x + r.amount, 0) });
  }
  if (months.length === 0) {
    const so = moneyInRows(state, snap, held, snap.today).reduce((x, r) => x + r.amount, 0);
    return { lock: 'income', text: `I haven't seen a full month of money coming in yet (I can see from ${formatDayMonth(held)}), so there's no average yet. So far ${money(so)} has come in.` };
  }
  const avg = Math.round(months.reduce((s, m) => s + m.v, 0) / months.length);
  const weekly = /\b(?:a|per|each|every) week\b|\bweekly\b/.test(t);
  const lead = weekly ? `On average about ${money(Math.round(avg * 12 / 52))} a week came in (${money(avg)} a month)` : `On average about ${money(avg)} a month came in`;
  const over = months.length === 1 ? 'in the last full month' : `over the last ${months.length} full months`;
  return { lock: 'income', text: `${bold(`${lead} ${over}.`)}\n\n${months.map((m) => `• ${m.name}: ${money(m.v)}`).join('\n')}` };
}

/** Incomes by the name people give them, and how Stash knows each one. */
const NAMED_INCOMES: { words: RegExp; say: string; is: (s: { kind: string; label: string }) => boolean }[] = [
  { words: /\b(?:state pension|pensions?|annuity)\b/, say: 'pension', is: (s) => /\b(?:pension|annuity|dwp sp)\b/i.test(s.label) },
  { words: /\b(?:student loan|maintenance loan|student finance|slc|loan|bursary|grant)\b/, say: 'student loan', is: (s) => s.kind === 'student_loan' || /\b(?:slc|student finance|student loan|bursary)\b/i.test(s.label) },
  { words: /\b(?:universal credit|uc|benefits?|child benefit|pip|esa|jsa|carers? allowance|dwp)\b/, say: 'benefit', is: (s) => s.kind === 'benefit' || /\b(?:dwp|universal credit|child benefit|hmrc cb)\b/i.test(s.label) },
  { words: /\b(?:salary|wages?|paycheque|paycheck|pay ?packet)\b/, say: 'pay', is: (s) => s.kind === 'salary' || s.kind === 'wages' },
  { words: /\b(?:allowance|pocket money)\b/, say: 'allowance', is: (s) => s.kind === 'allowance' },
];
const INCOME_WHEN = /\b(?:when|what day|how long|next|due|arrive|arrives|arriving|land|lands|landing|come in|comes in|coming in|coming|go in|goes in|expect|expected|paid)\b/;
const INCOME_AMOUNT = /\b(?:how much|what was|what is|what's|amount|last|was it|size)\b/;
/** Advice, repaying or claiming: never this answer (the can't-advise line, or the model, as before). */
const INCOME_NOT = /\b(?:should|invest|investing|contribut\w*|put|top up|move|transfer|withdraw|take out|cash in|worth|best|advice|recommend|pick|choose|interest|repay\w*|pay (?:back|off|in|into|more|less)|paying (?:back|off)|owe|write off|written off|apply|claim|eligible|entitled|qualify|tax|spen[dt]|spending|afford|cut|stop|cancel|change)\b/;

/** "When will my next pension payment arrive?", "when does my loan come in again", "what was my pension last month": that income, by its name. */
function namedIncomeReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  // ("Can you tell me when my pension was last paid, not advice about investing it?": the "not advice" part only says what is NOT asked.)
  const t = words(raw).replace(/\b(?:and )?(?:not|no|i don'?t want|i'?m not asking for) (?:any )?(?:financial )?(?:advice|asking (?:for )?advice)(?: (?:about|on|for|re))?(?: [a-z']+){0,3}$/, '').trim();
  const named = NAMED_INCOMES.find((n) => n.words.test(t));
  if (!named || INCOME_NOT.test(t) || !asks(raw) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  const wantsWhen = INCOME_WHEN.test(t) && !/\b(?:how much|what was|amount)\b/.test(t);
  if (!wantsWhen && !INCOME_AMOUNT.test(t)) return null;
  // (Only the income's own question: "when will my next pension payment arrive", never a sentence that only mentions it.)
  const extra = leftOver(t, [named.words, INCOME_WHEN, INCOME_AMOUNT, PERIOD_RE], new Set(['payment', 'payments', 'pay', 'paid', 'money', 'deposit', 'instalment',
    'installment', 'one', 'much', 'month', 'week', 'this', 'last', 'arrive', 'again', 'come', 'in', 'into', 'bank', 'account', 'did', 'will', 'should', 'does',
    'usually', 'normally', 'exactly', 'the', 'was', 'is', 'from', 'state', 'student', 'loan', 'it', 'not', 'about', 'advice', 'investing', 'only', 'day']));
  if (extra.length > 0) return null;
  if (!seesMoneyIn(state)) return { text: "I can't see money coming in without a bank linked. Text \"link bank\" to add one." };
  const streams = snap.analysis.incomes.filter((s) => s.status !== 'excluded' && named.is(s));
  if (streams.length === 0) {
    const seenIn = incomeReply('who pays me', state, snap);
    const list = seenIn && !/^I can't see/.test(seenIn.text) ? `\n\n${seenIn.text}` : '';
    return { lock: 'income', text: `I can't see a ${named.say} coming into your bank, so I can't say ${wantsWhen ? 'when it lands' : 'what it was'}. If it goes into an account you haven't linked, text "link bank" to add it.${list}` };
  }
  const s = [...streams].sort((a, b) => b.typicalAmount - a.typicalAmount)[0];
  const name = cleanIncome(s.label);
  const txns = (snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns).filter((x) => s.txnIds.includes(x.id) && x.date <= snap.today).sort((a, b) => (a.date < b.date ? 1 : -1));
  const next = s.nextExpected && s.nextExpected >= snap.today ? s.nextExpected as IsoDay : null;
  if (wantsWhen) {
    if (next) return { lock: 'income', text: `Your next ${named.say} (${name}) should land ${diffDays(snap.today, next) === 0 ? 'today' : `on ${formatDayShort(next)}`}, usually about ${money(s.typicalAmount)}.` };
    const last = txns[0];
    return { lock: 'income', text: last ? `I can't tell when the next ${named.say} (${name}) lands. The last one was ${formatExact(last.amount)} on ${formatDayShort(last.date)}.` : `I can't tell when the next ${named.say} (${name}) lands yet.` };
  }
  const p = periodIn(t, state);
  const range = p && !('key' in p && (p.key === 'typical' || p.key === 'before_pay')) ? periodRange(p, snap) : null;
  if (range) {
    const inRange = txns.filter((x) => x.date >= range.from && x.date <= range.to);
    if (inRange.length === 0) return { lock: 'income', text: `No ${named.say} came in ${range.words}.${txns[0] ? ` The last one was ${formatExact(txns[0].amount)} on ${formatDayShort(txns[0].date)}.` : ''}` };
    const sum = inRange.reduce((x, r) => x + r.amount, 0);
    return { lock: 'income', text: inRange.length === 1 ? `Your ${named.say} ${range.words} (${name}) was ${formatExact(sum)}, on ${formatDayShort(inRange[0].date)}.`
      : `Your ${named.say} ${range.words} (${name}) came to ${formatExact(sum)}: ${inRange.map((x) => `${formatExact(x.amount)} on ${formatDayShort(x.date)}`).join(', ')}.` };
  }
  const last = txns[0];
  if (!last) return { lock: 'income', text: `I haven't seen a ${named.say} payment land yet.` };
  return { lock: 'income', text: `Your last ${named.say} (${name}) was ${formatExact(last.amount)}, on ${formatDayShort(last.date)}.${next ? ` The next should land on ${formatDayShort(next)}.` : ''}` };
}

/** Terra round 4 (H6): the people who send money by the words people use for them, and the words a payment from them carries. */
const PAYERS: { words: RegExp; say: string; match: RegExp }[] = [
  { words: /^(?:my )?(?:parents|mum and dad|mom and dad|mam and dad|folks|family|fam)$/, say: 'your parents', match: /\b(?:mum|mom|mam|mother|dad|father|parents?|mum and dad)\b/i },
  { words: /^(?:my )?(?:mum|mom|mam|mother|mummy|mommy)$/, say: 'your mum', match: /\b(?:mum|mom|mam|mother)\b/i },
  { words: /^(?:my )?(?:dad|father|daddy|pops)$/, say: 'your dad', match: /\b(?:dad|father)\b/i },
  { words: /^(?:my )?(?:nan|nana|nanna|gran|granny|grandma|grandmother|grandad|grandpa|grandfather|grandparents)$/, say: 'your grandparents', match: /\b(?:nan|nana|gran|granny|grandma|grandad|grandpa|grandparents?)\b/i },
];
/** "how much did my parents send me last month", "what did mum give me this month", "how much have i had from my dad in october". */
const PAYER_ASK = [
  /^(?:how much|what)(?: money)? (?:did|has|have|does|do) (.+?) (?:send|sent|give|given|gave|pay|paid|transfer|transferred|put in|bung|bunged)(?: me| to me| into my (?:account|bank))?(?: (?:in total|altogether|overall))?$/,
  /^how much (?:money )?(?:did|have|has) i (?:get|got|had|receive|received) from (.+?)$/,
  /^how much (?:money )?(?:came|has come|come) in from (.+?)$/,
  /^(?:what|how much) (?:did|have) (.+?) (?:send|give|pay|transfer)(?:ed)? me$/,
  // Terra round 6 (G3): earned or paid by a payer they name ("how much did i earn at the cafe", "what did i get paid by uber").
  /^(?:how much|what) (?:money )?(?:did|have) i (?:earn|earned|make|made|get paid|been paid|got paid) (?:from|at|by|with|off) (.+?)$/,
  /^what (?:did|have) i (?:get|got|had|receive|received) from (.+?)$/,
];

/**
 * Terra round 6 (G3): a payer named by any word of its name or by what it is to them ("the cafe" = BEAN THERE CAFE LTD, "uber" = UBER BV,
 * "my work" or "my job" = the salary or wages). Each word they used must be a whole word of the stream's name; none of these words alone
 * is a payer ("the", "my", "ltd"). Null when no stream, or more than one, matches.
 */
const PAYER_FILLER = new Set(['the', 'my', 'a', 'an', 'from', 'at', 'ltd', 'limited', 'plc', 'llp', 'inc', 'co', 'uk', 'payments', 'payment', 'money', 'job', 'jobs']);
const WORK_WORDS = /^(?:my |the )?(?:work|job|main job|employer|boss|company|workplace|day job|office)$/;
function streamPayer(who: string, snap: Snapshot): { say: string; ids: ReadonlySet<string> } | null {
  const streams = snap.analysis.incomes.filter((x) => x.status !== 'excluded');
  const named = (x: (typeof streams)[number]) => ({ say: cleanIncome(x.label), ids: new Set(x.txnIds) });
  if (WORK_WORDS.test(who)) {
    const pay = streams.filter((x) => x.kind === 'salary' || x.kind === 'wages').sort((a, b) => b.typicalAmount - a.typicalAmount);
    return pay.length >= 1 ? named(pay[0]) : null;
  }
  const want = who.toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).filter((w) => w && !PAYER_FILLER.has(w));
  if (want.length === 0) return null;
  const hits = streams.filter((x) => {
    const have = new Set(cleanIncome(x.label).toLowerCase().replace(/[^a-z0-9& ]+/g, ' ').split(/\s+/).map((w) => w.replace(/s$/, '')));
    return want.every((w) => have.has(w.replace(/s$/, '')));
  });
  return hits.length === 1 ? named(hits[0]) : null;
}

/** "how much did my parents send me last month": the money in from the people named (by their payments' own names), in the period. */
function payerIncomeReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw).replace(/^(?:can you (?:tell me|check) |tell me |please )/, '');
  if (!asks(raw) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  const pm = PERIOD_RE.exec(t);
  const core = (pm ? t.replace(pm[0], ' ') : t).replace(/\s+/g, ' ').trim();
  let who: string | undefined;
  for (const re of PAYER_ASK) { const m = re.exec(core); if (m) { who = m[1].trim(); break; } }
  if (!who) return null;
  const family = PAYERS.find((p) => p.words.test(who as string));
  const stream = family ? null : streamPayer(who, snap);
  if (!family && !stream) return null;
  const payer = family ? { say: family.say, is: (x: Txn) => family.match.test(`${x.counterparty ?? ''} ${x.description ?? ''} ${merchantName(x)}`) }
    : { say: (stream as { say: string }).say, is: (x: Txn) => (stream as { ids: ReadonlySet<string> }).ids.has(x.id) };
  if (!seesMoneyIn(state)) return { text: "I can't see money coming in without a bank linked. Text \"link bank\" to add one." };
  const p = pm ? periodIn(t, state) : null;
  if (pm && (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay')))) return null;
  const range = p ? periodRange(p, snap) : periodRange({ key: 'this_month' as const }, snap);
  if (!range) return null;
  const view = seen(range, heldFrom(state, snap));
  if (!view) return null;
  const txns = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  const from = txns.filter((x) => x.amount > 0 && x.type !== 'transfer_own' && !isRefundCredit(x) && payer.is(x))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const words2 = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  if (from.length === 0) return { lock: 'income', text: `I can't see any money from ${payer.say} coming into your bank. If it goes into an account you haven't linked, text "link bank" to add it.` };
  const inRange = from.filter((x) => x.date >= view.from && x.date <= range.to);
  if (inRange.length === 0) return { lock: 'income', text: `Nothing from ${payer.say} came in ${words2}. The last was ${formatExact(from[0].amount)} on ${formatDayShort(from[0].date)}.` };
  const total = inRange.reduce((sum, x) => sum + x.amount, 0);
  const same = inRange.every((x) => x.amount === inRange[0].amount);
  const parts = inRange.length === 1 ? ` It came on ${formatDayShort(inRange[0].date)}.` : same ? ` That was ${inRange.length} payments of ${formatExact(inRange[0].amount)}.`
    : ` That was ${inRange.length} payments: ${inRange.slice(0, 5).map((x) => `${formatExact(x.amount)} on ${formatDayShort(x.date)}`).join(', ')}${inRange.length > 5 ? ' and more' : ''}.`;
  return { lock: 'income', text: `${bold(`${formatExact(total)} came in from ${payer.say} ${words2}.`)}${parts}` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Spending in a period, said any way; "too much on food"; "is that more or less than October?"
// ---------------------------------------------------------------------------------------------------------------------------------

const SPEND_WORD = /\b(?:spent|spend|spending|spends|blew|blown|blow|went on|gone on|goes on|go on|cost|costs|total|totals|outgoings|damage)\b/;
const SPEND_ALSO = new Set(['total', 'in', 'altogether', 'overall', 'much', 'money', 'did', 'have', 'has', 'been', 'was', 'were', 'my', 'the', 'on', 'for',
  'whole', 'week', 'month', 'whats', "what's", 'together', 'all', 'up', 'added', 'add', 'bill', 'so', 'far']);
/** Comparisons, judging and typical amounts are other questions (and answers). */
const NOT_PLAIN = /\b(?:than|vs|versus|compared?|comparison|average|usually|normally|typical|more|less|too|enough|bad|good|ok|okay|why|should|would|left|afford|budget|save|saved)\b/;

/** "total spent on food last week", "food total last week?", "what was my food spend last week", "last week's total": the existing answers. */
function periodSpendReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  // (No figure in it, so never a spend being logged: "total spent on food last week" asks, question mark or not.)
  if (!SPEND_WORD.test(t) || NOT_PLAIN.test(t) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  if (!asks(raw) && /^(?:i|i've|ive|we)\b/.test(t)) return null;
  const pm = PERIOD_RE.exec(t);
  const p = periodIn(t, state);
  if (!pm || !p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay' || p.key === 'this_week' || p.key === 'today' || p.key === 'yesterday'))) return null;
  const kinds = kindsOf(raw).filter((k) => k.category !== 'Bills' && k.category !== 'Housing');
  if (kinds.length !== kindsOf(raw).length || kinds.length > 3) return null;
  const kindRe = kinds.map((k) => new RegExp(`\\b${k.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
  if (leftOver(t.replace(pm[0], ' '), [SPEND_WORD, /\band\b/, ...kindRe], SPEND_ALSO).length > 0) return null;
  const period = pm[0].trim();
  return kinds.length > 0 ? kindPeriodReply(`how much did i spend on ${kinds.map((k) => k.word).join(' and ')} ${period}`, state, snap)
    : periodSpentReply(`how much did i spend ${period}`, state, snap);
}

const TOO_MUCH = /\b(?:more than i should|more than i ought to|more than usual|more than normal|more than most|too much|a lot|loads|lots|overspending|over spending|over ?doing it|too high|more(?= on )|is it bad|bad)\b/;

/** "am i spending too much on food", "do i spend a lot on takeaways", "is my food spending too high": that kind this month, against last month. */
function tooMuchReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  const kinds = kindsOf(raw).filter((k) => k.category !== 'Bills' && k.category !== 'Housing');
  if (!TOO_MUCH.test(t) || kinds.length !== 1 || kindsOf(raw).length !== 1 || !asks(raw) || /\d/.test(raw) || periodOf(t)) return null;
  const kindRe = new RegExp(`\\b${kinds[0].word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  if (leftOver(t, [TOO_MUCH, kindRe, SPEND_WORD], new Set(['am', 'i', 'do', 'is', 'my', 'on', 'spending', 'been', 'being', 'too', 'much', 'really', 'way', 'honestly'])).length > 0) return null;
  return kindPeriodReply(`how much did i spend on ${kinds[0].word} this month`, state, snap);
}

const COMPARE = /\b(?:more or less|less or more|more|less|higher|lower|up|down|better|worse|bigger|smaller|than|compared?|vs|versus|against)\b/;
const POINTS_BACK = /\b(?:that|it|this|those)\b|^(?:and|what about|how about|compared?)\b/;

/**
 * "Is that more or less than October?" right after a question about one kind ("How much have I spent on groceries in November so far?"):
 * the same kind in both periods (never a wider kind: groceries stays groceries), the bigger one said first.
 */
function compareFollowUp(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  if (!COMPARE.test(t) || !POINTS_BACK.test(t) || kindsOf(raw).length > 0 || !asks(raw) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  const pm = PERIOD_RE.exec(t);
  const now = periodIn(t, state);
  if (!pm || !now || ('key' in now && (now.key === 'typical' || now.key === 'before_pay'))) return null;
  if (leftOver(t.replace(pm[0], ' '), [COMPARE, POINTS_BACK, /\bor\b/], new Set(['that', 'it', 'this', 'than', 'compare', 'spent', 'spend', 'spending', 'on'])).length > 0) return null;
  const prev = [...(state.inbox ?? [])].reverse().map((m) => String(m.text ?? '')).filter((x) => x.trim() !== String(raw ?? '').trim()).slice(0, 2)
    .find((x) => kindsOf(x).length === 1 && (periodOf(x) || /\bthis (?:week|month)\b/i.test(x)));
  if (!prev) return null;
  const k = kindsOf(prev)[0];
  if (k.category === 'Bills' || k.category === 'Housing') return null;
  const before = periodIn(prev, state) ?? { key: 'this_week' as const };
  const a = periodRange(before, snap);
  const b = periodRange(now, snap);
  if (!a || !b || (a.from === b.from && a.to === b.to)) return null;
  const held = heldFrom(state, snap);
  const va = seen(a, held);
  const vb = seen(b, held);
  if (!va || !vb) return null;
  const x = kindSpent(k, state, snap, va.from, a.to);
  const y = kindSpent(k, state, snap, vb.from, b.to);
  const said = kindSaid(k);
  const [sx, sy] = [money(x), money(y)];
  const lead = sx === sy ? 'About the same' : x > y ? 'More' : 'Less';
  const part = a.to >= snap.today && !(b.to >= snap.today) ? ` (${a.words.replace(/ so far$/, '')} isn't over yet)` : '';
  return { text: `${lead}: ${sx} on ${said} ${a.words}, against ${sy} ${b.words}${part}.` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// What if: "if i spend a tenner now what is left today", "what if i only spend 40", "can i afford to go out saturday, probably about 60"
// ---------------------------------------------------------------------------------------------------------------------------------

const BARE_AMOUNT = /(?:^|\s)(?:about |around |roughly |probably |maybe |like |~|approx(?:imately)? |say |only |just )*£?(\d{1,5}(?:\.\d{1,2})?)(?:\s?(?:quid|pounds?|squid|gbp|ish))?(?=\s|$|\?)/;
/** The amount in a what-if: typed money ("£10", "10 quid", "a tenner") or a bare number that is not a time, a count or a date. */
function amountIn(raw: string): Pence | null {
  const said = moneyMentions(moneyWords(raw))[0];
  if (said) return said.pence;
  const t = normaliseText(raw).replace(/[?!,]+/g, ' ');
  for (const w of ['a tenner', 'tenner', 'a fiver', 'fiver', 'a score']) if (new RegExp(`\\b${w}\\b`).test(t)) return amountWords(w);
  const spoken = /\b((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|ten|five|fifteen|hundred)(?: (?:quid|pounds?))?)\b/.exec(t);
  const m = BARE_AMOUNT.exec(t);
  if (m && !/\b\d{1,2}(?:am|pm|st|nd|rd|th)\b|\b\d+ (?:days?|weeks?|months?|years?|people|mins?|hours?|times)\b|%/.test(t)) {
    const n = Math.round(Number(m[1]) * 100);
    if (n > 0) return n;
  }
  if (spoken) return amountWords(/quid|pound/.test(spoken[1]) ? spoken[1] : `${spoken[1]} quid`);
  return null;
}

const DAY_WORD = /\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thurs?|fri|sat|sun|weekend|this week|the week|week)\b/;
const NOW_WORD = /\b(?:now|today|tonight|right now|rn|this evening|this afternoon|for the day|lunch)\b/;
const WHAT_IF = /\b(?:if i|what if i|what if|say i|suppose i|supposing i|assuming i|imagine i|were i to|let'?s say i)\b/;
const IF_SPEND = /\b(?:spend|spent|spending|buy|bought|get|got|pay|paid|blow|blew|drop|use|used|do|did|go|went|grab|order|ordered|treat myself|splash out)\b/;
const ASKS_LEFT = /\b(?:left|leave|leaves|remain|remaining|have|got|be|afford|ok|okay|fine|enough|over|still|happen|change|mean|then|what about)\b|\?\s*$/;
// (Terra round 4, H5: the new amount said about the thing itself, "what about if it was 80", "and if it was 80", "what if it only cost 80",
// "or 80?", "would 80 be ok", "say 80 then", "80 instead?": a what-if or afford answer asked again with that amount.)
const FOLLOW_IF = new RegExp('^(?:(?:ok|okay|and|so|but|right|hmm|fine|alright|or|well|oh|ah|nah|no) )*(?:'
  + '(?:what|how) (?:if|about if|bout if) i (?:only |just )?(?:spend|spent|do|did|went|go|keep it to|stick to|cap it at|make it|spend only|paid|pay)'
  + '|(?:what|how) (?:about|bout) (?:only |just )?(?:£|\\d)'
  + '|(?:(?:what|how) (?:about |bout )?)?if (?:it|that|this|they|the [a-z]+|it all) (?:was|were|is|was only|were only|is only|only|cost|costs|only cost|came to|comes to|came in at|ended up|ended up being|was just) (?:at |about |around |like )?(?:only |just )?(?:£|\\d)'
  + '|if i (?:only|just) (?:spend|spent|do|did|pay|paid)'
  + '|(?:only|just) £?\\d+(?:\\.\\d\\d)?(?: quid| pounds)?(?: then)?$'
  + '|£?\\d+(?:\\.\\d\\d)?(?: quid| pounds)? instead$'
  + '|make it £?\\d|say £?\\d+(?:\\.\\d\\d)?(?: quid| pounds)?(?: then| instead)?$'
  + '|(?:would|could|will|can) (?:it be |i do |i manage |i go )?£?\\d+(?:\\.\\d\\d)?(?: quid| pounds)? (?:be )?(?:ok|okay|fine|alright|better|doable|work|instead)'
  + '|(?:is|what about) £?\\d+(?:\\.\\d\\d)?(?: quid| pounds)? (?:ok|okay|fine|alright|better|doable)(?: then| instead)?$'
  + '|(?:a |the )?cheaper one (?:at|for) £?\\d'
  + ')');
/** "80?", "£80?", "80 quid?": a bare new amount asked straight after a what-if or afford answer. */
const BARE_FOLLOW = /^(?:(?:and|or|so|ok|okay|hmm|what about|how about)\s+)?£?\d{1,5}(?:\.\d{1,2})?(?:\s?(?:quid|pounds?))?\s*\?+$/;
const AFFORD_ASK = /\b(?:afford|(?:can|could|would|will) i (?:go|do|have|get|spend|manage|treat|stretch to|run to|justify)|is it (?:ok|okay|fine|alright) (?:if|to)|would (?:it|that) be (?:ok|okay|fine|alright)|have i got enough|do i have enough|enough (?:for|to))\b/;
/** A regular cost, a cost weeks away or a price for later: the existing afford answers (spread over weeks, a monthly cost) keep these. */
const AFFORD_ELSEWHERE = /\b(?:a|per|each|every) (?:month|week|year)\b|\b(?:monthly|weekly|yearly)\b|\bin \d+ (?:weeks?|months?)\b|\bnext (?:month|year)\b|\bby (?:christmas|xmas|march|april|may|june|july|august|september|october|november|december|january|february)\b/;

interface WhatIf { amount: Pence; when: 'today' | 'week'; label?: string; day?: string }

/** A "what if I spend X" or "can I afford X" read: the amount, and whether it is about today or the rest of the week. */
function whatIfRead(raw: string, followOn: boolean): WhatIf | null {
  const t = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.split(' ').length > 22) return null;
  const amount = amountIn(raw);
  if (!amount) return null;
  const hypothetical = WHAT_IF.test(t) && IF_SPEND.test(t) && (ASKS_LEFT.test(t) || /^(?:(?:so|ok|okay|and|but|right|hmm) )?(?:what if|say|suppose|supposing|imagine)\b/.test(t));
  const affordAsk = AFFORD_ASK.test(t) && !AFFORD_ELSEWHERE.test(t);
  if (!hypothetical && !affordAsk && !(followOn && (FOLLOW_IF.test(t) || BARE_FOLLOW.test(String(raw ?? '').trim().toLowerCase())))) return null;
  const day = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.exec(t)?.[1];
  const when: 'today' | 'week' = NOW_WORD.test(t) && !DAY_WORD.test(t.replace(/\btoday\b/g, '')) ? 'today' : 'week';
  const label = /\b(?:go(?:ing)? out|night out|drinks|a night|out out)\b/.test(t) ? 'night out' : undefined;
  return { amount, when, ...(label ? { label } : {}), ...(day ? { day } : {}) };
}

/** The last thing they asked was a what-if or an afford question (so "what if i only spend 40" keeps its day and what it was for). */
function lastWhatIf(state: UserState, raw: string, now: Date): WhatIf | null {
  // (Only the text just before: an older what-if is not what "what about 30" is about.)
  const prev = [...(state.inbox ?? [])].reverse().filter((m) => String(m.text ?? '').trim() !== String(raw ?? '').trim()).slice(0, 1);
  for (const m of prev) {
    if (m.at && now.getTime() - Date.parse(m.at) > 30 * 60_000) return null;
    const r = whatIfRead(String(m.text ?? ''), false);
    if (r) return r;
    const topic = detectTopic(String(m.text ?? ''));
    if (topic?.kind === 'afford') return { amount: topic.amount, when: 'week', ...(topic.label ? { label: topic.label } : {}) };
  }
  return null;
}

/** The what-if answer: what today and the week would have left, from the engine's figures (capped by the balance as the fixed replies are). */
function whatIfReply(raw: string, state: UserState, snap: Snapshot, now: Date): CodeReply | null {
  const before = lastWhatIf(state, raw, now);
  const read = whatIfRead(raw, !!before);
  if (!read) return null;
  // ("can i afford a £60 jacket" as the rules read it: the existing afford answer, find offer and all.)
  const topic = detectTopic(raw);
  if (topic?.kind === 'afford' && !WHAT_IF.test(normaliseText(raw))) return null;
  // ("what if i only spend 40" straight after "can i afford to go out saturday, probably about 60": the same day and thing, a new amount.)
  const t = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  const follow = FOLLOW_IF.test(t) || BARE_FOLLOW.test(String(raw ?? '').trim().toLowerCase());
  const q = before && follow && !NOW_WORD.test(t) && !DAY_WORD.test(t) ? { ...before, amount: read.amount } : read;
  const { day: d, cap } = dayOf(state, snap);
  const leftToday = d.allowanceToday - d.spentToday;
  const leftWeek = d.remainingWeek;
  const note = ' I haven\'t logged anything.';
  if (q.when === 'today') {
    const afterToday = leftToday - q.amount;
    const afterWeek = leftWeek - q.amount;
    if (afterWeek < 0) return dayReply(`${money(q.amount)} would take you ${bold(`${money(-afterWeek)} over this week's amount`)}. You've got ${moneyLeft(Math.max(0, leftWeek))} left this week.${note}`, cap);
    if (afterToday < 0) return dayReply(`${money(q.amount)} is ${money(-afterToday)} more than the ${moneyLeft(Math.max(0, leftToday))} left for today, but the week can take it: you'd have ${bold(`${moneyLeft(afterWeek)} left this week`)}.${note}`, cap);
    return dayReply(`If you spend ${money(q.amount)} now, you'd have ${bold(`${moneyLeft(afterToday)} left for today`)} and ${moneyLeft(afterWeek)} for the rest of the week.${note}`, cap);
  }
  // (A day later this week, "saturday": checked against the rest of the week, never only today's share.)
  const text = afford.afford({ amount: q.amount, ...(q.label ? { label: q.label } : {}), remainingWeek: leftWeek, daysLeft: d.daysLeftIncludingToday });
  return dayReply(q.day ? `For ${q.day.charAt(0).toUpperCase()}${q.day.slice(1)}: ${text.charAt(0).toLowerCase()}${text.slice(1)}` : text, cap);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "how much will i have at christmas", "im gonna run out of money before christmas arent i"
// ---------------------------------------------------------------------------------------------------------------------------------

const XMAS = /\b(?:christmas|xmas|crimbo|chrimbo|chrissy)\b/;
const AHEAD_ASK = /\b(?:will i|am i|i'?m|im|gonna|going to|is it|have i got|do i have|how much|enough|last|make it|run out|running out|skint|broke|be ok|be okay|be alright|be fine|survive|stretch|left|have)\b/;
/** Spending at or since Christmas, a week or day before it, last year's, presents or a goal: other questions (their own answers). */
const NOT_AHEAD = /\b(?:spent|spend|spending|bought|buy|since|week before|day before|weekend before|last christmas|last xmas|christmas \d{4}|xmas \d{4}|gifts?|presents?|save|saving|goal|cancel|budget for|cost)\b/;

/** Christmas Day on or after today. */
function christmasFrom(today: IsoDay): IsoDay {
  const y = Number(today.slice(0, 4));
  const d = `${y}-12-25` as IsoDay;
  return d >= today ? d : (`${y + 1}-12-25` as IsoDay);
}

/** What the plan gives to spend from today to `day`: what is left this week, then the full weekly amount, the last week in part. */
function spendableUntil(snap: Snapshot, leftWeek: Pence, day: IsoDay): { total: Pence; weeks: number } {
  let total = Math.max(0, leftWeek);
  let weeks = 0;
  for (let start = addDays(snap.plan.weekStart, 7); start <= day; start = addDays(start, 7)) {
    const days = Math.min(7, diffDays(start, day) + 1);
    total += Math.floor(snap.plan.budget * days / 7);
    weeks += days / 7;
  }
  return { total, weeks };
}

function christmasReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!XMAS.test(t) || !AHEAD_ASK.test(t) || NOT_AHEAD.test(t) || /\d/.test(t) || t.split(' ').length > 18) return null;
  if (!(questionShape(raw) || /\b(?:aren'?t i|innit|right|am i|will i|isn'?t it)\s*$/.test(t) || /\b(?:run(?:ning)? out|skint|broke)\b/.test(t))) return null;
  const xmas = christmasFrom(snap.today);
  if (diffDays(snap.today, xmas) > 70) return null;
  const { day: d, cap } = dayOf(state, snap);
  const plan = snap.plan;
  const bills = billDatesUntil(snap, xmas);
  const billTotal = bills.reduce((s, b) => s + b.amount, 0);
  const big = [...bills].sort((a, b) => b.amount - a.amount)[0];
  const billLine = bills.length === 0 ? 'No bills are due before then.'
    : `Your bills before then come to ${money(billTotal)}${big && bills.length > 1 ? ` (the biggest is ${big.what}, ${billAmount(big.amount)} on ${formatDayShort(big.iso)})` : big ? ` (${big.what} on ${formatDayShort(big.iso)})` : ''}.`;
  if (plan.budget <= 0 || plan.shortfall) {
    return dayReply(`It could be tight: right now your bills come to more than I can see coming in, so there's no weekly amount to spend. ${billLine} Text "why" to see how I worked it out.`, cap);
  }
  const { total } = spendableUntil(snap, d.remainingWeek, xmas);
  const over = d.remainingWeek < 0 ? ` You're ${money(-d.remainingWeek)} over this week, so the next weeks will be a bit tighter.` : '';
  const lines = [`If you keep to your weekly amount you shouldn't run out before Christmas. ${billLine} They're set aside from what comes in, before your weekly amount.`,
    `Between now and 25 Dec you've got about ${bold(money(total))} to spend: ${d.remainingWeek > 0 ? `${moneyLeft(d.remainingWeek)} left this week, then ` : ''}${money(plan.budget)} a week.${over}`];
  // (With a balance Stash can see: what would be in their current accounts by then, as a check on the plan, said only when it is short.)
  if (balanceOn()) {
    const rows = balancesOf(state).rows.filter((r) => !r.card && r.currency === (state.profile.currency ?? 'GBP'));
    if (rows.length > 0) {
      const inBank = rows.reduce((s, r) => s + r.balance, 0);
      let comingIn = 0;
      for (const x of snap.analysis.incomes.filter((i) => i.status !== 'excluded' && i.counted && i.nextExpected)) {
        // (R4-2: pay twice a month is counted on its two dates.)
        const days = x.cadence === 'semi_monthly' && x.daysOfMonth ? semiMonthlyBetween(x.daysOfMonth, snap.today, xmas)
          : occurrencesBetween({ cadence: x.cadence, nextDue: x.nextExpected, ...(x.dayOfMonth ? { dayOfMonth: x.dayOfMonth } : {}) }, snap.today, xmas);
        comingIn += days.filter((day) => day >= snap.today).length * x.typicalAmount;
      }
      const end = inBank + comingIn - billTotal - total;
      if (end < 0) return { lock: 'balance', text: `${lines[1]}\n\nBut with what's in your account now (${money(inBank)}) and the pay I expect before then, spending all of that would leave you about ${money(-end)} short by Christmas. Keeping a bit back each week would help.` };
    }
  }
  return dayReply(lines.join('\n\n'), cap);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Terra round 6 (G2): "how much will i have by easter", "will i have enough by march", "how much will i have saved by summer": the
// Christmas projection above for any named day (Easter, Good Friday, summer, the end of the month, a month, the new year, their birthday
// when Stash knows it), with what each goal (and a goal just offered) would hold by then.
// ---------------------------------------------------------------------------------------------------------------------------------

/** The ask: what they will have (or have saved, or can spend) by a day. Never a spend in the past or a price. */
const BY_ASK = /\b(?:how much (?:will|would|do|could|shall) i (?:have|got|be able to spend|get to spend|have saved|have left|have to spend)|how much (?:money )?(?:will|would) i (?:have|have got)|how much (?:will|would) (?:i )?(?:be left|there be|have saved)|what (?:will|would) i have|will i (?:still )?have (?:enough|anything|much|any money|money)|how much can i spend (?:between now and|until|till|up to|before)|how much (?:will|would) i (?:have )?saved?|will i (?:be ok|be okay|be alright|be fine|make it|run out|be skint|be broke))\b/;
const BY_WORD = /\b(?:by|before|until|till|til|for|at|on|up to|between now and|come)\b|\bin (?:\d+|a|one|two|three|four|five|six) (?:weeks?|months?)\b/;
const BY_NOT = /\b(?:spent|bought|since|last|cost|costs|price|christmas|xmas|crimbo|chrimbo|payday|pay day|paid|get paid)\b/;

/** Easter Sunday of a year (the Gregorian computus). */
function easterOf(y: number): IsoDay {
  const a = y % 19; const b = Math.floor(y / 100); const c = y % 100; const d = Math.floor(b / 4); const e = b % 4;
  const f = Math.floor((b + 8) / 25); const g = Math.floor((b - f + 1) / 3); const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4); const k = c % 4; const l = (32 + 2 * e + 2 * i - h - k) % 7; const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` as IsoDay;
}

/** The named day in the text, on or after tomorrow, and how to say it; null when none is named (or a birthday Stash does not know). */
function namedDay(t: string, state: UserState, today: IsoDay): { iso: IsoDay; said: string } | null {
  const y = Number(today.slice(0, 4));
  const next = (f: (yr: number) => IsoDay): IsoDay => (f(y) > today ? f(y) : f(y + 1));
  if (/\beaster\b/.test(t)) { const iso = next(easterOf); return { iso, said: `Easter (${formatDayShort(iso)})` }; }
  if (/\bgood friday\b/.test(t)) { const iso = next((yr) => addDays(easterOf(yr), -2)); return { iso, said: `Good Friday (${formatDayShort(iso)})` }; }
  if (/\b(?:my )?(?:birthday|bday|b-day)\b/.test(t)) {
    const b = (state.memories ?? []).filter((m) => m.kind === 'event' && m.status === 'active' && /^birthday$/i.test(m.label) && m.day && m.day > today)
      .sort((p, q) => ((p.day ?? '') < (q.day ?? '') ? -1 : 1))[0];
    return b?.day ? { iso: b.day as IsoDay, said: `your birthday (${formatDayShort(b.day as IsoDay)})` } : null;
  }
  if (!/\b(?:summer|end of (?:the |this )?month|month end|next month|end of (?:the )?year|new year|next year|in \d+ (?:weeks?|months?)|in (?:a|one|two|three|four|five|six) (?:weeks?|months?)|january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(t)) return null;
  const iso = parseTargetDate(t, today);
  return iso ? { iso, said: formatDayShort(iso) } : null;
}

function byDayReply(raw: string, state: UserState, snap: Snapshot, held?: FlowState): CodeReply | null {
  const t = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!BY_ASK.test(t) || !BY_WORD.test(t) || BY_NOT.test(t) || t.split(' ').length > 18) return null;
  // (A figure is another question; so is a year, "by easter 2030": only the next one is projected.)
  if (/\d/.test(t.replace(/\bin \d+ (?:weeks?|months?)\b/g, ' '))) return null;
  const when = namedDay(t, state, snap.today);
  if (!when || when.iso <= snap.today || diffDays(snap.today, when.iso) > 400) return null;
  const { day: d, cap } = dayOf(state, snap);
  const plan = snap.plan;
  const weeks = Math.floor(diffDays(snap.today, when.iso) / 7);
  // What each goal would hold then: saved now plus its weekly amount for each whole week to go, never past its target.
  const goalLines: string[] = [];
  for (const g of state.goals.filter((x) => x.status === 'active' && x.weeklyContribution > 0)) {
    const by = Math.min(g.target, g.saved + g.weeklyContribution * weeks);
    goalLines.push(by >= g.target ? `Your ${g.name} goal would be done by then (${money(g.target)}).`
      : `Your ${g.name} goal would have about ${money(by)} saved by then (${money(g.weeklyContribution)} a week).`);
  }
  // (A goal just offered and not yet started, "put away 20 a week for a new laptop": what it would hold, if they start it.)
  const f = state.flow ?? held;
  const offered = f && f.type === 'goal' && f.awaiting === 'confirm' && f.proposal && f.proposal.weeklyContribution > 0 ? f.proposal : null;
  if (offered && !state.goals.some((g) => g.status === 'active' && g.name.toLowerCase() === offered.name.toLowerCase())) {
    const by = Math.min(offered.target, offered.saved + offered.weeklyContribution * weeks);
    goalLines.push(by >= offered.target ? `If you start the ${offered.name} goal, it would be done by then (${money(offered.target)}).`
      : `If you start the ${offered.name} goal, it would have about ${money(by)} by then (${money(offered.weeklyContribution)} a week).`);
  }
  if (plan.budget <= 0 || plan.shortfall) {
    return dayReply([`It could be tight before ${when.said}: right now your bills come to more than I can see coming in, so there's no weekly amount to spend. Text "why" to see how I worked it out.`, ...goalLines].join('\n\n'), cap);
  }
  const { total } = spendableUntil(snap, d.remainingWeek, when.iso);
  const lead = `Between now and ${when.said} you've got about ${bold(money(total))} to spend if you keep to your weekly amount: ${d.remainingWeek > 0 ? `${moneyLeft(d.remainingWeek)} left this week, then ` : ''}${money(plan.budget)} a week. Your bills are set aside before that.`;
  return dayReply([lead, ...goalLines].join('\n\n'), cap);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "How much exactly have I spent today, in pounds and pence?"
// ---------------------------------------------------------------------------------------------------------------------------------

const EXACT = /\b(?:exact(?:ly)?|precise(?:ly)?|to the (?:penny|pence|p)|(?:in )?pounds and pence|in pence|with (?:the )?pence|down to the penny|including (?:the )?pence|accurate(?:ly)?|the actual (?:figure|amount|number))\b/;

/** Today's or the week's spent or left, or a period's total, to the penny when they ask for it exactly. */
function exactReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = words(raw);
  // ("today's spending in pounds and pence please": asking for the exact figure is itself the request; with no figure in it, never a spend.)
  if (!EXACT.test(normaliseText(raw)) || /\d/.test(raw.replace(/\b20\d{2}\b/g, ''))) return null;
  const plainT = t.replace(new RegExp(EXACT.source, 'g'), ' ').replace(/\s+/g, ' ').trim();
  const left = /\b(?:left|remaining|can i spend|to spend)\b/.test(plainT);
  const spent = /\b(?:spent|spend|spending|gone out|went out)\b/.test(plainT);
  if (left === spent) return null;
  if (kindsOf(raw).length > 0) return null;
  const p = periodIn(t, state) ?? (/\bweek\b/.test(plainT) ? { key: 'this_week' as const } : /\btoday\b|\btonight\b/.test(plainT) || left ? { key: 'today' as const } : null);
  if (!p) return null;
  const { day: d, cap } = dayOf(state, snap);
  if ('key' in p && p.key === 'today') {
    if (left) return dayReply(`${bold(`${formatExact(Math.max(0, d.allowanceToday - d.spentToday))} left for today`)}, to the penny. ${formatExact(d.spentToday)} spent today.`, cap);
    return dayReply(`${bold(`${formatExact(d.spentToday)} spent today`)}, to the penny. ${d.spentToday > d.allowanceToday ? `That's ${formatExact(d.spentToday - d.allowanceToday)} over today's amount.` : `${formatExact(d.allowanceToday - d.spentToday)} left for today.`}`, cap);
  }
  if ('key' in p && p.key === 'this_week') {
    const sp = d.spentBeforeToday + d.spentToday;
    if (left) return dayReply(d.remainingWeek >= 0 ? `${bold(`${formatExact(d.remainingWeek)} left this week`)}, to the penny. ${formatExact(sp)} spent so far.` : `${bold(`${formatExact(-d.remainingWeek)} over this week's amount`)}, to the penny.`, cap);
    return dayReply(`${bold(`${formatExact(sp)} spent this week`)}, to the penny, leaving out bills.`, cap);
  }
  if (left || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
  const range = periodRange(p, snap);
  if (!range) return null;
  const view = seen(range, heldFrom(state, snap));
  if (!view) return null;
  const sp = spendingBetween(state, snap, view.from, range.to);
  const bills = sp.total - sp.everyday;
  const words2 = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  return { text: `${bold(`${formatExact(sp.total)} spent ${words2}`)}, to the penny${bills > 0 ? `, ${formatExact(bills)} of it on bills` : ''}.` };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "I am worried about the energy bills this winter. Will I be able to manage?"
// ---------------------------------------------------------------------------------------------------------------------------------

const WORRY = /\b(?:worr(?:y|ied|ying)|anxious|scared|afraid|frightened|stress(?:ed|ing)?|concerned|nervous|panick?(?:ing|ed)?|dread(?:ing)?|fret(?:ting)?|will i (?:be able to )?(?:manage|cope|afford|pay|keep up)|can i (?:manage|cope|keep up)|how will i (?:manage|cope|pay)|struggl(?:e|ing))\b/;
const BILL_KINDS: { words: RegExp; name: string; say: string }[] = [
  { words: /\b(?:energy|gas|electric(?:ity)?|heating|power)\b/, name: 'energy', say: 'energy bill' },
  { words: /\b(?:rent)\b/, name: 'rent', say: 'rent' },
  { words: /\bmortgage\b/, name: 'mortgage', say: 'mortgage' },
  { words: /\bcouncil tax\b/, name: 'council tax', say: 'council tax' },
  { words: /\bwater\b/, name: 'water', say: 'water bill' },
  { words: /\b(?:phone|mobile)\b/, name: 'phone', say: 'phone bill' },
  { words: /\b(?:broadband|internet|wifi)\b/, name: 'broadband', say: 'broadband' },
];

function billWorryReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!WORRY.test(t) || t.split(' ').length > 30 || /\b(?:suicid|kill myself|end it|self harm|hurt myself|bailiff|debt collector|eviction|evicted)\b/.test(t)) return null;
  const kind = BILL_KINDS.find((k) => k.words.test(t));
  if (!kind && !/\bbills?\b/.test(t)) return null;
  const plan = snap.plan;
  const weekly = plan.budget > 0 && !plan.shortfall ? ` After all your bills you've still got ${money(plan.budget)} a week to spend.` : '';
  if (plan.budget <= 0 || plan.shortfall) {
    // (Production readiness F, R8-6: MoneyHelper and Citizens Advice are UK services; anyone else is pointed at free debt advice where
    // they live. The country is decided as cantAdvise and guidanceTurn decide it: their home country when set, else the account's.)
    const home = state.profile.homeCountry?.toUpperCase();
    const uk = (home && /^[A-Z]{2}$/.test(home) ? home : countryFor(state.profile)) === 'GB';
    const help = uk ? 'MoneyHelper (moneyhelper.org.uk) or Citizens Advice can help for free' : 'a free debt advice service where you live can help';
    return { text: `That's a real worry, and you're not on your own with it. Right now your bills come to more than I can see coming in, so it is tight. Text "why" to see how I worked it out, and ${help} with bills you can't cover.` };
  }
  if (!kind) {
    const all = billsKept(snap).filter((o) => o.counted); // R4-8: what the week sets aside
    const monthly = Math.round(all.reduce((s, o) => s + o.weeklyEquivalent, 0) * 52 / 12);
    return { text: `It makes sense to think ahead. Your bills come to about ${money(monthly)} a month, and I set them aside from what comes in before your weekly amount, so as things stand they're covered.${weekly} If one goes up, I'll spot the bigger payment when it goes out and work it in.` };
  }
  const found = billsNamed(snap.analysis.obligations ?? [], kind.name).filter((o) => o.status !== 'excluded');
  if (found.length === 0) return { text: `I can't see ${kind.name === 'rent' || kind.name === 'council tax' ? kind.say : `a ${kind.say}`} going out of your bank, so it isn't in your figures. If you pay one, tell me how much and when and I'll count it.` };
  const total = found.reduce((s, o) => s + o.weeklyEquivalent, 0);
  const one = found.length === 1 ? found[0] : null;
  const what = one ? `Your ${kind.say}${one.label.toLowerCase().includes(kind.name) ? '' : ` (${one.label})`} is ${billAmount(one.amount)}${CADENCE_SAID[one.cadence] ? ` ${CADENCE_SAID[one.cadence]}` : ''}` : `Your ${kind.say}s come to about ${money(Math.round(total * 52 / 12))} a month`;
  const covered = found.every((o) => o.counted) ? `, and it's already set aside before your weekly amount, so as things stand it's covered.` : `. It isn't all set aside in your week yet.`;
  const winter = /\b(?:winter|cold|colder|go(?:es)? up|rise|rising|price)\b/.test(t) ? ' If it goes up this winter, I\'ll spot the bigger payment when it goes out and work it in.' : ' If it goes up, I\'ll spot the bigger payment when it goes out and work it in.';
  return { text: `It makes sense to think ahead. ${what}${covered}${weekly}${winter}` };
}

// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * The S6 answer for a text, or null. Order: the what-ifs and Christmas (they carry amounts and worry words other answers would misread),
 * bills, money in, spending, then the exact figures and the bill worry. Reads only.
 */
export function moreAnswer(raw: string, state: UserState, snap: Snapshot, now: Date, held?: FlowState): CodeReply | null {
  if (!raw || String(raw).length > 240) return null;
  // (A leading yes or no answers whatever Stash asked: the router applies it first and then routes the rest, which comes back here on its
  // own, router.ts leadThenRest. Never answered whole here, or the yes would be lost.)
  if (/^(?:yes|yeah|yea|yep|yup|ya|yh|no|nah|nope|sure|go on|please do)\b/.test(normaliseText(raw))) return null;
  return doubleChargeReply(raw, state, snap) ?? whatIfReply(raw, state, snap, now) ?? christmasReply(raw, state, snap) ?? byDayReply(raw, state, snap, held)
    ?? billsAheadReply(raw, state, snap) ?? allBillsReply(raw, state, snap) ?? monthlyOutReply(raw, state, snap) ?? oneBillReply(raw, state, snap)
    ?? namedIncomeReply(raw, state, snap) ?? payerIncomeReply(raw, state, snap) ?? averageIncomeReply(raw, state, snap) ?? earnedReply(raw, state, snap)
    ?? compareFollowUp(raw, state, snap) ?? tooMuchReply(raw, state, snap) ?? periodSpendReply(raw, state, snap)
    ?? exactReply(raw, state, snap) ?? billWorryReply(raw, state, snap);
}

// ---------------------------------------------------------------------------------------------------------------------------------
// "I think I may have been charged twice by Tesco on Tuesday": the BANK's payments, not only what they logged (router.ts twiceTurn)
// ---------------------------------------------------------------------------------------------------------------------------------

/** "Has Tesco taken two payments from me this week?", "was i double charged by amazon": the bank's payments (never a logged spend's words). */
function doubleChargeReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const t = normaliseText(raw);
  if (!/\b(?:twice|two payments|2 payments|double|doubled|duplicate|duplicated|two charges|charged again|taken again)\b/.test(t)) return null;
  if (!/\b(?:charged?|charging|taken|take|took|debited|billed|payments?|charges)\b/.test(t) || /\b(?:log|logged|add|added|count|counted|record|recorded|put in|entered)\b/.test(t)) return null;
  const text = bankTwiceReply(raw, state, snap.today);
  return text ? { lock: 'payments', text } : null;
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const CHARGE_STOP = new Set(['charges', 'duplicate', 'duplicated', 'doubled', 'from', 'two', '2', 'again', 'charge', 'charging', 'take', 'debit', 'bill', 'have', 'u', 'i', 'think', 'may', 'might', 'have', 'has', 'been', 'was', 'were', 'got', 'get', 'charged', 'twice', 'double', 'doubled', 'by', 'at',
  'from', 'on', 'the', 'my', 'me', 'a', 'an', 'could', 'can', 'you', 'u', 'check', 'please', 'pls', 'for', 'it', 'that', 'this', 'did', 'do', 'is', 'there',
  'and', 'or', 'so', 'just', 'taken', 'took', 'two', 'times', 'payment', 'payments', 'card', 'bank', 'account', 'debited', 'billed', 'see', 'if', 'whether',
  'look', 'into', 'out', 'money', 'paid', 'pay', 'same', 'thing', 'again', 'think', 'feel', 'like', 'seems', 'looks', 'by', 'mistake', 'wrongly', 'today',
  'yesterday', 'last', 'week', 'this', 'tesco?', 'stash', 'hey', 'hi', 'ok', 'okay', 'sorry', 'wonder', 'wondering', 'twice?', 'in', 'up', 'say', 'says', 'shows']);

/** The day a "charged twice" question names: today, yesterday or the last such weekday; null for no day (the last 7 days are looked at). */
function chargeDay(t: string, today: IsoDay): IsoDay | null {
  if (/\btoday\b/.test(t)) return today;
  if (/\byesterday\b/.test(t)) return addDays(today, -1);
  const w = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
  if (w < 0) return null;
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
  return addDays(today, -(((dow - w) + 7) % 7));
}

/**
 * "charged twice by Tesco on Tuesday": the bank's own payments to that shop on that day (the last 7 days when no day is said), each
 * amount seen twice or more said plainly. Null: no shop word in the text (the logged-spend check answers as before).
 */
export function bankTwiceReply(raw: string, state: UserState, today: IsoDay): string | null {
  const t = normaliseText(raw).replace(/[?!.,]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/\b(?:charged?|charging|taken|take|took|debited|debit|billed|double|paid|twice)\b/.test(t)) return null;
  const said = t.split(' ').filter((w) => w.length > 1 && !CHARGE_STOP.has(w) && !WEEKDAYS.includes(w) && !/^\d/.test(w));
  if (said.length === 0 || said.length > 3) return null;
  const on = chargeDay(t, today);
  const from = on ?? addDays(today, -6);
  const to = on ?? today;
  const all = (state.analysis?.txns && state.analysis.txns.length > 0 ? state.analysis.txns : state.txns) as Txn[];
  const shopOf = (x: Txn) => `${merchantName(x)} ${x.description ?? ''} ${x.counterparty ?? ''}`.toLowerCase();
  const toShop = all.filter((x) => x.amount < 0 && !x.id.startsWith('cash_') && said.every((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(shopOf(x))));
  if (toShop.length === 0) return null;
  const name = titleOf(merchantName(toShop[0]) || said.join(' '));
  const inDays = toShop.filter((x) => x.date >= from && x.date <= to);
  const when = on ? `on ${formatDayShort(on)}` : 'in the last week';
  if (inDays.length === 0) {
    const nearest = [...toShop].filter((x) => x.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    return `I can't see a ${name} payment ${when} in your bank${nearest ? `. The last one was ${formatExact(-nearest.amount)} on ${formatDayShort(nearest.date)}` : ''}, so nothing was taken twice.`;
  }
  const groups = new Map<string, Txn[]>();
  for (const x of inDays) groups.set(`${x.date}|${x.amount}`, [...(groups.get(`${x.date}|${x.amount}`) ?? []), x]);
  const twice = [...groups.values()].filter((g) => g.length > 1);
  if (twice.length > 0) {
    const g = twice[0];
    return `Yes, I can see ${g.length} payments of ${formatExact(-g[0].amount)} to ${name} on ${formatDayShort(g[0].date)}. If you only paid once, ask ${name} or your bank to refund the extra one.`;
  }
  if (inDays.length === 1) return `I can only see one ${name} payment ${when}: ${formatExact(-inDays[0].amount)} on ${formatDayShort(inDays[0].date)}. So it doesn't look like you were charged twice.`;
  return `I can see ${inDays.length} ${name} payments ${when}, each a different amount: ${inDays.map((x) => `${formatExact(-x.amount)} on ${formatDayShort(x.date)}`).join(', ')}. None of them looks like a copy of another.`;
}

export const _test = { allBillsReply, amountIn, whatIfRead, leftOver, words, christmasFrom, spendableUntil, chargeDay, easterOf, namedDay, byDayReply };

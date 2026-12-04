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
//
// Review fix 2 (18 Nov 2026): the rule for a code answer is that its figures are the SAME figures, rounded the SAME way, that the fixed
// replies give for the same thing (a "left" figure rounds down, moneyLeft, MON-10; a spent figure in the house format, money), and that
// it answers only when the WHOLE text is that question (askWhole.ts: any word left over and it steps aside). A breakdown's lines add up
// to its total, money back included (openChat.ts spendingBetween). Coverage is said per linked bank. With no bank there is no money in.
import type { Category, Goal, IsoDay, Snapshot, Txn, UserState } from '../types';
import { isPersonToPerson, merchantName, normaliseKey } from '../engine/normalise';
import { forecourtOwnWord, nameWords, ownName, PROCESSOR_NAMES, SEPARATE_BUSINESS_WORDS } from '../engine/refunds';
import { obligationTxnIds } from '../engine/analyse';
import { occurrencesBetween } from '../engine/week';
import { addDays, formatDayMonth, formatDayShort, weekdayOf } from '../clock';
import { billAmount, bold, money, moneyLeft, plural } from '../copy/format';
import { floorToPound, formatExact, formatSpent } from '../money';
import { nearWord } from './slips';
import { diffDays } from '../clock';
import { spendToday, weekStatus } from '../copy/replies';
import { dropLead, goalSlot, PERIOD as PERIOD_RE, shapes, wholeAsk, wholeMatch } from './askWhole';
import type { Period } from './askRead';
import { planOn } from './planTurn';
import { normaliseText, parseRules } from './rules';
import { billDatesUntil, goalPace, moneyInBetween, nextPayOf, spendingBetween, type Spending } from './openChat';
import { balancesOf, type BalanceRow } from '../bank/balances';
import { banksOf } from '../bank/banks';
import { balanceOn } from '../features';
import { accountAmount, balanceCapLine, safeAccountName } from '../copy/balance';
import { balancesAsOf } from './balanceTurn';
import { capByBalance } from '../engine/balanceCap';
import { SUB_KIND, type SubKind } from './askRead';
import { correctionShape, DAY_NAMES, followUpShape, kindsOf, oneGoalAsked, openGoals, periodOf, questionShape, rulesOwnQuestion, tidyAsk, type PeriodKey } from './askRead';
import * as askCopy from '../copy/ask';
import { peopleMoneyPlanned } from './peopleMoney';
import { privateModeOn } from '../lock/privateMode';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A code answer and the private-mode lock it goes out under (router.ts sayLocked), exactly as the fixed reply for that topic:
 * 'balance' (a bank balance, or a figure capped by one), 'income' (money in, or the pay day). No lock: open in chat.
 */
export interface CodeReply { text: string; lock?: 'balance' | 'income' | 'payments' }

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
  // (Review fix 2: read after the greeting and filler words are dropped too, so "please how close am i to italy" asks.)
  // (Review fix 3, finding 4: and after a leading yes / no / ok, "yes how much did i spend in october".)
  const rest = dropLead(normaliseText(String(raw ?? '')), raw);
  return questionShape(raw) || questionShape(wholeAsk(raw)) || questionShape(rest) || followUpShape(raw) || correctionShape(raw) || IMPERATIVE.test(tidyAsk(raw));
}

/** Every code answer's gate: it asks, carries no figure, reports no spend and is not an afford question. */
/** The few shops whose name has a digit (a small list on purpose): "O2" (and its "02" typo), "Three" ("3"), "7-Eleven", "99p Stores" (review fix 7, F). */
const AFTER_NAME = String.raw`(?=$|[?!.,]|\s+(?:this|last|in|on|during|since|so|today|yesterday|over|for|the|before|after)\b)`;
const DIGIT_SHOPS = new RegExp(String.raw`\b(at|on|with|to) (?:the )?(?:o2|02|3|7[- ]?eleven|99p stores?)${AFTER_NAME}`, 'gi');
/** Any other name of letters and digits after "at" ("at xyz-123"): a shop, unless it is a time, an ordinal or an amount ("at 3pm", "5th", "10k"). */
const MIXED_NAME = new RegExp(String.raw`\b(at|on|with) (?:the )?((?=[a-z0-9-]*\d)(?=[a-z0-9-]*[a-z])[a-z0-9]+(?:-[a-z0-9]+)*)${AFTER_NAME}`, 'gi');
const NOT_A_NAME = /^\d+(?:am|pm|st|nd|rd|th|k|p|x|s|ish)$|^\d+(?:hrs?|mins?|days?|wks?|weeks?)$/i;
export function ask(raw: string): boolean {
  return asksSomething(raw) && askBare(raw);
}
/**
 * Review fix 2: the same gate without the question form, for shapes that can only be a question when they cover the whole text ("bills
 * next week", "money left this week", "next payday"). ("the last 14 days" names a period, not an amount.)
 */
export function askBare(raw: string): boolean {
  // (Review fix 3, finding 8: "December 2025" and "2 weeks ago" name a period, not an amount.)
  // (Live retest, 3 Dec 2026: the first day of two, "from 1 to 3 november", "between the 1st and 3rd of nov", "nov 1 to 3", is a day.)
  const MON = '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)';
  const figures = raw.replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s*(?:to|until|till|til|through|thru|and|up to|[-–—])\\s*(?=(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MON}\\b)`, 'gi'), ' ')
    .replace(new RegExp(`\\b(${MON} (?:the )?\\d{1,2}(?:st|nd|rd|th)?)\\s*(?:to|until|till|til|through|thru|and|up to|[-–—])\\s*(?:the )?\\d{1,2}(?:st|nd|rd|th)?\\b(?! ${MON})`, 'gi'), '$1')
    .replace(/\b(?:last|past) \d{1,2} days\b/gi, ' ').replace(/\b\d{1,2} (?:weeks?|days?|months?) ago\b/gi, ' ')
    .replace(/\b(january|february|march|april|may|june|july|august|september|october|november|december),? 20\d{2}\b/gi, '$1')
    // (Review fix 4, L2: "Q3", "in 2025" name a period too.)
    .replace(/\b(?:q|quarter )[1-4](?: (?:of )?20\d{2})?\b/gi, ' ').replace(/\b(?:in|for|during|over|of|since) 20\d{2}\b/gi, ' ')
    // (Open items, 19 Nov: a date by day and month, "5 march 2026", "the 3rd of november", "nov 8th", and a named day's year, "christmas
    // 2025", name a day, not an amount.)
    .replace(/\b\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b(?:,? 20\d{2}\b)?/gi, ' ')
    .replace(/\b(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec) (?:the )?\d{1,2}(?:st|nd|rd|th)?\b(?:,? 20\d{2}\b)?/gi, ' ')
    .replace(/\b(christmas(?: day| eve)?|xmas|boxing day|new year'?s (?:day|eve)|nye|halloween|valentine'?s(?: day)?|bonfire night) 20\d{2}\b/gi, '$1')
    // (Review fix 5, finding 2: a shop whose name has a digit, "at o2", "at 7-eleven", "at 3", names a shop, not an amount.)
    .replace(DIGIT_SHOPS, '$1 shop').replace(MIXED_NAME, (m: string, at: string, w: string) => (NOT_A_NAME.test(w) ? m : `${at} shop`));
  return !TYPED_FIGURE.test(figures) && !reportsSpend(raw) && !AFFORD.test(tidyAsk(raw));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Periods, and what Stash can see
// ---------------------------------------------------------------------------------------------------------------------------------

export function monthStart(day: IsoDay): IsoDay { return `${day.slice(0, 8)}01` as IsoDay; }
export function monthEnd(start: IsoDay): IsoDay {
  const y = Number(start.slice(0, 4)); const m = Number(start.slice(5, 7));
  return `${start.slice(0, 8)}${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` as IsoDay;
}
export function shiftMonths(start: IsoDay, n: number): IsoDay {
  const y = Number(start.slice(0, 4)); const m = Number(start.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12); const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}-01` as IsoDay;
}

type RangeKey = PeriodKey | 'span' | 'month' | 'last_n_days' | 'weeks_ago' | 'days_ago' | 'year' | 'weekend' | 'tax_year' | 'since' | 'day' | 'week_before_day' | 'quarter';
/** A spending period as days, with how a reply names it. Null for "before payday", a typical amount, and "the week before" unresolved. */
export function periodRange(p: Period, snap: Snapshot): { from: IsoDay; to: IsoDay; words: string; key: RangeKey } | null {
  const today = snap.today;
  const ms = monthStart(today);
  if ('lastDays' in p) return { from: addDays(today, -(p.lastDays - 1)), to: today, words: `in the last ${p.lastDays} days`, key: 'last_n_days' };
  if ('month' in p) {
    const now = Number(today.slice(5, 7));
    const thisYear = Number(today.slice(0, 4));
    // (Review fix 3, finding 8: "December 2025" is that month; a year typed with this month is this month.)
    if (p.year !== undefined && p.year !== thisYear) {
      const start = `${p.year}-${String(p.month).padStart(2, '0')}-01` as IsoDay;
      if (start > today) return null;
      return { from: start, to: monthEnd(start), words: `in ${MONTH_NAMES[p.month - 1]} ${p.year}`, key: 'month' };
    }
    if (p.month === now) return { from: ms, to: today, words: 'this month so far', key: 'this_month' };
    if (p.year !== undefined && p.month > now) return null; // (a month still to come this year: no spending yet)
    const back = (now - p.month + 12) % 12;
    const start = shiftMonths(ms, -back);
    // (A month after this one is last year's: said with its year, so "December" in November is never read as this December.)
    const year = start.slice(0, 4) !== today.slice(0, 4) ? ` ${start.slice(0, 4)}` : '';
    return { from: start, to: monthEnd(start), words: `in ${MONTH_NAMES[p.month - 1]}${year}`, key: 'month' };
  }
  // Review fix 3 (finding 4): weeks, days and months ago, a year, a weekend.
  if ('weeksAgo' in p) {
    if (p.weeksAgo === 1) return periodRange({ key: 'last_week' }, snap);
    const s = addDays(snap.plan.weekStart, -7 * p.weeksAgo);
    return { from: s, to: addDays(s, 6), words: `the week of ${formatDayMonth(s)} (${p.weeksAgo} weeks ago)`, key: 'weeks_ago' };
  }
  if ('daysAgo' in p) { const d = addDays(today, -p.daysAgo); return { from: d, to: d, words: `on ${formatDayShort(d)}`, key: 'days_ago' }; }
  if ('monthsAgo' in p) {
    if (p.monthsAgo === 1) return periodRange({ key: 'last_month' }, snap);
    const s = shiftMonths(ms, -p.monthsAgo);
    return { from: s, to: monthEnd(s), words: `in ${MONTH_NAMES[Number(s.slice(5, 7)) - 1]}${s.slice(0, 4) !== today.slice(0, 4) ? ` ${s.slice(0, 4)}` : ''}`, key: 'month' };
  }
  if ('year' in p && !('quarter' in p)) { // (a quarter with its year has a year too: never this branch)
    const y = Number(today.slice(0, 4)) - (p.year === 'last' ? 1 : 0);
    return p.year === 'this'
      ? { from: `${y}-01-01` as IsoDay, to: today, words: 'this year so far', key: 'year' }
      : { from: `${y}-01-01` as IsoDay, to: `${y}-12-31` as IsoDay, words: `last year (${y})`, key: 'year' };
  }
  if ('weekend' in p) {
    // (The plan's week runs Monday to Sunday: its weekend is its last two days. On a Saturday or Sunday "the weekend" is this one.)
    const sat = addDays(snap.plan.weekStart, 5);
    const thisOne = today >= sat;
    if (p.weekend === 'this' || thisOne) {
      if (!thisOne) return null; // (this weekend is still to come)
      return { from: sat, to: today, words: today === sat ? 'this weekend so far (Saturday)' : 'this weekend', key: 'weekend' };
    }
    const lastSat = addDays(sat, -7);
    return { from: lastSat, to: addDays(lastSat, 1), words: `last weekend (${formatDayMonth(lastSat)} to ${formatDayMonth(addDays(lastSat, 1))})`, key: 'weekend' };
  }
  if ('before' in p) return null;
  // Review fix 4 (L2, L3): the new periods. A period still to come has no spending to see (null: the honest line, cantLine).
  if ('future' in p) return null;
  const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` as IsoDay;
  const thisYear = Number(today.slice(0, 4));
  /** The latest m/d on or before today. */
  const latest = (m: number, d: number) => (ymd(thisYear, m, d) <= today ? ymd(thisYear, m, d) : ymd(thisYear - 1, m, d));
  if ('taxYear' in p) {
    // (A UK tax year runs 6 April to 5 April.)
    const start = latest(4, 6);
    if (p.taxYear === 'this') return { from: start, to: today, words: `this tax year so far (from ${formatDayMonth(start)} ${start.slice(0, 4)})`, key: 'tax_year' };
    const s = ymd(Number(start.slice(0, 4)) - 1, 4, 6);
    return { from: s, to: addDays(start, -1), words: `last tax year (${formatDayMonth(s)} ${s.slice(0, 4)} to ${formatDayMonth(addDays(start, -1))} ${start.slice(0, 4)})`, key: 'tax_year' };
  }
  if ('since' in p) {
    const k = DAY_NAMES[p.since];
    const from = latest(k.m, k.d);
    return { from, to: today, words: `since ${k.name} (${formatDayMonth(from)}${from.slice(0, 4) !== today.slice(0, 4) ? ` ${from.slice(0, 4)}` : ''})`, key: 'since' };
  }
  // Merge M2 (XR4-10): a named day this year that is still to come within 14 days ("on christmas" on 20 Dec) is this year's, never last
  // year's said with its year: still to come, so nothing to see (null: the honest line).
  // (Merge M3, MR1b F4: next year's day too: "new year's day" asked 18 to 31 Dec is the 1 Jan to come, never this year's 1 Jan, 11 months
  // back, said with no year.)
  const soon = (m: number, d: number): IsoDay | null => {
    for (const y of [thisYear, thisYear + 1]) { const t = ymd(y, m, d); if (t > today && t <= addDays(today, 14)) return t; }
    return null;
  };
  // (A day answered from 300 days back or more names its year, whichever year it is.)
  const yearSaid = (d: IsoDay) => d.slice(0, 4) !== today.slice(0, 4) || d <= addDays(today, -300);
  // (Open items, 19 Nov: a named day with its year or as last / this / next year's, and a date by day and month. One still to come has no
  // spending to see (null: the honest line); "last christmas" is the latest one before today.)
  // Live retest, 3 Dec 2026: two dates. The end is the latest such day on or before today unless its year is typed; the start is the same
  // year, or the year before when that would put it after the end ("28 dec to 3 jan"). An end still to come stops at today.
  if ('span' in p || 'sinceDate' in p) {
    const real = (d: IsoDay, dd: number) => !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).getUTCDate() === dd;
    const said = (d: IsoDay) => `${formatDayMonth(d)}${yearSaid(d) ? ` ${d.slice(0, 4)}` : ''}`;
    if ('sinceDate' in p) {
      const { m, d: dd, y } = p.sinceDate;
      const from = y !== undefined ? ymd(y, m, dd) : latest(m, dd);
      if (!real(from, dd) || from > today) return null;
      return { from, to: today, words: `since ${said(from)}`, key: 'span' };
    }
    const { from: a, to: b } = p.span;
    // (An end with no year that has not come yet this year, in a span that has begun: this year's, cut at today.)
    const startThisYear = ymd(a.y ?? b.y ?? thisYear, a.m, a.d);
    const endRaw = b.y !== undefined ? ymd(b.y, b.m, b.d) : (ymd(thisYear, b.m, b.d) > today && a.y === undefined && startThisYear <= today && startThisYear <= ymd(thisYear, b.m, b.d)) ? ymd(thisYear, b.m, b.d) : latest(b.m, b.d);
    let from = ymd(a.y ?? Number(endRaw.slice(0, 4)), a.m, a.d);
    if (from > endRaw && a.y === undefined) from = ymd(Number(endRaw.slice(0, 4)) - 1, a.m, a.d);
    if (!real(from, a.d) || !real(endRaw, b.d) || from > endRaw || from > today) return null;
    const to = endRaw > today ? today : endRaw;
    return { from, to, words: from === to ? `on ${formatDayShort(from)}${yearSaid(from) ? ` ${from.slice(0, 4)}` : ''}` : `from ${said(from)} to ${said(to)}`, key: 'span' };
  }
  if ('date' in p) {
    const { m, d: dd, y } = p.date;
    const d = y !== undefined ? ymd(y, m, dd) : latest(m, dd);
    if (Number.isNaN(Date.parse(`${d}T12:00:00Z`)) || new Date(`${d}T12:00:00Z`).getUTCDate() !== dd || d > today) return null;
    return { from: d, to: d, words: `on ${formatDayShort(d)}${yearSaid(d) || y !== undefined ? ` ${d.slice(0, 4)}` : ''}`, key: 'day' };
  }
  if ('day' in p && (p.which || p.dayYear !== undefined)) {
    const k = DAY_NAMES[p.day];
    const d = p.dayYear !== undefined ? ymd(p.dayYear, k.m, k.d) : p.which === 'last' ? (latest(k.m, k.d) < today ? latest(k.m, k.d) : ymd(thisYear - 1, k.m, k.d))
      : p.which === 'this' ? ymd(thisYear, k.m, k.d) : null;
    if (!d || d > today) return null;
    return { from: d, to: d, words: `on ${k.name} ${d.slice(0, 4)} (${formatDayShort(d)})`, key: 'day' };
  }
  if ('day' in p) {
    const k = DAY_NAMES[p.day];
    if (soon(k.m, k.d)) return null;
    const d = latest(k.m, k.d);
    return { from: d, to: d, words: `on ${k.name} (${formatDayShort(d)}${yearSaid(d) ? ` ${d.slice(0, 4)}` : ''})`, key: 'day' };
  }
  if ('weekBefore' in p) {
    const k = DAY_NAMES[p.weekBefore];
    // (Merge M2, XR4-10: the week before a day this year still to come within 14 days: the part already past, "so far"; none of it past
    // yet: the honest line.)
    const coming = soon(k.m, k.d);
    if (coming) {
      const from = addDays(coming, -7);
      if (from > today) return null;
      return { from, to: today, words: `the week before ${k.name} so far (${formatDayMonth(from)} to ${formatDayMonth(today)})`, key: 'week_before_day' };
    }
    const d = latest(k.m, k.d);
    const from = addDays(d, -7);
    return { from, to: addDays(d, -1), words: `the week before ${k.name} (${formatDayMonth(from)} to ${formatDayMonth(addDays(d, -1))}${yearSaid(d) ? ` ${d.slice(0, 4)}` : ''})`, key: 'week_before_day' };
  }
  if ('quarter' in p) {
    const QN = ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec'];
    // (No year said: the latest of that quarter begun, the current one or the last completed.)
    const y = p.year ?? (ymd(thisYear, p.quarter * 3 - 2, 1) <= today ? thisYear : thisYear - 1);
    const from = ymd(y, p.quarter * 3 - 2, 1);
    if (from > today) return null;
    const end = monthEnd(ymd(y, p.quarter * 3, 1));
    const to = end > today ? today : end;
    return { from, to, words: `in Q${p.quarter}${y !== thisYear ? ` ${y}` : ''} (${QN[p.quarter - 1]})${to === today ? ' so far' : ''}`, key: 'quarter' };
  }
  if ('calYear' in p) {
    if (p.calYear > thisYear) return null;
    if (p.calYear === thisYear) return periodRange({ year: 'this' }, snap);
    return { from: ymd(p.calYear, 1, 1), to: ymd(p.calYear, 12, 31), words: `in ${p.calYear}`, key: 'year' };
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
  return null;
}

/**
 * Review fix 3 (finding 4): the period of a question, with "the week / month / day before" read against the period of the person's last
 * question (the one before this text): "how much did I spend last week" then "and the week before?" is the week before that one. Null
 * when it cannot be told (no earlier period): then it is not answered as any period.
 */
export function periodIn(raw: string, state: UserState): Period | null {
  const p = periodOf(raw);
  if (!p || !('before' in p)) return p;
  // (The person's earlier texts, newest first, this one left out. Each "and the week before?" in a row steps one further back.)
  const texts = [...(state.inbox ?? [])].reverse().map((m) => String(m.text ?? ''));
  if (texts[0]?.trim() === String(raw ?? '').trim()) texts.shift();
  let steps = 1;
  // (Review fix 4, L4: "and before that?" takes the unit of the last period asked: a week, a month or a day.)
  let unit: 'week' | 'month' | 'day' | null = p.before === 'any' ? null : p.before;
  for (const x of texts.slice(0, 6)) {
    const q = periodOf(x);
    if (!q) continue;
    if ('before' in q) {
      if (q.before !== 'any' && unit && q.before !== unit) return null;
      if (!unit && q.before !== 'any') unit = q.before;
      steps++;
      continue;
    }
    unit ??= unitOf(q);
    return unit ? stepBack(q, unit, steps) : null;
  }
  return null;
}

/** Review fix 4 (L4): the unit a period steps back in: a week, a month or a day. Null for any other period. */
function unitOf(q: Period): 'week' | 'month' | 'day' | null {
  if (('key' in q && (q.key === 'this_week' || q.key === 'last_week')) || 'weeksAgo' in q) return 'week';
  if (('key' in q && (q.key === 'this_month' || q.key === 'last_month')) || 'monthsAgo' in q || ('month' in q && q.year === undefined)) return 'month';
  if (('key' in q && (q.key === 'today' || q.key === 'yesterday')) || 'daysAgo' in q) return 'day';
  return null;
}

/** A period moved `n` weeks, months or days back (only a period of that unit can be). */
function stepBack(q: Period, unit: 'week' | 'month' | 'day', n: number): Period | null {
  if (unit === 'week') {
    const base = 'key' in q && q.key === 'this_week' ? 0 : 'key' in q && q.key === 'last_week' ? 1 : 'weeksAgo' in q ? q.weeksAgo : null;
    if (base === null) return null;
    return base + n === 1 ? { key: 'last_week' } : { weeksAgo: base + n };
  }
  if (unit === 'month') {
    const base = 'key' in q && q.key === 'this_month' ? 0 : 'key' in q && q.key === 'last_month' ? 1 : 'monthsAgo' in q ? q.monthsAgo : null;
    if (base !== null) return base + n === 1 ? { key: 'last_month' } : { monthsAgo: base + n };
    if ('month' in q && q.year === undefined) return { month: ((q.month - 1 - n) % 12 + 12) % 12 + 1 };
    return null;
  }
  const base = 'key' in q && q.key === 'today' ? 0 : 'key' in q && q.key === 'yesterday' ? 1 : 'daysAgo' in q ? q.daysAgo : null;
  if (base === null) return null;
  return base + n === 1 ? { key: 'yesterday' } : { daysAgo: base + n };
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

/**
 * Terra test (20 Nov 2026): can Stash see money coming in? With a bank linked, yes. With none, only for a demo person whose history came
 * with their persona (the simulator's accounts: no bank record, but a bank's payments, and "no bank linked" beside them read as nonsense)
 * and who never linked or removed one. A launch person with no bank (or one removed) sees no new money coming in, so still none; cash
 * logs alone never show money in.
 */
export function seesMoneyIn(state: UserState): boolean {
  if (banksOf(state).length > 0) return true;
  if (state.profile.personaId === 'bank' /* (onboard.ts BANK_IN_CHAT: the launch flow) */ || (state.removedBanks?.length ?? 0) > 0) return false;
  return state.txns.some((t) => t.type !== 'cash_manual' && t.amount > 0);
}

/**
 * Review fix 2 (finding 4): the first day Stash sees each linked bank: the oldest payment on that bank's accounts (or, with none yet,
 * the day it was linked). One bank's history can start long after another's.
 */
export function bankStarts(state: UserState, snap: Snapshot): { name: string; from: IsoDay }[] {
  const txns = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  return banksOf(state).map((b) => {
    const ids = new Set((b.accounts ?? []).map((a) => a.id));
    let first: IsoDay | null = null;
    for (const t of txns) if (t.account && ids.has(t.account) && (!first || t.date < first)) first = t.date;
    // Review fix 3 (finding 9): the bank data gives no history-start date, only when it was linked; from the link on Stash sees every
    // payment it makes, so a quiet bank never starts after its link day (no "from Chase only" for a week after both were linked). Its
    // first payment is used only when that is earlier (the history the bank gave back from the link).
    const linked = b.linkedAt?.slice(0, 10) as IsoDay | undefined;
    const from = first && linked ? (first < linked ? first : linked) : first ?? linked ?? snap.today;
    return { name: b.institution ?? 'your bank', from: from as IsoDay };
  });
}

/** "before 1 Oct, from Chase only": said beside a figure for a period one linked bank's history does not reach back to. Null when all do. */
function coverNote(state: UserState, snap: Snapshot, from: IsoDay): string | null {
  const starts = bankStarts(state, snap);
  if (starts.length < 2) return null;
  const late = starts.filter((b) => b.from > from);
  const early = starts.filter((b) => b.from <= from);
  if (late.length === 0 || early.length === 0) return null;
  const until = late.map((b) => b.from).sort()[0];
  // (Review fix 4, C1 audit: the linked bank list is a locked topic, 'bank_list': in private mode the note says it without the banks' names.)
  return askCopy.coverNote(formatDayMonth(until), privateModeOn(state) ? [early.length === 1 ? 'one of your banks' : 'some of your banks'] : early.map((b) => b.name));
}

/** The days of a range Stash can see: null when none (the range ends before heldFrom), else from where it starts seeing. */
export function seen(range: { from: IsoDay; to: IsoDay }, held: IsoDay): { from: IsoDay; part: boolean } | null {
  if (held > range.to) return null;
  return held > range.from ? { from: held, part: true } : { from: range.from, part: false };
}

/** What is said beside a figure about the days it covers: part of the period (heldNote), or one bank only before a day (coverNote). */
export function notesFor(state: UserState, snap: Snapshot, view: { from: IsoDay; part: boolean }): string[] {
  return [view.part ? askCopy.heldNote(formatDayMonth(view.from)) : null, coverNote(state, snap, view.from)].filter((x): x is string => !!x);
}

/** How a category is said back: the word they used when it is the category's own, else the category's plain name. */
const CAT_NAME: Record<string, string> = { Food: 'food', Transport: 'transport', Shopping: 'shopping', Entertainment: 'going out', Health: 'health', Subscriptions: 'subscriptions', Bills: 'bills', Housing: 'rent and housing', Other: 'other things' };

/**
 * Review fix 3 (finding 5): how a set of lines and their total are said so the lines a person reads add up to the total they read: the
 * house format (money) when the rounded lines sum to the rounded total, else every figure in pounds and pence (formatExact). With
 * money back in it, always pounds and pence (a net of rounded figures is never a sum anyone can check). `shown` is the format the lines
 * use when they do add up (bills pass billAmount, R4-9).
 */
export function lineFormat(lines: number[], total: number, back = 0, shown: (p: number) => string = money): (p: number) => string {
  if (back > 0) return formatExact;
  const pounds = (p: number) => Number(shown(Math.abs(p)).replace(/[^\d.]/g, ''));
  const sum = lines.reduce((s, v) => s + Math.sign(v) * pounds(v), 0);
  return Math.abs(sum - pounds(total)) < 0.005 ? shown : formatExact;
}

/** A total with money back said in words that are true: "£76 spent, £100 back: £24 more came back than went out". */
function totalWords(sp: Spending, f: (p: number) => string = money): string {
  if (sp.back <= 0) return askCopy.totalPlain(f(sp.total));
  return sp.net >= 0 ? askCopy.totalNet(f(sp.spent), f(sp.back), f(sp.net)) : askCopy.totalBackMore(f(sp.spent), f(sp.back), f(-sp.net));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The answers. Each one's shapes cover the WHOLE text (askWhole.ts): {P} one period, {K} kinds of spending, {G} a goal.
// ---------------------------------------------------------------------------------------------------------------------------------

const SPENT = "(?:have i |did i |i've |i have |i |have we |did we )?(?:spent|spend|spending|blown|blew|blow|gone through|got through|put)";
const KIND_SHAPES = shapes([
  `(?:and |what about |how about )?how much ${SPENT}(?: in total| altogether)?(?: {P})? on {K}(?: {P})?`,
  `(?:and |what about |how about )?how much (?:money )?(?:went|has gone|have i put|did i put|goes) on {K}(?: {P})?`,
  `(?:and |what about |how about )?how much (?:on|for) {K}(?: {P})?`,
  `(?:and |what about |how about )?how much {P} on {K}`,
  `(?:and |what about |how about )?what (?:did|have) i (?:spend|spent|blow|blew|blown|put)(?: {P})? on {K}(?: {P})?`,
  `(?:and |what about |how about )?what'?s my (?:total )?{K} (?:spend|spending|total|bill)(?: {P})?`,
  `(?:and |what about |how about )?what'?s (?:the|my) (?:total |spending |spend )?(?:on|for) {K}(?: {P})?`,
  `(?:and |what about |how about )?(?:my )?{K} (?:spend|spending)(?: {P})?`,
  `(?:and |what about |how about )?(?:my )?spending on {K}(?: {P})?`,
  `(?:and |what about |how about )?(?:how much|what) did {K} cost(?: me)?(?: {P})?`,
  `(?:and |what about |how about )?{K} {P}`,
  // (Terra test, 20 Nov 2026: "groceries vs eating out this month", "how much do i spend on petrol a month".)
  `(?:and |what about |how about )?(?:my )?{K} (?:vs|versus|v|compared to|compared with|against) {K}(?: {P})?`,
  `(?:and |what about |how about )?how much (?:do|does|did) (?:i|we) (?:usually |normally |typically )?(?:spend|put|blow) on {K}${'(?: (?:a|per|each|every) (?:month|week)| (?:usually|normally|typically|on average))?'}`,
  `(?:and |what about |how about )?what (?:do|does) (?:i|we) (?:usually |normally |typically )?(?:spend|put|blow) on {K}${'(?: (?:a|per|each|every) (?:month|week)| (?:usually|normally|typically|on average))?'}`,
]);

const KIND_VS_SHAPES = shapes([`(?:and |what about |how about )?(?:my )?{K} (?:vs|versus|v|compared to|compared with|against) {K}(?: {P})?`]);

/** The parts of food and transport a person can ask about (askRead.ts SUB_KIND), as a reply says them. */
const SUB_SAID: Record<SubKind, string> = { eating_out: 'eating out and takeaways', groceries: 'groceries', fuel: 'fuel' };
/** The supermarkets' merchant keys (fixtures/merchants.ts): their Food payments are groceries; any other Food payment is eating out. */
const GROCER_KEYS = new Set(['TESCO', 'SAINSBURYS', 'LIDL', 'ALDI', 'ASDA', 'WAITROSE', 'MORRISONS', 'CO-OP', 'OCADO', 'ICELAND', 'M&S']);
const FUEL_WORDS = /\b(?:fuel|petrol|diesel|pfs|filling station|forecourt)\b/i;
const GROCERY_WORDS = /\b(?:groceries|grocery|grocerys|food shop(?:ping)?|big shop|weekly shop|supermarket|shopping for food)\b/i;

/**
 * Terra test (20 Nov 2026): the part of a kind a payment is. Fuel: a petrol brand (Shell, BP, Esso, Texaco) or the bank's or their own
 * words for fuel ("TESCO PFS", "fuel 45"). Food: a supermarket, or their own words for a food shop, is groceries; any other food is eating
 * out (a cafe, a takeaway, Uber Eats). Bills are never a part of these. Null: none of them.
 */
export function subKindOf(t: Txn): SubKind | null {
  if (t.category === 'Bills' || t.category === 'Housing') return null;
  const text = `${t.description ?? ''} ${t.counterparty ?? ''}`;
  if (FUEL_WORDS.test(text) || (t.category === 'Transport' && normaliseKey(t) === 'PETROL')) return 'fuel';
  if (t.category !== 'Food') return null;
  return GROCER_KEYS.has(normaliseKey(t)) || GROCERY_WORDS.test(text) ? 'groceries' : 'eating_out';
}

/** What went on one part of a kind between two days: its payments (each net of refunds matched to it, spendingBetween). */
function subSpent(sp: Spending, sub: SubKind, billIds: ReadonlySet<string>): number {
  return sp.txns.filter((t) => !billIds.has(t.id) && subKindOf(t) === sub).reduce((s, t) => s - t.amount, 0);
}

/**
 * "how much on shopping this month", "what did I blow on eating out this month", "food last month?": each kind named, in the period
 * named (this week when none is). With a plan in use, "this week" is the plan's own answer (planTurn), so it is left to it. A typical
 * amount ("a month", "usually") is not a period: left to the model.
 */
/** A habit asked in the present tense with no period: "how much do i spend on food", "what do i usually spend on petrol". */
const HABIT_ASK = /^(?:and |so |ok |okay )?(?:how much|what) (?:do|would) i (?:usually |normally |typically |generally |tend to )?(?:spend|pay|blow|drop)\b/;
export function kindPeriodReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  // ("groceries vs eating out this month" asks, though it has no question word.)
  if (!(ask(raw) || (askBare(raw) && wholeMatch(raw, KIND_VS_SHAPES))) || !wholeMatch(raw, KIND_SHAPES)) return null;
  const asked = ` ${tidyAsk(raw)} `;
  const kinds = kindsOf(raw).filter((k) => k.category !== 'Bills' && k.category !== 'Housing')
    .sort((a, b) => asked.indexOf(` ${a.word} `) - asked.indexOf(` ${b.word} `)); // (in the order they were asked)
  if (periodOf(raw) && !periodIn(raw, state)) return null; // ("the week before" with no week before it to count from)
  // 3 Dec 2026: "how much do i spend on eating out" with no period asks about a habit, not this week (it got "£0 on food so far this
  // week"): a typical month from the last three, when Stash has a full month to go on (else this week, as before).
  // (Never subscriptions: "how much do i spend on subscriptions" is the subscriptions list's own total, dataAnswers.ts.)
  if (!periodIn(raw, state) && HABIT_ASK.test(tidyAsk(raw)) && !kinds.some((k) => k.category === 'Subscriptions') && kinds.length >= 1 && kinds.length <= 3 && kinds.length === kindsOf(raw).length) {
    if (kinds.length === 1) { const one = typicalKindReply(raw, kinds, state, snap); if (one) return one; }
    else {
      // Two or three kinds: each one's line (its average), without the months under it.
      const each = kinds.map((k) => typicalKindReply(raw, [k], state, snap)?.text.split('\n')[0] ?? null);
      if (each.every((x): x is string => !!x)) return { text: each.join('\n') };
    }
  }
  const p = periodIn(raw, state) ?? { key: 'this_week' as const };
  if (kinds.length === 0 || kinds.length > 3 || kinds.length !== kindsOf(raw).length) return null;
  if ('key' in p && p.key === 'typical') return typicalKindReply(raw, kinds, state, snap);
  const range = periodRange(p, snap);
  if (!range) return null;
  if (range.key === 'this_week' && planOn()) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const sp = spendingBetween(state, snap, view.from, range.to);
  const billIds = obligationTxnIds(snap.analysis);
  const part = view.part ? ` (from ${formatDayMonth(view.from)})` : '';
  // (Terra test, 20 Nov 2026: a part of a kind, "eating out", "groceries", "fuel", is that part's own payments, never all food or all
  // transport said as it.)
  const valueOf = (k: { word: string; category: string }, s: Spending) => {
    const sub = SUB_KIND[k.word];
    return sub ? subSpent(s, sub, billIds) : s.byCat.get(k.category as Category) ?? 0;
  };
  const lines = kinds.map((k) => {
    const sub = SUB_KIND[k.word];
    const v = valueOf(k, sp);
    const said = sub ? SUB_SAID[sub] : CAT_NAME[k.category] ?? k.word;
    if (sub) return v > 0 ? `${formatExact(v)} on ${said} ${range.words}${part}.` : `Nothing on ${said} ${range.words}${part}.`;
    const back = sp.backByCat.get(k.category as Category) ?? 0;
    const lead = v > 0 ? `${formatExact(v)} on ${said} ${range.words}${part}.` : `Nothing on ${said} ${range.words}${part}.`;
    // (Review fix 2, finding 2: money back for that kind bought before the period is said beside it, never taken off silently.)
    return back > 0 ? `${lead} ${askCopy.backForKind(formatSpent(back), said)}` : lead;
  });
  const extra: string[] = [...notesFor(state, snap, view)];
  if (kinds.length === 1 && range.key === 'this_month') {
    const s = shiftMonths(monthStart(snap.today), -1);
    const days = Math.round((Date.parse(snap.today) - Date.parse(monthStart(snap.today))) / 86_400_000);
    const to = addDays(s, days) > monthEnd(s) ? monthEnd(s) : addDays(s, days);
    // (Only when Stash saw all of those days last month: a part it could not see is no "less than".)
    // (Review fix 3, finding 9: and every linked bank saw them: a bank that starts later would make last month look smaller.)
    if (held <= s && !coverNote(state, snap, s)) {
      const now = valueOf(kinds[0], sp);
      const before = valueOf(kinds[0], spendingBetween(state, snap, s, to));
      // (Terra test, 20 Nov 2026: "£158 ... £42 less than ... (£199)": the difference is said so the two figures shown add up to it.)
      const [shownNow, shownBefore] = [formatSpent(now), formatSpent(before)];
      const gap = Math.round(Math.abs(poundsOf(shownNow) - poundsOf(shownBefore)) * 100);
      if (gap > 0) extra.push(`That's ${gap % 100 === 0 ? money(gap) : formatExact(gap)} ${now > before ? 'more' : 'less'} than the same days last month (${shownBefore}).`);
    }
  }
  return { text: [lines.join('\n'), extra.join(' ')].filter(Boolean).join('\n\n') };
}

/** Terra round 3 (S6): what went on one kind (or one part of a kind, "groceries") between two days, as kindPeriodReply counts it. */
export function kindSpent(k: { word: string; category: string }, state: UserState, snap: Snapshot, from: IsoDay, to: IsoDay): number {
  const sp = spendingBetween(state, snap, from, to);
  const sub = SUB_KIND[k.word];
  return sub ? subSpent(sp, sub, obligationTxnIds(snap.analysis)) : sp.byCat.get(k.category as Category) ?? 0;
}
/** Terra round 3 (S6): a kind as kindPeriodReply's answer names it ("eating out and takeaways", "groceries", "food"). */
export function kindSaid(k: { word: string; category: string }): string {
  const sub = SUB_KIND[k.word];
  return sub ? SUB_SAID[sub] : CAT_NAME[k.category] ?? k.word;
}

/** A figure as the house format shows it, in pounds ("£1,250" -> 1250). */
function poundsOf(shown: string): number { return Number(shown.replace(/[^\d.]/g, '')); }

/**
 * Terra test (20 Nov 2026): "how much do i spend on petrol a month": a typical month, from the last three full months Stash saw (each
 * listed, so the average can be checked). Fewer than one full month seen: null (the model, or the honest line).
 */
function typicalKindReply(raw: string, kinds: { word: string; category: string }[], state: UserState, snap: Snapshot): CodeReply | null {
  if (kinds.length !== 1) return null;
  const k = kinds[0];
  const weekly = /\b(?:a|per|each|every) week\b/.test(wholeAsk(raw));
  const held = heldFrom(state, snap);
  const billIds = obligationTxnIds(snap.analysis);
  const sub = SUB_KIND[k.word];
  const months: { name: string; v: number }[] = [];
  for (const back of [3, 2, 1]) {
    const s = shiftMonths(monthStart(snap.today), -back);
    if (held > s) continue;
    const sp = spendingBetween(state, snap, s, monthEnd(s));
    months.push({ name: MONTH_NAMES[Number(s.slice(5, 7)) - 1], v: sub ? subSpent(sp, sub, billIds) : sp.byCat.get(k.category as Category) ?? 0 });
  }
  if (months.length === 0) return null;
  const said = sub ? SUB_SAID[sub] : CAT_NAME[k.category] ?? k.word;
  const avg = Math.round(months.reduce((s, m) => s + m.v, 0) / months.length);
  if (avg === 0) return { text: `Nothing on ${said} in the last ${months.length === 1 ? 'month' : `${months.length} months`} that I can see.` };
  const head = weekly
    ? `About ${money(Math.round((avg * 12) / 52))} a week on ${said}, from the last ${months.length === 1 ? 'month' : `${months.length} months`}.`
    : `About ${money(avg)} a month on ${said}${months.length > 1 ? `, on average over the last ${months.length} months` : ' (last month)'}.`;
  return { text: [head, months.length > 1 ? months.map((m) => `• ${m.name}: ${money(m.v)}`).join('\n') : null].filter(Boolean).join('\n\n') };
}

const BREAKDOWN_SHAPES = shapes([
  `(?:and )?(?:show me |tell me )?(?:{P} )?where(?: is| does| did| has| do|'s)? (?:all |most |all of |most of )?(?:my|the) money (?:actually |really |even |all )?(?:been )?(?:go|going|gone|went)(?: {P})?`,
  `(?:and )?where (?:am i|do i|did i|have i) (?:been )?spend(?:ing)? (?:the )?most(?: money)?(?: {P})?`,
  `(?:and )?what (?:do|did|am|have) i (?:been )?spend(?:ing)? (?:the )?most (?:money )?on(?: {P})?`,
  `(?:and )?what (?:am i|do i|did i|have i) (?:been )?spend(?:ing)? (?:all )?my money on(?: {P})?`,
  `(?:and )?what (?:are|were) my (?:biggest|top|main|largest) (?:spending )?(?:categories|kinds|areas)(?: of spending)?(?: {P})?`,
  `(?:my )?(?:biggest|top|main|largest) (?:spending )?categories(?: {P})?`,
  `(?:my )?spending (?:by|per) (?:category|kind)(?: {P})?`,
  `(?:show me |give me |can i see |can i get |can i have )?(?:a |my |the )?(?:spending )?breakdown(?: of (?:my )?spending)?(?: (?:for|from))?(?: {P})?`,
  `(?:show me |give me )?(?:a )?break ?down (?:of )?my spending(?: {P})?`,
]);

/** "where is my money actually going", "what are my biggest spending categories this month": spending by kind in a period (this month unless named). */
export function breakdownReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, BREAKDOWN_SHAPES)) return null;
  if (periodOf(raw) && !periodIn(raw, state)) return null;
  const p = periodIn(raw, state) ?? { key: 'this_month' as const };
  const range = periodRange(p, snap);
  if (!range) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const sp = spendingBetween(state, snap, view.from, range.to);
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  const notes = notesFor(state, snap, view);
  const rows = [...sp.byCat.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (rows.length === 0 && sp.back <= 0) return { text: [askCopy.nothingSpent(words), ...notes].join(' ') };
  // (Review fix 3, finding 5: the lines read add up to the total read. In the house format when the rounded lines do; else, and always
  // with money back, every line and the total in pounds and pence, every kind on its own line.)
  const houseRest = rows.slice(6).reduce((s, [, v]) => s + v, 0);
  // (Live retest, 3 Dec 2026: a small total, under 100 whole units, is to the penny: "£29 in all" was £29.25.)
  // (Sol's second live retest, 3 Dec 2026: "£580 spent" beside a list that said £579.88. Every line and the total are to the penny, at
  // any size; a whole amount still reads "£580".)
  const f = formatExact;
  const shown = rows.slice(0, 6);
  const rest = houseRest;
  const lines = shown.map(([c, v]) => `${askCopy.capital(CAT_NAME[c] ?? c.toLowerCase())} ${f(v)}`);
  if (rest > 0) lines.push(`Everything else ${f(rest)}`);
  // (Review fix 2, finding 2: money back for things bought before the period is a line of its own, so the lines add up to the total.)
  if (sp.back > 0) lines.push(askCopy.moneyBackLine(f(sp.back)));
  const everyday = rows.filter(([c]) => c !== 'Bills' && c !== 'Housing');
  const top = everyday[0];
  const first = rows[0];
  const text = askCopy.breakdown(words, lines, totalWords(sp, f), top ? { what: CAT_NAME[top[0]] ?? top[0].toLowerCase(), amount: f(top[1]) } : null,
    first ? { what: CAT_NAME[first[0]] ?? first[0].toLowerCase(), amount: f(first[1]), bills: first[0] === 'Bills' || first[0] === 'Housing' } : null);
  return { text: [text, notes.join(' ')].filter(Boolean).join('\n\n') };
}

/** Today and the week as the fixed replies give them: capped by the money in their current accounts (then a locked topic). */
export function dayOf(state: UserState, snap: Snapshot): { day: Snapshot['day']; cap?: number } {
  const capped = capByBalance(state, snap.day);
  return capped.cap !== undefined ? { day: capped.day, cap: capped.cap } : { day: snap.day };
}
/** A today or week answer: locked and with the cap line when the balance capped it, exactly as the spend_today and week_status replies. */
export function dayReply(text: string, cap: number | undefined): CodeReply {
  return cap !== undefined ? { text: `${text}\n${balanceCapLine(cap)}`, lock: 'balance' } : { text };
}

const TOTAL_SHAPES = shapes([
  `(?:and |what about |how about )?how much (?:money )?${SPENT}(?: in total| altogether| overall)?(?: so far)? {P}(?: in total| altogether| overall)?`,
  `(?:and |what about |how about )?how much (?:is|was) my (?:total )?(?:spend|spending) {P}`,
  `(?:and |what about |how about )?what'?s my (?:total )?(?:spend|spending)(?: so far)? {P}`,
  `(?:and |what about |how about )?what (?:was|is) my (?:total )?(?:spend|spending) {P}`,
  `(?:my )?total (?:spent|spend|spending) {P}`,
  `(?:and |what about |how about )?how much (?:money )?(?:went out|did i get through|have i got through) {P}`,
  `(?:and |what about |how about )?what did i spend in total {P}`,
  `(?:and |what about |how about )?what (?:did|have) i spen[dt] {P}`,
  `(?:my )?(?:total )?(?:spending|spend) {P}`,
  // (Review fix 3, finding 7: "what did october cost me", "how much did last week cost".)
  `(?:and |what about |how about )?(?:what|how much) did {P} cost(?: me)?(?: in total| altogether)?`,
  `(?:and |what about |how about )?what (?:was|is) {P} (?:costing|cost) me`,
  // (Review fix 3, sweep: "what's gone out this year so far", "what went out last week".)
  `(?:and |what about |how about )?what(?:'s| has| have| had)? (?:gone|went) out(?: of my account)? {P}`,
]);

/**
 * Review fix 2 (finding 8): "how much did I spend yesterday / last week / in October / in the last 14 days": all spending in a named
 * period, no kind. Today and this week are the engine's own figures, said exactly as the fixed replies say them.
 */
export function periodSpentReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, TOTAL_SHAPES) || kindsOf(raw).length > 0) return null;
  const p = periodIn(raw, state);
  if (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
  // ("what did I spend today / yesterday": the fixed spend list answers, each payment of that day.)
  if ('key' in p && (p.key === 'today' || p.key === 'yesterday') && /^(?:and |what about |how about )?what (?:did|have) i spen[dt] /.test(wholeAsk(raw))) return null;
  if ('key' in p && p.key === 'today') return todaySpent(state, snap);
  // (This week is the week's status itself, a fixed reply: left to it, so its own lock, style and "as of" go with it.)
  if ('key' in p && p.key === 'this_week') return null;
  const range = periodRange(p, snap);
  if (!range) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const sp = spendingBetween(state, snap, view.from, range.to);
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  const everyday = [...sp.everydayByCat.entries()].sort((a, b) => b[1] - a[1])[0];
  const bills = sp.spent - [...sp.everydayByCat.values()].reduce((s, v) => s + v, 0);
  // (Review fix 3, finding 5: with money back, spent, back and the net in pounds and pence, as the breakdown says them.)
  // (Live retest, 3 Dec 2026: "£19 spent this month" was £19.25. A total under 100 whole units is to the penny, with its parts.)
  const fx = sp.back > 0 || sp.spent < 100 * 100 ? formatExact : money;
  return { text: [askCopy.periodSpent(words, sp.back > 0 ? { spent: fx(sp.spent), back: fx(sp.back), net: sp.net >= 0 ? fx(sp.net) : null, more: sp.net < 0 ? fx(-sp.net) : null } : { total: formatExact(sp.total) },
    bills > 0 ? fx(bills) : null, everyday ? { what: CAT_NAME[everyday[0]] ?? everyday[0].toLowerCase(), amount: fx(everyday[1]) } : null), notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
}

/** Today's total first, then what is left for today: the figures and rounding of the fixed replies (spent: money; left: moneyLeft). */
function todaySpent(state: UserState, snap: Snapshot): CodeReply {
  const { day: d, cap } = dayOf(state, snap);
  // (Review fix 2, finding 2: money back today for things bought before is said beside the total, so "£0 spent today" is never a puzzle.)
  const sp = spendingBetween(state, snap, snap.today, snap.today);
  const back = sp.back > 0 ? { spent: formatExact([...sp.everydayByCat.values()].reduce((s, v) => s + v, 0)), back: formatExact(sp.back) } : null;
  return dayReply(askCopy.spentToday(money(d.spentToday), [], d.spentToday > d.allowanceToday
    ? { over: money(d.spentToday - d.allowanceToday) } : { left: moneyLeft(Math.max(0, d.allowanceToday - d.spentToday)) }, back), cap);
}

/** "how much have I spent today (then)": today's total (kept for callers; periodSpentReply reads it now). */
export function todaySpentReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const p = periodOf(raw);
  if (!p || !('key' in p) || p.key !== 'today') return null;
  return periodSpentReply(raw, state, snap);
}

const WEEK = '(?:this week|for the week|for this week|of the week|for the rest of the week)';
const WEEK_LEFT_SHAPES = shapes([
  `(?:and |but )?how much (?:is |have i got |do i have |have i |money is |money have i got |money do i have |money )?(?:left|remaining)(?: to spend)?(?: of my (?:budget|week|weekly amount|weekly budget))? ${WEEK}`,
  `(?:and |but )?how much (?:is |have i got |do i have )?(?:left|remaining) of my (?:budget|week|weekly amount|weekly budget)(?: ${WEEK})?`,
  `(?:and |but )?how much (?:more )?can i (?:still )?spend ${WEEK}`,
  `(?:and |but )?how much more can i spend ${WEEK}`,
  `(?:and |but )?what (?:more )?can i still spend ${WEEK}`,
  `(?:and |but )?what have i got left ${WEEK}`,
  `(?:and |but )?(?:any |anything |any money |money |cash )?(?:left|remaining)(?: to spend)? ${WEEK}`,
  `(?:and |but )?what'?s (?:left|remaining) of my (?:budget|week|weekly amount|weekly budget)`,
  `(?:and |but )?(?:my )?weekly (?:budget|amount) left`,
]);

/** "how much is left this week", "money left this week?": what is left first (never "£0 of £197 spent", which leaves them to subtract). */
export function weekLeftReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, WEEK_LEFT_SHAPES)) return null;
  const p = periodOf(raw);
  if (p && !('key' in p && p.key === 'this_week')) return null;
  return weekLeftOf(state, snap);
}

/** What is left this week, first, as the week's status works it out (the week left answer). */
function weekLeftOf(state: UserState, snap: Snapshot): CodeReply {
  const { day: d, cap } = dayOf(state, snap);
  const spent = d.spentBeforeToday + d.spentToday;
  const days = d.daysLeftIncludingToday;
  if (d.remainingWeek < 0) return dayReply(askCopy.weekOver(money(-d.remainingWeek), money(spent), money(snap.plan.available), snap.plan.prorated), cap);
  // (The day's share as the week's status works it out, copy/replies.ts weekStatus.)
  const perDay = floorToPound(Math.floor(d.remainingWeek / Math.max(1, days)));
  return dayReply(askCopy.weekLeft(moneyLeft(d.remainingWeek), perDay > 0 ? money(perDay) : null, money(spent), money(snap.plan.available), snap.plan.prorated, days), cap);
}

// Known-bugs fix (20 Nov 2026): "what is my weekly budget now" went to the model, which sometimes gave the full week's figure in the
// week a person joined (£229) where every other reply counts the week since they joined (£196). The amount is worked out by code now:
// this week's figure first, the full week beside it when they differ, then what is spent and left (as the week's status gives them).
const NOW_TAIL = '(?: (?:now|right now|rn|atm|at the moment|currently|these days|at the mo))?';
const FOR_WEEK = '(?: (?:for|this|per|a|each) (?:the |this |a )?week)';
const WEEKLY = "(?:weekly |week'?s )";
// ("budget" alone means the week's: it is the only budget Stash keeps. "amount", "allowance" and "limit" alone could be today's figure or
// a payment limit, so they need "weekly" before them or "this week" after.)
const BUDGET_WORD = '(?:budget|spending money)';
const LOOSE_WORD = '(?:amount|allowance|spending limit|limit)';
const ASKS_MY = "(?:and |but )?(?:what'?s|what is|what was|how much is|how much'?s|how much was|remind me|tell me|show me) my";
const WEEK_BUDGET_SHAPES = shapes([
  `${ASKS_MY} (?:${WEEKLY}|current |new )?${BUDGET_WORD}${FOR_WEEK}?${NOW_TAIL}`,
  `${ASKS_MY} ${WEEKLY}${LOOSE_WORD}${FOR_WEEK}?${NOW_TAIL}`,
  `${ASKS_MY} ${LOOSE_WORD}${FOR_WEEK}${NOW_TAIL}`,
  `(?:and |but )?(?:what'?s|what is|how much is) (?:the ${WEEKLY}|this week'?s )(?:${BUDGET_WORD}|${LOOSE_WORD})${NOW_TAIL}`,
  `(?:and |but )?(?:what'?s|what is|how much is) the ${BUDGET_WORD}${FOR_WEEK}${NOW_TAIL}`,
  `(?:my )?${WEEKLY}(?:${BUDGET_WORD}|${LOOSE_WORD})${NOW_TAIL}`,
]);

/** "what is my weekly budget now": this week's amount, by code (the engine's figure, never a model's). */
export function weekBudgetReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, WEEK_BUDGET_SHAPES)) return null;
  const p = periodOf(raw);
  if (p && !('key' in p && p.key === 'this_week')) return null;
  const { day: d, cap } = dayOf(state, snap);
  const plan = snap.plan;
  // (A £0 week is explained by the week's status itself: "your bills come to more than I can see coming in".)
  if (plan.available <= 0) return dayReply(weekStatus({ day: d, plan }), cap);
  const spent = d.spentBeforeToday + d.spentToday;
  const full = plan.prorated && plan.budget !== plan.available ? money(plan.budget) : null;
  return dayReply(askCopy.weekBudget(money(plan.available), full, money(spent), d.remainingWeek >= 0 ? moneyLeft(d.remainingWeek) : null,
    d.remainingWeek < 0 ? money(-d.remainingWeek) : null), cap);
}

const TODAY = '(?:today|for today|for the day|tonight)';
const TODAY_LEFT_SHAPES = shapes([
  `(?:and |but )?(?:any |anything |any money |money |cash )?(?:left|remaining)(?: to spend)? ${TODAY}`,
  `(?:and |but )?how much (?:money )?(?:is )?(?:left|remaining)(?: to spend)? ${TODAY}`,
  `(?:and |but )?how much (?:more )?can i (?:still )?spend ${TODAY}`,
  `(?:and |but )?how much (?:have i got|do i have|have i) (?:left )?(?:to spend )?${TODAY}`,
  `(?:and |but )?what'?s (?:left|remaining) ${TODAY}`,
  `(?:and |but )?what (?:can i|have i got to) spend ${TODAY}`,
]);

/** Review fix 2 (finding 8): "left today?", "money left for today": the fixed spend_today reply itself, so its figures are the same. */
export function todayLeftReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, TODAY_LEFT_SHAPES)) return null;
  // (Terra test, 20 Nov 2026: "hw mch lft tdy" reads as the fixed question here, but the rules cannot read it, so the code answers it.)
  if (rulesOwnQuestion(raw, 'spend_today') && parseRules(raw, { today: snap.today }).intent.type === 'spend_today') return null;
  const { day: d, cap } = dayOf(state, snap);
  return dayReply(spendToday({ day: d, capped: cap !== undefined }), cap);
}

// Review fix 3 (finding 6): "what can I spend today at the shops", "how much do I have for the weekend", "what have I got left to spend
// today on lunch": what they can spend (today, this week, or the weekend: the rest of the week, which runs to Sunday). A place or purpose
// ("at the shops", "in the pub", "on a date", "for the day at work") is where it goes, not something else asked about.
const ROOM_HEAD = /^(?:and |but |so )?(?:(?:what|how much)(?: money)? (?:can i (?:still |actually |really )?(?:spend|use)|(?:have i|do i have|i have|i've) got(?: left)?(?: to spend)?|do i have(?: left)?(?: to spend)?|have i(?: got)? left(?: to spend)?|is (?:there )?left(?: to spend)?|have i got to spend|do i have to spend)|what'?s (?:left|there)(?: to spend)?|how much (?:is )?left(?: to spend)?)(?= |$)/;
const ROOM_PERIOD: [RegExp, 'today' | 'week' | 'weekend'][] = [
  [/ (?:for |over |at |during |on )?(?:the |this )?weekend\b/, 'weekend'],
  [/ (?:for |during )?(?:this week|the week|the rest of the week|rest of the week|the rest of this week)\b/, 'week'],
  [/ (?:for )?(?:today|tonight|the day|the evening|this evening|later)\b/, 'today'],
];
// (Production readiness, R4-1: each repeat is read one way only. The article is the optional group's alone (a thing's first word is never
// one), "out on"/"out at" is the place word's alone (a thing's first word is never "on"/"at"), and a thing's extra words are never a place
// word, so a run of "in in in ..." cannot be split many ways. roomRead also refuses a long tail before this runs.)
const ROOM_PLACE = /^(?: (?:still|now|really|actually|realistically|then))*(?: (?:at|in|on|for|down|during|while|with|out(?: on| at)?) (?:(?:the|a|an|my|our|some) )?(?!(?:the|a|an|my|our|some|on|at)\b)[a-z']+(?: (?!(?:at|in|on|for|down|during|while|with|out)\b)[a-z']+){0,2})*(?: (?:away|out|trip))?$/;
/** Production readiness (R4-1): the most words a place or purpose tail is read in ("at the big shops in town with my mates"). */
const ROOM_PLACE_MAX_WORDS = 12;

/** The period a "what can I spend / how much do I have" question asks about, or null when the text is not one (see roomReply). */
function roomRead(raw: string, state: UserState): { when: 'today' | 'week' | 'weekend' } | null {
  if (!askBare(raw)) return null;
  const t = wholeAsk(raw);
  const head = ROOM_HEAD.exec(t);
  if (!head) return null;
  if (kindsOf(raw).length > 0 || openGoals(state).some((g) => ` ${t} `.includes(` ${normaliseText(g.name)} `))) return null;
  if (banksOf(state).some((b) => b.institution && ` ${t} `.includes(` ${normaliseText(b.institution).split(' ')[0]} `))) return null;
  let rest = ` ${t.slice(head[0].length).trim()}`.replace(/ +$/, '');
  // (Money held somewhere is not money to spend: "how much do I have in savings", "what's left on my phone contract".)
  if (/\b(?:savings?|saver|accounts?|bank|isa|pots?|goals?|wallet|cards?|credit|overdraft|balance|current|total|budget|contract|plan|loan|bill|bills)\b/.test(rest)) return null;
  // (Without "spend" in it, "how much do I have" is only this when a period or "for" follows: "for the weekend", "this week on a date";
  // and a bare "what's left" is anything's: "what's left for today on my to do list" is not money.)
  if (!/\b(?:spend|use)\b/.test(head[0]) && !/\b(?:have|got)\b/.test(head[0])) return null;
  if (!/\b(?:spend|use)\b/.test(head[0]) && !/^ (?:for |today|tonight|this week|this weekend|the weekend|over the weekend|at the weekend)/.test(rest)) return null;
  // (A big purchase is an afford question, not today's money: "how much can I spend on a house", "…on a car with my salary".)
  if (/\b(?:house|home|flat|car|mortgage|deposit|wedding|holiday|rent|salary|loan|uni|course|tuition)\b/.test(rest)) return null;
  let when: 'today' | 'week' | 'weekend' | null = null;
  for (const [re, w] of ROOM_PERIOD) if (re.test(rest)) { if (when && when !== w) return null; when = w; rest = rest.replace(re, ''); }
  // (Any other period, "next week", "in december": not what they have now.)
  if (/\b(?:next|tomorrow|yesterday|last|month|year|january|february|march|april|june|july|august|september|october|november|december)\b/.test(rest)) return null;
  if (rest.trim().split(/\s+/).length > ROOM_PLACE_MAX_WORDS) return null;
  if (!ROOM_PLACE.test(rest.replace(/\s+$/, ''))) return null;
  if (!when && rest.trim() === '') return null; // (a bare "how much do i have": the rules' own replies)
  return { when: when ?? 'today' };
}

export function roomReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (rulesOwnQuestion(raw, 'spend_today') || rulesOwnQuestion(raw, 'week_status')) return null;
  const r = roomRead(raw, state);
  if (!r) return null;
  const when = r.when;
  if (when === 'week') return weekLeftOf(state, snap);
  if (when === 'weekend') {
    const w = weekLeftOf(state, snap);
    return { ...w, text: `${askCopy.weekendLead(formatDayShort(snap.plan.weekEnd))}\n\n${w.text}` };
  }
  const { day: d, cap } = dayOf(state, snap);
  return dayReply(spendToday({ day: d, capped: cap !== undefined }), cap);
}

const GOAL_CHANGE = /\b(?:cancel|delete|remove|scrap|drop|change|set|edit|rename|top up|add|move|pause|stop|start|create|new)\b/;
/**
 * Review fix 1 (finding 7): a question about spending ON the thing a goal is named after ("how much did I spend on my holiday", "how much
 * did the holiday cost me") is not about the goal: the goal answer is only for saved, to go, on track, a week's amount, when.
 */
const NOT_THE_GOAL = /\b(?:spen[dt]|spending|cost|costs|costing|paid|bought|buy|price|afford|blow|blew|booked|booking|flights?|hotels?|tickets?|card|put (?:it |that |this )?on)\b/;
/** Review fix 2 (finding 3): a goal question, whole: how much / far / long / close, on track, saved, left, when. Never just "save". */
const GOAL_SHAPES = [
  `(?:and |what about |how about )?how much (?:have i |i've |i have |did i |have we |is )?(?:saved|got saved|put away|put in|got) (?:for|towards|to|in|on) {G}(?: so far)?`,
  `(?:and |what about |how about )?how much (?:more )?(?:is |have i got )?(?:left|to go|still to save|left to save|more to save)(?: to save)? (?:for|on|towards|in) {G}`,
  `(?:and |what about |how about )?how much (?:more )?(?:do i |i |do we )?(?:still )?(?:need|have to save|need to save|need to put away)(?: to save)? (?:for|on|towards|to reach|to hit|to get to) {G}`,
  `(?:and |what about |how about )?how much more (?:for|on|towards) {G}`,
  `(?:and )?how (?:close|near) (?:am i|are we|is it|am i getting) (?:to|from) (?:reaching |hitting |finishing )?{G}`,
  `(?:and )?how (?:close|near) (?:is|are) {G}`,
  `(?:and )?how far (?:off|away) (?:am i|are we) (?:from|to) {G}`,
  `(?:and )?how far (?:off|away|along) is {G}`,
  `(?:and )?how far am i from {G}`,
  `(?:and )?how long (?:until|till|til|before) (?:i (?:reach|hit|finish|get) )?{G}(?: is done| is reached)?`,
  `(?:and )?when (?:will|do|can|should|'ll) (?:i|we) (?:reach|hit|get|finish|have|complete) {G}`,
  `(?:and )?when will {G} be (?:done|reached|finished)`,
  `(?:and )?(?:am i|are we) on (?:track|course|target) (?:for|with) {G}`,
  `(?:and )?is {G} on (?:track|course|target)`,
  `(?:and )?(?:am i|are we) going to (?:make|hit|reach) {G}(?: in time)?`,
  `(?:and )?will (?:i|we) (?:make|hit|reach) {G}(?: in time)?`,
  `(?:and )?how(?:'s| is) {G} (?:doing|going|looking)`,
  `(?:and )?how am i doing (?:on|with) {G}`,
  `(?:and )?(?:{G} progress|progress on {G})`,
  `(?:and )?where am i (?:at )?(?:with|on) {G}`,
  `(?:and )?how much (?:do i|should i|would i) (?:need to )?(?:put away|save|put in)(?: for {G})? (?:each|a|per|every) week(?: for {G}| to (?:make it|get there|reach {G}|hit {G}))?`,
  `(?:no |nah )?(?:i meant|i mean|i was asking about) {G}`,
];

/** ONE goal: "am I on track for italy", "how much have I saved for italy", "how close am I to italy", "how far off is the holiday". */
export function goalReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw)) return null;
  const slot = goalSlot(state);
  if (!slot || !wholeMatch(raw, shapes(GOAL_SHAPES, { goal: slot }))) return null;
  const t = tidyAsk(raw);
  if (GOAL_CHANGE.test(t) || NOT_THE_GOAL.test(t)) return null;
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
  if (/\b(?:track|on course|make it|get there|hit it|reach|on target|enough|in time|make|hit)\b/.test(t) && !/\bhow (?:much|far|close|near)\b/.test(t)) {
    if (!pace || !by) lead = askCopy.goalNoDate(g.name, money(toGo));
    else return [pace.onTrack ? askCopy.goalTrackYes(g.name, money(g.weeklyContribution), money(g.target), by) : askCopy.goalTrackNo(g.name, money(g.weeklyContribution), money(pace.projected), by, money(Math.max(0, g.target - pace.projected)), money(g.target)),
      pace.onTrack ? facts : [facts, pace.neededPerWeek !== null ? askCopy.goalNeed(money(pace.neededPerWeek)) : null].filter(Boolean).join(' ')].join('\n\n');
  } else if (/\b(?:each|a|per|every) week\b|\bweekly\b/.test(t) && /\b(?:need|should|have to|put away|save|saving)\b/.test(t)) {
    if (!pace || pace.neededPerWeek === null || !by) return [askCopy.goalLeft(g.name, money(toGo)), facts].join('\n\n');
    return [askCopy.goalNeedLead(money(pace.neededPerWeek), g.name, money(g.target), by), askCopy.goalNowPace(money(g.weeklyContribution), money(pace.projected))].join('\n\n');
  } else if (/\b(?:left|more|to go|still need|remaining|how far|need|close|near|how long|when)\b/.test(t)) lead = askCopy.goalLeft(g.name, money(toGo));
  else if (/\b(?:saved|have i got|put in|in it|so far)\b/.test(t)) lead = askCopy.goalSaved(g.name, money(g.saved), money(g.target));
  else lead = askCopy.goalStatus(g.name, money(g.saved), money(g.target), money(toGo));
  return [lead, [facts, paceLine].filter(Boolean).join(' ')].join('\n\n');
}

const PAY_TALK = /\b(?:paid|payday|pay day|salary|wages?|income|pay)\b/i;
/** A day said in a message ("Mon 30 Nov", "30 Nov", "tomorrow"): "before then" points at the pay day only when Stash named its day. */
const A_DAY = /\b(?:\d{4}-\d{2}-\d{2}|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w* \d{1,2} [A-Z][a-z]{2}|\d{1,2} (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*|tomorrow|on (?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day)\b/;
const PAY = "(?:then|payday|pay day|i get paid|i'm paid|my pay(?: day)?|my next pay|my salary|my wages|pay)";
const BILLS_BEFORE_PAY_SHAPES = shapes([
  `(?:and )?(?:are there |is there |have i got |do i have )?(?:any )?(?:bills?|direct debits?|payments?|anything) (?:due |coming out |going out |to pay |left )?(?:before|till|until|til) ${PAY}`,
  `(?:and )?what(?:'s| is| are| bills are| bills have i got| bills do i have)? (?:due|coming out|going out|left to pay) (?:before|till|until|til) ${PAY}`,
  `(?:and )?what (?:bills )?(?:comes?|goes?) out (?:before|till|until|til) ${PAY}`,
  `(?:and )?what (?:do|will) i (?:have to pay|owe|pay) (?:before|till|until|til) ${PAY}`,
  `(?:and )?(?:any )?(?:before|till|until) then`,
]);

/**
 * "any bills before then?" (after the pay day was said), "what's due before payday": the bills between now and the next pay. It names
 * the pay day, which private mode keeps behind the link with the rest of their income (review fix 1: lock 'income').
 */
export function billsBeforePayReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, BILLS_BEFORE_PAY_SHAPES)) return null;
  const t = tidyAsk(raw);
  const p = periodOf(raw);
  if (!p || !('key' in p) || p.key !== 'before_pay') return null;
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
  // (R4-9: the lines a person reads add up to the total they read, lineFormat; one bill alone keeps its own format.)
  const total = before.reduce((s, b) => s + b.amount, 0);
  const f = before.length > 1 ? lineFormat(before.map((b) => b.amount), total, 0, billAmount) : billAmount;
  return { lock: 'income', text: askCopy.billsBeforePay(formatDayShort(pay.on), before.map((b) => `${b.what} ${f(b.amount)}, ${formatDayShort(b.iso)}`),
    before.length > 1 ? f(total) : null, after.map((b) => `${b.what} ${billAmount(b.amount)} on ${formatDayShort(b.iso)}`)) };
}

const PAYDAY_SHAPES = shapes([
  `(?:and )?when (?:do|will|should) i (?:next )?(?:get paid|be paid|get my (?:pay|salary|wages))(?: next)?(?: again)?`,
  `(?:and )?when(?:'s|s| is) (?:my )?(?:next )?(?:payday|pay day|pay|salary|pay date)(?: due)?(?: again)?`,
  `(?:and )?what day (?:do|will) i (?:next )?(?:get paid|be paid)(?: next)?`,
  `(?:and )?when am i (?:next )?(?:paid|getting paid)(?: next)?`,
  `(?:and )?when(?:'s| is| are) my (?:next )?(?:wages|salary|pay) due`,
  `(?:and )?when does my (?:next )?(?:pay|salary|wages?) (?:come in|land|arrive|go in|come)`,
  `(?:and )?(?:my )?next (?:payday|pay day|pay date)`,
  `(?:and )?how long (?:until|till|til) (?:my next )?(?:payday|pay day|i get paid|i'm paid)`,
  `(?:and )?how many days (?:until|till|til|to) (?:payday|pay day|i get paid)`,
]);

/** Review fix 2 (finding 8): "when do I get paid", "when's payday": the next pay day and who it is from. Income: locked in private mode. */
export function payDayReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, PAYDAY_SHAPES)) return null;
  // (No bank linked: Stash cannot see money coming in, so it never names a pay day it cannot see, as money in says, finding 5.)
  if (!seesMoneyIn(state)) return { text: askCopy.NO_MONEY_IN_SEEN };
  const pay = nextPayOf(snap);
  // PEOPLE_MONEY_ENABLED=1, after their yes: the money people send has no pay day (a guess from two transfers is not one), so with no
  // other counted pay expected, what it is planned on is said instead.
  const planned = peopleMoneyPlanned(state);
  if (planned !== undefined && !snap.analysis.incomes.some((s) => s.counted && !s.people && s.nextExpected && s.nextExpected >= snap.today)) {
    return { lock: 'income', text: askCopy.peoplePay(planned) };
  }
  if (!pay) return { lock: 'income', text: askCopy.NO_PAY_SEEN };
  // (Live findings L4, 19 Nov 2026: with several incomes the model read "when do i get paid" as `explain`. The soonest first, then
  // each other income the engine expects, by name with its next day: at most three in all.)
  const others = snap.analysis.incomes
    .filter((x) => x.status !== 'excluded' && x.nextExpected && x.nextExpected >= snap.today && !(x.label === pay.label && x.nextExpected === pay.on))
    .sort((x, y) => (x.nextExpected! < y.nextExpected! ? -1 : x.nextExpected! > y.nextExpected! ? 1 : y.typicalAmount - x.typicalAmount))
    .slice(0, 2).map((x) => askCopy.payAlso(x.label, formatDayShort(x.nextExpected!)));
  return { lock: 'income', text: askCopy.payDay(formatDayShort(pay.on), diffDays(snap.today, pay.on), pay.label, others) };
}

/** Monday first, as clock.ts weekdayOf counts (1 = Monday). */
const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const MONTH_WORDS = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const WEEKDAY_WORDS = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
// (Live, 3 Dec 2026: "whats going out tomorrow" was the model's read, and it differed between the two apps. One day is the code's too.)
const BILL_PERIOD = `(?:(?:in |for |during )?${MONTH_WORDS}|(?:the )?week after next|next week|next month|this month|the rest of (?:this|the) month|today|tomorrow|(?:on |this )?${WEEKDAY_WORDS})`;
const BILLS_IN_SHAPES = shapes([
  `(?:and )?what(?:'s| is| are)? (?:due|coming out|going out|coming up) ${BILL_PERIOD}`,
  `(?:and )?(?:what |any |which )?(?:bills?|direct debits?|payments?)(?: are| have i got| do i have| are there| have i| do i)?(?: got)?(?: due| coming out| going out| to pay| coming up)? ${BILL_PERIOD}`,
  `(?:and )?what (?:(?:bills?|direct debits?|payments?) )?(?:come|go|comes|goes) out ${BILL_PERIOD}`,
  `(?:and )?(?:do i have |have i got |is there |are there )?(?:any|anything)(?: bills?| payments?| direct debits?)? (?:due |coming out |going out |to pay )?${BILL_PERIOD}`,
  `(?:and )?(?:my )?bills for ${BILL_PERIOD}`,
  `(?:and )?(?:is there )?anything (?:due|coming out|going out) ${BILL_PERIOD}`,
]);

/** The days of "next week", "next month", "December" for bills: from today on, at most about three months ahead. Null when past or too far. */
function billRange(t: string, snap: Snapshot): { from: IsoDay; to: IsoDay; words: string } | null {
  const today = snap.today;
  const ms = monthStart(today);
  // (Review fix 4, L2: the week after next, Monday to Sunday.)
  if (/\bweek after next\b/.test(t)) { const s = addDays(snap.plan.weekStart, 14); return { from: s, to: addDays(s, 6), words: `the week after next (${formatDayMonth(s)} to ${formatDayMonth(addDays(s, 6))})` }; }
  if (/\bnext week\b/.test(t)) { const s = addDays(snap.plan.weekStart, 7); return { from: s, to: addDays(s, 6), words: 'next week' }; }
  if (/\btoday\b/.test(t)) return { from: today, to: today, words: 'today' };
  if (/\btomorrow\b/.test(t)) return { from: addDays(today, 1), to: addDays(today, 1), words: 'tomorrow' };
  const wd = WEEKDAY_NAMES.findIndex((n) => new RegExp(`\\b${n}\\b`).test(t));
  // (A day named: the next one, today counted.)
  if (wd >= 0) { let d = today; while (weekdayOf(d) !== wd + 1) d = addDays(d, 1); return { from: d, to: d, words: `on ${formatDayShort(d)}` }; }
  if (/\bnext month\b/.test(t)) { const s = shiftMonths(ms, 1); return { from: s, to: monthEnd(s), words: `next month (${MONTH_NAMES[Number(s.slice(5, 7)) - 1]})` }; }
  if (/\b(?:this month|rest of (?:this|the) month)\b/.test(t)) return { from: today, to: monthEnd(ms), words: 'for the rest of this month' };
  const m = MONTH_NAMES.findIndex((n) => new RegExp(`\\b${n.toLowerCase()}\\b`).test(t));
  if (m < 0) return null;
  const now = Number(today.slice(5, 7)) - 1;
  const ahead = (m - now + 12) % 12;
  if (ahead > 3) return null; // (a month gone by, or too far ahead to list: not a bills question this answer can say)
  const s = shiftMonths(ms, ahead);
  return { from: ahead === 0 ? today : s, to: monthEnd(s), words: ahead === 0 ? `for the rest of ${MONTH_NAMES[m]}` : `in ${MONTH_NAMES[m]}` };
}

/** Review fix 2 (finding 8): "what's due in December", "bills next week": each bill due in that period, from the engine's bills. */
export function billsInPeriodReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, BILLS_IN_SHAPES)) return null;
  // (Sol, 3 Dec 2026: "what subscriptions are due in january" is subscriptions only, dataAnswers.ts oneSubReply, never rent and council tax too.)
  if (/\b(?:subscriptions?|subs|memberships?)\b/.test(wholeAsk(raw))) return null;
  const range = billRange(wholeAsk(raw), snap);
  if (!range) return null;
  const due = billDatesUntil(snap, range.to).filter((b) => b.iso >= range.from);
  // (R4-9: the lines a person reads add up to the total they read, lineFormat.)
  const total = due.reduce((s, b) => s + b.amount, 0);
  const f = due.length > 1 ? lineFormat(due.map((b) => b.amount), total, 0, billAmount) : billAmount;
  // (Nothing in a day or a week asked: the next one after it, so the answer is never a dead end.)
  const short = diffDays(range.from, range.to) <= 6;
  const next = due.length === 0 && short ? billDatesUntil(snap, addDays(range.to, 45)).filter((b) => b.iso > range.to)[0] : undefined;
  return { text: askCopy.billsIn(range.words, due.map((b) => `${b.what} ${f(b.amount)}, ${formatDayShort(b.iso)}`), due.length > 1 ? f(total) : null, next ? `${next.what} ${billAmount(next.amount)}, ${formatDayShort(next.iso)}` : null) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Review fix 3 (finding 4): who pays them and what comes in, from the income the engine knows; the pay days in a month.
// ---------------------------------------------------------------------------------------------------------------------------------

const INCOME_SHAPES = shapes([
  `(?:and )?who (?:pays|paid) me(?: money)?`,
  `(?:and )?who (?:do i get|am i getting) (?:paid|money) (?:by|from)`,
  `(?:and )?(?:what|which) (?:money|income|pay|payments?) (?:is |have i got |do i have |do i get )?coming in`,
  `(?:and )?(?:what|which) (?:money|income|pay) do i (?:get|have)(?: coming in)?`,
  `(?:and )?what comes in`,
  `(?:and )?where does my (?:money|income|pay) come from`,
  `(?:and )?what (?:are|is) my (?:income|incomes|income sources|sources of income)`,
  `(?:my )?(?:income|money coming in|money in)`,
  `(?:and )?what income (?:do|can) (?:i have|you see)`,
]);
const CADENCE_WORDS: Partial<Record<string, string>> = { weekly: 'a week', fortnightly: 'every two weeks', semi_monthly: 'twice a month', four_weekly: 'every four weeks', monthly: 'a month', quarterly: 'a quarter', yearly: 'a year' };
const cleanIncome = (label: string) => label.replace(/^(?:salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');

/** "who pays me", "what money is coming in": each income Stash counts or sees, with its usual amount and next day. Income: locked. */
export function incomeReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, INCOME_SHAPES) || periodOf(raw)) return null;
  if (!seesMoneyIn(state)) return { text: askCopy.NO_MONEY_IN_SEEN };
  const rows = snap.analysis.incomes.filter((x) => x.status !== 'excluded')
    .sort((a, b) => b.typicalAmount - a.typicalAmount).slice(0, 6)
    .map((x) => `${cleanIncome(x.label)}: about ${money(x.typicalAmount)}${CADENCE_WORDS[x.cadence] ? ` ${CADENCE_WORDS[x.cadence]}` : ''}${x.nextExpected && x.nextExpected >= snap.today ? `, next due ${formatDayShort(x.nextExpected)}` : ''}`);
  if (rows.length === 0) return { lock: 'income', text: askCopy.NO_PAY_SEEN };
  return { lock: 'income', text: askCopy.incomeList(rows) };
}

const PAY_IN_SHAPES = shapes([
  `(?:and )?when (?:do|will|should) i (?:get paid|be paid|get my (?:pay|salary|wages)) (?:in|during|for) ${MONTH_WORDS}`,
  `(?:and )?when(?:'s| is) (?:my )?(?:pay|payday|pay day|salary) (?:in|during|for) ${MONTH_WORDS}`,
  `(?:and )?when am i (?:paid|getting paid) (?:in|during) ${MONTH_WORDS}`,
  // (Review fix 3, sweep: "what's coming in this month", "what money is coming in next month", "any pay due in january".)
  `(?:and )?(?:what|which)(?:'s| is)? (?:money |pay |income )?(?:is )?coming in ${BILL_PERIOD}`,
  `(?:and )?(?:what|which) (?:money|pay|income)(?:'s| is)? (?:due|being paid) in ${BILL_PERIOD}`,
  `(?:and )?(?:any|is there any) (?:pay|money|income) (?:due|coming in) ${BILL_PERIOD}`,
]);

/** "when do I get paid in December": each pay day in that month (up to three months ahead), from the income the engine knows. */
export function payInMonthReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, PAY_IN_SHAPES)) return null;
  if (!seesMoneyIn(state)) return { text: askCopy.NO_MONEY_IN_SEEN };
  const range = billRange(wholeAsk(raw), snap);
  if (!range) return null;
  const month = range.words.replace(/^(?:in|for the rest of) /, '');
  const days: { on: IsoDay; line: string }[] = [];
  for (const x of snap.analysis.incomes.filter((i) => i.status !== 'excluded' && i.nextExpected)) {
    for (const d of occurrencesBetween({ cadence: x.cadence, nextDue: x.nextExpected, ...(x.dayOfMonth ? { dayOfMonth: x.dayOfMonth } : {}), ...(x.daysOfMonth ? { daysOfMonth: x.daysOfMonth } : {}) }, range.from, range.to)) {
      if (d >= snap.today) days.push({ on: d, line: `${formatDayShort(d)} (${cleanIncome(x.label)})` });
    }
  }
  return { lock: 'income', text: askCopy.payDaysIn(month, days.sort((a, b) => a.on.localeCompare(b.on)).map((x) => x.line)) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Review fix 3 (finding 3): one shop or brand ("how much did I spend on uber in October"), never a kind's total said as the shop.
// ---------------------------------------------------------------------------------------------------------------------------------

// (Review fix 5: up to three words, "marks and spencer", "transport for london".)
const SHOP = "([a-z0-9][a-z0-9&'.+-]*?(?: [a-z0-9&][a-z0-9&'.+-]*){0,2}?)";
const SHOP_SHAPES = [
  // (Review fix 7, finding E: "through", "how much did i spend through paypal": what went through a processor. Review fix 8, XR7 finding
  // 4: "via paypal", "using paypal" too.)
  `(?:and |what about |how about )?how much ${SPENT}(?: in total| altogether)?(?: {P})? (?:on|at|in|with|through|via|using) (?:my |the )?${SHOP}(?: {P})?`,
  `(?:and |what about |how about )?what (?:did|have) i (?:spend|spent|blow|blew|blown)(?: {P})? (?:on|at|in|through|via|using) (?:my |the )?${SHOP}(?: {P})?`,
  `(?:and |what about |how about )?how much (?:money )?(?:went|has gone|have i given|did i give|have i paid|did i pay) (?:to|on) ${SHOP}(?: {P})?`,
  `(?:and |what about |how about )?how much (?:at|on) ${SHOP}(?: {P})?`,
  // (Review fix 3, sweep: "what did amazon cost me in october", "how much has netflix cost me this year".)
  `(?:and |what about |how about )?(?:what|how much) (?:did|has|have) ${SHOP} cost(?: me)?(?: {P})?`,
].map((x) => new RegExp(`^${x.replace(/\{P\}/g, PERIOD_RE)}$`));
const NOT_A_SHOP = /^(?:it|that|this|them|stuff|things|everything|food|me|my|the|a|an|average|total|me in|money|spending)$/;
/** Review fix 8: ways of paying, never a shop after "via" / "using" ("how much did i spend using cash"). A card processor (PayPal) is a shop word. */
const PAY_METHOD_WORDS = /^(?:cash|card|cards|(?:credit|debit|bank|contactless|visa) cards?|visa|mastercard|apple ?pay|google ?pay|contactless|(?:bank )?transfers?|direct debits?|standing orders?|cheques?|my phone|phone|my watch|watch)$/;
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9&]+/).filter(Boolean);

/**
 * Review fix 4 (H2): a name ending that makes it a different business from the shop the word names: "TESCO BANK LOAN" is not Tesco the
 * shop, "BOOTS OPTICIANS" is not Boots the chemist, "TESCO MOBILE" is a phone bill. Said by the person ("how much at boots opticians"),
 * it is that business. Decided: PHARMACY is the shop's own (Boots Pharmacy is Boots), so it is not on the list. Review fix 5 (finding 7):
 * PRIME too ("amazon" is the shop, Amazon Prime a subscription, its own line when asked "amazon prime"). Review fix 8 (XR7 finding 7):
 * PULSE too (BP Pulse, EV charging, is not BP petrol: "bp pulse" asked by name); CONNECT is never another business at a petrol-only brand
 * ("BP CONNECT" is BP: engine/refunds.ts forecourtOwnWord), as refund matching reads it since review fix 7 (C).
 */
const OTHER_BUSINESS = new Set(['bank', 'loan', 'loans', 'opticians', 'optician', 'insurance', 'mobile', 'energy', 'finance', 'credit', 'card',
  'mortgage', 'broadband', 'hearingcare', 'money', 'pet', 'vet', 'vets', 'connect', 'sim', 'clubcard', 'prime', 'funeralcare', 'pulse']);

/**
 * The payments a shop word names: the merchant's own name (engine/refunds.ts ownName: short forms read as the shop, "AMZN MKTP" is Amazon;
 * the first word kept whole, "CO-OP", "O2", "7-ELEVEN") starts with it, and the next word, if any, is not a different business
 * (OTHER_BUSINESS). A card processor said alone ("paypal") is every payment made through it ("PAYPAL *EBAY"); the shop behind it is found
 * by its own name ("ebay"). Never a payment to a person or between their own accounts. Review fix 4 (H2): a bill or regular payment (the
 * engine's obligation payments, Bills and Housing) is left out whenever the word also names everyday payments ("tesco" is the shop, never
 * a Tesco loan); a word that names ONLY bills ("netflix", "puregym") is those bills. Null when none ever matches.
 */
function shopPayments(shop: string, all: readonly Txn[], billIds: ReadonlySet<string> = new Set()): Txn[] | null {
  const w = nameWords(shop);
  if (w.length === 0) return null;
  const joined = w.join('');
  const via = w.length === 1 && PROCESSOR_NAMES.has(w[0]) ? w[0] : null;
  const hits = all.filter((t) => {
    if (t.amount >= 0 || isPersonToPerson(t) || t.type === 'transfer_own') return false;
    const o = ownName(t);
    if (via && o.via === via) return true;
    const n = o.words;
    const other = (x: string) => OTHER_BUSINESS.has(x) && !forecourtOwnWord(o.line, x);
    const starts = n.length >= w.length && w.every((x, i) => n[i] === x);
    // (Said by the person, "tesco bank", the other business is the one asked for: all of its payments.)
    if (starts) return n.length === w.length || w.some((x) => OTHER_BUSINESS.has(x)) || !other(n[w.length]);
    return n[0] === joined && (n.length === 1 || !other(n[1]));
  });
  // (A subscription is a regular payment too: "amazon" is the shop, never Amazon Prime, unless Prime is all the word names.)
  const bill = (t: Txn) => billIds.has(t.id) || t.category === 'Bills' || t.category === 'Housing' || t.category === 'Subscriptions';
  const everyday = hits.filter((t) => !bill(t));
  const out = everyday.length > 0 ? everyday : hits;
  return out.length > 0 ? out : null;
}

/** How a shop word is said back: "Tesco", "H&M", "O2" (asked "02"), "Co-op", "7-Eleven", "Amazon" (asked "amzn"), "PayPal". */
const SAID_AS: Record<string, string> = { paypal: 'PayPal', sumup: 'SumUp', zettle: 'Zettle', square: 'Square', ebay: 'eBay', 'b&q': 'B&Q', 'm&s': 'M&S',
  amazon: 'Amazon', sainsburys: "Sainsbury's", mcdonalds: "McDonald's", tfl: 'TfL', coop: 'Co-op', o2: 'O2', three: 'Three', '7eleven': '7-Eleven', ee: 'EE', '99p stores': '99p Stores' };
function shopSaid(shop: string): string {
  const w = nameWords(shop);
  const own = SAID_AS[w.join(' ')] ?? SAID_AS[w.join('')];
  if (own) return own;
  return shop.split(' ').map((x) => (/&/.test(x) || x.length <= 2 ? x.toUpperCase() : /^\d/.test(x) ? x.replace(/[a-z]/, (c) => c.toUpperCase()) : askCopy.capital(x))).join(' ');
}

/** Review fix 3 (finding 7): a word their payments are named by ("tesco", "uber"): a shop, never an answer word. */
export function namesShop(word: string, state: UserState): boolean {
  const all = state.analysis?.txns && state.analysis.txns.length > 0 ? state.analysis.txns : state.txns;
  return !NOT_A_SHOP.test(word) && kindsOf(word).length === 0 && shopPayments(word, all) !== null;
}

/**
 * "how much did I spend on uber in October", "how much at tesco this month": what was paid to that shop in the period (each merchant name
 * it covers on its own line, "UBER EATS", "UBER TRIP"), said with the period; never a kind's total. A word no payment of theirs is named
 * by is not answered here (the honest line). This month when no period is named.
 */
/**
 * The shop word a shop question names ("how much did i spend at co-op this week" -> "co-op"), found or not. Null when the text is no shop
 * question (a kind, a period, a goal, "it"). Review fix 5 (finding 2): such a question never falls through to the week's status
 * (namesOther): when no payment of theirs is named by the word, it gets the honest line.
 */
function shopWordAsked(raw: string, state: UserState): string | null {
  if (!ask(raw)) return null;
  const t = wholeAsk(raw);
  const m = SHOP_SHAPES.map((re) => re.exec(t)).find(Boolean);
  if (!m) return null;
  const shop = m[1];
  // (Review fix 8: after "via" / "using", a way of paying, "using cash", "via my card", "using apple pay", is no shop: not answered here, as
  // before "via" / "using" were shop words.)
  if (new RegExp(`\\b(?:via|using) (?:my |the |a )?${shop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t) && PAY_METHOD_WORDS.test(shop)) return null;
  if (NOT_A_SHOP.test(shop) || periodOf(shop) || new RegExp(`^(?:${PERIOD_RE})$`).test(shop)) return null;
  // (Review fix 5: a kind's word is a kind ("petrol", "transport"), unless the whole name is a shop of theirs: "tesco petrol", "boots
  // pharmacy", "tfl", "transport for london" name payments, so they are those shops.)
  if (kindsOf(shop).length > 0) {
    const all = state.analysis?.txns && state.analysis.txns.length > 0 ? state.analysis.txns : state.txns;
    if (!((shop.includes(' ') || SAID_AS[nameWords(shop).join(' ')]) && shopPayments(shop, all))) return null;
  }
  if (openGoals(state).some((g) => normaliseText(g.name).split(' ').includes(shop.split(' ')[0]))) return null;
  return shop;
}

/** The shop word a shop question names, with that shop's payments ever. Null when the text is no shop question Stash can answer. */
function shopAsked(raw: string, state: UserState, snap: Snapshot): { shop: string; ever: Txn[]; all: readonly Txn[] } | null {
  const shop = shopWordAsked(raw, state);
  if (!shop) return null;
  const all = snap.analysis.txns.length > 0 ? snap.analysis.txns : state.txns;
  const ever = shopPayments(shop, all, obligationTxnIds(snap.analysis));
  if (ever) return { shop, ever, all };
  // (Slips of the keyboard, 3 Dec 2026: "how much did i spend at tesko". A word one slip from exactly one word of the shops they have
  // paid is that shop; brain/slips.ts nearWord. Never a guess between two.)
  const theirs = new Set<string>();
  for (const x of all) if (x.amount < 0) for (const w of merchantName(x).toLowerCase().match(/[a-z]{4,}/g) ?? []) theirs.add(w);
  let slipped = false;
  const near = shop.split(' ').map((w) => { if (theirs.has(w)) return w; const v = nearWord(w, theirs); if (v) slipped = true; return v ?? w; }).join(' ');
  const everNear = slipped ? shopPayments(near, all, obligationTxnIds(snap.analysis)) : null;
  return everNear ? { shop: near, ever: everNear, all } : null; // (a word none of their payments is named: not a shop Stash can find, the honest line instead)
}

/**
 * Review fix 5 (L, finding 11b): a card reference without a digit after the name splits one merchant into lines ("UBER TRIP JACV",
 * "UBER TRIP HELP"): such lines are one, by the name without that last word, when the rest of the name (two words or more) is the same
 * and at least two such lines exist. Never a word that names a different business ("UBER EATS" stays apart from "UBER TRIP").
 */
function withoutLineRefs(keys: Iterable<string>): Map<string, string> {
  const base = (k: string) => {
    const w = k.split(' ');
    return w.length >= 3 && /^[a-z]{3,6}$/.test(w[w.length - 1]) && !OTHER_BUSINESS.has(w[w.length - 1]) && !SEPARATE_BUSINESS_WORDS.has(w[w.length - 1]) ? w.slice(0, -1).join(' ') : null;
  };
  const count = new Map<string, number>();
  const list = [...new Set(keys)];
  for (const k of list) { const b = base(k); if (b) count.set(b, (count.get(b) ?? 0) + 1); }
  return new Map(list.map((k) => { const b = base(k); return [k, b && (count.get(b) ?? 0) >= 2 ? b : k]; }));
}

export function shopReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  const asked = shopAsked(raw, state, snap);
  if (!asked) return null;
  const { shop, ever, all } = asked;
  if (periodOf(raw) && !periodIn(raw, state)) return null;
  const p = periodIn(raw, state) ?? { key: 'this_month' as const };
  const range = periodRange(p, snap);
  if (!range) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  // (Review fix 4, C1: a shop's payments are a locked topic, 'payments': every answer about one shop, its nothing line too, goes behind
  // the verify link in private mode, as the list of single payments does.)
  if (!view) return { lock: 'payments', text: askCopy.notHeld(formatDayMonth(held), range.words) };
  // Review fix 4 (H3): the shop's own figure, the everydaySplit rule: each of ITS purchases in the range, less the refunds matched to that
  // purchase that landed in the range too. A refund in the range of something bought before it is its own "money back" line; a refund
  // after the range never touches it ("how much at argos in october": October's £45, though it came back on 9 Nov). Never the kind's
  // refunds (H&M and Zara both Shopping): only refunds matched to this shop's own payments.
  const ids = new Set(ever.map((x) => x.id));
  const byId = new Map(all.map((x) => [x.id, x]));
  const inRange = (d: IsoDay) => d >= view.from && d <= range.to;
  const netOf = new Map<string, number>();
  let back = 0;
  for (const x of all) {
    if (!(x.amount > 0 && x.refundOf && ids.has(x.refundOf) && inRange(x.date))) continue;
    const of = byId.get(x.refundOf);
    if (of && inRange(of.date)) netOf.set(of.id, (netOf.get(of.id) ?? 0) + x.amount);
    else back += x.amount;
  }
  const paid = ever.filter((x) => inRange(x.date)).map((x) => ({ ...x, amount: x.amount + (netOf.get(x.id) ?? 0) })).filter((x) => x.amount < 0);
  const name = shopSaid(shop);
  // (Review fix 5: a processor asked by name, "paypal", is what went THROUGH it: "£25 through PayPal", each shop behind it a line.)
  const w = nameWords(shop);
  const at = w.length === 1 && PROCESSOR_NAMES.has(w[0]) ? 'through' : 'at';
  const words2 = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  const backLine = back > 0 ? askCopy.shopBack(money(back)) : '';
  if (paid.length === 0) return { lock: 'payments', text: [[askCopy.shopNothing(name, words2, at), ...notesFor(state, snap, view)].join(' '), backLine].filter(Boolean).join('\n\n') };
  // (One line per merchant the shop word covers, "UBER EATS" and "UBER TRIP"; card references, "AMAZON.CO.UK*2H7", are one merchant.)
  // (Review fix 4, H2: by the merchant's own name as the bank wrote it, never the library's grouping, so two names in a total are always
  // two lines; review fix 5: "AMZN MKTP UK" is a line of Amazon's total, beside "AMAZON.CO.UK", and a letters-only card reference is one.)
  const lineOf = (x: Txn) => nameWords(ownName(x).line, false).join(' ');
  const merged = withoutLineRefs(paid.map(lineOf));
  const keyOf = new Map<string, string>();
  const by = new Map<string, number>();
  for (const x of paid) {
    const own = lineOf(x);
    const k = merged.get(own) ?? own;
    const n = k === own ? ownName(x).line : k.toUpperCase(); // (never the card reference)
    if (!keyOf.has(k) || n.length < (keyOf.get(k) as string).length) keyOf.set(k, n);
    by.set(k, (by.get(k) ?? 0) - x.amount);
  }
  for (const [k, v] of [...by]) { by.delete(k); by.set(keyOf.get(k) as string, (by.get(keyOf.get(k) as string) ?? 0) + v); }
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  // (Live retests, 3 Dec 2026: "£19 at Tesco" for £19.25, then "£580 spent" for £579.88. A shop's total and its lines are to the penny.)
  const f = formatExact;
  const parts = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${f(v)}`);
  return { lock: 'payments', text: [askCopy.shopSpent(f(total), name, words2, parts, at), notesFor(state, snap, view).join(' '), backLine].filter(Boolean).join('\n\n') };
}

const MONEY_IN_SHAPES = shapes([
  `(?:and )?how much (?:money )?(?:came in|come in|went in|did i get in|have i got in|did i earn|have i earned|did i make|did i get paid|was paid in|did i receive|have i received)(?: in total| altogether)? {P}`,
  `(?:and )?how much (?:income|money in|money coming in|pay)(?: did i (?:get|have))? {P}`,
  `(?:and )?what (?:came|money came|came into my accounts?) in {P}`,
  `(?:and )?what (?:did|have) i (?:earn|earned|make|made|get paid|receive|received) {P}`,
  `(?:and )?(?:my )?(?:income|money in|earnings) {P}`,
  `(?:and )?what was my (?:income|money in|pay) {P}`,
]);

/** Review fix 2 (finding 8): "how much came in last month": money in for a period (locked as income). No bank linked: Stash can't see it. */
export function moneyInReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, MONEY_IN_SHAPES)) return null;
  const p = periodIn(raw, state);
  if (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
  if (!seesMoneyIn(state)) return { text: askCopy.NO_MONEY_IN_SEEN };
  const range = periodRange(p, snap);
  if (!range) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { lock: 'income', text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const inn = moneyInBetween(state, snap, view.from, range.to);
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  return { lock: 'income', text: [askCopy.moneyIn(money(inn), words), notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
}

const FOLLOW_PERIOD_SHAPES = shapes([`(?:and |what about |how about |and what about |what about for |and for |and in |and on )?(?:for |in |on )?{P}`]);

/** A period said so periodOf reads it back as exactly that period (for a follow-up asked again in full). */
function periodWords(p: Period, own: string): string {
  if ('key' in p && p.key === 'last_week') return 'last week';
  if ('key' in p && p.key === 'last_month') return 'last month';
  if ('key' in p && p.key === 'yesterday') return 'yesterday';
  if ('weeksAgo' in p) return `${p.weeksAgo} weeks ago`;
  if ('monthsAgo' in p) return `${p.monthsAgo} months ago`;
  if ('daysAgo' in p) return `${p.daysAgo} days ago`;
  if ('month' in p) return `in ${MONTH_NAMES[p.month - 1].toLowerCase()}${p.year !== undefined ? ` ${p.year}` : ''}`;
  // (Review fix 4, L2.)
  if ('taxYear' in p) return `${p.taxYear} tax year`;
  if ('since' in p) return `since ${DAY_NAMES[p.since].name.toLowerCase()}`;
  if ('day' in p) return `on ${p.which ? `${p.which} ` : ''}${DAY_NAMES[p.day].name.toLowerCase()}${p.dayYear !== undefined ? ` ${p.dayYear}` : ''}`;
  if ('date' in p) return `on ${p.date.d} ${MONTH_NAMES[p.date.m - 1].toLowerCase()}${p.date.y !== undefined ? ` ${p.date.y}` : ''}`;
  if ('span' in p) { const w = (d: { m: number; d: number; y?: number }) => `${d.d} ${MONTH_NAMES[d.m - 1].toLowerCase()}${d.y !== undefined ? ` ${d.y}` : ''}`; return `from ${w(p.span.from)} to ${w(p.span.to)}`; }
  if ('sinceDate' in p) return `since ${p.sinceDate.d} ${MONTH_NAMES[p.sinceDate.m - 1].toLowerCase()}${p.sinceDate.y !== undefined ? ` ${p.sinceDate.y}` : ''}`;
  if ('weekBefore' in p) return `the week before ${DAY_NAMES[p.weekBefore].name.toLowerCase()}`;
  if ('quarter' in p) return `in q${p.quarter}${p.year !== undefined ? ` ${p.year}` : ''}`;
  if ('calYear' in p) return `in ${p.calYear}`;
  return own;
}

/**
 * Review fix 3 (finding 4): "and the week before?", "and this month?", "what about yesterday?" right after a question a code answer
 * took (all spending, a kind, where it went, money in): the same question for that period. With no such question just before: null.
 * No model only: a model reads the follow-up with the thread (conversationTopic 28.4) and its figures are checked by the guard.
 */
export function followPeriodReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!askBare(raw) || !wholeMatch(raw, FOLLOW_PERIOD_SHAPES)) return null;
  const p = periodIn(raw, state);
  if (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
  const own = wholeAsk(raw).replace(/^(?:and |what about |how about |and what about |what about for |and for |and in |and on )/, '').replace(/^(?:for |in |on )/, '');
  const when = periodWords(p, own);
  const texts = [...(state.inbox ?? [])].reverse().map((m) => String(m.text ?? ''));
  if (texts[0]?.trim() === String(raw ?? '').trim()) texts.shift();
  for (const prev of texts.slice(0, 4)) {
    if (wholeMatch(prev, FOLLOW_PERIOD_SHAPES)) continue; // (an earlier follow-up: the question before it is the one followed)
    const kinds = kindsOf(prev).filter((k) => k.category !== 'Bills' && k.category !== 'Housing');
    let q: string | null = null;
    // (Review fix 4, L4: after a shop's answer, the same shop for the period followed with: "and the month before?".)
    const shop = shopAsked(prev, state, snap);
    if (shop) return shopReply(`how much did i spend at ${shop.shop} ${when}`, state, snap);
    if (kinds.length > 0 && kinds.length <= 3 && wholeMatch(prev, KIND_SHAPES)) q = `how much did i spend on ${kinds.map((k) => k.word).join(' and ')} ${when}`;
    else if (wholeMatch(prev, BREAKDOWN_SHAPES)) q = `where did my money go ${when}`;
    else if (wholeMatch(prev, MONEY_IN_SHAPES)) q = `how much came in ${when}`;
    else if (kindsOf(prev).length === 0 && wholeMatch(prev, TOTAL_SHAPES)) {
      if ('key' in p && p.key === 'this_week') { const { day: d, cap } = dayOf(state, snap); return dayReply(weekStatus({ day: d, plan: snap.plan }), cap); }
      q = `how much did i spend ${when}`;
    }
    if (!q) return null;
    return kindPeriodReply(q, state, snap) ?? breakdownReply(q, state, snap) ?? moneyInReply(q, state, snap) ?? periodSpentReply(q, state, snap) ?? null;
  }
  return null;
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
  // (Review fix 2, finding 1: what is left, rounded down as every fixed reply rounds it.)
  return dayReply(askCopy.gotLead(moneyLeft(Math.max(0, d.allowanceToday - d.spentToday)), d.remainingWeek >= 0 ? moneyLeft(d.remainingWeek) : null), cap);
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
  // (Review fix 2, finding 1: spent and over in the house format, what is left rounded down: the fixed replies' own figures.)
  if (about === 'week') {
    if (d.remainingWeek < 0) return dayReply(askCopy.judgeOverWeek(money(-d.remainingWeek)), cap);
    return dayReply(askCopy.judgeWeekFine(money(d.spentBeforeToday + d.spentToday), money(snap.plan.available), moneyLeft(d.remainingWeek)), cap);
  }
  if (d.remainingWeek < 0) return dayReply(askCopy.judgeOverWeek(money(-d.remainingWeek)), cap);
  if (d.spentToday > d.allowanceToday) return dayReply(askCopy.judgeOverToday(money(d.spentToday - d.allowanceToday), moneyLeft(d.remainingWeek)), cap);
  return dayReply(askCopy.judgeFine(money(d.spentToday), moneyLeft(d.allowanceToday - d.spentToday), moneyLeft(d.remainingWeek)), cap);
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

/** Review fix 1 (finding 2), fix 2 (finding 3, whole text): only a question about money in against money out. */
const IN_VS_OUT_SHAPES = shapes([
  `(?:and )?(?:am i|are we) spending more than (?:i|we) (?:earn|make|get paid|get|bring in|have coming in)(?: {P}| each month| every month| a month)?`,
  `(?:and )?(?:do|am) i (?:earn|make|earning|making) (?:less|more) than i spend(?: {P}| each month| every month)?`,
  `(?:and )?(?:do|am) i spend(?:ing)? more than i (?:earn|make|get)(?: {P}| each month| every month)?`,
  `(?:my )?(?:money in|income) (?:vs|versus|against|compared to|compared with|and) (?:money out|spending|what i spend|outgoings)(?: {P})?`,
  `(?:money )?in (?:vs|versus) out(?: {P})?`,
  `(?:am i|are we) living beyond (?:my|our) means`,
  `where does (?:all )?my (?:pay|salary|wage|wages) go(?: each month| every month)?`,
  `why (?:am i|do i|i'm|is it i'm) (?:always |so |still |constantly |forever )?(?:broke|skint|out of money|running out of money)(?: by| at| before)?(?: the end of (?:the|every|each) month| every month| all the time| payday| pay day)?`,
  `why do i (?:always )?run out of money(?: by| at| before)?(?: the end of (?:the|every|each) month| every month| payday)?`,
  `how come (?:i'm|i am) (?:always |so |still )?(?:broke|skint)(?: by| at)?(?: the end of (?:the|every|each) month| every month)?`,
]);

/**
 * Rehearsal fix 5 (19 Nov live run): "why am i always skint / broke / short / out of money by the end of the month". A question about a
 * pattern, so it is answered from the last FULL month (money in, bills, everyday spending, what was left, the biggest everyday kind),
 * by code, model or not (router.ts runs it before any model, as it does pay day). "This month so far" always looks like more out than in
 * before pay day, and the model led with it every run. Money in leaves out every payment the person said is not income (an excluded
 * income stream's payments). Null (the month-by-month answer below, or the model) when there is no bank, no full month seen, or nothing
 * came in that month.
 */
const SHORT_MONTH_SHAPES = shapes([
  `(?:but |so |and )?why (?:am i|do i|i'm|im|is it i'm|is it that i'm|is it that i am) (?:always |so |still |constantly |forever |usually |often |every month )?(?:broke|skint|short|short of money|out of money|running out of money|run out of money|running low|low on money|strapped)(?: by| at| before| towards| near| come)?(?: the end of (?:the|every|each|my) month| every month| month end| the month end| payday| pay day| all the time)?`,
  `(?:but |so |and )?why do i (?:always |usually |often )?(?:run out of money|run short|end up (?:broke|skint|short))(?: by| at| before| towards)?(?: the end of (?:the|every|each|my) month| every month| payday| pay day)?`,
  `(?:but |so |and )?how come (?:i'm|i am|im) (?:always |so |still |usually )?(?:broke|skint|short|out of money)(?: by| at| before)?(?: the end of (?:the|every|each|my) month| every month| payday)?`,
]);
const SHORT_KIND: Partial<Record<Category, string>> = { Food: 'Food', Transport: 'Transport', Shopping: 'Shopping', Entertainment: 'Going out', Health: 'Health', Subscriptions: 'Subscriptions' };

export function shortMonthReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, SHORT_MONTH_SHAPES)) return null;
  if (!seesMoneyIn(state)) return null;
  const start = shiftMonths(monthStart(snap.today), -1);
  const end = monthEnd(start);
  const view = seen({ from: start, to: end }, heldFrom(state, snap));
  if (!view || view.part) return null;
  const notIncome = new Set(snap.analysis.incomes.filter((s) => s.status === 'excluded').flatMap((s) => s.txnIds));
  const inn = moneyInBetween(state, snap, start, end, notIncome);
  if (inn <= 0) return null;
  const sp = spendingBetween(state, snap, start, end);
  if (sp.total === 0) return null;
  const bills = sp.total - sp.everyday;
  const top = [...sp.everydayByCat.entries()].filter(([c, v]) => v > 0 && !!SHORT_KIND[c]).sort((a, b) => b[1] - a[1])[0];
  const diff = inn - sp.total;
  // (The lines a person reads add up: whole pounds when the rounded figures do, else pounds and pence, lineFormat.)
  const f = lineFormat([inn, -bills, -sp.everyday], diff, sp.back);
  return {
    lock: 'income',
    text: askCopy.shortMonth({
      month: MONTH_NAMES[Number(start.slice(5, 7)) - 1], moneyIn: f(inn), bills: bills > 0 ? f(bills) : null, everyday: f(sp.everyday),
      left: diff > 0 ? f(diff) : null, over: diff < 0 ? f(-diff) : null, top: top ? { name: SHORT_KIND[top[0]]!, amount: money(top[1]) } : null,
    }),
  };
}

/**
 * "am I spending more than I earn", "why am I always broke": money in beside spending, a month at a time, by the engine. Money in is a
 * locked topic: in private mode the whole answer goes behind the link, as the money-in breakdown does (lock 'income').
 * Review fix 2 (finding 5): with no bank linked Stash cannot see money coming in, so it is left out, never said as "£0 in".
 */
export function inVsOutReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, IN_VS_OUT_SHAPES)) return null;
  const seesIn = seesMoneyIn(state);
  const ms = monthStart(snap.today);
  const held = heldFrom(state, snap);
  const rows: string[] = [];
  const notes: string[] = [];
  let partSaid = false;
  for (const back of [2, 1]) {
    const start = shiftMonths(ms, -back);
    const view = seen({ from: start, to: monthEnd(start) }, held);
    if (!view) continue;
    const sp = spendingBetween(state, snap, view.from, monthEnd(start));
    const inn = seesIn ? moneyInBetween(state, snap, view.from, monthEnd(start)) : 0;
    if (sp.total === 0 && inn === 0) continue;
    const label = `${MONTH_NAMES[Number(start.slice(5, 7)) - 1]}${view.part ? ` (from ${formatDayMonth(view.from)})` : ''}`;
    rows.push(seesIn ? askCopy.inOutRow(label, money(inn), money(sp.total), sp.total > inn) : askCopy.outRow(label, money(sp.total)));
    // (Review fix 3, finding 9: a month one linked bank did not cover is said, as every other answer says it.)
    for (const n of notesFor(state, snap, { from: view.from, part: false })) if (!notes.includes(n)) notes.push(n);
    if (view.part && !partSaid) { partSaid = true; notes.unshift(askCopy.heldNote(formatDayMonth(view.from))); }
  }
  const nowView = seen({ from: ms, to: snap.today }, held);
  if (nowView) {
    const now = spendingBetween(state, snap, nowView.from, snap.today);
    const label = `${MONTH_NAMES[Number(ms.slice(5, 7)) - 1]} so far`;
    rows.push(seesIn ? askCopy.inOutRow(label, money(moneyInBetween(state, snap, nowView.from, snap.today)), money(now.total), false, true) : askCopy.outRow(label, money(now.total)));
  }
  const now = spendingBetween(state, snap, nowView?.from ?? ms, snap.today);
  const pay = seesIn ? nextPayOf(snap) : null;
  const bills = now.total - now.everyday;
  const tail = notes.length > 0 ? `\n\n${notes.join(' ')}` : '';
  if (!seesIn) return { text: askCopy.outOnly(rows, bills > 0 ? money(bills) : null) + tail };
  return { lock: 'income', text: askCopy.inVsOut(rows, pay ? formatDayShort(pay.on) : null, bills > 0 ? money(bills) : null) + tail };
}

/**
 * The code answer for a question, if one fits (the order matters: one goal before the week, before payday before the bills list…).
 * Reads only. "is that bad?" is judged by code only when no model is asked (`withModel` false) or its answer was not usable.
 */
// (`follow`: no model at all. "and the week before?" is then answered from the question before it, followPeriodReply; with a model, even
// one whose read came back empty, the follow-up goes to it with the thread, conversationTopic 28.4.)
export function codeAnswer(raw: string, state: UserState, snap: Snapshot, now: Date, withModel: boolean, follow = !withModel): CodeReply | null {
  // (The pay day goes to the model when there is one: its answer shows their own note about pay too, router.ts noteLineFor.)
  return goalReply(raw, state, snap) ?? billsBeforePayReply(raw, state, snap) ?? payInMonthReply(raw, state, snap) ?? payDayReply(raw, state, snap) /* (live findings L4: the code's own, model or not) */
    ?? billsInPeriodReply(raw, state, snap) ?? incomeReply(raw, state, snap)
    ?? periodSpentReply(raw, state, snap) ?? weekLeftReply(raw, state, snap) ?? weekBudgetReply(raw, state, snap) ?? todayLeftReply(raw, state, snap) ?? roomReply(raw, state, snap)
    ?? shopReply(raw, state, snap) ?? kindPeriodReply(raw, state, snap) ?? breakdownReply(raw, state, snap) ?? moneyInReply(raw, state, snap) ?? shortMonthReply(raw, state, snap) ?? inVsOutReply(raw, state, snap)
    ?? (follow ? followPeriodReply(raw, state, snap) : null) ?? (withModel ? null : judgeReply(raw, state, snap, now));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Review fix 2 (finding 8): an honest line, never this week's status, for a question about a period or thing no answer here covers.
// ---------------------------------------------------------------------------------------------------------------------------------

/** What the text names that the week's status is not about: a period other than this week (or today), a kind, a goal, a bank, pay. */
export function namesOther(raw: string, state: UserState, also: 'week' | 'today' = 'week'): boolean {
  const p = periodOf(raw);
  // (The week's status says today too, so "tonight" is within it; today's figure says nothing of the rest of the week.)
  if (p && !('key' in p && (p.key === 'typical' || p.key === 'today' || (also === 'week' && p.key === 'this_week')))) return true;
  const t = ` ${tidyAsk(raw)} `;
  // (Review fix 4 sweep: a time Stash reads no period from, "during black friday", "in h1", "over easter": another time, never this week.)
  if (OTHER_TIMES.test(t)) return true;
  if (AFFORD.test(t)) return false;
  // (A kind counts when an amount is asked of it: "is it normal to want a takeaway tonight" is about today, which the week's status says.)
  if (kindsOf(raw).length > 0 && / (?:how much|what did i spend|what have i spent|spent|spend|spending) /.test(t)) return true;
  if (openGoals(state).some((g) => t.includes(` ${normaliseText(g.name)} `))) return true;
  if (banksOf(state).some((b) => b.institution && t.includes(` ${normaliseText(b.institution).split(' ')[0]} `))) return true;
  if (/ (?:pay|pays|paid|payday|salary|wages?|income|earn|earned|earnings|came in|coming in|comes in|tesco|amazon|uber|netflix) /.test(t)) return true;
  // (Review fix 3, finding 6: "what can I spend today at the shops", "how much do I have for the weekend": a place or purpose is where
  // the money goes, not something else asked about.)
  if (roomRead(raw, state)) return false;
  // ("how much do I have in savings", "what's in my pot": money held somewhere, not what is left to spend.)
  if (/ (?:in|on) (?:my |the |our )?(?:savings?|saver|isa|pots?|accounts?|bank|wallet|current account) /.test(t)) return true;
  if (/ at [a-z]+ /.test(t)) return true;
  // (Review fix 5, finding 2: a shop question, "how much did i spend at co-op", "…at 7-eleven", "…at o2": a shop, found or not.)
  const asked = shopWordAsked(raw, state);
  if (asked && !GENERIC_PLACE.test(asked)) return true;
  // (Review fix 3, finding 3: a word their payments are named by, "on deliveroo", is a shop.)
  const all = state.analysis?.txns && state.analysis.txns.length > 0 ? state.analysis.txns : state.txns;
  const shop = / (?:on|at|in|with|to) (?:my |the )?([a-z0-9][a-z0-9&'.+-]*) /.exec(t);
  if (shop && !NOT_A_SHOP.test(shop[1]) && kindsOf(shop[1]).length === 0 && shopPayments(shop[1], all)) return true;
  // ("how much have I spent today on my essay": spending on a thing no kind names.)
  const on = / (?:spent|spend|spending|bought|blew|blown) (?:[a-z']+ ){0,3}?(?:on|for) (?:my |the |a |an )?([a-z']+) /.exec(t);
  if (on && !/^(?:today|tonight|this|last|yesterday|the|so|in|average)$/.test(on[1])) return true;
  // ("how much is left on my phone contract", "what's left of the pizza": left of a thing, not of the week or today.)
  const left = / (?:left|remaining) (?:on|in|of|for|at) (?:my |the |a |an |our )?([a-z']+) /.exec(t);
  if (left && !/^(?:today|tonight|this|the|week|weekly|budget|allowance|spending|money|it|that)$/.test(left[1])) return true;
  // ("am i on track for my exams", "how am i doing with the car": a thing of theirs that is not the week, today, their budget or money.)
  const thing = / (?:for|with|on|about|at|in) (?:my|the|our|a|an) ([a-z']+) /.exec(t);
  return !!thing && !/^(?:week|weekly|budget|allowance|money|spending|day|daily|cash|finances|account|accounts|bank|plan)$/.test(thing[1]);
}

/** Places that are no one shop ("at the shops", "online"): the week's status still answers them. */
const GENERIC_PLACE = /^(?:shops?|stores?|online|town|the shops)$/;

const OTHER_TIMES = / (?:black friday|cyber monday|easter|good friday|summer|winter|spring|autumn|half ?term|bank holiday|ramadan|eid|diwali|hanukkah|my birthday|the holidays|h[12]|first half|second half|this time last (?:year|month|week)|freshers?(?: week)?) /;

/** The fixed replies' own asks: always answered (spend_today, week_status). */
const FIXED_ASKS = new Set(['what can I spend today', 'how am I doing']);

/** A period as a suggestion says it, in words periodOf reads back as the same period. */
function askWords(p: Period, range: { words: string }): string {
  if ('year' in p && !('quarter' in p) && !('month' in p)) return p.year === 'this' ? 'this year' : 'last year';
  if ('weekend' in p) return p.weekend === 'this' ? 'this weekend' : 'last weekend';
  if ('key' in p && p.key === 'this_month') return 'this month';
  if ('key' in p && p.key === 'this_week') return 'this week';
  if ('key' in p && p.key === 'same_days_last_month') return 'last month';
  const w = periodWords(p, range.words.replace(/ so far$/, '').replace(/ \([^)]*\)$/, ''));
  return w.replace(/^in (\w)/, (_m, c: string) => `in ${c.toUpperCase()}`);
}

/** One or two things Stash can answer by code that are near what was asked, each as how to ask it. */
function nearAsks(raw: string, state: UserState, snap: Snapshot): { what: string; ask: string }[] {
  const out: { what: string; ask: string }[] = [];
  const p = periodIn(raw, state);
  const range = p && !('key' in p && (p.key === 'typical' || p.key === 'before_pay')) ? periodRange(p, snap) : null;
  const words = range && p ? askWords(p, range) : null;
  const kind = kindsOf(raw).find((k) => k.category !== 'Bills' && k.category !== 'Housing');
  const t = ` ${tidyAsk(raw)} `;
  const goal = openGoals(state).find((g) => t.includes(` ${normaliseText(g.name)} `)) ?? (/ goals? | sav(?:e|ed|ing) /.test(t) ? openGoals(state)[0] : undefined);
  const bank = banksOf(state).find((b) => b.institution && t.includes(` ${normaliseText(b.institution).split(' ')[0]} `));
  if (kind) { const said = SUB_KIND[kind.word] ? SUB_SAID[SUB_KIND[kind.word]] : CAT_NAME[kind.category] ?? kind.word; out.push({ what: `what went on ${said} ${words ?? 'this month'}`, ask: `how much on ${said} ${words ?? 'this month'}` }); }
  if (words) {
    out.push({ what: `how much you spent ${words}`, ask: `how much did I spend ${words}` });
    out.push({ what: `where it went ${words}`, ask: `where did my money go ${words}` });
  }
  if (goal) out.push({ what: `how close you are to ${goal.name}`, ask: `how close am I to ${goal.name}` });
  // (Review fix 4, C1 audit: never a bank's name in plain chat in private mode, 'bank_list'.)
  if (bank && balanceOn() && !privateModeOn(state)) out.push({ what: `what's in ${bank.institution}`, ask: `how much is in ${bank.institution}` });
  if (/ (?:pay|pays|paid|payday|salary|wages?|income|earn|earned|came in|coming in) /.test(t) && banksOf(state).length > 0) {
    out.push({ what: 'when your next pay lands', ask: 'when do I get paid' });
    out.push({ what: 'who pays you', ask: 'who pays me' });
    out.push({ what: 'how much came in last month', ask: 'how much came in last month' });
  }
  if (/ bills? | due | direct debits? /.test(t)) out.push({ what: 'what bills are due next week', ask: 'bills next week' });
  // Review fix 3 (finding 8): never suggest an ask that would itself get this line: each one is tried (reads only) and kept only when a
  // code answer or a fixed reply answers it. The accounts reply ("how much is in Chase") is a fixed reply of its own.
  const now = new Date(`${snap.today}T12:00:00Z`);
  const works = (x: { ask: string }) => FIXED_ASKS.has(x.ask) || /^how much is in /.test(x.ask) || rulesOwnQuestion(x.ask, 'week_status') || rulesOwnQuestion(x.ask, 'spend_today') || codeAnswer(x.ask, state, snap, now, false) !== null;
  const kept = out.filter(works);
  if (kept.length === 0) kept.push({ what: 'what you can spend today', ask: 'what can I spend today' }, { what: 'how your week is going', ask: 'how am I doing' });
  return kept.slice(0, 2);
}

/**
 * The honest line for a question no code answer or fixed reply here covers: what Stash can't do, then one or two things near it that it
 * can. `withModel` false: the assistant model is down or not set (no model reads it). Never this week's status for another question.
 */
export function cantLine(raw: string, state: UserState, snap: Snapshot, withModel: boolean): string {
  // (Review fix 4, L2: a period still to come: Stash can't see spending that hasn't happened; the bills due in it, when it can say them.)
  const p = periodOf(raw);
  if (p && 'future' in p) {
    const billsAsk = 'what bills are due the week after next';
    const now = new Date(`${snap.today}T12:00:00Z`);
    return askCopy.futureSpend('the week after next', codeAnswer(billsAsk, state, snap, now, false) ? billsAsk : null);
  }
  // (Merge M3, MR1b F4 and F13 i: a named day still to come, "on new year's day" asked on 20 Dec: the same honest line, never "without my
  // assistant model", which is not the reason.)
  if (p && ('day' in p || 'weekBefore' in p)) {
    const k = DAY_NAMES['day' in p ? p.day : p.weekBefore];
    const y0 = Number(snap.today.slice(0, 4));
    const ahead = [y0, y0 + 1].map((y) => `${y}-${String(k.m).padStart(2, '0')}-${String(k.d).padStart(2, '0')}`).some((d) => d > snap.today && d <= addDays(snap.today, 14));
    // (Merge M4, MR2b N8: a day named with its year or as last year's, "christmas 2025", "boxing day last year", is past: never this line.)
    const year = /\b((?:19|20)\d{2})\b/.exec(raw)?.[1];
    const pastNamed = (!!year && Number(year) < y0) || /\blast\b|\bago\b/i.test(raw);
    if (ahead && !pastNamed) return askCopy.futureSpend('day' in p ? `on ${k.name}` : `the week before ${k.name}`, null);
    // (Open items, 19 Nov: "next christmas", "this christmas" still to come, "christmas 2027": still to come, the same honest line.)
    if ('day' in p) {
      const y = p.dayYear ?? (p.which === 'next' ? (`${y0}-${String(k.m).padStart(2, '0')}-${String(k.d).padStart(2, '0')}` > snap.today ? y0 : y0 + 1) : p.which === 'this' ? y0 : undefined);
      const d = y !== undefined ? `${y}-${String(k.m).padStart(2, '0')}-${String(k.d).padStart(2, '0')}` : undefined;
      if (d && d > snap.today) return HAVE_ASK.test(raw) ? askCopy.futureHave(`by ${k.name}`) : askCopy.futureSpend(`on ${k.name}`, null);
    }
  }
  // (Open items, 19 Nov: a date still to come, "on 1st jan", "by 3 december 2027": the same honest line.)
  if (p && 'date' in p) {
    const y0 = Number(snap.today.slice(0, 4));
    const { m, d, y } = p.date;
    const at = (yy: number) => `${yy}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const day = y !== undefined ? at(y) : at(y0) > snap.today && at(y0) <= addDays(snap.today, 60) ? at(y0) : at(y0 + 1) <= addDays(snap.today, 60) ? at(y0 + 1) : null;
    const words = `${d} ${MONTH_NAMES[m - 1]}${y !== undefined ? ` ${y}` : ''}`;
    if (day && day > snap.today) return HAVE_ASK.test(raw) ? askCopy.futureHave(`by ${words}`) : askCopy.futureSpend(`on ${words}`, null);
  }
  return askCopy.cantWorkOut(nearAsks(raw, state, snap), withModel);
}

/** "how much will I have", "how much would I have saved": a forecast of money held, not of spending. */
const HAVE_ASK = /\b(?:will|would|could|should) i (?:have|save|have saved|be left with|have left)\b/i;

export const _test = { periodRange, bold, plural, lastFigureOf };

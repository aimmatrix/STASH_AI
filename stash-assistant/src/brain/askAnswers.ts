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
import type { Category, Goal, IsoDay, Snapshot, UserState } from '../types';
import { addDays, formatDayMonth, formatDayShort } from '../clock';
import { billAmount, bold, money, moneyLeft, plural } from '../copy/format';
import { floorToPound } from '../money';
import { diffDays } from '../clock';
import { spendToday } from '../copy/replies';
import { goalSlot, shapes, wholeAsk, wholeMatch } from './askWhole';
import type { Period } from './askRead';
import { planOn } from './planTurn';
import { normaliseText } from './rules';
import { billDatesUntil, goalPace, moneyInBetween, nextPayOf, spendingBetween, type Spending } from './openChat';
import { balancesOf, type BalanceRow } from '../bank/balances';
import { banksOf } from '../bank/banks';
import { balanceOn } from '../features';
import { accountAmount, balanceCapLine, safeAccountName } from '../copy/balance';
import { balancesAsOf } from './balanceTurn';
import { capByBalance } from '../engine/balanceCap';
import { correctionShape, followUpShape, kindsOf, oneGoalAsked, openGoals, periodOf, questionShape, rulesOwnQuestion, tidyAsk, type PeriodKey } from './askRead';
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
  // (Review fix 2: read after the greeting and filler words are dropped too, so "please how close am i to italy" asks.)
  return questionShape(raw) || questionShape(wholeAsk(raw)) || followUpShape(raw) || correctionShape(raw) || IMPERATIVE.test(tidyAsk(raw));
}

/** Every code answer's gate: it asks, carries no figure, reports no spend and is not an afford question. */
function ask(raw: string): boolean {
  return asksSomething(raw) && askBare(raw);
}
/**
 * Review fix 2: the same gate without the question form, for shapes that can only be a question when they cover the whole text ("bills
 * next week", "money left this week", "next payday"). ("the last 14 days" names a period, not an amount.)
 */
function askBare(raw: string): boolean {
  const figures = raw.replace(/\b(?:last|past) \d{1,2} days\b/gi, ' ');
  return !TYPED_FIGURE.test(figures) && !reportsSpend(raw) && !AFFORD.test(tidyAsk(raw));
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
export function periodRange(p: Period, snap: Snapshot): { from: IsoDay; to: IsoDay; words: string; key: PeriodKey | 'month' | 'last_n_days' } | null {
  const today = snap.today;
  const ms = monthStart(today);
  if ('lastDays' in p) return { from: addDays(today, -(p.lastDays - 1)), to: today, words: `in the last ${p.lastDays} days`, key: 'last_n_days' };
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
    return { name: b.institution ?? 'your bank', from: (first ?? b.linkedAt?.slice(0, 10) ?? snap.today) as IsoDay };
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
  return askCopy.coverNote(formatDayMonth(until), early.map((b) => b.name));
}

/** The days of a range Stash can see: null when none (the range ends before heldFrom), else from where it starts seeing. */
function seen(range: { from: IsoDay; to: IsoDay }, held: IsoDay): { from: IsoDay; part: boolean } | null {
  if (held > range.to) return null;
  return held > range.from ? { from: held, part: true } : { from: range.from, part: false };
}

/** What is said beside a figure about the days it covers: part of the period (heldNote), or one bank only before a day (coverNote). */
function notesFor(state: UserState, snap: Snapshot, view: { from: IsoDay; part: boolean }): string[] {
  return [view.part ? askCopy.heldNote(formatDayMonth(view.from)) : null, coverNote(state, snap, view.from)].filter((x): x is string => !!x);
}

/** How a category is said back: the word they used when it is the category's own, else the category's plain name. */
const CAT_NAME: Record<string, string> = { Food: 'food', Transport: 'transport', Shopping: 'shopping', Entertainment: 'going out', Health: 'health', Subscriptions: 'subscriptions', Bills: 'bills', Housing: 'rent and housing', Other: 'other things' };
const FOOD_OUT = ['eating out', 'restaurants', 'takeaways', 'takeaway', 'coffee', 'dining out', 'meals out', 'lunches', 'takeout', 'takeouts', 'coffees'];

/** A total with money back said in words that are true: "£76 spent, £100 back: £24 more came back than went out". */
function totalWords(sp: Spending): string {
  if (sp.back <= 0) return askCopy.totalPlain(money(sp.total));
  return sp.net >= 0 ? askCopy.totalNet(money(sp.spent), money(sp.back), money(sp.net)) : askCopy.totalBackMore(money(sp.spent), money(sp.back), money(-sp.net));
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
]);

/**
 * "how much on shopping this month", "what did I blow on eating out this month", "food last month?": each kind named, in the period
 * named (this week when none is). With a plan in use, "this week" is the plan's own answer (planTurn), so it is left to it. A typical
 * amount ("a month", "usually") is not a period: left to the model.
 */
export function kindPeriodReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, KIND_SHAPES)) return null;
  const kinds = kindsOf(raw).filter((k) => k.category !== 'Bills' && k.category !== 'Housing');
  const p = periodOf(raw) ?? { key: 'this_week' as const };
  if (kinds.length === 0 || kinds.length > 3 || kinds.length !== kindsOf(raw).length) return null;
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
    const back = sp.backByCat.get(k.category as Category) ?? 0;
    const lead = v > 0 ? `${money(v)} on ${said} ${range.words}${part}.` : `Nothing on ${said} ${range.words}${part}.`;
    // (Review fix 2, finding 2: money back for that kind bought before the period is said beside it, never taken off silently.)
    return back > 0 ? `${lead} ${askCopy.backForKind(money(back), said)}` : lead;
  });
  const extra: string[] = [...notesFor(state, snap, view)];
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
  const p = periodOf(raw) ?? { key: 'this_month' as const };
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
  const shown = rows.slice(0, 6);
  const rest = rows.slice(6).reduce((s, [, v]) => s + v, 0);
  const lines = shown.map(([c, v]) => `${askCopy.capital(CAT_NAME[c] ?? c.toLowerCase())} ${money(v)}`);
  if (rest > 0) lines.push(`Everything else ${money(rest)}`);
  // (Review fix 2, finding 2: money back for things bought before the period is a line of its own, so the lines add up to the total.)
  if (sp.back > 0) lines.push(askCopy.moneyBackLine(money(sp.back)));
  const everyday = rows.filter(([c]) => c !== 'Bills' && c !== 'Housing');
  const top = everyday[0];
  const text = askCopy.breakdown(words, lines, totalWords(sp), top ? { what: CAT_NAME[top[0]] ?? top[0].toLowerCase(), amount: money(top[1]) } : null);
  return { text: [text, notes.join(' ')].filter(Boolean).join('\n\n') };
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
]);

/**
 * Review fix 2 (finding 8): "how much did I spend yesterday / last week / in October / in the last 14 days": all spending in a named
 * period, no kind. Today and this week are the engine's own figures, said exactly as the fixed replies say them.
 */
export function periodSpentReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, TOTAL_SHAPES) || kindsOf(raw).length > 0) return null;
  const p = periodOf(raw);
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
  return { text: [askCopy.periodSpent(words, sp.back > 0 ? { spent: money(sp.spent), back: money(sp.back), net: sp.net >= 0 ? money(sp.net) : null, more: sp.net < 0 ? money(-sp.net) : null } : { total: money(sp.total) },
    bills > 0 ? money(bills) : null, everyday ? { what: CAT_NAME[everyday[0]] ?? everyday[0].toLowerCase(), amount: money(everyday[1]) } : null), notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
}

/** Today's total first, then what is left for today: the figures and rounding of the fixed replies (spent: money; left: moneyLeft). */
function todaySpent(state: UserState, snap: Snapshot): CodeReply {
  const { day: d, cap } = dayOf(state, snap);
  // (Review fix 2, finding 2: money back today for things bought before is said beside the total, so "£0 spent today" is never a puzzle.)
  const sp = spendingBetween(state, snap, snap.today, snap.today);
  const back = sp.back > 0 ? { spent: money([...sp.everydayByCat.values()].reduce((s, v) => s + v, 0)), back: money(sp.back) } : null;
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
  const { day: d, cap } = dayOf(state, snap);
  const spent = d.spentBeforeToday + d.spentToday;
  const days = d.daysLeftIncludingToday;
  if (d.remainingWeek < 0) return dayReply(askCopy.weekOver(money(-d.remainingWeek), money(spent), money(snap.plan.available), snap.plan.prorated), cap);
  // (The day's share as the week's status works it out, copy/replies.ts weekStatus.)
  const perDay = floorToPound(Math.floor(d.remainingWeek / Math.max(1, days)));
  return dayReply(askCopy.weekLeft(moneyLeft(d.remainingWeek), perDay > 0 ? money(perDay) : null, money(spent), money(snap.plan.available), snap.plan.prorated, days), cap);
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
  if (!askBare(raw) || !wholeMatch(raw, TODAY_LEFT_SHAPES) || rulesOwnQuestion(raw, 'spend_today')) return null;
  const { day: d, cap } = dayOf(state, snap);
  return dayReply(spendToday({ day: d }), cap);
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
  return { lock: 'income', text: askCopy.billsBeforePay(formatDayShort(pay.on), before.map((b) => `${b.what} ${billAmount(b.amount)}, ${formatDayShort(b.iso)}`),
    before.length > 1 ? money(before.reduce((s, b) => s + b.amount, 0)) : null, after.map((b) => `${b.what} ${billAmount(b.amount)} on ${formatDayShort(b.iso)}`)) };
}

const PAYDAY_SHAPES = shapes([
  `(?:and )?when (?:do|will|should) i (?:next )?(?:get paid|be paid|get my (?:pay|salary|wages))(?: next)?`,
  `(?:and )?when(?:'s| is) (?:my )?(?:next )?(?:payday|pay day|pay|salary|pay date)(?: due)?`,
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
  if (banksOf(state).length === 0) return { text: askCopy.NO_MONEY_IN_SEEN };
  const pay = nextPayOf(snap);
  if (!pay) return { lock: 'income', text: askCopy.NO_PAY_SEEN };
  return { lock: 'income', text: askCopy.payDay(formatDayShort(pay.on), diffDays(snap.today, pay.on), pay.label) };
}

const MONTH_WORDS = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const BILL_PERIOD = `(?:(?:in |for |during )?${MONTH_WORDS}|next week|next month|this month|the rest of (?:this|the) month)`;
const BILLS_IN_SHAPES = shapes([
  `(?:and )?what(?:'s| is| are)? (?:due|coming out|going out) ${BILL_PERIOD}`,
  `(?:and )?(?:what |any |which )?(?:bills?|direct debits?|payments?)(?: are| have i got| do i have| are there)?(?: due| coming out| going out| to pay)? ${BILL_PERIOD}`,
  `(?:and )?what (?:bills?|direct debits?) (?:come|go|comes|goes) out ${BILL_PERIOD}`,
  `(?:and )?(?:my )?bills for ${BILL_PERIOD}`,
  `(?:and )?(?:is there )?anything (?:due|coming out|going out) ${BILL_PERIOD}`,
]);

/** The days of "next week", "next month", "December" for bills: from today on, at most about three months ahead. Null when past or too far. */
function billRange(t: string, snap: Snapshot): { from: IsoDay; to: IsoDay; words: string } | null {
  const today = snap.today;
  const ms = monthStart(today);
  if (/\bnext week\b/.test(t)) { const s = addDays(snap.plan.weekStart, 7); return { from: s, to: addDays(s, 6), words: 'next week' }; }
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
  const range = billRange(wholeAsk(raw), snap);
  if (!range) return null;
  const due = billDatesUntil(snap, range.to).filter((b) => b.iso >= range.from);
  return { text: askCopy.billsIn(range.words, due.map((b) => `${b.what} ${billAmount(b.amount)}, ${formatDayShort(b.iso)}`), due.length > 1 ? money(due.reduce((s, b) => s + b.amount, 0)) : null) };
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
  const p = periodOf(raw);
  if (!p || ('key' in p && (p.key === 'typical' || p.key === 'before_pay'))) return null;
  if (banksOf(state).length === 0) return { text: askCopy.NO_MONEY_IN_SEEN };
  const range = periodRange(p, snap);
  if (!range) return null;
  const held = heldFrom(state, snap);
  const view = seen(range, held);
  if (!view) return { lock: 'income', text: askCopy.notHeld(formatDayMonth(held), range.words) };
  const inn = moneyInBetween(state, snap, view.from, range.to);
  const words = view.part ? `${range.words} (from ${formatDayMonth(view.from)})` : range.words;
  return { lock: 'income', text: [askCopy.moneyIn(money(inn), words), notesFor(state, snap, view).join(' ')].filter(Boolean).join('\n\n') };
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
 * "am I spending more than I earn", "why am I always broke": money in beside spending, a month at a time, by the engine. Money in is a
 * locked topic: in private mode the whole answer goes behind the link, as the money-in breakdown does (lock 'income').
 * Review fix 2 (finding 5): with no bank linked Stash cannot see money coming in, so it is left out, never said as "£0 in".
 */
export function inVsOutReply(raw: string, state: UserState, snap: Snapshot): CodeReply | null {
  if (!ask(raw) || !wholeMatch(raw, IN_VS_OUT_SHAPES)) return null;
  const seesIn = banksOf(state).length > 0;
  const ms = monthStart(snap.today);
  const held = heldFrom(state, snap);
  const rows: string[] = [];
  for (const back of [2, 1]) {
    const start = shiftMonths(ms, -back);
    const view = seen({ from: start, to: monthEnd(start) }, held);
    if (!view) continue;
    const sp = spendingBetween(state, snap, view.from, monthEnd(start));
    const inn = seesIn ? moneyInBetween(state, snap, view.from, monthEnd(start)) : 0;
    if (sp.total === 0 && inn === 0) continue;
    const label = `${MONTH_NAMES[Number(start.slice(5, 7)) - 1]}${view.part ? ` (from ${formatDayMonth(view.from)})` : ''}`;
    rows.push(seesIn ? askCopy.inOutRow(label, money(inn), money(sp.total), sp.total > inn) : askCopy.outRow(label, money(sp.total)));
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
  if (!seesIn) return { text: askCopy.outOnly(rows, bills > 0 ? money(bills) : null) };
  return { lock: 'income', text: askCopy.inVsOut(rows, pay ? formatDayShort(pay.on) : null, bills > 0 ? money(bills) : null) };
}

/**
 * The code answer for a question, if one fits (the order matters: one goal before the week, before payday before the bills list…).
 * Reads only. "is that bad?" is judged by code only when no model is asked (`withModel` false) or its answer was not usable.
 */
export function codeAnswer(raw: string, state: UserState, snap: Snapshot, now: Date, withModel: boolean): CodeReply | null {
  // (The pay day goes to the model when there is one: its answer shows their own note about pay too, router.ts noteLineFor.)
  return goalReply(raw, state, snap) ?? billsBeforePayReply(raw, state, snap) ?? (withModel ? null : payDayReply(raw, state, snap)) ?? billsInPeriodReply(raw, state, snap)
    ?? periodSpentReply(raw, state, snap) ?? weekLeftReply(raw, state, snap) ?? todayLeftReply(raw, state, snap)
    ?? kindPeriodReply(raw, state, snap) ?? breakdownReply(raw, state, snap) ?? moneyInReply(raw, state, snap) ?? inVsOutReply(raw, state, snap)
    ?? (withModel ? null : judgeReply(raw, state, snap, now));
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
  if (AFFORD.test(t)) return false;
  // (A kind counts when an amount is asked of it: "is it normal to want a takeaway tonight" is about today, which the week's status says.)
  if (kindsOf(raw).length > 0 && / (?:how much|what did i spend|what have i spent|spent|spend|spending) /.test(t)) return true;
  if (openGoals(state).some((g) => t.includes(` ${normaliseText(g.name)} `))) return true;
  if (banksOf(state).some((b) => b.institution && t.includes(` ${normaliseText(b.institution).split(' ')[0]} `))) return true;
  if (/ (?:pay|paid|payday|salary|wages?|income|earn|earned|came in|tesco|amazon|uber|netflix|at [a-z]+) /.test(t)) return true;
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

/** One or two things Stash can answer by code that are near what was asked, each as how to ask it. */
function nearAsks(raw: string, state: UserState, snap: Snapshot): { what: string; ask: string }[] {
  const out: { what: string; ask: string }[] = [];
  const p = periodOf(raw);
  const range = p && !('key' in p && (p.key === 'typical' || p.key === 'before_pay')) ? periodRange(p, snap) : null;
  const words = range ? range.words.replace(/ so far$/, '').replace(/ \([^)]*\)$/, '') : null;
  const kind = kindsOf(raw).find((k) => k.category !== 'Bills' && k.category !== 'Housing');
  const t = ` ${tidyAsk(raw)} `;
  const goal = openGoals(state).find((g) => t.includes(` ${normaliseText(g.name)} `)) ?? (/ goals? | sav(?:e|ed|ing) /.test(t) ? openGoals(state)[0] : undefined);
  const bank = banksOf(state).find((b) => b.institution && t.includes(` ${normaliseText(b.institution).split(' ')[0]} `));
  if (kind) { const said = FOOD_OUT.includes(kind.word) ? 'food' : CAT_NAME[kind.category] ?? kind.word; out.push({ what: `what went on ${said} ${words ?? 'this month'}`, ask: `how much on ${said} ${words ?? 'this month'}` }); }
  if (words) {
    out.push({ what: `how much you spent ${words}`, ask: `how much did I spend ${words}` });
    out.push({ what: `where it went ${words}`, ask: `where did my money go ${words}` });
  }
  if (goal) out.push({ what: `how close you are to ${goal.name}`, ask: `how close am I to ${goal.name}` });
  if (bank && balanceOn()) out.push({ what: `what's in ${bank.institution}`, ask: `how much is in ${bank.institution}` });
  if (/ (?:pay|paid|payday|salary|wages?|income|earn|earned|came in) /.test(t) && banksOf(state).length > 0) {
    out.push({ what: 'when your next pay lands', ask: 'when do I get paid' });
    out.push({ what: 'how much came in last month', ask: 'how much came in last month' });
  }
  if (/ bills? | due | direct debits? /.test(t)) out.push({ what: 'what bills are due next week', ask: 'bills next week' });
  if (out.length === 0) { out.push({ what: 'what you can spend today', ask: 'what can I spend today' }, { what: 'how your week is going', ask: 'how am I doing' }); }
  return out.slice(0, 2);
}

/**
 * The honest line for a question no code answer or fixed reply here covers: what Stash can't do, then one or two things near it that it
 * can. `withModel` false: the assistant model is down or not set (no model reads it). Never this week's status for another question.
 */
export function cantLine(raw: string, state: UserState, snap: Snapshot, withModel: boolean): string {
  return askCopy.cantWorkOut(nearAsks(raw, state, snap), withModel);
}

export const _test = { periodRange, bold, plural, lastFigureOf };

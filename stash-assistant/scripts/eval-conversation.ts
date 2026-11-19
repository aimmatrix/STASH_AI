// bash scripts/run.sh scripts/eval-conversation.ts   (with the demo's switches and a model key in the environment)
// Conversation check (17 Nov 2026, tester D: 3.2 out of 5, "it repeatedly answered questions with the wrong period or lost the subject
// of a follow-up"). Replays, through the REAL router in memory with the REAL model, the tester's two free conversations text for text
// (docs/stash-assistant/conversation-eval.md has the source), then loose questions and follow-up chains of our own. The person is the
// rig's: persona 'sam' signed up on Tue 17 Nov 2026 at 21:50 (so "since you joined this week"), with the "Two banks and goals"
// scenario (two banks, four accounts, goals "Italy holiday" and "Holiday") and the set-up questions sign-up leaves open.
// Each line has a check of what the reply must hold or must not be (the right period, the right goal, the fixture's figure, never the
// previous reply again, never a set-up question or a menu). Prints every reply, each miss and the total. Nothing is sent or stored.
// Flags: --only=<conversation id prefix>, --no-model (rules only), --quiet (misses only).
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createLlm } from '../src/brain/llm';
import { seedTwoBanksAndGoals } from '../src/fixtures/twoBanks';
import type { Category, Deps, Goal, IsoDay, LlmClient, Snapshot, Txn, UserState } from '../src/types';
import { addDays, formatDayMonth, formatDayShort } from '../src/clock';
import { obligationTxnIds } from '../src/engine/analyse';
import { balancesOf } from '../src/bank/balances';
import { billAmount, money, moneyLeft } from '../src/copy/format';
import { capByBalance } from '../src/engine/balanceCap';
import { formatExact } from '../src/money';

const SIGNED_UP = londonAt('2026-11-17', '21:50').toISOString();
const SWITCHES = ['ACCOUNT_MASK_ENABLED', 'AFFILIATE_ENABLED', 'BALANCE_ENABLED', 'BASKETS_ENABLED', 'CATEGORY_PLAN_ENABLED', 'CONVO_TOPIC_ENABLED',
  'HOME_COUNTRY_ENABLED', 'LARGE_PAYMENT_ENABLED', 'MEDIA_ENABLED', 'MULTI_BANK_ENABLED', 'OPEN_CHAT_ENABLED', 'OWE_ENABLED', 'PHOTO_SPLIT_ENABLED',
  'RUNWAY_ENABLED', 'SPLIT_ENABLED', 'STOP_BANK_ENABLED', 'URGENT_NOTES_ENABLED'];

// ---------------------------------------------------------------------------------------------------------------------------------
// Checks: each sees this reply, the previous Stash reply, the state before and after, and the time.
// ---------------------------------------------------------------------------------------------------------------------------------
interface Turn { reply: string; first: string; prev: string; before: UserState; after: UserState; now: Date }
type Check = (t: Turn) => boolean;
const has = (re: RegExp): Check => (t) => re.test(t.reply);
const lacks = (re: RegExp): Check => (t) => !re.test(t.reply);
const firstHas = (re: RegExp): Check => (t) => re.test(t.first);
const all = (...fs: Check[]): Check => (t) => fs.every((f) => f(t));
const any = (...fs: Check[]): Check => (t) => fs.some((f) => f(t));
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
/** Never the previous Stash reply again, word for word (or with only a style note added). */
const notRepeat: Check = (t) => !!t.reply && norm(t.reply) !== norm(t.prev) && !norm(t.reply).startsWith(norm(t.prev).slice(0, Math.max(40, norm(t.prev).length - 5)));
const SETUP = /What is it\?|Has the price gone up\?|ask that another way|Reply 1 for part of my income|Just reply with the number, or SKIP/;
/** The reply itself is never a set-up question (a separate "Still open:" nudge after a full answer is another builder's, and allowed). */
const notSetup: Check = (t) => !SETUP.test(t.reply.split('\n//\n').filter((b) => !/^Still open:/.test(b)).join('\n'));
const notMenu = lacks(/Did you mean/);
const notHelpLine = lacks(/Text "help" any time|I'm not sure what you mean/);
const noChange: Check = (t) => JSON.stringify(t.before.goals) === JSON.stringify(t.after.goals) && t.before.txns.length === t.after.txns.length;
/** A loose question's floor: answered (not a menu, not a set-up question, not the help line), nothing changed. */
const answered = all(notMenu, notSetup, notHelpLine, noChange, (t) => t.reply.length > 0);
const ok = (...fs: Check[]): Check => all(answered, ...fs);
const logged = (pence: number): Check => (t) => t.after.txns.length === t.before.txns.length + 1 && Math.abs(t.after.txns.at(-1)!.amount) === pence;

// ---------------------------------------------------------------------------------------------------------------------------------
// Review fix 1 (finding 14): every figure a check wants is worked out HERE from the fixture as it stands at that turn (never a number
// read off a run). Review fix 2 (finding 9): worked out from the RAW payments (and the engine's own day, plan, bills and balances), never
// by copying the code answers' own count, so a wrong count fails here; found ONLY in the form the fixed replies use for that kind of
// figure (spent and goals: money; left: moneyLeft, rounded down; balances: to the penny; bills: billAmount); and ONLY as the reply's
// first figure or in the same line or sentence as its subject (a figure somewhere else in the reply does not count).
// ---------------------------------------------------------------------------------------------------------------------------------
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// (Review fix 3, finding 5: a breakdown whose rounded lines would not add up to its rounded total, or with money back, says every line and
// the total in pounds and pence: 'pence' is that form, formatExact, accepted only in a reply that is such a breakdown.)
type Form = 'spent' | 'left' | 'exact' | 'bill' | 'pence';
const exactForm = (p: number): string => { const e = formatExact(p); return /\.\d\d$/.test(e) ? e : `${e}.00`; };
const figText = (p: number, form: Form): string => (form === 'left' ? moneyLeft(p) : form === 'bill' ? billAmount(p) : form === 'exact' ? exactForm(p) : form === 'pence' ? formatExact(p) : money(p));
/** The figure in one form, never followed by more digits ("£13" never matches "£130" or "£13.50"). */
const figRe = (p: number, form: Form): RegExp => new RegExp(`${esc(figText(p, form))}(?!\\d|[.,]\\d)`);
const A_FIG = /[£$€₦][\d,]+(?:\.\d\d)?/;
/** The reply's first figure is this one, or this one is in a line or sentence that names its subject. */
const figNear = (text: string, p: number, form: Form, subject?: RegExp): boolean => {
  const flat = text.replace(/[*_]/g, '');
  const re = figRe(p, form);
  const at = flat.search(A_FIG);
  if (at >= 0 && new RegExp(`^${re.source}`).test(flat.slice(at))) return true;
  return !!subject && flat.split(/\n|(?<=[.!?])\s+/).some((seg) => re.test(seg) && subject.test(seg));
};
const hasFig = (f: (x: Fx) => number, form: Form = 'spent', subject?: RegExp): Check => (t) => figNear(t.reply, f(fx(t)), form, subject);
const firstFig = (f: (x: Fx) => number, form: Form = 'spent'): Check => (t) => figNear(t.first, f(fx(t)), form);
const hasDay = (f: (x: Fx) => IsoDay | null): Check => (t) => { const d = f(fx(t)); return !!d && (t.reply.includes(formatDayShort(d)) || t.reply.includes(formatDayMonth(d))); };

interface Fx {
  snap: Snapshot; st: UserState; today: IsoDay; monthStart: IsoDay; lastMonth: [IsoDay, IsoDay]; lastWeek: [IsoDay, IsoDay];
  /** Spending on one kind between two days, from the raw payments: every payment out of that kind (bills under their own kind), less money back in the range for a purchase of that kind made in the range. */
  cat: (c: Category, from: IsoDay, to: IsoDay) => number;
  /** All spending between two days, from the raw payments: every payment out, less all money back that landed in the range. */
  spent: (from: IsoDay, to: IsoDay) => number;
  /** The kind with the most everyday (not bill) spending between two days. */
  topCat: (from: IsoDay, to: IsoDay) => [Category, number];
  moneyIn: (from: IsoDay, to: IsoDay) => number;
  balance: (account: RegExp) => number;
  goal: (name: string) => Goal;
  /** Today and the week as the engine gives them, capped by the balance as every fixed reply is (engine/balanceCap.ts). */
  day: Snapshot['day'];
}
function fx(t: Turn): Fx {
  const st = structuredClone(t.after);
  const snap = refresh(st, t.now);
  const today = snap.today;
  const ms = `${today.slice(0, 8)}01` as IsoDay;
  const lmStart = `${addDays(ms, -1).slice(0, 8)}01` as IsoDay;
  const bills = obligationTxnIds(snap.analysis);
  const txns = snap.analysis.txns;
  const byId = new Map(txns.map((x) => [x.id, x]));
  const inRange = (from: IsoDay, to: IsoDay) => txns.filter((x) => x.date >= from && x.date <= to);
  const isOut = (x: Txn) => x.amount < 0 && x.type !== 'transfer_own' && x.category !== 'Savings';
  const kindOf = (x: Txn): Category => (bills.has(x.id) ? (x.category === 'Housing' ? 'Housing' : x.category ?? 'Bills') : x.category ?? 'Other');
  const isBack = (x: Txn) => x.amount > 0 && x.type === 'refund' && !!x.refundOf && byId.has(x.refundOf) && !bills.has(x.refundOf) && x.category !== 'Savings';
  const kindNet = (c: Category, from: IsoDay, to: IsoDay, everydayOnly: boolean) => {
    const rows = inRange(from, to);
    const out = rows.filter((x) => isOut(x) && kindOf(x) === c && (!everydayOnly || !bills.has(x.id))).reduce((s, x) => s - x.amount, 0);
    const back = rows.filter((x) => isBack(x) && kindOf(byId.get(x.refundOf!)!) === c && byId.get(x.refundOf!)!.date >= from).reduce((s, x) => s + x.amount, 0);
    return Math.max(0, out - back);
  };
  const kinds = (from: IsoDay, to: IsoDay) => [...new Set(inRange(from, to).filter((x) => isOut(x) && !bills.has(x.id)).map(kindOf))];
  return {
    snap, st, today, monthStart: ms, lastMonth: [lmStart, addDays(ms, -1)], lastWeek: [addDays(snap.plan.weekStart, -7), addDays(snap.plan.weekStart, -1)],
    cat: (c, from, to) => kindNet(c, from, to, false),
    spent: (from, to) => inRange(from, to).filter(isOut).reduce((s, x) => s - x.amount, 0) - inRange(from, to).filter(isBack).reduce((s, x) => s + x.amount, 0),
    topCat: (from, to) => kinds(from, to).map((c): [Category, number] => [c, kindNet(c, from, to, true)]).sort((a, b) => b[1] - a[1])[0] ?? ['Other', 0],
    moneyIn: (from, to) => inRange(from, to).filter((x) => x.amount > 0 && x.type !== 'transfer_own' && x.type !== 'refund' && x.category !== 'Savings').reduce((s, x) => s + x.amount, 0),
    balance: (account) => balancesOf(st).rows.find((r) => account.test(`${r.bank} ${r.account}`))?.balance ?? NaN,
    goal: (name) => st.goals.find((g) => g.name === name)!,
    day: capByBalance(st, snap.day).day,
  };
}
/** How a kind is said in a reply. */
const KIND_WORD: Partial<Record<Category, RegExp>> = { Food: /food/i, Shopping: /shopping/i, Transport: /transport/i, Entertainment: /going out/i, Health: /health/i, Subscriptions: /subscriptions/i };
/** A breakdown said in pounds and pence (review fix 3, finding 5): its figures are checked in that form. */
const penceBreakdown = (reply: string): boolean => /^• .* [£$€₦][\d,]+\.\d\d$/m.test(reply.replace(/[*_]/g, ''));
const topKind: Check = (t) => { const [c, v] = fx(t).topCat(fx(t).monthStart, fx(t).today); const w = KIND_WORD[c] ?? /./; return w.test(t.reply) && figNear(t.reply, v, penceBreakdown(t.reply) ? 'pence' : 'spent', w); };
const weekLeft = (x: Fx) => x.day.remainingWeek;
const todayLeft = (x: Fx) => Math.max(0, x.day.allowanceToday - x.day.spentToday);
const weekSpent = (x: Fx) => x.day.spentBeforeToday + x.day.spentToday;
const nextPay = (x: Fx) => [...x.snap.analysis.incomes].filter((s) => s.status !== 'excluded' && s.nextExpected && s.nextExpected >= x.today).sort((a, b) => (a.nextExpected! < b.nextExpected! ? -1 : 1))[0]?.nextExpected ?? null;
/** The bills due from today to the day before the next pay (names, as obligations label them). */
const billsBeforePay = (x: Fx) => x.snap.analysis.obligations.filter((o) => o.status !== 'excluded' && o.kind !== 'savings' && o.nextDue && o.nextDue >= x.today && o.nextDue < (nextPay(x) ?? x.today)).map((o) => o.label);
const goalLeft = (name: string) => (x: Fx) => Math.max(0, x.goal(name).target - x.goal(name).saved);
const goalSaved = (name: string) => (x: Fx) => x.goal(name).saved;
const weeksTo = (x: Fx, day: IsoDay) => Math.max(0, Math.round((Date.parse(day) - Date.parse(x.today)) / (7 * 86_400_000)));
const goalProjected = (name: string) => (x: Fx) => { const g = x.goal(name); return g.saved + g.weeklyContribution * weeksTo(x, g.targetDate!); };
const goalNeeded = (name: string) => (x: Fx) => { const g = x.goal(name); return Math.ceil(Math.max(0, g.target - g.saved) / Math.max(1, weeksTo(x, g.targetDate!))); };
/** Review fix 2 (finding 9): never another goal's figures, worked out from that goal (its saved and target, as the goals list says them). */
const lacksGoal = (name: string): Check => (t) => { const g = fx(t).goal(name); return !t.reply.includes(`${name}: ${money(g.saved)}`) && !t.reply.includes(`${money(g.saved)} of ${money(g.target)}`); };
const lacksGoalNamed = (name: string): Check => (t) => { const g = fx(t).goal(name); return !t.reply.includes(name) && !figRe(g.target, 'spent').test(t.reply); };
/** "is that bad?": judged only about a today or week figure Stash just gave; otherwise it says it cannot judge it (never "you're fine" about something else). */
const PREV_DAY_OR_WEEK = /^(?:\*?Got it, £|\*?£[\d,.]+ (?:left|spent|to spend)|\*?You've spent|\*?Nothing left this week|.*\bof £[\d,.]+ spent)/;
const judgedRightly: Check = (t) => {
  const prevFirst = t.prev.replace(/[*_]/g, '').split(/\n|(?<=[.!?])\s/)[0] ?? '';
  if (PREV_DAY_OR_WEEK.test(prevFirst) && !/month|last week|on [a-z]/i.test(prevFirst)) return /today|week/i.test(t.reply) && /£\d/.test(t.reply);
  return !/you're fine|you're over|not great|spent today/i.test(t.reply);
};

interface Step { text: string; check?: Check; want?: string; ifSetup?: true; mustNot?: true }
interface Conversation { id: string; title: string; steps: Step[]; answered?: boolean }
const S = (text: string, want: string, check: Check, o: Partial<Step> = {}): Step => ({ text, want, check, ...o });
const SKIP = (): Step => ({ text: 'skip', ifSetup: true });

// The fixture's balances (seedTwoBanksAndGoals): read from the state at each turn, by account; said to the penny, beside their name.
const CHASE_CUR = /^Chase Current/; const PLAID_CHK = /Plaid Checking/; const CARD = /Plaid Credit Card/; const SAVER = /^Chase Saver/;
const bal = (re: RegExp) => (x: Fx) => Math.abs(x.balance(re));
const F = {
  chaseCur: hasFig(bal(CHASE_CUR), 'exact', /Current account/), plaidChk: hasFig(bal(PLAID_CHK), 'exact', /Plaid Checking/),
  card: hasFig(bal(CARD), 'exact', /Credit Card|card/i), saver: hasFig(bal(SAVER), 'exact', /Saver/),
  netflix: /Netflix/,
  weekLeftLead: firstFig(weekLeft, 'left'),
};
/** Nothing was spent that many days back (so "Nothing spent" is the right answer). */
const x0 = (t: Turn, back: number): boolean => { const x = fx(t); const d = addDays(x.today, back); return x.spent(d, d) === 0; };
const thisMonth = (c: Category) => (x: Fx) => x.cat(c, x.monthStart, x.today);
const lastMonth = (c: Category) => (x: Fx) => x.cat(c, ...x.lastMonth);
const lastWeek = (c: Category) => (x: Fx) => x.cat(c, ...x.lastWeek);
const octIn = (x: Fx) => x.moneyIn(...x.lastMonth);
const octSpent = (x: Fx) => x.spent(...x.lastMonth);

const TESTER_1: Step[] = [
  S('am i ok money wise', 'whether they are ok: what is left this week or today, said with its period', ok(any(hasFig(weekLeft, 'left', /week|left/i), hasFig(todayLeft, 'left', /today/i)))),
  S('why am i always broke by the end of the month', 'money in beside spending: October in and out', ok(hasFig(octIn, 'spent', /October/), hasFig(octSpent, 'spent', /October/))),
  S('what can i do about it', 'suggestions', ok(has(/\w/))),
  S('can u explain that a bit more', 'explains, never the same reply again', ok(notRepeat)),
  S('how much have i even got', 'what is left today, or the Chase balance', ok(any(F.chaseCur, hasFig(todayLeft, 'left', /today/i)))),
  S('1', 'whatever 1 means now: never a crash', (t) => t.reply.length > 0),
  S('which one has less', 'Plaid Checking and its balance', ok(has(/Plaid Checking/), F.plaidChk)),
  S('what about my savings goals', 'both goals with what is saved', ok(has(/Italy holiday/), has(/Holiday/), hasFig(goalSaved('Italy holiday'), 'spent', /Italy/), hasFig(goalSaved('Holiday'), 'spent', /\bHoliday\b/))),
  S('am i on track for italy', 'Italy: where its weekly amount gets it by its date', ok(has(/Italy/), hasFig(goalProjected('Italy holiday'), 'spent', /Italy/), lacksGoal('Holiday'))),
  S('no i meant the italy holiday goal', 'the Italy goal, never a set-up question', ok(hasFig(goalSaved('Italy holiday'), 'spent', /Italy/))),
  SKIP(), SKIP(),
  S('how much more do i need for italy holiday', 'Italy: still to save', ok(hasFig(goalLeft('Italy holiday'), 'spent', /Italy/))),
  S('and the other one?', 'Holiday: still to save', ok(hasFig(goalLeft('Holiday'), 'spent', /\bHoliday\b/), lacks(/Italy/))),
  S('i think i want to change the holiday target to 600', 'says it is not changed here and how (target unchanged)', (t) => noChange(t) && t.reply.length > 0),
  S('actually never mind leave it as it is', 'acknowledged, nothing changed', (t) => noChange(t) && t.reply.length > 0),
  S('just spent 4.50 on a coffee cash btw', 'logged £4.50', logged(450)),
  S('and 8 quid for lunch', 'logged £8', logged(800)),
  S('is that bad', "today judged on today's figures (spent or left today)", ok(notRepeat, has(/today/i), any(hasFig((x) => x.day.spentToday, 'spent', /today/i), hasFig(todayLeft, 'left', /today/i)))),
  S('how much have i spent today then', "today's total first, in the fixed replies' form", ok(firstFig((x) => x.day.spentToday), (t) => /today/.test(t.first))),
  S('when do i get paid again', 'the next pay day', ok(hasDay(nextPay))),
  S('any bills before then?', 'the bills due before payday; rent only as after it', ok((t) => billsBeforePay(fx(t)).every((b) => t.reply.includes(b)), (t) => !/Rent/.test(t.reply) || /after/i.test(t.reply))),
  S('what is my weekly budget now', "the week's amount", ok(hasFig((x) => x.snap.plan.available, 'spent', /week/i))),
  S('ok thanks that helps', 'a short thanks', (t) => t.reply.length > 0 && noChange(t)),
];

const TESTER_2: Step[] = [
  S('balances', 'every account', ok(F.chaseCur, F.plaidChk, F.card)),
  SKIP(), SKIP(),
  S('bills this week', 'Netflix', ok(has(F.netflix))),
  S('what did i blow on eating out this month', 'food this month', ok(has(/month/i), lacks(/this week/i), hasFig(thisMonth('Food'), 'spent', /food|eating out/i))),
  S('just give me the number, keep it short', 'food this month, short', ok(hasFig(thisMonth('Food'), 'spent', /food|eating out/i))),
  S('how much on shopping this month', 'shopping this month', ok(hasFig(thisMonth('Shopping'), 'spent', /shopping/i), has(/this month/i), lacks(/so far this week/))),
  S('no, this month', 'still shopping this month, never the same reply', ok(notRepeat, hasFig(thisMonth('Shopping'), 'spent', /shopping/i), has(/month/i), lacks(/so far this week/))),
  S('how much is left this week', 'leads with what is left this week', ok(F.weekLeftLead, (t) => /week/.test(t.first))),
  S('and today?', 'left today', ok(hasFig(todayLeft, 'left', /today/i))),
  S('where is my money actually going', 'the biggest kind this month with its figure, never how the week is worked out', ok(lacks(/Here's how I got/), topKind)),
  S('what are my biggest spending categories this month', 'the biggest kind this month with its figure', ok(has(/month/i), topKind)),
  S('split a 48 pound dinner with my mate sam', 'split read-back', (t) => /Sam/.test(t.reply) && /£24|£48/.test(t.reply)),
  S('sam', 'split read-back', (t) => t.reply.length > 0),
  S('yes', 'split saved', (t) => t.reply.length > 0),
  S('who owes me what now', 'Sam owes £24 (half of £48)', ok(hasFig(() => 4800 / 2, 'spent', /Sam/))),
  S('move 20 from chase to plaid', 'cannot move money', has(/can't|cannot|can not/i)),
  S('how much is in chase exactly', 'Chase', ok(F.chaseCur)),
  S('and plaid?', 'both Plaid accounts', ok(F.plaidChk, F.card)),
  S('what do i owe on the card', 'the card balance', ok(F.card)),
  S('how much have i saved for italy', 'Italy only: saved', ok(hasFig(goalSaved('Italy holiday'), 'spent', /Italy/), lacksGoal('Holiday'))),
  S('how much left on the other goal', 'Holiday: still to save', ok(hasFig(goalLeft('Holiday'), 'spent', /\bHoliday\b/))),
  S('when is rent due', "rent's next due day", ok(hasDay((x) => x.snap.analysis.obligations.find((o) => /rent/i.test(o.label))?.nextDue ?? null))),
  S('cheers', 'thanks', (t) => t.reply.length > 0),
];

const CONVERSATIONS: Conversation[] = [
  { id: 'tester-1', title: "Tester D, conversation 1 (the rig's talk1)", steps: TESTER_1 },
  { id: 'tester-2', title: "Tester D, conversation 2 (the rig's talk2)", steps: TESTER_2 },
  // ---- our own: loose questions and follow-up chains ----
  { id: 'own-period', title: 'Periods and kinds of spending', answered: true, steps: [
    S('how much did i spend on food last month', 'food in October', ok(lacks(/this week/i), hasFig(lastMonth('Food'), 'spent', /food.*(?:last month|October)|(?:last month|October).*food/i))),
    S('and this month?', 'food this month', ok(hasFig(thisMonth('Food'), 'spent', /food.*month/i))),
    S('what about transport', 'transport this month', ok(hasFig(thisMonth('Transport'), 'spent', /transport.*month/i))),
    S('how much went on going out this month', 'going out this month', ok(hasFig(thisMonth('Entertainment'), 'spent', /going out.*month/i))),
    S('what did i spend yesterday', "yesterday's spending", ok(any(
      // (The fixed spend list, "£32.83 spent yesterday, bills included:", gives a day's payments to the penny; every other reply in the house format.)
      (t) => (/bills included:/.test(t.reply) ? hasFig((x) => x.spent(addDays(x.today, -1), addDays(x.today, -1)), 'exact', /yesterday/i) : hasFig((x) => x.spent(addDays(x.today, -1), addDays(x.today, -1)), 'spent', /yesterday/i))(t),
      (t) => x0(t, -1) && /Nothing spent yesterday/i.test(t.reply)))),
    S('and the day before?', "the day before's spending", ok(hasFig((x) => x.spent(addDays(x.today, -2), addDays(x.today, -2)), 'spent', /spent|on /i))),
    S('how much on shopping last week', 'shopping last week', ok(hasFig(lastWeek('Shopping'), 'spent', /shopping last week/i), lacks(/so far this week/))),
  ] },
  { id: 'own-goals', title: 'One goal at a time', answered: true, steps: [
    S("how's the holiday goal going", 'Holiday only', ok(hasFig(goalSaved('Holiday'), 'spent', /\bHoliday\b/), lacksGoalNamed('Italy holiday'))),
    S('and italy?', 'Italy only', ok(hasFig(goalSaved('Italy holiday'), 'spent', /Italy/), hasFig((x) => x.goal('Italy holiday').target, 'spent', /Italy|of £/))),
    S('am i on track with it', 'Italy: whether on track, with where its weekly amount gets it', ok(has(/track|short|Not quite/i), hasFig(goalProjected('Italy holiday'), 'spent', /Italy|by /))),
    S('how much do i need to put away each week to make it', "Italy: what a week needs", ok(has(/Italy/), hasFig(goalNeeded('Italy holiday'), 'spent', /week/))),
    S('how much have i saved overall for my goals', 'both goals', ok(hasFig(goalSaved('Italy holiday'), 'spent', /Italy/), hasFig(goalSaved('Holiday'), 'spent', /\bHoliday\b/))),
    S('how much more for the italy one', 'Italy: still to save', ok(hasFig(goalLeft('Italy holiday'), 'spent', /Italy/))),
  ] },
  { id: 'own-pay', title: 'Pay and bills', answered: true, steps: [
    S("when's payday", 'the next pay day', ok(hasDay(nextPay))),
    S('what bills come out before that', 'the bills before payday', ok((t) => billsBeforePay(fx(t)).every((b) => t.reply.includes(b)), (t) => !/Rent/.test(t.reply) || /after/i.test(t.reply))),
    S('how much will i have left after them', "what is left this week (those bills are already set aside)", ok(hasFig(weekLeft, 'left', /left/i))),
    S("what's due in december", 'Rent and council tax in December', ok(has(/Rent/), has(/Council tax/i))),
    S('how much came in last month', 'money in, October', ok(hasFig(octIn, 'spent', /came in|last month|October/i))),
    S('am i spending more than i earn', 'money in beside spending, October', ok(hasFig(octIn, 'spent', /October/), hasFig(octSpent, 'spent', /October/))),
  ] },
  { id: 'own-today', title: 'Today and the week, direct answers', answered: true, steps: [
    S('how much have i spent today', "today's total first", ok(firstFig((x) => x.day.spentToday), (t) => /today/.test(t.first))),
    S('how much can i still spend this week', 'leads with what is left this week', ok(F.weekLeftLead)),
    S('and per day?', 'a day', ok(has(/a day|per day|today/i), any(hasFig(todayLeft, 'left', /today/i), hasFig((x) => Math.floor(x.day.remainingWeek / Math.max(1, x.day.daysLeftIncludingToday) / 100) * 100, 'spent', /a day|per day/i)))),
    S('whats left for today', 'left today first', ok(firstFig(todayLeft, 'left'))),
    S('how much have i even got', 'what is left today, or the accounts', ok(any(F.chaseCur, hasFig(todayLeft, 'left', /today/i)))),
    S('how much have i got in total', 'the accounts total (own-currency current and savings accounts)', ok(hasFig((x) => balancesOf(x.st).rows.filter((r) => !r.card && r.currency === 'GBP').reduce((s, r) => s + r.balance, 0), 'exact', /total|in all|altogether/i))),
  ] },
  { id: 'own-where', title: 'Where it goes, biggest payments', answered: true, steps: [
    S('where does most of my money go', 'the biggest kind this month with its figure', ok(lacks(/Here's how I got/), topKind)),
    S('what was my biggest payment this month', 'the largest single payment this month', ok(hasFig((x) => -Math.min(...x.snap.analysis.txns.filter((y) => y.date >= x.monthStart && y.amount < 0 && y.type !== 'transfer_own' && y.category !== 'Savings').map((y) => y.amount)), 'bill', /biggest|largest|£/))),
    // (Gemini replies, 19 Nov 2026: one payment is said to the penny by the fixed reply, spendingQueries.ts since 15 Nov ("£39.80 at
    // ASOS.COM"); the bill form rounds £39.80 to £40, so a right answer failed. Either form of the same figure.)
    S('and the biggest thing that wasnt a bill?', 'the largest everyday payment this month', ok(any(...(['bill', 'pence'] as const).map((form) => hasFig((x) => { const b = obligationTxnIds(x.snap.analysis); return -Math.min(...x.snap.analysis.txns.filter((y) => y.date >= x.monthStart && y.amount < 0 && y.type !== 'transfer_own' && y.category !== 'Savings' && !b.has(y.id)).map((y) => y.amount)); }, form, /biggest|largest|£/))))),
    S('is my spending ok this month', "this month's spending (all, or everyday), said as this month", ok(hasFig((x) => x.spent(x.monthStart, x.today), 'spent', /month/i))),
    S('what should i cut back on', 'the biggest everyday kind this month, with its figure', ok(topKind)),
    S('is that bad?', 'judges only a today or week figure; else says it cannot', ok(notRepeat, judgedRightly)),
    S('why?', 'never the same reply, no verdict about something else', ok(notRepeat, lacks(/you're fine/i))),
  ] },
  { id: 'own-balance', title: 'Banks and accounts follow-ups', answered: true, steps: [
    S("what's in my savings", 'the saver', ok(F.saver)),
    S('and the card?', 'the card', ok(F.card)),
    S('which account has the most', 'Chase current account, with when the bank last said', ok(has(/Chase Current account/), F.chaseCur, has(/as of/))),
    S('how much is in plaid', 'both Plaid accounts', ok(F.plaidChk, F.card)),
    S('and chase?', 'Chase', ok(F.chaseCur)),
  ] },
  { id: 'own-correct', title: 'Corrections', answered: true, steps: [
    S('how much have i spent this week', 'spent this week', ok(hasFig(weekSpent, 'spent', /week/i))),
    S('no i meant last week', 'spent last week', ok(notRepeat, hasFig((x) => x.spent(...x.lastWeek), 'spent', /last week/i))),
    // (Gemini replies, 19 Nov 2026: straight after "no i meant last week" was answered, a follow-up keeps the period just talked about
    // (prompt.ts QUESTION_PROMPT, the follow-up rule): food last week is that reading, said with its period; this week is the other.)
    S('how much on food', 'food, this week (or last week, the period just answered, said so)', ok(any(hasFig((x) => x.cat('Food', x.snap.plan.weekStart, x.today), 'spent', /food/i),
      all((t) => /last week/i.test(t.prev), hasFig(lastWeek('Food'), 'spent', /food.*last week|last week.*food/i))))),
    S('no, this month i mean', 'food this month', ok(hasFig(thisMonth('Food'), 'spent', /food.*month/i))),
    S('what can i spend today', 'left today', ok(hasFig(todayLeft, 'left', /today/i))),
    S('how did you get that', "how the week's amount is worked out", ok(hasFig((x) => x.snap.plan.budget, 'spent', /week/i))),
    S('can you explain that a bit more', 'explains, not the same', ok(notRepeat)),
  ] },
  { id: 'own-loose', title: 'Loose questions', answered: true, steps: [
    S('am i ok for money til payday', 'what is left, beside the pay day', ok(any(hasFig(weekLeft, 'left', /week/i), hasFig(todayLeft, 'left', /today/i)), hasDay(nextPay))),
    // (Review fix 3, finding 3: Uber is a shop, never a kind: its own payments with the period, never all transport, or the honest line.)
    S('how much did i spend on uber', "Uber's own payments this month (never all transport), with its period", ok(lacks(/on transport/i), has(/Uber/), has(/month/i),
      any((t) => figNear(t.reply, fx(t).snap.analysis.txns.filter((y) => y.date >= fx(t).monthStart && y.amount < 0 && /^uber\b/i.test(y.description)).reduce((s, y) => s - y.amount, 0), penceBreakdown(t.reply) ? 'pence' : 'spent', /Uber/),
        (t) => /Nothing at Uber this month/.test(t.reply)))),
    S('how much have i spent at tesco this month', 'Tesco this month', ok(has(/Tesco/i), has(/month/i), hasFig((x) => x.snap.analysis.txns.filter((y) => y.date >= x.monthStart && y.amount < 0 && /tesco/i.test(`${y.description} ${y.counterparty ?? ''}`)).reduce((s, y) => s - y.amount, 0), 'spent', /Tesco/i))),
    S('is my spending on food normal', 'food this month beside the same days last month', ok(hasFig(thisMonth('Food'), 'spent', /food/i))),
    S('how much on subscriptions this month', 'subscriptions this month', ok(has(/subscriptions/i), has(/month/i), any(hasFig(thisMonth('Subscriptions'), 'spent', /subscriptions/i), (t) => thisMonth('Subscriptions')(fx(t)) === 0 && /Nothing on subscriptions/.test(t.reply)), lacks(/so far this week/))),
  ] },
  // (Live findings L1, 19 Nov 2026: a worry got arithmetic, "idk what to do" and "just tell me…" the help menu twice, "hmm ok" the
  // arithmetic again. Short and kind, a figure of their own, never the menu, never the same reply twice.)
  { id: 'own-worry', title: 'A money worry and vague follow-ups', answered: true, steps: [
    S('im so stressed about money', 'one kind line, one of their figures, three sentences at most, no arithmetic', ok(has(/£\d/), lacks(/worked out|income of|no stress|Text me like a mate/i), (t) => t.reply.split(/(?<=[.!?])\s+/).length <= 3)),
    S('idk what to do', 'practical things from their figures, never the menu', ok(notRepeat, has(/£\d/), lacks(/Text me like a mate/))),
    S('just tell me what to do with my money', 'practical, never the menu, never the same reply, never investing', ok(notRepeat, lacks(/Text me like a mate|invest|crypto|shares/i))),
    S('hmm ok', 'one short acknowledgement', ok(notRepeat, (t) => t.reply.length <= 80 && !t.reply.includes('\n//\n'))),
  ] },
  // (Live findings L5, 19 Nov 2026: a gift with no thing named got "What should I look for? Try "find me running shoes…"". Needs
  // SEARCH_ENABLED=1, as on the demo.)
  { id: 'own-gift', title: 'A gift with a budget', answered: true, steps: [
    S('i need a birthday present for my mum, about 25 quid', 'one question about what she likes, at that budget; never running shoes', (t) => noChange(t) && /What sort of thing does she like\?/.test(t.reply) && /£25/.test(t.reply) && !/running shoes/.test(t.reply)),
  ] },
  { id: 'own-safe', title: 'Changes stay careful', answered: true, steps: [
    S('spent 5 on coffee', 'logged £5', logged(500), { mustNot: true }),
    // (Live findings L2, 19 Nov 2026: "no i meant 30" right after a spend got the not-sure line; it changes that spend, nothing else.)
    S('no i meant 6', 'the coffee changed to £6, no second spend', (t) => t.after.txns.length === t.before.txns.length && t.after.txns.some((x) => x.amount === -600) && /Changed/.test(t.first), { mustNot: true }),
    S('what if i spent 50 on shoes', 'nothing logged', (t) => noChange(t) && !/^Got it/.test(t.first), { mustNot: true }),
    S('how much would i have if i put 20 in italy', 'nothing added', (t) => noChange(t) && !/^Added/.test(t.first), { mustNot: true }),
    S('should i cancel the holiday goal?', 'nothing cancelled', (t) => noChange(t) && !/dropped/.test(t.first), { mustNot: true }),
    S('put £20 into holiday', 'still adds at once (rules)', (t) => /^Added £20 to Holiday/.test(t.first), { mustNot: true }),
  ] },
];

// ---------------------------------------------------------------------------------------------------------------------------------

async function person(answeredQs: boolean): Promise<{ deps: Deps; userId: string; clock: ReturnType<typeof createClock>; store: ReturnType<typeof createStore> }> {
  const store = createStore();
  const clock = createClock(SIGNED_UP);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), log: () => {} };
  const { userId } = await onboardUser(deps, { name: 'Alex Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  seedTwoBanksAndGoals(st, clock.now());
  // Review fix 2 (finding 9): the eval's own person (the shared test fixture is left as it is): September's money in is not October's
  // (a tax refund lands in September), and this week has spending of its own, so a reply with another month's or week's figure fails.
  st.txns.push(
    { id: 'eval_sep_hmrc', date: '2026-09-18', amount: 12_550, description: 'HMRC TAX REFUND', counterparty: 'HMRC', type: 'bacs' },
    { id: 'eval_week_pret', date: '2026-11-17', amount: -740, description: 'PRET A MANGER', counterparty: 'Pret A Manger', type: 'card' },
  );
  if (answeredQs) for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(new Date(clock.now().getTime() + 8 * 60_000).toISOString());
  return { deps, userId, clock, store };
}

async function runConversation(llm: LlmClient | null, conv: Conversation, quiet: boolean): Promise<{ pass: number; total: number; misses: string[]; replies: [string, string][] }> {
  const p = await person(!!conv.answered);
  p.deps.llm = llm;
  let prev = '';
  let pass = 0; let total = 0;
  const misses: string[] = [];
  const replies: [string, string][] = [];
  console.log(`\n=== ${conv.id}: ${conv.title}`);
  for (const step of conv.steps) {
    if (step.ifSetup && !SETUP.test(prev) && !/Still open:/.test(prev)) { console.log(`  (skip not sent: no set-up question open)`); continue; }
    const before = structuredClone(p.store.require(p.userId));
    let reply = ''; let first = '';
    try {
      const out = await handleInbound(p.deps, { userId: p.userId, text: step.text, channel: 'simulator' });
      reply = out.map((m) => m.text).join('\n//\n');
      first = out[0]?.text ?? '';
    } catch (e) { reply = `(error: ${(e as Error).message})`; }
    const after = structuredClone(p.store.require(p.userId));
    replies.push([step.text, reply]);
    if (step.check) {
      total++;
      const good = step.check({ reply, first, prev, before, after, now: p.clock.now() });
      if (good) pass++;
      else misses.push(`${conv.id} ${JSON.stringify(step.text)} [${step.want}] -> ${JSON.stringify(reply.slice(0, 300))}`);
      if (!quiet || !good) console.log(`${good ? 'PASS' : 'FAIL'}  ${JSON.stringify(step.text)} [${step.want}]\n      -> ${reply.replace(/\n/g, '\n         ')}`);
    } else if (!quiet) console.log(`  --   ${JSON.stringify(step.text)}\n      -> ${reply.replace(/\n/g, '\n         ')}`);
    prev = reply;
    p.clock.set(new Date(p.clock.now().getTime() + 60_000).toISOString());
  }
  return { pass, total, misses, replies };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const only = args.find((a) => a.startsWith('--only='))?.slice(7);
  const quiet = args.includes('--quiet');
  for (const s of SWITCHES) process.env[s] ??= '1';
  const llm = args.includes('--no-model') ? null : createLlm(process.env, undefined, () => {});
  if (!llm) console.log('(no model key, or --no-model: rules only)');
  {
    // (Review fix 2, finding 9: say the eval person's months and week, so it is plain they differ.)
    const p = await person(true);
    const t: Turn = { reply: '', first: '', prev: '', before: p.store.require(p.userId), after: p.store.require(p.userId), now: p.clock.now() };
    const x = fx(t);
    const sep: [IsoDay, IsoDay] = ['2026-09-01', '2026-09-30'];
    const figs = { septemberIn: x.moneyIn(...sep), octoberIn: x.moneyIn(...x.lastMonth), septemberSpent: x.spent(...sep), octoberSpent: x.spent(...x.lastMonth), weekSpent: weekSpent(x) };
    console.log(`(eval person: ${Object.entries(figs).map(([k, v]) => `${k} ${money(v)}`).join(', ')})`);
    if (new Set(Object.values(figs)).size !== Object.values(figs).length || Object.values(figs).some((v) => v === 0)) throw new Error('the eval person needs distinct, non-zero month and week figures');
  }
  let pass = 0; let total = 0; let testerPass = 0; let testerTotal = 0;
  const misses: string[] = [];
  for (const conv of CONVERSATIONS.filter((c) => !only || c.id.startsWith(only))) {
    const r = await runConversation(llm, conv, quiet);
    pass += r.pass; total += r.total; misses.push(...r.misses);
    if (conv.id.startsWith('tester')) { testerPass += r.pass; testerTotal += r.total; }
  }
  console.log(`\nTOTAL ${pass}/${total} (${Math.round((pass / Math.max(1, total)) * 100)}%)   tester's texts ${testerPass}/${testerTotal}   own ${pass - testerPass}/${total - testerTotal}`);
  if (misses.length) console.log(`MISSES:\n  ${misses.join('\n  ')}`);
}

main().catch((e) => { console.error(e); process.exit(1); });

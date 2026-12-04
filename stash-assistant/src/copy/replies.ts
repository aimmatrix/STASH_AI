// Short replies to things people text (kind 'reply' unless noted). Pure functions.
// Every figure comes from the engine objects passed in.
import type { DayState, Goal, IncomeStream, IsoDay, Obligation, Pence, Question, WeekPlan } from '../types';
import { floorToPound, formatExact } from '../money';
import { formatDayMonth } from '../clock';
import { HELP_LINE as NOTIFY_HELP_LINE } from './notify';
import { helpLine as goalHelpLine } from './goalPlan';
import { bold, billAmount, day, displayName, dueWhen, exampleAmount, exampleMoney, listBlock, money, moneyLeft, optionLines, paragraphs, singleQuestionMark } from './format';

const NEXT_WEEK = 'Next week starts fresh on Monday.';

/**
 * Hardening C2 (MON-10): a £0 week with nothing spent is explained, never "you've used all of this week's amount". Production readiness
 * (R4-4): the today and afford lines say it too, as weekStatus does.
 */
export function zeroWeek(): string {
  return `Your week is ${money(0)} for now: your bills come to more than I can see coming in. Text "why" to see how I worked it out.`;
}

/**
 * The one-line "what you can spend today" used by spendToday, dailyReminder and resumed. `capped`: the figures were lowered to the money
 * in their current accounts (engine/balanceCap.ts), whose own line explains a £0.
 */
export function todayLine(d: DayState, o: { capped?: boolean } = {}): string {
  if (d.overWeek) {
    return `You're ${bold(`${money(-d.remainingWeek)} past this week's amount`)}. ${NEXT_WEEK}`;
  }
  if (d.remainingWeek === 0 && !o.capped && d.spentBeforeToday + d.spentToday === 0) return zeroWeek();
  if (d.remainingWeek === 0) {
    return `${bold(`${money(0)} to spend today.`)} You've used all of this week's amount. ${NEXT_WEEK}`;
  }
  if (d.overToday) {
    return `You've spent ${money(d.spentToday)} today, ${money(d.spentToday - d.allowanceToday)} over today's ${money(d.allowanceToday)}. `
      + `You've got ${bold(`${moneyLeft(d.remainingWeek)} for the rest of the week`)}.`;
  }
  const left = d.allowanceToday - d.spentToday;
  const head = d.spentToday === 0
    ? bold(`${moneyLeft(left)} to spend today.`)
    : bold(`${moneyLeft(left)} left to spend today.`);
  if (d.daysLeftIncludingToday <= 1) return `${head} It's the last day of your week.`;
  if (d.allowanceToday <= 0) return `${head} ${moneyLeft(d.remainingWeek)} left this week, so a light day helps.`;
  return `${head} ${moneyLeft(d.remainingWeek)} left this week.`;
}

/**
 * 'what can I spend today'. Terra test (20 Nov 2026): with the week already gone, "how much left today" got only the week's overspend; it
 * now says today's figure first (nothing), then the week.
 */
export function spendToday(i: { day: DayState; capped?: boolean }): string {
  if (i.day.overWeek) return `${bold('Nothing left for today')}: you're ${money(-i.day.remainingWeek)} past this week's amount. ${NEXT_WEEK}`;
  return todayLine(i.day, { capped: i.capped });
}

/**
 * Live findings L9 (19 Nov 2026): "That's £1,692 over, no stress." read as dismissive at that size. "no stress" is kept only for a small
 * overshoot: up to a fifth of the week's amount (£32 on a £230 week: a meal out more than planned, made up next week). Past that it is
 * a real dent and the line says the figure plainly, with no comment. A fifth, not a tenth: the weekly review's ordinary overshoots
 * (one takeaway, a round of drinks) stay light; a week gone by more than its own fifth is not something to wave away.
 */
export const SMALL_OVER_SHARE = 0.2;
export function overTail(over: Pence, budget: Pence): string {
  return budget > 0 && over <= budget * SMALL_OVER_SHARE ? ', no stress' : " this week's amount";
}

/** 'how am I doing' */
export function weekStatus(i: { day: DayState; plan: WeekPlan }): string {
  const d = i.day;
  const spent = d.spentBeforeToday + d.spentToday;
  const budget = i.plan.available;
  // Hardening C2 (live 8.2: "of £630" beside goal proposals saying "your week goes from £1,360"): in the week they joined, the status
  // counts only the days since they joined, and now says so, so it never reads as a second weekly amount.
  const head = bold(`${money(spent)} of ${money(budget)} spent`) + (i.plan.prorated ? ' since you joined' : '');
  // Hardening C2 (MON-10): a £0 week with nothing spent is explained, never "you've used all of this week's amount".
  if (budget <= 0 && spent === 0) return zeroWeek();
  if (d.remainingWeek < 0) {
    return `${head} this week. That's ${money(-d.remainingWeek)} over${overTail(-d.remainingWeek, budget)}. ${NEXT_WEEK}`;
  }
  if (d.remainingWeek === 0) {
    return `${head} this week. That's all of this week's amount. ${NEXT_WEEK}`;
  }
  const perDay = floorToPound(Math.floor(d.remainingWeek / Math.max(1, d.daysLeftIncludingToday)));
  if (perDay <= 0) return `${head} this week. ${moneyLeft(d.remainingWeek)} left.`;
  return `${head} this week. ${moneyLeft(d.remainingWeek)} left, about ${money(perDay)} a day.`;
}

/** 'what's coming out' */
export function upcomingBills(i: { bills: { label: string; amount: Pence; due: IsoDay }[]; today: IsoDay }): string {
  const bills = i.bills
    .filter((b) => b.due >= i.today)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : b.amount - a.amount));
  if (bills.length === 0) return 'Nothing else is due this week.';
  const shown = bills.slice(0, 8);
  const lines = shown.map((b) => `${b.label} ${billAmount(b.amount)}, ${dueWhen(b.due, i.today, false)}`);
  if (bills.length > shown.length) lines.push(`and ${bills.length - shown.length} more`);
  return listBlock('Coming out this week:', lines, 'All already set aside.');
}

/** Just the acknowledgement: "Got it, £12 on lunch." (when a question follows in the same message). */
export function spendLoggedShort(i: { amount: Pence; label?: string }): string {
  return `Got it, ${money(i.amount)}${i.label ? ` on ${i.label}` : ''}.`;
}

/**
 * Terra fix (20 Nov 2026, T1#6, #7, #10): a spend dated on a day before this week's amount started counting (before they joined, or the
 * budget week before this one, not yet wrapped up): logged on its day, and this week's figures do not move.
 */
export function datedBeforeWeek(i: { joined: boolean }): string {
  return i.joined ? "That was before you joined, so this week's amount stays as it is." : "That was last week, so this week's amount stays as it is.";
}

/** Terra fix: a spend dated in a week the Sunday review has already wrapped up: nothing logged, and what can be added is said. */
export function datedReviewedWeek(amount: Pence): string {
  return `That was in last week, which I've already wrapped up, so I haven't added ${money(amount)}. Anything from this week I can add: say the day, like "on Monday".`;
}

/** Where today stands after a spend: "£20 left for today.", the over-today line, or the over-the-week line (engine figures). */
export function spendFigure(i: { day: DayState; tomorrow: { amount: Pence; days: number } | null }): string {
  const d = i.day;
  if (d.overWeek) {
    const tail = i.tomorrow ? 'Keeping the rest of the week light will help.' : NEXT_WEEK;
    return `That puts you ${money(-d.remainingWeek)} past this week's amount. ${tail}`;
  }
  if (d.overToday) {
    const over = `That's ${money(d.spentToday - d.allowanceToday)} over today's ${money(d.allowanceToday)}.`;
    if (i.tomorrow && i.tomorrow.amount > 0) {
      const when = i.tomorrow.days === 1 ? 'tomorrow' : 'a day from tomorrow';
      return `${over} About ${money(i.tomorrow.amount)} ${when}.`;
    }
    return over;
  }
  return `${moneyLeft(Math.max(0, d.allowanceToday - d.spentToday))} left for today.`;
}

/** After 'I spent £8 on a haircut'. */
export function spendLogged(i: {
  amount: Pence; label?: string; day: DayState; tomorrow: { amount: Pence; days: number } | null;
}): string {
  return `${spendLoggedShort(i)} ${spendFigure(i)}`;
}

function goalLine(g: Goal): string {
  if (g.status === 'done') return `${g.name}: ${money(g.target)} saved ✅`;
  let line = `${g.name}: ${money(g.saved)} of ${money(g.target)} saved`;
  if (g.targetDate) line += `, by ${formatDayMonth(g.targetDate)}`;
  if (g.weeklyContribution > 0 && g.status === 'active') line += `, ${money(g.weeklyContribution)} a week`;
  if (g.status === 'paused') line += ' (paused)';
  return line;
}

/** Polish run (rig D row 41): "how much have i saved for italy": that one goal, and what is still to save. */
export function goalOne(g: Goal): string {
  const toGo = g.target - g.saved;
  return `${goalLine(g)}.${g.status !== 'done' && toGo > 0 && g.saved > 0 ? ` ${money(toGo)} still to save.` : ''}`;
}

export function goalsList(i: { goals: Goal[] }): string {
  const goals = i.goals.filter((g) => g.status !== 'pending_confirm');
  if (goals.length === 0) return `No goals yet. Text something like "save ${exampleMoney('goal')} for a holiday by March".`;
  const shown = goals.slice(0, 5);
  const lines = shown.map(goalLine);
  if (goals.length > shown.length) lines.push(`and ${goals.length - shown.length} more`);
  return listBlock(GOALS_LIST_HEAD, lines);
}

/** Owner phone test, 17 Nov 2026: "how much have I got" is read as today's amount; with a bank's balances on hand, it says so. */
export const BUDGET_NOT_BALANCE = 'That\'s your spending money for today. Text "my accounts" for what\'s in your bank.';

/** The goals list's first line (router.ts reads "cancel the first one" against the list only straight after it). */
export const GOALS_LIST_HEAD = 'Your goals:';

/**
 * The one question each missing goal piece needs. With `known`, it first says back
 * what was understood ("£500 for Italy, got it."), so the user can see they were heard.
 */
export function goalAsk(field: 'name' | 'target' | 'date', known: { name?: string; target?: number; /** a date said before the amount */ by?: IsoDay } = {}): string {
  const by = known.by ? ` by ${formatDayMonth(known.by)}` : '';
  const heard = known.name && known.target ? `${money(known.target)} for ${known.name}`
    : known.target ? money(known.target) : known.name ? `${known.name}${by}` : '';
  const lead = heard ? `${heard}, got it. ` : '';
  if (field === 'name') return `${lead}What's it for?`;
  if (field === 'target') return `${lead}How much do you want to save?`;
  return `${lead}By when? Reply with a month, like "March", or SKIP.`;
}

export function dailyOn(): string {
  return 'Done. I\'ll text you each morning at about 8:30 with what you can spend. Text "daily off" to stop them.';
}

export function dailyOff(): string {
  return 'Done, no more morning texts. You\'ll still get your Sunday review. Text "daily on" to bring them back.';
}

/** After STOP / PAUSE. */
export function paused(): string {
  return "Paused. I won't message you. Text RESUME to start again.";
}

export function resumed(i: { day: DayState; capped?: boolean }): string {
  return `Welcome back 👋 ${todayLine(i.day, { capped: i.capped })}`;
}

// ---- STOP, START and "delete my data" (task 5.1; brain/stop.ts). One short line each, never a question except the DELETE ask. ----

/** The one and only message after STOP. */
export function optedOut(): string {
  return "You're opted out. I won't message you again. Text START to turn me back on.";
}

/** STOP in waitlist holding mode: START is silent there (owner question 103), so the line does not offer it. */
export function optedOutHolding(): string {
  return "You're opted out. I won't message you again.";
}

/** Hardening C10 (UX-8): added to the STOP confirmation when the person had split links still working. */
export function stopSplitLinksLine(): string {
  return "Your split links have stopped working too, and START won't bring them back.";
}

/** After START: one line, nothing missed is replayed. */
export function optedBackIn(): string {
  return "You're back on. I'll text you again from now.";
}

/** The only answer to anything but START or DELETE while stopped: HELP. */
export function stoppedHelp(): string {
  return 'Stash is switched off for this number. Text START to turn it back on.';
}

/** "Delete my data" asked: the one confirmation. A paying person is told first that billing is separate. */
export function deleteAsk(i: { paid: boolean }): string {
  return `This deletes everything Stash knows about you and can't be undone.${i.paid ? ' Billing continues until you cancel it: text BILLING.' : ''} Reply DELETE within 10 minutes to confirm.`;
}

/** Hardening C7 (UX-15): a bare DELETE after the 10 minutes ran out, or after another text ended the request. Nothing was deleted. */
export function deleteTimedOut(): string {
  return 'That request timed out. Say "delete my data" to start again.';
}

/** The last message a deleted person is ever sent. `bank` says what happened at the bank when they had one linked. */
export function deleteDone(i: { paid: boolean; bank: 'none' | 'done' | 'failed' }): string {
  const lines = ['Done, everything Stash knew about you is deleted.'];
  if (i.bank === 'failed') lines.push("I couldn't reach your bank, so please remove Stash in your banking app too.");
  if (i.paid) lines.push('Billing continues until you cancel it: text BILLING.');
  return lines.join(' ');
}

/** They answered the DELETE ask with a plain no. */
export function deleteCancelled(): string {
  return 'Okay, nothing was deleted.';
}

/** Sent once while paused and they text something else. */
export function pausedNotice(): string {
  return "I'm paused. Text RESUME to start again.";
}

/** No '?' anywhere: the quoted examples are plain phrases. */
/** `extra`: hardening C10 (UX-9), one example line for each switched-on feature (brain/router.ts helpExtras), before the Sunday line. */
/** What is switched on, for the help reply's grouped lines (router.ts helpFeatures). */
export interface HelpFeatures { receipts?: boolean; split?: boolean; send?: boolean; find?: boolean }

/**
 * "help" / "what can you do". Review fix 1 (finding 8a): one intro line, about six lines that group what Stash does (each with one
 * example), and one closing line that says there is more. (Was 13 lines and 583 characters with the demo switches on: a full screen.)
 */
export function help(f: HelpFeatures = {}): string {
  const lunch = exampleMoney('lunch');
  const friends = [f.split && `"split ${lunch} lunch with Jay"`, f.send && `"send ${lunch} to Jay"`].filter(Boolean).join(' or ');
  return listBlock('I track your money and tell you what you can spend. Text me like a mate:', [
    'Your week: "how am I doing", "what\'s coming out"',
    `Log cash: "spent ${lunch} on lunch"${f.receipts ? ' or a receipt photo' : ''}`,
    `Goals: "save ${exampleMoney('goal')} for a holiday by March"`,
    ...(friends ? [`Friends: ${friends}`] : []),
    ...(f.find ? ['Deals: "find cheap trainers"'] : []),
    'Morning text: "daily on"',
    'Your figure: "how did you work that out"',
  ], HELP_CLOSING); // (R7-12: the word that works)
}

/** What CORE_THREE_ENABLED's help names (copy/linking.ts coreFeatureSet decides it, with the welcome's gating). */
/** The welcome's and the help list's line when sending money is switched on but UK bank links can only read (the beta, BANK_PROVIDER_GB=fena). */
export const SEND_BETA_BULLET = "Bank transfers aren't ready yet: Stash is in beta, so sending money is coming soon";

export interface CoreHelpFeatures { send: boolean; later: boolean; paid: boolean; group: boolean; balance: boolean; /** Sending is on but no UK link can pay yet: said in the list. */ sendBeta?: boolean; /** NOTIFY_PREFS_ENABLED=1: they choose what Stash texts them. */ notify?: boolean; /** GOAL_PLAN_ENABLED=1: how to start a saving goal. */ goal?: boolean }

/** The help reply's closing line, the same in both menus (R7-12: the word that works). */
const HELP_CLOSING = 'I send a recap every Sunday. Ask me anything about your money. Text STOP any time to stop.';

/**
 * CORE_THREE_ENABLED=1 (owner decision, 23 Nov 2026): "help" / "what can you do" leads with the three core features, gated as the welcome
 * is (send money: a UK bank and SEND_MONEY_ENABLED; get paid: REQUESTS_ENABLED and a UK or Nigerian bank). No goals, budgets, search,
 * baskets or receipts as things to try (they still answer when asked). No '?' anywhere, as help(); the closing line is help()'s own.
 */
export function coreHelp(f: CoreHelpFeatures): string {
  const twenty = exampleAmount(2_000, 'lunch');
  const lines: string[] = [];
  if (f.send) lines.push(f.later ? `Send money, now or on a day you pick: "send ${twenty} to Jay" or "send ${twenty} to Jay tomorrow at 11am"` : `Send money: "send ${twenty} to Jay"`);
  if (f.paid) {
    const group = f.group ? `, or one link for a group: "request ${exampleAmount(500, 'haircut')} each for football"` : '';
    lines.push(`Get paid: "request ${twenty} from Jay" or "split ${exampleAmount(6_000, 'jacket')} dinner with Jay"${group}`);
  }
  // (Owner, 24 Nov 2026: the subscription reminder is part of this third feature; "reminders on" is the word that works, brain/linking.ts reminderToggle.)
  lines.push(`Know where you stand: "can I afford a ${exampleAmount(6_000, 'jacket')} jacket", ${f.balance ? '"what\'s my balance"' : '"how am I doing"'}, "what did I spend this month", or "reminders on" for a heads-up before each subscription`);
  if (f.goal) lines.push(goalHelpLine()); // (owner, 4 Dec 2026: under "know where you stand", the goal that week is planned around)
  if (f.notify) lines.push(NOTIFY_HELP_LINE);
  // (Owner, 4 Dec 2026: said in the help list too, so nobody tries a transfer and hits a wall.)
  if (f.sendBeta && !f.send) lines.push(SEND_BETA_BULLET);
  return listBlock("Here's what I can do when you text me:", lines, HELP_CLOSING);
}

function cleanLabel(label: string): string {
  return label.replace(/^(salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
}

/**
 * How the week was worked out, in plain words. Only figures from the plan.
 * Terra test (20 Nov 2026): the parts must add up to the figure. In the house format when the rounded parts do; else every part in
 * pounds and pence, with the pence the week drops said (the week is rounded down to the pound, engine/budget.ts). In the week they
 * joined, this week's own amount is said as that (never "your weekly amount"), with the day it counts from. `day`: asked about the daily
 * amount, how today's figure comes from the week.
 */
export function explain(i: { plan: WeekPlan; incomes: IncomeStream[]; obligations: Obligation[]; day?: DayState }): string {
  const p = i.plan;
  const counted = i.incomes.filter((s) => s.counted).map((s) => cleanLabel(s.label));
  const from = counted.length > 0 ? ` (${counted.slice(0, 2).join(' and ')}${counted.length > 2 ? ' and more' : ''})` : '';
  const exact = p.incomeWeekly - p.obligationsWeekly - p.goalsWeekly - p.buffer;
  const pounds = (x: Pence) => Number(money(x).replace(/[^\d.]/g, ''));
  const adds = p.shortfall || p.budget <= 0
    || pounds(p.incomeWeekly) - pounds(p.obligationsWeekly) - (p.goalsWeekly > 0 ? pounds(p.goalsWeekly) : 0) - pounds(p.buffer) === pounds(p.budget);
  const f = adds ? money : formatExact;
  // Quality push (17 Nov 2026): the heading, a blank line, the parts one per line, then any notes after a blank line.
  const parts: string[] = [`💼 Money in: about ${f(p.incomeWeekly)} a week${from}`];
  parts.push(`🏠 Set aside for bills: ${f(p.obligationsWeekly)} a week`);
  if (p.goalsWeekly > 0) parts.push(`🎯 Set aside for goals: ${f(p.goalsWeekly)} a week`);
  parts.push(`🛟 Small cushion: ${f(p.buffer)}`);
  const notes: string[] = [];
  if (p.shortfall || p.budget <= 0) {
    notes.push(`Your bills come to more than I can see coming in, so I've set your week at ${money(0)} for now.`);
  } else if (!adds && exact !== p.budget) {
    notes.push(`That comes to ${formatExact(exact)}, rounded down to ${money(p.budget)}.`);
  }
  if (p.prorated && p.budget > 0 && !p.shortfall) {
    notes.push(`You joined on ${formatDayMonth(p.countFrom)}, so this week only counts the days from then: ${money(p.available)} for this week. Next week is the full ${money(p.budget)}.`);
  }
  const d = i.day;
  if (d && !p.shortfall && p.budget > 0) {
    notes.push(d.overWeek || d.remainingWeek <= 0
      ? `This week's amount is used up, so there's nothing for today. Next week starts fresh on Monday.`
      : `Today's amount is ${money(d.allowanceToday)}: what was left of this week this morning, shared over the ${d.daysLeftIncludingToday} day${d.daysLeftIncludingToday === 1 ? '' : 's'} left.`);
  }
  const first = p.notCounted[0];
  if (first) notes.push(`I haven't counted the ${money(first.amount)} from ${first.label} yet.`);
  return paragraphs(`Here's how I got ${bold(money(p.budget))} for your week:`, parts.join('\n'), notes.join('\n'));
}

/** Live test (1 Dec 2026): "how are you doing today" answered as a person would, with the way back to their money. */
/** The same asked again straight after: never the same words twice. */
export const HOW_ARE_YOU_AGAIN = 'Still good 😊 What can I do for you?';

export function howAreYou(i: { name: string }): string {
  const first = displayName(i.name).split(' ')[0];
  return `All good here${first ? `, ${first}` : ''}, thanks for asking 😊 Anything I can help with today?`;
}

export function smalltalk(i: { name: string }): string {
  // Owner phone test, 17 Nov 2026: "Hi Alex Carter 😊" read like a form letter: the first name only.
  return `Hi ${displayName(i.name).split(' ')[0] || 'there'} 😊 I'm here whenever you need me. Text "what can I spend today" or "help".`;
}

/** Exactly one '?'. */
export function didYouMean(i: { options: { key: string; label: string }[] }): string {
  // Hardening C10 (UX-10): the last line is always a way out.
  return `Did you mean one of these?\n${i.options.map((o) => `${o.key} ${o.label}`).join('\n')}\n${i.options.length + 1} Neither`;
}

/** Hardening C10 (UX-10): "Neither" to the menu above. */
export function neitherPicked(): string {
  return 'OK. Tell me what you were after in your own words, or text help.';
}

/**
 * Hardening C10 (UX-10): a message of emoji only, when no tapback answered it. Terra stress test (20 Nov 2026, FINDINGS.md section D):
 * never the help pointer. A laugh gets a smile back, a lone "?" or "." asks what they need, anything else a thumbs up.
 */
export function emojiOnly(raw = ''): string {
  const t = String(raw).trim();
  if (/^[?？]+$/.test(t)) return "Sorry if that wasn't clear. Tell me what you'd like to know and I'll answer it.";
  if (/^[.…,]+$/.test(t)) return "I'm here. Tell me what you need.";
  if (/[😂🤣😆😅😄😁😹]/u.test(t)) return '😄';
  if (/[❤️💕💖💗😍🥰😘♥]/u.test(t)) return '😊';
  return '👍';
}

/** Hardening C10 (UX-10): a short rude message. One kind line, nothing else. */
export function rudeReply(): string {
  return 'Sorry I got that wrong. Tell me what you were after, or text help.';
}

/** Second try at a question, in simpler words. */
export function askAgainSimpler(q: Question): string {
  return `Sorry, I'll ask that another way. ${singleQuestionMark(q.prompt)}\n${optionLines(q)}\nJust reply with the number, or SKIP.`;
}

export function skipped(): string {
  return "No problem, I'll leave that out for now.";
}

/**
 * Terra stress test (20 Nov 2026, FINDINGS.md section E): the refusal says why in one line (it would be regulated advice) and offers
 * the affordability side instead. General guidance (credit cards, Klarna, an overdraft) is answered before this (brain/guidanceTurn.ts).
 */
export function cantAdvise(country?: string): string {
  // Production readiness (R8-6): MoneyHelper is a UK service: anyone else is pointed at a licensed adviser instead.
  if (country && country.toUpperCase() !== 'GB') {
    return "I can't tell you which to pick or what to invest in, as that's regulated financial advice. A licensed adviser can help with that. I can show you where your money's going, though. Want to see this month?";
  }
  // Intent push + Terra stress test (20 Nov 2026): says why (regulated advice), where free advice is, and makes a real offer (a yes shows the month, brain/offer.ts).
  return "I can't tell you which to pick or what to invest in, as that's regulated financial advice. MoneyHelper (moneyhelper.org.uk) gives free, impartial help. I can show you where your money's going, though. Want to see this month?";
}

export function fallbackKnown(i: { day: DayState; plan: WeekPlan }): string {
  return `Good question. Here's what I know: ${weekStatus(i)}`;
}

/**
 * Owner phone test, 17 Nov 2026 (replaces fallbackKnown in the router): a spending question Stash cannot answer exactly gets the week as
 * it stands, saying plainly that it is not an exact answer. A question about anything else never gets this (router.ts notUnderstood).
 */
export function weekForQuestion(i: { day: DayState; plan: WeekPlan }): string {
  return `I can't answer that exactly, but here's your week: ${weekStatus(i)}`;
}

/** Assumes nothing about whether goal.saved already includes the amount, so it shows only the move. */
export function leftoverMoved(i: { amount: Pence; goal: Goal }): string {
  return `Done, ${bold(money(i.amount))} moved into ${i.goal.name}.`;
}

/** Merge M3 (MR1b F2): "1" to the leftover offer when the goal has filled since: nothing moves. */
export function leftoverGoalFull(name: string): string {
  return `${name} is already fully saved, so nothing moved.`;
}

/** Merge M4 (MR2b N3): a yes to a leftover offer from a week that has ended: nothing moves. */
export function leftoverWeekEnded(): string {
  return "That week has ended, so I haven't moved anything.";
}
/** Merge M4 (MR2b N3): a yes after spending since the offer, with nothing (or too little) left this week now: nothing moves. */
export function leftoverNoneNow(): string {
  return "You've spent since I asked, so there's nothing left this week to move. I haven't moved anything.";
}
/** Merge M4 (MR2b N3): a yes after the week's left changed since the offer: the offer said again with today's figures. */
export function leftoverAgain(i: { amount: Pence; left: Pence; goalName: string }): string {
  const what = i.amount < i.left ? `${money(i.amount)} of it` : 'it';
  return `You've spent since I asked, so this week has ${money(i.left)} left now. Move ${what} into ${i.goalName}?\n1 Yes\n2 Keep it`;
}
export function leftoverKept(i: { amount: Pence }): string {
  return `Okay, ${bold(money(i.amount))} stays with you.`;
}

/**
 * PLAN.md section 2 ("The week"): when bills and goals come to more than the money Stash can see (the week is set at nothing), it asks this, once, straight
 * after the welcome (or, for a user who linked a bank in the chat, where the first question would go). Same wording as the plan.
 * OWNER QUESTION: the welcome / budget message has just said the first sentence too; drop it here if that reads as saying it twice.
 */
export function shortfallQuestion(): string {
  return `Your bills come to more than I can see coming in. ${SHORTFALL_ASK}`;
}

/** The question half of shortfallQuestion. CORE_THREE_ENABLED=1: it ends the first look's budget part (copy/linking.ts budget `ask`). */
export const SHORTFALL_ASK = "Is there money I'm missing?\n1 Yes\n2 No, it's tight right now";

/** "1 Yes" to the shortfall question. Nothing is counted on a word: Stash only counts money it can see (OWNER QUESTION: should "yes" ask for an amount?). */
export function shortfallYes(): string {
  return "Thanks for telling me. I can only count money I can see, so your week stays at nothing for now, but I'll keep track of what you spend.";
}

/** "2 No, it's tight right now". */
export function shortfallNo(): string {
  return "That's tough. I'll keep your week at nothing for now and keep track of what you spend, so you can see where it goes.";
}

/**
 * Why a text with an amount in it was NOT logged as a spend (task 4.1). One short line, never a question, and it says plainly that
 * nothing was counted. FAIL-SAFE (a user's sentence): when it might not be a spend it logs nothing and says so; it is never dropped quietly.
 */
export type NotSpendKind = 'regular' | 'money_in' | 'owed' | 'plan' | 'other_day' | 'answer' | 'someone_else' | 'looked';
export function notASpend(kind: NotSpendKind, i: { amount?: Pence } = {}): string {
  // The amount exactly as typed ('£12.99', not '£13'): this line says what was NOT counted, so it must not round it.
  const it = i.amount === undefined ? 'that' : formatExact(i.amount);
  switch (kind) {
    case 'regular': return `That sounds like a regular bill, not spending, so I haven't counted ${it}.`;
    case 'money_in': return `That's money coming in, not spending, so I haven't counted ${it}.`;
    case 'owed': return `That's money between you and someone else, so I haven't counted ${it} as spending.`;
    case 'plan': return `That sounds like a plan, so I haven't counted ${it} yet. Text me once you've spent it.`;
    case 'other_day': return `That doesn't sound like today, so I haven't counted ${it}. I can add a spend from the last few days: say the day, like "spent ${exampleAmount(500, 'lunch')} on lunch on Monday".`; // (production readiness R8-5: never a £ for a naira, US or Canadian account)
    case 'answer': return `Thanks. I haven't counted ${it} as spending.`;
    // Fix round 4 (item 10): someone else paid ("jay paid £30 for dinner", "dinner was £60 but jay paid for it"), or it was only seen.
    case 'someone_else': return `Sounds like someone else paid, so I haven't counted ${it} as your spending. If you paid, say "spent ${it === 'that' ? exampleMoney('lunch') : it} on…".`;
    case 'looked': return `Sounds like you only looked, so I haven't counted ${it}. Text me if you buy it.`;
  }
}

/** Nothing matched and no model is there to help: say what Stash can do, with an example in the user's currency (task 4.1). */
export function notSure(): string {
  return `I'm not sure what you mean. Try "I spent ${exampleMoney('lunch')} on lunch" or "what can I spend today".`;
}

export function system(text: string): string {
  return text.trim();
}

// ---------------------------------------------------------------------------
// Undo and correct (task 4.2). One short line each: what was changed, with its figure. Never a question unless one is needed to get
// it right (one at most), never a figure the engine did not give. Amounts show as typed ('£12.50'), not rounded.
// ---------------------------------------------------------------------------

const exact = (p: Pence): string => formatExact(p);
const onWhat = (label?: string): string => (label ? ` on ${label}` : '');

/** "undo" with nothing of Stash's own to undo (or nothing recent). Nothing was changed. */
export function nothingToUndo(): string {
  return "I haven't changed anything for you lately, so there's nothing to undo.";
}
/** "that's wrong" with nothing to put back: it asks what looks wrong, and changes nothing. */
export function wrongNothing(): string {
  return "Sorry about that. I haven't changed anything lately. What looks wrong?";
}
/** A correction ("make that £15") with nothing recent to change. */
export function nothingToChange(): string {
  return "I haven't logged anything lately, so there's nothing to change.";
}
export function alreadyUndone(): string {
  return `That's already undone. Say "undo the one before" to go back one more.`;
}
export function nothingBefore(): string {
  return "There's nothing before that to undo.";
}
/** The change was made before last Sunday's review: it is left alone. */
export function beforeReview(): string {
  return "That was before your Sunday review, so I've left it as it is.";
}
export function alreadyGone(): string {
  return "That one's already gone, so I haven't changed anything.";
}

/** Fix round 3 (item 10): two spends from one text, each as "£12 lunch". */
export function spendsLogged(items: string[]): string {
  return `Logged ${listed(items)}.`;
}
/** Fix round 4: "£4 bus, £12 lunch and £3 coffee". */
function listed(items: string[]): string {
  return items.length <= 2 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
/** Fix round 3 (item 10): the two spends one text logged, removed together. */
export function undoneSpends(items: string[], figure: string): string {
  return `Removed: ${listed(items)}. ${figure}`;
}
export function undoneSpend(i: { amount: Pence; label?: string; figure: string }): string {
  return `Removed: ${exact(i.amount)}${onWhat(i.label)}. ${i.figure}`;
}
export function undoneEdit(i: { amount: Pence; label?: string; what: 'amount' | 'category' | 'kind' | 'day'; figure?: string }): string {
  const put = i.what === 'amount' ? 'the old amount back' : i.what === 'category' ? 'the old category back' : i.what === 'day' ? 'the old day back' : 'it back as spending';
  return `Put ${put}: ${exact(i.amount)}${onWhat(i.label)}.${i.figure ? ` ${i.figure}` : ''}`;
}
export function undoneGoalAdd(i: { amount: Pence; goal: Goal }): string {
  return `Took ${exact(i.amount)} back out of ${i.goal.name}. It's at ${money(i.goal.saved)} of ${money(i.goal.target)}.`;
}
export function undoneGoalNew(i: { name: string }): string {
  return `Removed your ${i.name} goal.`;
}
/** `week`: the engine's week line after the answer is taken back. */
export function undoneAnswer(i: { label: string; week: string }): string {
  return `Undone: your answer "${i.label}". ${i.week}`;
}
/** "that's wrong": what was undone, then the one question that gets it right. */
export function thenAskWhat(undone: string): string {
  return `${undone} What should it be?`;
}

export function changedAmount(i: { label?: string; from: Pence; to: Pence; figure: string }): string {
  return `Changed ${i.label ?? 'it'} from ${exact(i.from)} to ${exact(i.to)}. ${i.figure}`;
}
/** Terra round 5 (F2): "the cocktails were actually 9 each": every one changed ("Changed both cocktails from £8 to £9 each."). */
export function changedEach(i: { count: number; label: string; from?: Pence; to: Pence; figure: string }): string {
  const which = i.count === 2 ? `both ${i.label}` : `all ${i.count} ${i.label}`;
  return `Changed ${which}${i.from !== undefined ? ` from ${exact(i.from)}` : ''} to ${exact(i.to)} each. ${i.figure}`;
}
export function changedCategory(i: { amount: Pence; label?: string; from: string; to: string }): string {
  return `Moved the ${exact(i.amount)}${onWhat(i.label)} from ${i.from} to ${i.to}.`;
}
export function changedDay(i: { amount: Pence; label?: string; word: string; figure: string }): string {
  return `Moved the ${exact(i.amount)}${onWhat(i.label)} to ${i.word}. ${i.figure}`;
}
/** Taken out of spending. `kind` says what the person called it; income is never counted, it is only not spending. */
export function takenOutOfSpending(i: { amount: Pence; label?: string; kind: 'rent' | 'bill' | 'income' | 'savings' | 'own' | 'other'; figure: string }): string {
  const what = i.kind === 'rent' ? 'rent' : i.kind === 'bill' ? 'a bill' : i.kind === 'savings' ? 'savings' : i.kind === 'own' ? 'a transfer' : i.kind === 'income' ? 'income' : '';
  const head = what && i.kind !== 'income'
    ? `Done: the ${exact(i.amount)}${onWhat(i.label)} is ${what} now, not spending.`
    : i.kind === 'income'
      ? `Done: the ${exact(i.amount)}${onWhat(i.label)} is out of your spending. I haven't counted it as income.`
      : `Done: the ${exact(i.amount)}${onWhat(i.label)} is not counted as spending now.`;
  return `${head} ${i.figure}`;
}
export function alreadyNotSpending(i: { amount: Pence }): string {
  return `The ${exact(i.amount)} isn't counted as spending already, so I haven't changed anything.`;
}
export function alreadyABill(i: { amount: Pence }): string {
  return `The ${exact(i.amount)} is already set aside as a bill, not counted as spending, so I've left it.`;
}
export function alreadyThat(i: { what: string }): string {
  return `It's already ${i.what}, so I haven't changed anything.`;
}
/** A payment that came from the bank: its amount and day are the bank's. */
export function bankIsTheBanks(i: { amount: Pence; what: 'amount' | 'day' }): string {
  return `The ${exact(i.amount)} came from your bank, so its ${i.what} is the bank's. I've left it.`;
}
export function cantChangeThatOne(i: { amount: Pence }): string {
  return `I can't change the ${exact(i.amount)} on its own, so I've left it.`;
}
/** Fix round 5 (H3): a spend said with a question while another question was open: the spend is logged; the question is asked for alone. */
export function askAgainAlone(): string {
  return 'Send your question again on its own and I\'ll answer it.';
}
/** Fix round 5 (H3): the same for a top-up said with the spend. */
export function topUpAgainAlone(): string {
  return 'To put money in a goal, send that on its own too.';
}
/** Fix round 5 (H1, L2): a new amount for a spend that is not the last thing logged today: nothing changes; the spend is named as it is. */
export function onlyLastToday(i: { amount: Pence; label?: string }): string {
  return `That ${exact(i.amount)}${onWhat(i.label)} isn't the last thing you logged today, so I haven't changed anything.`;
}
/** Fix round 5 (H1): "the coffee was £4" with two coffees in the last thing logged: which one, by amount. Nothing changes. */
export function whichAmount(items: { amount: Pence; label?: string }[]): string {
  const named = items.map((i) => `the ${exact(i.amount)}${onWhat(i.label)}`);
  const list = named.length <= 2 ? named.join(' or ') : `${named.slice(0, -1).join(', ')} or ${named[named.length - 1]}`;
  return `Which one: ${list}? Say it with the amount, like "the ${exact(items[0].amount)} should be ${exact(items[0].amount + 100)}".`;
}
export function noSuchPayment(i: { amount: Pence }): string {
  return `I can't find a ${exact(i.amount)} payment from the last day, so I haven't changed anything.`;
}
export function dayNotAllowed(): string {
  return "I can only move it to a day this week that I'm counting, so I've left it.";
}
/** Not sure which item "that" is: nothing is changed; the likely one is named. */
export function whichOne(i: { amount?: Pence; label?: string; to?: Pence }): string {
  if (i.amount === undefined) return `I'm not sure which one you mean. Try "the ${exampleMoney('lunch')} was food" with its amount.`;
  // (Open items, 19 Nov: a new amount gets an amount example: "the £48 was £60", never "the £48 was food".)
  if (i.to !== undefined) return `Do you mean the ${exact(i.amount)}${onWhat(i.label)}? Say it with both amounts, like "the ${exact(i.amount)} was ${exact(i.to)}".`;
  return `Do you mean the ${exact(i.amount)}${onWhat(i.label)}? Say it with the amount, like "the ${exact(i.amount)} was food".`;
}

/** Merge M3 (MR1b F3): a new amount for a spend that is not the last thing done: a yes / no question, never a dead end. */
export function whichOneTo(i: { amount: Pence; label?: string; to: Pence }): string {
  return `Do you mean the ${exact(i.amount)}${onWhat(i.label)}? Reply yes to make it ${exact(i.to)}, or no to leave it.`;
}

// Task 4.2, rework round 1.

/** "undo" when other things have happened since: nothing changes, the likely one is named and the person says it in full. */
export function didYouMeanUndo(i: { what: string }): string {
  return `Do you mean ${i.what}? Reply yes or no.`;
}
/** Polish run: a bare "undo" with something changed since, or after a while: one yes/no question naming the newest change. */
export function undoAsk(i: { what: string }): string {
  return `Undo ${i.what}? Reply yes or no.`;
}
/**
 * Fix round 2: "undo" when the newest change was a note or a change to how Stash replies, which undo does not cover. Nothing changes; an
 * older spend is never offered in its place.
 */
export function undoNotCovered(i: { kind: 'note' | 'style'; label?: string; plan?: boolean }): string {
  if (i.kind === 'style') return 'I can\'t undo a change to how I reply: say "normal replies" to go back to the usual.';
  const label = i.label ? (/^[A-Z][a-z]/.test(i.label) ? i.label[0].toLowerCase() + i.label.slice(1) : i.label) : '';
  const what = i.plan ? 'a plan you told me' : 'a note';
  return label ? `I can't undo ${what}: say "forget ${label}" to remove it.` : `I can't undo ${what}: say "forget" and what it is to remove it.`;
}
/** "no" to "Do you mean the £4 on coffee?". */
export function undoLeft(): string {
  return "OK, I've left it as it is.";
}
/** "undo the £12 lunch" when no change like that is there to undo. */
/** Fix round 4 (item 11): "undo the coffee" with two coffees logged lately: which one, by amount. */
export function whichToUndo(items: { amount: Pence; label?: string }[]): string {
  const named = items.map((i) => `the ${exact(i.amount)}${onWhat(i.label)}`);
  const list = named.length <= 2 ? named.join(' or ') : `${named.slice(0, -1).join(', ')} or ${named[named.length - 1]}`;
  const first = items[0];
  return `Which one: ${list}? Say it with the amount, like "undo the ${exact(first.amount)}${first.label ? ` ${first.label}` : ''}".`;
}
/**
 * Finish build (19 Nov): "undo the £12 on lunch" found no change to undo, but one spend they logged themselves fits. Nothing changes
 * until a clear yes.
 */
export function removeOwnAsk(i: { amount: Pence; label?: string; day: IsoDay }): string {
  return `Remove the ${exact(i.amount)}${onWhat(i.label)} from ${day(i.day)}? Reply yes or no.`;
}
/** Terra fix (20 Nov 2026, T1#27, T3#30): "on food" straight after "spent 20": the spend now has its name. */
export function spendNamed(i: { amount: Pence; label: string }): string {
  return `Got it, that ${exact(i.amount)} was on ${i.label}.`;
}
/** Terra fix (T1#E2, T1#32, T4#E4): "did you add that twice?": one copy only, said with its day. */
export function inOnce(i: { amount: Pence; label?: string; day: IsoDay }): string {
  return `No, the ${exact(i.amount)}${onWhat(i.label)} is in once, on ${day(i.day)}.`;
}
/** Terra fix: two of their own logs of the same spend: one can go. */
export function inTwice(i: { amount: Pence; label?: string; day: IsoDay }): string {
  return `Yes, the ${exact(i.amount)}${onWhat(i.label)} is in twice on ${day(i.day)}. Remove one? Reply yes or no.`;
}
/** Terra fix: their log and the bank's payment of the same amount, the same day or the day after. */
export function inBankToo(i: { amount: Pence; label?: string; day: IsoDay; bank: string }): string {
  return `It might be: you logged ${exact(i.amount)}${onWhat(i.label)} and your bank has ${exact(i.amount)} at ${i.bank} too. Remove yours? Reply yes or no.`;
}
/** Terra fix: nothing logged that fits. */
export const NOT_LOGGED_TWICE = "I can't see that one logged at all, so it isn't in twice. Text the amount and what it was on if you want it added.";

/** Finish build (19 Nov): several of their own logs fit: which one, by day. Nothing changes. */
export function whichToRemove(items: { amount: Pence; label?: string; day: IsoDay }[]): string {
  const named = items.map((i) => `the ${exact(i.amount)}${onWhat(i.label)} from ${day(i.day)}`);
  const list = named.length <= 2 ? named.join(' or ') : `${named.slice(0, -1).join(', ')} or ${named[named.length - 1]}`;
  const first = items[0];
  return `Which one: ${list}? Say it with the day, like "remove the ${exact(first.amount)}${onWhat(first.label)} from ${day(first.day)}".`;
}
/** Finish build (19 Nov): "undo" after a removal: the spend is back. */
export function putBackSpend(i: { amount: Pence; label?: string; figure: string }): string {
  return `Put back: ${exact(i.amount)}${onWhat(i.label)}. ${i.figure}`;
}
export function noSuchChange(): string {
  return "I can't find that to undo, so I haven't changed anything.";
}
/** "that's wrong" for something that cannot be put right by one amount: undone, and the person is asked to say it in full. */
export function thenTellMe(undone: string): string {
  return `${undone} Tell me what it should be.`;
}
/** The reply to "What should it be?" was not an answer (or came too late): the item stays as it is now. */
export function staysRemoved(i: { what: string }): string {
  return `Okay, ${i.what} stays removed.`;
}
/** Open items (19 Nov): "make the dinner £20" and no dinner logged lately. Nothing changed, nothing logged. */
export function noSuchLabel(i: { label: string; amount: Pence }): string {
  const l = i.label.replace(/^(?:the|my)\s+/, '');
  return `I can't see a ${l} logged lately to change. To log one, say "${formatExact(i.amount)} on ${l}".`;
}
/** Open items (19 Nov): "the holiday was £15" just after £20 went into the Holiday goal. Nothing changed. */
export function goalAddNotSpend(i: { amount: Pence; name: string }): string {
  return `That ${formatExact(i.amount)} went into ${i.name}, so it isn't a spend. To change it, say "undo", then add the right amount.`;
}
export function staysOutOfGoal(i: { amount: Pence; name: string }): string {
  return `Okay, the ${exact(i.amount)} stays out of ${i.name}.`;
}
/** Terra round 2 (R7): a refund of part of a spend they logged with Stash: take it off? */
export function refundTakeOffAsk(i: { refund: Pence; amount: Pence; label?: string }): string {
  return `Take ${exact(i.refund)} off the ${exact(i.amount)}${onWhat(i.label)} you logged? Reply yes or no.`;
}
/** Terra round 2 (R7): a refund of all of a spend they logged with Stash: remove it? */
export function refundRemoveAsk(i: { amount: Pence; label?: string }): string {
  return `You logged ${exact(i.amount)}${onWhat(i.label)}: remove it? Reply yes or no.`;
}
export function staysAt(i: { amount: Pence }): string {
  return `Okay, it stays at ${exact(i.amount)}.`;
}
/** Merge M4 (MR2b N2): "make it £0" / "it was -£5" to "Reply yes to make it £15": nothing changes, and the person is told why. */
export function staysAtNotZero(i: { amount: Pence }): string {
  return `I haven't changed it: it stays at ${exact(i.amount)}. To remove it, say "undo".`;
}
/** "the £12 was for food, not transport" and no £12 payment is in Transport: nothing is changed, and it is asked. */
export function noneInCategory(i: { amount: Pence; category: string }): string {
  return `I can't find a ${exact(i.amount)} payment under ${i.category}. Which one do you mean?`;
}

// Task 4.2, rework round 2.
/** Taking back a goal that has had money put in since would lose it: nothing changes. */
export function goalHasMoney(i: { name: string }): string {
  return `You've put money in ${i.name} since, so I've left the goal. Undo that top-up first.`;
}

// ---- people Stash does not know yet (task 8.2). Sent at most once a day to a number that texted in; never to anyone else. ----

/** A number with no account texted Stash: where to sign up. */
export function signUpFirst(url: string): string {
  return `Hi, I'm Stash. Sign up here first and I'll be ready for you: ${url}`;
}

/** The beta is on and this number is not an early-access member: where the waitlist is. */
export function waitlistFirst(url: string): string {
  return `Hi, I'm Stash. I'm only open to early-access members for now, so join the waitlist here: ${url}`;
}

/**
 * The note on the public sign-up page's answer while the beta is on. The SAME words for everyone, founder or not, so the page never says
 * whether a typed number or email is on the waitlist: a founder simply finds that Stash answers when they text from their own phone.
 */
export function betaSignupNote(waitlistUrl: string | null): string {
  return waitlistUrl
    ? `Stash is open to early-access members until launch: if that's you, text from the number you joined with. Not on it yet? Join the waitlist: ${waitlistUrl}`
    : "Stash is open to early-access members until launch: if that's you, text from the number you joined with.";
}

/** Second review (17 Nov 2026): "i never spent 20 on lunch", "dont put £20 into holiday": a negated change saves nothing. */
export const NOTHING_LOGGED = 'OK, I haven\'t logged anything. If I logged something wrong, say "undo".';
export const NOTHING_ADDED = "OK, I haven't added anything to your goals.";

/** Production readiness (R1-2): a bare reply to a set-up question asked a while ago: the question is shown again, nothing saved. */
export const LATE_REASK = "That was a while ago, so here's the question again. Nothing's saved yet.";

/** Production readiness (R3-3): what a message that made a forgotten note keeps in the thread, in place of its words. */
export const FORGOTTEN_PLACEHOLDER = '[forgotten]';

/** Production readiness (R6-3): the words every stale-bank line holds (the router says it at most once an hour). */
export const STALE_BANK_MARK = 'so this may be out of date';
/** Production readiness (R6-3): one line on an answer built from bank data that could not be read lately. `since` is a day ("Monday"). */
export function staleBank(i: { since: string | null; relink: boolean }): string {
  const lead = i.since && i.since !== 'today'
    ? `I haven't been able to read your bank since ${i.since}, ${STALE_BANK_MARK}.`
    : `I can't read your bank right now, ${STALE_BANK_MARK}.`;
  return i.relink ? `${lead} Text "reconnect" to link it again.` : lead;
}

/** Production readiness (R3-8): an open question while the AI service is paused after failing. */
export const MODEL_TROUBLE = "I'm having trouble with that right now. Try again in a minute.";

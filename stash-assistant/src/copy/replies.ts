// Short replies to things people text (kind 'reply' unless noted). Pure functions.
// Every figure comes from the engine objects passed in.
import type { DayState, Goal, IncomeStream, IsoDay, Obligation, Pence, Question, WeekPlan } from '../types';
import { floorToPound, formatExact } from '../money';
import { formatDayMonth } from '../clock';
import { bold, billAmount, dueWhen, exampleMoney, money, optionLines, singleQuestionMark } from './format';

const NEXT_WEEK = 'Next week starts fresh on Monday.';

/** The one-line "what you can spend today" used by spendToday, dailyReminder and resumed. */
export function todayLine(d: DayState): string {
  if (d.overWeek) {
    return `You're ${bold(`${money(-d.remainingWeek)} past this week's amount`)}. ${NEXT_WEEK}`;
  }
  if (d.remainingWeek === 0) {
    return `${bold(`${money(0)} to spend today.`)} You've used all of this week's amount. ${NEXT_WEEK}`;
  }
  if (d.overToday) {
    return `You've spent ${money(d.spentToday)} today, ${money(d.spentToday - d.allowanceToday)} over today's ${money(d.allowanceToday)}. `
      + `You've got ${bold(`${money(d.remainingWeek)} for the rest of the week`)}.`;
  }
  const left = d.allowanceToday - d.spentToday;
  const head = d.spentToday === 0
    ? bold(`${money(left)} to spend today.`)
    : bold(`${money(left)} left to spend today.`);
  if (d.daysLeftIncludingToday <= 1) return `${head} It's the last day of your week.`;
  if (d.allowanceToday <= 0) return `${head} ${money(d.remainingWeek)} left this week, so a light day helps.`;
  return `${head} ${money(d.remainingWeek)} left this week.`;
}

/** 'what can I spend today' */
export function spendToday(i: { day: DayState }): string {
  return todayLine(i.day);
}

/** 'how am I doing' */
export function weekStatus(i: { day: DayState; plan: WeekPlan }): string {
  const d = i.day;
  const spent = d.spentBeforeToday + d.spentToday;
  const budget = i.plan.available;
  const head = bold(`${money(spent)} of ${money(budget)} spent`);
  if (d.remainingWeek < 0) {
    return `${head} this week. That's ${money(-d.remainingWeek)} over, no stress. ${NEXT_WEEK}`;
  }
  if (d.remainingWeek === 0) {
    return `${head} this week. That's all of this week's amount. ${NEXT_WEEK}`;
  }
  const perDay = floorToPound(Math.floor(d.remainingWeek / Math.max(1, d.daysLeftIncludingToday)));
  if (perDay <= 0) return `${head} this week. ${money(d.remainingWeek)} left.`;
  return `${head} this week. ${money(d.remainingWeek)} left, about ${money(perDay)} a day.`;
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
  return `Coming out this week:\n${lines.join('\n')}\nAll already set aside.`;
}

/** Just the acknowledgement: "Got it, £12 on lunch." (when a question follows in the same message). */
export function spendLoggedShort(i: { amount: Pence; label?: string }): string {
  return `Got it, ${money(i.amount)}${i.label ? ` on ${i.label}` : ''}.`;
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
  return `${money(Math.max(0, d.allowanceToday - d.spentToday))} left for today.`;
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

export function goalsList(i: { goals: Goal[] }): string {
  const goals = i.goals.filter((g) => g.status !== 'pending_confirm');
  if (goals.length === 0) return `No goals yet. Text something like "save ${exampleMoney('goal')} for a holiday by March".`;
  const shown = goals.slice(0, 5);
  const lines = shown.map(goalLine);
  if (goals.length > shown.length) lines.push(`and ${goals.length - shown.length} more`);
  return `Your goals:\n${lines.join('\n')}`;
}

/**
 * The one question each missing goal piece needs. With `known`, it first says back
 * what was understood ("£500 for Italy, got it."), so the user can see they were heard.
 */
export function goalAsk(field: 'name' | 'target' | 'date', known: { name?: string; target?: number } = {}): string {
  const heard = known.name && known.target ? `${money(known.target)} for ${known.name}`
    : known.target ? money(known.target) : known.name ?? '';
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

export function resumed(i: { day: DayState }): string {
  return `Welcome back 👋 ${todayLine(i.day)}`;
}

/** Sent once while paused and they text something else. */
export function pausedNotice(): string {
  return "I'm paused. Text RESUME to start again.";
}

/** No '?' anywhere: the quoted examples are plain phrases. */
export function help(): string {
  return [
    "Here's what you can text me:",
    '"what can I spend today" for today\'s amount',
    '"how am I doing" for your week so far',
    '"what\'s coming out" for bills due this week',
    `"I spent ${exampleMoney('lunch')} on lunch" to log cash`,
    `"save ${exampleMoney('goal')} for a holiday by March" to start a goal`,
    '"daily on" for a morning text, or "pause" to stop messages',
  ].join('\n');
}

function cleanLabel(label: string): string {
  return label.replace(/^(salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
}

/** How the week was worked out, in plain words. Only figures from the plan. */
export function explain(i: { plan: WeekPlan; incomes: IncomeStream[]; obligations: Obligation[] }): string {
  const p = i.plan;
  const counted = i.incomes.filter((s) => s.counted).map((s) => cleanLabel(s.label));
  const from = counted.length > 0 ? ` (${counted.slice(0, 2).join(' and ')}${counted.length > 2 ? ' and more' : ''})` : '';
  const lines: string[] = [`Here's how I got ${bold(money(p.budget))} for your week:`];
  lines.push(`💼 Money in: about ${money(p.incomeWeekly)} a week${from}`);
  lines.push(`🏠 Set aside for bills: ${money(p.obligationsWeekly)} a week`);
  if (p.goalsWeekly > 0) lines.push(`🎯 Set aside for goals: ${money(p.goalsWeekly)} a week`);
  lines.push(`🛟 Small cushion: ${money(p.buffer)}`);
  if (p.shortfall || p.budget <= 0) {
    lines.push(`Your bills come to more than I can see coming in, so I've set your week at ${money(0)} for now.`);
  }
  if (p.prorated) {
    lines.push(`You joined part way through the week, so ${money(p.available)} is left of it.`);
  }
  const first = p.notCounted[0];
  if (first) lines.push(`I haven't counted the ${money(first.amount)} from ${first.label} yet.`);
  return lines.join('\n');
}

export function smalltalk(i: { name: string }): string {
  const name = i.name.trim().replace(/^\p{Ll}/u, (ch) => ch.toUpperCase());
  return `Hi ${name} 😊 I'm here whenever you need me. Text "what can I spend today" or "help".`;
}

/** Exactly one '?'. */
export function didYouMean(i: { options: { key: string; label: string }[] }): string {
  return `Did you mean one of these?\n${i.options.map((o) => `${o.key} ${o.label}`).join('\n')}`;
}

/** Second try at a question, in simpler words. */
export function askAgainSimpler(q: Question): string {
  return `Sorry, I'll ask that another way. ${singleQuestionMark(q.prompt)}\n${optionLines(q)}\nJust reply with the number, or SKIP.`;
}

export function skipped(): string {
  return "No problem, I'll leave that out for now.";
}

export function cantAdvise(): string {
  return "I can't advise on that, but I can show you what you've got to spend.";
}

export function fallbackKnown(i: { day: DayState; plan: WeekPlan }): string {
  return `Good question. Here's what I know: ${weekStatus(i)}`;
}

/** Assumes nothing about whether goal.saved already includes the amount, so it shows only the move. */
export function leftoverMoved(i: { amount: Pence; goal: Goal }): string {
  return `Done, ${bold(money(i.amount))} moved into ${i.goal.name}.`;
}

export function leftoverKept(i: { amount: Pence }): string {
  return `Okay, ${bold(money(i.amount))} stays with you.`;
}

/**
 * PLAN.md 8.2: when bills and goals come to more than the money Stash can see (the week is set at nothing), it asks this, once, straight
 * after the welcome (or, for a user who linked a bank in the chat, where the first question would go). Same wording as the plan.
 * OWNER QUESTION: the welcome / budget message has just said the first sentence too; drop it here if that reads as saying it twice.
 */
export function shortfallQuestion(): string {
  return "Your bills come to more than I can see coming in. Is there money I'm missing?\n1 Yes\n2 No, it's tight right now";
}

/** "1 Yes" to the shortfall question. Nothing is counted on a word: Stash only counts money it can see (OWNER QUESTION: should "yes" ask for an amount?). */
export function shortfallYes(): string {
  return "Thanks for telling me. I can only count money I can see, so your week stays at nothing for now. I'll still keep track of what you spend.";
}

/** "2 No, it's tight right now". */
export function shortfallNo(): string {
  return "That's tough. I'll keep your week at nothing for now and keep track of what you spend, so you can see where it goes.";
}

/**
 * Why a text with an amount in it was NOT logged as a spend (task 4.1). One short line, never a question, and it says plainly that
 * nothing was counted. FAIL-SAFE (a user's sentence): when it might not be a spend it logs nothing and says so; it is never dropped quietly.
 */
export type NotSpendKind = 'regular' | 'money_in' | 'owed' | 'plan' | 'other_day' | 'answer';
export function notASpend(kind: NotSpendKind, i: { amount?: Pence } = {}): string {
  // The amount exactly as typed ('£12.99', not '£13'): this line says what was NOT counted, so it must not round it.
  const it = i.amount === undefined ? 'that' : formatExact(i.amount);
  switch (kind) {
    case 'regular': return `That sounds like a regular bill, not spending, so I haven't counted ${it}.`;
    case 'money_in': return `That's money coming in, not spending, so I haven't counted ${it}.`;
    case 'owed': return `That's money between you and someone else, so I haven't counted ${it} as spending.`;
    case 'plan': return `That sounds like a plan, so I haven't counted ${it} yet. Text me once you've spent it.`;
    case 'other_day': return `That doesn't sound like today, so I haven't counted ${it}. I only add what you spend today.`;
    case 'answer': return `Thanks. I haven't counted ${it} as spending.`;
  }
}

/** Nothing matched and no model is there to help: say what Stash can do, with an example in the user's currency (task 4.1). */
export function notSure(): string {
  return `I'm not sure what you mean. Try "I spent ${exampleMoney('lunch')} on lunch" or "what can I spend today".`;
}

export function system(text: string): string {
  return text.trim();
}

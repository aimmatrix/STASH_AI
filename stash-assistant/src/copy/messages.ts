// Chat copy for every outbound message (PLAN.md section 9). One pure function per
// message: input = engine output, output = WhatsApp text. No I/O, clock or randomness.
import type {
  CategorySpend, DayState, Goal, GoalProposal, IncomeStream, IsoDay, Obligation, Pence, Question, WeekPlan, WeekReview,
} from '../types';
import { ceilToPound, floorToPound, threshold } from '../money';
import { formatDayMonth } from '../clock';
import {
  CATEGORY_EMOJI, LIMITS, billAmount, bold, displayName, dueWhen, exampleMoney, money, optionLines, ordinal, shortWeekday,
  singleQuestionMark, weekChange, day as fmtDay,
} from './format';
import { todayLine } from './replies';

export * from './replies';

// ---------------------------------------------------------------------------
// Welcome
// ---------------------------------------------------------------------------

const INCOME_CADENCE_WORD: Record<IncomeStream['cadence'], string> = {
  weekly: 'every week',
  fortnightly: 'every 2 weeks',
  four_weekly: 'every 4 weeks',
  monthly: 'monthly',
  quarterly: 'every 3 months',
  termly: '3 times a year',
  yearly: 'once a year',
  irregular: 'now and then',
};

const OBLIGATION_CADENCE_SUFFIX: Record<Obligation['cadence'], string> = {
  weekly: ' every week',
  fortnightly: ' every 2 weeks',
  four_weekly: ' every 4 weeks',
  monthly: '',
  quarterly: ' every 3 months',
  termly: ' 3 times a year',
  yearly: ' every year',
  irregular: '',
};

function cleanIncomeLabel(label: string): string {
  return label.replace(/^(salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
}

function incomeLine(s: IncomeStream): string {
  const label = cleanIncomeLabel(s.label);
  if (s.cadence === 'irregular' || s.pattern === 'irregular') {
    return `${label} changes week to week, I've planned on about ${money(s.weeklyEstimate)} a week`;
  }
  const about = s.pattern === 'variable' ? 'about ' : '';
  let line = `${label} ${about}${money(s.typicalAmount)} ${INCOME_CADENCE_WORD[s.cadence]}`;
  if (s.cadence === 'monthly' && s.dayOfMonth) line += `, around the ${ordinal(s.dayOfMonth)}`;
  return line;
}

function obligationLine(o: Obligation): string {
  return `${o.label} ${billAmount(o.amount)}${OBLIGATION_CADENCE_SUFFIX[o.cadence]}`;
}

function notCountedLine(plan: WeekPlan, questionCount: number): string | null {
  const items = plan.notCounted;
  if (items.length === 0) return null;
  if (items.length === 1) {
    const it = items[0];
    return `I haven't counted the ${money(it.amount)} from ${cleanIncomeLabel(it.label)} yet.${questionCount > 0 ? ' Question below.' : ''}`;
  }
  return `I haven't counted ${items.length} things yet.${questionCount > 0 ? ' Questions below.' : ''}`;
}

function welcomeBody(
  i: Parameters<typeof welcome>[0], obligationCap: number,
): string {
  const { plan } = i;
  const blocks: string[] = [];
  blocks.push(`Hey ${displayName(i.name)} 👋 I'm Stash. I've read your last 12 months so you don't have to.`);

  // Headline
  const head: string[] = [];
  const from = plan.prorated ? plan.countFrom : plan.weekStart;
  if (plan.shortfall) {
    head.push(`Your bills come to more than I can see coming in, so I've set your week at ${bold(money(0))} for now.`);
  } else if (plan.prorated) {
    if (plan.countFrom >= plan.weekEnd) {
      head.push(`You've got ${bold(`${money(plan.available)} to spend today`)}`);
    } else {
      head.push(`You've got ${bold(`${money(plan.available)} to spend for the rest of this week`)}`);
      head.push(`That's about ${money(i.allowanceToday)} a day, ${shortWeekday(from)} to ${shortWeekday(plan.weekEnd)}.`);
    }
  } else {
    head.push(bold(`You've got ${money(plan.budget)} to spend this week`));
    head.push(`That's about ${money(i.allowanceToday)} a day, ${shortWeekday(from)} to ${shortWeekday(plan.weekEnd)}.`);
  }
  if (plan.tight && !plan.shortfall) {
    head.push(`Tighter than you usually spend (about ${money(i.usualWeek)} a week). I'll help you stretch it.`);
  }
  blocks.push(head.join('\n'));

  // Money in, money already spoken for
  const info: string[] = [];
  const counted = i.incomes.filter((s) => s.counted);
  if (counted.length === 0) {
    info.push("💼 Money in: nothing I'm sure of yet");
  } else if (counted.length === 1) {
    info.push(`💼 Money in: ${incomeLine(counted[0])}`);
  } else {
    const shown = counted.slice(0, 3).map(incomeLine);
    if (counted.length > 3) shown.push(`and ${counted.length - 3} more`);
    info.push(`💼 Money in:\n${shown.join('\n')}`);
  }
  const nc = notCountedLine(plan, i.questionCount);
  if (nc) info.push(nc);
  const bills = i.obligations.filter((o) => o.counted).sort((a, b) => b.amount - a.amount);
  if (bills.length > 0) {
    const shown = bills.slice(0, obligationCap).map(obligationLine);
    if (bills.length > obligationCap) shown.push(`and ${bills.length - obligationCap} more`);
    info.push(`🏠 Already taken care of (${money(plan.obligationsWeekly)} a week set aside):\n${shown.join(', ')}`);
  }
  blocks.push(info.join('\n'));

  // Where it goes
  const top = i.spending.slice(0, 3);
  if (top.length > 0) {
    const parts = top.map((c: CategorySpend, idx: number) =>
      `${CATEGORY_EMOJI[c.category]} ${c.category} ${money(c.weeklyAverage)}${idx === 0 ? ' a week' : ''}`);
    blocks.push(`Where it usually goes:\n${parts.join(' · ')}`);
  }

  blocks.push(
    "Each Sunday I'll tell you how your week went and what you've got next.\n"
    + `Text me anytime, like "what can I spend today?" or "I spent ${exampleMoney('lunch')} on lunch".`,
  );
  return blocks.join('\n\n');
}

/** The first message. Counts its single '?' inside the quoted example, so nothing else here asks. */
export function welcome(i: {
  name: string; plan: WeekPlan; allowanceToday: Pence; incomes: IncomeStream[]; obligations: Obligation[];
  spending: CategorySpend[]; usualWeek: Pence; questionCount: number;
}): string {
  for (const cap of [8, 6, 4, 3]) {
    const text = welcomeBody(i, cap);
    if (text.length <= LIMITS.welcome) return text;
  }
  return welcomeBody(i, 2);
}

// ---------------------------------------------------------------------------
// Questions
// ---------------------------------------------------------------------------

/**
 * One numbered question as its own message. total >= 2: 'One thing so I get this right (n of total):';
 * total 1: 'One thing so I get this right:'; n <= 0 or total <= 0 (a later, queued one): 'Quick one:'.
 */
export function question(q: Question, n: number, total: number): string {
  let lead: string;
  if (n <= 0 || total <= 0) lead = 'Quick one:';
  else if (total === 1) lead = 'One thing so I get this right:';
  else lead = `One thing so I get this right (${n} of ${total}):`;
  return `${lead}\n${singleQuestionMark(q.prompt)}\n${optionLines(q)}`;
}

/** Adds a queued question to a message we were sending anyway. Unchanged when the text already asks something. */
export function appendQuestion(text: string, q: Question): string {
  if (text.includes('?')) return text;
  return `${text}\n\nQuick one: ${singleQuestionMark(q.prompt)}\n${optionLines(q)}`;
}

/**
 * After an answer: what changed, in two sentences at most ("Got it, I'll plan on £194 a week from Deliveroo. Your week stays *£247*.").
 * `note` goes before the figure. A note that starts with "I" ("I'll...", "I won't...", "I've...") joins "Got it" with a comma, so the
 * text stays two sentences; any other note keeps "Got it." as its own (a third short sentence, as it was).
 */
export function answerAck(i: { before: Pence; after: Pence; note?: string }): string {
  const note = i.note?.trim() ?? '';
  const lead = /^I(?:'ll|\u2019ll| won't| won\u2019t|'ve|\u2019ve| will| have)\b/.test(note) ? `Got it, ${note}` : note ? `Got it. ${note}` : 'Got it.';
  return `${lead} ${weekChange(i.before, i.after)}`;
}

// ---------------------------------------------------------------------------
// Daily rhythm
// ---------------------------------------------------------------------------

export function dailyReminder(i: {
  name: string; day: DayState; billsSoon: { label: string; amount: Pence; due: IsoDay }[]; today: IsoDay;
  heldOver?: { spent: Pence; allowance: Pence };
}): string {
  const lines: string[] = [`Morning ${displayName(i.name)} ☀️ ${todayLine(i.day)}`];
  if (i.heldOver && i.heldOver.spent > i.heldOver.allowance) {
    lines.push(
      `Yesterday you spent ${money(i.heldOver.spent)}, ${money(i.heldOver.spent - i.heldOver.allowance)} over your ${money(i.heldOver.allowance)}. `
      + "No stress, today's amount already takes it into account.",
    );
  }
  const soon = [...i.billsSoon].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : b.amount - a.amount)).slice(0, 2);
  for (const b of soon) {
    lines.push(`${b.label} ${billAmount(b.amount)} goes out ${dueWhen(b.due, i.today)}.`);
  }
  return lines.join('\n');
}

export function overAlert(i: { day: DayState; tomorrow: { amount: Pence; days: number } | null }): string {
  const d = i.day;
  if (d.overWeek) {
    const budget = d.spentBeforeToday + d.spentToday + d.remainingWeek;
    const plan = i.tomorrow ? 'Keeping the rest of the week light will help.' : 'Next week starts fresh on Monday.';
    return `You've gone ${money(-d.remainingWeek)} past this week's ${money(budget)}. No stress, it happens.\n${plan}`;
  }
  const over = Math.max(0, d.spentToday - d.allowanceToday);
  const first = `Heads up: today's ${money(d.spentToday)} is ${money(over)} over your ${money(d.allowanceToday)} for today. No stress.`;
  const left = `You've got ${money(Math.max(0, d.remainingWeek))} left for the week`;
  if (i.tomorrow && i.tomorrow.amount > 0) {
    const per = i.tomorrow.days === 1 ? `about ${money(i.tomorrow.amount)} tomorrow` : `about ${money(i.tomorrow.amount)} a day from tomorrow`;
    return `${first}\n${left}, ${per}.`;
  }
  return `${first}\n${left}.`;
}

export function eodRebalance(i: {
  spentToday: Pence; tomorrow: { amount: Pence; days: number } | null; remainingWeek: Pence; overWeek: boolean;
}): string {
  const today = `Today: ${money(i.spentToday)}.`;
  if (i.overWeek || i.remainingWeek < 0) {
    return `${today} You're ${bold(money(-i.remainingWeek))} past this week's amount. Next week starts fresh on Monday.`;
  }
  if (i.remainingWeek === 0) {
    return `${today} That's all of this week's amount. Next week starts fresh on Monday.`;
  }
  if (!i.tomorrow || i.tomorrow.days <= 0) {
    return `${today} That's your week done, with ${bold(money(i.remainingWeek))} left.`;
  }
  const span = i.tomorrow.days === 1 ? 'for tomorrow' : `for the next ${i.tomorrow.days} days`;
  return `${today} Your new daily amount is ${bold(money(i.tomorrow.amount))} ${span}.`;
}

// ---------------------------------------------------------------------------
// Weekly review
// ---------------------------------------------------------------------------

function reviewText(r: WeekReview, o: { goals: number; secondBill: boolean; bills: boolean; category: boolean; nameCap: number; late?: boolean }): string {
  const mine = o.late ? 'Last week' : 'Your week';
  const upNext = o.late ? 'This week' : 'Next week';
  const cap = (s: string) => (s.length > o.nameCap ? `${s.slice(0, o.nameCap - 1)}…` : s);
  const streak = r.streak >= 2 ? `, ${r.streak} weeks in a row` : '';
  const lines: string[] = [];
  let head: string;
  if (r.budget <= 0) {
    head = `${mine}: ${bold(`${money(r.spent)} spent`)}.`;
  } else if (r.underBudget) {
    // Spent rounds up and left rounds down, so the two add up to the budget and the
    // 'left' figure matches the leftover offer (which moves whole pounds only).
    const spentShown = r.spent >= threshold('whole_figure_from') ? ceilToPound(r.spent) : r.spent;
    const leftShown = r.leftoverOffer ? r.leftoverOffer.amount : r.left >= threshold('whole_figure_from') ? floorToPound(r.left) : r.left;
    head = r.left > 0
      ? `${mine}: ${bold(`${money(spentShown)} of ${money(r.budget)}`)} 🎉 ${money(leftShown)} left${streak}.`
      : `${mine}: ${bold(`${money(r.spent)} of ${money(r.budget)}`)} 🎉 Spot on${streak}.`;
  } else {
    head = `${mine}: ${bold(`${money(r.spent)} of ${money(r.budget)}`)}. ${money(-r.left)} over, no stress.`;
  }
  lines.push(head);

  if (o.category && r.topCategory) {
    const c = r.topCategory;
    const band = threshold('about_usual_band');
    const cmp = c.diff > band ? `${money(c.diff)} more than usual` : c.diff < -band ? `${money(-c.diff)} less than usual` : 'about usual';
    lines.push(`${c.category} was ${money(c.spent)}, ${cmp}.`);
  }

  const next: string[] = [];
  const nb = r.next.budget;
  const perDay = floorToPound(Math.floor(nb / 7));
  next.push(`${upNext}: ${money(nb)}${nb > 0 && perDay > 0 ? `, about ${money(perDay)} a day` : ''}.`);
  if (o.bills) {
    const bills = [...r.billsNextWeek].sort((a, b) => b.amount - a.amount);
    const picks = bills.slice(0, 1);
    if (o.secondBill && bills[1] && bills[1].amount >= threshold('second_bill_min')) picks.push(bills[1]);
    for (const b of picks) next.push(`${cap(b.label)} ${billAmount(b.amount)} goes out ${fmtDay(b.due)}.`);
  }
  lines.push('', next.join(' '));

  if (o.goals > 0 && r.goalProgress.length > 0) {
    const gl = r.goalProgress.slice(0, o.goals).map((g) => `${cap(g.name)}: ${money(g.saved)} of ${money(g.target)} saved.`);
    lines.push(gl.join('\n'));
  }

  if (r.leftoverOffer) {
    lines.push('', `Move the ${money(r.leftoverOffer.amount)} you didn't spend into ${cap(r.leftoverOffer.goalName)}?\n1 Yes\n2 Keep it`);
  }
  return lines.join('\n');
}

/** `late`: the review goes out after Sunday (it could not go on its day), so it says "Last week" and "This week". */
export function weeklyReview(r: WeekReview, limit: number = LIMITS.weekly_review, o: { late?: boolean } = {}): string {
  const attempts = [
    { goals: 2, secondBill: true, bills: true, category: true, nameCap: 30 },
    { goals: 1, secondBill: true, bills: true, category: true, nameCap: 24 },
    { goals: 0, secondBill: false, bills: true, category: true, nameCap: 20 },
    { goals: 0, secondBill: false, bills: false, category: true, nameCap: 16 },
    { goals: 0, secondBill: false, bills: false, category: false, nameCap: 12 },
  ].map((a) => ({ ...a, late: o.late }));
  for (const a of attempts) {
    const text = reviewText(r, a);
    if (text.length <= limit) return text;
  }
  return reviewText(r, attempts[attempts.length - 1]);
}

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

export function goalConfirm(p: GoalProposal): string {
  const change = `Your week goes from ${money(p.budgetBefore)} to ${money(p.budgetAfter)}.`;
  const already = p.saved > 0 ? ` You've already got ${money(p.saved)}.` : '';
  const named = `${p.name}: `; // say which goal, so "£500 by 1 Jun" isn't a mystery in a busy chat
  let first: string;
  if (p.suggested || !p.targetDate) {
    const weeks = p.weeks === 1 ? 'about 1 week' : `about ${p.weeks} weeks`;
    first = `${named}${money(p.target)} at ${bold(`${money(p.weeklyContribution)} a week`)} takes ${weeks}. ${change}${already}`;
  } else {
    first = `${named}${money(p.target)} by ${formatDayMonth(p.targetDate)} is ${bold(`${money(p.weeklyContribution)} a week`)}. ${change}${already}`;
  }
  if (p.tooTight && p.laterDate && p.laterWeekly !== undefined) {
    const later = formatDayMonth(p.laterDate);
    return `${first}\nThat leaves less than half what you usually spend. ${later} at ${money(p.laterWeekly)} a week is easier.\n`
      + `1 Yes, start it\n2 Use ${later} instead\n3 Cancel`;
  }
  const tight = p.tooTight ? '\nThat leaves less than half what you usually spend.' : '';
  return `${first}${tight}\n1 Yes, start it\n2 Make it smaller\n3 Cancel`;
}

export function goalUpdate(i: {
  kind: 'started' | 'added' | 'done' | 'cancelled' | 'kept'; goal?: Goal; amount?: Pence; budgetNow?: Pence;
}): string {
  const name = i.goal?.name ?? 'your goal';
  const week = i.budgetNow !== undefined ? ` Your week is now ${money(i.budgetNow)}.` : '';
  switch (i.kind) {
    case 'started': {
      const per = i.goal ? ` with ${bold(`${money(i.goal.weeklyContribution)} a week`)} set aside` : '';
      return `Done, ${name} is on${per}.${week}`;
    }
    case 'added': {
      const added = i.amount !== undefined ? `Added ${money(i.amount)} to ${name}.` : `Added to ${name}.`;
      const total = i.goal ? ` You've got ${bold(`${money(i.goal.saved)} of ${money(i.goal.target)}`)}.` : '';
      return `${added}${total}`;
    }
    case 'done': {
      const target = i.goal ? ` ${bold(money(i.goal.target))} saved.` : '';
      return `You did it! ${name} is fully saved.${target} 🎉${week}`;
    }
    case 'cancelled': {
      const back = i.budgetNow !== undefined ? ` Your week is back to ${bold(money(i.budgetNow))}.` : '';
      return `Okay, I've dropped ${name}.${back}`;
    }
    case 'kept': {
      const stays = i.budgetNow !== undefined ? ` Your week stays ${bold(money(i.budgetNow))}.` : '';
      return `Okay, ${name} stays as it is.${stays}`;
    }
  }
}

// ---------------------------------------------------------------------------
// Bills and income
// ---------------------------------------------------------------------------

export function billHeadsUp(i: { label: string; amount: Pence; due: IsoDay; today: IsoDay }): string {
  return `Heads up: ${i.label} ${billAmount(i.amount)} goes out ${dueWhen(i.due, i.today)}. It's already set aside, nothing to do.`;
}

export function incomeLanded(i: { label: string; amount: Pence; estimate: Pence; before: Pence; after: Pence }): string {
  const clean = cleanIncomeLabel(i.label);
  const what = /\bpay\b/i.test(clean) ? `Your ${clean}` : `Your ${clean} pay`;
  const landed = `${what} landed: ${money(i.amount)}`;
  // `estimate` is a usual single payment; the week was planned on the quieter weeks, so
  // say 'than usual', never 'than I planned on' (that would contradict the welcome).
  if (i.amount < i.estimate) {
    if (i.after === i.before) {
      return `${landed}, less than usual (about ${money(i.estimate)}). I'd already planned on your quieter weeks, so your week stays ${bold(money(i.after))}.`;
    }
    return `${landed}, less than usual (about ${money(i.estimate)}). ${weekChange(i.before, i.after)}`;
  }
  if (i.amount > i.estimate) {
    if (i.after === i.before) {
      return `${landed}, more than usual (about ${money(i.estimate)}). I've left your week at ${bold(money(i.after))} so the extra stays with you.`;
    }
    return `${landed}, more than usual (about ${money(i.estimate)}). ${weekChange(i.before, i.after)}`;
  }
  return `${landed}, just what I planned on. ${weekChange(i.before, i.after)}`;
}

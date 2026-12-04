// Chat copy for every outbound message (PLAN.md sections 1.2 and 1.3). One pure function per
// message: input = engine output, output = WhatsApp text. No I/O, clock or randomness.
import type { DayState, Goal, GoalProposal, IsoDay, Pence, Question, WeekPlan, WeekReview } from '../types';
import { floorToPound, formatExact, threshold } from '../money';
import { formatDayMonth } from '../clock';
import {
  LIMITS, billAmount, bold, displayName, dueWhen, money, moneyLeft, optionLines, shortWeekday,
  singleQuestionMark, weekChange, day as fmtDay,
} from './format';
import { overTail, todayLine } from './replies';
import { BY_BALANCE } from './balance';
import { overAlertCategoryLine, reviewTargetLine, type OverAlertCategory } from './plan';
import { dailyAside, reviewLine as goalReviewLine } from './goalPlan';
import type { ReminderReason } from '../scheduler/proactive';

/**
 * R8-4 (23 Nov 2026): the unprompted over messages follow the pull replies' rule (copy/replies.ts overTail, live finding L9): "no stress"
 * only for a small overshoot, up to a fifth of the WEEK's amount (a day's overshoot is made up across the week). "You've gone £1,692 past
 * this week's £230. No stress, it happens." read as dismissive; past a fifth the figure is said plainly, with no comment.
 */
const smallOver = (over: Pence, week: Pence): boolean => overTail(over, week) === ', no stress';
/** This week's amount from a day's figures (what is spent so far plus what is left). */
const weekOf = (d: DayState): Pence => d.spentBeforeToday + d.spentToday + d.remainingWeek;

/** Review fix 4 (L1): a figure as money() says it, in pence (whole pounds from £10, else to the penny). */
const shown = (p: Pence): Pence => (Math.abs(p) >= threshold('show_minor_below') ? Math.round(p / 100) * 100 : Math.round(p));

export * from './replies';

// ---------------------------------------------------------------------------
// Welcome
// ---------------------------------------------------------------------------

function cleanIncomeLabel(label: string): string {
  return label.replace(/^(salary|wages|pay|income|allowance|benefit|student loan)\s+from\s+/i, '');
}

/** The one thing Stash has not counted yet, if any, as the welcome's second sentence (one comma, so it stays a single sentence). */
function notCountedLine(plan: WeekPlan, questionCount: number): string | null {
  const items = plan.notCounted;
  if (items.length === 0) return null;
  if (items.length === 1) {
    const it = items[0];
    return `I haven't counted the ${money(it.amount)} from ${cleanIncomeLabel(it.label)} yet${questionCount > 0 ? ', question below.' : '.'}`;
  }
  return `I haven't counted ${items.length} things yet${questionCount > 0 ? ', questions below.' : '.'}`;
}

/**
 * The first message of the demo-bank sign-up: TWO sentences (task 6.3 rework; test/onboardingTrim.spec.ts counts them, with no exemption).
 *   1. who Stash is and the engine's week: "*£230 to spend this week*, about £32 a day" (or the rest of a part week, or today, or the
 *      shortfall line when bills come to more than the money Stash can see). Every figure comes from the plan and the day.
 *   2. what the person most needs to know next, first one that applies: what Stash has not counted yet (the question follows), that the
 *      week is tighter than they usually spend, or how to talk to Stash and that a Sunday recap comes.
 * What the longer card used to carry is not here: money in and bills set aside are in the "how did you work that out" reply (copy.explain),
 * the text tips are in "help" (copy.help), and the top spending category is in the Sunday review. "Where it usually goes" and the per-bill
 * list were dropped.
 */
export function welcome(i: {
  name: string; plan: WeekPlan; allowanceToday: Pence; usualWeek: Pence; questionCount: number;
}): string {
  const { plan } = i;
  const me = `Hey ${displayName(i.name) || 'there'} 👋 I'm Stash:`;
  const from = plan.prorated ? plan.countFrom : plan.weekStart;
  let first: string;
  if (plan.shortfall) {
    first = `${me} your bills come to more than I can see coming in, so I've set your week at ${bold(money(0))} for now.`;
  } else if (plan.prorated && plan.countFrom >= plan.weekEnd) {
    first = `${me} you've got ${bold(`${money(plan.available)} to spend today`)}.`;
  } else if (plan.prorated) {
    first = `${me} you've got ${bold(`${money(plan.available)} to spend for the rest of this week`)}, about ${money(i.allowanceToday)} a day, ${shortWeekday(from)} to ${shortWeekday(plan.weekEnd)}.`;
  } else {
    first = `${me} you've got ${bold(`${money(plan.budget)} to spend this week`)}, about ${money(i.allowanceToday)} a day.`;
  }
  const second = notCountedLine(plan, i.questionCount)
    ?? (plan.tight && !plan.shortfall
      ? `That's tighter than you usually spend (about ${money(i.usualWeek)} a week), so I'll help you stretch it.`
      : 'Text me anytime, like "what can I spend today?", and I\'ll send a recap each Sunday.');
  return `${first}\n${second}`;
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
export function answerAck(i: { before: Pence; after: Pence; note?: string; prorated?: boolean }): string {
  const note = i.note?.trim() ?? '';
  const lead = /^I(?:'ll|\u2019ll| won't| won\u2019t|'ve|\u2019ve| will| have)\b/.test(note) ? `Got it, ${note}` : note ? `Got it. ${note}` : 'Got it.';
  return `${lead} ${weekChange(i.before, i.after, { prorated: i.prorated })}`;
}

// ---------------------------------------------------------------------------
// Daily rhythm
// ---------------------------------------------------------------------------

/**
 * Why an important morning reminder is being sent (task 8.5): ONE short sentence, the reminder's first after "Morning Sam ☀️".
 * Figures from the engine, labels as the bank gives them. `template`: the words for the WhatsApp template's variable, which never
 * carries a plan's label (a label can come from a model): that one says "a plan" instead. Null for 'week_over': today's own line
 * already starts with it ("You're £12 past this week's amount." / "£0 to spend today.").
 */
export function reminderWhy(r: ReminderReason, today: IsoDay, o: { template?: boolean } = {}): string | null {
  switch (r.kind) {
    case 'bill': return `${r.label} ${billAmount(r.amount)} goes out ${dueWhen(r.due, today)}.`;
    case 'week_over': return null;
    case 'week_nearly_gone': return "Heads up, this week's money is nearly used up.";
    case 'pay_not_counted': return `${money(r.amount)} came in from ${cleanIncomeLabel(r.label)}, and I haven't counted it yet.`;
    case 'free_ending': return r.founder ? `Your free founder months end ${r.when}.` : `Your free week ends ${r.when}.`;
    case 'event_today': return o.template ? "You've got a plan on today." : `${r.label} is today.`;
  }
}

export function dailyReminder(i: {
  name: string; day: DayState; billsSoon: { label: string; amount: Pence; due: IsoDay }[]; today: IsoDay;
  heldOver?: { spent: Pence; allowance: Pence };
  /** Set when the reminder is important (scheduler/proactive.ts reminderImportance): its first sentence says why. */
  why?: ReminderReason | null;
  /** `day` was lowered to the money in their current accounts (engine/balanceCap.ts): said in one short line after today's figure. */
  capped?: boolean;
}): string {
  const hello = `Morning ${displayName(i.name) || 'there'} ☀️`;
  const why = i.why ? reminderWhy(i.why, i.today) : null;
  const todays = i.capped ? `${todayLine(i.day, { capped: true })} ${BY_BALANCE}` : todayLine(i.day);
  const lines: string[] = why ? [`${hello} ${why}`, todays] : [`${hello} ${todays}`];
  if (i.heldOver && i.heldOver.spent > i.heldOver.allowance) {
    lines.push(
      `Yesterday you spent ${money(i.heldOver.spent)}, ${money(i.heldOver.spent - i.heldOver.allowance)} over your ${money(i.heldOver.allowance)}. `
      + (smallOver(i.heldOver.spent - i.heldOver.allowance, weekOf(i.day)) ? "No stress, today's amount already takes it into account." : "Today's amount already takes it into account."),
    );
  }
  let soon = [...i.billsSoon].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : b.amount - a.amount));
  // The bill the first sentence names is not said twice.
  const named = i.why?.kind === 'bill' ? i.why : null;
  if (named) {
    const at = soon.findIndex((b) => b.label === named.label && b.amount === named.amount && b.due === named.due);
    if (at >= 0) soon = [...soon.slice(0, at), ...soon.slice(at + 1)];
  }
  for (const b of soon.slice(0, named ? 1 : 2)) {
    lines.push(`${b.label} ${billAmount(b.amount)} goes out ${dueWhen(b.due, i.today)}.`);
  }
  return lines.join('\n');
}

/**
 * `category` (task 12.2, only with a saved category plan on: brain/planTurn.ts overAlertCategory): the plan category of the payment that
 * tipped the day over, with its week so far and its own target, as one more line. Absent: the alert is exactly as before.
 */
export function overAlert(i: { day: DayState; tomorrow: { amount: Pence; days: number } | null; category?: OverAlertCategory }): string {
  const tail = i.category ? `\n${overAlertCategoryLine(i.category)}` : '';
  const d = i.day;
  if (d.overWeek) {
    const budget = d.spentBeforeToday + d.spentToday + d.remainingWeek;
    const plan = i.tomorrow ? 'Keeping the rest of the week light will help.' : 'Next week starts fresh on Monday.';
    return `You've gone ${money(-d.remainingWeek)} past this week's ${money(budget)}.${smallOver(-d.remainingWeek, budget) ? ' No stress, it happens.' : ''}\n${plan}${tail}`;
  }
  const over = Math.max(0, d.spentToday - d.allowanceToday);
  const first = `Heads up: today's ${money(d.spentToday)} is ${money(over)} over your ${money(d.allowanceToday)} for today.${smallOver(over, weekOf(d)) ? ' No stress.' : ''}`;
  const left = `You've got ${moneyLeft(Math.max(0, d.remainingWeek))} left for the week`;
  if (i.tomorrow && i.tomorrow.amount > 0) {
    const per = i.tomorrow.days === 1 ? `about ${money(i.tomorrow.amount)} tomorrow` : `about ${money(i.tomorrow.amount)} a day from tomorrow`;
    return `${first}\n${left}, ${per}.${tail}`;
  }
  return `${first}\n${left}.${tail}`;
}

export function eodRebalance(i: {
  spentToday: Pence; tomorrow: { amount: Pence; days: number } | null; remainingWeek: Pence; overWeek: boolean;
  /** The figures were lowered to the money in their current accounts (engine/balanceCap.ts): said in one short line. */
  capped?: boolean;
}): string {
  const today = `Today: ${money(i.spentToday)}.`;
  const by = i.capped ? ` ${BY_BALANCE}` : '';
  if (i.overWeek || i.remainingWeek < 0) {
    return `${today} You're ${bold(money(-i.remainingWeek))} past this week's amount. Next week starts fresh on Monday.`;
  }
  // (Nothing in the account while the week still has some left: never "that's all of this week's amount".)
  if (i.remainingWeek === 0 && i.capped) return `${today} There's nothing in your account right now, so nothing more to spend until money comes in.`;
  if (i.remainingWeek === 0) {
    return `${today} That's all of this week's amount. Next week starts fresh on Monday.`;
  }
  if (!i.tomorrow || i.tomorrow.days <= 0) {
    return `${today} That's your week done, with ${bold(moneyLeft(i.remainingWeek))} left.${by}`;
  }
  const span = i.tomorrow.days === 1 ? 'for tomorrow' : `for the next ${i.tomorrow.days} days`;
  return `${today} Your new daily amount is ${bold(money(i.tomorrow.amount))} ${span}.${by}`;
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
  let leftExact = false; // (the head says what is left to the penny)
  // Review fix 3 (finding 2): the week's figures exactly as the week's status says them: spent in the house format (money; it was
  // rounded UP here, so "£113 of £162" in the review where the status had said "£112 of £162"), what is left rounded down (moneyLeft,
  // the leftover offer's whole pounds). Money back for things bought before the week is said beside it, never netted into a kind.
  const f = money;
  if (r.budget <= 0) {
    head = `${mine}: ${bold(`${f(r.spent)} spent`)}.`;
  } else if (r.underBudget) {
    // (Merge M3, MR1b F2: the offer can be less than what is left, capped at the goal's room: the head says the week's own left.)
    const leftShown = r.leftoverOffer ? floorToPound(r.left) : r.left >= threshold('whole_figure_from') ? floorToPound(r.left) : r.left;
    // Review fix 4 (L1): spent and left as said add up to the week's amount ("£112 of £162 🎉 £49 left" did not, for £112.40 spent):
    // when the rounded figures would not, both are said to the penny ("£112.40 of £162 🎉 £49.60 left").
    const sums = shown(r.spent) + leftShown === shown(r.budget);
    leftExact = !sums && r.left > 0;
    head = r.left > 0
      ? `${mine}: ${bold(`${sums ? f(r.spent) : formatExact(r.spent)} of ${money(r.budget)}`)} 🎉 ${sums ? money(leftShown) : formatExact(r.left)} left${streak}.`
      : `${mine}: ${bold(`${f(r.spent)} of ${money(r.budget)}`)} 🎉 Spot on${streak}.`;
  } else {
    // (Review fix 4, L1: and spent less the week's amount is the over figure said.)
    const sums = shown(r.spent) - shown(r.budget) === shown(-r.left);
    // (Live findings L9: "no stress" only for a small overshoot, replies.ts overTail.)
    head = `${mine}: ${bold(`${sums ? f(r.spent) : formatExact(r.spent)} of ${money(r.budget)}`)}. ${sums ? money(-r.left) : formatExact(-r.left)} over${overTail(-r.left, r.budget) === ', no stress' ? ', no stress' : ''}.`;
  }
  if (r.moneyBack) head += ` That's after ${f(r.moneyBack)} back for things bought before the week.`;
  lines.push(head);

  if (o.category && r.topCategory?.target !== undefined) {
    // Task 12.2: a saved category plan gives this category its own target (engine/week.ts): the line compares with that.
    lines.push(reviewTargetLine({ category: r.topCategory.category, spent: r.topCategory.spent, target: r.topCategory.target }));
  } else if (o.category && r.topCategory) {
    const c = r.topCategory;
    const band = threshold('about_usual_band');
    const cmp = c.diff > band ? `${money(c.diff)} more than usual` : c.diff < -band ? `${money(-c.diff)} less than usual` : 'about usual';
    lines.push(`${c.category} was ${f(c.spent)}, ${cmp}.`);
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

  if (r.goalPaid) {
    // GOAL_PLAN_ENABLED=1 only (engine/goals.ts settleGoals): what each goal got this week, the first paid first. One goal's line is
    // kept however short the review gets: it is what the week was for.
    const gl = r.goalPaid.slice(0, Math.max(1, o.goals)).map((g) => goalReviewLine(g, o.nameCap));
    if (gl.length > 0) lines.push(gl.join('\n'));
  } else if (o.goals > 0 && r.goalProgress.length > 0) {
    const gl = r.goalProgress.slice(0, o.goals).map((g) => `${cap(g.name)}: ${money(g.saved)} of ${money(g.target)} saved.`);
    lines.push(gl.join('\n'));
  }

  if (r.leftoverOffer) {
    // Merge M2 (XR4-9): one figure for what is left. The offer moves whole pounds; when the head says the left to the penny ("£49.84
    // left"), the offer says what it moves against that same figure ("Move £49 of the £49.84…"), never a second figure for the left.
    // (Merge M3, MR1b F2: an offer capped at the goal's room says what it moves against the same left: "Move £10 of the £49…".)
    const capped = r.leftoverOffer.amount < floorToPound(r.left);
    const what = (leftExact && r.leftoverOffer.amount !== r.left) || capped
      ? `${money(r.leftoverOffer.amount)} of the ${leftExact ? formatExact(r.left) : money(floorToPound(r.left))}` : `the ${money(r.leftoverOffer.amount)}`;
    lines.push('', `Move ${what} you didn't spend into ${cap(r.leftoverOffer.goalName)}?\n1 Yes\n2 Keep it`);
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

/** Hardening C2 (MON-8): the goal leaves nothing of the week to spend. */
export function goalTakesWholeWeek(p: GoalProposal): boolean {
  return p.budgetBefore > 0 && p.budgetAfter <= 0;
}

/**
 * What is left of THIS week, said beside the weekly amount (rehearsal fix 4): "which leaves £79 for the rest of this week". The engine's
 * own remainingWeek; nothing left: "which leaves nothing more to spend this week".
 */
function restOfWeek(left: Pence | undefined): string {
  if (left === undefined) return '';
  return left > 0 ? `, which leaves ${money(left)} for the rest of this week` : ', which leaves nothing more to spend this week';
}

/**
 * `signUp`: a goal named while linking, where the budget message that follows explains a £0 week, so it may still be started.
 * Rehearsal fix 4 (19 Nov live run): "Your week goes from £230 to £190" read as a mistake beside "£119 left this week" (the full weekly
 * amount beside what is left of a week they joined part-way through). It now names the weekly amount, and `leftThisWeek` (the engine's
 * remainingWeek with this goal on) says what that leaves for the rest of THIS week.
 */
/**
 * Terra round 2 (R7): a goal date more than about ten months away says its year ("by 31 Dec 2027"): a bare "31 Dec" read as six weeks off.
 * `weeks` is the proposal's weeks to the date; a nearer date ("by 1 Jun" in November) reads plainly as the next one and stays short.
 */
function goalDay(day: IsoDay, weeks: number): string {
  return weeks > 43 ? `${formatDayMonth(day)} ${day.slice(0, 4)}` : formatDayMonth(day);
}

/**
 * Terra round 2 (R1): "how much do I need to put away each week for that" with a goal read-back open: the read-back's own weekly figure in
 * one line, and what to reply (never the can't-advise line: putting money aside is saving, not investing).
 */
export function goalWeeklyAnswer(p: GoalProposal): string {
  const when = !p.suggested && p.targetDate ? `by ${goalDay(p.targetDate, p.weeks)}`
    : p.weeks > 104 ? `in about ${Math.round(p.weeks / 52)} years` : `in about ${p.weeks} ${p.weeks === 1 ? 'week' : 'weeks'}`;
  const reply = goalTakesWholeWeek(p) ? 'That takes your whole weekly amount, so reply 2 to make it smaller.' : 'Reply 1 to start it.';
  return `${money(p.weeklyContribution)} a week gets you ${money(p.target)} ${when}. ${reply}`;
}

/** Terra round 5 (F3): a goal said only as a pace: how long it runs, and how to change it. */
export function goalPaceNote(pace: { each: Pence; unit: 'week' | 'month' | 'fortnight' }, months: number): string {
  return `I've set it for ${months} months at ${money(pace.each)} a ${pace.unit}. Say a date or a total if you want it different.`;
}

/** `daily` (GOAL_PLAN_ENABLED=1 only): the new weekly amount is said as a day's too, the figure they live by (copy/goalPlan.ts dailyAside). */
export function goalConfirm(p: GoalProposal, o: { signUp?: boolean; leftThisWeek?: Pence; note?: string; daily?: boolean } = {}): string {
  const perDay = o.daily && p.budgetAfter > 0 ? dailyAside(floorToPound(Math.floor(p.budgetAfter / 7))) : '';
  const change = `Your weekly amount goes from ${money(p.budgetBefore)} to ${money(p.budgetAfter)}${perDay} from now on${restOfWeek(o.leftThisWeek)}.`;
  const already = p.saved > 0 ? ` You've already got ${money(p.saved)}.` : '';
  const named = `${p.name}: `; // say which goal, so "£500 by 1 Jun" isn't a mystery in a busy chat
  let first: string;
  if (p.suggested || !p.targetDate) {
    // Hardening C2 (MON-7): over two years is said in years ("about 16 years", never "about 814 weeks").
    const weeks = p.weeks > 104 ? `about ${Math.round(p.weeks / 52)} years` : p.weeks === 1 ? 'about 1 week' : `about ${p.weeks} weeks`;
    first = `${named}${money(p.target)} at ${bold(`${money(p.weeklyContribution)} a week`)} takes ${weeks}. ${change}${already}`;
  } else {
    first = `${named}${money(p.target)} by ${goalDay(p.targetDate, p.weeks)} is ${bold(`${money(p.weeklyContribution)} a week`)}. ${change}${already}`;
  }
  if (o.note) first = `${first}\n${o.note}`;
  // Hardening C2 (MON-8): a goal that takes the whole weekly amount is never offered as "Yes, start it".
  const start = goalTakesWholeWeek(p) && !o.signUp ? '' : '1 Yes, start it\n';
  if (p.tooTight && p.laterDate && p.laterWeekly !== undefined) {
    const later = p.weeks > 43 ? goalDay(p.laterDate, p.weeks) : formatDayMonth(p.laterDate);
    const lead = start ? 'That leaves less than half what you usually spend.' : 'That takes your whole weekly amount.';
    return `${first}\n${lead} ${later} at ${money(p.laterWeekly)} a week is easier.\n`
      + `${start}2 Use ${later} instead\n3 Cancel`;
  }
  if (!start) return `${first}\nThat takes your whole weekly amount.\n2 Make it smaller\n3 Cancel`;
  const tight = p.tooTight ? '\nThat leaves less than half what you usually spend.' : '';
  return `${first}${tight}\n1 Yes, start it\n2 Make it smaller\n3 Cancel`;
}

/**
 * Intent push (20 Nov 2026): "yes" to a goal that would take the whole weekly amount (no "1 Yes, start it" was offered). One line says
 * why it can't start as it is and what to reply, never the same proposal again.
 */
export function goalWholeWeekYes(p: GoalProposal, o: { leftThisWeek?: Pence; daily?: boolean } = {}): string {
  return `That would leave you nothing to spend each week, so I can't start it like that.\n\n${goalConfirm(p, o)}`;
}

export function goalUpdate(i: {
  kind: 'started' | 'added' | 'done' | 'cancelled' | 'kept'; goal?: Goal; amount?: Pence; budgetNow?: Pence;
  /** Rehearsal fix 4: the engine's remainingWeek now, said after the weekly amount on 'started'. */
  leftThisWeek?: Pence;
}): string {
  const name = i.goal?.name ?? 'your goal';
  const week = i.budgetNow !== undefined ? ` Your weekly amount is now ${money(i.budgetNow)}${i.kind === 'started' ? restOfWeek(i.leftThisWeek) : ''}.` : '';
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
      const back = i.budgetNow !== undefined ? ` Your weekly amount is back to ${bold(money(i.budgetNow))}.` : '';
      return `Okay, I've dropped ${name}.${back}`;
    }
    case 'kept': {
      const stays = i.budgetNow !== undefined ? ` Your weekly amount stays ${bold(money(i.budgetNow))}.` : '';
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

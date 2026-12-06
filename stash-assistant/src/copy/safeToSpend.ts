// Copy for SAFE_TO_SPEND_ENABLED (owner request, 3 Dec 2026; figures from brain/safeToSpend.ts): the first look at sign-up, the Monday
// 09:00 week message, the over-the-day note and the figure for a day out. Same rules as every copy file: plain words, short, one '?' at
// most, every figure the engine's, money through format.ts. Pure functions.
//
// The tone the owner asked for: a friend who has the numbers. It never tells anyone off, and it only says "you're still on track" when
// the week's own figures say so (copy/replies.ts overTail: a big dent is said plainly, never waved away).
import type { DayState, Goal, IsoDay, Pence, WeekPlan } from '../types';
import { diffDays, weekdayName } from '../clock';
import { billAmount, bold, CATEGORY_EMOJI, day as fmtDay, displayName, exampleAmount, LIMITS, money, moneyLeft, shortWeekday } from './format';
import { overTail } from './replies';
import { BY_BALANCE } from './balance';
import { biggestUpcoming, type NextPay, type OutingPlan, type Upcoming, type WeekSoFar } from '../brain/safeToSpend';

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** 'today', 'tomorrow', 'on Thu' (this week ahead), 'on Tue 1 Dec' (further off). */
function when(due: IsoDay, today: IsoDay): string {
  const n = diffDays(today, due);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return n < 7 ? `on ${shortWeekday(due)}` : `on ${fmtDay(due)}`;
}

const cap = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

// ---------------------------------------------------------------------------
// Sign-up: the first look
// ---------------------------------------------------------------------------

/** The heading says which days: "Here's last week:", "Here's yesterday (Monday):", "Here's your week so far, Mon to Thu:". */
function soFarHeading(w: WeekSoFar): string {
  if (w.lastWeek) return "Here's last week:";
  if (w.from === w.to) return `Here's yesterday (${weekdayName(w.to)}):`;
  return `Here's your week so far, ${shortWeekday(w.from)} to ${shortWeekday(w.to)}:`;
}

/** The pay line. A pay that moves is said as their average, and that it moves (owner: "on average… we've noticed it fluctuates"). */
export function payLine(p: NextPay, today: IsoDay): string {
  if (p.weekly || !p.on) return `Pay: about ${money(p.amount)} a week on average (it moves around)`;
  return p.varies
    ? `Next pay: about ${money(p.amount)} ${when(p.on, today)} (your average, it moves around)`
    : `Next pay: ${money(p.amount)} ${when(p.on, today)}`;
}

/** "Coming up: Netflix £10.99 on Thu, Rent £850 on Tue 1 Dec and 2 more": the biggest `show` of them, in date order. Null with nothing due. */
export function comingUpLine(list: readonly Upcoming[], today: IsoDay, show: number, nameCap = 24): string | null {
  if (list.length === 0 || show <= 0) return null;
  const named = biggestUpcoming(list, show).map((b) => `${cap(b.label, nameCap)} ${billAmount(b.amount)} ${when(b.due, today)}`);
  const more = list.length - named.length;
  return `Coming up: ${joinList(more > 0 ? [...named, `${more} more`] : named)}`;
}

export interface FirstLook {
  soFar: WeekSoFar;
  pay: NextPay | null;
  upcoming: readonly Upcoming[];
  today: IsoDay;
  plan: WeekPlan;
  allowanceToday: Pence;
  goals: readonly Goal[];
  /** The week is short (plan.shortfall or nothing to spend): `shortText` is the budget part, word for word (copy/linking.ts budget). */
  shortText?: string;
  /** They can send money by text (a UK bank, SEND_MONEY_ENABLED): the tip names it. */
  send: boolean;
  /** The message's last line: the subscription reminder question (copy/linking.ts REMINDER_ASK), when it is being asked. */
  ask?: string;
  /**
   * NOTIFY_PREFS_ENABLED=1 only (owner, 3 Dec 2026: "so the user can know during the onboarding"): the line saying they choose what
   * Stash texts them (copy/notify.ts CHOOSE_AT_SIGNUP). After the tip, before the question; never in a recap asked for later.
   */
  choose?: string;
  /**
   * GOAL_PLAN_ENABLED=1 only, for someone with no goal: how to start one (copy/goalPlan.ts invite). After the tip and the line about
   * choosing texts, before the question; never on a short week (there is nothing to put aside) or in a recap asked for later.
   */
  invite?: string;
  /** Asked for later ("my week so far"): the figures only, with no first-day tip and no question. */
  recap?: true;
  /** The money in their current accounts is less than the week's amount: the lowered figures (brain/safeToSpend.ts weekByBalance). */
  capped?: { week: Pence; perDay: Pence } | null;
}

/** Said whenever a figure was lowered to the money they hold. No amount in it: the balance itself is only said when they ask. */
export { BY_BALANCE };

/** The week's amount and roughly a day's, in one sentence, with what is already set aside. */
export function weekAmountLine(i: Pick<FirstLook, 'plan' | 'allowanceToday' | 'goals' | 'capped'>): string {
  const { plan } = i;
  if (i.capped) {
    const oneDay = (plan.prorated && plan.countFrom >= plan.weekEnd) || i.capped.perDay <= 0;
    return oneDay ? `You can spend about ${bold(money(i.capped.week))} ${plan.prorated && plan.countFrom >= plan.weekEnd ? 'today' : 'this week'}. ${BY_BALANCE}`
      : `You can spend about ${bold(money(i.capped.week))} ${plan.prorated ? 'for the rest of this week' : 'this week'}, roughly ${bold(money(i.capped.perDay))} a day. ${BY_BALANCE}`;
  }
  const active = i.goals.filter((g) => g.status === 'active' && g.weeklyContribution > 0);
  const aside = plan.obligationsWeekly > 0 && active.length > 0 ? ', with your bills and goal money already set aside'
    : plan.obligationsWeekly > 0 ? ', with your bills already set aside'
      : active.length > 0 ? ', with your goal money already set aside' : '';
  if (plan.prorated && plan.countFrom >= plan.weekEnd) return `You can spend about ${bold(money(plan.available))} today${aside}.`;
  const span = plan.prorated ? 'for the rest of this week' : 'this week';
  return `You can spend about ${bold(money(plan.available))} ${span}, roughly ${bold(money(i.allowanceToday))} a day${aside}.`;
}

/** The one tip of the first look: say it before you spend, and (when they can) how to pay someone. No '?', so a question may follow. */
export function firstTip(send: boolean): string {
  const ahead = "Tell me before a night out or a big buy and I'll say what's safe to spend.";
  return send ? `${ahead} To pay someone, just text "send ${exampleAmount(2_000, 'lunch')} to Jay".` : ahead;
}

function firstLookText(i: FirstLook, o: { bills: number; biggest: boolean; sendTip: boolean; nameCap: number; choose?: boolean; invite?: boolean }): string {
  const w = i.soFar;
  const lines = [soFarHeading(w)];
  if (w.spent > 0) {
    const biggest = o.biggest && w.top.length > 0
      ? `. Biggest: ${joinList(w.top.map((t) => `${CATEGORY_EMOJI[t.category] ?? ''} ${t.category} (${money(t.amount)})`.trim()))}`
      : '';
    lines.push(`• ${money(w.spent)} spent day to day${biggest}`);
  } else {
    lines.push('• Nothing spent day to day that I could see');
  }
  if (w.bills > 0) lines.push(`• ${money(w.bills)} went out on bills`);
  if (i.pay) lines.push(`• ${payLine(i.pay, i.today)}`);
  const coming = comingUpLine(i.upcoming, i.today, o.bills, o.nameCap);
  if (coming) lines.push(`• ${coming}`);
  lines.push('');
  const choose = i.choose && !i.recap && o.choose !== false ? i.choose : undefined;
  if (i.shortText) {
    // (A short week ends on its own question, word for word: the line goes before that part, never between it and its question.)
    if (choose) lines.push(choose, '');
    lines.push(i.shortText);
  } else {
    lines.push(weekAmountLine(i));
    if (!i.recap) lines.push(firstTip(i.send && o.sendTip));
    if (choose) lines.push(choose);
    if (i.invite && !i.recap && o.invite !== false) lines.push(i.invite);
    if (i.ask && !i.recap) lines.push(i.ask);
  }
  return lines.join('\n');
}

/**
 * The first look: the days of this week before they joined (what went, on what), their next pay, what is coming out, then the week's
 * amount with roughly a day's and one tip. One message, inside the reply limit: the least needed parts go first when it runs long
 * (a third and second bill, the send example, the biggest kinds, and last of all the line about choosing what Stash texts them).
 */
export function firstLook(i: FirstLook, limit: number = LIMITS.default): string {
  const attempts = [
    { bills: 3, biggest: true, sendTip: true, nameCap: 24 },
    { bills: 2, biggest: true, sendTip: true, nameCap: 20 },
    { bills: 2, biggest: true, sendTip: false, nameCap: 18 },
    { bills: 1, biggest: true, sendTip: false, nameCap: 16 },
    { bills: 1, biggest: false, sendTip: false, nameCap: 14 },
    // (GOAL_PLAN_ENABLED=1: the line about starting a goal goes before the last bill does; a bill coming out matters more today.)
    ...(i.invite ? [{ bills: 1, biggest: false, sendTip: false, nameCap: 14, invite: false }] : []),
    { bills: 0, biggest: false, sendTip: false, nameCap: 14, invite: false },
    // (Last of all, and only when nothing else made room: without the line about choosing what Stash texts them.)
    ...(i.choose ? [{ bills: 0, biggest: false, sendTip: false, nameCap: 14, invite: false, choose: false }] : []),
  ];
  for (const a of attempts) {
    const text = firstLookText(i, a);
    if (text.length <= limit) return text;
  }
  return firstLookText(i, attempts[attempts.length - 1]);
}

// ---------------------------------------------------------------------------
// Monday 09:00: the week ahead
// ---------------------------------------------------------------------------

/** How many Mondays carry the "tell me early" line: said while it is new, not every week for ever. */
export const WEEK_START_TIP_WEEKS = 2;

/**
 * "Morning Sam ☀️ New week: *£230* to spend, about *£32* a day." Then this week's biggest bills (already set aside), and for the first
 * WEEK_START_TIP_WEEKS Mondays the reminder to say plans early. No '?', so the day's queued question may ride on it.
 */
export function weekStart(i: {
  name: string; plan: WeekPlan; allowanceToday: Pence; today: IsoDay; tip: boolean;
  /** The money in their current accounts is less than the week's amount: the lowered figures. */
  capped?: { week: Pence; perDay: Pence } | null;
  /** GOAL_PLAN_ENABLED=1 only: the goal's line (copy/goalPlan.ts mondayLine), after the bills and before the tip. */
  goal?: string;
  /** NOTICING_ENABLED=1 only: a habit that usually comes round this week (copy/noticing.ts dueThisWeek), after the goal and before the tip. */
  habit?: string;
}): string {
  const { plan } = i;
  const hello = `Morning ${displayName(i.name) || 'there'} ☀️ New week:`;
  const lines = [i.capped
    ? `${hello} ${bold(money(i.capped.week))} to spend${i.capped.perDay > 0 ? `, about ${bold(money(i.capped.perDay))} a day` : ''}. ${BY_BALANCE}`
    : `${hello} ${bold(money(plan.available))} to spend, about ${bold(money(i.allowanceToday))} a day.`];
  const bills = [...plan.billsThisWeek].filter((b) => b.due >= i.today).sort((a, b) => b.amount - a.amount || (a.due < b.due ? -1 : 1)).slice(0, 2);
  if (bills.length > 0) {
    const named = bills.map((b) => `${cap(b.label, 24)} ${billAmount(b.amount)} ${when(b.due, i.today)}`);
    lines.push(`Bills this week: ${joinList(named)}, already set aside.`);
  }
  if (i.goal) lines.push(i.goal);
  if (i.habit) lines.push(i.habit);
  if (i.tip) lines.push("If you've got plans this week, tell me early and I'll work out what you can spend.");
  return lines.join('\n');
}

// ---------------------------------------------------------------------------
// Over today's amount
// ---------------------------------------------------------------------------

/** The rest of the week is "still comfortable" when each day left keeps at least this share of the day they just went over. */
export const STILL_COMFORTABLE_SHARE = 0.5;

/**
 * The one note when a day goes over (or the week does). Supportive, and true: "that's fine… you're still on track" only while each day
 * left keeps at least STILL_COMFORTABLE_SHARE of today's amount; a tighter rest of the week is said as it is, with an offer to help;
 * the week itself gone over keeps the house rule (a small overshoot "happens", a big one is said plainly: replies.ts overTail).
 * `tail`: the category line of a saved category plan, when there is one (copy/plan.ts overAlertCategoryLine).
 */
export function overAlert(i: { day: DayState; tomorrow: { amount: Pence; days: number } | null; tail?: string }): string {
  const d = i.day;
  const tail = i.tail ? `\n${i.tail}` : '';
  if (d.overWeek) {
    const budget = d.spentBeforeToday + d.spentToday + d.remainingWeek;
    const head = `Heads up, you're ${money(-d.remainingWeek)} past this week's ${money(budget)}.`;
    if (overTail(-d.remainingWeek, budget) !== ', no stress') return `${head}\nMonday starts fresh, and I can help you plan the days till then.${tail}`;
    return `${head} It happens.\n${i.tomorrow ? 'Keep the rest of the week light and Monday starts fresh.' : 'Monday starts fresh.'}${tail}`;
  }
  const over = Math.max(0, d.spentToday - d.allowanceToday);
  const head = `Heads up, you're ${money(over)} over today's ${money(d.allowanceToday)}`;
  const left = Math.max(0, d.remainingWeek);
  if (!i.tomorrow || i.tomorrow.amount <= 0) {
    if (left > 0) return `${head}, and that's fine. You've still got ${moneyLeft(left)} left for the week.${tail}`;
    return `${head}. That's this week's amount used up, and Monday starts fresh.${tail}`;
  }
  const per = i.tomorrow.days === 1 ? `about ${money(i.tomorrow.amount)} tomorrow` : `about ${money(i.tomorrow.amount)} a day from tomorrow`;
  if (i.tomorrow.amount >= d.allowanceToday * STILL_COMFORTABLE_SHARE) {
    return `${head}, and that's fine.\nI've spread it over the rest of the week: ${per}, so you're still on track.${tail}`;
  }
  return `${head}. It happens.\nThat leaves ${moneyLeft(left)} for the week, ${per}. Text me if you want a hand making it work.${tail}`;
}

// ---------------------------------------------------------------------------
// A day or night out
// ---------------------------------------------------------------------------

/** What their days out have cost, as the sentence's start. */
function habit(p: OutingPlan): string {
  return p.kind === 'meal'
    ? `A meal out usually costs you about ${money(p.typical)}`
    : `Your bigger days out have cost about ${money(p.typical)} over the last 3 months`;
}

/**
 * The figure for a day out, from their own spending and this week's room (brain/safeToSpend.ts outingPlan): what it usually costs
 * them, then what to aim for and what that leaves the other days. Never more than the week can give.
 */
export function outingLine(p: OutingPlan, lead: 'today' | 'tomorrow'): string {
  const others = p.othersEach === null ? null
    : p.otherDays === 1 ? `the last day gets ${money(p.othersEach)}` : `the other ${p.otherDays} days get ${money(p.othersEach)} each`;
  const by = p.byBalance ? ` ${BY_BALANCE}` : '';
  if (p.fits === 'day') return `${habit(p)}, and ${lead === 'today' ? "today's" : "tomorrow's"} ${money(p.usual)} covers that.${by}`;
  if (p.fits === 'stretch') return `${habit(p)}. Go for about ${money(p.aim)} and ${others}, so you're still on track.${by}`;
  if (others === null) return `${habit(p)}. I'd keep it to ${money(p.aim)}, which is ${p.byBalance ? 'what you have to spend' : "what's left of this week"}.${by}`;
  return `${habit(p)}. This week I'd keep it to ${money(p.aim)}, so ${others.replace(' get ', ' still get ').replace(' gets ', ' still gets ')}.${by}`;
}

/** They said they are going out today (or it is too late for the evening-before text): the figure straight away. */
export function outingNow(i: { label: string; plan: OutingPlan; lead: 'today' | 'tomorrow' }): string {
  return i.lead === 'today' ? `Have a good one 🎉 ${outingLine(i.plan, 'today')}` : `${i.label} tomorrow 🎉 ${outingLine(i.plan, 'tomorrow')}`;
}

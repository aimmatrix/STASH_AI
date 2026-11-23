// Reply wording the main copy files lack: "can I afford", the follow-up asks, and
// a few small acknowledgements. Same rules as the rest of copy: pure functions,
// every figure comes in as an argument, one '?' at most, kind tone, no shame words.
import type { Pence } from '../types';
import { floorToPound } from '../money';
import { bold, exampleMoney, money, moneyLeft } from './format';
import { CURRENCY_SYMBOL, formatIn, isDollar } from '../money';
import type { CurrencyCode } from '../types';

const NEXT_WEEK = 'Next week starts fresh on Monday.';

/** 'A £60 jacket' / 'An £80 jacket' / '£60' when there is no label. */
function thing(amount: Pence, label?: string): string {
  const price = money(amount);
  if (!label) return price;
  const pounds = String(Math.round(amount / 100));
  const article = /^(?:8|11|18)/.test(pounds) && amount % 100 === 0 ? 'An' : 'A';
  return `${article} ${price} ${label}`;
}

/**
 * The deterministic answer to "can I afford a £60 jacket this week?".
 * Works from what is left this week and the days left (today included).
 */
export function afford(i: { amount: Pence; label?: string; remainingWeek: Pence; daysLeft: number; leftToday?: Pence; /** spent so far this week, when known and not lowered by a balance cap */ spentWeek?: Pence }): string {
  const left = i.remainingWeek - i.amount;
  const item = thing(i.amount, i.label);
  // Production readiness (R4-4): a £0 week with nothing spent is no "used all of this week's amount": it is explained, as weekStatus does.
  if (i.remainingWeek === 0 && i.spentWeek === 0) {
    const what = i.label ? `${item.charAt(0).toLowerCase()}${item.slice(1)}` : item;
    return `Your week is ${money(0)} for now: your bills come to more than I can see coming in, so ${what} would be on top. Text "why" to see how I worked it out.`;
  }
  if (i.remainingWeek <= 0) {
    // Live 17 Nov (round 6 check): the figure is always said, over or exactly used up.
    const what = i.label ? `${item.charAt(0).toLowerCase()}${item.slice(1)}` : item;
    const where = i.remainingWeek < 0 ? `You're already ${money(-i.remainingWeek)} over this week's amount` : `You've used all of this week's amount`;
    return `${where}, so ${what} would be on top. ${NEXT_WEEK}`;
  }
  if (left < 0) {
    return `That's more than the ${moneyLeft(i.remainingWeek)} you've got left this week. It's your call. ${NEXT_WEEK}`;
  }
  if (left === 0) {
    return `${i.label ? item : `Spending ${item}`} would use up everything you've got left this week.`;
  }
  const perDay = i.daysLeft > 1 ? floorToPound(Math.floor(left / i.daysLeft)) : 0;
  const lead = i.label ? item : `Spending ${item}`;
  // Hardening round 4 (rig R3-T3 PHOTO-12, R3-T1 SPEND-20): checked against what is left today too, and the figures are always said.
  if (i.leftToday !== undefined) {
    const rest = perDay > 0 ? `${bold(moneyLeft(left))} for the rest of the week, about ${money(perDay)} a day` : `${bold(moneyLeft(left))} for the rest of the week`;
    if (i.amount > i.leftToday) return `${lead} is more than the ${moneyLeft(Math.max(0, i.leftToday))} you've got left today, but it fits this week: it would leave you ${rest}.`;
    return `${lead} fits: you've got ${moneyLeft(i.leftToday)} left today. It would leave you ${rest}.`;
  }
  if (perDay > 0) {
    return `${lead} would leave you ${bold(moneyLeft(left))} for the rest of the week, about ${money(perDay)} a day.`;
  }
  return `${lead} would leave you ${bold(moneyLeft(left))} for the rest of the week.`;
}

/**
 * 15 Nov (conversation use cases): a regular cost they asked about ("Can I afford a gym membership?" -> "£40 a month"), checked
 * against the full week they have to spend, since it comes out every week.
 */
export function affordRegular(i: { amount: Pence; per: 'week' | 'month' | 'year'; weekly: Pence; weekBudget: Pence }): string {
  const said = `${money(i.amount)} a ${i.per}`;
  const lead = i.per === 'week' ? said : `${said} is about ${money(i.weekly)} a week`;
  const left = i.weekBudget - i.weekly;
  if (i.weekBudget <= 0 || left < 0) {
    return `${lead}, more than the ${money(Math.max(0, i.weekBudget))} you have to spend each week. It's your call.`;
  }
  return `${lead}, which would leave you ${bold(moneyLeft(left))} a week to spend.`;
}

/**
 * 15 Nov (conversation use cases): something weeks away ("Dubai in 3 weeks" -> "£1000"), spread over the weeks until then and
 * checked against the full week they have to spend, not just what is left of this one.
 */
export function affordSpread(i: {
  amount: Pence; label?: string; weeks: number; perWeek: Pence; weekBudget: Pence;
  /** Hardening round 5 (rig R4-T1 SPEND-21): what is left today and this week, said as the other afford answers say them. */
  now?: { leftToday: Pence; leftWeek: Pence };
}): string {
  const lead = `${i.label ? thing(i.amount, i.label) : `Spending ${money(i.amount)}`} in ${i.weeks} weeks is about ${money(i.perWeek)} a week`;
  const left = i.weekBudget - i.perWeek;
  const now = i.now ? ` You've got ${moneyLeft(Math.max(0, i.now.leftToday))} left today and ${moneyLeft(Math.max(0, i.now.leftWeek))} this week.` : '';
  if (i.weekBudget <= 0 || left < 0) {
    return `${lead}, more than the ${money(Math.max(0, i.weekBudget))} you have to spend each week.${now} It's your call.`;
  }
  return `${lead}, which would leave you ${bold(moneyLeft(left))} a week to spend.${now}`;
}

const CURRENCY_NAME: Record<CurrencyCode, string> = { GBP: 'pounds', NGN: 'naira', CAD: 'Canadian dollars', USD: 'US dollars' };

/**
 * CURRENCY_MISMATCH_REPLY, the one function for it (task 2.4; OWNER QUESTION: this wording and "log nothing" are the build
 * default). A user whose Stash is in one currency typed an amount in the other ('₦500,000' on a pound account, '£20' on a naira
 * one). Nothing is logged, saved or converted: it is shown back ONLY with the sign they typed, and they are asked to send it in
 * their own. FAIL-SAFE: a user's sentence we are unsure of logs nothing and gets one short line.
 */
export function currencyMismatch(i: { typed: CurrencyCode; mine: CurrencyCode; amount: Pence }): string {
  // Both dollars (a Canadian typed 'US$20'): the typed one is shown with its country ('US$20', 'C$20') so it never reads as their own.
  const shown = isDollar(i.typed) && isDollar(i.mine) ? `${i.typed === 'USD' ? 'US' : 'C'}${formatIn(i.typed, i.amount)}` : formatIn(i.typed, i.amount);
  return `Your Stash is in ${CURRENCY_NAME[i.mine]}, so I can't add ${shown}. Send it in ${CURRENCY_SYMBOL[i.mine]}?`;
}

/**
 * AMOUNT_OVER_CAP_REPLY: the amount typed is above the most Stash will log in one go (THRESHOLDS.amount_cap, per currency).
 * Nothing is logged. FAIL-SAFE: a figure we cannot trust logs nothing and gets one short line.
 */
export function amountTooLarge(): string {
  return `That's more than I can log in one go. Try a smaller amount, like ${exampleMoney('lunch')}?`;
}

/** The same refusal for a goal's target (AMOUNT_OVER_CAP_REPLY): nothing is saved. */
export function goalTooLarge(): string {
  return `That's more than I can plan for in one goal. Try a smaller target, like ${exampleMoney('goal')}?`;
}

/** Ask for the weekly amount (a variable-income question answered with "a different amount"). */
export function askWeeklyAmount(): string {
  return 'How much a week should I plan on?';
}

export function amountAgain(): string {
  return `I need an amount, like ${exampleMoney('weekly')}. How much a week should I plan on?`;
}

export function goalTargetAgain(): string {
  return `I need an amount, like ${exampleMoney('goal')}. How much do you want to save?`;
}

/** No '?' anywhere. */
export function goalDateAgain(): string {
  return `I didn't catch a date. Try a month like "March", or reply SKIP.`;
}

/** The lead line when a new question piggybacks on something that just happened. */
export function newThingLead(): string {
  return 'I spotted something new.';
}

export function thanks(): string {
  return "Any time 😊 I'm here whenever you need me.";
}

/** A stray "yes", "no" or number with nothing waiting for it. Terra stress test (20 Nov 2026): a plain okay back, never the help pointer. */
export function noted(): string {
  return 'Okay 👍';
}

export function noGoalYet(): string {
  return `You don't have a goal yet. Text something like "save ${exampleMoney('goal')} for a holiday by March" to start one.`;
}

export function goalNotFound(i: { names: string[] }): string {
  const list = i.names.slice(0, 4).join(', ');
  return `I can't find that goal. You've got ${list}.`;
}

/** The goal was already complete. */
export function goalAlreadyDone(i: { name: string }): string {
  return `${i.name} is already fully saved 🎉`;
}

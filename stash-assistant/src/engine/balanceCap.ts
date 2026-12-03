// Hardening C5 (MON-4): with a known balance (BALANCE_ENABLED=1), "what can I spend today" and "how am I doing" never offer more than the
// money in their current accounts. A card's balance is money owed, never spendable. The figures are only ever LOWERED by this, never
// raised, and the reply says so (copy/balance.ts balanceCapLine). No balance known, the switch off, or another currency: unchanged.
import type { DayState, Pence, UserState, WeekPlan } from '../types';
import { balancesOf } from '../bank/balances';
import { balanceOn } from '../features';
import { floorToPound } from '../money';
import { tomorrowDaily } from './day';
import { privateModeOn } from '../lock/privateMode';

export interface BalanceCap { day: DayState; /** The money in current accounts, when it lowered a figure. */ cap?: Pence }

export function capByBalance(state: UserState, day: DayState, env: Record<string, string | undefined> = process.env): BalanceCap {
  if (!balanceOn(env)) return { day };
  const currency = state.profile.currency ?? 'GBP';
  const rows = balancesOf(state).rows.filter((r) => !r.card && r.currency === currency);
  if (rows.length === 0) return { day };
  const money = Math.max(0, rows.reduce((s, r) => s + r.balance, 0));
  const leftToday = day.allowanceToday - day.spentToday;
  const lowerWeek = day.remainingWeek > money;
  const lowerToday = leftToday > money;
  if (!lowerWeek && !lowerToday) return { day };
  return {
    day: {
      ...day,
      ...(lowerWeek ? { remainingWeek: money } : {}),
      ...(lowerToday ? { allowanceToday: day.spentToday + money } : {}),
    },
    cap: money,
  };
}

/**
 * Live, 3 Dec 2026 ("£485 left this week" in a tip and the morning text, with £37.83 in the bank): what each remaining day gets from
 * tomorrow (engine/day.ts tomorrowDaily), never more than the money in their current accounts spread over those days. `day` is the
 * day as the plan has it; `capped` is capByBalance of it. Not capped: exactly tomorrowDaily.
 */
export function tomorrowByBalance(plan: WeekPlan, day: DayState, capped: BalanceCap): { amount: Pence; days: number } | null {
  const t = tomorrowDaily(plan, day);
  if (!t || capped.cap === undefined) return t;
  return { amount: Math.min(t.amount, Math.max(0, floorToPound(capped.day.remainingWeek / t.days))) as Pence, days: t.days };
}

/**
 * The day as a message Stash sends first says it (the morning text, the evening note, the "gone over" note): capped as an answer is.
 * Never in private mode: what is left is a balance then, a locked topic that only an answer behind its link says, so those messages
 * are as they were.
 */
export function sentDay(state: UserState, day: DayState, env: Record<string, string | undefined> = process.env): BalanceCap {
  return privateModeOn(state, env) ? { day } : capByBalance(state, day, env);
}

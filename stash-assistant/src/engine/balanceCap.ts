// Hardening C5 (MON-4): with a known balance (BALANCE_ENABLED=1), "what can I spend today" and "how am I doing" never offer more than the
// money in their current accounts. A card's balance is money owed, never spendable. The figures are only ever LOWERED by this, never
// raised, and the reply says so (copy/balance.ts balanceCapLine). No balance known, the switch off, or another currency: unchanged.
import type { DayState, Pence, UserState } from '../types';
import { balancesOf } from '../bank/balances';
import { balanceOn } from '../features';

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

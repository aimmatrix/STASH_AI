// "I owe Jay £20" (run 8 task 17.3, owner question 145; OWE_ENABLED=1 only, brain/oweTurn.ts is the only caller). Pure: today, the
// week's figures and the payments are always passed in. Engine figures only, no model.
//
// THE BEST DAY TO PAY. The money a payment uses is the money of the week it lands in, because the bank payment counts as spending in
// that week, once, like any other payment (engine/filters.ts; the owe record itself never counts). The week's figure already has the
// bills set aside (engine/budget.ts: income less bills, goals and the buffer), and Stash holds no bank balance, so "what is left for
// the week" (DayState.remainingWeek, can be negative) is the figure that says whether a payment fits.
//   - today, when paying leaves this week's money at or above zero: "You can pay Jay £20 today and still have £41 for the week.";
//   - "today" (urgent) always wins: today, and Stash says what it does to the week ("puts you £12 over this week");
//   - "this week" and it does not fit today: payday, when the next pay lands later this week (the money is there that day; the week
//     figure is the same whichever day), else today with what it does to the week (any day this week does the same);
//   - "no rush" and it does not fit today: the first later week whose figure holds it (a later week starts with its whole figure);
//     inside that week, payday when the pay lands in it, else its first day (Monday). When no week's figure can hold it (the amount is
//     more than a whole week), payday (else next Monday), saying so.
import type { IncomeStream, IsoDay, OweRecord, Pence, Txn, WeekPlan, DayState } from '../types';
import { addDays } from '../clock';
import { occurrencesBetween } from './week';
import { bankName } from './questions';
import { nameAgreement, payerShape } from './splitMatch';

/** At most this many open records a person (task 17.3: "Limits: 10 open"). */
export const OWE_MAX_OPEN = 10;
/** Payday is looked for this far ahead. */
export const PAYDAY_HORIZON_DAYS = 42;
/** A bank payment out is matched to a record for this long after the record was made. */
export const OWE_MATCH_DAYS = 60;

export type OweNeed = NonNullable<OweRecord['need']>;

export type PayDayChoice =
  /** Fits today: `left` is this week's money after paying. */
  | { kind: 'today_fits'; day: IsoDay; left: Pence }
  /** Today anyway (urgent, or "this week" with no better day): `over` is how far over this week it puts them (> 0). */
  | { kind: 'today_over'; day: IsoDay; over: Pence; need: OweNeed }
  /**
   * A later day. `over`: how far over this week paying TODAY would put them. `payday`: the day is payday. `big`: the amount is more
   * than a whole week's figure, so no week holds it; the easiest day is still named.
   */
  | { kind: 'later'; day: IsoDay; over: Pence; payday: boolean; big: boolean };

/** What is still owed on a record. */
export function oweLeft(r: Pick<OweRecord, 'amountMinor' | 'paidMinor'>): Pence {
  return Math.max(0, r.amountMinor - Math.max(0, r.paidMinor ?? 0));
}

/** The next day a counted income lands after today (within PAYDAY_HORIZON_DAYS), or undefined. */
export function nextPayday(incomes: readonly IncomeStream[], today: IsoDay): IsoDay | undefined {
  let best: IsoDay | undefined;
  for (const s of incomes) {
    if (!s.counted || !s.nextExpected) continue;
    const [first] = occurrencesBetween({ cadence: s.cadence, nextDue: s.nextExpected, ...(s.dayOfMonth !== undefined ? { dayOfMonth: s.dayOfMonth } : {}) },
      addDays(today, 1), addDays(today, PAYDAY_HORIZON_DAYS));
    if (first && (!best || first < best)) best = first;
  }
  return best;
}

/** The best day to pay `amount` (see the top). */
export function bestPayDay(i: {
  amountMinor: Pence; need: OweNeed; today: IsoDay; plan: Pick<WeekPlan, 'weekEnd' | 'budget'>; day: Pick<DayState, 'remainingWeek'>;
  payday: IsoDay | undefined;
}): PayDayChoice {
  const leftToday = i.day.remainingWeek - i.amountMinor;
  if (leftToday >= 0) return { kind: 'today_fits', day: i.today, left: leftToday };
  const over = -leftToday;
  if (i.need === 'today') return { kind: 'today_over', day: i.today, over, need: 'today' };
  const payday = i.payday && i.payday > i.today ? i.payday : undefined;
  if (i.need === 'week') {
    if (payday && payday <= i.plan.weekEnd) return { kind: 'later', day: payday, over, payday: true, big: false };
    return { kind: 'today_over', day: i.today, over, need: 'week' };
  }
  // No rush: the first later week whose figure holds it (every later week starts with the whole weekly figure).
  const nextWeek = addDays(i.plan.weekEnd, 1);
  const inNextWeek = payday && payday >= nextWeek && payday <= addDays(nextWeek, 6) ? payday : undefined;
  if (i.plan.budget >= i.amountMinor) return { kind: 'later', day: inNextWeek ?? nextWeek, over, payday: !!inNextWeek, big: false };
  return { kind: 'later', day: payday ?? nextWeek, over, payday: !!payday, big: true };
}

/**
 * A bank payment OUT that looks like paying this record: exactly what is left, on or after the day the record was made (within
 * OWE_MATCH_DAYS), to a person-shaped name (splitMatch.ts payerShape) that has the friend's first name or its initial as a word
 * (nameAgreement), not one the person said was not it, and not one another record already holds. The newest such, or undefined.
 * It only ever ASKS ("Looks like you paid Jay £20. Mark it done?"): never marked done without a yes.
 */
export function bankPaymentFor(r: OweRecord, txns: readonly Txn[], o: { today: IsoDay; heldByOthers: ReadonlySet<string> }): Txn | undefined {
  const left = oweLeft(r);
  if (left <= 0) return undefined;
  const last = addDays(r.createdDay, OWE_MATCH_DAYS);
  const not = new Set(r.notTxnIds ?? []);
  let best: Txn | undefined;
  for (const t of txns) {
    if (t.amount !== -left || t.type === 'transfer_own' || t.type === 'cash_manual') continue;
    if (t.date < r.createdDay || t.date > o.today || t.date > last || not.has(t.id) || o.heldByOthers.has(t.id)) continue;
    const payee = bankName(t);
    if (payerShape(payee) !== 'person' || nameAgreement(payee, r.name) === 'none') continue;
    if (!best || t.date > best.date) best = t;
  }
  return best;
}

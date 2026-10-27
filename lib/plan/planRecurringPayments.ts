import type { PlanPayment } from '../../components/onboarding/plan/types';
import { planDate } from '../plannedCashflows';
import { getNextCycleDate, type SubscriptionCycle } from '../subscriptionCycle';
import { todayIso } from './planMath';

export interface PlanRecurringPayment {
    id?: string;
    name: string | null;
    amount: number | string | null;
    next_due_date: string | null;
    frequency?: string | null;
    currency_code?: string | null;
    is_bnpl?: boolean | null;
}

/** Reserve every known occurrence, not just the first bill in a long plan.
 * An outstanding next_due_date remains reserved even when overdue. Unknown
 * cadences and finite BNPL rows only establish their next payment; they must
 * not create an invented repeating debt. Foreign amounts are converted with
 * `rates` (foreign code -> home currency); without a known rate they cannot
 * silently be treated as home-currency amounts. Every row is money going out,
 * so a signed (negative) amount reserves its absolute value.
 */
export function planRecurringPayments(
    rows: PlanRecurringPayment[],
    endDate: string,
    currency: string,
    rates: ReadonlyMap<string, number> = new Map(),
): PlanPayment[] {
    if (!planDate(endDate)) throw new Error('Invalid plan end date');
    const payments: PlanPayment[] = [];
    for (const [index, row] of rows.entries()) {
        if (!row.next_due_date) continue;
        let amount = Math.abs(Number(row.amount));
        let due = planDate(row.next_due_date.slice(0, 10));
        if (!due || !Number.isFinite(amount)) throw new Error('Invalid recurring payment');
        if (amount === 0 || todayIso(due) > endDate) continue;
        const code = row.currency_code?.toUpperCase();
        if (code && code !== currency.toUpperCase()) {
            const rate = rates.get(code);
            if (rate == null || !Number.isFinite(rate) || rate <= 0) {
                throw new Error('A recurring payment needs currency conversion');
            }
            amount = Math.round(amount * rate * 100) / 100;
        }
        const frequency = String(row.frequency ?? '').toLowerCase();
        const cycle = frequency === 'fortnightly' ? 'biweekly' : frequency === 'annual' ? 'yearly' : frequency;
        const repeats = !row.is_bnpl && ['weekly', 'biweekly', 'monthly', 'yearly'].includes(cycle);
        const billingDay = due.getDate();
        for (let count = 0; todayIso(due) <= endDate; count++) {
            // Fail closed for corrupt ancient anchors rather than returning a
            // partially reserved plan after hitting a silent loop limit.
            if (count >= 1200) throw new Error('Recurring payment date needs review');
            payments.push({ id: `rp-${row.id ?? index}-${count}`, name: row.name ?? '', amount,
                due: todayIso(due), kind: 'other', source: 'manual' });
            if (!repeats) break;
            due = getNextCycleDate(due, cycle as SubscriptionCycle, billingDay);
        }
    }
    return payments;
}

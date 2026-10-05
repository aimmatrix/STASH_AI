import { parseForecastDate, scheduledOutflowTotal, type ForecastObligation, type ForecastSubscription } from './balanceForecast';
import { roundMoney } from '../constants/Currencies';
import { plannedObligations, type PlannedCashflow } from './plannedCashflows';
import { countsTowardRunway, type RunwayTxn } from './runway';

export interface BillSchedule {
    subscriptions: ForecastSubscription[];
    obligations: ForecastObligation[];
    planned: PlannedCashflow[];
}

/** Keep outstanding bills reserved until paid, including the overdue occurrence. */
export function reserveBills(schedule: BillSchedule, currency: string, end: Date, now = new Date(), txns: RunwayTxn[] = []) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    const obligations = [...schedule.obligations, ...plannedObligations(schedule.planned, currency, now)].map(o => {
        const due = parseForecastDate(o.next_due_date);
        return o.frequency === 'once' && due && due < today
            ? { ...o, next_due_date: localDate(today) } : o;
    });
    // next_due_date is the outstanding occurrence. Preserve that occurrence
    // when overdue, without moving the anchor for subsequent monthly bills.
    const overdue = schedule.subscriptions.flatMap(s => {
        const due = parseForecastDate(s.next_billing_date);
        return due && due < today ? [{ ...s, next_billing_date: localDate(today) }] : [];
    });
    // The overdue BNPL instalment consumes one of the remaining payments.
    const futureSubscriptions = schedule.subscriptions.map(s => {
        const due = parseForecastDate(s.next_billing_date);
        return s.is_bnpl && due && due < today
            ? { ...s, bnpl_installments_paid: (s.bnpl_installments_paid ?? 0) + 1 } : s;
    });
    const overdueObligations = obligations.flatMap(o => {
        const due = parseForecastDate(o.next_due_date);
        return o.frequency !== 'once' && due && due < today
            ? [{ ...o, frequency: 'once', next_due_date: localDate(today) }] : [];
    });
    const reserved = scheduledOutflowTotal(futureSubscriptions, obligations, currency, yesterday, end)
        + (end >= today ? scheduledOutflowTotal(overdue, overdueObligations, currency, yesterday, today) : 0);
    const recorded = new Set(schedule.planned.filter(p => p.direction === 'expense' && p.status === 'recorded' && p.currency_code === currency)
        .map(p => p.transaction_id).filter(Boolean));
    // Auto-billing advances the subscription date. Its ledger entry must also
    // count as a bill payment, or rent consumes the everyday allowance twice.
    const paidToday = txns.filter(t => (recorded.has(t.id) || t.description === `${t.merchant} – auto-billed subscription`)
        && countsTowardRunway(t, currency)
        && new Date(t.created_at).getTime() >= today.getTime() && new Date(t.created_at) <= now)
        .reduce((s, t) => s - Number(t.amount), 0);
    return { reserved: roundMoney(reserved, currency), paidToday: roundMoney(paidToday, currency) };
}

function localDate(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

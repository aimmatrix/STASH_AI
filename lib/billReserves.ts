import { scheduledOutflowTotal, type ForecastObligation, type ForecastSubscription } from './balanceForecast';
import { plannedObligations, type PlannedCashflow } from './plannedCashflows';
import type { RunwayTxn } from './runway';

export interface BillSchedule {
    subscriptions: ForecastSubscription[];
    obligations: ForecastObligation[];
    planned: PlannedCashflow[];
}

/** Due-today and overdue one-offs remain reserved until explicitly matched or cancelled. */
export function reserveBills(schedule: BillSchedule, currency: string, end: Date, now = new Date(), txns: RunwayTxn[] = []) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    const obligations = [...schedule.obligations, ...plannedObligations(schedule.planned, currency)].map(o =>
        o.frequency === 'once' && String(o.next_due_date).slice(0, 10) < localDate(today)
            ? { ...o, next_due_date: localDate(today) } : o);
    const reserved = scheduledOutflowTotal(schedule.subscriptions, obligations, currency, yesterday, end);
    const recorded = new Set(schedule.planned.filter(p => p.direction === 'expense' && p.status === 'recorded' && p.currency_code === currency)
        .map(p => p.transaction_id).filter(Boolean));
    const paidToday = txns.filter(t => recorded.has(t.id) && new Date(t.created_at).getTime() >= today.getTime() && new Date(t.created_at) <= now && Number(t.amount) < 0)
        .reduce((s, t) => s - Number(t.amount), 0);
    return { reserved: Math.round(reserved * 100) / 100, paidToday };
}

function localDate(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

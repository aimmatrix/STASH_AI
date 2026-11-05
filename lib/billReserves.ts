import { parseForecastDate, scheduledOutflowTotal, type ForecastObligation, type ForecastSubscription } from './balanceForecast';
import { roundMoney } from '../constants/Currencies';
import { plannedObligations, type PlannedCashflow } from './plannedCashflows';
import { countsTowardRunway, type RunwayTxn } from './runway';
import { getNextCycleDate, type SubscriptionCycle } from './subscriptionCycle';
import { pickSettlingCharge } from './subscriptionReconcile';
import { seedSpentCharges } from './billSettlements';

export interface BillSchedule {
    subscriptions: ForecastSubscription[];
    obligations: ForecastObligation[];
    planned: PlannedCashflow[];
}

const CYCLES: ReadonlySet<string> = new Set(['weekly', 'biweekly', 'monthly', 'yearly']);

/**
 * A subscription occurrence a posted charge has already PAID is not outstanding.
 * Same rule as safe-to-spend (lib/subscriptionReconcile.ts chargeSettlesOccurrence):
 * same merchant, the bill's amount, dated no earlier than half a cycle before the
 * due date, so a bill paid early, or on an earlier day than today, or paid while
 * overdue, is not reserved AND spent. Each paid occurrence moves the (copied) row on
 * one cycle; one charge pays one occurrence. Returns the rows to reserve and the
 * charges that paid a bill (the runway counts those as bill payments, not everyday spend).
 */
function settlePaidOccurrences(subscriptions: BillSchedule['subscriptions'], txns: RunwayTxn[], currency: string, now: Date) {
    const settled = new Set<RunwayTxn>();
    // The biller's own rows advance the date themselves (and are already counted as bill payments below).
    const charges = txns.filter(t => countsTowardRunway(t, currency) && Number(t.amount) < 0 && !!t.merchant && new Date(t.created_at) <= now
        && t.description !== `${t.merchant} – auto-billed subscription`);
    if (charges.length === 0) return { subscriptions, settled };
    const view = (t: RunwayTxn) => {
        const at = new Date(t.created_at);
        return Number.isNaN(at.getTime()) ? null : { merchant: String(t.merchant), amount: -Number(t.amount), at };
    };
    // Charges an earlier advance already used to settle an occurrence (lib/billSettlements.ts) never settle another.
    const used = seedSpentCharges(charges, view);
    // ...and they were bill payments, so the runway does not charge them to the day as everyday spend.
    used.forEach(c => settled.add(c));
    const advanced = subscriptions.map(s => {
        const amount = Number(s.amount);
        let due = parseForecastDate(s.next_billing_date);
        if (!due || !s.merchant || s.is_active === false || s.is_sample === true || s.is_bnpl === true || !(amount > 0)) return s;
        const rawCycle = String(s.cycle ?? 'monthly').toLowerCase();
        const cycle = (CYCLES.has(rawCycle) ? rawCycle : 'monthly') as SubscriptionCycle;
        const billingDayNum = Number(s.billing_day);
        const billingDay = Number.isFinite(billingDayNum) && billingDayNum >= 1 ? Math.min(31, Math.floor(billingDayNum)) : due.getDate();
        let moved = false;
        for (let guard = 0; guard < 24; guard++) {
            const paidBy = pickSettlingCharge({ merchant: s.merchant, amount, cycle, billing_day: billingDay }, due, charges, used, view);
            if (!paidBy) break;
            used.add(paidBy);
            settled.add(paidBy);
            due = getNextCycleDate(due, cycle, billingDay);
            moved = true;
        }
        return moved ? { ...s, next_billing_date: localDate(due) } : s;
    });
    return { subscriptions: advanced, settled };
}

/** Keep outstanding bills reserved until paid, including the overdue occurrence. */
export function reserveBills(schedule: BillSchedule, currency: string, end: Date, now = new Date(), txns: RunwayTxn[] = []) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today); yesterday.setDate(yesterday.getDate() - 1);
    const { subscriptions: unpaidSubscriptions, settled } = settlePaidOccurrences(schedule.subscriptions, txns, currency, now);
    const obligations = [...schedule.obligations, ...plannedObligations(schedule.planned, currency, now)].map(o => {
        const due = parseForecastDate(o.next_due_date);
        return o.frequency === 'once' && due && due < today
            ? { ...o, next_due_date: localDate(today) } : o;
    });
    // next_due_date is the outstanding occurrence. Preserve that occurrence
    // when overdue, without moving the anchor for subsequent monthly bills.
    const overdue = unpaidSubscriptions.flatMap(s => {
        const due = parseForecastDate(s.next_billing_date);
        return due && due < today ? [{ ...s, next_billing_date: localDate(today) }] : [];
    });
    // The overdue BNPL instalment consumes one of the remaining payments.
    const futureSubscriptions = unpaidSubscriptions.map(s => {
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
    // A typed / scanned charge that paid a tracked bill is a bill payment too (settled above).
    const paidToday = txns.filter(t => (recorded.has(t.id) || settled.has(t) || t.description === `${t.merchant} – auto-billed subscription`)
        && countsTowardRunway(t, currency)
        && new Date(t.created_at).getTime() >= today.getTime() && new Date(t.created_at) <= now)
        .reduce((s, t) => s - Number(t.amount), 0);
    return { reserved: roundMoney(reserved, currency), paidToday: roundMoney(paidToday, currency) };
}

function localDate(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

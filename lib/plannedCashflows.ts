import type { ForecastIncomeEvent, ForecastObligation } from './balanceForecast';

export interface PlannedCashflow {
    id: string;
    label: string;
    direction: 'income' | 'expense';
    source: 'student_finance' | 'wages' | 'bursary' | 'family' | 'rent' | 'bill' | 'other';
    amount: number | null;
    currency_code: string;
    due_date: string;
    status: 'planned' | 'recorded' | 'cancelled';
    transaction_id?: string | null;
    origin_key?: string | null;
}

/** Strict calendar date; unlike Date.parse, rejects 31 February. */
export function planDate(value: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!m) return null;
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

/**
 * An unconfirmed ESTIMATE of a commitment, not one the person dated: the six-habit
 * onboarding answers "do you pay rent?" without asking the day, so what it saves is a
 * reserve for the plan window, dated at the payday (lib/plan/planPersist). The table has
 * no recurrence, estimate or expiry column, so the estimate says what it is in its
 * origin_key, and every reader goes through pendingCashflows below.
 */
export const ESTIMATE_ORIGIN_PREFIX = 'weekly-plan:estimate:';

export function isEstimatedCashflow(row: Pick<PlannedCashflow, 'origin_key'>): boolean {
    return typeof row.origin_key === 'string' && row.origin_key.startsWith(ESTIMATE_ORIGIN_PREFIX);
}

/**
 * An estimate whose date has passed: the window it was made for is over, so nothing may
 * reserve it (or mark it) any more. The one predicate behind pendingCashflows and the
 * calendar marks.
 */
export function isExpiredEstimate(row: Pick<PlannedCashflow, 'origin_key' | 'due_date'>, now = new Date()): boolean {
    const due = planDate(row.due_date);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return isEstimatedCashflow(row) && !!due && due < today;
}

/**
 * The origin_key a row keeps when the person saves an edit. Only choosing a DATE confirms
 * an estimate (the date was a guess, the payday; a date they picked is theirs): the row
 * then stops being an estimate and behaves like any dated commitment. Changing only the
 * name or the amount confirms nothing, so the estimate, and its expiry, stay.
 */
export function originKeyAfterEdit(existing: Pick<PlannedCashflow, 'origin_key' | 'due_date'>, nextDueDate: string): string | null | undefined {
    return nextDueDate !== existing.due_date && isEstimatedCashflow(existing) ? null : existing.origin_key;
}

/**
 * Rows that still count. A dated commitment stays until it is recorded or cancelled
 * (an unpaid overdue one keeps being reserved). An estimate is reserved up to its date,
 * the end of the plan window it was made for, and never after: it was a guess for that
 * window, and nothing the person confirmed, so it must not outlive it as an overdue
 * obligation that keeps reducing the allowance.
 */
export function pendingCashflows(rows: PlannedCashflow[], currency: string, now = new Date()): PlannedCashflow[] {
    return rows.filter(r => (r.status === 'planned' || (r.status === 'recorded' && !r.transaction_id)) && r.currency_code === currency
        && planDate(r.due_date) && !isExpiredEstimate(r, now));
}

/** The dates the calendar marks for planned money (money in as a payday, money out as a bill), without expired estimates. */
export function plannedCashflowMarks(rows: PlannedCashflow[], currency: string, now = new Date()): { date: string; kind: 'payday' | 'subscription' }[] {
    return rows
        .filter(r => r.status === 'planned' && r.currency_code === currency && !isExpiredEstimate(r, now))
        .map(r => ({ date: r.due_date, kind: r.direction === 'income' ? 'payday' as const : 'subscription' as const }));
}

export function nextFundingDate(rows: PlannedCashflow[], currency: string, now = new Date()): Date | null {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return pendingCashflows(rows, currency, now)
        .filter(r => r.direction === 'income')
        .map(r => planDate(r.due_date)!)
        .filter(d => d > today)
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
}

export function plannedIncomeEvents(rows: PlannedCashflow[], currency: string, now = new Date()): ForecastIncomeEvent[] {
    return pendingCashflows(rows, currency, now).filter(r => r.direction === 'income' && Number(r.amount) > 0)
        .map(r => ({ date: r.due_date, amount: Number(r.amount), label: r.label, confidence: 'expected' }));
}

export function plannedObligations(rows: PlannedCashflow[], currency: string, now = new Date()): ForecastObligation[] {
    return pendingCashflows(rows, currency, now).filter(r => r.direction === 'expense')
        .map(r => ({ name: r.label, total_amount: r.amount, next_due_date: r.due_date, frequency: 'once', currency_code: currency, is_active: true }));
}

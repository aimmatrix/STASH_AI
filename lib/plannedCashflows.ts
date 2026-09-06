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

export function pendingCashflows(rows: PlannedCashflow[], currency: string): PlannedCashflow[] {
    return rows.filter(r => (r.status === 'planned' || (r.status === 'recorded' && !r.transaction_id)) && r.currency_code === currency && planDate(r.due_date));
}

export function nextFundingDate(rows: PlannedCashflow[], currency: string, now = new Date()): Date | null {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return pendingCashflows(rows, currency)
        .filter(r => r.direction === 'income')
        .map(r => planDate(r.due_date)!)
        .filter(d => d > today)
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
}

export function plannedIncomeEvents(rows: PlannedCashflow[], currency: string): ForecastIncomeEvent[] {
    return pendingCashflows(rows, currency).filter(r => r.direction === 'income' && Number(r.amount) > 0)
        .map(r => ({ date: r.due_date, amount: Number(r.amount), label: r.label, confidence: 'expected' }));
}

export function plannedObligations(rows: PlannedCashflow[], currency: string): ForecastObligation[] {
    return pendingCashflows(rows, currency).filter(r => r.direction === 'expense')
        .map(r => ({ name: r.label, total_amount: r.amount, next_due_date: r.due_date, frequency: 'once', currency_code: currency, is_active: true }));
}

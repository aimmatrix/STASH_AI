import type { PayFrequency } from '../utils/paydayLogic';

export type IncomePayType = 'fixed' | 'hourly';

/** Average monthly gross income used by budgets and projections only. */
export function estimateHourlyMonthlyIncome(hourlyRate: number, averageWeeklyHours: number): number {
    if (!Number.isFinite(hourlyRate) || !Number.isFinite(averageWeeklyHours)) return 0;
    return Math.max(0, hourlyRate) * Math.max(0, averageWeeklyHours) * 4.333;
}

/** Estimated single paycheck. Actual hourly pay is always based on confirmed hours. */
export function estimateHourlyPaycheck(
    hourlyRate: number,
    averageWeeklyHours: number,
    frequency: PayFrequency,
): number {
    const weekly = Math.max(0, hourlyRate) * Math.max(0, averageWeeklyHours);
    if (!Number.isFinite(weekly)) return 0;

    switch (frequency) {
        case 'weekly': return weekly;
        case 'biweekly': return weekly * 2;
        case 'monthly': return weekly * 4.333;
        case 'ondemand': return 0;
        default: return 0;
    }
}

export function calculateConfirmedHourlyPay(hourlyRate: number, actualHours: number): number {
    if (!Number.isFinite(hourlyRate) || !Number.isFinite(actualHours)) return 0;
    return Math.round(Math.max(0, hourlyRate) * Math.max(0, actualHours) * 100) / 100;
}

export function isHourlyPayType(value: unknown): boolean {
    return String(value ?? '').trim().toLowerCase() === 'hourly';
}

export function hoursPromptDate(payday: Date, leadDays = 1): Date {
    const safeLeadDays = Number.isFinite(leadDays) ? Math.max(0, Math.floor(leadDays)) : 1;
    return new Date(payday.getFullYear(), payday.getMonth(), payday.getDate() - safeLeadDays);
}

// lib/obligationMath.ts
//
// Client-side mirror of obligation_monthly_needed() in Postgres.
// Keep in sync with supabase/migrations/20260527000000_obligation_monthly_by_frequency.sql

import type { ObligationFrequency } from '../hooks/useObligations';
import { roundMoney } from '../constants/Currencies';

function monthsUntilDue(nextDueDateIso: string, today = new Date()): number {
    const start = new Date(today);
    start.setHours(0, 0, 0, 0);
    const due = new Date(nextDueDateIso);
    due.setHours(0, 0, 0, 0);
    const months =
        (due.getFullYear() - start.getFullYear()) * 12 +
        (due.getMonth() - start.getMonth());
    return Math.max(0, months);
}

function sinkingMonthly(totalAmount: number, monthsUntil: number, currency: string): number {
    const divisor = Math.max(1, monthsUntil);
    return round2(totalAmount / divisor, currency);
}

function frequencyMonthly(totalAmount: number, frequency: ObligationFrequency, currency: string): number | null {
    switch (frequency) {
        case 'weekly':
            return round2((totalAmount * 52) / 12, currency);
        case 'monthly':
            return round2(totalAmount, currency);
        case 'quarterly':
            return round2(totalAmount / 3, currency);
        case 'semi_annual':
            return round2(totalAmount / 6, currency);
        case 'yearly':
            return null;
        default:
            return null;
    }
}

function round2(n: number, currency: string = 'GBP'): number {
    return roundMoney(n, currency);
}

/** Monthly set-aside for one obligation (matches DB RPC). */
export function obligationMonthlyNeeded(
    totalAmount: number,
    frequency: ObligationFrequency,
    nextDueDateIso: string,
    today?: Date,
    currency: string = 'GBP',
): number {
    if (!(totalAmount > 0)) return 0;

    const months = monthsUntilDue(nextDueDateIso, today);
    const sinking = sinkingMonthly(totalAmount, months, currency);
    const fromFrequency = frequencyMonthly(totalAmount, frequency, currency);

    if (frequency === 'yearly' || fromFrequency == null) {
        return sinking;
    }

    return Math.max(fromFrequency, sinking);
}

export function defaultDueDateForFrequency(
    frequency: ObligationFrequency,
    from = new Date(),
): Date {
    const d = new Date(from);
    d.setHours(0, 0, 0, 0);
    switch (frequency) {
        case 'weekly':
            d.setDate(d.getDate() + 7);
            break;
        case 'monthly':
            d.setMonth(d.getMonth() + 1);
            break;
        case 'quarterly':
            d.setMonth(d.getMonth() + 3);
            break;
        case 'semi_annual':
            d.setMonth(d.getMonth() + 6);
            break;
        case 'yearly':
        default:
            d.setMonth(d.getMonth() + 12);
            break;
    }
    return d;
}

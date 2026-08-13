// One-line "how much, how often" for the dashboard hero and similar surfaces.
// Pure — no I/O — so it can be unit-tested without RN.

import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import {
    getOrdinalSuffix,
    isIrregularFrequency,
    toAppPayFrequency,
} from '../utils/paydayLogic';

function parseDate(value: Date | string | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    const dateOnly = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnly) {
        return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function money(amount: number, currencyCode: string): string {
    return formatMoney(amount, (currencyCode || 'USD') as CurrencyCode);
}

/** Per-period figure for display. Prefers the raw amount the user typed. */
export function amountPerPeriod(opts: {
    incomeAmount?: number | null;
    monthlyIncome?: number | null;
    payFrequency?: string | null;
}): number {
    const raw = Number(opts.incomeAmount) || 0;
    if (raw > 0) return raw;
    const monthly = Number(opts.monthlyIncome) || 0;
    if (monthly <= 0) return 0;
    const freq = toAppPayFrequency(opts.payFrequency);
    if (freq === 'weekly') return monthly / 4.333;
    if (freq === 'biweekly') return monthly / 2.166;
    return monthly;
}

/**
 * Short cadence line, or null when there's nothing useful to say
 * (irregular + no estimate — the stretch hint covers that case).
 *
 * Examples:
 *   £50 every Friday
 *   £50 every other Friday
 *   £2,000 on the 25th
 *   about £1,200/month · log when it lands
 *   Usually Fridays
 */
export function formatIncomeCadenceLine(input: {
    incomeAmount?: number | null;
    monthlyIncome?: number | null;
    payFrequency?: string | null;
    nextPayday?: Date | string | null;
    payDay?: number | null;
    currencyCode: string;
}): string | null {
    const monthly = Number(input.monthlyIncome) || 0;
    const perPeriod = amountPerPeriod(input);
    const freq = toAppPayFrequency(input.payFrequency);
    const next = parseDate(input.nextPayday ?? null);
    const payDay = Number(input.payDay) || next?.getDate() || 0;
    const code = input.currencyCode;

    if (isIrregularFrequency(input.payFrequency)) {
        const estimate = monthly > 0 ? monthly : perPeriod;
        if (estimate <= 0) return null;
        return `about ${money(estimate, code)}/month · log when it lands`;
    }

    if (freq === 'weekly' || freq === 'biweekly') {
        const weekday = next
            ? next.toLocaleDateString('en-GB', { weekday: 'long' })
            : null;
        const every = freq === 'weekly' ? 'every' : 'every other';
        if (perPeriod > 0 && weekday) return `${money(perPeriod, code)} ${every} ${weekday}`;
        if (weekday) return `Usually ${weekday}s`;
        if (perPeriod > 0) {
            return freq === 'weekly'
                ? `${money(perPeriod, code)} every week`
                : `${money(perPeriod, code)} every other week`;
        }
        return null;
    }

    const ordinal = payDay > 0 ? getOrdinalSuffix(payDay) : null;
    if (perPeriod > 0 && ordinal) return `${money(perPeriod, code)} on the ${ordinal}`;
    if (ordinal) return `Usually the ${ordinal}`;
    if (perPeriod > 0) return `${money(perPeriod, code)}/month`;
    return null;
}

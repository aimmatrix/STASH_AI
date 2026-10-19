// lib/billsTimeline.ts
//
// Pure helpers for the Bills & Subscriptions screen: merge subscriptions and
// bills into ONE list ordered by due date and bucket it into "This week",
// "Later in <month>", "<Month>". Kept free of React so it is unit-testable.

export type BillsTimelineKind = 'subscription' | 'bill';

export interface BillsTimelineItem<T = unknown> {
    key: string;
    kind: BillsTimelineKind;
    name: string;
    amount: number;
    currencyCode: string;
    /** Local calendar date of the next charge. */
    date: Date;
    /** Whole calendar days from `today` to `date` (negative = overdue). */
    days: number;
    source: T;
}

export interface BillsTimelineGroup<T = unknown> {
    /** 'week' | 'later-this-month' | 'YYYY-MM' — stable key, not display copy. */
    id: string;
    /** For month groups, a date inside that month so the caller can format it. */
    monthDate: Date | null;
    items: BillsTimelineItem<T>[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Whole calendar days between two local dates, DST-safe (never ceil ms). */
export function calendarDaysBetween(from: Date, to: Date): number {
    const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
    const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
    return Math.round((b - a) / DAY_MS);
}

export function makeTimelineItem<T>(
    base: Omit<BillsTimelineItem<T>, 'days' | 'date'> & { date: Date },
    today: Date,
): BillsTimelineItem<T> {
    const date = startOfDay(base.date);
    return { ...base, date, days: calendarDaysBetween(startOfDay(today), date) };
}

export function groupBillsTimeline<T>(
    items: BillsTimelineItem<T>[],
    today: Date,
): BillsTimelineGroup<T>[] {
    const sorted = [...items].sort((a, b) => a.date.getTime() - b.date.getTime());
    const groups: BillsTimelineGroup<T>[] = [];
    const byId = new Map<string, BillsTimelineGroup<T>>();
    const thisMonth = today.getFullYear() * 12 + today.getMonth();

    for (const item of sorted) {
        let id: string;
        let monthDate: Date | null = null;
        if (item.days <= 6) {
            id = 'week';
        } else {
            const m = item.date.getFullYear() * 12 + item.date.getMonth();
            if (m === thisMonth) {
                id = 'later-this-month';
            } else {
                id = `${item.date.getFullYear()}-${String(item.date.getMonth() + 1).padStart(2, '0')}`;
            }
            monthDate = item.date;
        }
        let group = byId.get(id);
        if (!group) {
            group = { id, monthDate, items: [] };
            byId.set(id, group);
            groups.push(group);
        }
        group.items.push(item);
    }
    return groups;
}

/** Sum of what leaves from today up to `windowDays` ahead, one currency only. Overdue rows are excluded: they are usually stale dates, not money leaving this week. */
export function dueWithin<T>(
    items: BillsTimelineItem<T>[],
    windowDays: number,
    currencyCode: string,
): number {
    return items
        .filter(i => i.currencyCode === currencyCode && i.days >= 0 && i.days <= windowDays)
        .reduce((sum, i) => sum + i.amount, 0);
}

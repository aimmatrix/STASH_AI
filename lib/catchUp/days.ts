// lib/catchUp/days.ts
//
// Calendar-day helpers for check-ins. Pure (Intl + utils/calendarDays only).
//
// A check-in's day is the LOCAL calendar day, in the zone, when the person did
// it. It is computed ONCE at capture and stored as a 'YYYY-MM-DD' key, then only
// ever handled as a key: week buckets and "is this today" are exact day-number
// arithmetic (utils/calendarDays.ts), never Math.ceil on milliseconds, so the
// 25-hour autumn day, the 23-hour spring day and a flight across zones cannot
// move a stored check-in to another day.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The device's IANA zone, or 'UTC' only if the runtime cannot say. */
export function deviceTimeZone(): string {
    try {
        const tz = new Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (typeof tz === 'string' && tz.length > 0 && tz.length <= 64) return tz;
    } catch {
        // fall through
    }
    return 'UTC';
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat | null {
    const cached = formatters.get(timeZone);
    if (cached) return cached;
    try {
        const f = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
        formatters.set(timeZone, f);
        return f;
    } catch {
        return null; // unknown zone
    }
}

function pad(n: number, width: number): string {
    return String(n).padStart(width, '0');
}

/** 'YYYY-MM-DD' from the Date's own LOCAL getters (the device zone). */
export function deviceLocalDayKey(at: Date): string {
    return `${pad(at.getFullYear(), 4)}-${pad(at.getMonth() + 1, 2)}-${pad(at.getDate(), 2)}`;
}

/**
 * The calendar day of `at` as seen in `timeZone` ('YYYY-MM-DD'). An unknown zone
 * (or a runtime with no zone data) falls back to the device's local day, which
 * is what the person is looking at anyway. Omit `timeZone` for the device zone.
 */
export function localDayKey(at: Date, timeZone?: string): string {
    if (!timeZone) return deviceLocalDayKey(at);
    const f = formatterFor(timeZone);
    if (!f) return deviceLocalDayKey(at);
    try {
        const parts = f.formatToParts(at);
        const get = (type: string) => parts.find(p => p.type === type)?.value;
        const y = get('year');
        const m = get('month');
        const d = get('day');
        if (y && m && d) return `${pad(Number(y), 4)}-${pad(Number(m), 2)}-${pad(Number(d), 2)}`;
    } catch {
        // fall through
    }
    return deviceLocalDayKey(at);
}

/** True for a real calendar date written 'YYYY-MM-DD' (nothing after it). */
export function isDayKey(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayNumberFromKey(value) !== null;
}

/** A day key moved by whole calendar days. null for a key that is not a real date. */
export function addDaysToKey(key: string, days: number): string | null {
    const n = dayNumberFromKey(key);
    return n === null ? null : dayKeyFromNumber(n + days);
}

/** Position in the week, Monday = 0 … Sunday = 6. 1970-01-01 was a Thursday. */
function mondayIndex(dayNum: number): number {
    return (((dayNum + 3) % 7) + 7) % 7;
}

/** The Monday on or before `key`. null for an invalid key. */
export function weekStartKey(key: string): string | null {
    const n = dayNumberFromKey(key);
    return n === null ? null : dayKeyFromNumber(n - mondayIndex(n));
}

/** The seven keys of the Monday–Sunday week containing `key`. [] for an invalid key. */
export function weekDayKeys(key: string): string[] {
    const n = dayNumberFromKey(key);
    if (n === null) return [];
    const start = n - mondayIndex(n);
    return Array.from({ length: 7 }, (_, i) => dayKeyFromNumber(start + i));
}

/**
 * Milliseconds until the next LOCAL midnight of `now`'s device zone. Built from
 * the next day's local midnight, so a 23- or 25-hour day is the right length.
 * Never below 1 s (a timer that fires at 0 would spin).
 */
export function msUntilNextLocalMidnight(now: Date): number {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
    return Math.max(1000, Math.min(next.getTime() - now.getTime(), MS_PER_DAY + 3600 * 1000));
}

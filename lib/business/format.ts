// Plain-English dates for the business website and the template explainer.
//
// Pure — no React, no supabase, no react-native. Day keys only: the weekday
// comes from the key's UTC day number, so no time zone or clock change moves it.

import { dayNumberFromKey } from '../../utils/calendarDays';
import type { DayKey } from './types';

const WEEKDAYS = ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed']; // day 0 (1 Jan 1970) was a Thursday
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-11-04' → 'Wed 4 Nov'. Returns the key unchanged if it is not a real date. */
export function formatDayKey(key: DayKey, opts: { year?: boolean } = {}): string {
    const n = dayNumberFromKey(key);
    if (n === null) return key;
    const weekday = WEEKDAYS[((n % 7) + 7) % 7];
    const [y, m, d] = key.slice(0, 10).split('-').map(Number);
    return `${weekday} ${d} ${MONTHS[m - 1]}${opts.year ? ` ${y}` : ''}`;
}

/** Days from one key to another, as "today", "tomorrow", "in 5 days", "3 days ago". */
export function relativeDays(from: DayKey, to: DayKey): string {
    const a = dayNumberFromKey(from);
    const b = dayNumberFromKey(to);
    if (a === null || b === null) return '';
    const diff = b - a;
    if (diff === 0) return 'today';
    if (diff === 1) return 'tomorrow';
    if (diff === -1) return 'yesterday';
    return diff > 0 ? `in ${diff} days` : `${-diff} days ago`;
}

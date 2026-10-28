import { dayKeyFromNumber, dayNumberFromKey, localDayNumber } from '../../utils/calendarDays';
import type { DayKey } from '@business';

/** Today in the browser's own calendar, as a day key. */
export function todayKey(): DayKey {
    return dayKeyFromNumber(localDayNumber(new Date()));
}

export function addDays(key: DayKey, days: number): DayKey {
    const n = dayNumberFromKey(key);
    return n === null ? key : dayKeyFromNumber(n + days);
}

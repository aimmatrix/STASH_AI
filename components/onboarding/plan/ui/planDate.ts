// components/onboarding/plan/ui/planDate.ts
//
// How the plan flow writes a date. Pure (no React, no native module), so the
// date sheet and the month grid can format a day without loading the calendar
// component and its haptics.

/** "Friday 30 October", or "Friday 1 January 2027" when the year is not today's. */
export function formatPlanDate(iso: string, language: string, today: string): string {
    const date = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(date.getTime())) return iso;
    const withYear = iso.slice(0, 4) !== today.slice(0, 4);
    try {
        return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
            weekday: 'long', day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}),
        }).format(date);
    } catch {
        return iso;
    }
}

/** "Fri 6 Nov" (or "6 Nov" without the weekday): the short form for a pinned summary or a row subtitle. */
export function formatPlanDateShort(iso: string, language: string, withWeekday = true): string {
    const date = new Date(`${iso}T12:00:00`);
    if (Number.isNaN(date.getTime())) return iso;
    try {
        return new Intl.DateTimeFormat(language === 'en' ? 'en-GB' : language, {
            ...(withWeekday ? { weekday: 'short' as const } : {}), day: 'numeric', month: 'short',
        }).format(date);
    } catch {
        return iso;
    }
}

// lib/moneyStretch/dates.ts
//
// Display-only date text for the Money Stretch sheets. Built from a key's own
// parts (or a local Date), never via toISOString, so no time zone can move a day.
// Kept apart from lib/stretchDateFormat.ts (the hero's short "19 Nov") because the
// sheets read better with the month spelled out.

function locale(language: string): string {
    return language === 'en' ? 'en-GB' : language;
}

function localDateFromKey(key: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
}

/** 'YYYY-MM-DD' as "19 November" (localized). An unreadable key is handed back as-is. */
export function formatOfferDate(key: string, language: string = 'en'): string {
    const d = localDateFromKey(key);
    if (!d) return key;
    try {
        return new Intl.DateTimeFormat(locale(language), { day: 'numeric', month: 'long' }).format(d);
    } catch {
        return key;
    }
}

/** A local Date as "Thu 19 Nov" (localized), for echoing the chosen day back. */
export function formatPickedDate(date: Date, language: string = 'en'): string {
    try {
        return new Intl.DateTimeFormat(locale(language), { weekday: 'short', day: 'numeric', month: 'short' }).format(date);
    } catch {
        return date.toDateString();
    }
}

/**
 * A local Date as 'YYYY-MM-DD' (never via toISOString, which shifts by the UTC offset).
 * Same output as lib/stretchHorizon.stretchDateKey, kept here so a component can use it
 * without importing utils/payCycle (and with it expo-calendar).
 */
export function localDateKey(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

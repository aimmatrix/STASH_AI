// Display-only date formatting for the stretch end date. Its own file, not
// lib/stretchHorizon.ts, so a component can import it without pulling in
// utils/payCycle (and with it expo-calendar).

/**
 * A stored 'YYYY-MM-DD' end date as a short localized day and month ("19 Nov").
 * Built from the key's own parts, so no time zone can move it a day. An unreadable
 * key comes back as-is rather than "Invalid Date".
 */
export function formatStretchEndDate(key: string, locale: string = 'en'): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(key);
    if (!m) return key;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (Number.isNaN(d.getTime())) return key;
    try {
        return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, { day: 'numeric', month: 'short' }).format(d);
    } catch {
        return key;
    }
}

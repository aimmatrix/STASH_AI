/** Distance between local calendar dates, independent of DST and elapsed hours. */
export function calendarDaysBetween(from: string, to: string): number {
    const ordinal = (iso: string) => {
        const [year, month, day] = iso.split('-').map(Number);
        return Date.UTC(year, month - 1, day) / 86_400_000;
    };
    return ordinal(to) - ordinal(from);
}

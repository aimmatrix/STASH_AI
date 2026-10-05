// lib/localDay.ts
//
// The user's LOCAL calendar day, as a stable string key, plus the ms until the
// next local midnight. The safe-to-spend figure is a per-local-day quantity (it
// rolls at local midnight), so anything that caches or displays it — the offline
// dashboard cache, the home-screen widget, the foreground/midnight refetch —
// compares day keys rather than elapsed time (audit B4/B8, 2026-09-29).

/** 'YYYY-MM-DD' in the device's local time zone. */
export function localDayKey(date: Date = new Date()): string {
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${mm}-${dd}`;
}

/** True when both instants fall on the same local calendar day. */
export function isSameLocalDay(a: Date | number, b: Date | number): boolean {
    return localDayKey(new Date(a)) === localDayKey(new Date(b));
}

/** Milliseconds from `now` to the start of the next local day (always > 0).
 *  Built from calendar parts, so a 23h/25h DST day is handled by the platform. */
export function msUntilNextLocalMidnight(now: Date = new Date()): number {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return Math.max(1, next.getTime() - now.getTime());
}

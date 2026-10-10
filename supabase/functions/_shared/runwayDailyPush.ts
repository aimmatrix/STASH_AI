// Pure parts of notify-runway-daily's send gate. No Deno, no I/O, so jest can import it.
//
// The cron fires HOURLY (10 * * * *), so without a gate a user with an active runway
// would be pushed 24 times a day once the flag is flipped. Two rules keep it to one:
//   1. Hour gate: a user can only be pushed in the cron runs that land in their LOCAL
//      08:00-10:59 window. The first run in the window sends; the later two exist only
//      as retries when the first was missed (cron outage) or Expo rejected the lot.
//   2. Dedupe: one push per user per local calendar day, claimed in
//      public.runway_daily_push_log (unique user_id + local_date) before sending,
//      so a retry, an overlapping run or a second sender cannot repeat it.

/** First and last local hour (0-23, inclusive) in which the daily runway push may go. */
export const RUNWAY_PUSH_FIRST_LOCAL_HOUR = 8;
export const RUNWAY_PUSH_LAST_LOCAL_HOUR = 10;

const HOUR_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function hourFormatter(zone: string): Intl.DateTimeFormat {
    const cached = HOUR_FORMATTERS.get(zone);
    if (cached) return cached;
    let fmt: Intl.DateTimeFormat;
    try {
        fmt = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' });
    } catch {
        // Unknown zone name: behave like a user with no timezone (UTC), never throw in a cron.
        fmt = HOUR_FORMATTERS.get('UTC') ?? new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', hourCycle: 'h23' });
        HOUR_FORMATTERS.set('UTC', fmt);
    }
    HOUR_FORMATTERS.set(zone, fmt);
    return fmt;
}

/** The hour of day (0-23) `date` falls in, in `tz`. Null/empty/unknown zone -> UTC. Invalid date -> -1. */
export function localHour(date: Date, tz: string | null): number {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return -1;
    const zone = typeof tz === 'string' && tz.trim() ? tz.trim() : 'UTC';
    const part = hourFormatter(zone).formatToParts(date).find((p) => p.type === 'hour');
    const hour = part ? parseInt(part.value, 10) : NaN;
    return Number.isInteger(hour) ? hour : -1;
}

/** True when this run falls in the window in which a user living in `tz` may be pushed. */
export function isRunwayPushHour(now: Date, tz: string | null): boolean {
    const hour = localHour(now, tz);
    return hour >= RUNWAY_PUSH_FIRST_LOCAL_HOUR && hour <= RUNWAY_PUSH_LAST_LOCAL_HOUR;
}

/**
 * One runway per user: when a user has several active runways, the one that
 * started most recently wins (it is the plan they are living in). Input order
 * otherwise decides ties, so the result is deterministic.
 */
export function pickOneRunwayPerUser<T extends { user_id: string; start_date: string }>(runways: T[]): T[] {
    const best = new Map<string, T>();
    for (const r of runways) {
        const current = best.get(r.user_id);
        if (!current || r.start_date.slice(0, 10) > current.start_date.slice(0, 10)) best.set(r.user_id, r);
    }
    return [...best.values()];
}

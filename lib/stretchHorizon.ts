import { calendarDaysBetween } from '../utils/calendarDays';
import { parseStoredDate } from '../utils/payCycle';

export type StretchHorizonUnit = 'days' | 'weeks';

/** profiles.stretch_horizon_days has a live CHECK BETWEEN 1 AND 365. */
export const MAX_STRETCH_HORIZON_DAYS = 365;

/** A horizon the column will accept: whole days, 1..365 (an empty field, 0, falls back to the default). */
export function clampStretchHorizonDays(days: number): number {
    const n = Math.round(Number(days));
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_STRETCH_HORIZON_DAYS;
    return Math.min(MAX_STRETCH_HORIZON_DAYS, n);
}

export function stretchHorizonDisplay(days: number, unit: StretchHorizonUnit): string {
    if (days === 0) return '';
    if (unit === 'weeks') return String(Math.max(1, Math.round(days / 7)));
    return String(days);
}

export function parseStretchHorizonInput(text: string, unit: StretchHorizonUnit): number | null {
    const cleaned = text.replace(/[^0-9]/g, '');
    if (cleaned === '') return 0;
    const n = parseInt(cleaned, 10);
    if (!Number.isFinite(n)) return null;
    if (unit === 'weeks') {
        if (n < 1 || n > 52) return null;
        return n * 7;
    }
    if (n < 1 || n > 365) return null;
    return n;
}

export function daysForStretchUnit(days: number, nextUnit: StretchHorizonUnit): number {
    if (nextUnit === 'weeks' && days > 0) {
        return Math.max(1, Math.round(days / 7)) * 7;
    }
    return days;
}

export function inferStretchHorizonUnit(days: number): StretchHorizonUnit {
    return days > 0 && days % 7 === 0 ? 'weeks' : 'days';
}

// ── Fixed end date (Money Stretch, Phase A) ───────────────────────────────────
//
// A stretch user's cash used to be divided by `stretch_horizon_days` counted from
// TODAY, every day, so the horizon never got closer and following the figure
// exactly made it decay by (29/30)^n. The fix: count down to the date the next
// money arrives. Pure and shared, so the hero, Solon, exports and the weekly line
// all read the SAME number of days. A server that does its own stretch maths must
// mirror it by hand (Deno cannot import from here): see _shared/purchaseCheck.ts.

export type StretchEndSource = 'next_payday' | 'legacy_horizon';

export interface StretchEnd {
    /** Local midnight of the day the money arrives; null on the legacy rolling horizon. */
    endDate: Date | null;
    /** Spending days left, today included: the days the cash has to cover. */
    daysLeft: number;
    source: StretchEndSource;
    /** True when there is no usable future date, so the UI should ask for one. */
    needsDate: boolean;
}

/** Just the profile columns the resolution reads. */
export interface StretchEndProfile {
    next_payday?: string | Date | null;
    stretch_horizon_days?: number | string | null;
}

/** The horizon a profile used before fixed dates (and still the fallback). */
export const DEFAULT_STRETCH_HORIZON_DAYS = 30;

/**
 * Days the stretch cash must last, and the fixed date it counts down to.
 *
 * `next_payday` strictly after today (local) is the day the money ARRIVES, so the
 * covered days are today through the day before: `daysLeft` is the plain calendar
 * difference, the same convention onboarding's `computePlan` uses (it does not add
 * the arrival day). A missing, unparseable, same-day or past date falls back to the
 * legacy rolling `stretch_horizon_days || 30` with `needsDate: true`. Nothing is
 * written and a stale date is never rolled forward on the user's behalf.
 */
export function resolveStretchEnd(profile: StretchEndProfile | null | undefined, now: Date = new Date()): StretchEnd {
    const payday = parseStoredDate(profile?.next_payday ?? null);
    if (payday) {
        const days = calendarDaysBetween(now, payday);
        if (days >= 1) return { endDate: payday, daysLeft: days, source: 'next_payday', needsDate: false };
    }
    const legacy = Math.round(Number(profile?.stretch_horizon_days));
    return {
        endDate: null,
        daysLeft: Number.isFinite(legacy) && legacy >= 1 ? legacy : DEFAULT_STRETCH_HORIZON_DAYS,
        source: 'legacy_horizon',
        needsDate: true,
    };
}

/** A local Date as 'YYYY-MM-DD' (never via toISOString, which shifts by the UTC offset). */
export function stretchDateKey(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * What the income screen should do to `next_payday` when it saves an irregular
 * profile. `undefined` = leave the column alone, null = clear it, a string = write it.
 *
 * Saving must not wipe the date a stretch counts down to, so a stretch user who was
 * already irregular keeps it. Changing "Stretch this for" is an explicit choice, so
 * it becomes a real fixed date from today: otherwise the field would do nothing
 * whenever a date exists. A user moving over from a pay cycle has a payday, not a
 * date they confirmed for a stretch, so it is cleared, as is any income estimate
 * (that user is not in stretch mode and has no date to count down to).
 */
export function stretchNextPaydayForSave(opts: {
    hasIncomeEstimate: boolean;
    wasIrregular: boolean;
    horizonDays: number;
    loadedHorizonDays: number | null;
    now?: Date;
}): string | null | undefined {
    if (opts.hasIncomeEstimate) return null;
    if (opts.horizonDays >= 1 && opts.horizonDays !== opts.loadedHorizonDays) {
        const now = opts.now ?? new Date();
        return stretchDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + opts.horizonDays));
    }
    return opts.wasIrregular ? undefined : null;
}

/**
 * The days the income screen shows for "Stretch this for": with a saved date it is the days really
 * LEFT to it, unless that is further out than the column can hold (1..365), when the stored horizon
 * is shown instead. Without a date (or for a pay-cycle user) it is the stored horizon.
 */
export function stretchHorizonToShow(opts: { irregular: boolean; end: StretchEnd; storedHorizonDays: number }): number {
    return opts.irregular && opts.end.endDate && opts.end.daysLeft <= MAX_STRETCH_HORIZON_DAYS
        ? opts.end.daysLeft
        : opts.storedHorizonDays;
}

/**
 * The profile patch for an irregular save, given what stretchNextPaydayForSave decided. A new date
 * (or a cleared one) travels with the horizon the user chose; when the date is KEPT (undefined) the
 * horizon is left out, because the field was showing the days left to that date and writing them back
 * would shrink the rolling fallback a little on every unchanged save. The horizon is always inside
 * the column's 1..365 CHECK.
 */
export function stretchSavePayload(base: Record<string, unknown>, nextPayday: string | null | undefined): Record<string, unknown> {
    const out: Record<string, unknown> = { ...base };
    if (nextPayday === undefined) {
        delete out.stretch_horizon_days;
    } else {
        out.next_payday = nextPayday;
        if (out.stretch_horizon_days !== undefined) out.stretch_horizon_days = clampStretchHorizonDays(Number(out.stretch_horizon_days));
    }
    return out;
}

/**
 * lib/catchUpReminder.ts: the PURE half of the catch-up reminder (slice R).
 *
 * One habit schedule: daily, weekly (a chosen weekday + time) or off. Nothing
 * here touches the OS, storage or the network, so it is unit-testable and safe
 * to import anywhere. The scheduling that uses it lives in lib/loggingReminder.ts
 * (behind `isCatchUpPilotEnabled()`); the contract is
 * docs/implementation/catch-up/REMINDERS.md.
 *
 * Rules (logging-habit plan §5, retention plan §7):
 *  - The cue is generic. NO money amounts, ever: a slot is scheduled up to 14
 *    days ahead, so any figure in it would be stale before it fired.
 *  - A slot is suppressed by a durable qualifying check-in (today credited for
 *    daily; this Monday-Sunday week credited for weekly). A balance check-in is
 *    not one, and never reaches this module.
 *  - A slot whose time has passed is never scheduled: undoing a check-in after
 *    that point restores nothing (no catch-up burst).
 *  - Slot times are built from LOCAL calendar parts, so a clock change or a
 *    change of time zone keeps the chosen wall time (Europe/London late March
 *    and late October are pinned in __tests__/catchUpReminder.test.ts).
 *  - Weekday numbers are ISO: 1 = Monday ... 7 = Sunday (the Monday-Sunday
 *    week the check-in facts use).
 */
import { translateUiString } from './i18n/translationStore';

export type ReminderCadence = 'daily' | 'weekly';
/** What a person picks: a cadence, or off. Off is stored as `enabled: false`. */
export type ReminderChoice = ReminderCadence | 'off';
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** `data.action` of a catch-up reminder. lib/notificationTap.ts routes it. */
export const CATCH_UP_REMINDER_ACTION = 'catch_up';
/** Scheduled content version for the catch-up payload (the balance reminder is 3). */
export const CATCH_UP_CONTENT_VERSION = 4;
/** Days scheduled ahead for a daily cadence (same window as the balance reminder). */
export const CATCH_UP_DAILY_WINDOW_DAYS = 14;
/** Weekly slots scheduled ahead. */
export const CATCH_UP_WEEKLY_WINDOW = 8;
/** Default weekly day: Sunday, the end of the Monday-Sunday week. */
export const DEFAULT_WEEKLY_WEEKDAY: IsoWeekday = 7;
/** Two slot times closer than this are the same time (OS rounding to the second). */
export const SLOT_TIME_TOLERANCE_MS = 60 * 1000;

export function isIsoWeekday(value: unknown): value is IsoWeekday {
    return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 7;
}

export function isReminderCadence(value: unknown): value is ReminderCadence {
    return value === 'daily' || value === 'weekly';
}

/** ISO weekday (1 = Monday ... 7 = Sunday) of a local date. */
export function isoWeekdayOf(date: Date): IsoWeekday {
    return (((date.getDay() + 6) % 7) + 1) as IsoWeekday;
}

/** The notification's words in the current app language. No amounts. */
export function catchUpReminderWords(cadence: ReminderCadence): { title: string; body: string } {
    if (cadence === 'weekly') {
        return {
            title: translateUiString('Time for your weekly catch-up'),
            body: translateUiString('Add what you spent this week.'),
        };
    }
    return {
        title: translateUiString('Anything to add from today?'),
        body: translateUiString('Catch up on your spending.'),
    };
}

/** Local YYYY-MM-DD of a Date's own local getters (matches lib/firstDaysGate.localDayKey). */
function dayKeyOf(date: Date): string {
    const y = String(date.getFullYear()).padStart(4, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export interface CatchUpSlotInput {
    cadence: ReminderCadence;
    hour: number;
    minute: number;
    /** Weekly only. */
    weekday?: IsoWeekday;
    now: Date;
    /** A durable qualifying check-in exists for today (any kind; undone ones do not count). */
    creditedToday: boolean;
    /** The current Monday-Sunday week has a credited day. */
    creditedThisWeek: boolean;
    /** The 7 day keys of the current Monday-Sunday week (lib/catchUp weekDayKeys(today)). */
    thisWeekKeys: readonly string[];
}

export interface CatchUpSlot {
    dayKey: string;
    date: Date;
}

/**
 * The slots that SHOULD be scheduled, soonest first.
 *
 * Daily: today (when its time is still to come and nothing is credited today)
 * plus the following days of the window.
 * Weekly: the next WEEKLY_WINDOW occurrences of the chosen weekday; one that
 * falls in a credited current week is left out.
 * A slot at or before `now` is never included.
 */
export function catchUpSlots(input: CatchUpSlotInput): CatchUpSlot[] {
    const { cadence, hour, minute, now } = input;
    const slots: CatchUpSlot[] = [];
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    if (cadence === 'daily') {
        for (let day = 0; day < CATCH_UP_DAILY_WINDOW_DAYS; day += 1) {
            const date = new Date(y, m, d + day, hour, minute, 0, 0);
            if (date.getTime() <= now.getTime()) continue;
            if (day === 0 && input.creditedToday) continue;
            slots.push({ dayKey: dayKeyOf(date), date });
        }
        return slots;
    }
    const weekday = input.weekday ?? DEFAULT_WEEKLY_WEEKDAY;
    const offset = (weekday - isoWeekdayOf(now) + 7) % 7;
    const thisWeek = new Set(input.thisWeekKeys);
    for (let k = 0; k < CATCH_UP_WEEKLY_WINDOW; k += 1) {
        const date = new Date(y, m, d + offset + 7 * k, hour, minute, 0, 0);
        if (date.getTime() <= now.getTime()) continue;
        const dayKey = dayKeyOf(date);
        if (input.creditedThisWeek && thisWeek.has(dayKey)) continue;
        slots.push({ dayKey, date });
    }
    return slots;
}

/** What the OS reports for a scheduled slot (a subset; every field optional). */
export interface ScheduledSlotView {
    identifier: string;
    content?: { title?: unknown; body?: unknown; sound?: unknown; data?: unknown } | null;
    trigger?: unknown;
}

/** The fire time the OS reports for a date trigger, in ms, or null when it cannot be read. */
export function scheduledTriggerMs(trigger: unknown): number | null {
    if (trigger === null || typeof trigger !== 'object') return null;
    const t = trigger as { value?: unknown; date?: unknown };
    const raw = t.value ?? t.date;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (raw instanceof Date) return raw.getTime();
    return null;
}

/**
 * Whether a scheduled slot is still the slot we want at its day: right payload
 * version, cadence and words, and (when the OS reports it) the right fire time.
 * A different time means the clock zone changed (travel) or the chosen time did.
 * Unreadable title/body/trigger is NOT a mismatch, so a platform that omits them
 * cannot reschedule on every focus.
 */
export function slotIsCurrent(
    entry: ScheduledSlotView,
    want: { cadence: ReminderCadence; words: { title: string; body: string }; date: Date },
): boolean {
    const data = entry.content?.data as { v?: unknown; cadence?: unknown; action?: unknown } | null | undefined;
    if (data?.v !== CATCH_UP_CONTENT_VERSION || data?.action !== CATCH_UP_REMINDER_ACTION || data?.cadence !== want.cadence) return false;
    if (typeof entry.content?.title === 'string' && entry.content.title !== want.words.title) return false;
    if (typeof entry.content?.body === 'string' && entry.content.body !== want.words.body) return false;
    const at = scheduledTriggerMs(entry.trigger);
    if (at !== null && Math.abs(at - want.date.getTime()) > SLOT_TIME_TOLERANCE_MS) return false;
    return true;
}

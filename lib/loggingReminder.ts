/**
 * The daily "what's in your account now?" reminder, at a time the user chose
 * (or 20:30 by default from the sign-up reminder step).
 *
 * Scheduled as a rolling window of one-off notifications, one per local day
 * (`daily-log:<uid>:<YYYY-MM-DD>`) for the next REMINDER_WINDOW_DAYS, so a
 * single day can be skipped: a day that already has a balance check-in gets
 * no reminder. Saving a check-in cancels today's (cancelTodaysLoggingReminder),
 * and every (re)schedule leaves today out once the user has checked in or its
 * time has passed. Home tops the window up (restoreLoggingReminder). Before
 * 2026-09-28 this was ONE repeating DAILY notification under `daily-log:<uid>`,
 * which cannot skip a day; the first restore on this build replaces it.
 *
 * Permission vocabulary comes from lib/notificationPermission.ts. iOS
 * provisional ("quiet") permission can deliver, so it counts as allowed here:
 * the reminder lands silently in Notification Centre without the app ever
 * showing a pop-up.
 *
 * Must NOT import lib/notificationService.ts (the service lazy-imports this
 * module), so the one-off check-in's identifier is a literal below.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Analytics } from './analytics';
import { fetchLastCheckInAt, isToday } from './balanceCheckIn';
import { localDayKey as catchUpLocalDayKey } from './catchUp/days';
import { todayState, weekProgress } from './catchUp/derive';
import { loadState as loadCatchUpState } from './catchUp/storage';
import {
    CATCH_UP_CONTENT_VERSION,
    CATCH_UP_REMINDER_ACTION,
    DEFAULT_WEEKLY_WEEKDAY,
    catchUpReminderWords,
    catchUpSlots,
    isIsoWeekday,
    isReminderCadence,
    slotIsCurrent,
    type IsoWeekday,
    type ReminderCadence,
} from './catchUpReminder';
import { catchUpPilotOn } from './catchUpPilotFlag';
import { localDayKey } from './firstDaysGate';
import { translateUiString } from './i18n/translationStore';
import {
    canDeliver,
    getNotificationPermissionState,
    requestFullPermission,
    requestQuietPermission,
    syncNotificationStateToProfile,
    type NotificationPermissionState,
} from './notificationPermission';
import { reminderSound, scheduledSoundMatches } from './notificationSounds';

/**
 * Who set a reminder: 'default' is the sign-up default, 'settings' is a choice the person made (the reminder
 * screen, or a "Set a reminder" they tapped), 'access_notice_default' is the daily check-in the start notice
 * sets on "Let's go" (lib/plan/firstUseCheckIn.ts): promised on the notice, but not a choice the person made
 * about the reminder itself, so `logging_reminder_set` must not count it as one.
 */
export type LoggingReminderSource = 'default' | 'settings' | 'access_notice_default';

const REMINDER_SOURCES: readonly LoggingReminderSource[] = ['default', 'settings', 'access_notice_default'];

export interface LoggingReminder {
    enabled: boolean;
    hour: number;
    minute: number;
    /** Who set it (see LoggingReminderSource). */
    source?: LoggingReminderSource;
    /**
     * Catch-up pilot only (docs/implementation/catch-up/REMINDERS.md). Absent =
     * daily, exactly as before. Off is `enabled: false`, never a third value.
     */
    cadence?: ReminderCadence;
    /** ISO weekday 1 = Monday ... 7 = Sunday; only read when cadence is 'weekly'. */
    weekday?: IsoWeekday;
    /**
     * 'pending' = an existing reminder was migrated to the spending catch-up and
     * the person has not yet been told (the change notice shows once, with an easy
     * off); 'seen' = told, or they chose the catch-up themselves.
     */
    purposeNotice?: 'pending' | 'seen';
}

/**
 * Bump when the scheduled content changes. A scheduled reminder whose
 * `data.v` differs is rescheduled on the next restore, so existing users get
 * the new copy without touching their settings.
 */
export const REMINDER_CONTENT_VERSION = 3;
export const DEFAULT_REMINDER = { hour: 20, minute: 30 } as const;

/** lib/notificationService.ts ID.DAILY_CHECKIN, the one-off 8:30pm check-in. */
const DAILY_CHECKIN_ID = 'daily_checkin';

/**
 * Days scheduled ahead, one notification each. iOS keeps at most 64 pending
 * notifications for the whole app, so this stays far below that.
 */
export const REMINDER_WINDOW_DAYS = 14;
/** Home tops the window up when fewer days than this are still scheduled. */
export const REMINDER_TOP_UP_BELOW = 7;

const key = (userId: string) => `logging-reminder:v1:${userId}`;
/**
 * The old repeating DAILY reminder's identifier. Nothing schedules it now; it
 * is only found (to migrate) and cancelled. lib/notificationTap reads the
 * owner out of both shapes.
 */
const legacyId = (userId: string) => `daily-log:${userId}`;
/** One local day's reminder. */
export const reminderSlotId = (userId: string, dayKey: string) => `${legacyId(userId)}:${dayKey}`;

/** The day of one of this user's slots, or null for anything else (including the legacy repeat). */
function slotDay(identifier: string, userId: string): string | null {
    const prefix = `${legacyId(userId)}:`;
    return identifier.startsWith(prefix) ? identifier.slice(prefix.length) : null;
}

function isUsersReminder(identifier: string, userId: string): boolean {
    return identifier === legacyId(userId) || slotDay(identifier, userId) !== null;
}

/**
 * Pure: the window's days and times, today first. Today is left out when the
 * user has already checked in or its time has passed. Built from local
 * calendar parts, so a clock change or a month end keeps the chosen time.
 */
export function reminderSlots(
    time: { hour: number; minute: number },
    now: Date,
    checkedInToday: boolean,
): { dayKey: string; date: Date }[] {
    const slots: { dayKey: string; date: Date }[] = [];
    for (let day = 0; day < REMINDER_WINDOW_DAYS; day += 1) {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, time.hour, time.minute, 0, 0);
        if (day === 0 && (checkedInToday || date.getTime() <= now.getTime())) continue;
        slots.push({ dayKey: localDayKey(date), date });
    }
    return slots;
}

/**
 * Every change to this user's scheduled reminders runs one at a time, so a
 * check-in's "cancel today" can't land before a reschedule that read the
 * check-ins just before it and puts today back.
 */
let pending: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>): Promise<T> {
    const run = pending.then(task, task);
    pending = run.catch(() => undefined);
    return run;
}

/** Cancel this user's reminders: every dated slot the OS still holds, and the legacy repeat. */
async function cancelUsersReminders(userId: string): Promise<void> {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
    const ids = new Set([legacyId(userId)]);
    for (const entry of scheduled) if (isUsersReminder(entry.identifier, userId)) ids.add(entry.identifier);
    for (const identifier of ids) await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
}

/**
 * The one reschedule every path uses: cancel what this user has scheduled,
 * then schedule the window from now. Throws when the OS refuses a schedule.
 */
function reconcileWindow(userId: string, time: { hour: number; minute: number }): Promise<void> {
    return serial(async () => {
        const now = new Date();
        // Never throws; a failed read just means today is not skipped.
        const checkedInToday = isToday(await fetchLastCheckInAt(userId), now);
        await cancelUsersReminders(userId);
        const { sound, channelId } = await reminderSound('logExpense');
        const content = {
            ...reminderWords(),
            sound,
            // Routed at tap time (the balance check-in), so the action stays
            // the same across content versions.
            data: { action: 'scan_expenses', v: REMINDER_CONTENT_VERSION },
        };
        for (const slot of reminderSlots(time, now, checkedInToday)) {
            await Notifications.scheduleNotificationAsync({
                identifier: reminderSlotId(userId, slot.dayKey),
                content,
                trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: slot.date, ...(channelId ? { channelId } : {}) },
            });
        }
    });
}

// ─── Catch-up pilot (slice R) ────────────────────────────────────────────────
// Everything below runs only behind `catchUpPilotOn()`. With the flag off
// none of it is reached and the reminder is exactly the balance reminder above.
// Contract: docs/implementation/catch-up/REMINDERS.md.

type ReminderEventSource = 'after_first_catchup' | 'settings' | 'migration' | 'other';

/**
 * Pilot analytics: `catchup_reminder_scheduled` (local scheduling, never delivery). Required lazily like the flag so this
 * module, which many suites load without the native modules, gains no static import. Pilot only, never throws, never
 * carries a time, date or amount: a cadence and an outcome enum.
 */
function reportReminderScheduled(p: {
    cadence: ReminderCadence | 'off';
    outcome: 'scheduled' | 'cancelled' | 'permission_denied' | 'suppressed_after_completion' | 'failed';
    source: ReminderEventSource;
    previousCadence?: ReminderCadence | 'off' | 'unset';
}): void {
    try {
        if (!catchUpPilotOn()) return;
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        (require('./catchUpAnalytics') as typeof import('./catchUpAnalytics')).catchUpReminderScheduled(p);
    } catch {
        // analytics never fails a reminder
    }
}

/** The cadence a stored reminder had, as the analytics enum ('unset' = never chosen). */
function storedCadence(stored: LoggingReminder | null): ReminderCadence | 'off' | 'unset' {
    if (!stored) return 'unset';
    return stored.enabled ? stored.cadence ?? 'daily' : 'off';
}

/** Cadence/day/notice defaults for a pilot save; a stored weekly choice survives a plain re-save. */
async function withPilotDefaults(userId: string, value: LoggingReminder): Promise<LoggingReminder> {
    let stored: LoggingReminder | null = null;
    try {
        stored = await loadLoggingReminder(userId);
    } catch {
        // an unreadable stored value just means the defaults below
    }
    const cadence: ReminderCadence = value.cadence ?? stored?.cadence ?? 'daily';
    const next: LoggingReminder = { ...value, cadence, purposeNotice: value.purposeNotice ?? 'seen' };
    if (cadence === 'weekly') next.weekday = value.weekday ?? stored?.weekday ?? DEFAULT_WEEKLY_WEEKDAY;
    else delete next.weekday;
    return next;
}

/**
 * The pilot reschedule. Reads the durable check-in facts (on-device, no network)
 * and converges the OS schedule on exactly the slots that should exist:
 *  - today's (daily) / this week's (weekly) slot is left out once a check-in is
 *    credited; an undo before the slot's time puts it back on the next call;
 *  - a slot whose time has passed is never scheduled (no burst after the fact);
 *  - old-payload slots (the balance reminder, v3, or the legacy repeat) and any
 *    slot with a stale version, cadence, words, sound or fire time are replaced
 *    in one go, so a pilot enable, a language change and a time-zone change all
 *    land on the next call.
 * A balance check-in is never consulted. Throws only when the OS refuses a schedule.
 */
function reconcilePilotWindow(userId: string, pref: LoggingReminder, source: ReminderEventSource = 'other'): Promise<void> {
    return serial(async () => {
        const now = new Date();
        const todayKey = catchUpLocalDayKey(now);
        // Never throws: a failed read leaves today un-credited (the slot stays).
        const state = await loadCatchUpState(userId);
        const creditedToday = todayState(state.facts, todayKey).status !== 'none';
        const week = weekProgress(state.facts, todayKey);
        const cadence: ReminderCadence = pref.cadence ?? 'daily';
        const want = catchUpSlots({
            cadence,
            hour: pref.hour,
            minute: pref.minute,
            weekday: pref.weekday,
            now,
            creditedToday,
            creditedThisWeek: week.habitMet,
            thisWeekKeys: week.days.map(d => d.day),
        });
        const words = catchUpReminderWords(cadence);
        const { sound, channelId } = await reminderSound('logExpense');
        const scheduled = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
        const wantByDay = new Map(want.map(slot => [slot.dayKey, slot]));
        const have = new Set<string>();
        const surplus: string[] = [];
        let rebuild = false;
        for (const entry of scheduled) {
            if (!isUsersReminder(entry.identifier, userId)) continue;
            const day = slotDay(entry.identifier, userId);
            const slot = day === null ? undefined : wantByDay.get(day);
            if (day === null) rebuild = true; // the legacy repeat
            else if (!slot) surplus.push(entry.identifier);
            else if (!slotIsCurrent(entry, { cadence, words, date: slot.date })
                || !scheduledSoundMatches((entry.content as { sound?: unknown } | null | undefined)?.sound, sound)) rebuild = true;
            else have.add(day);
        }
        if (rebuild) await cancelUsersReminders(userId);
        else for (const identifier of surplus) await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
        const content = {
            ...words,
            sound,
            // Routed at tap time (lib/notificationTap.ts 'catch_up'). `v` and `cadence`
            // are how a restore tells this payload from the balance reminder's.
            data: { action: CATCH_UP_REMINDER_ACTION, v: CATCH_UP_CONTENT_VERSION, cadence },
        };
        for (const slot of want) {
            if (!rebuild && have.has(slot.dayKey)) continue;
            await Notifications.scheduleNotificationAsync({
                identifier: reminderSlotId(userId, slot.dayKey),
                content,
                trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: slot.date, ...(channelId ? { channelId } : {}) },
            });
        }
        // Analytics (scheduled, never delivered): only a schedule that was created or rebuilt, or one a completion
        // emptied. The daily top-up of a window that already exists is not a change and sends nothing.
        const credited = cadence === 'weekly' ? week.habitMet : creditedToday;
        if (want.length > 0 && (rebuild || have.size === 0)) reportReminderScheduled({ cadence, outcome: 'scheduled', source });
        else if (credited && (surplus.length > 0 || rebuild)) reportReminderScheduled({ cadence, outcome: 'suppressed_after_completion', source });
    });
}

/**
 * Pilot restore and re-evaluation. Home calls restoreLoggingReminder on every
 * focus, the check-in facts' change event calls this (hooks/useCatchUpReminderSync),
 * and cancelTodaysLoggingReminder routes here. A stored OFF is never touched and
 * never re-enabled; a reminder with no deliverable permission is left alone.
 *
 * Migration: an enabled reminder written before the pilot keeps its time and
 * becomes cadence 'daily'; `purposeNotice: 'pending'` makes the changed purpose
 * visible once (components/reminders/CatchUpReminderChangeNotice). Never throws.
 */
export async function syncCatchUpReminderSlots(userId: string): Promise<void> {
    if (!catchUpPilotOn()) return;
    try {
        let value = await loadLoggingReminder(userId);
        if (!value?.enabled || !canDeliver(await getNotificationPermissionState())) return;
        let source: ReminderEventSource = 'other';
        if (value.cadence === undefined || value.purposeNotice === undefined) {
            value = { ...value, cadence: value.cadence ?? 'daily', purposeNotice: value.purposeNotice ?? 'pending' };
            await AsyncStorage.setItem(key(userId), JSON.stringify(value));
            source = 'migration';
        }
        await reconcilePilotWindow(userId, value, source);
    } catch {
        // best-effort: the next focus or check-in change tries again
    }
}

/**
 * The person has seen (or dismissed) the "your reminder now asks about spending"
 * notice: it never shows again. Leaves everything else in the stored preference
 * alone. Never throws.
 */
export async function acknowledgeCatchUpPurposeNotice(userId: string): Promise<void> {
    try {
        const stored = await loadLoggingReminder(userId);
        if (!stored || stored.purposeNotice === 'seen') return;
        await AsyncStorage.setItem(key(userId), JSON.stringify({ ...stored, purposeNotice: 'seen' }));
    } catch {
        // the notice may show once more; nothing else depends on it
    }
}

/** The notice's "Turn it off": an explicit off, and the notice is done. Throws like saveLoggingReminder. */
export async function turnOffCatchUpReminder(userId: string): Promise<void> {
    const stored = await loadLoggingReminder(userId);
    await saveLoggingReminder(userId, {
        enabled: false,
        hour: stored?.hour ?? DEFAULT_REMINDER.hour,
        minute: stored?.minute ?? DEFAULT_REMINDER.minute,
        source: 'settings',
        ...(stored?.cadence ? { cadence: stored.cadence } : {}),
        ...(stored?.weekday ? { weekday: stored.weekday } : {}),
        purposeNotice: 'seen',
        // The notice reports this choice itself (source 'migration'); the save must not report it twice.
    }, { prompt: false, analyticsSource: null });
}

/**
 * Stop this user's reminders (every dated slot and the legacy repeat). Sign-out
 * already clears every scheduled notification (AuthContext.signOut); this is the
 * per-user form for a caller that knows the account. Never throws.
 */
export async function cancelLoggingRemindersFor(userId: string): Promise<void> {
    try {
        await serial(() => cancelUsersReminders(userId));
    } catch {
        // nothing scheduled, or already gone
    }
}

/**
 * A balance check-in was saved: today has nothing left to ask. Cancels only
 * today's slot; the rest of the window stays. Never throws.
 */
export async function cancelTodaysLoggingReminder(userId: string, now: Date = new Date()): Promise<void> {
    // Catch-up pilot: a balance check-in (or any blind "today is done") must not
    // suppress the catch-up slot. Whether today is done is read from the durable
    // check-in facts, so this re-evaluates instead of cancelling blind: an undo
    // before the slot's time brings it back.
    if (catchUpPilotOn()) {
        await syncCatchUpReminderSlots(userId);
        return;
    }
    try {
        await serial(() => Notifications.cancelScheduledNotificationAsync(reminderSlotId(userId, localDayKey(now))));
    } catch {
        // already delivered, cancelled, or never scheduled
    }
}

export async function loadLoggingReminder(userId: string): Promise<LoggingReminder | null> {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return null;
    try {
        const value = JSON.parse(raw);
        if (typeof value?.enabled !== 'boolean'
            || !Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23
            || !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59) return null;
        const reminder: LoggingReminder = { enabled: value.enabled, hour: value.hour, minute: value.minute };
        if (REMINDER_SOURCES.includes(value.source)) reminder.source = value.source;
        if (isReminderCadence(value.cadence)) reminder.cadence = value.cadence;
        if (isIsoWeekday(value.weekday)) reminder.weekday = value.weekday;
        if (value.purposeNotice === 'pending' || value.purposeNotice === 'seen') reminder.purposeNotice = value.purposeNotice;
        return reminder;
    } catch { return null; }
}

/**
 * The reminder's words in the current app language. A scheduled notification
 * keeps the words it was scheduled with, so restore compares against this.
 */
export function reminderWords(): { title: string; body: string } {
    // Catch-up pilot: the pre-prompt's preview shows what will really fire.
    if (catchUpPilotOn()) return catchUpReminderWords('daily');
    return {
        // v3 (2026-09-27): the tap opens the balance check-in, so the words
        // ask for the balance, not a list of purchases.
        title: translateUiString('What’s in your account now?'),
        body: translateUiString('Update it in 5 seconds.'),
    };
}

async function persistReminder(
    userId: string,
    value: LoggingReminder,
    opts: { prompt: boolean; track: boolean; analyticsSource?: ReminderEventSource | null },
): Promise<void> {
    if (!Number.isInteger(value.hour) || value.hour < 0 || value.hour > 23 || !Number.isInteger(value.minute) || value.minute < 0 || value.minute > 59) throw new Error('Choose a valid reminder time.');
    let state: NotificationPermissionState = await getNotificationPermissionState();
    // Pilot analytics: who made this change (null = the caller reports it itself).
    const reportSource: ReminderEventSource | null = opts.analyticsSource === undefined
        ? (value.source === 'settings' ? 'settings' : 'other')
        : opts.analyticsSource;
    const pilotCadence: ReminderCadence = value.cadence ?? 'daily';
    if (value.enabled) {
        // Only a never-asked user sees the OS prompt. Quiet already delivers,
        // and denied can only be undone in Settings.
        if (!canDeliver(state) && opts.prompt && state === 'none') state = await requestFullPermission();
        if (!canDeliver(state)) {
            if (reportSource) reportReminderScheduled({ cadence: pilotCadence, outcome: 'permission_denied', source: reportSource });
            throw new Error('Allow notifications in your device settings to receive reminders.');
        }
        try {
            if (catchUpPilotOn()) await reconcilePilotWindow(userId, value, reportSource ?? 'other');
            else await reconcileWindow(userId, value);
        } catch (err) {
            if (reportSource) reportReminderScheduled({ cadence: pilotCadence, outcome: 'failed', source: reportSource });
            throw err;
        }
        // One reminder per user: the daily one replaces the one-off check-in.
        await Notifications.cancelScheduledNotificationAsync(DAILY_CHECKIN_ID).catch(() => {});
    } else {
        let previous: ReminderCadence | 'off' | 'unset' | undefined;
        if (reportSource && catchUpPilotOn()) previous = storedCadence(await loadLoggingReminder(userId).catch(() => null));
        await serial(() => cancelUsersReminders(userId));
        if (reportSource) reportReminderScheduled({ cadence: 'off', outcome: 'cancelled', source: reportSource, previousCadence: previous });
    }
    await AsyncStorage.setItem(key(userId), JSON.stringify(value));
    void syncNotificationStateToProfile(userId, { reminderMinutes: value.enabled ? value.hour * 60 + value.minute : null });
    if (opts.track) {
        try {
            Analytics.loggingReminderSet({ enabled: value.enabled, source: value.source ?? 'settings', state });
        } catch {
            // analytics must never fail a save
        }
    }
}

/**
 * Save (and schedule or cancel) the reminder. Enabling asks for permission
 * only when nothing has been asked yet and `opts.prompt` is not false. Throws
 * a user-facing message when the reminder cannot be delivered.
 */
export async function saveLoggingReminder(
    userId: string,
    value: LoggingReminder,
    opts?: { prompt?: boolean; analyticsSource?: ReminderEventSource | null },
): Promise<void> {
    if (catchUpPilotOn()) value = await withPilotDefaults(userId, value);
    await persistReminder(userId, value, { prompt: opts?.prompt ?? true, track: true, analyticsSource: opts?.analyticsSource });
}

/**
 * The notification pre-prompt promises "Remind me at 8:30pm", so once the
 * device can deliver, store and schedule the daily reminder at `time` (the one
 * the sheet showed), else the stored time, else the 20:30 default; on even if
 * it was stored off. Never prompts (the OS prompt has just been answered) and
 * never throws. Returns whether the reminder was saved AND scheduled; nothing
 * is saved when the device cannot deliver.
 * The preference is stored before scheduling (enabled, same key and format
 * restoreLoggingReminder reads), so a scheduling failure, or the app being
 * killed mid-schedule, is picked up by the next Home focus.
 * `source` is 'settings' (the person chose this reminder here) unless the caller
 * passes another: the start notice's default daily check-in passes
 * 'access_notice_default' (lib/plan/firstUseCheckIn.ts), so `logging_reminder_set`
 * does not count a default the person never chose as a choice. It only reaches
 * local storage and an analytics property, never a DB column.
 */
export async function enableReminderFromPrompt(
    userId: string,
    time?: { hour: number; minute: number },
    opts?: {
        source?: Exclude<LoggingReminderSource, 'default'>;
        /** Catch-up pilot only: the cadence/day the person picked. Ignored with the flag off. */
        schedule?: { cadence: ReminderCadence; weekday?: IsoWeekday };
    },
): Promise<boolean> {
    try {
        if (!canDeliver(await getNotificationPermissionState())) return false;
    } catch {
        return false;
    }
    let hour: number = DEFAULT_REMINDER.hour;
    let minute: number = DEFAULT_REMINDER.minute;
    if (time) ({ hour, minute } = time);
    else {
        try {
            const stored = await loadLoggingReminder(userId);
            if (stored) ({ hour, minute } = stored);
        } catch {
            // an unreadable stored time falls back to the default
        }
    }
    const value: LoggingReminder = { enabled: true, hour, minute, source: opts?.source ?? 'settings' };
    if (catchUpPilotOn()) {
        // Pilot: the early store below must not drop a stored cadence/day (a re-enable keeps a weekly choice).
        let stored: LoggingReminder | null = null;
        try { stored = await loadLoggingReminder(userId); } catch { /* defaults */ }
        const pick = opts?.schedule ?? (stored?.cadence ? { cadence: stored.cadence, weekday: stored.weekday } : undefined);
        if (pick) {
            value.cadence = pick.cadence;
            if (pick.cadence === 'weekly') value.weekday = pick.weekday ?? DEFAULT_WEEKLY_WEEKDAY;
        }
    }
    // Store the preference FIRST (the key and format restoreLoggingReminder
    // reads). Scheduling awaits a server read with no deadline and can throw, and
    // the pre-prompt never shows again once permission is granted, so an app
    // killed or failing in there must still find the reminder on the next Home
    // focus. persistReminder always reschedules and rewrites, whatever is stored.
    try {
        await AsyncStorage.setItem(key(userId), JSON.stringify(value));
    } catch {
        // scheduling below may still work
    }
    try {
        await saveLoggingReminder(userId, value, { prompt: false });
        return true;
    } catch {
        return false;
    }
}

/**
 * Restore after sign-in (sign-out clears OS schedules), top up the window, or
 * pick up a content change, without permission prompts. Home calls this on
 * every focus, so it only reads what is scheduled unless something is off.
 * Only a stored, enabled reminder that can deliver is touched; the window is
 * rescheduled when fewer than REMINDER_TOP_UP_BELOW days are left (none after
 * a sign-in), when the legacy DAILY repeat is still there (the one-time
 * migration), on old content (`data.v` other than REMINDER_CONTENT_VERSION),
 * or when its words are in a language the app no longer uses (so a language
 * change reaches the reminder on the next visit to Home), or with a sound that
 * is not this build's (lib/notificationSounds.ts). A title, body or sound the
 * OS does not return is not treated as a mismatch, so a platform that omits
 * them cannot reschedule on every focus. Otherwise, when today's reminder is
 * still to come and the user has checked in today (on another device, say),
 * only today's is cancelled.
 *
 * Departure from BUILD_SPEC §6 W4.1, which reschedules through
 * saveLoggingReminder (listed for the W11 runbook and user sign-off): a
 * restore does NOT send logging_reminder_set. It is not a user choice, and
 * Home calls this on every focus, so tracking it would log a
 * source:'settings' event for every reschedule after a sign-in or a content
 * bump. logging_reminder_set counts choices (the sign-up default and the
 * settings screen) only.
 */
export async function restoreLoggingReminder(userId: string): Promise<void> {
    if (catchUpPilotOn()) return syncCatchUpReminderSlots(userId);
    const value = await loadLoggingReminder(userId);
    if (!value?.enabled || !canDeliver(await getNotificationPermissionState())) return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const today = localDayKey();
    const words = reminderWords();
    // Updating to the first build with the Stash sound reschedules once.
    const { sound } = await reminderSound('logExpense');
    let legacy = false;
    let stale = false;
    const days: string[] = [];
    for (const entry of scheduled) {
        if (entry.identifier === legacyId(userId)) { legacy = true; continue; }
        const day = slotDay(entry.identifier, userId);
        if (day === null) continue;
        if (day >= today) days.push(day);
        const content = entry.content as { title?: unknown; body?: unknown; sound?: unknown; data?: unknown } | null | undefined;
        const data = content?.data as { v?: unknown } | null | undefined;
        if (data?.v !== REMINDER_CONTENT_VERSION
            || (typeof content?.title === 'string' && content.title !== words.title)
            || (typeof content?.body === 'string' && content.body !== words.body)
            || !scheduledSoundMatches(content?.sound, sound)) stale = true;
    }
    if (legacy || stale || days.length < REMINDER_TOP_UP_BELOW) {
        await persistReminder(userId, value, { prompt: false, track: false });
    } else if (days.includes(today) && isToday(await fetchLastCheckInAt(userId))) {
        await cancelTodaysLoggingReminder(userId);
    }
}

/**
 * Home focus. Past the first days: restore what is stored, and create nothing
 * (D4: an existing account keeps the one-off check-in). In the first days:
 * the sign-up default. The sign-up reminder step lives in local state after
 * the profile is already marked onboarded, so an app killed on that step (or
 * behind its "Allow notifications" dialog) reopens on Home with no reminder;
 * this sets it up there. `askQuiet` only asks iOS for provisional permission,
 * which shows no pop-up; Android is never asked. When the device can deliver,
 * the push token is registered too (lifecycle pushes need it). Never throws.
 */
export async function syncLoggingReminderOnHome(
    userId: string,
    opts: { inFirstDays: boolean },
): Promise<void> {
    try {
        let registerPush = false;
        if (opts.inFirstDays) {
            // Quiet permission can first arrive here (an app killed on the
            // sign-up reminder step, or onboarding on a binary's embedded
            // bundle), after AuthContext's sign-in registration found none. The
            // first-days push (d1_log) reads push_tokens, so register below.
            registerPush = canDeliver(await ensureDefaultLoggingReminder(userId, { askQuiet: true }));
        } else {
            await restoreLoggingReminder(userId);
        }
        // Re-send the stored time to the profile. A save made before migration
        // 20260923100100 existed failed without caching, and the foreground
        // sync never sends minutes, so without this the column stays empty.
        // The sync skips when its cache already holds the same values.
        const stored = await loadLoggingReminder(userId);
        if (stored) {
            void syncNotificationStateToProfile(userId, {
                reminderMinutes: stored.enabled ? stored.hour * 60 + stored.minute : null,
            });
        }
        if (registerPush) {
            // Required lazily: lib/notificationService lazy-imports this module.
            // Throttled per user, and it writes nothing for an anonymous or
            // other session.
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const { refreshPushTokenIfGranted } = require('./notificationService') as typeof import('./notificationService');
            await refreshPushTokenIfGranted(userId);
        }
    } catch {
        // best-effort: the next focus tries again
    }
}

/**
 * The sign-up default. A stored choice (on or off) always wins and is only
 * restored. Otherwise, with `askQuiet`, request iOS provisional permission (no
 * pop-up); when the result can deliver, store and schedule 20:30.
 * Never shows the full OS prompt and never throws; returns the resulting
 * permission state ('none' on any error).
 */
export async function ensureDefaultLoggingReminder(
    userId: string,
    opts: { askQuiet: boolean },
): Promise<NotificationPermissionState> {
    try {
        if (await loadLoggingReminder(userId)) {
            await restoreLoggingReminder(userId);
            return await getNotificationPermissionState();
        }
        const state = opts.askQuiet ? await requestQuietPermission() : await getNotificationPermissionState();
        if (canDeliver(state)) {
            await saveLoggingReminder(userId, { enabled: true, ...DEFAULT_REMINDER, source: 'default' }, { prompt: false });
        }
        return state;
    } catch {
        return 'none';
    }
}

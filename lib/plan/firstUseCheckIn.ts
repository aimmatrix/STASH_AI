/**
 * lib/plan/firstUseCheckIn.ts
 *
 * The daily check-in the start notice sets for someone who has no logging reminder:
 * between day 1 and day 11 a person who logged nothing has no reason to reopen the
 * app, so "Let's go" (D20's one permission moment) also sets the same daily logging
 * reminder the first-use card's "Set a reminder" sets, at 20:30 local.
 *
 * It is the notice's PROMISE, kept: the line above the button says "a daily check-in at
 * 8:30 pm" before the tap (app/access/start.tsx), and this is what makes it true. It
 * goes through lib/loggingReminder.enableReminderFromPrompt (the function
 * setFirstUseReminder ends in), so the time is stored and scheduled exactly as every
 * other daily reminder is, can be changed or turned off in Profile, and never prompts:
 * a device that cannot deliver gets nothing and the app stays fully usable.
 *
 * A reminder the person already has (on, or deliberately off) is NEVER overwritten.
 *
 * It is stored with its own source, 'access_notice_default' (not enableReminderFromPrompt's
 * 'settings'): the person tapped "Let's go", not "set a reminder", so `logging_reminder_set`
 * (which counts reminder CHOICES) reports it as the notice's default and the sign-up default and
 * the settings screen stay comparable. Changing the time later saves it as 'settings'.
 */

import { DEFAULT_REMINDER, enableReminderFromPrompt, loadLoggingReminder } from '../loggingReminder';

/** 20:30 local, the app's one default evening reminder time. */
export const NOTICE_CHECK_IN = { hour: DEFAULT_REMINDER.hour, minute: DEFAULT_REMINDER.minute } as const;

/** The `source` the notice's check-in is stored (and reported to `logging_reminder_set`) with. */
export const NOTICE_CHECK_IN_SOURCE = 'access_notice_default' as const;

/**
 * The person already has a logging reminder (any stored record: on, or turned off on purpose).
 * An unreadable record counts as "has one": the notice never guesses its way into overwriting.
 */
export async function hasLoggingReminder(userId: string): Promise<boolean> {
    if (!userId) return true;
    try {
        return (await loadLoggingReminder(userId)) !== null;
    } catch {
        return true;
    }
}

/**
 * 'set'      the daily check-in now exists at 20:30;
 * 'kept'     the person already had a reminder, untouched;
 * 'not_set'  nothing was set (notifications cannot be delivered, or scheduling failed).
 */
export type NoticeCheckInOutcome = 'set' | 'kept' | 'not_set';

/** Never throws and never prompts: callers run it after the permission question has been answered. */
export async function setNoticeCheckIn(userId: string): Promise<NoticeCheckInOutcome> {
    try {
        if (await hasLoggingReminder(userId)) return 'kept';
        return (await enableReminderFromPrompt(userId, { ...NOTICE_CHECK_IN }, { source: NOTICE_CHECK_IN_SOURCE })) ? 'set' : 'not_set';
    } catch {
        return 'not_set';
    }
}

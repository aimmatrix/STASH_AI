// lib/access/accessNotifications.ts
//
// Local notifications per free-Pro period, scheduled from the grant's exact
// server timestamps (ACCEPTANCE N01–N10; brief §11; DECISIONS D16, D20, D22):
//
//   recap    day 7, by day      "Your first week with Stash" (only when the grant
//                               is long enough to hold it before the price shows;
//                               opens /access/recap in its first-week mode)
//   ending   ends_at − 3 days   "Your free Stash Pro ends Friday" — the price is
//                               now in the app; never on the lock screen
//   lastday  ends_at − 24 h     "Free Stash Pro ends Friday at 12:00"
//   ended    ends_at            "Your free Stash Pro has ended"
//
// Every one deep-links to /access (the recap one to /access/recap), see
// app/_layout.tsx.
//
// Quiet hours, 21:00 to 09:00 local (F13): nothing is sent then.
//  · ending / lastday that would fall inside them move EARLIER, to 19:00 on the
//    evening they start in (so always before the original time, and before the
//    end), never later: a "your free Pro ends" that arrives after it ended is
//    worse than one that comes a few hours early;
//  · ended moves LATER, to the next 09:00 (still after the end, so "has ended"
//    stays true).
// Because a move can shift a reminder by many hours, no title or body uses a
// relative word ("tomorrow", "today", "in 3 days"): they name the weekday and the
// clock time of the end, which are true whenever the reminder arrives.
//
// - Identifiers carry the grant id, so a re-run (foreground, second device
//   restore, retry, a permission change) REPLACES rather than duplicates (N05).
// - Only with permission the person already gave; never prompts (N06). The
//   result says whether a schedule was accepted; acceptance is not delivery.
//   The start notice asks for the permission (app/access/start.tsx) and then
//   re-runs this, so the reminder it promised is really scheduled.
// - No amounts on the lock screen (privacy) — no message names money.
// - Cancelled on purchase / other entitlement (N07) and on sign-out or account
//   switch (N10, see AccessContext). Confirmed-bill reminders are separate
//   notifications and are untouched here (N08).
// - A fire time already in the past is skipped, never sent late in a burst.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { canDeliver, getNotificationPermissionState } from '../notificationPermission';
import { supportsLocalNotifications } from '../notificationService';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../i18n/translationStore';
import {
    ACCESS_ENDING_SOON_MS,
    ACCESS_FIRST_WEEK_MS,
    ACCESS_LAST_DAY_MS,
    ACCESS_RECAP_LEAD_MS,
    formatAccessTime,
    formatAccessWeekday,
    type AccessGrant,
} from './accessPolicy';

export const ACCESS_NOTIFICATION_TYPE = 'access_period';
const PREFIX = 'access_period:';
const idFor = (grantId: string, kind: AccessReminderKind) => `${PREFIX}${grantId}:${kind}`;

export type AccessReminderKind = 'recap' | 'ending' | 'lastday' | 'ended';

export interface AccessReminderPlan {
    kind: AccessReminderKind;
    identifier: string;
    fireAt: number;
}

/** A reminder that is not tied to the clock of the end is sent in waking hours, never at 3 a.m. */
export function daytimeFireAt(ms: number): number {
    const d = new Date(ms);
    const hour = d.getHours();
    if (hour >= 9 && hour < 20) return ms;
    const day = new Date(d);
    if (hour >= 20) day.setDate(day.getDate() + 1);
    day.setHours(10, 0, 0, 0);
    return day.getTime();
}

/** Quiet hours: 21:00 inclusive to 09:00 exclusive, device-local. */
export const QUIET_START_HOUR = 21;
export const QUIET_END_HOUR = 9;
/** An advance reminder pushed out of quiet hours is sent at this hour of the evening before. */
const EVENING_HOUR = 19;

export function inQuietHours(ms: number): boolean {
    const hour = new Date(ms).getHours();
    return hour >= QUIET_START_HOUR || hour < QUIET_END_HOUR;
}

/**
 * An advance reminder (end − 3 d, end − 24 h). Outside quiet hours it keeps its
 * time; inside them it moves to 19:00 on the evening the quiet period began
 * (21:00 to midnight belongs to that same day, midnight to 09:00 to the day
 * before). Built from local calendar parts, so it holds across a clock change.
 */
export function advanceFireAt(ms: number): number {
    if (!inQuietHours(ms)) return ms;
    const d = new Date(ms);
    const dayOffset = d.getHours() < QUIET_END_HOUR ? -1 : 0;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, EVENING_HOUR, 0, 0, 0).getTime();
}

/** The "has ended" reminder: the end itself, or the next 09:00 when the end falls in quiet hours. */
export function endedFireAt(ms: number): number {
    if (!inQuietHours(ms)) return ms;
    const d = new Date(ms);
    const dayOffset = d.getHours() >= QUIET_START_HOUR ? 1 : 0;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, QUIET_END_HOUR, 0, 0, 0).getTime();
}

/** Pure: what should be scheduled for a grant at `now`. */
export function planAccessReminders(grant: AccessGrant, now: number): AccessReminderPlan[] {
    const plans: AccessReminderPlan[] = [];
    // The first-week note must land before the final recap and the price (D16): a
    // grant too short to hold it before then has none.
    const firstWeekAt = daytimeFireAt(grant.startedAt + ACCESS_FIRST_WEEK_MS);
    if (firstWeekAt < grant.endsAt - ACCESS_RECAP_LEAD_MS) {
        plans.push({ kind: 'recap', identifier: idFor(grant.id, 'recap'), fireAt: firstWeekAt });
    }
    plans.push(
        { kind: 'ending', identifier: idFor(grant.id, 'ending'), fireAt: advanceFireAt(grant.endsAt - ACCESS_ENDING_SOON_MS) },
        { kind: 'lastday', identifier: idFor(grant.id, 'lastday'), fireAt: advanceFireAt(grant.endsAt - ACCESS_LAST_DAY_MS) },
        { kind: 'ended', identifier: idFor(grant.id, 'ended'), fireAt: endedFireAt(grant.endsAt) },
    );
    // A minute of slack so a schedule made right at the boundary is not sent in the past.
    return plans.filter(p => p.fireAt > now + 60_000);
}

export type ScheduleOutcome = 'scheduled' | 'no_permission' | 'unsupported' | 'nothing_due' | 'error';

/** The title and body of one reminder, translated now (the language may have changed since the last run). */
export function accessReminderCopy(kind: AccessReminderKind, grant: AccessGrant): { title: string; body: string } {
    const lang = getActiveTranslationLanguage();
    const locale = lang === 'en' ? 'en-GB' : lang;
    switch (kind) {
        case 'recap':
            return { title: translateUiString('Your first week with Stash'), body: translateUiString("See what you've set up so far.") };
        case 'ending':
            return {
                title: fillTokens(translateUiString('Your free Stash Pro ends {weekday}'), {
                    '{weekday}': formatAccessWeekday(grant.endsAt, locale),
                }),
                body: translateUiString('Your records stay either way. See what it costs.'),
            };
        case 'lastday':
            // The weekday and the clock time, never "tomorrow": the quiet-hours move can shift this
            // reminder by many hours, and the end itself does not move.
            return {
                title: fillTokens(translateUiString('Free Stash Pro ends {weekday} at {time}'), {
                    '{weekday}': formatAccessWeekday(grant.endsAt, locale),
                    '{time}': formatAccessTime(grant.endsAt, locale),
                }),
                body: translateUiString('Your records stay free to view and export.'),
            };
        case 'ended':
        default:
            return {
                title: translateUiString('Your free Stash Pro has ended'),
                body: translateUiString('Nothing was charged. Your records are still here.'),
            };
    }
}

export async function scheduleAccessReminders(grant: AccessGrant, now: number): Promise<ScheduleOutcome> {
    if (!supportsLocalNotifications()) return 'unsupported';
    try {
        if (!canDeliver(await getNotificationPermissionState())) return 'no_permission';
        const plans = planAccessReminders(grant, now);
        if (plans.length === 0) return 'nothing_due';
        for (const p of plans) {
            await Notifications.cancelScheduledNotificationAsync(p.identifier).catch(() => {});
            const { title, body } = accessReminderCopy(p.kind, grant);
            await Notifications.scheduleNotificationAsync({
                identifier: p.identifier,
                content: {
                    title,
                    body,
                    data: { type: ACCESS_NOTIFICATION_TYPE, kind: p.kind, grant_id: grant.id },
                    ...(Platform.OS === 'android' ? { color: '#10B981' } : {}),
                },
                trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(p.fireAt) },
            });
        }
        return 'scheduled';
    } catch {
        return 'error';
    }
}

/** Remove every access-period notification on this device (any grant). */
export async function cancelAccessReminders(): Promise<void> {
    if (!supportsLocalNotifications()) return;
    try {
        const pending = await Notifications.getAllScheduledNotificationsAsync();
        await Promise.all(pending
            .filter(n => typeof n.identifier === 'string' && n.identifier.startsWith(PREFIX))
            .map(n => Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})));
    } catch {
        // Nothing scheduled or module unavailable.
    }
}

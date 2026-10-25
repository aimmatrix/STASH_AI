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
// None of them ever mentions the free weekly allowance (D26): a note is scheduled days before it is shown, and the
// operator's switch can change in between. Only live screens that read the server's switch promise the allowance.
//
// Every one deep-links to /access (the recap one to /access/recap), see
// app/_layout.tsx.
//
// Quiet hours, 21:00 to 09:00 local (F13): nothing is sent then.
//  · ending (end - 3 d) that would fall inside them moves LATER, to the next
//    09:00 (the same morning when it falls after midnight). Earlier is not an
//    option: the price only appears 72 h before the end (D16), so a reminder
//    that lands before that window opens would open /access with no price. A
//    move of at most 12 h keeps it inside the 72 h window and more than 2 days
//    before the end;
//  · lastday (end - 24 h) that would fall inside them moves EARLIER, to 19:00 on
//    the evening they start in (so always before the original time, and before
//    the end), never later: a "your free Pro ends" that arrives after it ended
//    is worse than one that comes a few hours early;
//  · ended moves LATER, to the next 09:00 (still after the end, so "has ended"
//    stays true).
// A moved-earlier reminder (lastday) whose new time has already passed while its
// original time is still ahead is not dropped: it falls forward to the next
// waking minute (a minute from now, or the next 09:00), provided that is still
// before the end (R4).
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
// - No amounts on the lock screen (privacy) — no message names money. That is also why
//   the day-7 "first week" note stays generic: it would have to show the person's daily
//   number, which is money, and which is not known here (the Home allowance is built
//   from their transactions, bills and plan) and would be a week old when it is read.
// - Cancelled on purchase / other entitlement (N07) and on sign-out or account
//   switch (N10, see AccessContext). Confirmed-bill reminders are separate
//   notifications and are untouched here (N08).
// - A reminder whose own time is already in the past is skipped, never sent late in a burst. (One
//   whose time was only moved earlier by the quiet-hours rule is still ahead, so it is kept: R4.)

import AsyncStorage from '@react-native-async-storage/async-storage';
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
    /**
     * The quiet-hours move had put it in the past while its own time is still ahead, so it was brought forward
     * to the next waking minute (R4). That time follows the clock, so it is decided once per grant
     * (scheduleAccessReminders): a later run must not send the same reminder again.
     */
    fellForward?: boolean;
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
 * The last-day reminder (end − 24 h). Outside quiet hours it keeps its time;
 * inside them it moves EARLIER, to 19:00 on the evening the quiet period began
 * (21:00 to midnight belongs to that same day, midnight to 09:00 to the day
 * before). Built from local calendar parts, so it holds across a clock change.
 */
export function advanceFireAt(ms: number): number {
    if (!inQuietHours(ms)) return ms;
    const d = new Date(ms);
    const dayOffset = d.getHours() < QUIET_END_HOUR ? -1 : 0;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, EVENING_HOUR, 0, 0, 0).getTime();
}

/**
 * A reminder that must not come EARLIER than its time: the next 09:00 when `ms` falls in quiet hours
 * (the same morning after midnight, the next one from 21:00), else `ms` itself. Built from local
 * calendar parts, so it holds across a clock change.
 */
function laterFireAt(ms: number): number {
    if (!inQuietHours(ms)) return ms;
    const d = new Date(ms);
    const dayOffset = d.getHours() >= QUIET_START_HOUR ? 1 : 0;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + dayOffset, QUIET_END_HOUR, 0, 0, 0).getTime();
}

/**
 * The "ends in 3 days" reminder (end − 72 h): its own time, or the next 09:00 when that is in quiet hours.
 * Never earlier: the price appears at end − 72 h, and this note opens it ("See what it costs"). The move is
 * at most 12 h, so it stays inside the 72 h window and more than 2 days before the end.
 */
export function endingFireAt(ms: number): number {
    return laterFireAt(ms);
}

/** The "has ended" reminder: the end itself, or the next 09:00 when the end falls in quiet hours. */
export function endedFireAt(ms: number): number {
    return laterFireAt(ms);
}

/** A minute of slack so a schedule made right at the boundary is not sent in the past. */
const SLACK_MS = 60_000;

/**
 * Where a reminder lands, or null to skip it. `moved` is its time after the quiet-hours rule, `original` the
 * time it would have had without it.
 *  · `moved` is ahead: use it;
 *  · `moved` has passed but `original` is still ahead (a moved-earlier reminder, R4): fall forward to the next
 *    waking minute, a minute from now or the next 09:00, as long as that is still before the end;
 *  · `original` has passed too: skip, never send late in a burst.
 */
function placeReminder(moved: number, original: number, now: number, endsAt: number): { fireAt: number; fellForward: boolean } | null {
    if (moved > now + SLACK_MS) return { fireAt: moved, fellForward: false };
    if (original <= now + SLACK_MS) return null;
    const at = laterFireAt(now + SLACK_MS);
    return at < endsAt ? { fireAt: at, fellForward: true } : null;
}

/** Pure: what should be scheduled for a grant at `now`. */
export function planAccessReminders(grant: AccessGrant, now: number): AccessReminderPlan[] {
    const plans: AccessReminderPlan[] = [];
    // The first-week note must land before the final recap and the price (D16): a
    // grant too short to hold it before then has none.
    const firstWeekAt = daytimeFireAt(grant.startedAt + ACCESS_FIRST_WEEK_MS);
    if (firstWeekAt < grant.endsAt - ACCESS_RECAP_LEAD_MS && firstWeekAt > now + SLACK_MS) {
        plans.push({ kind: 'recap', identifier: idFor(grant.id, 'recap'), fireAt: firstWeekAt });
    }
    const endingAt = grant.endsAt - ACCESS_ENDING_SOON_MS;
    const lastDayAt = grant.endsAt - ACCESS_LAST_DAY_MS;
    const timed: { kind: AccessReminderKind; moved: number; original: number }[] = [
        { kind: 'ending', moved: endingFireAt(endingAt), original: endingAt },
        { kind: 'lastday', moved: advanceFireAt(lastDayAt), original: lastDayAt },
        { kind: 'ended', moved: endedFireAt(grant.endsAt), original: grant.endsAt },
    ];
    for (const t of timed) {
        const placed = placeReminder(t.moved, t.original, now, grant.endsAt);
        if (placed) {
            plans.push({
                kind: t.kind,
                identifier: idFor(grant.id, t.kind),
                fireAt: placed.fireAt,
                ...(placed.fellForward ? { fellForward: true } : {}),
            });
        }
    }
    return plans;
}

// A fall-forward time follows the clock ("a minute from now"), so unlike every other reminder it is not the
// same on the next run. Without a record, a foreground an hour later would plan another one and send the same
// reminder again each time the app opens until its own time. The record is the time decided on the first run.
const FALLBACK_KEY = (grantId: string, kind: AccessReminderKind) => `access:reminder-fallback:v1:${grantId}:${kind}`;
const FALLBACK_PREFIX = 'access:reminder-fallback:v1:';

async function readFallbackAt(grantId: string, kind: AccessReminderKind): Promise<number | null> {
    try {
        const raw = await AsyncStorage.getItem(FALLBACK_KEY(grantId, kind));
        const at = raw === null ? NaN : Number(raw);
        return Number.isFinite(at) ? at : null;
    } catch {
        return null;
    }
}

async function writeFallbackAt(grantId: string, kind: AccessReminderKind, at: number): Promise<void> {
    try {
        await AsyncStorage.setItem(FALLBACK_KEY(grantId, kind), String(at));
    } catch {
        // Best effort: without the record a later run may plan the reminder again.
    }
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
        let scheduled = 0;
        for (const p of plans) {
            let fireAt = p.fireAt;
            if (p.fellForward) {
                const decided = await readFallbackAt(grant.id, p.kind);
                if (decided !== null) {
                    // Decided on an earlier run: keep that exact time while it is ahead (a re-run changes nothing);
                    // once it has come it has been sent, and it is not sent a second time.
                    if (decided <= now + SLACK_MS) continue;
                    fireAt = decided;
                }
            }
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
                trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(fireAt) },
            });
            if (p.fellForward && fireAt === p.fireAt) await writeFallbackAt(grant.id, p.kind, fireAt);
            scheduled += 1;
        }
        // Every plan was a fall-forward reminder that has already been sent: nothing is due.
        return scheduled > 0 ? 'scheduled' : 'nothing_due';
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
    try {
        const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(FALLBACK_PREFIX));
        if (keys.length > 0) await AsyncStorage.multiRemove(keys);
    } catch {
        // Best effort.
    }
}

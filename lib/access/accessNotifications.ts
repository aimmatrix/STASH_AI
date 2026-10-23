// lib/access/accessNotifications.ts
//
// Two local notifications per free week, scheduled from the grant's exact
// server timestamps (ACCEPTANCE N01–N10; brief §11):
//
//   recap   ends_at − 24 h   "Your week with Stash is ready to review"
//   ended   ends_at          "Your free week has ended. No payment was taken."
//
// - Identifiers carry the grant id, so a re-run (foreground, second device
//   restore, retry) REPLACES rather than duplicates (N05).
// - Only with permission the person already gave; never prompts (N06). The
//   result says whether a schedule was accepted; acceptance is not delivery.
// - No amounts on the lock screen (privacy) — neither message names money.
// - Cancelled on purchase / other entitlement (N07) and on sign-out or account
//   switch (N10, see AccessContext). Confirmed-bill reminders are separate
//   notifications and are untouched here (N08).
// - A fire time already in the past is skipped, never sent late in a burst.

import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { canDeliver, getNotificationPermissionState } from '../notificationPermission';
import { supportsLocalNotifications } from '../notificationService';
import { translateUiString } from '../i18n/translationStore';
import { ACCESS_RECAP_LEAD_MS, type AccessGrant } from './accessPolicy';

export const ACCESS_NOTIFICATION_TYPE = 'access_period';
const PREFIX = 'access_period:';
const recapId = (grantId: string) => `${PREFIX}${grantId}:recap`;
const endedId = (grantId: string) => `${PREFIX}${grantId}:ended`;

export interface AccessReminderPlan {
    kind: 'recap' | 'ended';
    identifier: string;
    fireAt: number;
}

/** Pure: what should be scheduled for a grant at `now`. */
export function planAccessReminders(grant: AccessGrant, now: number): AccessReminderPlan[] {
    const plans: AccessReminderPlan[] = [
        { kind: 'recap', identifier: recapId(grant.id), fireAt: grant.endsAt - ACCESS_RECAP_LEAD_MS },
        { kind: 'ended', identifier: endedId(grant.id), fireAt: grant.endsAt },
    ];
    // A minute of slack so a schedule made right at the boundary is not sent in the past.
    return plans.filter(p => p.fireAt > now + 60_000);
}

export type ScheduleOutcome = 'scheduled' | 'no_permission' | 'unsupported' | 'nothing_due' | 'error';

export async function scheduleAccessReminders(grant: AccessGrant, now: number): Promise<ScheduleOutcome> {
    if (!supportsLocalNotifications()) return 'unsupported';
    try {
        if (!canDeliver(await getNotificationPermissionState())) return 'no_permission';
        const plans = planAccessReminders(grant, now);
        if (plans.length === 0) return 'nothing_due';
        for (const p of plans) {
            await Notifications.cancelScheduledNotificationAsync(p.identifier).catch(() => {});
            const body = p.kind === 'recap'
                ? translateUiString('Your week with Stash is ready to review. Your free access ends tomorrow — no payment is taken.')
                : translateUiString('Your free week has ended. No payment was taken, and your records are still here.');
            await Notifications.scheduleNotificationAsync({
                identifier: p.identifier,
                content: {
                    title: 'Stash AI',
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

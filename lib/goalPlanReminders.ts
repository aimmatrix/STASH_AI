// lib/goalPlanReminders.ts
//
// Client side of the goal saving reminders (docs/plans/goals-saving-reminders-contract.md):
//
//  - where a tapped `goal_saving_reminder` push goes (pure, so it is testable);
//  - asking for OS notification permission in the context of plan setup.
//
// A tap only OPENS something. Nothing here records money.
//
// The notification modules load native code, so they are required lazily:
// importing this file in a test or a screen costs nothing until a function runs.

import type { NotificationPermissionState } from './notificationPermission';

export const GOAL_SAVING_REMINDER_TYPE = 'goal_saving_reminder';

export type GoalSavingReminderRoute =
    | { pathname: '/goals/[id]'; params: { id: string; record: '1' } }
    | { pathname: '/goals' };

/**
 * One goal id: open that goal with `record=1` (the screen opens the review
 * sheet; the tap itself never records). Several, none, or anything malformed:
 * the goals list. `goalIds` is only a hint (ids can be stale by the time the app
 * opens), so the goal screen re-reads current state and falls back itself.
 */
export function goalSavingReminderRoute(data: unknown): GoalSavingReminderRoute {
    const raw = (data as { goalIds?: unknown } | null | undefined)?.goalIds;
    const ids = Array.isArray(raw)
        ? Array.from(new Set(raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim())))
        : [];
    if (ids.length === 1) return { pathname: '/goals/[id]', params: { id: ids[0], record: '1' } };
    return { pathname: '/goals' };
}

/** The same decision as a plain path, for the Linking fallback. */
export function goalSavingReminderPath(route: GoalSavingReminderRoute): string {
    return route.pathname === '/goals/[id]' ? `/goals/${encodeURIComponent(route.params.id)}?record=1` : '/goals';
}

/** Permission now, without asking. 'none' when it cannot be read. Never throws. */
export async function getReminderPermission(): Promise<NotificationPermissionState> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const perm = require('./notificationPermission') as typeof import('./notificationPermission');
        return await perm.getNotificationPermissionState();
    } catch {
        return 'none';
    }
}

export type ReminderPermissionOutcome = 'ready' | 'off';

/**
 * Ask for notification permission when it has never been asked (the OS dialog
 * only appears from 'none'), then register this device's push token so the
 * server can reach it. 'ready' = a reminder can be delivered; 'off' = it
 * cannot (denied, or unsupported). Never throws, never blocks saving a plan.
 */
export async function ensureReminderPermission(): Promise<ReminderPermissionOutcome> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const perm = require('./notificationPermission') as typeof import('./notificationPermission');
        let state = await perm.getNotificationPermissionState();
        if (state === 'none') state = await perm.requestFullPermission();
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { supabase } = require('./supabase') as typeof import('./supabase');
        let userId: string | null = null;
        try {
            const { data } = await supabase.auth.getSession();
            userId = data?.session?.user?.id ?? null;
        } catch {
            userId = null;
        }
        if (userId) void perm.syncNotificationStateToProfile(userId);
        if (!perm.canDeliver(state)) return 'off';
        if (userId) {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            const service = require('./notificationService') as typeof import('./notificationService');
            service.registerPushToken(userId).catch(() => { /* retried on the next sign-in */ });
        }
        return 'ready';
    } catch {
        return 'off';
    }
}

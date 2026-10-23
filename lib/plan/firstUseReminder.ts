/**
 * lib/plan/firstUseReminder.ts
 *
 * "Want a reminder to check your money?" after the first money action (vNext,
 * brief S8). The OS permission follows the person's choice, never precedes it:
 * nothing here runs until they tap Set reminder with a time they can see.
 *
 * Reuses Home's own reminder path (the pre-prompt's): the shared ask cadence is
 * recorded, permission is requested interactively, and only a device that can
 * deliver gets the daily reminder (lib/loggingReminder.enableReminderFromPrompt
 * stores it and schedules the rolling window, skipping a day already checked
 * in). A refusal schedules nothing and leaves the app fully usable.
 */

import { track } from '../analytics';
import { enableReminderFromPrompt } from '../loggingReminder';
import { canDeliver, getNotificationPermissionState, syncNotificationStateToProfile, type NotificationPermissionState } from '../notificationPermission';
import { recordPrepromptShown } from '../notificationPrePromptState';

export type ReminderOutcome = 'set' | 'denied' | 'failed';

export async function setFirstUseReminder(
    userId: string,
    time: { hour: number; minute: number },
): Promise<{ outcome: ReminderOutcome; state: NotificationPermissionState }> {
    try { track('notif_preprompt_action', { action: 'enable', surface: 'first_use' }); } catch { /* best-effort */ }
    await recordPrepromptShown().catch(() => { /* cadence only */ });
    // Required lazily: notificationService loads the native notifications module.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const service = require('../notificationService') as typeof import('../notificationService');
    let status: string = 'undetermined';
    try { status = await service.requestPermissionsInteractively(); } catch { status = 'undetermined'; }
    let state: NotificationPermissionState = 'none';
    try { state = await getNotificationPermissionState(); } catch { state = 'none'; }
    try { track('notif_permission_result', { status, state, surface: 'first_use' }); } catch { /* best-effort */ }
    if (!canDeliver(state)) {
        void syncNotificationStateToProfile(userId);
        return { outcome: 'denied', state };
    }
    service.registerPushToken(userId).catch(() => { /* retried on the next sign-in */ });
    const ok = await enableReminderFromPrompt(userId, time);
    void syncNotificationStateToProfile(userId);
    return { outcome: ok ? 'set' : 'failed', state };
}

/** "Not now": counts as the one ask in the shared cadence, so nothing nags. */
export async function declineFirstUseReminder(): Promise<void> {
    try { track('notif_preprompt_action', { action: 'dismiss', surface: 'first_use' }); } catch { /* best-effort */ }
    await recordPrepromptShown().catch(() => { /* cadence only */ });
}

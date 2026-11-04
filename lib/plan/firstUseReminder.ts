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
import type { ReminderAnswer } from './firstUse';
import { takeStagedPilotSchedule, type PilotSchedule } from './pilotReminderStage';
import { enableReminderFromPrompt, saveLoggingReminder } from '../loggingReminder';
import { canDeliver, getNotificationPermissionState, syncNotificationStateToProfile, type NotificationPermissionState } from '../notificationPermission';
import { recordPrepromptShown } from '../notificationPrePromptState';

export type ReminderOutcome = 'set' | 'denied' | 'failed' | 'off';

/**
 * What Home records on the first-use question for a scheduling outcome (null = a failure leaves the question open).
 * An Off pick (catch-up pilot) is stored as `off`: a chosen answer, not a permission denial.
 */
export function reminderAnswerForOutcome(outcome: ReminderOutcome): ReminderAnswer | null {
    if (outcome === 'failed') return null;
    return outcome === 'set' ? 'set' : outcome === 'off' ? 'off' : 'denied';
}

export async function setFirstUseReminder(
    userId: string,
    time: { hour: number; minute: number },
    /** Catch-up pilot only (ReminderChoiceSheet passes it only then). Omitted = the daily reminder, as before. */
    schedule?: PilotSchedule,
): Promise<{ outcome: ReminderOutcome; state: NotificationPermissionState }> {
    schedule = schedule ?? takeStagedPilotSchedule();
    if (schedule?.cadence === 'off') {
        // Off asks for no permission and schedules nothing; it is stored as an explicit off.
        let state: NotificationPermissionState = 'none';
        try { state = await getNotificationPermissionState(); } catch { state = 'none'; }
        try {
            await saveLoggingReminder(userId, { enabled: false, hour: time.hour, minute: time.minute, source: 'settings' }, { prompt: false });
            return { outcome: 'off', state };
        } catch {
            return { outcome: 'failed', state };
        }
    }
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
    const ok = await enableReminderFromPrompt(userId, time, schedule
        ? { schedule: { cadence: schedule.cadence, weekday: schedule.weekday } }
        : undefined);
    void syncNotificationStateToProfile(userId);
    return { outcome: ok ? 'set' : 'failed', state };
}

/** "Not now": counts as the one ask in the shared cadence, so nothing nags. */
export async function declineFirstUseReminder(): Promise<void> {
    try { track('notif_preprompt_action', { action: 'dismiss', surface: 'first_use' }); } catch { /* best-effort */ }
    await recordPrepromptShown().catch(() => { /* cadence only */ });
}

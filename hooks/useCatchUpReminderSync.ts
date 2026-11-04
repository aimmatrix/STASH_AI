// hooks/useCatchUpReminderSync.ts
//
// Catch-up pilot (slice R): keeps the scheduled reminder slots in step with the
// durable check-in facts. A check-in recorded (or undone) emits
// CATCHUP_CHANGED_EVENT; this re-evaluates the slot then, so "caught up today"
// suppresses today's slot at once and an undo before the slot's time brings it
// back. Also re-evaluates when the app returns to the foreground (a new day, a
// changed time zone, a changed language). With `catchUpPilot` off it does
// nothing: no listener, no read, no timer.
//
// Keyed on the user ID, never the auth `user` object (re-issued on every token
// refresh).

import { useEffect } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { CATCHUP_CHANGED_EVENT } from '../lib/catchUp/storage';
import { catchUpPilotOn } from '../lib/catchUpPilotFlag';
import { syncCatchUpReminderSlots } from '../lib/loggingReminder';

export function useCatchUpReminderSync(): void {
    const { user } = useAuth();
    const userId = user?.id;
    useEffect(() => {
        if (!userId || !catchUpPilotOn()) return undefined;
        const run = () => { void syncCatchUpReminderSlots(userId); };
        run();
        const changed = DeviceEventEmitter.addListener(CATCHUP_CHANGED_EVENT, (event?: { userId?: string }) => {
            if (event?.userId === userId) run();
        });
        const app = AppState.addEventListener('change', next => { if (next === 'active') run(); });
        return () => {
            changed.remove();
            app.remove();
        };
    }, [userId]);
}

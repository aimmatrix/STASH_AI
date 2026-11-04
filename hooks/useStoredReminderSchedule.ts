// hooks/useStoredReminderSchedule.ts
//
// Catch-up pilot: what the reminder choice sheet should open on. The sheet defaults to a daily reminder, so a person
// with a weekly one who only wanted to change the time would silently be switched to daily. This reads the stored
// reminder (on this phone, no network) each time the sheet opens, and hands back its time and its cadence/day.
//
// Flag off, or the sheet closed: reads nothing and returns nothing (the sheet opens as it always did). Keyed on the
// user id, never the auth `user` object; another account's reminder is never shown.

import { useEffect, useState } from 'react';
import type { IsoWeekday, ReminderChoice } from '../lib/catchUpReminder';
import { catchUpPilotOn } from '../lib/catchUpPilotFlag';
import { loadLoggingReminder } from '../lib/loggingReminder';

export interface StoredReminderSchedule {
    time: { hour: number; minute: number };
    schedule: { cadence: ReminderChoice; weekday?: IsoWeekday };
}

export function useStoredReminderSchedule(userId: string | null | undefined, open: boolean): StoredReminderSchedule | null {
    const [stored, setStored] = useState<{ userId: string; value: StoredReminderSchedule } | null>(null);
    useEffect(() => {
        if (!open || !userId || !catchUpPilotOn()) return undefined;
        let alive = true;
        loadLoggingReminder(userId)
            .then((reminder) => {
                if (!alive) return;
                if (!reminder?.enabled) {
                    setStored(null);
                    return;
                }
                setStored({
                    userId,
                    value: {
                        time: { hour: reminder.hour, minute: reminder.minute },
                        schedule: { cadence: reminder.cadence ?? 'daily', ...(reminder.weekday ? { weekday: reminder.weekday } : {}) },
                    },
                });
            })
            .catch(() => { /* the sheet opens on its defaults */ });
        return () => { alive = false; };
    }, [open, userId]);
    return open && stored && stored.userId === userId && catchUpPilotOn() ? stored.value : null;
}

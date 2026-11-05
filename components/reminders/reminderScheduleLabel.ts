// components/reminders/reminderScheduleLabel.ts
//
// The words for a reminder schedule ("Every day at 8:30 pm", "Every Wednesday at
// 8:30 pm"), shared by the schedule choice, the sheet, the settings screen and
// the change notice so they can never disagree. Catch-up pilot only.

import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { IsoWeekday, ReminderCadence } from '../../lib/catchUpReminder';
import { formatReminderTime } from '../NotificationPrePrompt';

/** Localised weekday name for an ISO weekday (1 = Monday ... 7 = Sunday). 2024-01-01 was a Monday. */
export function weekdayName(weekday: IsoWeekday, style: 'long' | 'short' = 'long'): string {
    return new Date(2024, 0, weekday).toLocaleDateString(undefined, { weekday: style });
}

export function reminderScheduleLabel(s: {
    cadence: ReminderCadence;
    weekday?: IsoWeekday;
    hour: number;
    minute: number;
}): string {
    const time = formatReminderTime(s.hour, s.minute);
    if (s.cadence === 'weekly') {
        return fillTokens(translateUiString('Every {day} at {time}'), { '{day}': weekdayName(s.weekday ?? 7), '{time}': time });
    }
    return fillTokens(translateUiString('Every day at {time}'), { '{time}': time });
}

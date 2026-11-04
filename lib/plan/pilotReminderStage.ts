// lib/plan/pilotReminderStage.ts
//
// Catch-up pilot: ReminderChoiceSheet stages the person's daily / weekly / off
// pick just before it calls onSet. Home's handler still calls
// setFirstUseReminder(userId, time) with the time alone, and this is how the pick
// reaches it without Home having to forward a second argument. Consumed once, and
// only if fresh, so a later unrelated call (the morning card) never inherits it.
// Kept apart from lib/plan/firstUseReminder (analytics, notifications) so the
// sheet stays light to import.

import type { IsoWeekday, ReminderChoice } from '../catchUpReminder';

export type PilotSchedule = { cadence: ReminderChoice; weekday?: IsoWeekday };
const STAGED_TTL_MS = 30 * 1000;
let staged: { schedule: PilotSchedule; at: number } | null = null;

export function stagePilotReminderSchedule(schedule: PilotSchedule | null, now: number = Date.now()): void {
    staged = schedule ? { schedule, at: now } : null;
}

export function takeStagedPilotSchedule(now: number = Date.now()): PilotSchedule | undefined {
    const value = staged;
    staged = null;
    return value && now - value.at <= STAGED_TTL_MS ? value.schedule : undefined;
}

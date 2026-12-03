// "Is a promised message still to come today?" (task 1.3). A text that is not itself promised (a pay-landed
// text at 13:00, a morning text for an event that is owed) must not use up the day's one proactive message
// when a promised one is due later that day (the trial notice or pay link, the Sunday review, the evening-before
// event text, the subscription reminder): it waits and rides on it instead, so nothing promised is lost or
// pushed a day late. Used by brain/events.ts (reactive texts) and scheduler/scheduler.ts (owed morning texts).
import type { Snapshot, UserState } from '../types';
import { addDays, localMinutes, toLocalIsoDay, weekdayOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { EVENT_TEXT_HOUR } from '../scheduler/proactive';
import { dueTomorrow, isLinking } from './linking';
import { eventsOn } from './memory';
import { memoriesOf } from './memoryTurn';
import { trialStepToday, updatesStopped } from './trial';
import { wants } from './notifyPrefs';

/**
 * True when, later today (before the 18:00 evening message is built), one of the user's promised messages is
 * still due. From 18:00 on there is nothing later that is promised (the evening message is being built now), so
 * it is false. Paused users are never messaged, so false.
 */
export function promisedLater(state: UserState, now: Date, snap: Snapshot): boolean {
  const { profile, flags } = state;
  if (profile.paused) return false;
  const tz = timeZoneFor(profile);
  if (localMinutes(now, tz) >= EVENT_TEXT_HOUR * 60) return false;
  const day = toLocalIsoDay(now, tz);
  if (trialStepToday(state, day)) return true;
  if (isLinking(state) || updatesStopped(profile, now)) return false;
  const sunday = weekdayOf(day) === 7;
  // (NOTIFY_PREFS_ENABLED=1 only: a recap they turned off is not coming, so nothing waits for it.)
  if (sunday && flags.reviewSentWeek !== snap.plan.weekStart && wants(state, 'recap')) return true;
  if (!sunday && eventsOn(memoriesOf(state), addDays(day, 1)).length > 0) return true;
  if (flags.subReminders && dueTomorrow(state, day, snap.analysis.obligations).length > 0) return true;
  return false;
}

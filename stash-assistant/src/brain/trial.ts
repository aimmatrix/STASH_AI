// The 7-day free trial for people who sign up on the website.
//   day 6, 18:00   "your free week ends tomorrow"
//   day 7, 18:00   the £4.99/month payment link
//   day 8, 18:00   if not paid: "did the payment go through OK?" with the link again (the link itself, if day 7's never went)
//   from day 9     unpaid: updates stop; any text gets the link (HELP gets support)
// Demo-persona users have no trialEndsAt and never see any of this.
import type { Deps, IsoDay, Profile, UserState } from '../types';
import * as lc from '../copy/linking';
import { addDays, localMinutes, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { normaliseText } from './rules';
import { payUrl, type Say } from './linking';

export type TrialPhase = 'none' | 'trial' | 'last_day' | 'grace' | 'ended' | 'paid';

export function trialPhase(profile: Profile, now: Date): TrialPhase {
  if (!profile.trialEndsAt) return 'none';
  if (profile.paidAt) return 'paid';
  const tz = timeZoneFor(profile);
  const endDay = toLocalIsoDay(new Date(profile.trialEndsAt), tz);
  const today = toLocalIsoDay(now, tz);
  if (today < endDay) return 'trial';
  if (today === endDay) return 'last_day';
  if (today === addDays(endDay, 1)) return 'grace';
  return 'ended';
}

/** True when proactive updates (reviews, reminders, alerts) should stop. */
export function updatesStopped(profile: Profile, now: Date): boolean {
  return trialPhase(profile, now) === 'ended';
}

/** The hour (user-local) from which a day's trial message is due. */
export const TRIAL_MESSAGE_HOUR = 18;

/**
 * Which trial message belongs to this local day, whatever the time of day: the day-before notice, the last-day pay
 * link, or the day-after follow-up (the first link, when the last day's never went). Null once sent, paid or paused.
 */
export function trialStepToday(state: UserState, day: IsoDay): TrialDue['step'] | null {
  const { profile, flags } = state;
  if (!profile.trialEndsAt || profile.paidAt || profile.paused) return null;
  const endDay = toLocalIsoDay(new Date(profile.trialEndsAt), timeZoneFor(profile));
  if (day === addDays(endDay, -1) && !flags.trialNoticeSent) return 'notice';
  if (day === endDay && !flags.trialLinkSent) return 'link';
  if (day === addDays(endDay, 1) && !flags.trialFollowUpSent) return flags.trialLinkSent ? 'follow_up' : 'link_late';
  return null;
}

/** A trial message that is due, as one part of the day's one proactive message (see scheduler/proactive.ts). */
export interface TrialDue {
  /** Which message: the day-before notice, the last-day pay link, or the day-after follow-up (first link when the last day's never went). */
  step: 'notice' | 'link' | 'follow_up' | 'link_late';
  text: string;
  /** The same message with no question in it, for riding on a message that already asks one. */
  plain?: string;
  /** Records that it was sent. The caller runs this once the message is in the day's message, before sending. */
  done(): void;
}

/**
 * The trial message due today, if any, from 18:00 user-local on its day (day 6 notice, day 7 pay link,
 * day 8 follow-up). It is only built here, never sent: the scheduler puts it into the day's one proactive
 * message (with whatever else is due) and calls done(). Not due before 18:00, once sent, once paid or while paused.
 */
export function trialDue(deps: Deps, state: UserState, now: Date): TrialDue | null {
  const { profile, flags } = state;
  const tz = timeZoneFor(profile);
  if (localMinutes(now, tz) < TRIAL_MESSAGE_HOUR * 60) return null;
  const step = trialStepToday(state, toLocalIsoDay(now, tz));
  if (!step) return null;
  const url = payUrl(deps, state);
  switch (step) {
    case 'notice': return { step, text: lc.trialEndsTomorrow(), done: () => { flags.trialNoticeSent = true; } };
    case 'link': return { step, text: lc.trialEndsToday(url), done: () => { flags.trialLinkSent = true; } };
    case 'follow_up': return { step, text: lc.trialFollowUp(url), plain: lc.trialFollowUpPlain(url), done: () => { flags.trialFollowUpSent = true; } };
    // The link never went out on the last day (the service was down): this one is the first, so it cannot say "again".
    case 'link_late': return { step, text: lc.trialLinkLate(url), done: () => { flags.trialFollowUpSent = true; flags.trialLinkSent = true; } };
  }
}

/** A text after the trial: the link (or support for HELP). False = carry on as normal. */
export async function trialReply(deps: Deps, state: UserState, raw: string, now: Date, say: Say): Promise<boolean> {
  const phase = trialPhase(state.profile, now);
  const help = /^(?:help|it'?s not working|not working|payment (?:failed|not working)|it didn'?t work|didn'?t work)$/.test(normaliseText(raw));
  if (phase === 'ended') {
    await say('trial', help ? lc.trialHelp(payUrl(deps, state)) : lc.trialEnded(payUrl(deps, state)));
    return true;
  }
  if ((phase === 'grace' || phase === 'last_day') && help && state.flags.trialLinkSent) {
    await say('trial', lc.trialHelp(payUrl(deps, state)));
    return true;
  }
  return false;
}

/** Payment completed (Stripe webhook or the test page): record it and say thanks. */
export async function markPaid(deps: Deps, state: UserState): Promise<void> {
  if (state.profile.paidAt) return;
  state.profile.paidAt = deps.clock.now().toISOString();
  deps.store.put(state);
  await deps.send(state.profile.userId, 'trial', lc.paid());
  deps.store.put(state);
}

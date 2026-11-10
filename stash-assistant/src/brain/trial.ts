// The 7-day free trial for people who sign up on the website.
//   day 6, 18:00   "your free week ends tomorrow"
//   day 7, 18:00   the £4.99/month payment link
//   day 8, 18:00   if not paid: "did the payment go through OK?" with the link again (the link itself, if day 7's never went)
//   from day 9     unpaid: updates stop; any text gets the link (HELP gets support)
// Demo-persona users have no trialEndsAt and never see any of this.
import type { Deps, Profile, UserState } from '../types';
import * as lc from '../copy/linking';
import { addDays, isQuietHours, localAt, toLocalIsoDay } from '../clock';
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

/** 18:00 each day: the trial message due today, if any. */
export async function trialTick(deps: Deps, state: UserState, now: Date): Promise<void> {
  const { profile, flags } = state;
  if (!profile.trialEndsAt || profile.paidAt) return;
  const tz = timeZoneFor(profile);
  const endDay = toLocalIsoDay(new Date(profile.trialEndsAt), tz);
  const today = toLocalIsoDay(now, tz);
  const send = (text: string) => deps.send(profile.userId, 'trial', text);
  if (today === addDays(endDay, -1) && !flags.trialNoticeSent) {
    flags.trialNoticeSent = true;
    await send(lc.trialEndsTomorrow());
  } else if (today === endDay && !flags.trialLinkSent) {
    flags.trialLinkSent = true;
    await send(lc.trialEndsToday(payUrl(deps, state)));
  } else if (today === addDays(endDay, 1) && !flags.trialFollowUpSent) {
    flags.trialFollowUpSent = true;
    // The link never went out on the last day (the service was down): this one is the first, so it cannot say "again".
    if (flags.trialLinkSent) await send(lc.trialFollowUp(payUrl(deps, state)));
    else {
      flags.trialLinkSent = true;
      await send(lc.trialLinkLate(payUrl(deps, state)));
    }
  }
}

/**
 * Real clock only: the pay link is the one trial message that must not be lost to a short outage. When the
 * 18:00 slot of the last trial day was missed, it goes at the first moment that day outside quiet hours, and
 * counts as that day's one proactive message. Returns true when it sent. (A link that cannot go that day is
 * covered by the day-after follow-up, which then says it is the first.)
 */
export async function sendMissedTrialLink(deps: Deps, state: UserState, now: Date): Promise<boolean> {
  const { profile, flags } = state;
  if (!profile.trialEndsAt || profile.paidAt || profile.paused || flags.trialLinkSent) return false;
  const tz = timeZoneFor(profile);
  const endDay = toLocalIsoDay(new Date(profile.trialEndsAt), tz);
  if (toLocalIsoDay(now, tz) !== endDay || isQuietHours(now, tz)) return false;
  if (now.getTime() < localAt(endDay, '18:00', tz).getTime()) return false;
  flags.trialLinkSent = true;
  flags.lastProactiveDay = endDay;
  await deps.send(profile.userId, 'trial', lc.trialEndsToday(payUrl(deps, state)));
  return true;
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

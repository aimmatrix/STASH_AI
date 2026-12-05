// Owner, 5 Dec 2026: "give the 2 14 days starting now" (two team testers). A person's free days, set by hand from now, that linking a
// bank never moves (brain/trial.ts startTrialAtLink skips anyone with profile.trialDays). Their held welcome (never sent) is written
// again so it names these days. Run through scripts/set-trial.ts only.
import { everPaid } from '../billing/subscription';
import { refreshHeldIntro } from './heldIntro';
import { founderClock } from './trial';
import type { UserState } from '../types';

/** Gives this person `days` free days from `now`. False (nothing changed) for anyone who has paid or is a founder. */
export function setTrialByHand(state: UserState, days: number, now: Date, env: Record<string, string | undefined> = process.env): boolean {
  const p = state.profile;
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('Days must be a whole number from 1 to 90.');
  if (everPaid(p) || founderClock(p) !== undefined) return false;
  p.trialDays = days;
  p.trialEndsAt = new Date(now.getTime() + days * 86_400_000).toISOString();
  state.flags.trialNoticeSent = false;
  state.flags.trialLinkSent = false;
  state.flags.trialFollowUpSent = false;
  refreshHeldIntro(state, env);
  return true;
}

/** "+447700900001=14,+447700900002=14" → [[phone, days], ...]. Throws on anything else. */
export function parseTrialSet(raw: string | undefined): Array<[string, number]> {
  const parts = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) throw new Error('TRIAL_SET is empty: give "+44...=14,+44...=14".');
  return parts.map((s) => {
    const m = /^(\+\d{7,15})=(\d{1,2})$/.exec(s);
    if (!m) throw new Error('TRIAL_SET must look like "+447700900001=14".');
    return [m[1], Number(m[2])];
  });
}

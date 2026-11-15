// A founder with a live subscription is not charged during the founder period (owner decision of 11 Nov 2026, question 82).
//
// The waitlist payment is one-off, so a founder normally has no subscription at all. But it can happen: a person who subscribed before
// the founders list held their number is a founder from the moment it does, with a subscription that would keep charging them through
// months that are meant to be free. For them Stash asks the payment provider to PAUSE COLLECTION on that subscription for the founder
// period (billing/provider.ts pauseCollection; Stripe: POST /v1/subscriptions/{id}, pause_collection[behavior]=void), with the end of
// their last free day as the time it resumes by itself. In the beta (no LAUNCH_DATE) there is no such day yet, so the pause is set with
// no end, and the end is added when the launch date becomes known. The subscription stays active, so the person keeps access throughout,
// and nothing is messaged to them about it.
//
// When it runs: once per subscription, from the real clock's tick (scheduler/scheduler.ts tickUser), and it is remembered on the record
// (SubscriptionRecord.founderPause), so a tick that finds it done makes no call. `founderPausePlan` is pure and decides; nothing is
// awaited unless it returns a step.
//
// SAFE DIRECTIONS (give these weight): never charge anyone early, never cut anyone off.
//  - A failure (no provider, a Stripe error, a time-out) changes nothing for the person: access is untouched, the record only notes the
//    time, ONE operator line is written (the subscription id, never a secret, a phone number, an email or Stripe's own words), and it is
//    tried again no sooner than FOUNDER_PAUSE_RETRY_MS later.
//  - A simulator's made-up subscription (`sub_sim_…`) and one already over have nothing to pause; nor has one that will not charge again
//    (cancel at period end, refunded, lapsed).
//  - A pause is never left on for ever. A pause set with an end resumes by itself at the provider. A pause set with no end (the beta) gets
//    its end as soon as the launch date is known, and is resumed here if the founder period is already over by then. A person who is
//    POSITIVELY no longer a founder (the buyers list holds other people and not them: a refund took them off it) is resumed here.
//  - Unsure is not "no longer a founder": an EMPTY buyers list (no file yet, a fresh disk) resumes nobody, because resuming a real founder
//    would charge them early. Such a pause stays until the list is back.
//  - A launch date moved so that the founder period is already over leaves an existing pause to end at the time the provider was given
//    (later, never earlier).
import type { Deps, FounderPauseRecord, UserState } from '../types';
import { addDays, localAt } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { errorName } from '../log';
import { stripeWhy } from '../server/stripe';
import { founderEndDay, founderList, isFounder, type FounderEnv, type FounderList } from './founders';
import { paymentProvider } from './provider';
import { billingRuns } from './subscription';
import { bankPauseHeld } from './bankPause';

/** How long after a failed pause or resume the next try waits (a sane pace: four tries a day, not one a minute). */
export const FOUNDER_PAUSE_RETRY_MS = 6 * 60 * 60 * 1000;

/** Statuses after which the provider will never charge this subscription again: nothing to pause or resume. */
const OVER = new Set(['canceled', 'incomplete_expired', 'incomplete']);

export type FounderPauseStep =
  /** Ask the provider to pause collection; `resumesAt` null = no end yet (the beta). */
  | { do: 'pause'; subscriptionId: string; resumesAt: Date | null }
  /** Ask the provider to collect again. */
  | { do: 'resume'; subscriptionId: string }
  /** The pause's own end has passed, so the provider has resumed by itself: remember it (no call). */
  | { do: 'note_resumed'; subscriptionId: string };

/** The instant a founder's free period ends for this person: the end of their last free day in their own zone. Null in the beta. */
export function founderPauseEnd(state: UserState, env: FounderEnv = process.env): Date | null {
  const endDay = founderEndDay(env);
  return endDay ? localAt(addDays(endDay, 1), '00:00', timeZoneFor(state.profile)) : null;
}

/**
 * What, if anything, is to be asked of the payment provider for this person now. Pure: reads the record, the clock, the launch date and
 * the buyers list. Null = nothing to do (the common case: no subscription, not a founder, already done, or a failed try still waiting).
 */
export function founderPausePlan(state: UserState, now: Date, env: FounderEnv = process.env, list: FounderList = founderList(env, now.getTime())): FounderPauseStep | null {
  const { profile } = state;
  const sub = profile.subscription;
  if (!sub || OVER.has(sub.status) || sub.subscriptionId.startsWith('sub_sim_')) return null;
  const subscriptionId = sub.subscriptionId;
  const fp = sub.founderPause;
  const paused = Boolean(fp?.pausedAt) && !fp?.resumedAt;
  const failed = fp?.failedAt ? Date.parse(fp.failedAt) : NaN;
  // A failed try waits its turn (a stored time that cannot be read is tried again now, and the try writes a proper one).
  const waiting = Number.isFinite(failed) && now.getTime() - failed < FOUNDER_PAUSE_RETRY_MS;
  const founder = isFounder(profile, list);
  const end = founderPauseEnd(state, env);

  if (founder && (end === null || now.getTime() < end.getTime())) {
    // Inside the founder period. Only a subscription that would still charge them needs pausing.
    if (!billingRuns(profile, now)) return null;
    const target = end ? end.toISOString() : null;
    if (paused && (fp?.resumesAt ?? null) === target) return null; // done: asked once, remembered
    return waiting ? null : { do: 'pause', subscriptionId, resumesAt: end };
  }

  // Not a founder, or the founder period is over. Only a pause Stash set, and has not seen end, matters from here.
  if (!paused) return null;
  const until = fp?.resumesAt ? Date.parse(fp.resumesAt) : NaN;
  if (Number.isFinite(until) && until <= now.getTime()) return { do: 'note_resumed', subscriptionId };
  if (founder) {
    // The period is over. A pause with an end still ahead (the launch date was moved) ends then: later, never earlier. One with no end
    // (set in the beta, and Stash was not there to add the date) must be ended here, or it would never end.
    return fp?.resumesAt ? null : waiting ? null : { do: 'resume', subscriptionId };
  }
  // No longer a founder. FAIL-SAFE: only when that is positive (the list holds other people and not them). An empty list is "unsure".
  if (list.phones.size === 0) return null;
  return waiting ? null : { do: 'resume', subscriptionId };
}

/**
 * Carries out `founderPausePlan`'s step, if there is one, and remembers the outcome on the subscription record. Returns true when the
 * record changed or the provider was asked. Never throws; never changes access; a person deleted while the provider was being asked is
 * not saved back.
 */
export async function settleFounderPause(deps: Pick<Deps, 'store' | 'billing' | 'log'>, state: UserState, now: Date, env: FounderEnv = process.env): Promise<boolean> {
  const step = founderPausePlan(state, now, env);
  if (!step) return false;
  const sub = state.profile.subscription!;
  const mine = (): boolean => deps.store.get(state.profile.userId) === state && state.profile.subscription === sub;
  const remember = (next: FounderPauseRecord): void => {
    for (const k of Object.keys(next) as (keyof FounderPauseRecord)[]) if (next[k] === undefined) delete next[k];
    sub.founderPause = next;
    deps.store.put(state);
  };
  if (step.do === 'note_resumed') {
    remember({ ...sub.founderPause, resumedAt: now.toISOString(), failedAt: undefined });
    return true;
  }
  // Run 9 task 22.1: while a bank-lock pause is held (billing/bankPause.ts) the provider is already paused with no end. A call now would
  // end it early (a resume) or give it an end (a pause until the founder's last free day) while the person is still locked out, so the
  // step is only remembered; when the lock lifts, syncBankPause gives the founder's own end back (or resumes, if it is over).
  if (bankPauseHeld(sub)) {
    if (step.do === 'pause') remember({ pausedAt: sub.founderPause?.pausedAt && !sub.founderPause.resumedAt ? sub.founderPause.pausedAt : now.toISOString(), resumesAt: step.resumesAt ? step.resumesAt.toISOString() : null });
    else remember({ ...sub.founderPause, resumedAt: now.toISOString(), failedAt: undefined });
    return true;
  }
  const what = step.do === 'pause' ? 'pause' : 'resume';
  /** ONE operator line per failed try: the subscription id is the only handle; never a secret, a phone, an email or Stripe's words. */
  const failed = (why: string): void => {
    if (!mine()) return;
    remember({ ...sub.founderPause, failedAt: now.toISOString() });
    deps.log?.(`billing could not ${what} a founder's subscription: subscription ${step.subscriptionId}, ${why}; nothing changed for them, it is tried again later`);
  };
  const provider = paymentProvider(deps);
  const ask = step.do === 'pause' ? provider?.pauseCollection : provider?.resumeCollection;
  if (!provider || typeof ask !== 'function') { failed('payments not set up'); return true; }
  try {
    if (step.do === 'pause') await provider.pauseCollection!(step.subscriptionId, step.resumesAt);
    else await provider.resumeCollection!(step.subscriptionId);
  } catch (err) {
    failed(`${errorName(err)}${stripeWhy(err)}`);
    return true;
  }
  if (!mine()) return true; // deleted (or the subscription replaced) while the provider was asked: nothing is saved back
  if (step.do === 'pause') {
    const before = sub.founderPause;
    const stillPaused = before?.pausedAt !== undefined && before.resumedAt === undefined;
    remember({ pausedAt: stillPaused ? before!.pausedAt : now.toISOString(), resumesAt: step.resumesAt ? step.resumesAt.toISOString() : null });
  } else {
    remember({ ...sub.founderPause, resumedAt: now.toISOString(), failedAt: undefined });
  }
  return true;
}

// Run 9 task 22.1 (191): no charge while locked out. Rides on BANK_REQUIRED (no switch of its own): with BANK_REQUIRED unset the standing
// is never 'locked', so nothing is paused and SubscriptionRecord.bankPause is never written; the service is exactly as before.
//
//   - The 7 grace days change nothing.
//   - The standing becomes 'locked' (brain/bankRequired.ts bankStanding) and the person has a subscription that would charge them
//     (billingRuns): Stash asks the payment provider to PAUSE COLLECTION with no end (billing/provider.ts pauseCollection, the same call
//     founders use) and records sub.bankPause = { pausedAt }. Only then does the lock message say payments are paused (copy/linking.ts
//     relinkLocked `paused`). No provider, no pauseCollection, or a failed call: no claim, the record notes failedAt, one operator line
//     (the subscription id only), and it is tried again no sooner than BANK_PAUSE_RETRY_MS later.
//   - The lock lifts (re-linked: bank/sync.ts completeRelink / landBank; the broken bank removed while another works: brain/banksTurn.ts;
//     or BANK_REQUIRED switched off): Stash resumes collection and clears the record. The re-link (or removal) confirmation carries one
//     line saying so (paymentsBackLine), only when a pause was in place. A failed resume is retried on a later tick, silently: the person
//     is never told twice.
//   - Removing the LAST bank leaves the person 'unlinked' (they still cannot use Stash): an existing pause stays until a bank is linked.
//   - FOUNDERS: a founder pause is never ended early. A lock over a founder pause with no end needs no call (already paused, no end). A
//     lock over a founder pause WITH an end replaces it with no end (or the provider would start charging at that end while locked); when
//     the lock lifts and the founder period still covers now, the founder's end is given back (pauseCollection with it) instead of a
//     resume. While a bank pause is held, billing/founderPause.ts records its own steps without calling the provider (bankPauseHeld).
//   - LOCK_FREEZES_TRIAL = false (owner answer 5, 15 Nov 2026): the free week keeps counting while locked. Nothing here touches
//     profile.trialEndsAt.
//
// When it runs: syncBankPause from the real clock's tick (scheduler/scheduler.ts tickUser, beside the founder pause; nothing is awaited
// unless bankPausePlan returns a step), and directly (immediate, no retry wait) from the re-link and remove paths so the confirmation can
// say what happened.
//
// SAFE DIRECTIONS: never claim a pause that the provider did not accept; never cut anyone off (access is untouched: the subscription stays
// active while paused); never end a founder's free period early; never log a secret, a phone number, an email or the provider's words.
import type { Deps, SubscriptionRecord, UserState } from '../types';
import { bankStanding } from '../brain/bankRequired';
import { errorName } from '../log';
import { stripeWhy } from '../server/stripe';
import { paymentProvider } from './provider';
import { billingRuns } from './subscription';

type Env = Record<string, string | undefined>;

/** Owner answer 5 (15 Nov 2026): the free week is NOT frozen while locked out; it keeps counting. */
export const LOCK_FREEZES_TRIAL = false;

/** How long after a failed pause or resume the next try waits (the founder pause's pace: four tries a day). */
export const BANK_PAUSE_RETRY_MS = 6 * 60 * 60 * 1000;

/** Statuses after which the provider will never charge this subscription again: nothing to pause or resume. */
const OVER = new Set(['canceled', 'incomplete_expired', 'incomplete']);

export type BankPauseStep =
  | { do: 'pause'; subscriptionId: string }
  | { do: 'resume'; subscriptionId: string }
  /** A pause that never took (only a failed try on record) and the lock has lifted: forget it, no call. */
  | { do: 'clear' };

export type BankPauseOutcome = 'paused' | 'pause_failed' | 'resumed' | 'resume_failed' | 'founder_holds' | 'cleared';

/** True while Stash holds a bank pause on this subscription (the provider accepted it and the lock has not been seen to lift). */
export function bankPauseHeld(sub: SubscriptionRecord | undefined): boolean {
  return !!sub?.bankPause?.pausedAt && !OVER.has(sub.status);
}

/** The founder pause that covers `now`, if any: its own end (null = none set). */
function founderHold(sub: SubscriptionRecord, now: Date): { until: Date | null } | null {
  const fp = sub.founderPause;
  if (!fp?.pausedAt || fp.resumedAt) return null;
  if (!fp.resumesAt) return { until: null };
  const until = Date.parse(fp.resumesAt);
  if (!Number.isFinite(until)) return { until: null };
  return until > now.getTime() ? { until: new Date(until) } : null;
}

/**
 * What, if anything, is to be done about a bank pause now. Pure. Null = nothing (the common case: not locked and no record; already
 * paused; a failed try still waiting, unless `immediate`).
 */
export function bankPausePlan(state: UserState, now: Date, env: Env = process.env, o: { immediate?: boolean } = {}): BankPauseStep | null {
  const sub = state.profile.subscription;
  if (!sub || OVER.has(sub.status) || sub.subscriptionId.startsWith('sub_sim_')) return null;
  const bp = sub.bankPause;
  const failed = bp?.failedAt ? Date.parse(bp.failedAt) : NaN;
  const waiting = !o.immediate && Number.isFinite(failed) && now.getTime() - failed < BANK_PAUSE_RETRY_MS;
  const standing = bankStanding(state, now, env).kind;
  if (standing === 'locked') {
    if (bp?.pausedAt || !billingRuns(state.profile, now)) return null;
    return waiting ? null : { do: 'pause', subscriptionId: sub.subscriptionId };
  }
  if (!bp) return null;
  // 'unlinked' (they removed their last bank): still no use of Stash, so a pause in place stays. A failed try waits for the lock.
  if (standing === 'unlinked') return null;
  if (!bp.pausedAt) return { do: 'clear' };
  return waiting ? null : { do: 'resume', subscriptionId: sub.subscriptionId };
}

/**
 * Carries out bankPausePlan's step and remembers the outcome on the subscription record. Null = nothing was due. Never throws; never
 * changes access; a person deleted (or whose subscription was replaced) while the provider was asked is not saved back.
 */
export async function syncBankPause(
  deps: Pick<Deps, 'store' | 'billing' | 'log'>, state: UserState, now: Date, o: { env?: Env; immediate?: boolean } = {},
): Promise<BankPauseOutcome | null> {
  const step = bankPausePlan(state, now, o.env ?? process.env, { immediate: o.immediate });
  if (!step) return null;
  const sub = state.profile.subscription!;
  const mine = (): boolean => deps.store.get(state.profile.userId) === state && state.profile.subscription === sub;
  const save = (next: SubscriptionRecord['bankPause']): void => {
    if (next) sub.bankPause = next; else delete sub.bankPause;
    deps.store.put(state);
  };
  if (step.do === 'clear') { save(undefined); return 'cleared'; }
  const hold = founderHold(sub, now);
  const what = step.do;
  /** ONE operator line per failed try: the subscription id is the only handle; never a secret, a phone, an email or Stripe's words. */
  const failed = (why: string): BankPauseOutcome => {
    if (mine()) {
      save({ ...sub.bankPause, failedAt: now.toISOString() });
      deps.log?.(`billing could not ${what} a subscription for a bank lock: subscription ${step.subscriptionId}, ${why}; it is tried again later`);
    }
    return what === 'pause' ? 'pause_failed' : 'resume_failed';
  };

  if (step.do === 'pause') {
    // A founder pause with no end already stops collection with no end: nothing to ask.
    if (hold && hold.until === null) { save({ pausedAt: now.toISOString() }); return 'paused'; }
    const provider = paymentProvider(deps);
    if (!provider || typeof provider.pauseCollection !== 'function') return failed('payments not set up');
    try { await provider.pauseCollection(step.subscriptionId, null); } catch (err) { return failed(`${errorName(err)}${stripeWhy(err)}`); }
    if (!mine()) return 'paused';
    save({ pausedAt: now.toISOString() });
    return 'paused';
  }

  // Resume. A founder period that still covers now is never ended early: its own end is given back (or, with no end, nothing is asked).
  if (hold && hold.until === null) { save(undefined); return 'founder_holds'; }
  const provider = paymentProvider(deps);
  const ask = hold ? provider?.pauseCollection : provider?.resumeCollection;
  if (!provider || typeof ask !== 'function') return failed('payments not set up');
  try {
    if (hold) await provider.pauseCollection!(step.subscriptionId, hold.until);
    else await provider.resumeCollection!(step.subscriptionId);
  } catch (err) {
    return failed(`${errorName(err)}${stripeWhy(err)}`);
  }
  if (mine()) save(undefined);
  return hold ? 'founder_holds' : 'resumed';
}

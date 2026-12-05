// The 7-day free trial for people who sign up on the website.
//   first Sunday   the payment link, riding on that Sunday's weekly review, when the Sunday falls inside the trial before its
//                  last day (task 5.3; OWNER: confirm). It is part of that day's one message, never a second one.
//   day 6, 18:00   "your free week ends tomorrow" (says "use the link I sent on Sunday" when the link has gone)
//   day 7, 18:00   the payment link, when it has not gone yet (the last trial day)
//   day 8, 18:00   if not paid: "did the payment go through OK?" with the link again (the link itself, if none went before)
//   from day 9     unpaid: updates stop; any text gets the link (HELP gets support)
// The price is per country (billing/price.ts). A country with no price at all (none by default since task 8.3) gets one
// "price coming soon" line the day before the trial ends, no link, and no end: updates carry on.
// Demo-persona users have no trialEndsAt and never see any of this.
//
// FOUNDERS (task 8.3, billing/founders.ts): a founder with no subscription is on the founder clock instead of the free week. In the beta
// (LAUNCH_DATE unset) there is no end at all; with a launch date the end is their local day three calendar months after it, and the
// same steps run then in founder words: the notice the day before, the pay link that day (never earlier: no Sunday link, and the pay
// page takes no payment before that day), the follow-up the day after, updates stop the day after that. Never charged or cut off early.
import type { Deps, IsoDay, Profile, SubscriptionRecord, UserState } from '../types';
import * as lc from '../copy/linking';
import * as bc from '../copy/billing';
import { day as dayText } from '../copy/format';
import { addDays, diffDays, localAt, localMinutes, toLocalIsoDay, weekdayOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { priceForUser } from '../billing/price';
import { accessOf, everPaid, restartAllowed, subscriptionAccess } from '../billing/subscription';
import { founderTrialEnd, paidAtOnly } from '../billing/founders';
import { hasTextedFirst } from '../transport/trust';
import { paidThanksTemplate, templateOpts } from '../transport/templates';
import { normaliseText } from './rules';
import { payUrl, type Say } from './linking';
import { stillThere } from './stop';
import { daysSince, track } from '../analytics';

export type TrialPhase = 'none' | 'trial' | 'last_day' | 'grace' | 'ended' | 'paid';

/** The founder end from the launch date alone (12:00 local on the last free day); undefined / null as founderClock. */
function founderRawEnd(profile: Profile): string | null | undefined {
  const sub = profile.subscription;
  if (sub && sub.status !== 'incomplete') return undefined;
  return founderTrialEnd(profile);
}

/**
 * Has this founder's end been set on their record yet (settleTrialPrice)? Their trialEndsAt is then at or after the launch-date end:
 * either that end, a later one it was moved to (it had passed before Stash saw them), or their own free week ending later still.
 */
function founderArmed(profile: Profile, raw: string): boolean {
  const own = profile.trialEndsAt ? Date.parse(profile.trialEndsAt) : NaN;
  return Number.isFinite(own) && own >= Date.parse(raw);
}

/**
 * The founder clock: undefined = not on it (not a founder, or a founder who has subscribed: billing notes apply to them); null = a
 * founder in the beta (no end yet); otherwise their end as a trial-end instant: their trialEndsAt once it is set (the LATER of the
 * launch-date end, their own free week's end, and tomorrow when both had passed), else the launch-date end.
 */
export function founderClock(profile: Profile): string | null | undefined {
  const raw = founderRawEnd(profile);
  if (!raw) return raw;
  return founderArmed(profile, raw) ? profile.trialEndsAt! : raw;
}

export function trialPhase(profile: Profile, now: Date): TrialPhase {
  // Access follows the subscription (billing/subscription.ts), not paidAt. 'paid' = has access through a payment (or a founder in the
  // beta); a subscriber whose paid period is over is 'ended' like an unpaid trial (updates stop, any text gets the way to restart).
  const a = accessOf(profile, now);
  const fc = founderClock(profile);
  if (a.access && !(a.state === 'founder' && fc)) return 'paid';
  if (a.state === 'ended') return priceForUser(profile) ? 'ended' : 'none'; // no price in their country: nothing to restart with, updates carry on
  // A founder whose end is not on their record yet has had no notice or link: FAIL-SAFE, still in their free period (never 'ended'
  // before a payable link). settleTrialPrice sets the end at the start of every scheduler pass.
  if (typeof fc === 'string' && !founderArmed(profile, fc)) return 'trial';
  const trialEnd = fc ?? profile.trialEndsAt;
  if (!trialEnd) return 'none';
  // No price in their country: nothing to pay, so there is no trial end (updates carry on, no pay link).
  if (!priceForUser(profile)) return 'none';
  const tz = timeZoneFor(profile);
  const endDay = toLocalIsoDay(new Date(trialEnd), tz);
  const today = toLocalIsoDay(now, tz);
  if (today < endDay) return 'trial';
  if (today === endDay) return 'last_day';
  if (today === addDays(endDay, 1)) return 'grace';
  return 'ended';
}

/** From this local time a new day's pay link cannot go that evening (quiet hours start at 21:30), so a restarted trial ends tomorrow. */
const LATE_MINUTES = 21 * 60 + 30;

/**
 * A price has just been set for someone whose country had none (Nigeria before PRICE_NG_MONTHLY): their trial never ended
 * while there was nothing to pay, so it must not end the moment a price appears (updates would stop with no pay link ever
 * sent). FAIL-SAFE: never end access before a payable link has gone. Run at the start of every scheduler tick (idempotent).
 *  - while there is no price the user is marked (flags.trialUnpriced);
 *  - when a price first applies, the mark is cleared and the trial's notice/link/follow-up are due afresh. If the trial's
 *    last day has already passed, the last day becomes today (or tomorrow when it is past 21:30), so the pay link goes at the
 *    next allowed slot as that day's one message, then the follow-up the day after, and updates stop only after that.
 * Returns true when the user's record changed (the caller saves it).
 */
export function settleTrialPrice(state: UserState, now: Date): boolean {
  const { profile, flags } = state;
  // A founder's end (task 8.3): once the launch date gives one, it becomes their trial end and the end-of-free steps are due afresh
  // (whatever an earlier free week marked as sent). FAIL-SAFE (never end access before a payable link): the end used is the LATEST of
  // the launch-date end, their own free week's end (then nothing changes here), and tomorrow (the day after tomorrow from 21:30) when
  // the launch-date end is not still ahead, so today's notice and tomorrow's link both go first. Idempotent; in the beta: nothing.
  const raw = founderRawEnd(profile);
  if (raw !== undefined) {
    if (raw === null || founderArmed(profile, raw)) return false;
    const tz = timeZoneFor(profile);
    const earliest = addDays(toLocalIsoDay(now, tz), localMinutes(now, tz) >= LATE_MINUTES ? 2 : 1);
    const rawDay = toLocalIsoDay(new Date(raw), tz);
    profile.trialEndsAt = rawDay >= earliest ? raw : localAt(earliest, '12:00', tz).toISOString();
    flags.trialNoticeSent = false;
    flags.trialLinkSent = false;
    flags.trialFollowUpSent = false;
    flags.trialUnpriced = false;
    return true;
  }
  if (!profile.trialEndsAt || everPaid(profile)) return false;
  if (!priceForUser(profile)) {
    if (flags.trialUnpriced) return false;
    flags.trialUnpriced = true;
    return true;
  }
  if (!flags.trialUnpriced) return false;
  flags.trialUnpriced = false;
  flags.trialNoticeSent = false; // the earlier "price coming soon" line was not the notice
  const tz = timeZoneFor(profile);
  const today = toLocalIsoDay(now, tz);
  if (today > toLocalIsoDay(new Date(profile.trialEndsAt), tz)) {
    const newEnd = localMinutes(now, tz) >= LATE_MINUTES ? addDays(today, 1) : today;
    profile.trialEndsAt = localAt(newEnd, '12:00', tz).toISOString();
    flags.trialLinkSent = false;
    flags.trialFollowUpSent = false;
  }
  return true;
}

/** True when proactive updates (reviews, reminders, alerts) should stop. */
export function updatesStopped(profile: Profile, now: Date): boolean {
  return trialPhase(profile, now) === 'ended';
}

/** The hour (user-local) from which a day's trial message is due. */
export const TRIAL_MESSAGE_HOUR = 18;

/**
 * The pay link may ride on the first Sunday review that falls after the sign-up day and up to the last trial day: the 7 days
 * ending on the last day (the last day is the sign-up day plus TRIAL_DAYS). A sign-up day that is itself a Sunday is not
 * counted (a link hours after signing up helps nobody); that week's link then goes on the last day, as it always did.
 */
const PAY_LINK_WINDOW_DAYS = lc.TRIAL_DAYS;

/** The Sunday inside the trial that the pay link goes with: the one Sunday in the 7 days up to and including the last day. */
export function payLinkSunday(endDay: IsoDay): IsoDay | null {
  for (let k = 0; k < PAY_LINK_WINDOW_DAYS; k++) {
    const d = addDays(endDay, -k);
    if (weekdayOf(d) === 7) return d;
  }
  return null;
}

/**
 * Would a text to this person really be delivered? A number that has never texted Stash on its app is never sent a proactive
 * message (transport/trust.ts), so a pay link riding on one would be thrown away and counted as sent. FAIL-SAFE: such a number
 * gets no early link, and the last trial day still carries it as before. Users who are simulator-only (no real channel on) count as reachable.
 */
function reachable(state: UserState): boolean {
  const channel = state.flags.channel ?? 'whatsapp';
  const real = channel === 'imessage' ? state.flags.sendToIMessage : state.flags.sendToWhatsApp;
  return !real || hasTextedFirst(state, channel);
}

/**
 * Which trial message belongs to this local day, whatever the time of day: the pay link (on the first Sunday inside the trial,
 * when that day's weekly review is going out (`opts.review`), else on the last day), the day-before notice, or the day-after follow-up
 * (the first link, when none went before). Null once sent, paid or paused. A country with no price has only the one "coming soon" notice.
 */
export function trialStepToday(state: UserState, day: IsoDay, opts: { review?: boolean } = {}): TrialDue['step'] | null {
  const { profile, flags } = state;
  if (profile.paused) return null;
  // Production readiness (R7-3): nothing about the free week ending before it has started (it starts at the bank link).
  if (beforeBankLink(state) && founderClock(profile) === undefined) return null;
  const fc = founderClock(profile);
  if (fc === null) return null; // a founder in the beta: no end, nothing to say
  if (typeof fc === 'string' && !founderArmed(profile, fc)) return null; // the end is set first (settleTrialPrice), then the steps
  const trialEnd = fc ?? profile.trialEndsAt;
  // Someone who ever paid gets the billing notes (billing/notes.ts), never the trial's; a founder with paidAt only is on the founder clock.
  if (!trialEnd || (fc === undefined && everPaid(profile))) return null;
  const endDay = toLocalIsoDay(new Date(trialEnd), timeZoneFor(profile));
  const dayBefore = addDays(endDay, -1);
  // Never ask anyone to pay a price that is not set: only the notice that it is coming.
  if (!priceForUser(profile)) return day === dayBefore && !flags.trialNoticeSent ? 'notice' : null;
  if (!flags.trialLinkSent) {
    if (day === endDay) return 'link';
    // Never an early link to a founder: they are not asked to pay before their last free day.
    if (fc === undefined && opts.review && day < endDay && day === payLinkSunday(endDay) && reachable(state)) return 'link';
  }
  if (day === dayBefore && !flags.trialNoticeSent) return 'notice';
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
export function trialDue(deps: Deps, state: UserState, now: Date, opts: { review?: boolean } = {}): TrialDue | null {
  const { profile, flags } = state;
  const tz = timeZoneFor(profile);
  if (localMinutes(now, tz) < TRIAL_MESSAGE_HOUR * 60) return null;
  const today = toLocalIsoDay(now, tz);
  const step = trialStepToday(state, today, opts);
  if (!step) return null;
  const price = priceForUser(profile);
  // No price: only the "coming soon" line, and no link is made at all.
  if (!price) return { step, text: lc.trialPricePending(), done: () => { flags.trialNoticeSent = true; } };
  const url = payUrl(deps, state);
  const fc = founderClock(profile);
  const founder = typeof fc === 'string';
  const endDay = toLocalIsoDay(new Date(fc ?? profile.trialEndsAt!), tz);
  switch (step) {
    case 'notice': return {
      step,
      text: founder ? lc.founderEndsTomorrow(price.line) : flags.trialLinkSent ? lc.trialEndsTomorrowLinkSent(price.line) : lc.trialEndsTomorrow(price.line),
      done: () => { flags.trialNoticeSent = true; },
    };
    case 'link': {
      const daysLeft = diffDays(today, endDay);
      const text = founder ? lc.founderEndsToday(url, price.line)
        : daysLeft <= 0 ? lc.trialEndsToday(url, price.line) : lc.trialPayLinkEarly(url, price.line, daysLeft, dayText(endDay));
      // On the day before the last, the link says the trial ends tomorrow, so it is also the notice.
      return { step, text, done: () => { flags.trialLinkSent = true; if (daysLeft === 1) flags.trialNoticeSent = true; } };
    }
    case 'follow_up': return { step, text: lc.trialFollowUp(url), plain: lc.trialFollowUpPlain(url), done: () => { flags.trialFollowUpSent = true; } };
    // The link never went out on the last day (the service was down): this one is the first, so it cannot say "again".
    case 'link_late': return {
      step, text: founder ? lc.founderLinkLate(url, price.line) : lc.trialLinkLate(url, price.line),
      done: () => { flags.trialFollowUpSent = true; flags.trialLinkSent = true; },
    };
  }
}

/**
 * Production readiness (R7-3): still before the bank link (the website sign-up's country or link step). The free week has not started
 * yet (it runs from the link: startTrialAtLink), so the pay gate never answers and no trial message goes.
 */
export function beforeBankLink(state: UserState): boolean {
  const step = state.onboarding?.step;
  return step === 'link' || step === 'country';
}

/**
 * Production readiness (R7-3, owner rule: least friction, safe): the bank link just completed. The 7 free days run from now when that is
 * later than the end set at sign-up: never shortened, never for someone who has paid, never for a founder (their own clock). The trial
 * steps start afresh against the new end (nothing of the old one was due: none goes before the link). True when the end moved.
 */
export function startTrialAtLink(state: UserState, now: Date): boolean {
  const p = state.profile;
  if (!p.trialEndsAt || everPaid(p) || founderClock(p) !== undefined) return false;
  if (p.trialDays !== undefined) return false; // set by hand (scripts/set-trial.ts): their end stays where the owner put it
  const fromLink = now.getTime() + lc.trialDays() * 86_400_000;
  if (!(fromLink > Date.parse(p.trialEndsAt))) return false;
  p.trialEndsAt = new Date(fromLink).toISOString();
  state.flags.trialNoticeSent = false;
  state.flags.trialLinkSent = false;
  state.flags.trialFollowUpSent = false;
  return true;
}

/** A text after the trial: the link (or support for HELP). False = carry on as normal. */
export async function trialReply(deps: Deps, state: UserState, raw: string, now: Date, say: Say): Promise<boolean> {
  // Production readiness (R7-3): never before the bank link: the person must be able to link and start their free week.
  if (beforeBankLink(state)) return false;
  const phase = trialPhase(state.profile, now);
  const help = /^(?:help|it'?s not working|not working|payment (?:failed|not working)|it didn'?t work|didn'?t work)$/.test(normaliseText(raw));
  if (phase === 'ended') {
    const price = priceForUser(state.profile);
    // trialPhase is 'ended' only when there is a price (see above), but a null here must never reach a text.
    if (!price) return false;
    // A subscriber whose paid period is over restarts; the trial's "your free week has ended" would be wrong for them.
    const a = accessOf(state.profile, now);
    if (a.state === 'ended') {
      // A refund whose subscription is not yet cancelled at Stripe gets no restart link (task 8.3: a second subscription could start).
      if (a.how === 'refunded' && !restartAllowed(state.profile.subscription)) { await say('billing', bc.refundedEndedNoLink()); return true; }
      const url = payUrl(deps, state);
      await say('billing', help ? lc.trialHelp(url) : a.how === 'refunded' ? bc.refundedEnded(url) : bc.subscriptionEnded(url, price.line));
      return true;
    }
    const url = payUrl(deps, state);
    await say('trial', help ? lc.trialHelp(url) : typeof founderClock(state.profile) === 'string' ? lc.founderEnded(url, price.line) : lc.trialEnded(url, price.line));
    return true;
  }
  if ((phase === 'grace' || phase === 'last_day') && help && state.flags.trialLinkSent) {
    await say('trial', lc.trialHelp(payUrl(deps, state)));
    return true;
  }
  return false;
}

/**
 * Payment completed (a verified Stripe event, the return page, or the simulator's test page): record it and say thanks, once.
 * With `sub` the subscription is stored and access follows it (billing/subscription.ts); without it (a bare call) only the paidAt
 * record is set, as before. The thanks goes only when access BEGINS (not on a repeat, not to someone who opted out).
 *
 * The record read before a slow call (Stripe's return page asks Stripe first) is checked against the store: if the person was deleted
 * meanwhile (or the record replaced) nothing is saved and nothing is sent, so DELETE is never undone (the same guard as stop.ts stillThere).
 */
export async function markPaid(deps: Deps, state: UserState, sub?: SubscriptionRecord): Promise<void> {
  if (!stillThere(deps, state)) return;
  const p = state.profile;
  // Had they paid access already? A live subscription, or (a bare call only) a paidAt-only record. A founder's free months are not a
  // payment: a founder who subscribes is thanked like anyone else.
  const had = subscriptionAccess(p, deps.clock.now()).access || (!sub && paidAtOnly(p));
  if (!sub && had) return;
  if (sub) p.subscription = sub;
  if (!p.paidAt) p.paidAt = deps.clock.now().toISOString();
  deps.store.put(state);
  // Access BEGAN (a repeat of the same payment, the return page after the webhook, finds `had` and stops above). The subscription is the
  // once-only key (hashed by the store, never kept), so the same payment cannot count twice even if access were not seen; a person who
  // pays again on a NEW subscription later is a new payment. A bare call with no subscription is keyed by the time it was first recorded.
  if (!had) track(deps, state, 'paid', { trial_day: daysSince(p.joinedAt, deps.clock.now()) }, `paid:${p.subscription?.subscriptionId ?? p.paidAt}`);
  if (had || p.stopped) return;
  // Sent by a webhook, so maybe outside the WhatsApp window: the approved thanks template goes then (task 8.1), never refused free text.
  const line = priceForUser(p)?.line ?? null;
  await deps.send(p.userId, 'trial', lc.paid(line), templateOpts(paidThanksTemplate(line)));
  if (stillThere(deps, state)) deps.store.put(state);
}

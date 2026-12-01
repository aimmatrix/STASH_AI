// CANCEL and BILLING (task 5.2): the texts that open the Stripe customer portal, where a subscriber updates their card or cancels.
//
// FAIL-SAFE (a user's sentence): a text is a billing keyword only when it is the WHOLE message and one of a few plain phrases ("cancel",
// "billing", "cancel my subscription", "manage my subscription", "how do I cancel"). "my plans got cancelled", "cancel the gym", "cancel my
// account" (which could mean deleting their data) are NOT keywords: they go on to the normal routing. When unsure it is not a keyword.
//
// CANCEL never deletes data and never opts anyone out of messages: that is STOP / "delete my data" (brain/stop.ts). It runs after STOP in
// the router, so a stopped person is never answered here, and while a DELETE answer is awaited the word "cancel" still means "keep my data".
import type { Deps, UserState } from '../types';
import * as bc from '../copy/billing';
import { errorName } from '../log';
import { stripeWhy } from '../server/stripe';
import { priceForUser } from '../billing/price';
import { accessOf, everPaid } from '../billing/subscription';
import { founderEndDay } from '../billing/founders';
import { payUrl, type Say } from './linking';
import { stillThere, plain } from './stop';
import { founderClock, trialPhase } from './trial';

const THING = "(?:(?:my|the|your) )?(?:stash )?(?:subscription|sub|plan|membership|payments?|stash|direct debit)";
const MANAGE_THING = "(?:(?:my|the|your) )?(?:stash )?(?:subscription|plan|billing|membership|payments?|payment (?:method|details)|card(?: details)?)";
const TAIL = '(?: (?:please|pls|plz|thanks|thank you|now))?';
// A bare "cancel" while a goal question is open still means "drop that goal" (the router's own rule, test "cancel at any point"), so it is
// matched apart (BARE_CANCEL_RE) and only counts when no flow is open. Every longer phrase is unambiguous.
const WANT = "(?:(?:i )?(?:want to|wanna|need to|would like to|id like to|how (?:do|can) i|can i|could i) )";
const BARE_CANCEL_RE = new RegExp(`^(?:please |pls )?${WANT}?cancel${TAIL}$`);
const BILLING_RE = new RegExp(
  `^(?:please |pls )?(?:` +
    `cancel ${THING}|` +
    `(?:my |stash )?billing|` +
    `${WANT}cancel ${THING}|` +
    `(?:manage|update|change|see|view|open) ${MANAGE_THING}|` +
    `(?:i )?(?:want to|wanna|need to|would like to|id like to|how (?:do|can) i|can i) (?:manage|update|change) ${MANAGE_THING}` +
  `)${TAIL}$`,
);

export function isBillingText(raw: string, o: { flowOpen?: boolean } = {}): boolean {
  const t = plain(raw);
  return BILLING_RE.test(t) || (!o.flowOpen && BARE_CANCEL_RE.test(t));
}

/** The answer to CANCEL / BILLING. False = not a billing keyword (the router carries on). */
export async function billingReply(deps: Deps, state: UserState, raw: string, now: Date, say: Say): Promise<boolean> {
  if (!isBillingText(raw, { flowOpen: state.flow !== undefined })) return false;
  const p = state.profile;
  const customerId = p.subscription?.customerId;
  if (customerId) {
    let url: string | null = null;
    if (deps.billing) {
      try { url = await deps.billing.portalUrl(customerId); } catch (err) { deps.log?.(`stripe portal failed: ${errorName(err)}${stripeWhy(err)}`); }
    } else {
      deps.log?.('stripe portal not opened: Stripe is not set up');
    }
    if (!stillThere(deps, state)) return true; // deleted while Stripe was asked: nothing is sent, nothing is saved
    await say('billing', url ? bc.manage(url) : bc.manageUnavailable());
    return true;
  }
  // A founder with no subscription (task 8.3), inside their free months: nothing to cancel, and when the free months end (no date in the
  // beta). Once they are over, a founder is answered like anyone who never subscribed (below), with the pay link from their last free day.
  const founder = founderClock(p) !== undefined;
  if (founder && accessOf(p, now).state === 'founder') {
    const end = founderEndDay();
    await say('billing', bc.founderNothingToCancel(end ? bc.longDay(end) : null));
    return true;
  }
  // Someone who paid but has no stored customer (the simulator, or a record from before customers were kept): no page to open.
  if (!founder && everPaid(p)) { await say('billing', bc.manageByEmail()); return true; }
  // Live test (1 Dec 2026): a bare "cancel" with nothing open, from someone who never paid, is almost never about billing (it came just
  // after a group link was closed and got "you haven't subscribed to Stash"): the plain line. "cancel my subscription" is answered below.
  if (!founder && BARE_CANCEL_RE.test(plain(raw)) && !BILLING_RE.test(plain(raw))) { await say('billing', bc.NOTHING_OPEN_TO_CANCEL); return true; }
  // Never paid: nothing to cancel. With the trial over, the way to start is added.
  const phase = trialPhase(p, now);
  const price = priceForUser(p);
  await say('billing', bc.nothingToCancel((phase === 'grace' || phase === 'ended') && price ? { url: payUrl(deps, state), price: price.line } : null));
  return true;
}

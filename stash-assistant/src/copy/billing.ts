// The words for billing (task 5.2): a payment that did not go through, a subscription that ended, and the answers to CANCEL / BILLING.
// Plain and short (one or two sentences). Every link is passed in; no figure is made up here (the price line comes from billing/price.ts).

/** Their card was declined (Stripe retries it). Access carries on; this is the ONE note per invoice. */
export function paymentFailed(url: string): string {
  return `Your Stash payment didn't go through. Update it here and you'll keep your updates:\n${url}`;
}

/** The paid period is over (cancelled, unpaid or lapsed): updates have stopped; this is how to restart. */
export function subscriptionEnded(url: string, price: string): string {
  return `Your Stash subscription has ended, so I've stopped your updates. To restart it (${price}):\n${url}`;
}

/** A full refund: access ended with it. */
export function refundedEnded(url: string): string {
  return `Your payment was refunded, so I've stopped your updates. To restart Stash:\n${url}`;
}

/** The answer to CANCEL / BILLING when the billing page could be opened. Cancelling never deletes anything or opts them out. */
export function manage(url: string): string {
  return `You can update or cancel your subscription here:\n${url}\nCancelling keeps your data; text STOP if you want my messages to stop.`;
}

/** The billing page could not be opened just now (Stripe is down, or payments are not set up). */
export function manageUnavailable(): string {
  return "I couldn't open your billing page just now. Try again in a minute, or email support@stashai.co.uk.";
}

/** They paid before subscriptions were tracked here, so there is no customer to open a page for. */
export function manageByEmail(): string {
  return "I can't open your billing from here. Email support@stashai.co.uk and we'll sort it out.";
}

/** A bare "cancel" with nothing open, from someone who never subscribed (live test, 1 Dec 2026). */
export const NOTHING_OPEN_TO_CANCEL = "There's nothing open to cancel right now.";

/** They never subscribed. With the trial over, the pay link is added. */
export function nothingToCancel(restart: { url: string; price: string } | null): string {
  return restart
    ? `There's nothing to cancel, you haven't subscribed. Keep Stash for ${restart.price}:\n${restart.url}`
    : "There's nothing to cancel, you haven't subscribed to Stash.";
}

/** A full refund whose subscription could not be cancelled at Stripe yet: no restart link (a second subscription could start). */
export function refundedEndedNoLink(): string {
  return "Your payment was refunded, so I've stopped your updates. To restart Stash, email support@stashai.co.uk.";
}

/** "Delete my data" asked by someone with a live subscription: deleting cancels it too (task 8.3). */
export function deleteAskSubscribed(): string {
  return "This deletes everything Stash knows about you, cancels your subscription, and can't be undone. Reply DELETE within 10 minutes to confirm.";
}

/** What happened to their subscription, added to the delete confirmation. 'none': nothing is added. Never points to a command. */
export function deleteBillingLine(result: 'none' | 'done' | 'failed'): string | null {
  if (result === 'done') return "Your subscription is cancelled, so you won't be charged again.";
  if (result === 'failed') return "We'll cancel your subscription for you; if you're charged again, email support@stashai.co.uk.";
  return null;
}

/**
 * CANCEL / BILLING from a founder (a paid-waitlist buyer, or someone who paid before subscriptions were tracked) with no subscription:
 * nothing to cancel, and when the free period ends. `ends` null: the launch date is not set yet (the beta), so no date is named.
 */
export function founderNothingToCancel(ends: string | null): string {
  return ends
    ? `There's nothing to cancel: you're on founder access, free until ${ends}.`
    : "There's nothing to cancel: you're on founder access, free until three months after Stash launches.";
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** '2027-04-15' -> '15 April 2027' (a date months away, so the month is in full and the year is named). */
export function longDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

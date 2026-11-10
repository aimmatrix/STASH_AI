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

/** They never subscribed. With the trial over, the pay link is added. */
export function nothingToCancel(restart: { url: string; price: string } | null): string {
  return restart
    ? `There's nothing to cancel, you haven't subscribed. Keep Stash for ${restart.price}:\n${restart.url}`
    : "There's nothing to cancel, you haven't subscribed to Stash.";
}

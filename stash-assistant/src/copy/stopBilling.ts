// Production readiness (R7-4, 23 Nov 2026): the words STOP adds for a person who is still paying. STOP is about messages, never billing
// (brain/stop.ts), so a subscriber who texts STOP is told plainly that their subscription carries on and how to end it. While stopped,
// BILLING and CANCEL are still answered (brain/stop.ts), so the line's next step always works.

/** One line on the STOP confirmation and on the stopped HELP, only while a subscription is running. */
export function stopBillingLine(): string {
  return 'Your subscription is still on. Text BILLING to manage or cancel it.';
}

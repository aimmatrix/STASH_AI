// Words on the split request page (server/splitRoutes.ts, split/page.ts) added by hardening R6 (SRV-7). Plain, one next step.

/**
 * On a person's page reached from the shared list (anyone in the group can open it), in place of the "I've paid" button: only the link
 * sent to that person themselves can mark them paid, so the page points to the one thing that works for everyone.
 */
export const tellAskerWhenPaid = (asker: string): string => `Paid? Let ${asker} know, and they'll tick you off.`;

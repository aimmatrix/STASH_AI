// Hardening A4 (LLM-10): a spend or goal top-up that only the model read is asked about before anything is saved. Written here, never
// by a model. One question each, yes or no.

/** "Log £50 on lunch? Reply yes or no." */
export const logAsk = (amount: string, label?: string): string => `Log ${amount}${label ? ` on ${label}` : ''}? Reply yes or no.`;

/** "Add £50 to Holiday? Reply yes or no." */
export const goalAddAsk = (amount: string, goal: string): string => `Add ${amount} to ${goal}? Reply yes or no.`;

/** "no" to either. */
export const NOTHING_SAVED = "OK, I haven't saved anything.";

// Terra round 4 (H2): replies to "Log £X on Y?" in the person's own words.
/** "scrap it", "dont bother", "nah delete the oyster one". */
export const notLogged = (amount: string, label?: string): string => `Okay, I haven't logged the ${amount}${label ? ` on ${label}` : ''}.`;
/** "that was for work tbh": kept out of their spending. */
export const workLeftOut = (amount: string, label?: string): string => `Okay, it was for work, so I've left the ${amount}${label ? ` on ${label}` : ''} out of your spending.`;
/** "nah delete the brother one" when that one was only asked about and never logged. */
export const neverLogged = (amount: string, label?: string): string => `The ${amount}${label ? ` on ${label}` : ''} was never logged, so there's nothing to delete.`;

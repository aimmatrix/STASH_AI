// Hardening A4 (LLM-10): a spend or goal top-up that only the model read is asked about before anything is saved. Written here, never
// by a model. One question each, yes or no.

/** "Log £50 on lunch? Reply yes or no." */
export const logAsk = (amount: string, label?: string): string => `Log ${amount}${label ? ` on ${label}` : ''}? Reply yes or no.`;

/** "Add £50 to Holiday? Reply yes or no." */
export const goalAddAsk = (amount: string, goal: string): string => `Add ${amount} to ${goal}? Reply yes or no.`;

/** "no" to either. */
export const NOTHING_SAVED = "OK, I haven't saved anything.";

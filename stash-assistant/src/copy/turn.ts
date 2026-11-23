// Hardening phase A (A1, A2): the fixed lines for a turn that could not be finished and for texts sent faster than Stash reads them.
// Written here, never by a model. One line each, no question, always a next step.

/** A1 (OPS-1, LLM-12): anything inside a turn threw. Nothing from that message was saved. */
export const TURN_FAILED = 'Something went wrong on my side. Try that again in a minute.';

/**
 * A2 (LLM-12): the per-sender inbound limit was reached. Said once per window; the extra texts are not read, so it says so and what to do
 * (production readiness R8-12: it used to hide that texts were dropped).
 */
export const SLOW_DOWN = "You're sending faster than I can read, so I missed some. Give me a minute, then send the last one again.";

/**
 * Production readiness R5-1: a reply to the person's text did not reach them (the provider said no, or never answered), and they have
 * texted again within a day. It goes once, before the answer to the new text, with the reply that was lost under it.
 */
export const LAST_REPLY_AGAIN = 'My last message may not have reached you. Here it is again:';
/** R5-1: the same, when the lost reply carried a payment or approval link (never sent twice): one line, nothing resent. */
export const LAST_REPLY_ASK_AGAIN = 'My last message may not have reached you. Ask me again and I\'ll send it.';

/**
 * Production readiness R5-3: someone texted Stash on iMessage from an Apple ID email, and Stash knows people by phone number. One line,
 * at most once a day per address.
 */
export const IMESSAGE_EMAIL_LINE = 'I can only chat with your phone number. On your iPhone go to Settings, Messages, Send and Receive, turn on your number, then text me again.';

/** A9 (LLM-6): the day's model calls are used up (theirs or everyone's). Said once that day, on the first reply it fits on. */
export const MODEL_CAP = 'Quick answers only for the rest of today. Fuller ones are back tomorrow.';

/** Merge M2 (XR4-5): a yes with a new amount ("yes but make it £40") at a read-back. Nothing was saved; said before the read-back again. */
export const AMOUNT_NOT_CHANGED = "To change the amount, say no, then send it again with the new amount.";
/** Open items (19 Nov): a spend joined to a yes that may be the item said again ("yes and £15 on pizza" at a split): nothing logged. */
export const SEPARATE_SPEND = "If that was a separate spend, send it on its own and I'll log it.";

/** Merge M2 (XR4-6): "no it was £40" at a read-back: after the flow's own let-go line. Nothing was saved. */
export const AMOUNT_SEND_AGAIN = 'If the amount was different, send it again with the right amount.';

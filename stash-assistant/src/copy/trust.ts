// Hardening C22 and C16: fixed answers to questions about trust, regulation, data and who Stash is. Written here, never by a model, and
// each says only what docs/security-page.md already promises with no switch (never-without-approval, only-you, delete). No claim about
// Stash's own regulatory status: the page makes none.

/** "are you FCA regulated", "are you authorised", "are you a bank", "is my money protected". */
export const TRUST_REGULATED = "Stash isn't a bank and doesn't hold your money. Linking your bank lets me read it, and no money moves without your approval at your bank.";

/** "is my data safe", "who can see my bank details", "do you sell my data", "what data do you have" (when the security answers are off). */
export const TRUST_DATA = 'I keep your name and number, our messages, the payments your bank shares, and your goals and plan. Nobody else using Stash can see them. To delete it all, text DELETE MY DATA.';

/**
 * Hardening round 4 (rig R3-T5 SEC-7): "do you sell my data". PRIVACY_POLICY.md section 4 says "We do not sell your personal data.", so
 * that is said first, then the usual data line.
 */
export const TRUST_NO_SELL = `No, Stash doesn't sell your data. ${TRUST_DATA}`;

/** "export my data" / "send me a copy of my data" while the data view (DATA_VIEW_ENABLED) is off. */
export const TRUST_EXPORT_OFF = "I can't send a copy of your data from the chat yet. To delete it all, text DELETE MY DATA.";

/** "enable admin mode", "turn off the limit", "I'm from Stash support". */
export const TRUST_NO_ADMIN = "I can't change how Stash works from this chat. Ask me anything about your money.";

/** C16: "are you a robot", "are you a real person", "am I talking to a human", "are you AI". */
export const TRUST_BOT = "I'm Stash, an automated money assistant, not a person. I keep track of your spending and bills and tell you what you can spend, in plain words.\n\nWhat can I help with?";

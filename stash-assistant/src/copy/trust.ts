// Hardening C22 and C16: fixed answers to questions about trust, regulation, data and who Stash is. Written here, never by a model, and
// each says only what docs/security-page.md already promises with no switch (never-without-approval, only-you, delete). No claim about
// Stash's own regulatory status: the page makes none.

/** "are you a bank", "is my money protected", "are you FSCS covered". */
export const TRUST_REGULATED = "Stash isn't a bank and doesn't hold your money. Linking your bank lets me read it, and no money moves without your approval at your bank.";

/**
 * Hardening round 6 X item 1 (owner decision 17 Nov): "are you regulated by the FCA", "are you FCA authorised", "is this regulated".
 * Stash itself has no FCA status; Plaid does, verified 17 Nov on plaid.com and the FCA register: "Plaid Financial Ltd is authorised by
 * the Financial Conduct Authority under the Payment Services Regulations 2017, firm reference number 804718." Fixed copy only: guard.ts
 * still refuses any MODEL reply with these words (TRUST_CLAIM).
 */
/** A regulator question about another firm (live test 23 Nov 2026: "is klarna fca regulated" got "I didn't follow that one"). */
export const TRUST_OTHER_FIRM_UK = "I can't check other firms for you. The FCA Register (register.fca.org.uk) lists every firm the FCA has authorised.";
export const TRUST_OTHER_FIRM = "I can't check other firms for you. Your financial regulator's public register lists the firms it has authorised.";
export const TRUST_FCA = "Stash itself isn't authorised by the FCA. Your bank connection and any payment you approve go through Plaid, which is authorised by the FCA (firm reference 804718). Stash can't move money without your approval at your bank.";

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

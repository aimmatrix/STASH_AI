// Security run S4.1 / S4.3: the risky moments, as one named list. These are the ONLY times anyone is asked for Face ID (the friction
// rule: everyday chat, logging a spend, first-time payback details, linking a bank and "delete my data" are deliberately not here).
// Owner question D5: is this list right? Default: yes.
//
// FAIL-SAFE: an action that is not on VERIFY_ACTIONS cannot be given a verify link (createVerifyLink returns null), so nothing can be
// unlocked by a link made for something else.

/** S4.3's list. The wiring into chat comes in S4.3 and later; each phase registers what happens once the check passes (verifyLink.ts onVerified). */
export const RISKY_ACTIONS = [
  'payee_change',   // replacing confirmed payback details or a pay link (the only way to redirect money)
  'export',         // "export my data" (S6.1)
  'remove_passkey', // removing Face ID
  'private_off',    // turning private mode off (S4.4)
  'dormant',        // a number that went quiet coming back (S4.5)
] as const;

export type RiskyAction = (typeof RISKY_ACTIONS)[number];

/**
 * Every kind of verify link: the risky actions, plus 'enrol' (adding Face ID on its own, S4.2 "add face id"), and S4.4's two that are not
 * risky moments but still need the check: 'private_on' (turning private mode on needs Face ID, added on the spot if they have none) and
 * 'reveal' (a locked topic's answer, sealed in the link's payload and shown only on the page after the check).
 */
export const VERIFY_ACTIONS = [...RISKY_ACTIONS, 'enrol', 'private_on', 'reveal'] as const;

export type VerifyAction = (typeof VERIFY_ACTIONS)[number];

export function isVerifyAction(v: unknown): v is VerifyAction {
  return typeof v === 'string' && (VERIFY_ACTIONS as readonly string[]).includes(v);
}

export function isRiskyAction(v: unknown): v is RiskyAction {
  return typeof v === 'string' && (RISKY_ACTIONS as readonly string[]).includes(v);
}

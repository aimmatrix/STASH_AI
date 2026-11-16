// Security run lines (SECURITY-BUILD-BRIEF.md S2.2 and S6.2). Chosen by rules, never written by a model, so they cannot drift.
// Later phases add their lines here. One '?' at most per message; kind, plain words.

/**
 * S6.2 / S2.2 (owner question C1, default wording): the one reply to a card number, password, PIN or one-time code typed in chat
 * (SECRET_GUARD_ENABLED=1, brain/secretTurn.ts). Nothing from the message is saved.
 */
export const SECRET_REPLY = "Don't send me that. I never need card numbers, passwords, PINs or codes.";

/** What such a message becomes in the person's inbox once read (never kept as typed; the same mechanism as payee details). */
export const SECRET_INBOX_PLACEHOLDER = '[private details removed]';

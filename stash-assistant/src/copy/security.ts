// Security run lines (SECURITY-BUILD-BRIEF.md S2.2 and S6.2). Chosen by rules, never written by a model, so they cannot drift.
// Later phases add their lines here. One '?' at most per message; kind, plain words.

/**
 * S6.2 / S2.2 (owner question C1, default wording): the one reply to a card number, password, PIN or one-time code typed in chat
 * (SECRET_GUARD_ENABLED=1, brain/secretTurn.ts). Nothing from the message is saved.
 */
export const SECRET_REPLY = "Don't send me that. I never need card numbers, passwords, PINs or codes.";

/** What such a message becomes in the person's inbox once read (never kept as typed; the same mechanism as payee details). */
export const SECRET_INBOX_PLACEHOLDER = '[private details removed]';

// ---- S4.2, S4.3, S4.5 (PASSKEY_ENABLED=1 / DORMANT_GUARD=1). Owner question C1 covers the wording. A link is always last on its line. ----

/** "add face id": the link to add one (the phone's own sheet does the rest). */
export const faceIdAddLink = (url: string): string => `Here's your link to add Face ID: ${url}`;
/** "add face id" with PASSKEYS_MAX already added. */
export const FACE_ID_FULL = "You've added as many as Stash allows.";
/** "remove face id": a check first (it is on the risky list). */
export const faceIdRemoveLink = (url: string): string => `To remove Face ID, confirm it's you: ${url}`;
/** "remove face id" with none added. */
export const FACE_ID_NONE = "You don't have Face ID set up with Stash.";
/** No link could be made (no web address): nothing changes. */
export const LOCK_UNAVAILABLE = "I can't do that just now. Try again later.";

/** S4.3, with Face ID: replacing confirmed payback details waits for one glance on the page. */
export const payeeChangeVerify = (url: string): string => `To change your payback details, confirm it's you: ${url}`;
/**
 * S4.3, without Face ID: the hold line, said at once. `when` is the person's own local time ("9pm", "9:30am tomorrow"). With a link, the
 * page can add Face ID, which counts as the check and switches them over at once.
 */
export const payeeChangeHeld = (when: string, url: string | null): string => (url
  ? `Your payback details were changed. They switch over at ${when}, or now if you confirm it's you: ${url}. Not you? Reply UNDO CHANGE.`
  : `Your payback details were changed. They switch over at ${when}. Not you? Reply UNDO CHANGE.`);
/** "undo change" while a change waits: it is discarded. */
export const PAYEE_CHANGE_UNDONE = 'Done. Your payback details stay as they were.';
/** With Face ID but no link could be made: FAIL-SAFE, nothing changes. */
export const PAYEE_CHANGE_KEPT = "I can't confirm that just now, so your payback details stay as they were.";

/** S4.5: the ONLY thing a number that went quiet is sent, whatever it texts (STOP, START, HELP and "delete my data" excepted). */
export const dormantVerify = (url: string): string => `It's been a while. Confirm it's you to carry on: ${url}`;
/** S4.5: no Face ID and no bank, so nothing can prove it is them (owner question D2). Nothing of the old record is shown. */
export const DORMANT_FRESH_START_ASK = "It's been a while and I can't confirm it's you. Reply YES to start fresh: your old details will be removed.";
export const DORMANT_FRESH_START_DONE = 'Done. Your old details are gone. Text me again any time to start fresh.';
/** S4.5: a proof exists but no link could be made just now. */
export const DORMANT_TRY_LATER = "It's been a while. I can't confirm it's you just now, so try again later.";

// S6.4: one line, sent at once as the reply to the person's own action (never the day's proactive message).
export const NOTICE_PAYEE_CHANGED = 'Your payback details were changed. Not you? Reply HELP.';
export const NOTICE_FACE_ID_ADDED = 'Face ID was added to your Stash. Not you? Reply HELP.';
export const NOTICE_FACE_ID_REMOVED = 'Face ID was removed from your Stash. Not you? Reply HELP.';
export const NOTICE_DORMANT_VERIFIED = "Thanks, you're confirmed. Not you? Reply HELP.";
export const NOTICE_PRIVATE_ON = 'Private mode is on. Not you? Reply HELP.';
export const NOTICE_PRIVATE_OFF = 'Private mode is off. Not you? Reply HELP.';

// ---- S4.4 private mode (PASSKEY_ENABLED=1, opt-in). Owner question C1 covers the wording. A link is always last on its line. ----

/** "private mode on": one glance first (Face ID is added on the spot when they have none). */
export const privateOnLink = (url: string): string => `To turn on private mode, confirm it's you: ${url}`;
/** "private mode off": a risky action (S4.3), so a check first. */
export const privateOffLink = (url: string): string => `To turn off private mode, confirm it's you: ${url}`;
export const PRIVATE_ALREADY_ON = 'Private mode is already on.';
export const PRIVATE_ALREADY_OFF = 'Private mode is already off.';
/** A locked topic while private mode is on: one line and the link; the answer is shown on the page after the check. */
export const privateLocked = (url: string): string => `That's private. See it here: ${url}`;
/** A held message's locked part, released after the hidden form: the rest of it went in chat. */
export const privateLockedRest = (url: string): string => `The rest is private. See it here: ${url}`;
/** FAIL-SAFE: a locked topic and no link could be made just now. Nothing of the answer is said. */
export const PRIVATE_LOCKED_LATER = "That's private, and I can't open it just now. Try again later.";

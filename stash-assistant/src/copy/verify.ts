// Security run S4.1: the words on the /verify/<token> page (server/verifyRoutes.ts, web/verify.js shows or hides them). Nothing about
// the person is on the page before the check passes, so none of these names anyone or anything. Owner question C1 covers the wording.

export const VERIFY_PAGE_TITLE = "Confirm it's you";
export const VERIFY_LEAD = 'Use Face ID or your fingerprint to carry on.';
export const VERIFY_BUTTON = 'Continue';
export const VERIFY_DONE = "Thanks, that's confirmed. Head back to the chat.";
export const VERIFY_FAILED = "That didn't work. Try again, or head back to the chat.";
/** A browser with no passkey support (window.PublicKeyCredential missing): one line, then the fallback (S4.3). */
export const VERIFY_NO_SUPPORT = "This browser can't use Face ID or a fingerprint here.";
export const VERIFY_NO_SUPPORT_FALLBACK = 'Head back to the chat and Stash will give you another way to confirm.';
/** Adding Face ID is refused on a temporary web address (lock/config.ts tempDomainProblem). */
export const VERIFY_UNAVAILABLE = "Face ID can't be added here yet. Head back to the chat.";
export const VERIFY_TOO_MANY = "You've added as many as Stash allows. Head back to the chat.";
export const VERIFY_ERROR = 'Something went wrong on our side. Head back to the chat and try again.';
export const VERIFY_NOSCRIPT = 'This page needs JavaScript switched on.';

/** The one page every dead, used, expired or unknown token gets. */
export const VERIFY_DEAD_TITLE = "This link isn't working";
export const VERIFY_DEAD_BODY = 'Head back to the chat and ask Stash for a new one.';
export const VERIFY_BUSY_TITLE = 'Too many tries';
export const VERIFY_BUSY_BODY = 'Wait a minute, then try again.';

// ---- S4.2: adding Face ID right after the bank step (server/linkRoutes.ts), PASSKEY_ENABLED=1 only ----
// Short so it fits one line on a phone (owner, 24 Nov 2026: the old label wrapped on the bank-linked page).
export const PROTECT_BUTTON = 'Turn on Face ID';
/** The same button on Android (the user agent says Android). */
export const PROTECT_BUTTON_ANDROID = 'Turn on fingerprint or face';
export const PROTECT_NOT_NOW = 'Not now';
export const PROTECT_LATER_TITLE = 'No problem';
/** The one tip line, by the app they text Stash on. */
export const TIP_WHATSAPP = 'Tip: you can lock this chat too. In WhatsApp, press and hold the chat and choose Lock chat.';
export const TIP_IMESSAGE = 'Tip: you can lock this chat too. In Settings you can require Face ID to open Messages.';
/** After adding Face ID from an "add" link: what the page shows, then nothing else. */
export const VERIFY_ENROLLED = 'Face ID is on.';
/** Rework 1: someone who already has Face ID confirmed with it; the second tap adds the new one. */
/**
 * Final-review rework: a check that cannot pass this action yet (lock/strength.ts). Added: a first Face ID on this link (saved, but it
 * does not pass). Young: a Face ID added less than 12 hours ago, outside the bank-link page. Nothing changed either way.
 */
export const VERIFY_WAIT_ADDED = 'Face ID is set up. For your safety a new Face ID can do this after 12 hours, so head back to the chat.';
export const VERIFY_WAIT_YOUNG = 'Your Face ID is new. For your safety it can do this after 12 hours, so head back to the chat.';
export const VERIFY_STEP_ADD = "Confirmed. Tap Continue to add Face ID on this phone.";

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

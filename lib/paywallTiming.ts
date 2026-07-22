/** Native paywall dismissal must finish before another full-screen Modal opens. */
export const PAYWALL_DISMISS_MS = 420;

/** Small buffer for the native host to release touch ownership after dismissal. */
export const PAYWALL_BLOCKING_GRACE_MS = PAYWALL_DISMISS_MS + 30;

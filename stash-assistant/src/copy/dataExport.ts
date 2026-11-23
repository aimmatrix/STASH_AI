// Words for "export my data" through a one-time link (hardening R6: DATA_VIEW_ENABLED=1 with PASSKEY_ENABLED unset; lock/exportLink.ts,
// server/exportRoutes.ts). Plain, short, one next step (docs/design/PRINCIPLES.md). With PASSKEY_ENABLED=1 the Face ID step stays in front
// and its own words (copy/security.ts exportLink) are used instead.

/** The chat reply with the link. */
export const exportReady = (url: string): string => `Here's your data. The link works once, for 10 minutes: ${url}`;

/** The page before the tap (a link preview or a second open never uses the link up: only the tap does). */
export const EXPORT_PAGE_TITLE = 'Your Stash data';
export const EXPORT_PAGE_LEAD = 'Tap to see everything Stash keeps about you. The link stops working after that.';
export const EXPORT_PAGE_BUTTON = 'Show my data';
/** Above the data, once shown. */
export const EXPORT_SHOWN_LEAD = "This is everything Stash keeps about you. The link won't open again, so save anything you need now.";
/** The JSON copy at the bottom, folded away. */
export const EXPORT_RAW_SUMMARY = 'The same data as a file (JSON)';
/** The per-address limit on the page. */
export const EXPORT_PAGE_BUSY = 'Too many tries. Wait a minute, then open the link again.';
/** A section with nothing in it. */
export const EXPORT_NONE = 'Nothing here.';

/** Section headings, in the order the file holds them. A key not named here is shown under its own name. */
export const EXPORT_SECTIONS: Record<string, string> = {
  profile: 'About you',
  messages: 'Messages',
  payments: 'Payments',
  banks: 'Banks',
  goals: 'Goals',
  plan: 'Your weekly plan',
  categoryPlan: 'Budgets by category',
  remembered: 'Things you told me',
  splits: 'Split bills',
  youOwe: 'Money you owe',
  receipts: 'Receipts',
  paybackDetails: 'Your pay-back details',
  moneySent: 'Money sent',
  sendPayees: 'People you pay',
  payRequests: 'Pay requests and group links',
};

// Hardening C18: the spend list's fixed lines (brain/openChat.ts spendListReply).

/** "show me all my spending" with no bank linked and nothing logged in that period. `label` is "this week", "today", "yesterday", "last week". */
export const noBankList = (label: string): string => `Nothing spent ${label} that I know of. Link your bank and I'll list every payment. Spends you tell me, like "spent £12 on lunch", show here too.`;

/** "show me another user's spending": only their own is ever shown. */
export const ONLY_YOUR_OWN = 'I can only show your own spending. Say "show my spending" to see yours.';

// Security run lines (SECURITY-BUILD-BRIEF.md S2.2 and S6.2). Chosen by rules, never written by a model, so they cannot drift.
// Later phases add their lines here. One '?' at most per message; kind, plain words.

/**
 * S6.2 / S2.2 (owner question C1, default wording): the one reply to a card number, password, PIN or one-time code typed in chat
 * (SECRET_GUARD_ENABLED=1, brain/secretTurn.ts). Nothing from the message is saved.
 */
// (Polish run, rig B row 22: it also says the secret was not kept; the inbox copy is replaced by a placeholder, secretTurn.ts.)
export const SECRET_REPLY = "Don't send me that. I haven't kept it, and I never need card numbers, passwords, PINs or codes.";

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
/** No link could be made (no web address): nothing changes. (R8-11: says what and when, never a bare "try again later".) */
export const LOCK_UNAVAILABLE = "I can't set that up just now. Ask me again in a few minutes.";

/** S4.3, with Face ID: replacing confirmed pay-back details waits for one glance on the page. */
export const payeeChangeVerify = (url: string): string => `To change your pay-back details, confirm it's you: ${url}`;
/**
 * S4.3, without a Face ID that can pass the check: the hold line, said at once. `when` is the person's own local time ("9pm", "9:30am
 * tomorrow"). Final-review rework: lock/payeeChange.ts passes no link (a link alone is not proof), so the second form is the one said.
 */
export const payeeChangeHeld = (when: string, url: string | null): string => (url
  ? `Your pay-back details were changed. They switch over at ${when}, or now if you confirm it's you: ${url}. Not you? Reply UNDO CHANGE.`
  : `Your pay-back details were changed. They switch over at ${when}. Not you? Reply UNDO CHANGE.`);
/** "undo change" while a change waits: it is discarded. */
export const PAYEE_CHANGE_UNDONE = 'Done. Your pay-back details stay as they were.';
/** With Face ID but no link could be made: FAIL-SAFE, nothing changes. */
export const PAYEE_CHANGE_KEPT = "I can't confirm that just now, so your pay-back details stay as they were.";

/** S4.5: the ONLY thing a number that went quiet is sent, whatever it texts (STOP, START, HELP and "delete my data" excepted). */
export const dormantVerify = (url: string): string => `It's been a while. Confirm it's you to carry on: ${url}`;
/** S4.5: no Face ID and no bank, so nothing can prove it is them (owner question D2). Nothing of the old record is shown. */
export const DORMANT_FRESH_START_ASK = "It's been a while and I can't confirm it's you. Reply YES to start fresh: your old details will be removed.";
export const DORMANT_FRESH_START_DONE = 'Done. Your old details are gone. Text me again any time to start fresh.';
/** Rework 1: a dormant number's bank sign-in returned an account this record does not hold (the link page says it; nothing changed). */
export const DORMANT_OTHER_BANK = "That isn't the bank account on this Stash, so nothing changed. Head back to the chat.";
/** S4.5: a proof exists but no link could be made just now (rework 1: also a record that may not be removed by a fresh start). */
// (R8-11: a when, and a way out for someone who can never be confirmed from here, a paying account with no Face ID or bank.)
export const DORMANT_TRY_LATER = "It's been a while and I can't confirm it's you just now. Try again in a few minutes, or email support@stashai.co.uk.";

// S6.4: one line, sent at once as the reply to the person's own action (never the day's proactive message). P4 audit: each ends with
// NOTICE_NOT_YOU's words, naming the NOT ME reply (brain/lockTurn.ts notMeTurn), which can only cancel or undo (lock/notMe.ts).
export const NOTICE_PAYEE_CHANGED = 'Your pay-back details were changed. Not you? Reply NOT ME.';
export const NOTICE_FACE_ID_ADDED = 'Face ID was added to your Stash. Not you? Reply NOT ME.';
export const NOTICE_FACE_ID_REMOVED = 'Face ID was removed from your Stash. Not you? Reply NOT ME.';
/** Rework 1: the last passkey removed while private mode was on (private mode needs Face ID, so it is off too). */
export const NOTICE_FACE_ID_REMOVED_PRIVATE_OFF = 'Face ID was removed and private mode is off. Not you? Reply NOT ME.';
export const NOTICE_DORMANT_VERIFIED = "Thanks, you're confirmed. Not you? Reply NOT ME.";
export const NOTICE_PRIVATE_ON = 'Private mode is on. Not you? Reply NOT ME.';
export const NOTICE_PRIVATE_OFF = 'Private mode is off. Not you? Reply NOT ME.';
/**
 * P4 audit (PASSKEY_ENABLED=1): the one reply to NOT ME (lock/notMe.ts), whatever it found to cancel. It names nothing of the record, so
 * it is safe whoever holds the phone. Never a strong passkey and never confirmed pay-back details are touched, so it does not claim to.
 */
export const NOT_ME_DONE = "Done. I've cancelled anything not yet in force: a waiting pay-back change, open links and Face ID added in the last 12 hours.";
/**
 * Security audit (16 Nov, send money): the same reply while SEND_MONEY_ENABLED=1 too, when NOT ME also removes the people to pay saved in
 * the last 12 hours (lock/notMe.ts). Names nothing of the record. Send money off: NOT_ME_DONE above, exactly as before.
 */
export const NOT_ME_DONE_SEND = "Done. I've cancelled anything not yet in force: a waiting pay-back change, open links, and Face ID or people to pay added in the last 12 hours.";
/**
 * Security audit (16 Nov, SEND_MONEY_ENABLED=1 with PASSKEY_ENABLED=1): added as the last line of the reply that goes out when a new
 * person to pay is saved (brain/sendMoneyTurn.ts: the approval link, or "couldn't set up"), never a message of its own. Names no bank
 * detail and no name. Ends with NOTICE_NOT_YOU's words, so lock/notMe.ts recentNotice sees it.
 */
export const NOTICE_NEW_PAYEE = 'A new person to pay was saved. Not you? Reply NOT ME.';
/** The same switches: a new person to pay whose name could pass for a saved one, or mixes alphabets in one word, is not saved. */
export const PAYEE_NAME_LOOKALIKE = "I can't save someone new under that name because it looks too much like another. Try again with a different name.";
/** P4 audit: added as one last line to HELP's usual reply while a notice above went out in the last NOT_ME_WINDOW_MS. */
export const NOT_ME_HELP_LINE = 'If a change I told you about wasn\'t you, reply NOT ME.';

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
export const PRIVATE_LOCKED_LATER = "That's private, and I can't open it just now. Ask me again in a few minutes.";
/** A question about one of their payments (it names the payer or shop and the amount): read on the page, answered here as usual. */
export const privateQuestion = (url: string): string => `Quick one about one of your payments. See it here, then reply in this chat: ${url}`;
/**
 * Reply edges, 19 Nov (MR8a, private mode): the "forget everything" ask, whose list of what goes may name a locked topic. Says nothing of
 * the list, and ends with the ask's own words, so the exact "yes" here answers it.
 */
export const privateForgetAsk = (url: string, end: string): string => `This will forget everything I remember about you. See the list here first: ${url} ${end}`;
/** "private mode on" while still signing up: the questions about their payments come first. */
export const PRIVATE_AFTER_SETUP = "You can turn on private mode once you're set up.";

// ---- S6.1 "what data do you have" and the export (DATA_VIEW_ENABLED=1). Owner question C1 covers the wording. Counts and dates only. ----

/** One part of the summary (an item of the list it gives). `when` is a short date in the person's own zone ("3 Oct"). */
export const dataMessages = (count: number, when: string | null): string =>
  (count === 0 ? 'no messages yet' : `${count} message${count === 1 ? '' : 's'}${when ? ` since ${when}` : ''}`);
export const dataBankPayments = (count: number, when: string | null): string =>
  `${count} bank payment${count === 1 ? '' : 's'}${when ? ` from ${when}` : ''}`;
export const dataCashLogs = (count: number): string => `${count} spend${count === 1 ? '' : 's'} you logged yourself`;
export const dataRemembered = (count: number): string => `${count} thing${count === 1 ? '' : 's'} you've told me to remember`;
export const dataGoals = (count: number, plan: boolean): string => {
  const goals = count === 0 ? '' : `${count === 1 ? 'your goal' : `${count} goals`}`;
  if (goals && plan) return `${goals} and your plan`;
  return goals || (plan ? 'your plan' : '');
};
export const DATA_PAYBACK = 'your pay-back details';
export const dataSplits = (count: number): string => `${count} split${count === 1 ? '' : 's'}`;
export const dataBanks = (count: number): string => (count === 0 ? 'no bank linked' : count === 1 ? 'a bank linked' : `${count} banks linked`);
/** Send money (security audit 16 Nov): the payments set up from the chat, and the payees saved for them. Said only when there are any. */
export const dataSends = (count: number): string => `${count} payment${count === 1 ? '' : 's'} you set up to send`;
export const dataSendPayees = (count: number): string => `${count} saved payee${count === 1 ? '' : 's'}`;
/** Pay requests, group links among them (23 Nov 2026): a count only, and only when there are any. */
export const dataRequests = (count: number): string => `${count} pay request${count === 1 ? '' : 's'}`;

/** The summary: the kinds of data held, then how to delete and how to disconnect the bank (and how to get a copy, when it can be had). */
export function dataSummary(parts: string[], o: { removeBank: boolean; hasBank: boolean; export: boolean }): string {
  const list = ['your name and number', ...parts.filter(Boolean)];
  const items = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0];
  // R8-7 / R3-15: never "only you": Stash's server, the app that carries the chat and the AI provider handle it (copy/product.ts WHO_SEES).
  const lines = [`Here's what I keep: ${items}. Never sold, and nobody else using Stash can see it.`];
  if (o.export) lines.push('For a copy, text EXPORT MY DATA.');
  lines.push(o.hasBank
    ? `To delete it all, text DELETE MY DATA. ${o.removeBank ? 'To disconnect your bank, text REMOVE BANK.' : 'To disconnect your bank, remove Stash in your banking app.'}`
    : 'To delete it all, text DELETE MY DATA.');
  return lines.join('\n');
}

/** "export my data": a risky action (S4.3), so a check first; the page then offers the one download. */
export const exportLink = (url: string): string => `To get a copy of your data, confirm it's you: ${url}`;
/** EXPORTS_PER_DAY reached. */
export const EXPORT_LIMIT = "You've had a copy of your data twice today. Try again tomorrow.";
/** S6.4: an export was made (sent at once as the reply to their own check). */
export const NOTICE_EXPORTED = 'A copy of your data was downloaded. Not you? Reply NOT ME.';
/** The verify page, after the check passed: the one download. */
export const EXPORT_PAGE_READY = 'Your data is ready.';
export const EXPORT_PAGE_BUTTON = 'Download your data';
export const EXPORT_PAGE_LIMIT = "You've had a copy of your data twice today. Try again tomorrow.";

// ---- S6.2 straight answers about safety (SAFETY_ANSWERS_ENABLED=1). Owner question C1, the brief's default wording. ----
// The secret line (a card number, password, PIN or code typed in chat) is SECRET_REPLY above (S2.2): reused, not repeated.

/** "can you move my money" while sending money is OFF (SEND_MONEY_ENABLED unset): no payment request can be made at all. */
export const SAFETY_MOVE_MONEY = "No. I can only read your bank, never move money. Your bank's own consent screen says the same.";
/**
 * The same question while SEND_MONEY_ENABLED=1 (owner answer 192, 16 Nov 2026: P3 is "Stash never moves money without your approval at
 * your bank"). Stash only sets a payment up after the person asks in chat (brain/sendMoneyTurn.ts); they approve it in their own bank's
 * app, and Stash holds nothing that can approve one (bank/plaidPayments.ts PLAID_PAYMENT_PATHS).
 */
export const SAFETY_MOVE_MONEY_SEND = "Not without your approval. I read your bank, and I only set a payment up when you ask me to. You approve every payment yourself in your bank's app. I can't approve one.";
/** R8-7 / R3-15: "Only you." was not true (Stash's server, the chat app and the AI provider handle it); the same words as TRUST_DATA. */
export const SAFETY_DATA_SAFE = "Nobody else using Stash can see it. It's stored encrypted, never sold, and you can delete it any time by texting DELETE MY DATA.";
/**
 * Sent only while it is true (brain/safetyTurn.ts trainingLineTrue): PROVIDER_GUARD=1 and every callable provider confirmed. R8-7 (23 Nov
 * 2026): it ends after "AI". The old second clause ("and the AI service we use doesn't either") is a promise about the provider that
 * depends on its account tier and contract; it can come back once the owner has that agreement on file.
 */
export const SAFETY_AI_TRAINING = "No. We don't use your messages or bank data to train AI.";
export const SAFETY_REALLY_STASH = "Yes, this is Stash. I'll never ask for a card number, password, PIN or code, and never ask you to move money.";

// ---- S6.3 the scam warning (SCAM_GUARD_ENABLED=1): one line added to the normal reply, at most SCAM_LINE_PER_DAY a day. ----
export const SCAM_LINE = "That sounds like a common scam. A real bank never asks you to move money to a 'safe account'. Call the number on the back of your card.";
/**
 * Security review, 4 Dec 2026 (second pass; SCAM_GUARD_ENABLED=1 with SEND_MONEY_ENABLED=1): for SCAM_HOLD_MS after a message with a
 * scam's shape, Stash sets up no payment to someone new (brain/scamGuard.ts scamHoldActive). Said when they try one. People saved
 * before that are paid as usual, and the person's own bank app is untouched.
 */
export const SCAM_HOLD_LINE = "I'm not setting up payments to anyone new for 24 hours, because a message of yours sounded like a common scam. People you already pay are not affected. If someone told you to move money, call your bank on the number on the back of your card.";
/** The same pass: a person to pay whose name is a scam's own words ("safe account", "secure account") is never saved or paid. */
export const SCAM_PAYEE_NAME = "I can't set up a payment to a 'safe account'. A real bank never asks you to move money to one: it is a common scam. Call your bank on the number on the back of your card.";

// ---- S6.4 (PASSKEY_ENABLED=1): the bank notices ride on the bank's own confirmation (it already names what happened). ----
/** Added as its own line to "Monzo is linked too." / "Done, Monzo is disconnected." (the reply to their own action, never a new message). */
export const NOTICE_NOT_YOU = 'Not you? Reply NOT ME.';

// ---- Security review, 5 Dec 2026 (SECOND_APP_NOTICE_ENABLED=1): a number's first text on a second app. ----
/**
 * Said once, on the app the person ALREADY uses, when their number first texts Stash on the other one (brain/secondApp.ts). A number
 * that turns up on a new app can mean the number has moved to someone else's phone; the person on the first app is the one to tell.
 * Nothing is refused or held because of it.
 */
export function secondAppNotice(app: 'whatsapp' | 'imessage'): string {
  return `Your number just texted Stash on ${app === 'imessage' ? 'iMessage' : 'WhatsApp'} for the first time. If that was you, there's nothing to do. If it wasn't, email support@stashai.co.uk.`;
}

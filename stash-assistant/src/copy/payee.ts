// Words for "how to pay me" (task 11.2): the one question after a split is saved, the masked read-back, and one line for each refusal.
// PRIVACY: no line here ever holds a full sort code, account number, NUBAN or bank name. The read-back shows the last four digits
// and, since run 8 (owner question 149, task 17.2), the account name as the person typed it, so they can check it: that one message
// goes to the owner of the details only, and the thread records the masked form (readBack with no name) from the start
// (brain/payeeTurn.ts sayReadBack, transport/outbox.ts maskInThread), so the name never sits where a model, a log or an event could
// read it. Every other line holds no name.
// One '?' at most per message; kind, plain words (copy/format.ts checkMessage holds both).
import type { CountryCode, CurrencyCode } from '../types';
import { payLinkNames } from '../split/rails';
import { PAYEE_NOT_YET } from './split';
import { sym } from '../money';

/** The pay links a pound account may use, in words (split/rails.ts PAY_LINK_RAILS): "Monzo, PayPal, Revolut or Wise". */
export const PAY_LINK_NAMES = payLinkNames('GBP');

/** Run 8 (owner question 141): a naira account takes no pay link, only bank details. */
export const NAIRA_LINK = 'For naira, send me your account details instead.';

/** Bank details came with a link that cannot be used: the details are used (review of 17.2, finding 6). Starts the read-back. */
export function linkDropped(currency: CurrencyCode): string {
  return currency === 'NGN'
    ? "I can't use that link for naira, so I'll use your account details."
    : "I can't use that link, so I'll use your account details.";
}

/** What the person's own message is replaced with in their inbox once Stash has read bank details from it (never kept as typed). */
export const INBOX_PLACEHOLDER = '[bank details]';

/**
 * The one question: a pay link, or the account details. Naira: bank details only (owner question 141, no pay link).
 * Rehearsal fix 3 (19 Nov live run): the pay link is named by its apps, never by an example address. iMessage cut the old example
 * ("monzo.me/yourname") out into a link bubble of its own and tore the question in half; this copy holds nothing a phone reads as a link.
 */
export function askHow(country: CountryCode): string {
  return country === 'NG'
    ? 'How should people pay you back? Send your bank, account number and the name on the account.'
    : `How should people pay you back? Send your ${PAY_LINK_NAMES} pay link, or your sort code, account number and the name on the account.`;
}

/**
 * Run 8 (task 17.2): the saved pay link is of a kind split pages no longer show (Paystack, Flutterwave, or one the account's currency
 * cannot use). Asked once, at the next split: the bank details instead. `railName` is the app's name ('Paystack'), never the link.
 */
export function linkRetired(railName: string, country: CountryCode, currency: CurrencyCode): string {
  const which = railName ? `Your ${railName} link` : 'Your pay link';
  const names = payLinkNames(currency);
  const ask = country === 'NG' || !names
    ? 'What bank, account number and name should people pay you back to?'
    : `What sort code, account number and name should people pay you back to? A ${names} link works too.`;
  return `${which} can't go on your split pages any more. ${ask}`;
}

/** The linked bank gave the account's own number: offered first. */
export function offerOwn(label: string, last4: string): string {
  const which = /^your bank$/i.test(label) ? 'your account' : `your ${label} account`;
  return `Use ${which} ending ${last4} for people to pay you back?`;
}

export const ASK_NAME = "What name is on that account? I'll show it on your split pages.";
/** Sign-up's payment profile (owner, 21 Nov 2026): the same question, about the payment link. */
export const PROFILE_ASK_NAME = "What name is on that account? People's banks check it when they pay you.";
export const JUST_NAME = 'Just the name on the account, please.';
/** One word came back for the account name ("Great"): a payer's bank checks the full name. */
export const FULL_NAME = 'Please send the full name on the account, first name and surname.';
/** "forget my bank details" when only the linked bank's offer was kept (nothing saved yet). */
export const OFFER_FORGOTTEN = "Done. I won't offer your bank account for your split pages. Nothing else was saved.";

/**
 * The read-back, waiting for a yes. With the account name (owner question 149): "Got it: A KHAN, account ending 4821. Put it on your
 * split pages?", the name exactly as typed. Without one it is the masked form, which is also what the thread keeps (see the top).
 */
export function readBack(d: { last4: string; accountName?: string } | { railName: string }, o: { signup?: boolean } = {}): string {
  const ask = o.signup ? 'Use it for your payment profile?' : 'Put it on your split pages?';
  if (!('last4' in d)) return `Got it: your ${d.railName} link. ${ask}`;
  const name = String(d.accountName ?? '').replace(/\s+/g, ' ').trim();
  return name
    ? `Got it: ${name}, account ending ${d.last4}. ${ask}`
    : `Got it: the account ending ${d.last4}. ${ask}`;
}

// ---------------------------------------------------------------------------
// The payment profile at sign-up (owner, 21 Nov 2026; brain/linking.ts, REQUESTS_ENABLED=1 only)
// ---------------------------------------------------------------------------
// Right after the bank links: the account people pay when the person sends their payment link or a request. When the bank gave the
// account's own number (Plaid Auth, TrueLayer, Mono) it is offered, with the sign-up name when that is a full name, so one yes sets it
// up. Otherwise the person is asked to type the details. Two sentences at most (test/onboardingTrim.spec.ts).

const PROFILE_LEAD = "Let's set up your payment profile, so people can pay you from your link.";

/** The bank gave the account's number. `name`: the sign-up name, when it is a full name (shown to the person only; the thread is masked). */
export function profileOffer(label: string, last4: string, name?: string): string {
  const which = /^your bank$/i.test(label) ? 'your account' : `your ${label} account`;
  return `${PROFILE_LEAD} Shall I use ${which} ending ${last4}${name ? `, in the name ${name}` : ''}?`;
}

/** No number from the bank: ask for the details, with the way out. */
export function profileAsk(country: CountryCode): string {
  return `${PROFILE_LEAD} ${profileDetailsLine(country)}`;
}

/** "no" to the bank's account: the details of the account they want instead. */
export function profileOther(country: CountryCode): string {
  return `No problem. ${profileDetailsLine(country)}`;
}

function profileDetailsLine(country: CountryCode): string {
  return country === 'NG'
    ? 'Send your bank, account number and the name on the account, or reply skip.'
    : 'Send your sort code, account number and the name on the account, or reply skip.';
}

/** Saved at sign-up. `shownNow` is the masked form ("your account ending 4821"). `requests`: say how to use it. */
export function profileSaved(shownNow: string, requests: boolean): string {
  return requests
    ? `Done, your payment profile uses ${shownNow}. Text "request ${sym() === '₦' ? '₦5,000' : `${sym()}20`}" any time for a link people can pay.`
    : `Done, your payment profile uses ${shownNow}.`;
}

/** Owner, 15 Nov 2026: after bank details are saved, a pay link can go beside them (a button on the split page). */
// No domain-shaped words ("monzo.me"): Messages turns them into link previews that break the sentence up (Terra round 6).
export const ADD_LINK_TOO = 'Send your Monzo or PayPal pay link too and I\'ll add a pay button.';

/** After the yes: what split pages show now ("your account ending 5678 and your Monzo link"). `hintLink`: bank details only, on a pound
 *  account, so the pay-link line follows. */
export function saved(shownNow: string, hintLink = false): string {
  return `Saved. Your split pages now show ${shownNow}.${hintLink ? ` ${ADD_LINK_TOO}` : ''}`;
}

/** "no" to the read-back: nothing saved, they can send them again. */
export const NOT_SAVED_AGAIN = 'OK, not saved. Send them again, or say "not now".';
/** "not now" / "never mind": the flow closes. */
export const LEFT_FOR_NOW = 'OK, nothing saved. Say "add my pay-back details" any time.';
/** Too many tries in one go: the flow closes. */
export const GAVE_UP = 'I\'ll leave it for now. Say "add my pay-back details" when you\'re ready.';
/** The split is saved but the question cannot be asked now (the message already asks one, or it was asked before). */
export const LATER = `${PAYEE_NOT_YET} Say "add my pay-back details" to put them on.`;
/**
 * Owner, 19 Nov 2026 (live): "what are my pay-back details" with none saved went to a model, which answered "I have no pay-back details
 * for you. I only help with your money…". The details are never sent to a model (see the top), so it could not have answered with them
 * saved either. Code answers now: none saved says how to set them up.
 */
export const NONE_YET = 'You haven\'t set up pay-back details yet. Say "add my pay-back details" to put them on.';
/** The same question with details saved: the masked form only ("your account ending 5678 and your Monzo link"), never a name or a full number. */
export function showSaved(shownNow: string): string {
  return `People pay you back to ${shownNow}. Say "change my pay-back details" to swap them.`;
}
/** The same question when the only thing saved is a pay link split pages no longer show. `railName` is the app's name, never the link. */
export function showRetired(railName: string): string {
  return `${railName ? `Your ${railName} link` : 'Your pay link'} can't go on your split pages any more. Say "add my pay-back details" to put new ones on.`;
}
/** NORTH_AMERICA_BANKS_ENABLED: someone banking in Canada or the US. Pay-back details are UK sort codes and Nigerian accounts only. */
export const NOT_HERE = "I can't add pay-back details for Canadian or US banks yet, so tell people how to pay you back yourself.";
/** "Use your Monzo account…?" yes, but the sealed details could not be opened. */
export function offerUnreadable(country: CountryCode): string {
  return `I couldn't read that account's details. ${askHow(country)}`;
}

/** Only a name came (the numbers are still to come): everything in one message. */
export function allTogether(country: CountryCode): string {
  return country === 'NG'
    ? 'Send the bank, account number and the name on the account together in one message.'
    : 'Send the sort code, account number and the name on the account together in one message.';
}

export type PayeeRefusal = 'link_host' | 'link_https' | 'link_naira' | 'sort_code' | 'sort_code_same' | 'account_number' | 'nuban' | 'name' | 'bank_name' | 'unclear';

/** One line for each thing Stash refuses (nothing is saved). */
export function refused(why: PayeeRefusal, country: CountryCode): string {
  switch (why) {
    case 'link_host': return `I can only use a pay link from ${PAY_LINK_NAMES}, so I haven't saved that.`;
    case 'link_https': return 'A pay link has to start with https, so I haven\'t saved that.';
    case 'link_naira': return NAIRA_LINK;
    case 'sort_code': return "That sort code doesn't look right. UK sort codes are 6 digits, like 12-34-56. Can you check it?";
    case 'sort_code_same': return "That sort code isn't a real one: no bank uses one digit six times. Check it and send it again.";
    case 'account_number': return "That account number doesn't look right. UK account numbers are 8 digits. Can you check it?";
    case 'nuban': return "That account number doesn't look right. Nigerian account numbers are 10 digits. Can you check it?";
    case 'name': return 'I also need the name on the account. Send them again with the name.';
    case 'bank_name': return 'Which bank is it? Send the bank, account number and name together.';
    case 'unclear': return `I couldn't read those. ${allTogether(country)}`;
  }
}

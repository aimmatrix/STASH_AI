// Words for "how to pay me" (task 11.2): the one question after a split is saved, the masked read-back, and one line for each refusal.
// PRIVACY: no line here ever holds a full sort code, account number, NUBAN, bank name or account name. The read-back shows the last
// four digits only, so what Stash sends (and so what later sits in the thread a model may read) never carries the details.
// One '?' at most per message; kind, plain words (copy/format.ts checkMessage holds both).
import type { CountryCode } from '../types';
import { PAYEE_NOT_YET } from './split';

/** The pay links Stash accepts, in words (split/rails.ts PAY_LINK_HOSTS). */
export const PAY_LINK_NAMES = 'Monzo, PayPal, Revolut, Wise, Cash App, Paystack or Flutterwave';

/** What the person's own message is replaced with in their inbox once Stash has read bank details from it (never kept as typed). */
export const INBOX_PLACEHOLDER = '[bank details]';

/** The one question: a pay link, or the account details. */
export function askHow(country: CountryCode): string {
  return country === 'NG'
    ? 'How should people pay you back? Send a pay link like paystack.com/pay/yourname, or your bank, account number and the name on the account.'
    : 'How should people pay you back? Send a pay link like monzo.me/yourname, or your sort code, account number and the name on the account.';
}

/** The linked bank gave the account's own number: offered first. */
export function offerOwn(label: string, last4: string): string {
  const which = /^your bank$/i.test(label) ? 'your account' : `your ${label} account`;
  return `Use ${which} ending ${last4} for people to pay you back?`;
}

export const ASK_NAME = "What name is on that account? I'll show it on your split pages.";
export const JUST_NAME = 'Just the name on the account, please.';
/** One word came back for the account name ("Great"): a payer's bank checks the full name. */
export const FULL_NAME = 'Please send the full name on the account, first name and surname.';
/** "forget my bank details" when only the linked bank's offer was kept (nothing saved yet). */
export const OFFER_FORGOTTEN = "Done. I won't offer your bank account for your split pages. Nothing else was saved.";

/** The masked read-back, waiting for a yes. */
export function readBack(d: { last4: string } | { railName: string }): string {
  return 'last4' in d
    ? `Got it: the account ending ${d.last4}. Put it on your split pages?`
    : `Got it: your ${d.railName} link. Put it on your split pages?`;
}

/** After the yes. */
export function saved(d: { last4: string } | { railName: string }): string {
  return 'last4' in d
    ? `Saved. Your split pages now show your account ending ${d.last4}.`
    : `Saved. Your split pages now show your ${d.railName} link.`;
}

/** "no" to the read-back: nothing saved, they can send them again. */
export const NOT_SAVED_AGAIN = 'OK, not saved. Send them again, or say "not now".';
/** "not now" / "never mind": the flow closes. */
export const LEFT_FOR_NOW = 'OK, nothing saved. Say "add my bank details" any time.';
/** Too many tries in one go: the flow closes. */
export const GAVE_UP = 'I\'ll leave it for now. Say "add my bank details" when you\'re ready.';
/** The split is saved but the question cannot be asked now (the message already asks one, or it was asked before). */
export const LATER = `${PAYEE_NOT_YET} Say "add my bank details" to put them on.`;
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

export type PayeeRefusal = 'link_host' | 'link_https' | 'sort_code' | 'account_number' | 'nuban' | 'name' | 'bank_name' | 'unclear';

/** One line for each thing Stash refuses (nothing is saved). */
export function refused(why: PayeeRefusal, country: CountryCode): string {
  switch (why) {
    case 'link_host': return `I can only use a pay link from ${PAY_LINK_NAMES}, so I haven't saved that.`;
    case 'link_https': return 'A pay link has to start with https, so I haven\'t saved that.';
    case 'sort_code': return "That sort code doesn't look right. It's 6 digits, like 12-34-56.";
    case 'account_number': return "That account number doesn't look right. It's 8 digits.";
    case 'nuban': return "That account number doesn't look right. It's 10 digits.";
    case 'name': return 'I also need the name on the account. Send them again with the name.';
    case 'bank_name': return 'Which bank is it? Send the bank, account number and name together.';
    case 'unclear': return `I couldn't read those. ${allTogether(country)}`;
  }
}

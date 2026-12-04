// Words for "send £20 to Jay" (owner question 1; SEND_MONEY_ENABLED=1 only, brain/sendMoneyTurn.ts).
// PRIVACY: no line holds a full account number: an account shows as "ending 7729". Only a NEW payee's read-back (hardening B3, DAT-3) shows
// the sort code too, to the person only (the thread keeps the short form). The read-back names the holder as
// the person typed it so they can check it; that message goes to them only and the thread keeps it with the nickname instead
// (brain/sendMoneyTurn.ts, transport/outbox.ts maskInThread). One '?' at most per message; short, plain, UK English.
// Amounts arrive already written by the money helpers (money.ts formatExact).
import { listBlock } from './format';

export function askDetails(name: string): string {
  return `What's ${name}'s sort code, account number and the name on their account?`;
}

/** A full name was in the send ("transfer £1 to Ammad Usman"): it is the name on the account, so only the numbers are asked for. */
export function askNumbers(name: string): string {
  return `What's ${name}'s sort code and account number?`;
}

export function askHolder(name: string): string {
  return `What name is on ${name}'s account?`;
}

/**
 * The read-back, waiting for a bare YES. `who` is the holder's name (to the person) or the nickname (what the thread keeps). `bank` only
 * when Stash is sure of it (bank/payeeBank.ts). `otherAccount`: a saved account was used without a choice, so the person is told how to
 * pay a different one of theirs instead.
 */
export function readBack(d: { amount: string; who: string; last4: string; reason?: string; bank?: string; otherAccount?: boolean; sortCode?: string; later?: { when: string; ending: string }; from?: string; fromPage?: string }): string {
  // Fast transfer (20 Nov 2026): "from Monzo": the bank they pay from, picked when the approval link opens.
  const reason = `${d.reason ? ` for ${d.reason}` : ''}${d.from ? ` from ${d.from}` : ''}`;
  const other = d.otherAccount ? '\nTo pay a different account, send me its details instead.' : '';
  // Hardening B3 (DAT-3): a new payee (sortCode given) shows the sort code and says the name is only the one the person gave.
  const account = d.sortCode ? `${d.bank ? `${d.bank}, ` : ''}sort code ${sortCodeWords(d.sortCode)}, account ending ${d.last4}` : accountWords(d.last4, d.bank);
  // "Pay with Stash" (24 Nov 2026): the details came from the person's own pay page, not from what was typed.
  const unchecked = !d.sortCode ? '' : d.fromPage ? ` These are the details on ${d.fromPage}'s pay page.` : " That's the name you gave me; I can't check it with their bank.";
  // SEND_LATER_ENABLED=1: a booked payment says when ("tomorrow at 11am") and that the link comes then (copy/sendLater.ts laterEnding).
  if (d.later) return `Send ${d.amount} to ${d.who} (${account})${reason} ${d.later.when}?${unchecked} ${d.later.ending}${other}`;
  return `Send ${d.amount} to ${d.who} (${account})${reason}?${unchecked} Reply YES and I'll send you a link to approve it in your bank.${other}`;
}

/** "404784" as "40-47-84". */
export const sortCodeWords = (six: string): string => six.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1-$2-$3');

/** Hardening B3: a sort code that cannot be a UK one (the same digit six times). */
export function badSortCode(six: string): string {
  return `${sortCodeWords(six)} isn't a real UK sort code: no bank uses one digit six times. Check it and send the details again.`;
}

/** "Chase account ending 1234", or "account ending 1234" when the bank is not sure. */
export function accountWords(last4: string, bank?: string): string {
  return `${bank ? `${bank} account` : 'account'} ending ${last4}`;
}

/** One saved account in a list. */
export interface AccountLine { last4: string; bank?: string }

/** Two or more saved accounts under the name: which one. One '?' only. */
export function whichAccount(name: string, accounts: AccountLine[], o: { removing?: boolean } = {}): string {
  const lines = accounts.map((a, i) => `${i + 1}. ${cap(accountWords(a.last4, a.bank))}`);
  return `Which ${name}? Reply with a number:\n${lines.join('\n')}${o.removing ? '' : '\nOr send me new details to pay a different account.'}`;
}

// Hardening B2 (DAT-2): removing a saved person to pay ("remove Jay", "forget Jay", "delete payee Jay"). `who` is the holder's name to the
// person, the nickname in the thread (brain/sendMoneyTurn.ts askRemove).
export function removeAsk(who: string, last4: string, bank?: string): string {
  return `Remove ${who} (${accountWords(last4, bank)}) from the people you can pay? Reply YES.`;
}

export function payeeRemoved(name: string, last4: string): string {
  return `Done. ${name} (account ending ${last4}) is no longer someone you can pay.`;
}

export function payeeKept(name: string): string {
  return `OK, I've kept ${name}.`;
}

export function noSuchPayee(name: string): string {
  return `You haven't saved anyone called ${name} to pay. Say "my payees" to see who you can pay.`;
}

export function pickAgain(n: number): string {
  return `Reply with a number from 1 to ${n}, or cancel.`;
}

/** "my payees": everyone saved, one line each. */
export function payeeList(people: { name: string; account: AccountLine }[]): string {
  if (people.length === 0) return NO_PAYEES;
  return listBlock('People you can pay:', people.map((p) => `${p.name}: ${accountWords(p.account.last4, p.account.bank)}`));
}

export const NO_PAYEES = 'You haven\'t saved anyone to pay yet. Try "send £20 to Jay".';

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Hardening B5 (UX-13): the second line of the approval message. */
export const NOTHING_UNTIL_APPROVED = 'Nothing is sent until you approve it there.';

/**
 * `quick` (SEND_QUICK_ENABLED=1, owner 2 Dec 2026): a saved person was paid with no "Reply YES", so this link is where they check who it
 * pays: `name` is then the name on the account (the nickname in the thread) and `quick.account` its bank and last four digits.
 */
export function approve(amount: string, name: string, url: string, from?: string, quick?: { account: string; reason?: string }): string {
  const pick = from && from !== 'your current account' ? ` Pick ${from} when it asks for your bank.` : '';
  if (quick) return `Tap to approve the ${amount} to ${name} (${quick.account})${quick.reason ? ` for ${quick.reason}` : ''} in your bank: ${url}\n${NOTHING_UNTIL_APPROVED}${pick} ${NOT_RIGHT}`;
  return `Tap to approve the ${amount} to ${name} in your bank: ${url}\n${NOTHING_UNTIL_APPROVED}${pick}`;
}
/** A "yes" out of habit after a link that came with no read-back (SEND_QUICK_ENABLED=1). */
export const JUST_TAP = 'No need to reply. Just tap the link to approve it in your bank.';
/** The last words of a link sent with no read-back: the way out is simply not approving it. */
export const NOT_RIGHT = 'Not the right person? Just ignore the link.';

/** Hardening B5 (UX-7): a near-yes ("ok", "sure") at the read-back: asked once for a plain YES, the amount and payee stated again. */
export function plainYes(amount: string, who: string, last4: string): string {
  return `To send it I need a plain YES. Reply YES to send ${amount} to ${who} (account ending ${last4}), or CANCEL.`;
}

/** Hardening B5 (UX-7): a second answer that was not YES ends the read-back. */
export function cancelledReadAsNo(_amount: string, _name: string): string {
  // Fast transfer (owner, 20 Nov 2026): never "say send £30 to Muhammad": the person just said it. Plainly, nothing was sent.
  return CANCELLED;
}

/** Merge M3 (MR1a finding 10): a new amount said at the read-back ("no wait it was £15"): nothing sent, and how to send that one. */
export function newAmountNotSent(amount: string, name: string): string {
  return `OK, nothing sent. Say "send ${amount} to ${name}" to send the new amount.`;
}

/** What the thread keeps in place of the approval link (it is the person's own one-time link, never a model's business). */
export const LINK_STAND_IN = '[approval link]';

export function sent(amount: string, name: string): string {
  return `Sent: ${amount} to ${name}.`;
}

/** "Pay with Stash" (24 Nov 2026): after the payment line, once the page it was for has been marked paid. */
export function pageMarked(asker: string): string {
  return `I've marked you as paid and told ${asker}.`;
}

/** Hardening B7 (DAT-9): Plaid's INITIATED: the bank accepted it, and it can still fail, so never "Sent". */
export function accepted(amount: string, name: string): string {
  return `Your bank has accepted the ${amount} to ${name} and is sending it.`;
}

/** Hardening B7 (OPS-11): the same request reached its YES again (a turn put back after a failure): never a second payment. */
export function alreadyTried(amount: string, name: string): string {
  return `I've already tried to set up that ${amount} to ${name}, so I won't make a second one. Check your bank app, or say "send ${amount} to ${name}" to start again.`;
}

/** Hardening B7: a status message for a payment whose payee was removed since (or cannot be read). */
export const SOMEONE = 'your payee';

export function notSent(name: string): string {
  return `That payment to ${name} didn't go through. Nothing was sent.`;
}

/** The checking window ended with no answer from the bank either way: never "sent", never "nothing was sent". */
export function notSeen(amount: string, name: string): string {
  return `I haven't seen the ${amount} to ${name} go through yet. Your bank app will show it if it does.`;
}

/**
 * 17 Nov fix: several payments ended unseen at once (a restart picks every pending one up on the same tick): ONE message, never the same
 * line once per payment. The same amount to the same payee is counted ("2 of £1 to Jay").
 */
export function notSeenMany(items: { amount: string; name: string }[]): string {
  if (items.length === 1) return notSeen(items[0].amount, items[0].name);
  const groups = new Map<string, number>();
  for (const it of items) { const k = `${it.amount} to ${it.name}`; groups.set(k, (groups.get(k) ?? 0) + 1); }
  const parts = [...groups].map(([k, n]) => (n > 1 ? `${n} of ${k}` : k));
  return `I haven't seen ${items.length} payments go through yet: ${andList(parts)}. Your bank app will show them if they do.`;
}

/** Hardening B6 (UX-12): a shop, brand, bill or category named as the payee. */
export function notAPerson(name: string, amount: string): string {
  return `${name} isn't someone I can pay. If you spent ${amount} there, say "spent ${amount} at ${name}".`;
}

/**
 * Intent push (20 Nov 2026): one good piece of the details kept, the other asked for on its own. `wrong`: they typed that piece and it
 * did not read (the line says so); otherwise it was just missing.
 */
export function needAccount(sort: string, wrong = false): string {
  return wrong
    ? `Got the sort code ${sort}. That account number doesn't look right though: UK account numbers are 8 digits. Can you check it?`
    : `Got the sort code ${sort}. What's the account number? It's 8 digits.`;
}
export function needSort(last4: string, wrong = false): string {
  return wrong
    ? `Got the account number ending ${last4}. That sort code doesn't look right though: UK sort codes are 6 digits, like 12-34-56. Can you check it?`
    : `Got the account number ending ${last4}. What's the sort code? It's 6 digits, like 12-34-56.`;
}

export const NEEDS_BANK = 'Sending money needs a linked UK bank first.';
/** 3 Dec 2026: the banks Stash links today only read (Fena), so no link would let them send. Said plainly, nothing offered. */
export const SEND_NOT_YET = "Stash is in beta, so I can't send money from your bank yet. That's coming soon. For now I can ask people to pay you and tell you where you stand.";
/** Owner, 4 Dec 2026: the other ways of asking Stash to move money in the beta (brain/sendBetaTurn.ts), each one fixed line. */
export const PAY_BILLS_NOT_YET = "Stash is in beta, so I can't pay bills or send money from your bank yet. That's coming soon. For now I can tell you what's due and when: ask \"what's coming out\".";
export const SCHEDULE_NOT_YET = "Stash is in beta, so I can't set up or schedule payments from your bank yet. That's coming soon. Your bank's app can do it for now.";
export const SEND_WHY = "Stash is in beta. For now your bank is linked read-only: I can see your money, but I can't move it. Sending money is coming soon.";
export const SEND_WHEN = "Soon, but I don't have a date yet. Stash is in beta, and bank transfers are the next thing coming. Until then I can ask people to pay you and tell you where you stand.";
/** Intent push (20 Nov 2026): no bank linked at all; the yes is taken (brain/offer.ts) and sends the link. */
export const NEEDS_BANK_LINK = 'To send money I need your UK bank linked first. Want me to send you a link? It takes about a minute.';
/** Banks linked, none of them able to pay (read-only or sample banks). */
export const NEEDS_PAY_BANK = "To send money I need a UK bank I can pay from, and the banks you've linked can't do that yet. Want me to send you a link to add one? It takes about a minute.";
/** Once a bank that can pay is linked, the send that waited for it is offered again (bank/sync.ts). */
export function carryOn(what: string): string {
  return `Want me to carry on with "${what}"?`;
}
export const NOT_POUNDS = 'I can only send pounds, from a linked UK bank.';
/** NORTH_AMERICA_BANKS_ENABLED: someone banking in Canada or the US ('Canadian banks', 'US banks'). */
export function notHere(banks: string): string {
  return `I can't send money from ${banks} yet. Sending money works with UK banks only for now.`;
}

export function overMax(max: string): string {
  return `I can only send up to ${max} at a time.`;
}

/** Hardening B4 (DAT-12): the count is over a rolling 24 hours, not a calendar day. */
export function dailyCap(n: number): string {
  return `That's ${n} payments in the last 24 hours, the most I can send. Try again later.`;
}

/** Hardening B4 (DAT-4): the total over a rolling 24 hours. `left` is what may still go now ("£0" when none). */
export function dayTotalCap(max: string, left: string): string {
  if (/^\D*0(?:\.00)?$/.test(left)) return `You've sent ${max} in the last 24 hours, the most I can send. Try again later.`;
  return `That would take you past ${max} in 24 hours, the most I can send. You can send up to ${left} more for now.`;
}

/** Hardening B4 (DAT-1, DAT-4): a payee saved under 24 hours ago (or being saved now). */
export function newPayeeCap(max: string): string {
  return `For someone new, the most I can send in their first 24 hours is ${max} in total. Try a smaller amount.`;
}

export const CANCELLED = 'OK, nothing sent.';
/** A save-only flow ("add a payee") cancelled: nothing was going to be sent. */
export const SAVE_CANCELLED = 'OK, nothing saved.';

// Hardening B1 (DAT-1, DAT-7): the new-payee notice and the NOT ME rule (brain/sendMoneyTurn.ts notMeSendTurn), whatever PASSKEY_ENABLED
// is. The notice ends with copy/security.ts NOTICE_NOT_YOU's words, so lock/notMe.ts recentNotice still sees it.

/** The last line of the reply that goes out when a new person to pay is saved (the approval link, or "couldn't set up"). */
/** The NOT ME line alone, after a line that already says who was saved ("Saved Jo Bloggs …"): the full notice would say it twice. */
export const NOT_YOU = 'Not you? Reply NOT ME.';

export function newPayeeNotice(name: string): string {
  return `I've saved ${name} as someone you can pay. Not you? Reply NOT ME.`;
}

const andList = (names: string[]): string => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** NOT ME removed the people to pay saved in the last 12 hours (by the name the person uses). */
export function notMeRemoved(names: string[]): string {
  return `Done. I've removed ${names.length ? andList(names) : 'the person you just saved'} from the people you can pay.`;
}

/** NOT ME with no one new to remove, but a read-back waiting for its YES: that is dropped. */
export const NOT_ME_FLOW_ONLY = "Done. I've cancelled the payment waiting for your YES. Nothing was sent.";
/** NOT ME with nothing recent to remove (send money on). */
export const NOT_ME_NOTHING = 'There\'s nothing new to undo: no one has been saved to pay in the last 12 hours. To see who you can pay, say "my payees".';
/** NOT ME with send money off: nothing NOT ME can undo exists. */
export const NOT_ME_NOTHING_GENERAL = "There's nothing recent on your Stash to undo. Say HELP to see what I can do.";
/** Production readiness (R2-4): STOP, NOT ME or removing a payee cancelled payments booked for later (SEND_LATER_ENABLED=1). */
export function bookingsCancelled(n: number): string {
  return n === 1 ? "I've cancelled your booked payment, so nothing will be sent." : `I've cancelled your ${n} booked payments, so nothing will be sent.`;
}
/** NOT ME with nothing else to undo but booked payments. */
export function notMeBookingsOnly(n: number): string {
  return `Done. ${bookingsCancelled(n)}`;
}

/** A payment link already sent cannot be pulled back; the money still moves only with the person's approval at their bank. */
export const PENDING_NOTHING_MOVES = "I can't pull the link back, but nothing leaves your account unless you approve it in your bank. Just don't tap it.";
export const COULD_NOT = "I couldn't set up that payment just now. Nothing was sent.";
export const GAVE_UP = "I'll leave it for now. Nothing was sent.";

export function notALink(name: string): string {
  return `I need ${name}'s sort code and account number, not a link.`;
}

// Fast transfer (owner, 20 Nov 2026): a send in 2-3 texts, a new payee in 5 at most, and payees saved when asked.

/** The name on its own came first: only the numbers are asked for. */
export function needNumbers(name: string): string {
  return `Got it. What's ${name === 'their' ? 'their' : `${name}'s`} sort code and account number?`;
}

/** "add a payee" with no one named. */
export const ASK_SAVE_DETAILS = "Who do you want to save? Send me their full name, sort code and account number.";

/** A payee saved without a payment. `who` is the holder's name (to the person) or the nickname (the thread). */
export function savedPayee(who: string, name: string, last4: string, bank?: string): string {
  const first = name.trim().split(/\s+/)[0] || name;
  return `Saved ${who} (${accountWords(last4, bank)}). Next time just text "pay ${first} £20" and I'll set it up.`;
}

/** The account was already saved (under this or another name). */
export function alreadySaved(name: string, last4: string): string {
  return `${name} (account ending ${last4}) is already saved. Text "pay ${name.trim().split(/\s+/)[0]} £20" whenever you want to pay them.`;
}

/** "save them" at a saved payee's read-back. */
export function alreadySavedSend(name: string, amount: string): string {
  return `${name} is already saved. Reply YES to send the ${amount}.`;
}

/** After "save them" at a new payee's read-back. */
export function stillSend(amount: string): string {
  return `Still want to send the ${amount}? Reply YES.`;
}

export const COULD_NOT_SAVE = "I couldn't save those details. Send me their full name, sort code and account number again.";

// Money talk (owner, 1 Dec 2026; brain/moneyTalk.ts): the send asked for in pieces, and the balance beside it.

/** "send money", "I want to send money": nothing known yet. One question for both. */
export const WHO_AND_HOW_MUCH = 'Who do you want to send money to, and how much?';
/** Send it however you say it (2 Dec 2026): a "yes" to "Who do you want to send £20 to?" names nobody: asked once more, plainly. */
export const whoAgain = (amount: string): string => `Who should the ${amount} go to? Send me their name. If they're new, add their sort code and account number.`;

/** "pay jay" for someone paid before: the amount asked for, with the last one as a hint. */
export function howMuchLast(name: string, last: string): string {
  return `How much do you want to send ${name}? Last time it was ${last}.`;
}

/** "send jay half", "send jay everything": Stash needs a figure. `have`: the money in their accounts, when it may be said. */
export function howMuchExact(name: string, have?: string): string {
  return `I need an exact amount to send ${name}.${have ? ` You have ${have} in your bank.` : ''} How much shall I send?`;
}

/** "send £20 to jay and £30 to mum": the first is read back, and this line ends that message. */
export function thenSend(sentence: string): string {
  return `I set up one payment at a time, so this is the first. For the next one, say "${sentence}".`;
}

/** "do I have enough to send Jay £20": yes. `offer`: a yes to this message sets it up (brain/offer.ts). */
export function enoughYes(d: { amount: string; name: string; have: string; left: string; offer: boolean }): string {
  return `Yes. You have ${d.have}, so you'd have ${d.left} left after sending ${d.name} ${d.amount}.${d.offer ? ' Want me to set it up?' : ''}`;
}

/** The same, when no one account holds enough. */
export function enoughNo(d: { amount: string; name: string; have: string; short: string }): string {
  return `Not quite. You have ${d.have}, which is ${d.short} short of the ${d.amount} for ${d.name}.`;
}

/** "how much will I have left if I send £200 to Jay". */
export function leftAfter(d: { amount: string; name: string; have: string; left: string; offer: boolean }): string {
  return `You'd have ${d.left} left: you have ${d.have} now and ${d.amount} would go to ${d.name}.${d.offer ? ' Want me to set it up?' : ''}`;
}

/** The read-back's last line when the payment is more than any one of their accounts holds (to the person only, never the thread). */
export function shortfall(have: string, accounts: number): string {
  return `Heads up: your ${accounts > 1 ? 'accounts show' : 'account shows'} ${have}, less than this payment, so your bank may turn it down.`;
}

// Money talk: a question about the send, asked while it waits for its details or its YES. The send stays open.

/** The last line of an answer given while a read-back waits for its YES. */
export function stillSendTo(amount: string, name: string): string {
  return `Reply YES to send the ${amount} to ${name}, or NO to cancel.`;
}
/** "hang on", "one sec", "wait" at the read-back. */
export function noRush(amount: string, name: string): string {
  return `No rush. Reply YES when you're ready to send the ${amount} to ${name}, or NO to cancel.`;
}
/** "how much will I have left" at the read-back. */
export function leftAfterThis(have: string, left: string): string {
  return `You have ${have}, so you'd have ${left} left after this.`;
}
export function shortForThis(have: string): string {
  return `You have ${have}, which is less than this payment, so your bank may turn it down.`;
}
export const NO_BALANCE_YET = "I can't see your balance right now.";
/** "is that the right Jay?", "what are his details": the account the payment would go to. `who`: the holder (to the person) or the nickname (thread). */
export function payingTo(who: string, last4: string, bank?: string, sortCode?: string): string {
  return `It's going to ${who}: ${bank ? `${bank}, ` : ''}${sortCode ? `sort code ${sortCodeWords(sortCode)}, ` : ''}account ending ${last4}.`;
}
export const SAFE = "Yes. I never move money myself: I set the payment up and you approve it in your own bank's app, so nothing leaves your account without you.";
export const HOW_LONG = 'Usually within a couple of minutes of you approving it. Some banks hold a first payment to someone new for up to 2 hours.';
export const HOW_IT_WORKS = "When you reply YES I text you a link. It opens your bank, you approve the payment there, and I tell you when it's gone. Nothing moves before that.";

/** "I don't have his details", "one sec", "let me ask him" at the details question. */
export function detailsWhenReady(name: string, amount: string): string {
  return `No problem. Send me ${possessive(name)} sort code and account number when you have them and I'll carry on with the ${amount}. They're in ${possessive(name)} banking app.`;
}
/** "what do you need?" at the details question. */
export function whatINeed(name: string): string {
  return `Three things: ${possessive(name)} 6-digit sort code, 8-digit account number, and the name on the account. They're in ${possessive(name)} banking app, or on a bank statement.`;
}
export const WHY_DETAILS = "So the money goes to the right account. I only use them to set this payment up, and you approve it in your own bank before anything moves.";
/** A phone number typed where the bank details were asked for. */
export function notAPhone(name: string): string {
  return `I can't pay a phone number. I need ${possessive(name)} sort code and account number.`;
}
/** The last line of an answer given while the details question waits. */
export function stillNeedDetails(name: string, amount: string): string {
  return `To send the ${amount} I still need ${possessive(name)} sort code and account number.`;
}
/** A new amount said at the details question. */
export function amountNow(amount: string): string {
  return `OK, ${amount}.`;
}
const possessive = (name: string): string => (!name || name === 'their' ? 'their' : `${name}'s`);

// Money talk: what happened to a payment ("did it go through?", "the link doesn't work", "cancel that" after it has gone).

export function statusPending(amount: string, name: string): string {
  return `Not yet. The ${amount} to ${name} is waiting for you to approve it in your bank. Tap the link I sent, and I'll tell you when it's gone.`;
}
export function statusSent(amount: string, name: string): string {
  return `Yes, the ${amount} to ${name} has gone.`;
}
export function statusAccepted(amount: string, name: string): string {
  return `Nearly. Your bank has accepted the ${amount} to ${name} and is sending it now.`;
}
export function statusNotSent(amount: string, name: string): string {
  return `No, the ${amount} to ${name} didn't go through, and nothing left your account. Say "send ${amount} to ${name}" to try again.`;
}
export function statusUnknown(amount: string, name: string): string {
  return `I haven't seen the ${amount} to ${name} go through. Your bank app will show it if it did. If it isn't there, say "send ${amount} to ${name}" to try again.`;
}
/** "I've approved it" while the bank has not said so yet. */
export function approvedChecking(amount: string, name: string): string {
  return `Thanks. Your bank hasn't confirmed the ${amount} to ${name} yet. I'm watching it and will tell you the moment it goes.`;
}
/** A fresh approval link for a payment still waiting. */
export function freshLink(amount: string, name: string, url: string): string {
  return `Here's a fresh link to approve the ${amount} to ${name}: ${url}\n${NOTHING_UNTIL_APPROVED}`;
}
export function linkGone(amount: string, name: string): string {
  return `That link has run out and nothing was sent. Say "send ${amount} to ${name}" and I'll make a new one.`;
}
/** "cancel that" after the bank has sent it. */
export function alreadyGone(amount: string): string {
  return `That ${amount} has already left your account, so I can't cancel it. Ask them to send it back, or call your bank if it went to the wrong account.`;
}
export const NO_PAYMENTS_YET = "You haven't sent anyone money through me yet.";
/** "how much have I sent Jay", "when did I last pay Jay": what went through Stash. */
export function sentTo(name: string, total: string, lines: string[], more: number): string {
  if (lines.length === 0) return `I haven't sent ${name} anything for you yet.`;
  const head = lines.length === 1 ? `Through me you've sent ${name} ${lines[0]}.` : `Through me you've sent ${name} ${total}:\n${lines.map((l) => `• ${l}`).join('\n')}`;
  return more > 0 ? `${head}\nThat's the last ${lines.length}; older ones are in your bank app.` : head;
}
/** "what are Jay's details": the saved account. `who`: the holder (to the person) or the nickname (the thread). */
export function payeeDetails(name: string, who: string, last4: string, bank?: string, sortCode?: string): string {
  return `${name}: ${who}, ${bank ? `${bank}, ` : ''}${sortCode ? `sort code ${sortCodeWords(sortCode)}, ` : ''}account ending ${last4}.`;
}
/** "the link doesn't work" for a payment the bank has already sent. */
export function linkNotNeeded(amount: string, name: string): string {
  return `You don't need the link any more: the ${amount} to ${name} has already gone.`;
}

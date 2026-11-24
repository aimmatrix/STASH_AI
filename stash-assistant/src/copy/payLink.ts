// "Pay with Stash" (owner request, 24 Nov 2026): the lines of brain/payLinkTurn.ts. Plain words, one line each.

export const PAY_LINK_DEAD = "That pay link has ended, so there's nothing to pay. Ask whoever sent it for a new one.";
/** Said before the read-back when the page has ended but the message carried the bank details. */
export const PAY_LINK_ENDED_TYPED = "That pay link has ended, so I can't mark you as paid on it. I've used the bank details in your message instead.";
/** A payment for the same page already waiting for its approval at the bank. */
export const PAY_LINK_PENDING = "You've already got a payment set up for this. Open the link I sent you to approve it in your bank.";
export const PAY_LINK_OWN = "That's your own pay link. Send it to the people who owe you, and I'll tell you when they pay.";
export const PAY_LINK_ALREADY = "That's already marked as paid, so there's nothing to send.";
export const PAY_LINK_LINKING = "Let's finish setting you up first. Then send me that message again and I'll set the payment up.";
/** Said after the sign-up line to a number with no account that sent a pay message (server/inbound.ts doorLine). */
export const PAY_LINK_AFTER_SIGNUP = "Then send me that message again and I'll set the payment up.";

export function payLinkNotHere(asker: string): string {
  return `I can't pay ${asker} from here. Open the link and use the payment details on the page.`;
}

export function payLinkNamePaid(name: string): string {
  return `${name} is already marked as paid on that list, so there's nothing to send.`;
}

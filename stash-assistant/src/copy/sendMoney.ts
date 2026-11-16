// Words for "send £20 to Jay" (owner question 1; SEND_MONEY_ENABLED=1 only, brain/sendMoneyTurn.ts).
// PRIVACY: no line holds a sort code or a full account number: an account shows as "ending 7729". The read-back names the holder as
// the person typed it so they can check it; that message goes to them only and the thread keeps it with the nickname instead
// (brain/sendMoneyTurn.ts, transport/outbox.ts maskInThread). One '?' at most per message; short, plain, UK English.
// Amounts arrive already written by the money helpers (money.ts formatExact).

export function askDetails(name: string): string {
  return `What's ${name}'s sort code, account number and the name on their account?`;
}

export function askHolder(name: string): string {
  return `What name is on ${name}'s account?`;
}

/** The read-back, waiting for a bare YES. `who` is the holder's name (to the person) or the nickname (what the thread keeps). */
export function readBack(d: { amount: string; who: string; last4: string; reason?: string }): string {
  const reason = d.reason ? ` for ${d.reason}` : '';
  return `Send ${d.amount} to ${d.who} (account ending ${d.last4})${reason}? Reply YES and I'll send you a link to approve it in your bank.`;
}

export function approve(amount: string, name: string, url: string): string {
  return `Tap to approve the ${amount} to ${name} in your bank: ${url}`;
}

/** What the thread keeps in place of the approval link (it is the person's own one-time link, never a model's business). */
export const LINK_STAND_IN = '[approval link]';

export function sent(amount: string, name: string): string {
  return `Sent: ${amount} to ${name}.`;
}

export function notSent(name: string): string {
  return `That payment to ${name} didn't go through. Nothing was sent.`;
}

/** The checking window ended with no answer from the bank either way: never "sent", never "nothing was sent". */
export function notSeen(amount: string, name: string): string {
  return `I haven't seen the ${amount} to ${name} go through yet. Your bank app will show it if it does.`;
}

export const NEEDS_BANK = 'Sending money needs a linked UK bank first.';
export const NOT_POUNDS = 'I can only send pounds, from a linked UK bank.';

export function overMax(max: string): string {
  return `I can only send up to ${max} at a time.`;
}

export function dailyCap(n: number): string {
  return `That's ${n} payments today, the most I can send in a day. Try again tomorrow.`;
}

export const CANCELLED = 'OK, nothing sent.';
export const COULD_NOT = "I couldn't set up that payment just now. Nothing was sent.";
export const GAVE_UP = "I'll leave it for now. Nothing was sent.";

export function notALink(name: string): string {
  return `I need ${name}'s sort code and account number, not a link.`;
}

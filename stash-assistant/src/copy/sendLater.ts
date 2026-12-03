// Words for a payment booked for later (SEND_LATER_ENABLED=1, brain/sendLater.ts). Same rules as copy/sendMoney.ts: no full account
// number, one '?' at most, short, plain, UK English. `when` arrives already written by brain/sendWhen.ts whenWords ("tomorrow at 11am").

/** The read-back's ending for a booked payment (copy/sendMoney.ts readBack `later`). `byClock`: "by 11am" was asked ("11am"). */
export function laterEnding(when: string, byClock?: string): string {
  if (byClock) return `Reply YES and I'll text you the link ${when}, so you can approve it in your bank before ${byClock}.`;
  return `Reply YES and I'll text you the link ${when} to approve it in your bank.`;
}

/** After the YES: booked. */
/** `to` (SEND_QUICK_ENABLED=1): booked with no read-back, so who it pays is said here: the name on the account, bank and last four. */
export function booked(amount: string, name: string, when: string, to?: string): string {
  if (to) return `Booked. I'll text you the link for ${amount} to ${to} ${when}. Nothing is sent until you approve it in your bank. To stop it, say "cancel the ${amount} to ${name}".`;
  return `Booked. I'll text you the link for ${amount} to ${name} ${when}. Nothing is sent until you approve it in your bank. To stop it, say "cancel the ${amount} to ${name}".`;
}

/** The first line of the message at the due time; the approval link (or why it could not be set up) follows on the next line. */
export function due(amount: string, name: string): string {
  return `It's time for the ${amount} to ${name} you booked.`;
}

/** The due time was missed by more than sendLater.ts LATE_MAX_MS (the service was down): no link, one line. */
export function missed(amount: string, name: string, when: string): string {
  return `I couldn't text you the link for the ${amount} to ${name} ${when}. Nothing was sent. Say "send ${amount} to ${name}" to do it now.`;
}

export const PAST = "That time has already gone. Tell me a time later today, or say it without a time to send it now.";

export function tooFar(days: number): string {
  return `I can book a payment up to ${days} days ahead.`;
}

export function tooMany(n: number): string {
  return `You already have ${n} payments booked, the most I can hold. Say "scheduled payments" to see them.`;
}

/** WhatsApp only lets Stash text within 24 hours of the person's last message. */
export function whatsappWindow(latest: string): string {
  return `On WhatsApp I can only text you within a day of your last message, so I can book it for ${latest} at the latest.`;
}

/** When a booked payment whose time has come waits for their "Send the link" tap (WhatsApp, the 24-hour window closed at its time). */
export const READY_NOW = 'ready now, say "send the link"';

/** "Send the link" tapped (or said) more than a day after the template: nothing was set up, one line. */
export function askGone(amount: string, name: string): string {
  return `That was a while ago, so I've not set up the ${amount} to ${name}. Nothing was sent. Say "send ${amount} to ${name}" to do it now.`;
}

export const NONE = 'You have no payments booked.';

/** "cancel the payment to Jay" with nothing booked or waiting for Jay. */
export function noneTo(name: string): string {
  return `There's no payment to ${name} booked or waiting, so nothing will be sent.`;
}

/** "scheduled payments": the list, soonest first. */
export function list(items: { amount: string; name: string; when: string }[]): string {
  if (items.length === 1) return `Booked: ${items[0].amount} to ${items[0].name}, ${items[0].when}. To stop it, say "cancel 1".`;
  const lines = items.map((it, i) => `${i + 1}. ${it.amount} to ${it.name}, ${it.when}`);
  return `Booked:\n${lines.join('\n')}\nTo stop one, say "cancel" and its number.`;
}

export function cancelled(amount: string, name: string): string {
  return `Done. The ${amount} to ${name} is cancelled. Nothing was sent.`;
}

export function cancelledAll(n: number): string {
  return `Done. All ${n} booked payments are cancelled. Nothing was sent.`;
}

/** "cancel the scheduled payment" with more than one booked. */
export function whichToCancel(items: { amount: string; name: string; when: string }[]): string {
  const lines = items.map((it, i) => `${i + 1}. ${it.amount} to ${it.name}, ${it.when}`);
  return `Which one? Say "cancel" and its number, or "cancel all":\n${lines.join('\n')}`;
}

export function noSuchNumber(n: number): string {
  return n === 1 ? 'You have 1 payment booked: say "cancel 1".' : `You have ${n} payments booked: say "cancel" and a number from 1 to ${n}.`;
}

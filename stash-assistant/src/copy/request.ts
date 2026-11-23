// Words for pay requests and the pay profile (owner request, 19 Nov 2026; brain/requestTurn.ts). One '?' at most per message; kind,
// plain words (copy/format.ts checkMessage). PRIVACY: no line holds a sort code, an account number or the account name; the links carry
// unguessable tokens, and the pages behind them show only what split/page.ts allows.
import type { PayRequest } from '../types';
import { pageAmount } from '../split/page';
import { withCurrency } from '../money';
import { displayName, exampleAmount } from './format';
import { groupReady, groupRowCount } from './groupRequest';

const amountOf = (minor: number, currency: PayRequest['currency']) => pageAmount(minor, currency);
const forWhat = (label?: string) => (label ? ` for ${label}` : '');

/** A request made, with its link. */
export function requestMade(r: Pick<PayRequest, 'amountMinor' | 'currency' | 'label' | 'fromName'>, link: string): string {
  const who = r.fromName ? displayName(r.fromName) : '';
  return `Here's your ${amountOf(r.amountMinor, r.currency)} request${forWhat(r.label)}:\n${link}\n` +
    `Send it to ${who || 'whoever is paying'}. They'll see the amount and your bank details, ready to copy.`;
}

/** No usable pay-back details yet: the request waits for them; the details question follows in the same message. */
export function requestNeedsDetails(minor: number, currency: PayRequest['currency'], ask: string): string {
  return `I'll make your ${amountOf(minor, currency)} request as soon as I know where the money should go. ${ask}`;
}

/** The pay profile's QR page. */
export function profileMade(link: string): string {
  return `Here's your pay QR code:\n${link}\nShow it to whoever's paying you. They scan it with their camera and get your bank details, ready to copy.`;
}

/** No usable details yet for the pay profile. */
export function profileNeedsDetails(ask: string): string {
  return `I'll make your pay QR code as soon as I know where the money should go. ${ask}`;
}

/** After the details are saved: the request(s) and QR that waited for them. */
export function readyNow(items: { kind: 'request'; amountMinor: number; currency: PayRequest['currency']; label?: string; each?: true; link: string }[], qrLink?: string): string {
  const lines: string[] = [];
  // (A group link, 23 Nov 2026: "Your £5 each link for football is ready:".)
  for (const r of items) lines.push(r.each ? groupReady(r, r.link) : `Your ${amountOf(r.amountMinor, r.currency)} request${forWhat(r.label)} is ready:\n${r.link}`);
  if (qrLink) lines.push(`Your pay QR code is ready:\n${qrLink}`);
  return lines.join('\n\n');
}

/** The payer tapped "I've paid" on a request page. Never counted as money in: the person checks their bank. */
export function requestClaimedLine(r: Pick<PayRequest, 'amountMinor' | 'currency' | 'label' | 'fromName' | 'ref'>): string {
  const who = r.fromName ? displayName(r.fromName) : 'Someone';
  return `${who} says they've paid your ${amountOf(r.amountMinor, r.currency)} request${forWhat(r.label)}. ` +
    `Check your bank for the reference ${r.ref}.`;
}

/** "my requests": the open ones, newest first. */
export function requestList(items: { amountMinor: number; currency: PayRequest['currency']; label?: string; fromName?: string; claimed: boolean; link: string; each?: { paid: number; expected?: number } }[]): string {
  if (items.length === 0) return `You have no open requests. Say "request ${exampleAmount(2_000, 'lunch')}" to make one.`;
  const rows = items.map((r, i) => {
    // (A group link, 23 Nov 2026: "£5 each for football (9 of 14 paid)".)
    if (r.each) return `${i + 1}. ${amountOf(r.amountMinor, r.currency)} each${forWhat(r.label)} ${groupRowCount(r.each.paid, r.each.expected)}\n${r.link}`;
    const bits = [`${i + 1}. ${amountOf(r.amountMinor, r.currency)}${forWhat(r.label)}`];
    if (r.fromName) bits.push(`from ${displayName(r.fromName)}`);
    if (r.claimed) bits.push('(marked as paid)');
    return `${bits.join(' ')}\n${r.link}`;
  });
  return `Your open requests:\n${rows.join('\n')}`;
}

/** "cancel my request": the newest open one is closed; its link stops working. */
export function requestCancelled(minor: number, currency: PayRequest['currency'], label?: string): string {
  return `Done. Your ${amountOf(minor, currency)} request${forWhat(label)} is cancelled and its link no longer works.`;
}

/**
 * Rehearsal fix 7 (19 Nov live run): "cancel my request" when the newest one was still waiting for pay-back details. It was never made
 * and no link went out, so nothing "no longer works": say what is true.
 */
export function requestNotMade(minor: number, currency: PayRequest['currency'], label?: string): string {
  return `Okay, I won't make your ${amountOf(minor, currency)} request${forWhat(label)}. It was still waiting for your pay-back details, so no link was sent.`;
}

export const NO_REQUEST_TO_CANCEL = 'You have no open requests to cancel.';
/** Small nits (19 Nov 2026): "cancel my request" when every open request is marked as paid. Nothing is cancelled. */
export function requestsAllPaid(only?: Pick<PayRequest, 'amountMinor' | 'currency' | 'label'>): string {
  return only
    ? `Your ${amountOf(only.amountMinor, only.currency)} request${forWhat(only.label)} is marked as paid, so I haven't cancelled it.`
    : "Your requests are all marked as paid, so I haven't cancelled any.";
}
export const requestNoAmountLine = (): string => `How much should the request be for? Say something like "request ${exampleAmount(2_000, 'lunch')} for tickets".`;
// R8-5: kept for callers not yet moved to the function above; it is the pound form only (a naira user must get the function's).
export const REQUEST_NO_AMOUNT = withCurrency('GBP', requestNoAmountLine);
export const REQUEST_TOO_BIG = (max: string) => `I can make requests up to ${max}. Say a smaller amount.`;
export const REQUEST_NOT_HERE = "I can't make pay requests for Canadian or US banks yet.";
export const REQUEST_FOREIGN = "Requests are in your account's own currency. Say the amount again in it.";

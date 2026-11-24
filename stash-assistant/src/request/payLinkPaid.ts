// "Pay with Stash" (owner request, 24 Nov 2026): a payment set up from a pay page's message (brain/payLinkTurn.ts) that the bank has sent
// (or accepted) marks the payer paid on that page, exactly as their own "I've paid" tap would, and tells the person who asked. Called from
// brain/sendMoneyTurn.ts when the payment's status check settles; nothing here moves money.
//
//   a request            -> claimed (claimRequest), "Husam paid your £5 request for football with Stash. …"
//   a group / roster link -> the name added (addPayer), "Husam paid £5 for football with Stash. That's 2 of 17. …"
//   a split              -> that person claimed (markClaimed, then the split's own hook), "Husam paid £5 for dinner with Stash. …"
//
// The line goes the way every unprompted line to the asker goes (server/requestRoutes.ts tell): a quiet number gets the hidden form, a
// person in private mode gets it held. The thread keeps it without the payer's name (SendOptions.threadMask).
// FAIL-SAFE: a page that has ended, a stopped asker, or the payer's own page marks nothing and tells no one (null).
import type { Deps, PayLinkTarget, Pence, UserState } from '../types';
import { findRequestByToken, addPayer, claimRequest, cleanPayerName, rosterName } from './token';
import { findSplitByToken, markClaimed, personByRef } from '../split/token';
import { firstName, pageAmount } from '../split/page';
import { splitClaimedHook } from '../brain/splitPaid';
import { displayName } from '../copy/format';
import { isDormant } from '../lock/dormant';
import { hiddenFormText } from '../lock/hiddenForm';
import { privateProactive } from '../lock/privateMode';
import { deliveryNotSent } from '../transport/templates';

/**
 * The payment reference a "Pay with Stash" payment carries: the page's own reference ('STASH-7VD3') as letters and digits only
 * ('STASH7VD3'), since Plaid takes 6 to 18 of them and nothing else.
 */
export function payLinkRef(pageRef: string): string {
  const plain = String(pageRef).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return (plain.startsWith('STASH') ? plain : `STASH${plain}`).slice(0, 18);
}

const forWhat = (label?: string) => (label?.trim() ? ` for ${label.trim()}` : '');

async function tell(deps: Deps, state: UserState, text: string, kept: string): Promise<void> {
  const userId = state.profile.userId;
  const at = deps.clock.now();
  if (isDormant(state, at)) { await deps.send(userId, 'reply', hiddenFormText('reply')); return; }
  const hidden = privateProactive(state, at, 'reply', { locked: text });
  if (!hidden) { await deps.send(userId, 'reply', text, kept !== text ? { threadMask: { full: text, kept } } : undefined); return; }
  const m = await deps.send(userId, 'reply', hidden.text);
  if (deliveryNotSent(m) || deps.store.get(userId) !== state) return;
  hidden.hold();
  deps.store.put(state);
}

/** Marks the page paid and tells the asker. Their first name when the page shows the payer as paid (now or already), else null. */
export async function payLinkPaid(deps: Deps, payer: UserState, target: PayLinkTarget, amountMinor: Pence): Promise<string | null> {
  const now = deps.clock.now();
  if (target.kind === 'split') {
    const found = findSplitByToken(deps.store, target.token, now);
    if (!found || found.state.profile.stopped || found.state.profile.userId === payer.profile.userId) return null;
    const person = personByRef(found.split, target.ref);
    if (!person) return null;
    const done = markClaimed(found.state, found.split.id, person.ref, now);
    const asker = firstName(found.state.profile.name);
    if (done.outcome === 'not_found') return null;
    if (done.outcome === 'unchanged') return person.status === 'cancelled' ? null : asker;
    deps.store.put(found.state);
    if (done.split && done.person) splitClaimedHook(deps)(found.state, done.split, done.person);
    const line = (who: string) => `${who} paid ${pageAmount(amountMinor, found.split.currency)}${forWhat(found.split.label)} with Stash. ` +
      `It should reach your bank with the reference ${payLinkRef(person.ref)}.`;
    await tell(deps, found.state, line(displayName(person.name)), line('Someone'));
    return asker;
  }
  const found = findRequestByToken(deps.store, target.token, now);
  if (!found || found.state.profile.stopped || found.state.profile.userId === payer.profile.userId) return null;
  const { state, request } = found;
  const asker = firstName(state.profile.name);
  const amount = pageAmount(request.amountMinor, request.currency);
  const ref = payLinkRef(request.ref);
  if (request.group) {
    const name = (target.name && (rosterName(request, target.name) ?? cleanPayerName(target.name))) || cleanPayerName(firstName(payer.profile.name));
    if (!name) return null;
    const added = addPayer(request, name, now);
    if (added === 'duplicate') return asker;
    if (added === 'full') return null;
    deps.store.put(state);
    const count = (request.payers ?? []).length;
    const sofar = request.roster?.length ? ` That's ${count} of ${request.roster.length}.` : request.expected ? ` That's ${count} of ${request.expected}.` : ` That's ${count} so far.`;
    const line = (who: string) => `${who} paid ${amount}${forWhat(request.label)} with Stash.${sofar} It should reach your bank with the reference ${ref}.`;
    await tell(deps, state, line(displayName(name)), line('Someone'));
    return asker;
  }
  if (claimRequest(request, now) !== 'claimed') return request.status === 'claimed' || request.status === 'paid' ? asker : null;
  deps.store.put(state);
  const who = request.fromName ? displayName(request.fromName) : displayName(firstName(payer.profile.name));
  const line = (w: string) => `${w} paid your ${amount} request${forWhat(request.label)} with Stash. It should reach your bank with the reference ${ref}.`;
  await tell(deps, state, line(who), line('Someone'));
  return asker;
}

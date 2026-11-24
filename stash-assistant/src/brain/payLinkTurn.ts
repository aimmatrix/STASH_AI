// "Pay with Stash" (owner request, 24 Nov 2026; PAY_WITH_STASH_ENABLED=1 with SEND_MONEY_ENABLED=1, features.ts payWithStashOn).
//
//   "Pay Ibrahim £5 for football\nhttps://stashai.co.uk/r/<token>?who=3"   (the ready message from a pay page, request/payWith.ts)
//        -> "Send £5 to Ibrahim Khan (account ending 7729) for football? Reply YES and I'll send you a link to approve it in your bank."
//        -> YES -> the approval link (brain/sendMoneyTurn.ts, exactly as any send) -> once the bank sends it, the page marks them paid and
//           the person who asked is told (request/payLinkPaid.ts)
//
// SAFETY: only the link is read. The amount, the name on the account, the sort code and the account number come from the page's own
// record, so editing the words of the message changes nothing. The usual send rules all apply (limits, new-payee cap, lookalike names,
// a bare YES, approval in their own bank). A page that has ended, is already paid, is the person's own, or is not UK bank details in
// pounds sets nothing up and says so in one line.
// THE DETAILS IN THE MESSAGE (owner, 24 Nov 2026): the ready message also carries the name on the account, the sort code and the account
// number. They are read ONLY when there is no live page to read: no link (a chat app dropped it), a link that is not a Stash page, or a
// page that has ended. Then they are the payer's own instruction, read back as any typed details are ("That's the name you gave me"),
// with nothing marked paid. A page that is the person's own or already paid still sets nothing up, whatever the words say.
// AS IT ARRIVES (owner, 24 Nov 2026: "optimise the way it receives this type of request"):
//   - any words with someone else's pay link ("can you sort this <link>", the asker's own "£5 each, pay here: <link>" forwarded) read as
//     paying it; the same words with the sender's own link, or a link to no live page, are left to the rest of the router;
//   - a payment for the same page already waiting for its approval is never set up twice ("You've already got a payment set up…");
//   - the details part of a message that came in two pieces (a chat app split the link off), arriving just after the page's read-back
//     for the same amount, is taken as part of it: nothing more is said, the read-back from the page stands.
// PRIVACY: none of it reaches a model: this runs by rules before parseRules and the model. The read-back's privacy is sendMoneyTurn's.
import type { UserState } from '../types';
import { groupRequestsOn, payWithStashOn } from '../features';
import { readPayWith, type PayWithTyped } from '../request/payWith';
import { payLinkRef } from '../request/payLinkPaid';
import { findRequestByToken, rosterName, samePayer } from '../request/token';
import { buildRequestView } from '../request/page';
import { buildSplitView, capital, firstName } from '../split/page';
import { findSplitByToken, leftToPay, personByRef } from '../split/token';
import type { PayLinkTarget } from '../types';
import { pendingFor, startLinkedSend, waitingSend, type SendMoneyCtx } from './sendMoneyTurn';
import * as copy from '../copy/payLink';

/** True when the message was a "Pay with Stash" message (answered here, whatever came of it). */
export async function payLinkTurn(state: UserState, raw: string, c: SendMoneyCtx): Promise<boolean> {
  if (!payWithStashOn() || !raw) return false;
  const strict = readPayWith(raw);
  const link = strict ?? readPayWith(raw, { loose: true });
  if (!link) return false;
  // Loose words: only someone else's live page is paid from them; anything else is not a pay message.
  if (!strict && !livePageOfAnother(link, c)) return false;
  if (c.linking || (state.onboarding && state.onboarding.step !== 'done')) { await c.say('reply', copy.PAY_LINK_LINKING); return true; }
  const shown = raw.trim().split('\n')[0].trim().slice(0, 120);
  const waiting = { text: raw.trim(), shown };
  // The page is gone (or there was none): the details written in the message, when it carried them whole.
  const ended = async (): Promise<boolean> => {
    if (!link.typed) { await c.say('reply', copy.PAY_LINK_DEAD); return true; }
    await c.say('reply', copy.PAY_LINK_ENDED_TYPED);
    return typedSend(state, link.typed, waiting, c);
  };
  if (link.kind === 'typed') {
    // The details half of a message split in two, just after its page's read-back: part of it, nothing more to say.
    const w = waitingSend(state, c);
    if (w?.payFor && w.amountMinor === link.typed.amountMinor && c.now.getTime() - w.at >= 0 && c.now.getTime() - w.at <= SPLIT_PIECE_MS) return true;
    return typedSend(state, link.typed, waiting, c);
  }
  const already = async (payFor: PayLinkTarget): Promise<boolean> => {
    if (!pendingFor(state, payFor, c.now)) return false;
    await c.say('reply', copy.PAY_LINK_PENDING);
    return true;
  };

  if (link.kind === 'split') {
    const found = findSplitByToken(c.deps.store, link.token, c.now);
    const person = found ? personByRef(found.split, link.ref) : undefined;
    if (!found || found.state.profile.stopped || !person || person.status === 'cancelled') return ended();
    if (found.state.profile.userId === c.userId) { await c.say('reply', copy.PAY_LINK_OWN); return true; }
    if (person.status !== 'open' || leftToPay(person) <= 0) { await c.say('reply', copy.PAY_LINK_ALREADY); return true; }
    const view = buildSplitView(found.state, found.split, c.now);
    const asker = capital(view.asker);
    if (view.payee?.kind !== 'gb_bank' || found.split.currency !== 'GBP') { await c.say('reply', copy.payLinkNotHere(asker)); return true; }
    if (await already({ kind: 'split', token: found.split.token, ref: person.ref })) return true;
    return startLinkedSend(state, {
      name: asker, holderName: view.payee.accountName, sortCode: digits(view.payee.sortCode), accountNumber: digits(view.payee.accountNumber),
      amountMinor: leftToPay(person), ...(view.label ? { reason: view.label } : {}),
      payFor: { kind: 'split', token: found.split.token, ref: person.ref }, payRef: payLinkRef(person.ref), waiting,
    }, c);
  }

  const found = findRequestByToken(c.deps.store, link.token, c.now);
  if (!found || found.state.profile.stopped || (found.request.group && !groupRequestsOn())) return ended();
  if (found.state.profile.userId === c.userId) { await c.say('reply', copy.PAY_LINK_OWN); return true; }
  const { request } = found;
  if (!request.group && request.status !== 'open') { await c.say('reply', copy.PAY_LINK_ALREADY); return true; }
  const view = buildRequestView(found.state, request, c.now);
  const asker = capital(view.asker);
  if (view.payee?.kind !== 'gb_bank' || view.currency !== 'GBP') { await c.say('reply', copy.payLinkNotHere(asker)); return true; }
  // A group link: the name the page lists them under (the roster name they tapped, else their own first name).
  let name: string | undefined;
  if (request.group) {
    const picked = link.who ? request.roster?.[link.who - 1] : undefined;
    const own = firstName(state.profile.name);
    name = picked ?? (request.roster?.length ? rosterName(request, own) : undefined) ?? (own === 'your friend' ? undefined : own);
    if (name && (request.payers ?? []).some((p) => samePayer(p.name, name!))) { await c.say('reply', copy.payLinkNamePaid(name)); return true; }
  }
  if (await already({ kind: 'request', token: request.token, ...(name ? { name } : {}) })) return true;
  return startLinkedSend(state, {
    name: asker, holderName: view.payee.accountName, sortCode: digits(view.payee.sortCode), accountNumber: digits(view.payee.accountNumber),
    amountMinor: view.amountMinor, ...(view.label ? { reason: view.label } : {}),
    payFor: { kind: 'request', token: request.token, ...(name ? { name } : {}) }, payRef: payLinkRef(request.ref), waiting,
  }, c);
}

const digits = (s: string): string => String(s).replace(/\D/g, '');

/** How soon after a page's read-back the details half of the same message is taken as part of it (two pieces arrive within seconds). */
export const SPLIT_PIECE_MS = 2 * 60_000;

/** A live pay page that is not the sender's own (what loose words may pay). */
function livePageOfAnother(link: NonNullable<ReturnType<typeof readPayWith>>, c: SendMoneyCtx): boolean {
  if (link.kind === 'split') {
    const found = findSplitByToken(c.deps.store, link.token, c.now);
    return !!found && !found.state.profile.stopped && found.state.profile.userId !== c.userId && !!personByRef(found.split, link.ref);
  }
  if (link.kind !== 'request') return false;
  const found = findRequestByToken(c.deps.store, link.token, c.now);
  return !!found && !found.state.profile.stopped && found.state.profile.userId !== c.userId;
}

/** A send from the details written in the message: no page to mark, the usual read-back for typed details. */
function typedSend(state: UserState, t: PayWithTyped, waiting: { text: string; shown: string }, c: SendMoneyCtx): Promise<boolean> {
  return startLinkedSend(state, {
    name: capital(t.name), holderName: t.holderName, sortCode: t.sortCode, accountNumber: t.accountNumber, amountMinor: t.amountMinor,
    ...(t.label ? { reason: t.label } : {}), waiting,
  }, c);
}

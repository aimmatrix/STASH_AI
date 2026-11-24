// "Pay with Stash" (owner request, 24 Nov 2026; PAY_WITH_STASH_ENABLED=1 with SEND_MONEY_ENABLED=1, features.ts payWithStashOn).
//
// A pay page (a request /r/<token>, one name on a group link /r/<token>?who=<n>, or one person of a split /s/<token>/<ref>) ends with a
// card: a message ready to send to Stash, and one button per chat app that opens it with the message already typed. The payer only taps
// send. Stash reads the page link in it (brain/payLinkTurn.ts), loads the amount and the bank details from the page's OWN record, reads the
// payment back and waits for YES; the payer approves it in their bank (brain/sendMoneyTurn.ts). Nothing is copied by hand.
//
// SAFETY: the words of the message decide nothing. Only the link is read, and only a live page that Stash itself serves is ever paid:
// someone who edits "£5" to "£500", or the name, changes nothing. A page whose details are not confirmed bank details in pounds (a pay
// link, naira, no details) gets no card.
// PRIVACY: the message holds only what the page already shows (the asker's first name, the amount, what for) and the page's own link.
// Pure functions, no I/O.
import type { CurrencyCode, Pence } from '../types';
import { loopConfig, imessageStartHref } from '../transport/loopmessage';
import { twilioConfig } from '../transport/twilio';
import { payWithStashOn } from '../features';
import { pageAmount } from '../split/page';
import { SPLIT_TOKEN_RE } from '../split/token';

type Env = Record<string, string | undefined>;

/** Where the ready message can be sent from the page: one link per chat app that is set up (none: no card). */
export interface PayWithCard {
  /** The ready message (also what "Copy message" copies). */
  text: string;
  imessage?: string;
  whatsapp?: string;
}

/** The page link a "Pay with Stash" message carries. */
export type PayWithLink =
  | { kind: 'request'; token: string; who?: number }
  | { kind: 'split'; token: string; ref: string };

/** The message: "Pay Ibrahim £5 for football" and the page link on its own line (what Stash reads). */
export function payWithText(o: { asker: string; amountMinor: Pence; currency: CurrencyCode; label?: string; link: string }): string {
  const label = String(o.label ?? '').replace(/\s+/g, ' ').trim();
  return `Pay ${o.asker} ${pageAmount(o.amountMinor, o.currency)}${label ? ` for ${label}` : ''}\n${o.link}`;
}

/**
 * The card for one page, or null: the switch off, no chat app set up, or a page Stash cannot pay from the chat (only confirmed UK bank
 * details, in pounds, with an amount: Plaid Payment Initiation is UK only).
 */
export function payWithCard(env: Env, o: { asker: string; amountMinor: Pence; currency: CurrencyCode; label?: string; link: string; payee: { kind: string } | null }): PayWithCard | null {
  if (!payWithStashOn(env)) return null;
  if (o.currency !== 'GBP' || o.payee?.kind !== 'gb_bank' || !(o.amountMinor > 0)) return null;
  const text = payWithText(o);
  const loop = loopConfig(env);
  const wa = twilioConfig(env);
  const card: PayWithCard = { text };
  if (loop?.handle) card.imessage = imessageStartHref(loop.handle, text);
  if (wa) card.whatsapp = `https://wa.me/${wa.from.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
  return card.imessage || card.whatsapp ? card : null;
}

const REQUEST_LINK = /\/r\/([A-Za-z0-9_-]{22})(?:\/?\?(?:[^\s#]*&)?who=([1-9]\d{0,2}))?(?![A-Za-z0-9_-])/;
const SPLIT_LINK = /\/s\/([A-Za-z0-9_-]{22})\/([A-Za-z0-9-]{1,16})(?![A-Za-z0-9_-])/;
/** Words that may come with the link: "Pay Ibrahim £5 for football", "pay this", "can you pay this for me". */
const LEAD = /^\s*(?:(?:hi|hey|hello|ok|okay)\s*(?:stash)?[,!.]?\s*)?(?:please\s+|can you\s+|could you\s+)?pay\b/i;

/**
 * The page link in a "Pay with Stash" message, or null. FAIL-SAFE: only a message that starts with "pay" (the ready message does) or is
 * the link alone, and holds exactly one Stash page link. Anything else (a link pasted while talking about it, two links) is not read here.
 */
export function readPayWith(raw: string): PayWithLink | null {
  const text = String(raw ?? '').trim();
  if (!text || text.length > 600) return null;
  const links = text.match(/https?:\/\/\S+|(?:^|\s)[\w.-]+\.[a-z]{2,}\/[rs]\/\S+/gi) ?? [];
  if (links.length !== 1) return null;
  const rest = text.replace(links[0], ' ').trim();
  if (rest && !LEAD.test(rest)) return null;
  const url = links[0].trim();
  const s = SPLIT_LINK.exec(url);
  if (s && SPLIT_TOKEN_RE.test(s[1])) return { kind: 'split', token: s[1], ref: s[2] };
  const r = REQUEST_LINK.exec(url);
  if (r && SPLIT_TOKEN_RE.test(r[1])) return { kind: 'request', token: r[1], ...(r[2] ? { who: Number(r[2]) } : {}) };
  return null;
}

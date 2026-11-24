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
// THE DETAILS TOO (owner, 24 Nov 2026): the message also carries the name on the account, the sort code and the account number, so the
// payment can still be set up when the link cannot be read (it has ended, a chat app dropped it, it was cut off when copied). The link,
// when it reads, always wins: the details in the words are used ONLY when there is no live page to read, and then they are the payer's
// own typed instruction (read back with "That's the name you gave me", a bare YES, approval in their bank, every send rule).
// PRIVACY: the message holds only what the page already shows (the asker's first name, the amount, what for, the bank details the page
// lists for a manual transfer) and the page's own link. It goes from the payer's phone to Stash only. Pure functions, no I/O.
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

/** The bank details written in a "Pay with Stash" message (used only when its link cannot be read). */
export interface PayWithTyped {
  /** The asker's first name ("Ibrahim"). */
  name: string;
  holderName: string;
  /** Digits only. */
  sortCode: string;
  /** Digits only. */
  accountNumber: string;
  amountMinor: Pence;
  label?: string;
}

/** What a "Pay with Stash" message holds: the page link (the record decides), and the details written in it (a fallback only). */
export type PayWithLink =
  | { kind: 'request'; token: string; who?: number; typed?: PayWithTyped }
  | { kind: 'split'; token: string; ref: string; typed?: PayWithTyped }
  | { kind: 'typed'; typed: PayWithTyped };

type BankShown = { kind: string; accountName?: string; sortCode?: string; accountNumber?: string };

const oneLine = (s: unknown): string => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * The message: "Pay Ibrahim £5 for football", the page link (what Stash reads first), then the name on the account, the sort code and the
 * account number when the page shows UK bank details.
 *
 * WHY THE LINK IS ON THE SECOND LINE (24 Nov 2026): iMessage sends a link that ends (or starts) a message as its own bubble with a preview,
 * which reaches Stash as a second message; a link in the middle stays in the one message, as plain text. WhatsApp keeps it whole either way.
 */
export function payWithText(o: { asker: string; amountMinor: Pence; currency: CurrencyCode; label?: string; link: string; payee?: BankShown | null }): string {
  const label = oneLine(o.label);
  const head = `Pay ${oneLine(o.asker)} ${pageAmount(o.amountMinor, o.currency)}${label ? ` for ${label}` : ''}`;
  const p = o.payee;
  const sort = String(p?.sortCode ?? '').replace(/\D/g, '');
  const acct = String(p?.accountNumber ?? '').replace(/\D/g, '');
  const bank = p?.kind === 'gb_bank' && oneLine(p.accountName) && sort.length === 6 && acct.length === 8
    ? `\nName: ${oneLine(p.accountName)}\nSort code: ${sort.slice(0, 2)}-${sort.slice(2, 4)}-${sort.slice(4)}\nAccount: ${acct}`
    : '';
  return `${head}\n${o.link}${bank}`;
}

/**
 * The card for one page, or null: the switch off, no chat app set up, or a page Stash cannot pay from the chat (only confirmed UK bank
 * details, in pounds, with an amount: Plaid Payment Initiation is UK only).
 */
export function payWithCard(env: Env, o: { asker: string; amountMinor: Pence; currency: CurrencyCode; label?: string; link: string; payee: BankShown | null }): PayWithCard | null {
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
/** The ready message's own lines, exactly as payWithText writes them (a chat app may add spaces or drop the colons). */
const HEAD = /^pay\s+(\p{L}[\p{L}' -]{0,40}?)\s+£\s?(\d{1,5}(?:\.\d{2})?)(?:\s+for\s+(.{1,80}))?$/iu;
const NAME_LINE = /^name:?\s+(\p{L}[\p{L}' .-]{1,60})$/iu;
const SORT_LINE = /^sort\s*code:?\s*(\d{2})[-–—\s]?(\d{2})[-–—\s]?(\d{2})$/i;
const ACCT_LINE = /^(?:account|acc|a\/c)(?:\s*(?:number|no\.?))?:?\s*(\d{8})$/i;

/** The details written in the ready message: the "Pay …" line first, then the three detail lines in any order, all whole, or null. */
function readTyped(lines: string[]): PayWithTyped | null {
  if (lines.length !== 4) return null;
  const [h, ...rest] = lines.map(oneLine);
  const head = HEAD.exec(h);
  const one = (re: RegExp) => { const hits = rest.map((l) => re.exec(l)).filter((m): m is RegExpExecArray => !!m); return hits.length === 1 ? hits[0] : null; };
  const name = one(NAME_LINE);
  const sort = one(SORT_LINE);
  const acct = one(ACCT_LINE);
  if (!head || !name || !sort || !acct) return null;
  const amountMinor = Math.round(Number(head[2]) * 100);
  if (!(amountMinor > 0)) return null;
  const label = oneLine(head[3]);
  return { name: oneLine(head[1]), holderName: oneLine(name[1]), sortCode: `${sort[1]}${sort[2]}${sort[3]}`, accountNumber: acct[1], amountMinor, ...(label ? { label } : {}) };
}

/**
 * What a "Pay with Stash" message holds, or null. FAIL-SAFE: only a message that starts with "pay" (the ready message does) or is the
 * link alone (or, `loose`, any words with one link), with at most one link. With a Stash page link: that page (and the written details, kept aside as a fallback). With no
 * link, or one that is not a Stash page: only the ready message's four lines, whole ({ kind: 'typed' }). Anything else (a link pasted
 * while talking about it, two links, part of the details) is not read here.
 */
export function readPayWith(raw: string, o: { loose?: boolean } = {}): PayWithLink | null {
  const text = String(raw ?? '').trim();
  if (!text || text.length > 600) return null;
  const links = text.match(/https?:\/\/\S+|(?:^|\s)[\w.-]+\.[a-z]{2,}\/[rs]\/\S+/gi) ?? [];
  if (links.length > 1) return null;
  const rest = links[0] ? text.replace(links[0], ' ').trim() : text;
  // loose (brain/payLinkTurn.ts, for a page that is not the sender's own): any words with the one link ("can you sort this", a forwarded
  // "£5 each for football, pay here: <link>"). Never without a link.
  if (rest && !LEAD.test(rest) && !(o.loose && links[0])) return null;
  const typed = rest ? readTyped(rest.split('\n').map((l) => l.trim()).filter(Boolean)) : null;
  const extra = typed ? { typed } : {};
  const url = links[0]?.trim() ?? '';
  const s = url ? SPLIT_LINK.exec(url) : null;
  if (s && SPLIT_TOKEN_RE.test(s[1])) return { kind: 'split', token: s[1], ref: s[2], ...extra };
  const r = url ? REQUEST_LINK.exec(url) : null;
  if (r && SPLIT_TOKEN_RE.test(r[1])) return { kind: 'request', token: r[1], ...(r[2] ? { who: Number(r[2]) } : {}), ...extra };
  return typed ? { kind: 'typed', typed } : null;
}

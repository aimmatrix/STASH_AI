// Pay requests and the pay profile in the chat (owner request, 19 Nov 2026). REQUESTS_ENABLED=1 with SPLIT_ENABLED=1 only: with either
// unset `requestTurn` returns false before reading anything and the router behaves exactly as before.
//
//   "can you create me a request for £20"     -> "Here's your £20 request: <link>  Send it to whoever is paying…"
//   "request £20 from Jay for tickets"        -> the same, "for tickets", "Send it to Jay"
//   "pull up my payment profile" / "my QR"    -> "Here's your pay QR code: <link>  Show it to whoever's paying you…"
//   "show my bank details"                    -> the same (the page shows them, ready to copy, with the QR code)
//   "my requests"                             -> the open ones, with their links
//   "cancel my request"                       -> the newest open one not marked as paid ends; its link shows the dead page
// No pay-back details confirmed yet: the request (or QR) is kept waiting and the details question is asked in the same message
// (payeeTurn.ts openPayeeAsk); once the details are saved, payeeTurn.ts sends the links that waited (takeWaiting).
//
// Rules only: nothing here goes to a model. The amount is read by money.ts (one amount, read whole, in the account's own currency; else
// one line and nothing made). The links carry 128-bit tokens; the pages behind them show only the first name, the amount, what for and
// the CONFIRMED details (request/page.ts). Rule C: Stash never moves or holds money.
// Group links (owner request, 23 Nov 2026; GROUP_REQUEST_ENABLED=1 only): "request £5 each for football" and its tally, take-off, "again"
// and named cancel are read first, by groupRequestTurn.ts; unset, it returns false before reading anything.
import type { CurrencyCode, Deps, OutboundKind, Pence, SendOptions, UserState } from '../types';
import { requestsOn } from '../features';
import { hasUnclearMoney, foreignMoney, moneyMentions, parseMoney } from '../money';
import { logAskReply } from './plainWords';
import type { PayRequest } from '../types';
import { normaliseText } from './rules';
import { currencyOf, openPayeeAsk, payeeCountry, payeeUsable } from './payeeTurn';
import {
  createRequest, ensureProfile, openRequests, profileQrLinkFor, requestLinkFor, requestLive,
} from '../request/token';
import { pageAmount } from '../split/page';
import * as copy from '../copy/request';
import * as groupCopy from '../copy/groupRequest';
import { groupJustMadeFix, groupRequestTurn, groupShared } from './groupRequestTurn';

export type RequestAsk =
  | { kind: 'create'; amountMinor?: Pence; problem?: 'unclear' | 'foreign' | 'two'; label?: string; fromName?: string }
  | { kind: 'profile' }
  | { kind: 'list' }
  | { kind: 'cancel' };

/** Words before the ask that change nothing ("hey stash can you…", "I'd like to…"). */
export const REQUEST_LEAD = /^(?:(?:hey|hi|hiya|hello|yo|ok|okay|so|right|stash|please|pls|just|quickly|quick)\s+|(?:can|could|would|will) (?:you|u)\s+|(?:i want|i'?d like|id like|i need|i wanna|want|need|help me|let me|i'?m going|im going)(?: to)?\s+|(?:let'?s|lets)\s+)+/;
/** Words after the ask that change nothing. */
export const REQUEST_TAIL = /(?:\s+(?:please|pls|plz|thanks|thank you|ta|for me|now|real quick|quickly|asap))+$/;

/** Words that are never the payer's name after "from" ("from my account", "from work"). */
const NOT_A_NAME = new Set(['me', 'my', 'you', 'your', 'him', 'her', 'them', 'us', 'it', 'the', 'a', 'an', 'someone', 'somebody', 'anyone',
  'anybody', 'people', 'everyone', 'friends', 'friend', 'work', 'home', 'today', 'tomorrow', 'tonight', 'now', 'last', 'this', 'that']);

const PROFILE = new RegExp(
  '^(?:(?:pull|bring|call|bring me|pull me) up|show(?: me)?|send(?: me)?|give(?: me)?|share|get(?: me)?|open|display|generate|make(?: me)?|create(?: me)?|where(?: is|\'?s))?\\s*' +
  '(?:my|me my|a|me a)\\s+' +
  '(?:pay(?:ment)?(?: profile| qr(?: code)?| card| page| code)|qr(?: code)?|(?:bank|banking|account|payment|pay)(?: account)? details|bank info)' +
  '(?:\\s+(?:qr(?: code)?|page|profile|card))?$',
);
const PROFILE_BARE = /^(?:pay(?:ment)? (?:profile|qr(?: code)?)|qr code|my qr)$/;
const LIST = /^(?:(?:show|list|see|view|check)(?: me)?\s+)?(?:my|all my|the|all the)\s+(?:open\s+|payment\s+|pay\s+|money\s+)?requests$|^(?:what|which) requests (?:do i have|are) (?:open|out)$/;
const CANCEL = /^(?:cancel|delete|remove|close|stop|scrap|bin)\s+(?:my|the|that)\s+(?:last\s+|latest\s+|newest\s+|new\s+)?(?:payment\s+|pay\s+|money\s+)?request$/;
/** "request £20 …" (the verb): needs an amount, else it is not read here ("request a callback"). */
const VERB = /^request\s+(?!for\b)(.+)$/;
/** "create me a request for £20", "make a payment link for 20", "send a request to Jay for £20" (the noun): asks for the amount if none. */
const NOUN = /^(create|make|send|set up|setup|generate|give|get|do|draft|build|start|raise|open)(?:\s+(?:me|us))?\s+(?:a|an|the|another|one)?\s*(?:new\s+)?((?:payment|pay|money)\s+(?:request|link)|request(?:\s+link)?)(?:\s+(.*))?$/;

/** Reads a message as a request ask, by rules alone, or null. Pure. */
export function parseRequestAsk(raw: string, currency: CurrencyCode): RequestAsk | null {
  let t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  for (let i = 0; i < 3; i++) t = t.replace(REQUEST_LEAD, '').replace(REQUEST_TAIL, '').trim();
  if (!t) return null;
  if (PROFILE.test(t) || PROFILE_BARE.test(t)) return { kind: 'profile' };
  if (LIST.test(t)) return { kind: 'list' };
  if (CANCEL.test(t)) return { kind: 'cancel' };
  const verb = t.match(VERB);
  const noun = verb ? null : t.match(NOUN);
  if (!verb && !noun) return null;
  let rest = (verb ? verb[1] : noun?.[3] ?? '').trim();
  // The original text of the rest, for the money reader (it reads signs and words like "quid" itself; normaliseText keeps them).
  let scanned = moneyMentions(rest);
  // Terra stress test (20 Nov 2026, T3#19): "request 15 from sarah for the cinema" names its amount with no sign; a bare figure first
  // (or straight after "for") is that amount, in the account's own currency. Nothing else is read as one ("request a callback").
  if (scanned.length === 0) {
    const bare = /^(?:(?:for|of)\s+)?(\d{1,5}(?:\.\d{1,2})?)(?=\s|$)/.exec(rest);
    if (bare) {
      const start = bare[0].length - bare[1].length;
      scanned = [{ pence: Math.round(Number(bare[1]) * 100), currency, index: start, end: bare[0].length }] as typeof scanned;
    }
  }
  if (verb && scanned.length === 0) return null;
  if (hasUnclearMoney(rest)) return { kind: 'create', problem: 'unclear' };
  if (scanned.length > 1) return { kind: 'create', problem: 'two' };
  if (foreignMoney(rest, currency)) return { kind: 'create', problem: 'foreign' };
  let amountMinor: Pence | undefined;
  if (scanned.length === 1) {
    const m = scanned[0];
    amountMinor = m.pence;
    rest = `${rest.slice(0, m.index).replace(/\b(?:for|of)\s*$/, '')} ${rest.slice(m.end)}`.replace(/\s+/g, ' ').trim();
  }
  // Who it is from: "from Jay", "off Jay"; with "send a request to Jay", "to Jay".
  let fromName: string | undefined;
  const sendTo = noun && noun[1] === 'send' ? rest.match(/^to\s+([\p{L}][\p{L}'’-]{0,23})\b/u) : null;
  const from = sendTo ?? rest.match(/\b(?:from|off)\s+([\p{L}][\p{L}'’-]{0,23})\b/u);
  if (from && !NOT_A_NAME.has(from[1])) {
    fromName = from[1];
    rest = rest.replace(from[0], ' ').replace(/\s+/g, ' ').trim();
  }
  // What it is for: "for tickets". Never a pronoun or an amount.
  let label: string | undefined;
  const lab = rest.match(/\bfor\s+(.+)$/);
  if (lab) {
    const words = lab[1].replace(/\b(?:and|then)\s+(?:send|share|text|give)\b.*$/, '').trim();
    if (words && !/^(?:me|you|him|her|them|us|it|that|this)$/.test(words) && !/\d/.test(words) && words.length <= 40) label = words;
  }
  return { kind: 'create', ...(amountMinor ? { amountMinor } : {}), ...(label ? { label } : {}), ...(fromName ? { fromName } : {}) };
}

/** The most one request may be, in minor units, by currency (a typo like "request £20000" gets one line, nothing made). */
export function requestMax(currency: CurrencyCode): Pence {
  return (currency === 'NGN' ? 10_000_000 : 10_000) * 100;
}

export interface RequestTurnCtx {
  deps: Deps;
  now: Date;
  /** Signing up (brain/linking.ts isLinking): nothing is made then. */
  linking: boolean;
  /** Says a line whose link leads to the person's bank details (router.ts sayLocked 'payee_details': private mode keeps it behind Face ID). */
  sayDetails: (kind: OutboundKind, text: string) => Promise<void>;
  /** `o.threadMask`: words the person gets that the thread keeps masked (a group link's payer names). */
  say: (kind: OutboundKind, text: string, o?: Pick<SendOptions, 'threadMask'>) => Promise<void>;
  /** This text answered a group link question already asked once (brain/groupLoose.ts): it is not asked a third time. */
  groupAsked?: boolean;
}

const base = (deps: Deps) => deps.baseUrl ?? '';

/** Returns true when the message was a request or pay-profile ask and has been answered. See the top of the file. */
export async function requestTurn(state: UserState, raw: string, c: RequestTurnCtx): Promise<boolean> {
  if (!requestsOn() || !raw || state.profile.paused || c.linking) return false;
  const currency = currencyOf(state);
  if (await groupRequestTurn(state, raw, currency, c)) return true;
  // Live test (1 Dec 2026): "request £20 from jay" then "make it £30" got "I haven't logged anything lately". A new figure said straight
  // after a request or group link is made changes that link's amount (the same link: its page reads the amount when opened).
  // A group link however you say it (2 Dec 2026): "there's 14 of us", "it's for football" said straight after change that link too.
  const made = justMade(state, c.now);
  const groupFix = made ? groupJustMadeFix(made, raw, requestLinkFor(base(c.deps), made.token)) : null;
  if (groupFix) { await c.sayDetails('reply', groupFix); return true; }
  const fix = justMadeAmountFix(state, raw, c.now);
  if (fix) {
    const link = requestLinkFor(base(c.deps), fix.request.token);
    // Live test (2 Dec 2026): "£60 split 10 ways is £6 each", then "actually it was £72", made a £72 each link. On a group link that
    // shares out a whole cost, a new figure with no "each" is the new whole cost: shared again by the same head count.
    const r = fix.request;
    if (r.group && r.sharedMinor && r.expected && !/\b(?:each|a head|per head|per person|pp|a man|apiece)\b/i.test(raw)) {
      const said = groupShared(r, link, fix.to, r.expected);
      if (said) { await c.sayDetails('reply', said); return true; }
    }
    if (r.group) delete r.sharedMinor;
    fix.request.amountMinor = fix.to;
    const made = fix.request.group ? groupCopy.groupMade(fix.request, link) : copy.requestMade(fix.request, link);
    await c.sayDetails('reply', `Changed it. ${made}`);
    return true;
  }
  const ask = parseRequestAsk(raw, currency);
  if (!ask) return false;
  if (!payeeCountry(state)) { await c.say('reply', copy.REQUEST_NOT_HERE); return true; }

  if (ask.kind === 'list') {
    const items = openRequests(state, c.now).map((r) => ({
      amountMinor: r.amountMinor, currency: r.currency, ...(r.label ? { label: r.label } : {}), ...(r.fromName ? { fromName: r.fromName } : {}),
      claimed: r.status === 'claimed', link: requestLinkFor(base(c.deps), r.token),
      ...(r.group ? { each: { paid: (r.payers ?? []).length, ...(r.expected ? { expected: r.expected } : {}) } } : {}),
    }));
    await (items.length ? c.sayDetails('reply', copy.requestList(items.slice(0, 10))) : c.say('reply', copy.requestList([])));
    return true;
  }
  if (ask.kind === 'cancel') {
    // (Small nits, 19 Nov 2026: the newest UNPAID one. A request the payer has marked as paid is never cancelled by "cancel my request";
    // with only those left, say so and change nothing.)
    // (Group links, 23 Nov 2026: one people have said they've paid on is kept like a request marked as paid; "cancel the football link"
    // closes it by name. With no group link in the record this reads exactly as before.)
    const live = openRequests(state, c.now);
    const kept = (r: (typeof live)[number]) => r.status !== 'open' || (r.group === true && (r.payers ?? []).length > 0);
    const latest = live.find((r) => !kept(r));
    if (!latest && live.length > 0) {
      const only = live.length === 1 ? live[0] : undefined;
      const text = only?.group ? groupCopy.groupHasPayers(only) : live.some((r) => r.group) ? groupCopy.ALL_PAID_OR_GROUP : copy.requestsAllPaid(only);
      await c.say('reply', text);
      return true;
    }
    if (!latest) { await c.say('reply', copy.NO_REQUEST_TO_CANCEL); return true; }
    const neverMade = latest.waitsForDetails === true; // (rehearsal fix 7: waiting for pay-back details, so never handed out)
    latest.status = 'cancelled';
    latest.closedAt = c.now.toISOString();
    delete latest.waitsForDetails;
    if (latest.group) await c.say('reply', neverMade ? groupCopy.groupNotMade(latest) : groupCopy.groupCancelled(latest, 0));
    else await c.say('reply', neverMade ? copy.requestNotMade(latest.amountMinor, latest.currency, latest.label) : copy.requestCancelled(latest.amountMinor, latest.currency, latest.label));
    return true;
  }
  if (ask.kind === 'profile') {
    const profile = ensureProfile(state, c.now);
    if (!payeeUsable(state)) {
      profile.waitsForDetails = true;
      await c.say('question', copy.profileNeedsDetails(openPayeeAsk(state, c.now)));
      return true;
    }
    delete profile.waitsForDetails;
    await c.sayDetails('reply', copy.profileMade(profileQrLinkFor(base(c.deps), profile.token)));
    return true;
  }
  // create
  if (ask.problem === 'foreign') { await c.say('reply', copy.REQUEST_FOREIGN); return true; }
  if (ask.problem || !ask.amountMinor) { await c.say('question', copy.requestNoAmountLine()); return true; }
  if (ask.amountMinor > requestMax(currency)) { await c.say('reply', copy.REQUEST_TOO_BIG(pageAmount(requestMax(currency), currency))); return true; }
  const request = createRequest(state, {
    amountMinor: ask.amountMinor, currency, now: c.now,
    ...(ask.label ? { label: ask.label } : {}), ...(ask.fromName ? { fromName: ask.fromName } : {}),
  });
  if (!payeeUsable(state)) {
    request.waitsForDetails = true;
    await c.say('question', copy.requestNeedsDetails(request.amountMinor, request.currency, openPayeeAsk(state, c.now)));
    return true;
  }
  await c.sayDetails('reply', copy.requestMade(request, requestLinkFor(base(c.deps), request.token)));
  return true;
}

/**
 * Pay-back details were just saved (payeeTurn.ts save): the requests and the QR code that waited for them, as one line to add to the
 * "Saved." reply, or ''. Each is handed out once (the mark is removed). Only live requests; nothing with the flag off.
 */
export function takeWaiting(state: UserState, deps: Pick<Deps, 'baseUrl'>, now: Date): string {
  if (!requestsOn() || !payeeUsable(state)) return '';
  const items = (state.requests ?? []).filter((r) => r.waitsForDetails && requestLive(r, now)).map((r) => {
    delete r.waitsForDetails;
    return { kind: 'request' as const, amountMinor: r.amountMinor, currency: r.currency, ...(r.label ? { label: r.label } : {}), ...(r.group ? { each: true as const } : {}), link: requestLinkFor(deps.baseUrl ?? '', r.token) };
  });
  for (const r of state.requests ?? []) delete r.waitsForDetails;
  let qr: string | undefined;
  if (state.payProfile?.waitsForDetails && !state.payProfile.endedAt) {
    delete state.payProfile.waitsForDetails;
    qr = profileQrLinkFor(deps.baseUrl ?? '', state.payProfile.token);
  }
  if (!items.length && !qr) return '';
  return copy.readyNow(items, qr);
}

/** The newest request or group link, made in the last REQUEST_FIX_MS, still Stash's last message, with nobody on it; or null. */
export function justMade(state: UserState, now: Date): PayRequest | null {
  const newest = [...(state.requests ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  if (!newest || newest.status !== 'open' || newest.waitsForDetails || (newest.payers ?? []).length > 0) return null;
  const age = now.getTime() - Date.parse(newest.createdAt);
  if (!(age >= 0 && age <= REQUEST_FIX_MS)) return null;
  // (Nothing said since: Stash's last message is the one holding the link.)
  const lastSaid = state.outbox.filter((m) => m.kind !== 'system').at(-1);
  return lastSaid?.text.includes(newest.token) ? newest : null;
}

/** How long after a request is made a bare new figure ("make it £30") is read as its new amount. */
export const REQUEST_FIX_MS = 10 * 60_000;

/**
 * Live test (1 Dec 2026): the newest request or group link, made in the last REQUEST_FIX_MS and Stash's last message, that
 * nobody has claimed or said they paid, and a text that is only a new figure for it ("make it £30", "actually it's £6 each", "it was 25").
 * Null otherwise (the text is read as before).
 */
export function justMadeAmountFix(state: UserState, raw: string, now: Date): { request: PayRequest; to: Pence } | null {
  const newest = justMade(state, now);
  if (!newest) return null;
  const said = raw.replace(/\s+(?:each|a head|per head|per person|pp)\b/gi, '');
  const read = logAskReply(said, newest.label);
  if (read?.kind !== 'amount') return null;
  const to = parseMoney(read.amount);
  if (to === null || to <= 0 || to === newest.amountMinor || to > requestMax(newest.currency)) return null;
  return { request: newest, to };
}

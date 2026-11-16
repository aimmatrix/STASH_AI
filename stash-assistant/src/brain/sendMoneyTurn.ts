// "Send £20 to Jay" from the chat (owner question 1, decided 16 Nov 2026). SEND_MONEY_ENABLED=1 only: with the switch unset
// `sendMoneyTurn` returns false before reading anything and the router behaves exactly as before (a saved send flow is then dropped by
// router.ts handleFlow and the message read fresh).
//
// SAFETY PRINCIPLE: Stash never moves money itself. It sets a payment up at Plaid (UK Payment Initiation, bank/plaidPayments.ts) and
// sends the person a link; the money moves only if they open it and approve the payment in their own bank. Every payment is approved
// by the person, at their bank, every time. Nothing is created at Plaid before a bare YES to the read-back, and nothing is logged as a
// spend: the payment reaches the figures once, when the bank sync brings it in (so "what did I spend today" never counts it twice).
//
//   "send £20 to Jay", "pay Jay £20", "transfer £20 to Jay for dinner", "pay Jay back £15" (the WHOLE message: an amount and one name)
//        -> no Plaid-linked UK bank (or Plaid not set up): "Sending money needs a linked UK bank first."
//        -> not pounds / over SEND_MONEY_MAX (default £250) / already SEND_MONEY_PER_DAY (3) today: one plain line
//        -> no saved payee called Jay: "What's Jay's sort code, account number and the name on their account?"
//   "40-47-84 31927729 Jay Smith"  (read by payeeTurn.ts parsePayee, the same rules as "how to pay me")
//        -> "Send £20 to Jay Smith (account ending 7729) for dinner? Reply YES and I'll send you a link to approve it in your bank."
//   "YES" (only a bare yes)
//        -> recipient once per payee, the payment, a hosted Link -> "Tap to approve the £20 to Jay in your bank: <url>"
//        -> then in the background, every 15 s for up to 10 minutes, ONE message: "Sent: £20 to Jay." / "That payment to Jay didn't go
//           through. Nothing was sent." / (no answer either way) "I haven't seen the £20 to Jay go through yet. …"
//   anything else at the read-back, "cancel" or "no" at any step -> "OK, nothing sent." and the flow is gone.
// STOP and "delete my data" are answered before this (router.ts handleInbound, brain/stop.ts): STOP clears the flow; a deleted or
// stopped person's background check ends without a word.
//
// FAIL-SAFE (a user's sentence): the sentence must read whole by rules (readSendSentence); anything unsure returns null and is routed as
// before, so nothing is ever set up from a guess. Money: an unsure answer from Plaid is never reported as sent, and never as "nothing
// was sent" either.
// PRIVACY: the payee's name, holder name, sort code, account number and Plaid recipient_id are kept only SEALED (UserState.sendPayees,
// the flow's `sealed`); the person's message with the details is replaced in their inbox (payeeTurn.ts scrubInbox); replies show the
// last four digits only; the thread keeps the read-back with the nickname instead of the holder's name and the approval link as a stand-in;
// a log line carries Plaid's error code and the masked user only. None of it ever reaches a model: this runs before parseRules and the
// model, and every message it reads ends here.
import { randomBytes, randomUUID } from 'node:crypto';
import type { Deps, OutboundKind, Pence, SendRecord, UserState } from '../types';
import { plaidConfig } from '../bank/plaid';
import { createPlaidPayments, PaymentError, type PlaidPayments } from '../bank/plaidPayments';
import { banksOf } from '../bank/banks';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';
import { sendMoneyMaxMinor, sendMoneyOn } from '../features';
import { formatExact, moneyMentions, withCurrency } from '../money';
import { clearThreadMask, maskInThread } from '../transport/outbox';
import { errorName, maskUserId } from '../log';
import * as copy from '../copy/sendMoney';
import * as payeeCopy from '../copy/payee';
import { detailsLike, nameReply, parsePayee, scrubInbox } from './payeeTurn';
import { normaliseText, parseBareAmount } from './rules';

type Flow = Extract<NonNullable<UserState['flow']>, { type: 'send_money' }>;

/** At most this many payments a person may set up from the chat in one local day (every one set up counts, whatever came of it). */
export const SEND_MONEY_PER_DAY = 3;
/** A send flow takes the person's next messages for this long; older, it is dropped and the message read as usual. */
export const SEND_FLOW_MS = 30 * 60 * 1000;
/** Refused tries for the details in one flow before Stash leaves it. */
export const SEND_TRIES = 3;
/** The background status check: every POLL_MS, POLL_TRIES times (10 minutes). */
export const POLL_MS = 15_000;
export const POLL_TRIES = 40;
/**
 * Plaid's INITIATED: the bank accepted the payment. Some UK banks never move past it, and it can still turn into REJECTED, so it is
 * reported as sent once it has been read this many times in a row (about a minute), or when the window ends on it.
 */
export const INITIATED_READS = 4;
/** How many payment records are kept (the day limit only needs today's). */
const SENDS_KEPT = 20;

export interface SendMoneyCtx {
  deps: Deps;
  userId: string;
  now: Date;
  /** Signing up (brain/linking.ts isLinking): nothing is read here then. */
  linking: boolean;
  say: (kind: OutboundKind, text: string) => Promise<void>;
}

// ---------------------------------------------------------------------------
// Reading the sentence (rules only)
// ---------------------------------------------------------------------------

export interface SendSentence { amountMinor: Pence; currency: 'GBP' | 'NGN' | 'other'; name: string; reason?: string }

const AMOUNT = String.raw`([£₦$€]?\s?\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:quid|pounds?|gbp|naira|ngn|euros?|eur|dollars?|usd|bucks))?)`;
/** Words that are never a second name word (so "Jay back £15", "Jay for dinner" read as Jay). */
const NOT_SECOND = String.raw`(?!(?:back|for|to|and|on|now|please|pls)\b)`;
const NAME = String.raw`(\p{L}[\p{L}'’-]*(?:\s+${NOT_SECOND}\p{L}[\p{L}'’-]*)?)`;
const REASON = String.raw`(?:\s+for\s+(\p{L}[\p{L}\p{N}'’ &-]{0,39}))?`;
const LEAD = String.raw`^(?:please\s+|can you\s+|could you\s+)?(?:send|transfer|pay)\s+`;
/** "send £20 to Jay (for dinner)". */
const AMOUNT_FIRST = new RegExp(`${LEAD}${AMOUNT}\\s+to\\s+${NAME}${REASON}$`, 'iu');
/** "pay Jay £20", "pay Jay back £15", "pay Jay £15 back (for dinner)". */
const NAME_FIRST = new RegExp(`${LEAD}${NAME}\\s+(?:back\\s+)?${AMOUNT}(?:\\s+back)?${REASON}$`, 'iu');

/**
 * Words that are not a person: their own accounts and cards, bills, a bank, a pronoun. A name holding one is never taken (FAIL-SAFE:
 * "transfer £50 to savings" and "pay rent £600" are routed exactly as before).
 */
const NOT_A_PERSON = new Set([
  'me', 'my', 'myself', 'mine', 'you', 'your', 'him', 'her', 'his', 'them', 'their', 'us', 'our', 'it', 'its', 'this', 'that', 'the', 'a',
  'an', 'back', 'off', 'for', 'to', 'and', 'or', 'with', 'from', 'now', 'savings', 'saving', 'saver', 'isa', 'pot', 'pots', 'account',
  'accounts', 'bank', 'card', 'cards', 'credit', 'debit', 'rent', 'bill', 'bills', 'council', 'tax', 'phone', 'loan', 'mortgage', 'fine',
  'monzo', 'revolut', 'starling', 'barclays', 'hsbc', 'lloyds', 'natwest', 'santander', 'nationwide', 'halifax', 'chase', 'paypal', 'wise',
  'everyone', 'everybody', 'someone', 'somebody', 'people', 'all', 'both', 'each', 'money', 'cash', 'goal', 'goals', 'please', 'pls',
]);

const titled = (w: string): string => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w);

function amountFrom(token: string): { minor: Pence; currency: SendSentence['currency'] } | null {
  const t = token.trim();
  if (/[$€]|euro|eur\b|dollar|usd|bucks/i.test(t)) {
    const n = Number(t.replace(/[^\d.]/g, ''));
    return n > 0 ? { minor: Math.round(n * 100), currency: 'other' } : null;
  }
  const found = moneyMentions(t);
  if (found.length === 1 && found[0].index === 0 && found[0].end === t.length) {
    return found[0].pence > 0 ? { minor: found[0].pence, currency: found[0].currency ?? 'GBP' } : null;
  }
  if (found.length > 0) return null;
  const bare = parseBareAmount(t);
  return bare && bare > 0 ? { minor: bare, currency: 'GBP' } : null;
}

/** The whole message as a send: an amount and one name, an optional reason. Null when it is anything else (read as usual). */
export function readSendSentence(raw: string): SendSentence | null {
  const s = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!s || s.length > 120) return null;
  const a = AMOUNT_FIRST.exec(s);
  const b = a ? null : NAME_FIRST.exec(s);
  const [amountTok, nameTok, reasonTok] = a ? [a[1], a[2], a[3]] : b ? [b[2], b[1], b[3]] : [];
  if (!amountTok || !nameTok) return null;
  const words = nameTok.split(/\s+/);
  if (words.some((w) => NOT_A_PERSON.has(w.toLowerCase()))) return null;
  const amount = amountFrom(amountTok);
  if (!amount) return null;
  const reason = reasonTok?.replace(/\s+/g, ' ').trim();
  return { amountMinor: amount.minor, currency: amount.currency, name: words.map(titled).join(' '), ...(reason ? { reason } : {}) };
}

// ---------------------------------------------------------------------------
// Plaid's answer
// ---------------------------------------------------------------------------

export type PaymentOutcome = 'sent' | 'initiated' | 'not_sent' | 'waiting';

/**
 * Plaid's payment status in Stash's words. FAIL-SAFE (money): only the bank's own "executed / settled" is sent, only a clear failure
 * is "not sent"; anything else (waiting for the person, being authorised, a status Stash does not know) is waiting, never either.
 */
export function paymentOutcome(status: string): PaymentOutcome {
  const s = String(status ?? '').toUpperCase().replace(/^PAYMENT_STATUS_/, '');
  if (s === 'EXECUTED' || s === 'SETTLED' || s === 'COMPLETED') return 'sent';
  if (s === 'INITIATED') return 'initiated';
  if (['FAILED', 'REJECTED', 'CANCELLED', 'BLOCKED', 'INSUFFICIENT_FUNDS'].includes(s)) return 'not_sent';
  return 'waiting';
}

// ---------------------------------------------------------------------------
// Sealed payees and drafts
// ---------------------------------------------------------------------------

interface Payee { name: string; holderName: string; sortCode: string; accountNumber: string; recipientId?: string }
interface Draft { name: string; amountMinor: Pence; reason?: string; payeeId?: string; holderName?: string; sortCode?: string; accountNumber?: string }

const keyOf = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');
const pounds = (minor: Pence): string => withCurrency('GBP', () => formatExact(minor));

function seal(c: SendMoneyCtx, value: object): string {
  return c.deps.bank!.vault.seal(JSON.stringify(value), c.userId);
}

/** A sealed value, opened. FAIL-SAFE: anything that does not open or read cleanly is null (the flow is dropped, nothing sent). */
function open<T>(deps: Deps, userId: string, sealed: string): T | null {
  try { return JSON.parse(deps.bank!.vault.open(sealed, userId)) as T; } catch { return null; }
}

const validDetails = (p: Partial<Payee> | null): p is Payee =>
  !!p && typeof p.name === 'string' && typeof p.holderName === 'string' && !!p.holderName.trim()
  && /^\d{6}$/.test(String(p.sortCode)) && /^\d{8}$/.test(String(p.accountNumber));

function findPayee(state: UserState, c: SendMoneyCtx, name: string): { id: string; payee: Payee } | null {
  for (const e of state.sendPayees ?? []) {
    const p = open<Payee>(c.deps, c.userId, e.sealed);
    if (validDetails(p) && keyOf(p.name) === keyOf(name)) return { id: e.id, payee: p };
  }
  return null;
}

/** The payee saved (sealed) after the YES; one per name, a new one replaces the old. */
function keepPayee(state: UserState, c: SendMoneyCtx, payee: Payee, id?: string): void {
  const others = (state.sendPayees ?? []).filter((e) => {
    if (e.id === id) return false;
    const p = open<Payee>(c.deps, c.userId, e.sealed);
    return !(p && keyOf(p.name) === keyOf(payee.name));
  });
  state.sendPayees = [...others, { id: id ?? randomUUID(), sealed: seal(c, payee) }];
}

// ---------------------------------------------------------------------------
// Who may send, and the limits
// ---------------------------------------------------------------------------

/** A bank linked through Plaid (with its credential), Plaid set up, a vault, and a pound account. */
function canSend(state: UserState, deps: Deps): boolean {
  if (!plaidConfig(process.env) || !deps.bank?.vault) return false;
  if ((state.profile.currency ?? 'GBP') !== 'GBP' || (state.profile.country && state.profile.country !== 'GB')) return false;
  return banksOf(state).some((b) => b.provider === 'plaid' && !!b.credential);
}

const dayOf = (state: UserState, now: Date) => toLocalIsoDay(now, timeZoneFor(state.profile));
const sendsToday = (state: UserState, now: Date): number => (state.sends ?? []).filter((s) => s.day === dayOf(state, now)).length;

/** The one line that stops a send before anything is asked, or null when it may go on. */
function blocked(state: UserState, c: SendMoneyCtx, read: Pick<SendSentence, 'amountMinor' | 'currency'>): string | null {
  if (!canSend(state, c.deps)) return copy.NEEDS_BANK;
  if (read.currency !== 'GBP') return copy.NOT_POUNDS;
  const max = sendMoneyMaxMinor();
  if (read.amountMinor > max) return copy.overMax(pounds(max));
  if (sendsToday(state, c.now) >= SEND_MONEY_PER_DAY) return copy.dailyCap(SEND_MONEY_PER_DAY);
  return null;
}

// ---------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------

/** "no", "cancel", "never mind", "stop that"…: the flow ends and nothing is sent. */
const CANCEL = /^(?:no|n|nope|nah|no thanks|no thank you|cancel|cancel it|cancel that|don'?t|dont|don'?t send it|never ?mind|nevermind|forget it|not now|leave it|stop that)$/;
/** Only a bare yes sends: no "ok", no "sure", no "yes but…". */
const YES = /^(?:yes|y|yeah|yea|yep|yup|yes please|yes send it|send it)$/;

/**
 * True when the message was about sending money and has been answered. SEND_MONEY_ENABLED unset: false at once, nothing read.
 * Router order: after STOP / delete, billing, the trial and the bank gate; BEFORE payeeTurn, the foreign-money check, parseRules and any
 * model, so the details never reach anything else.
 */
export async function sendMoneyTurn(state: UserState, raw: string, c: SendMoneyCtx): Promise<boolean> {
  if (!sendMoneyOn() || !raw) return false;
  let flow = state.flow?.type === 'send_money' ? state.flow : undefined;
  if (flow) {
    const at = Date.parse(flow.at);
    if (!Number.isFinite(at) || c.now.getTime() - at > SEND_FLOW_MS) { state.flow = undefined; flow = undefined; }
  }
  // Paused or signing up: nothing is set up; details in an open flow are still not kept as typed.
  if (state.profile.paused || c.linking) {
    if (flow) { if (detailsLike(raw)) scrubInbox(state, raw); state.flow = undefined; }
    return false;
  }
  if (flow) return flowTurn(state, flow, raw, c);
  const read = readSendSentence(raw);
  if (!read) return false;
  const stop = blocked(state, c, read);
  if (stop) { await c.say('reply', stop); return true; }
  const saved = findPayee(state, c, read.name);
  const draft: Draft = { name: read.name, amountMinor: read.amountMinor, ...(read.reason ? { reason: read.reason } : {}), ...(saved ? { payeeId: saved.id } : {}) };
  if (saved) return readBack(state, draft, { holderName: saved.payee.holderName, accountNumber: saved.payee.accountNumber }, c);
  state.flow = { type: 'send_money', awaiting: 'details', sealed: seal(c, draft), at: c.now.toISOString() };
  await c.say('question', copy.askDetails(draft.name));
  return true;
}

async function cancel(state: UserState, c: SendMoneyCtx, line: string = copy.CANCELLED): Promise<boolean> {
  state.flow = undefined;
  await c.say('reply', line);
  return true;
}

async function retry(state: UserState, flow: Flow, c: SendMoneyCtx, line: string): Promise<boolean> {
  flow.attempts = (flow.attempts ?? 0) + 1;
  if (flow.attempts >= SEND_TRIES) return cancel(state, c, copy.GAVE_UP);
  flow.at = c.now.toISOString();
  await c.say(line.includes('?') ? 'question' : 'reply', line);
  return true;
}

async function flowTurn(state: UserState, flow: Flow, raw: string, c: SendMoneyCtx): Promise<boolean> {
  const t = normaliseText(raw);
  const draft = open<Draft>(c.deps, c.userId, flow.sealed);
  if (!draft || typeof draft.name !== 'string' || !(draft.amountMinor > 0)) {
    // FAIL-SAFE: a flow that cannot be read is dropped and the message read as usual; nothing is sent.
    state.flow = undefined;
    return false;
  }
  if (detailsLike(raw)) scrubInbox(state, raw);
  switch (flow.awaiting) {
    case 'details': {
      if (CANCEL.test(t)) return cancel(state, c);
      if (detailsLike(raw)) {
        const p = parsePayee(raw, 'GB', 'GBP');
        if ('refused' in p) return retry(state, flow, c, payeeCopy.refused(p.refused === 'link_host' || p.refused === 'link_https' || p.refused === 'link_naira' ? 'unclear' : p.refused, 'GB'));
        if (p.kind !== 'gb_bank') return retry(state, flow, c, copy.notALink(draft.name));
        const next: Draft = { ...draft, sortCode: p.sortCode, accountNumber: p.accountNumber, ...(p.accountName ? { holderName: p.accountName } : {}) };
        if (!p.accountName) {
          flow.awaiting = 'holder';
          flow.sealed = seal(c, next);
          flow.at = c.now.toISOString();
          await c.say('question', copy.askHolder(draft.name));
          return true;
        }
        return readBack(state, next, { holderName: p.accountName, accountNumber: p.accountNumber }, c);
      }
      if (nameReply(raw)) return retry(state, flow, c, payeeCopy.allTogether('GB'));
      // Anything else is a fresh message, read as usual. Nothing was set up.
      state.flow = undefined;
      return false;
    }
    case 'holder': {
      if (CANCEL.test(t)) return cancel(state, c);
      if (detailsLike(raw)) return retry(state, flow, c, payeeCopy.JUST_NAME);
      const name = nameReply(raw);
      if (name === 'one_word') return retry(state, flow, c, payeeCopy.FULL_NAME);
      if (!name || !draft.sortCode || !draft.accountNumber) { state.flow = undefined; return false; }
      return readBack(state, { ...draft, holderName: name }, { holderName: name, accountNumber: draft.accountNumber }, c);
    }
    case 'confirm':
      // Only a bare yes sends; anything else (no, cancel, "ok", "yes but £10", another question) cancels with one line.
      if (!YES.test(t)) return cancel(state, c);
      state.flow = undefined; // before anything at Plaid: a second YES can never set up a second payment
      return execute(state, draft, c);
  }
}

/** The read-back: the holder's name to the person, the nickname in the thread (never the holder's name where a model may read it). */
async function readBack(state: UserState, draft: Draft, shown: { holderName: string; accountNumber: string }, c: SendMoneyCtx): Promise<boolean> {
  state.flow = { type: 'send_money', awaiting: 'confirm', sealed: seal(c, draft), at: c.now.toISOString() };
  const base = { amount: pounds(draft.amountMinor), last4: shown.accountNumber.slice(-4), ...(draft.reason ? { reason: draft.reason } : {}) };
  const full = copy.readBack({ ...base, who: shown.holderName });
  maskInThread(c.userId, full, copy.readBack({ ...base, who: draft.name }));
  try { await c.say('question', full); } finally { clearThreadMask(c.userId); }
  return true;
}

/** A Stash reference for the bank statement: 'STASH' and 8 letters or digits (Plaid allows 18; never the 4-character split shape). */
function reference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return `STASH${[...randomBytes(8)].map((b) => alphabet[b % alphabet.length]).join('')}`;
}

function logFailure(c: SendMoneyCtx, step: string, err: unknown): void {
  const code = err instanceof PaymentError ? err.code : errorName(err);
  c.deps.log?.(`send money ${maskUserId(c.userId)}: ${step} ${code.slice(0, 64)}`);
}

async function execute(state: UserState, draft: Draft, c: SendMoneyCtx): Promise<boolean> {
  // Checked again at the yes (another send may have gone through since the read-back).
  const stop = blocked(state, c, { amountMinor: draft.amountMinor, currency: 'GBP' });
  if (stop) return cancel(state, c, stop);
  const saved = draft.payeeId ? (state.sendPayees ?? []).find((e) => e.id === draft.payeeId) : undefined;
  const fromSaved = saved ? open<Payee>(c.deps, c.userId, saved.sealed) : null;
  const payee: Partial<Payee> = fromSaved ?? { name: draft.name, holderName: draft.holderName, sortCode: draft.sortCode, accountNumber: draft.accountNumber };
  if (!validDetails(payee)) return cancel(state, c, copy.COULD_NOT);

  const api = createPlaidPayments(plaidConfig(process.env)!, c.deps.payments?.fetch ?? fetch);
  let recipientId = payee.recipientId;
  try {
    if (!recipientId) {
      recipientId = await api.createRecipient({ name: payee.holderName, sortCode: payee.sortCode, accountNumber: payee.accountNumber });
      keepPayee(state, c, { ...payee, recipientId }, saved?.id); // saved only after the YES, and only once Plaid knows them
    }
  } catch (err) {
    logFailure(c, 'recipient', err);
    return cancel(state, c, copy.COULD_NOT);
  }
  let record: SendRecord | undefined;
  let step = 'user';
  try {
    step = 'user';
    const plaidUserId = await api.user({ userId: c.userId, givenName: (state.profile.name ?? '').split(/\s+/)[0] ?? '', familyName: (state.profile.name ?? '').trim().split(/\s+/).slice(1).join(' '), phone: state.profile.phone });
    step = 'payment';
    const paymentId = await api.createPayment({ recipientId, reference: reference(), amountMinor: draft.amountMinor, plaidUserId });
    record = { id: randomUUID(), paymentId, amountMinor: draft.amountMinor, day: dayOf(state, c.now), at: c.now.toISOString(), status: 'pending' };
    state.sends = [...(state.sends ?? []), record].slice(-SENDS_KEPT);
    const url = await api.approvalLink({ paymentId, plaidUserId, completionUrl: `${(c.deps.baseUrl ?? 'http://localhost:4400').replace(/\/+$/, '')}/send/back` });
    const amount = pounds(draft.amountMinor);
    const full = copy.approve(amount, draft.name, url);
    maskInThread(c.userId, full, copy.approve(amount, draft.name, copy.LINK_STAND_IN));
    try { await c.say('reply', full); } finally { clearThreadMask(c.userId); }
  } catch (err) {
    logFailure(c, record ? 'link' : step, err);
    if (record) record.status = 'not_sent'; // never approved: without the link nothing can move
    return cancel(state, c, copy.COULD_NOT);
  }
  const work = watchPayment(c.deps, c.userId, record.id, record.paymentId, { name: draft.name, amountMinor: draft.amountMinor }, api)
    .catch((err) => c.deps.log?.(`send money check failed (${errorName(err)})`));
  c.deps.payments?.onBackground?.(work);
  return true;
}

/**
 * The background status check: Plaid is asked every POLL_MS, up to POLL_TRIES times, and ONE message goes when it ends. A deleted or
 * stopped person, or a record no longer pending, ends it without a word. A failed read just waits for the next one. It lives in this
 * process only: a restart ends it (the payment itself is untouched, and the person's bank shows what happened).
 */
async function watchPayment(deps: Deps, userId: string, sendId: string, paymentId: string, about: { name: string; amountMinor: Pence }, api: PlaidPayments): Promise<void> {
  const sleep = deps.payments?.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let initiated = 0;
  const live = (): { state: UserState; rec: SendRecord } | null => {
    const state = deps.store.get(userId);
    const rec = state?.sends?.find((s) => s.id === sendId);
    return state && rec && rec.status === 'pending' ? { state, rec } : null;
  };
  const finish = async (status: SendRecord['status'], text: string): Promise<void> => {
    const now = live();
    if (!now) return;
    now.rec.status = status;
    if (now.state.profile.stopped) { deps.store.put(now.state); return; } // stopped: nothing is sent
    deps.store.put(now.state);
    await deps.send(userId, 'reply', text);
  };
  for (let i = 0; i < POLL_TRIES; i++) {
    await sleep(POLL_MS);
    const now = live();
    if (!now) return;
    if (now.state.profile.stopped) { now.rec.status = 'unknown'; deps.store.put(now.state); return; }
    let outcome: PaymentOutcome;
    try {
      outcome = paymentOutcome(await api.paymentStatus(paymentId));
    } catch (err) {
      deps.log?.(`send money ${maskUserId(userId)}: status ${(err instanceof PaymentError ? err.code : errorName(err)).slice(0, 64)}`);
      continue;
    }
    if (outcome === 'initiated') { initiated += 1; if (initiated < INITIATED_READS) continue; outcome = 'sent'; }
    if (outcome === 'sent') return finish('sent', copy.sent(pounds(about.amountMinor), about.name));
    if (outcome === 'not_sent') return finish('not_sent', copy.notSent(about.name));
  }
  if (initiated > 0) return finish('sent', copy.sent(pounds(about.amountMinor), about.name));
  return finish('unknown', copy.notSeen(pounds(about.amountMinor), about.name));
}

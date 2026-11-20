// Owner question 1 (16 Nov 2026): SEND money from the chat, SEND_MONEY_ENABLED=1 only. "send £20 to Jay for dinner" -> one question for
// Jay's details (unless saved) -> a masked read-back -> a bare YES -> Plaid Payment Initiation (recipient once per payee, the payment,
// a hosted Link for it) -> "Tap to approve…" -> the person approves at their own bank -> one message when Plaid says how it ended.
// Everything goes through the real router (handleInbound) with a fake fetch for Plaid; nothing reaches the network (test/setup.ts).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { FakeLlm } from '../src/brain/llm';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { paymentOutcome, readSendSentence } from '../src/brain/sendMoneyTurn';
import { sendMoneyMaxMinor, sendMoneyPerDay } from '../src/features';
import type { Deps, FlowState, UserState } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { TEST_KEY } from './support/fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));

const TODAY = '2026-11-16';
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const ACCOUNT = '31927729';
const SORT = '404784';
const DETAILS = `40-47-84 ${ACCOUNT} Jay Smith`;
const LINK_URL = 'https://secure.plaid.com/hl/pay-0001';
const RECIPIENT = 'recipient-id-sandbox-0001';

const ASK_DETAILS = "What's Jay's sort code, account number and the name on their account?";
/** Hardening B3: a NEW payee's read-back shows the sort code and says the name is unchecked; a saved one keeps the short form. */
const readBack = (amount: string, reason = '') => `Send ${amount} to Jay Smith (sort code 40-47-84, account ending 7729)${reason}? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`;
const readBackShort = (amount: string, reason = '') => `Send ${amount} to Jay Smith (account ending 7729)${reason}? Reply YES and I'll send you a link to approve it in your bank.`;
/** A saved payee read back without a choice: the same line and how to pay a different account of theirs (owner, 17 Nov). */
const readBackSaved = (amount: string) => `${readBackShort(amount)}\nTo pay a different account, send me its details instead.`;

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

interface Call { path: string; body: Record<string, unknown> }

interface World {
  deps: Deps; userId: string; calls: Call[]; logs: string[]; llm: FakeLlm; statuses: string[];
  /** Every text handed to the sender, even for a person deleted since. */
  everySent: string[];
  s(): UserState;
  say(text: string): Promise<string>;
  flush(): Promise<void>;
  /** Every message Stash sent, in order. */
  sent(): string[];
  paths(prefix?: string): string[];
  at(day: string, hhmm?: string): void;
}

async function world(o: { env?: Record<string, string>; link?: 'plaid' | 'none'; statuses?: string[]; failAt?: string; sleep?: () => Promise<void> } = {}): Promise<World> {
  const env: Record<string, string> = { ...KEYS, BANK_PROVIDER_GB: 'plaid', SEND_MONEY_ENABLED: '1', ...(o.env ?? {}) };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const calls: Call[] = [];
  const logs: string[] = [];
  const statuses = [...(o.statuses ?? ['PAYMENT_STATUS_INPUT_NEEDED', 'PAYMENT_STATUS_EXECUTED'])];
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  let payments = 0;
  let identityUpdated = false; // Existing Link user: create returns its id but leaves identity empty.
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error(`not Plaid: ${url.host}`);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body });
    if (o.failAt === url.pathname) return new Response(JSON.stringify({ error_type: 'INVALID_REQUEST', error_code: 'INVALID_FIELD', error_message: `bad ${ACCOUNT}` }), { status: 400 });
    switch (url.pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts: [{ account_id: 'chk', name: 'Current Account', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } }], item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      case '/user/update': identityUpdated = true; return json({ request_id: 'r' });
      case '/user/create': return json({ user_id: 'usr_sandbox1', request_id: 'r' });
      case '/payment_initiation/recipient/create': return json({ recipient_id: RECIPIENT, request_id: 'r' });
      case '/payment_initiation/payment/create':
        if (!identityUpdated) return new Response(JSON.stringify({ error_code: 'INVALID_FIELD', error_message: 'the user must have a name' }), { status: 400 });
        payments += 1; return json({ payment_id: `payment-id-sandbox-${payments}`, status: 'PAYMENT_STATUS_INPUT_NEEDED', request_id: 'r' });
      case '/link/token/create': return json({ link_token: 'link-sandbox-pay-0001', hosted_link_url: LINK_URL, expiration: '2026-11-16T13:00:00Z', request_id: 'r' });
      case '/payment_initiation/payment/get': {
        const status = statuses.length > 1 ? statuses.shift()! : statuses[0];
        return json({ payment_id: body.payment_id, status, amount: { currency: 'GBP', value: 20 }, request_id: 'r' });
      }
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  const llm = new FakeLlm({ reply: null, classify: null });
  const background: Promise<void>[] = [];
  const record = createRecordingSender(store, clock);
  const everySent: string[] = [];
  const deps: Deps = {
    store, clock, llm, send: async (id, kind, text, opts) => { everySent.push(text); return record(id, kind, text, opts); }, baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
    payments: { fetch: f, sleep: o.sleep ?? (async () => {}), onBackground: (p) => { background.push(p); } },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam Test', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  if ((o.link ?? 'plaid') === 'plaid') {
    const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
    await completeLink(deps, store.require(userId), linked);
  }
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  store.put(st);
  const linkCalls = calls.length;
  const w: World = {
    deps, userId, calls, logs, llm, statuses, everySent,
    s: () => store.require(userId),
    say: async (text) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n'),
    flush: async () => { while (background.length) await background.shift(); },
    sent: () => store.require(userId).outbox.map((m) => m.text),
    paths: (prefix = '/') => calls.slice(linkCalls).map((c) => c.path).filter((p) => p.startsWith(prefix) && (p.startsWith('/payment_initiation') || p === '/link/token/create' || p === '/user/create' || p === '/user/update')),
    at: (day, hhmm = '13:00') => clock.set(localAt(day, hhmm).toISOString()),
  };
  w.at(TODAY, '12:00');
  return w;
}

/** The whole happy path for one amount; returns what each step said. */
async function sendJay(w: World, words = 'send £20 to Jay for dinner'): Promise<string[]> {
  const out = [await w.say(words)];
  if (out[0] === ASK_DETAILS) out.push(await w.say(DETAILS));
  out.push(await w.say('YES'));
  await w.flush();
  return out;
}

const EIGHT_DIGITS = /(?<!\d)\d{8}(?!\d)/;
/** Hardening B1: the reply that saves a new person to pay ends with this line, whatever PASSKEY_ENABLED is. */
/** Hardening B5 (UX-13): the approval message's second line. */
const UNTIL = '\nNothing is sent until you approve it there.';
const notice = (name = 'Jay'): string => `\nI've saved ${name} as someone you can pay. Not you? Reply NOT ME.`;

// ===========================================================================
describe('the switch: SEND_MONEY_ENABLED off unless exactly "1"', () => {
  it('unset, "0", "true" or " 1": every message gets exactly the reply it gets with the switch unset, and Plaid is never asked', async () => {
    const texts = ['send £20 to Jay for dinner', DETAILS, 'YES', 'pay Jay £20', 'transfer £20 to Jay'];
    const base = await world({ env: { SEND_MONEY_ENABLED: '' } });
    const want: string[] = [];
    for (const t of texts) want.push(await base.say(t));
    expect(base.paths()).toEqual([]);
    for (const v of ['0', 'true', ' 1', 'yes']) {
      vi.unstubAllEnvs();
      const w = await world({ env: { SEND_MONEY_ENABLED: v } });
      const got: string[] = [];
      for (const t of texts) got.push(await w.say(t));
      expect(got, v).toEqual(want);
      expect(w.paths(), v).toEqual([]);
      expect(w.s().sendPayees, v).toBeUndefined();
    }
  });

  it('a send flow found in a save with the switch unset is dropped and the message read fresh', async () => {
    const a = await world({ env: { SEND_MONEY_ENABLED: '' } });
    const replyFresh = await a.say('how am I doing');
    vi.unstubAllEnvs();
    const b = await world({ env: { SEND_MONEY_ENABLED: '' } });
    b.s().flow = { type: 'send_money', awaiting: 'confirm', sealed: 'plain.e30', at: b.deps.clock.now().toISOString() } as FlowState;
    expect(await b.say('how am I doing')).toBe(replyFresh);
    expect(b.s().flow).toBeUndefined();
    expect(b.paths()).toEqual([]);
  });
});

describe('reading the sentence (rules only)', () => {
  it('amount + one name, optional "for <reason>"; anything else is not taken', () => {
    expect(readSendSentence('send £20 to Jay')).toEqual({ amountMinor: 2000, currency: 'GBP', name: 'Jay' });
    expect(readSendSentence('pay Jay £20')).toEqual({ amountMinor: 2000, currency: 'GBP', name: 'Jay' });
    expect(readSendSentence('Transfer £20 to Jay for dinner.')).toEqual({ amountMinor: 2000, currency: 'GBP', name: 'Jay', reason: 'dinner' });
    expect(readSendSentence('pay Jay back £15')).toMatchObject({ amountMinor: 1500, name: 'Jay' });
    expect(readSendSentence('send 12.50 to jay smith')).toMatchObject({ amountMinor: 1250, name: 'Jay Smith' });
    expect(readSendSentence('send ₦500 to Jay')).toMatchObject({ currency: 'NGN' });
    for (const no of ['transfer £50 to savings', 'pay £20 to my credit card', 'send it to Jay', 'pay rent £600', 'pay off £20', 'send £20 to Jay and Priya',
      'I paid Jay £20', 'send me £20', 'pay £0 to Jay', 'send £20 to Jay for dinner and drinks with everyone at the place we like on fridays']) {
      expect(readSendSentence(no), no).toBeNull();
    }
  });

  it('SEND_MONEY_MAX: whole pounds from 1 to 10,000 override £250; anything else keeps it', () => {
    expect(sendMoneyMaxMinor({})).toBe(25000);
    expect(sendMoneyMaxMinor({ SEND_MONEY_MAX: '500' })).toBe(50000);
    for (const v of ['', '0', '250.50', '-1', 'lots', '10001', '1e3']) expect(sendMoneyMaxMinor({ SEND_MONEY_MAX: v }), v).toBe(25000);
  });

  it('SEND_MONEY_PER_DAY: whole numbers from 1 to 20 override 3; anything else keeps it', () => {
    expect(sendMoneyPerDay({})).toBe(3);
    expect(sendMoneyPerDay({ SEND_MONEY_PER_DAY: '10' })).toBe(10);
    for (const v of ['', '0', '3.5', '-1', 'lots', '21', '100']) expect(sendMoneyPerDay({ SEND_MONEY_PER_DAY: v }), v).toBe(3);
  });

  it("Plaid's statuses: executed/settled are sent, initiated is sent once it settles, failed ones are not, the rest wait", () => {
    expect(paymentOutcome('PAYMENT_STATUS_EXECUTED')).toBe('sent');
    expect(paymentOutcome('PAYMENT_STATUS_SETTLED')).toBe('sent');
    expect(paymentOutcome('PAYMENT_STATUS_INITIATED')).toBe('initiated');
    for (const s of ['PAYMENT_STATUS_FAILED', 'PAYMENT_STATUS_REJECTED', 'PAYMENT_STATUS_CANCELLED', 'PAYMENT_STATUS_BLOCKED', 'PAYMENT_STATUS_INSUFFICIENT_FUNDS']) expect(paymentOutcome(s), s).toBe('not_sent');
    for (const s of ['PAYMENT_STATUS_INPUT_NEEDED', 'PAYMENT_STATUS_AUTHORISING', '', 'SOMETHING_NEW']) expect(paymentOutcome(s), s).toBe('waiting');
  });
});

// ===========================================================================
describe('the happy path', () => {
  it('ask details -> read-back -> YES -> recipient, payment and link made once -> link sent -> poll -> "Sent"', async () => {
    const w = await world();
    expect(await w.say('send £20 to Jay for dinner')).toBe(ASK_DETAILS);
    expect(await w.say(DETAILS)).toBe(readBack('£20', ' for dinner'));
    // Nothing is created at Plaid before the yes.
    expect(w.paths()).toEqual([]);
    expect(await w.say('YES')).toBe(`Tap to approve the £20 to Jay in your bank: ${LINK_URL}${UNTIL}${notice()}`);
    expect(w.paths().slice(0, 5)).toEqual(['/payment_initiation/recipient/create', '/user/create', '/user/update', '/payment_initiation/payment/create', '/link/token/create']);
    await w.flush();
    expect(w.paths().slice(5).every((p) => p === '/payment_initiation/payment/get')).toBe(true);
    expect(w.sent().at(-1)).toBe('Sent: £20 to Jay.');

    const body = (p: string) => w.calls.find((c) => c.path === p)!.body;
    expect(body('/payment_initiation/recipient/create')).toEqual({ name: 'Jay Smith', bacs: { account: ACCOUNT, sort_code: SORT } });
    const pay = body('/payment_initiation/payment/create');
    expect(pay).toMatchObject({ recipient_id: RECIPIENT, user_id: 'usr_sandbox1', amount: { currency: 'GBP', value: 20 } });
    // Live test 16 Nov: Plaid needs the person as a Plaid user (name + phone), keyed by the hashed id, never a name in client_user_id.
    expect(body('/user/create')).toEqual({ client_user_id: createHash('sha256').update(`stash-plaid|${w.userId}`).digest('hex').slice(0, 32), identity: { name: { given_name: 'Sam', family_name: 'Test' }, phone_numbers: [{ data: '+447700900123', primary: true }] } });
    expect(body('/user/update')).toEqual({ user_id: 'usr_sandbox1', identity: { name: { given_name: 'Sam', family_name: 'Test' }, phone_numbers: [{ data: '+447700900123', primary: true }] } });
    expect(String(pay.reference)).toMatch(/^STASH[A-Z0-9]+$/);
    expect(String(pay.reference).length).toBeLessThanOrEqual(18);
    const link = w.calls.filter((c) => c.path === '/link/token/create').at(-1)!.body;
    expect(link).toMatchObject({
      products: ['payment_initiation'], payment_initiation: { payment_id: 'payment-id-sandbox-1' }, country_codes: ['GB'], language: 'en',
      user_id: 'usr_sandbox1',
      hosted_link: { completion_redirect_uri: 'https://stash.test/send/back' },
    });
    // Status read in the background until it ended; the poll stopped there.
    expect(w.paths('/payment_initiation/payment/get')).toHaveLength(2);
    // Not logged as a spend: the bank sync brings the payment in, counted once.
    const snap = refresh(w.s(), w.deps.clock.now());
    expect(snap.day.spentToday).toBe(0);
    expect(w.s().txns.some((t) => t.amount === -2000)).toBe(false);
    expect(w.s().flow).toBeUndefined();
  });

  it('the second time the payee is reused: no question, no second recipient/create', async () => {
    const w = await world();
    await sendJay(w);
    expect(await w.say('pay Jay £15')).toBe(readBackSaved('£15'));
    expect(await w.say('yes')).toBe(`Tap to approve the £15 to Jay in your bank: ${LINK_URL}${UNTIL}`);
    await w.flush();
    expect(w.paths('/payment_initiation/recipient/create')).toHaveLength(1);
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(2);
    expect(w.calls.filter((c) => c.path === '/payment_initiation/payment/create').at(-1)!.body).toMatchObject({ recipient_id: RECIPIENT, amount: { value: 15 } });
    expect(w.sent().at(-1)).toBe('Sent: £15 to Jay.');
  });

  // Hardening B7 (DAT-9): INITIATED is "accepted and sending", never "Sent".
  it('INITIATED, once Plaid keeps saying it, is told once as accepted and sending (the bank accepted it)', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_AUTHORISING', 'PAYMENT_STATUS_INITIATED'] });
    await sendJay(w);
    expect(w.sent().at(-1)).toBe('Your bank has accepted the £20 to Jay and is sending it.');
    expect(w.sent().filter((t) => t.startsWith('Your bank has accepted'))).toHaveLength(1);
    expect(w.sent().filter((t) => t.startsWith('Sent:'))).toHaveLength(0);
  });

  it('"pay Jay back £15" after a split works the same way', async () => {
    const w = await world();
    expect(await w.say('pay Jay back £15')).toBe(ASK_DETAILS);
    expect(await w.say(DETAILS)).toBe(readBack('£15'));
  });
});

describe('when it does not go through', () => {
  for (const status of ['PAYMENT_STATUS_REJECTED', 'PAYMENT_STATUS_FAILED', 'PAYMENT_STATUS_CANCELLED', 'PAYMENT_STATUS_BLOCKED']) {
    it(`${status}: one message, nothing sent`, async () => {
      const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED', status] });
      await sendJay(w);
      expect(w.sent().at(-1)).toBe("That payment to Jay didn't go through. Nothing was sent.");
      expect(w.sent().filter((t) => /Jay didn't go through|^Sent:/.test(t))).toHaveLength(1);
    });
  }

  it('never approved in the window: one honest line, never "Sent" and never "Nothing was sent"', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_INPUT_NEEDED'] });
    await sendJay(w);
    expect(w.sent().at(-1)).toBe("I haven't seen the £20 to Jay go through yet. Your bank app will show it if it does.");
    expect(w.paths('/payment_initiation/payment/get').length).toBe(40);
  });

  it('identity update failure prevents creating a payment or approval link', async () => {
    const w = await world({ failAt: '/user/update' });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    expect(await w.say('YES')).toBe(`I couldn't set up that payment just now. Nothing was sent.${notice()}`);
    expect(w.paths('/payment_initiation/payment/create')).toEqual([]);
    expect(w.paths('/link/token/create')).toEqual([]);
  });

  it('Plaid refuses the payment: one line, nothing sent, no details in the log', async () => {
    const w = await world({ failAt: '/payment_initiation/payment/create' });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    expect(await w.say('YES')).toBe(`I couldn't set up that payment just now. Nothing was sent.${notice()}`);
    expect(w.paths('/link/token/create')).toEqual([]);
    expect(w.logs.join('\n')).not.toContain(ACCOUNT);
    expect(w.logs.join('\n')).toMatch(/INVALID_FIELD/);
  });
});

describe('cancel and anything but a yes', () => {
  it('"cancel" at the details question clears the flow; a later YES does nothing', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(w.s().flow).toBeUndefined();
    await w.say('YES');
    expect(w.paths()).toEqual([]);
  });

  // Hardening B5 (UX-7): "ok" moved out of this list: a near-yes now asks once for a plain YES (test/hardenB5PendingWords.spec.ts).
  // (Fast transfer, 20 Nov 2026: "yes but £10" now reads £10 back, nothing created yet: test/fastTransfer.spec.ts.)
  for (const answer of ['no', 'cancel', 'maybe later']) {
    it(`"${answer}" at the read-back cancels with one line and creates nothing`, async () => {
      const w = await world();
      await w.say('send £20 to Jay');
      await w.say(DETAILS);
      // (Merge M3, MR1a finding 10: a new amount said with the yes, "yes but £10", still sends nothing and ends it in one line; the line
      // now also says how to send that amount, principle 4.)
      expect(await w.say(answer)).toBe(answer === 'yes but £10' ? 'OK, nothing sent. Say "send £10 to Jay" to send the new amount.' : 'OK, nothing sent.');
      expect(w.s().flow).toBeUndefined();
      expect(w.paths()).toEqual([]);
      expect(w.s().sendPayees).toBeUndefined(); // nothing saved without the yes
    });
  }

  it('STOP wins: the flow ends and nothing is created', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('STOP');
    expect(w.s().flow).toBeUndefined();
    await w.say('YES');
    expect(w.paths()).toEqual([]);
  });

  it('"delete my data" wins: the record goes, and a payment still being checked sends nothing more', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const w = await world({ sleep: () => held });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
    expect(w.deps.store.get(w.userId)).toBeUndefined();
    const before = w.everySent.length;
    release();
    await w.flush();
    expect(w.deps.store.get(w.userId)).toBeUndefined(); // never saved back
    expect(w.everySent.length).toBe(before);
    expect(w.paths('/payment_initiation/payment/get')).toEqual([]);
  });

  it('STOP while a payment is being checked: the check ends without a word', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const w = await world({ sleep: () => held });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    await w.say('YES');
    await w.say('STOP');
    const before = w.everySent.length;
    release();
    await w.flush();
    expect(w.everySent.length).toBe(before);
    expect(w.s().sends?.[0].status).toBe('unknown');
  });
});

describe('limits', () => {
  it('over £250: one plain line, nothing asked; SEND_MONEY_MAX lifts it', async () => {
    const w = await world();
    expect(await w.say('send £300 to Jay')).toBe('I can only send up to £250 at a time.');
    expect(w.s().flow).toBeUndefined();
    vi.unstubAllEnvs();
    const more = await world({ env: { SEND_MONEY_MAX: '500', SEND_MONEY_NEW_PAYEE_MAX: '500', SEND_MONEY_DAY_MAX: '1000' } }); // hardening B4: the new-payee cap too
    expect(await more.say('send £300 to Jay')).toBe(ASK_DETAILS);
  });

  it('three sends in 24 hours at most; the fourth gets one line; 24 hours on it works again (hardening B4: rolling, not a calendar day)', async () => {
    const w = await world();
    await sendJay(w);
    await sendJay(w, 'send £5 to Jay');
    await sendJay(w, 'send £6 to Jay');
    expect(await w.say('send £7 to Jay')).toBe("That's 3 payments in the last 24 hours, the most I can send. Try again later.");
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(3);
    w.at('2026-11-17', '12:00');
    expect(await w.say('send £7 to Jay')).toBe(readBackSaved('£7'));
  });

  it('SEND_MONEY_PER_DAY=4 lets a fourth through and stops the fifth', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '4' } });
    for (const a of ['£1', '£2', '£3', '£4']) await sendJay(w, `send ${a} to Jay`);
    expect(await w.say('send £5 to Jay')).toBe("That's 4 payments in the last 24 hours, the most I can send. Try again later.");
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(4);
  });

  it('not pounds: one line, nothing asked', async () => {
    const w = await world();
    expect(await w.say('send €20 to Jay')).toBe('I can only send pounds, from a linked UK bank.');
    expect(w.s().flow).toBeUndefined();
  });
});

describe('who can send', () => {
  it('no linked bank: one plain line', async () => {
    const w = await world({ link: 'none' });
    expect(await w.say('send £20 to Jay')).toBe('Sending money needs a linked UK bank first.');
    expect(w.paths()).toEqual([]);
  });

  it('Plaid not set up (no keys): the same line', async () => {
    const w = await world();
    vi.stubEnv('PLAID_CLIENT_ID', '');
    expect(await w.say('send £20 to Jay')).toBe('Sending money needs a linked UK bank first.');
  });

  it('a bank linked through another provider (not Plaid): the same line', async () => {
    const w = await world();
    w.s().bank!.provider = 'truelayer';
    expect(await w.say('send £20 to Jay')).toBe('Sending money needs a linked UK bank first.');
  });
});

describe('payee details stay private', () => {
  it('sealed in the store, masked in every reply, never logged, never in a model prompt', async () => {
    const w = await world();
    const steps = await sendJay(w);
    // A message that may reach the model afterwards, and one more send (the reused payee).
    await w.say('is it a good idea to go out tonight?');
    await sendJay(w, 'send £5 to Jay');

    const everything = [...steps, ...w.sent()].join('\n');
    expect(everything).not.toContain(ACCOUNT);
    expect(everything).not.toMatch(EIGHT_DIGITS);
    expect(everything).toContain('ending 7729');
    expect(w.logs.join('\n')).not.toContain(ACCOUNT);
    expect(w.logs.join('\n')).not.toContain(SORT);

    const seen = JSON.stringify([w.llm.classifyCalls, w.llm.replyCalls, w.llm.structuredCalls]);
    expect(seen).not.toMatch(EIGHT_DIGITS);
    expect(seen).not.toContain(SORT);

    const stored = JSON.stringify(w.s());
    expect(stored).not.toContain(ACCOUNT);
    expect(stored).not.toContain(SORT);
    expect(stored).not.toContain('Jay Smith');
    expect(stored).not.toContain(RECIPIENT);
    expect(w.s().sendPayees).toHaveLength(1);
    expect(w.s().inbox.map((m) => m.text)).not.toContain(DETAILS);
    // The thread a model may read keeps the read-back without the holder's name, and no approval link.
    const thread = w.s().outbox.map((m) => m.text).join('\n');
    expect(thread).not.toContain('Jay Smith');
    expect(thread).not.toContain(LINK_URL);
  });

  it('a bad sort code is refused in one line and nothing is kept', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    // (Intent push, 20 Nov 2026: the good account number is kept, sealed like the rest of the draft, and only the sort code asked again.)
    expect(await w.say(`40-47 ${ACCOUNT} Jay Smith`)).toBe("Got the account number ending 7729. That sort code doesn't look right though: UK sort codes are 6 digits, like 12-34-56. Can you check it?");
    expect(JSON.stringify(w.s())).not.toContain(ACCOUNT);
  });

  it('no name with the numbers: one more question for the name', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    expect(await w.say(`40-47-84 ${ACCOUNT}`)).toBe("What name is on Jay's account?");
    expect(await w.say('Jay Smith')).toBe(readBack('£20'));
  });
});

describe('the page Plaid sends them back to', () => {
  it('/send/back says to head back to the chat, only with the switch on', async () => {
    const make = async (on: boolean) => {
      vi.unstubAllEnvs();
      const w = await world({ env: on ? {} : { SEND_MONEY_ENABLED: '' } });
      const app = asAdmin(fastify());
      await app.register(formbody);
      const env = { ...ADMIN_ENV, ...KEYS, ...(on ? { SEND_MONEY_ENABLED: '1' } : {}) };
      registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env, baseUrl: 'https://stash.test' });
      return app.inject({ method: 'GET', url: '/send/back' });
    };
    const on = await make(true);
    expect(on.statusCode).toBe(200);
    expect(on.body).toContain('Head back to your chat with Stash');
    expect((await make(false)).statusCode).toBe(404);
  });
});

describe('the payment calls\' own guard (owner answer 192, P3)', () => {
  it('refuses every call, before the network, unless SEND_MONEY_ENABLED is exactly "1"; only the payment paths and product', async () => {
    const { createPlaidPayments, paymentRequestProblem } = await import('../src/bank/plaidPayments');
    let calls = 0;
    const f = (async () => { calls += 1; return new Response('{}', { status: 200 }); }) as typeof fetch;
    const api = createPlaidPayments({ clientId: 'c', secret: 's', production: false }, f, { SEND_MONEY_ENABLED: '0' });
    await expect(api.createRecipient({ name: 'Jay Smith', sortCode: '404784', accountNumber: '31927729' })).rejects.toThrow(/REFUSED/);
    expect(calls).toBe(0);
    const on = { SEND_MONEY_ENABLED: '1' };
    expect(paymentRequestProblem('/payment_initiation/payment/create', {}, on)).toBeNull();
    expect(paymentRequestProblem('/transfer/create', {}, on)).toMatch(/not allowed/);
    expect(paymentRequestProblem('/link/token/create', { products: ['transactions'] }, on)).toMatch(/product/);
    expect(paymentRequestProblem('/link/token/create', { products: ['payment_initiation', 'transfer'] }, on)).toMatch(/product/);
    expect(paymentRequestProblem('/link/token/create', { products: ['payment_initiation'] }, on)).toBeNull();
  });
});

// ===========================================================================
// Owner, 17 Nov: one person saved with more than one account ("Muhammad Usman" at Chase, Monzo and Santander), a "Which …?" list to pick
// from, and "my payees" listing everyone saved.
describe('one name, more than one account', () => {
  const MU_CHASE = '60-84-07 12345678 Muhammad Usman';
  const MU_MONZO = '04-00-04 87654321 Muhammad Usman';
  const MU_SANTANDER = '09-01-28 11223344 Muhammad Usman';
  const ASK_MU = "What's Muhammad Usman's sort code, account number and the name on their account?";
  const OTHER = '\nTo pay a different account, send me its details instead.';
  const back = (amount: string, account: string) => `Send ${amount} to Muhammad Usman (${account})? Reply YES and I'll send you a link to approve it in your bank.`;
  /** Hardening B3: a NEW account's read-back: bank, sort code, last four, and the unchecked-name line. */
  const backNew = (amount: string, bank: string, sort: string, last4: string) => `Send ${amount} to Muhammad Usman (${bank}, sort code ${sort}, account ending ${last4})? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`;
  const WHICH = 'Which Muhammad Usman? Reply with a number:\n1. Chase account ending 5678\n2. Monzo account ending 4321\n3. Santander account ending 3344\nOr send me new details to pay a different account.';

  /** Chase saved first; Monzo added the same day from the read-back; Santander the next day. Three recipients at Plaid. */
  async function threeAccounts(w: World): Promise<void> {
    expect(await w.say('send £20 to Muhammad Usman')).toBe(ASK_MU);
    expect(await w.say(MU_CHASE)).toBe(backNew('£20', 'Chase', '60-84-07', '5678'));
    expect(await w.say('YES')).toBe(`Tap to approve the £20 to Muhammad Usman in your bank: ${LINK_URL}${UNTIL}${notice('Muhammad Usman')}`);
    expect(await w.say('send £10 to Muhammad Usman')).toBe(back('£10', 'Chase account ending 5678') + OTHER);
    expect(await w.say(MU_MONZO)).toBe(backNew('£10', 'Monzo', '04-00-04', '4321'));
    expect(await w.say('yes')).toContain('Tap to approve the £10 to Muhammad Usman');
    w.at('2026-11-17', '10:00');
    const ask = await w.say('send £5 to Muhammad Usman');
    expect(ask.startsWith('Which Muhammad Usman? Reply with a number:\n1. Chase account ending 5678\n2. Monzo account ending 4321\nOr send me')).toBe(true);
    expect(await w.say(MU_SANTANDER)).toBe(backNew('£5', 'Santander', '09-01-28', '3344'));
    expect(await w.say('YES')).toContain('Tap to approve the £5 to Muhammad Usman');
    await w.flush();
  }

  it('each account is kept beside the others; "Which Muhammad Usman?" lists them all and a number, bank or last four picks one', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '20' } }); // hardening B4: the count is a rolling 24 hours
    await threeAccounts(w);
    expect(w.s().sendPayees).toHaveLength(3);
    expect(w.paths('/payment_initiation/recipient/create')).toHaveLength(3);
    const made = w.paths().length;

    expect(await w.say('send £8 to muhammad usman')).toBe(WHICH);
    expect(await w.say('2')).toBe(back('£8', 'Monzo account ending 4321'));
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('the santander one')).toBe(back('£8', 'Santander account ending 3344'));
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('5678')).toBe(back('£8', 'Chase account ending 5678'));
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('first')).toBe(back('£8', 'Chase account ending 5678'));
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    // Nothing at Plaid until a YES.
    expect(w.paths()).toHaveLength(made);

    // The chosen account is the one paid, with its own recipient, and no new recipient is made.
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    await w.say('2');
    expect(await w.say('YES')).toBe(`Tap to approve the £8 to Muhammad Usman in your bank: ${LINK_URL}${UNTIL}`);
    expect(w.paths('/payment_initiation/recipient/create')).toHaveLength(3);
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(4);
  });

  it('an unclear pick gets one line (then gives up); cancel ends it; anything else is read as usual', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '20' } }); // hardening B4: the count is a rolling 24 hours
    await threeAccounts(w);
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('4')).toBe('Reply with a number from 1 to 3, or cancel.');
    expect(await w.say('9999')).toBe('Reply with a number from 1 to 3, or cancel.');
    expect(await w.say('7')).toBe("I'll leave it for now. Nothing was sent.");
    expect(w.s().flow).toBeUndefined();
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('no')).toBe('OK, nothing sent.');
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('how am I doing this week')).not.toContain('Muhammad');
    expect(w.s().flow?.type).not.toBe('send_money');
  });

  it('new details from the list are a fourth account; the same account again reuses the saved one', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '20' } }); // hardening B4: the count is a rolling 24 hours
    await threeAccounts(w);
    w.at('2026-11-18', '10:00');
    expect(await w.say('send £8 to Muhammad Usman')).toBe(WHICH);
    // The Monzo account again: no second recipient, nothing new saved.
    expect(await w.say(MU_MONZO)).toBe(back('£8', 'Monzo account ending 4321'));
    expect(await w.say('YES')).toContain('Tap to approve');
    expect(w.paths('/payment_initiation/recipient/create')).toHaveLength(3);
    expect(w.s().sendPayees).toHaveLength(3);
    // A Barclays account is new.
    expect(await w.say('send £3 to Muhammad Usman')).toBe(WHICH);
    expect(await w.say('20-00-00 55556666 Muhammad Usman')).toBe(backNew('£3', 'Barclays', '20-00-00', '6666'));
    expect(await w.say('YES')).toContain('Tap to approve');
    expect(w.s().sendPayees).toHaveLength(4);
  });

  it('the thread keeps the list and the read-back without any bank; numbers never in a reply or the store', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '20' } }); // hardening B4: the count is a rolling 24 hours
    await threeAccounts(w);
    await w.say('send £8 to Muhammad Usman');
    const kept = w.sent().at(-1)!;
    expect(kept).toBe('Which Muhammad Usman? Reply with a number:\n1. Account ending 5678\n2. Account ending 4321\n3. Account ending 3344\nOr send me new details to pay a different account.');
    await w.say('1');
    expect(w.sent().at(-1)).toBe(`Send £8 to Muhammad Usman (account ending 5678)? Reply YES and I'll send you a link to approve it in your bank.`);
    const store = JSON.stringify(w.s());
    for (const n of ['12345678', '87654321', '11223344', 'Santander', 'Chase', 'Monzo']) expect(store, n).not.toContain(n);
  });

  it('a bank typed beside the details names the account; a bank word inside the holder name does not', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '20' } }); // hardening B4: the count is a rolling 24 hours
    expect(await w.say('send £20 to Jay')).toBe(ASK_DETAILS);
    expect(await w.say(`${DETAILS}, HSBC`)).toBe(`Send £20 to Jay Smith (HSBC, sort code 40-47-84, account ending 7729)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`);
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(await w.say('send £20 to Jay')).toBe(ASK_DETAILS);
    expect(await w.say(`40-47-84 ${ACCOUNT} Jay Chase`)).toBe(`Send £20 to Jay Chase (sort code 40-47-84, account ending 7729)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`);
  });
});

describe('"my payees": everyone saved, one line each', () => {
  it('lists every account by name, with the bank when sure; none saved: one line; the switch off: never answered', async () => {
    const w = await world({ env: { SEND_MONEY_PER_DAY: '20' } }); // hardening B4: the count is a rolling 24 hours
    expect(await w.say('my payees')).toBe('You haven\'t saved anyone to pay yet. Try "send £20 to Jay".');
    await sendJay(w);
    await w.say('send £10 to Muhammad Usman');
    await w.say('60-84-07 12345678 Muhammad Usman');
    await w.say('YES');
    w.at('2026-11-17', '10:00'); // three a day at most
    await w.say('send £10 to Muhammad Usman');
    await w.say('04-00-04 87654321 Muhammad Usman');
    await w.say('YES');
    await w.flush();
    const list = 'People you can pay:\n\n• Jay: account ending 7729\n• Muhammad Usman: Chase account ending 5678\n• Muhammad Usman: Monzo account ending 4321';
    for (const t of ['list all the current payees I have', 'My payees', 'show me my payees', 'who can I pay?', 'list my saved payees', 'payees']) {
      expect(await w.say(t), t).toBe(list);
    }
    // The thread keeps it without the banks.
    expect(w.sent().at(-1)).toBe('People you can pay:\n\n• Jay: account ending 7729\n• Muhammad Usman: account ending 5678\n• Muhammad Usman: account ending 4321');
    // Asked while "Which …?" waits: answered. Fix round 2 (N3): that answer came after the question, so a bare "2" now closes it with one
    // line (send money closes on any later message); asked again, "2" picks as before.
    expect((await w.say('send £2 to Muhammad Usman')).startsWith('Which Muhammad Usman?')).toBe(true);
    expect(await w.say('my payees')).toBe(list);
    expect(await w.say('2')).toBe("I'd sent you something else since, so I haven't sent anything. Say it again if you still want to.");
    expect((await w.say('send £2 to Muhammad Usman')).startsWith('Which Muhammad Usman?')).toBe(true);
    expect(await w.say('2')).toBe(`Send £2 to Muhammad Usman (Monzo account ending 4321)? Reply YES and I'll send you a link to approve it in your bank.`);

    vi.unstubAllEnvs();
    const off = await world({ env: { SEND_MONEY_ENABLED: '' } });
    expect(await off.say('my payees')).not.toContain('pay yet');
  });
});

// ===========================================================================
// Intent push (20 Nov 2026, owner on the demo): the details typed in pieces are kept; no bank that can pay is said plainly and offered.
describe('intent push: details in pieces, no bank that can pay', () => {
  it('a good sort code beside a bad account number is kept; the account number then the name finish it', async () => {
    const w = await world();
    expect(await w.say('Send £20 to bruh')).toBe("What's Bruh's sort code, account number and the name on their account?");
    expect(await w.say('125423 12312332132')).toBe("Got the sort code 12-54-23. That account number doesn't look right though: UK account numbers are 8 digits. Can you check it?");
    expect(await w.say('12332123')).toMatch(/name on (?:their|the|Bruh's) account|What name/i);
    const back = await w.say('Bruh Smith');
    expect(back).toMatch(/^Send £20 to Bruh Smith \(sort code 12-54-23, account ending 2123\)/);
    expect(w.paths()).toEqual([]);
  });

  it('the account number first, then the sort code', async () => {
    const w = await world();
    await w.say('send £20 to bruh');
    expect(await w.say('12332123')).toBe("Got the account number ending 2123. What's the sort code? It's 6 digits, like 12-34-56.");
    expect(await w.say('12-54-23 Bruh Smith')).toMatch(/^Send £20 to Bruh Smith \(sort code 12-54-23, account ending 2123\)/);
  });

  it('no bank that can pay: one plain line with the offer; "yes" sends the link to add one', async () => {
    const w = await world({ link: 'none', env: { MULTI_BANK_ENABLED: '1' } });
    const no = await w.say('send £20 to Jay');
    expect(no).toMatch(/^To send money I need/);
    expect(no).toMatch(/Want me to send you a link/);
    const link = await w.say('yes please');
    expect(link).toMatch(/link/i);
    expect(link).toMatch(/https?:\/\//);
    expect(w.paths()).toEqual([]);
  });
});

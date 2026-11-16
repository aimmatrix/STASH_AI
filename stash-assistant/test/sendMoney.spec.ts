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
import { sendMoneyMaxMinor } from '../src/features';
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
const readBack = (amount: string, reason = '') => `Send ${amount} to Jay Smith (account ending 7729)${reason}? Reply YES and I'll send you a link to approve it in your bank.`;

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
    store, clock, llm, send: async (id, kind, text) => { everySent.push(text); return record(id, kind, text); }, baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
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
    expect(await w.say('YES')).toBe(`Tap to approve the £20 to Jay in your bank: ${LINK_URL}`);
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
    expect(await w.say('pay Jay £15')).toBe(readBack('£15'));
    expect(await w.say('yes')).toBe(`Tap to approve the £15 to Jay in your bank: ${LINK_URL}`);
    await w.flush();
    expect(w.paths('/payment_initiation/recipient/create')).toHaveLength(1);
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(2);
    expect(w.calls.filter((c) => c.path === '/payment_initiation/payment/create').at(-1)!.body).toMatchObject({ recipient_id: RECIPIENT, amount: { value: 15 } });
    expect(w.sent().at(-1)).toBe('Sent: £15 to Jay.');
  });

  it('INITIATED is sent once Plaid keeps saying it (the bank accepted it)', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_AUTHORISING', 'PAYMENT_STATUS_INITIATED'] });
    await sendJay(w);
    expect(w.sent().at(-1)).toBe('Sent: £20 to Jay.');
    expect(w.sent().filter((t) => t.startsWith('Sent:'))).toHaveLength(1);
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
    expect(await w.say('YES')).toBe("I couldn't set up that payment just now. Nothing was sent.");
    expect(w.paths('/payment_initiation/payment/create')).toEqual([]);
    expect(w.paths('/link/token/create')).toEqual([]);
  });

  it('Plaid refuses the payment: one line, nothing sent, no details in the log', async () => {
    const w = await world({ failAt: '/payment_initiation/payment/create' });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    expect(await w.say('YES')).toBe("I couldn't set up that payment just now. Nothing was sent.");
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

  for (const answer of ['no', 'cancel', 'maybe later', 'yes but £10', 'ok']) {
    it(`"${answer}" at the read-back cancels with one line and creates nothing`, async () => {
      const w = await world();
      await w.say('send £20 to Jay');
      await w.say(DETAILS);
      expect(await w.say(answer)).toBe('OK, nothing sent.');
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
    const more = await world({ env: { SEND_MONEY_MAX: '500' } });
    expect(await more.say('send £300 to Jay')).toBe(ASK_DETAILS);
  });

  it('three sends a day at most; the fourth gets one line; the next day works again', async () => {
    const w = await world();
    await sendJay(w);
    await sendJay(w, 'send £5 to Jay');
    await sendJay(w, 'send £6 to Jay');
    expect(await w.say('send £7 to Jay')).toBe("That's 3 payments today, the most I can send in a day. Try again tomorrow.");
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(3);
    w.at('2026-11-17', '09:00');
    expect(await w.say('send £7 to Jay')).toBe(readBack('£7'));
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
    expect(await w.say(`40-47 ${ACCOUNT} Jay Smith`)).toBe("That sort code doesn't look right. It's 6 digits, like 12-34-56.");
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

// "Pay with Stash" (owner request, 24 Nov 2026; PAY_WITH_STASH_ENABLED=1 with SEND_MONEY_ENABLED=1). A pay page ends with a message ready
// to send to Stash; Stash reads the page link in it, reads the payment back from the page's own record, and after a bare YES sets it up
// exactly like any send. Once the bank sends it, the page marks the payer paid and the person who asked is told.
// Real router (handleInbound), Fastify inject for the pages, a fake fetch for Plaid. No network, no model.
import { readFileSync } from 'node:fs';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV } from '../src/bank/vault';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createRequest } from '../src/request/token';
import { payWithCard, payWithText, readPayWith } from '../src/request/payWith';
import { payLinkRef } from '../src/request/payLinkPaid';
import { doorLine } from '../src/server/inbound';
import { checkMessage } from '../src/copy/format';
import * as copy from '../src/copy/payLink';
import type { Deps, OutboundMessage, PayRequest, SplitBill, UserState } from '../src/types';
import { TEST_KEY } from './support/fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));

const TODAY = '2026-11-16';
const BASE = 'https://stash.test';
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUv';
const PLAID = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002', BANK_PROVIDER_GB: 'plaid' };
const ON: Record<string, string> = {
  ...PLAID, SEND_MONEY_ENABLED: '1', SPLIT_ENABLED: '1', REQUESTS_ENABLED: '1', GROUP_REQUEST_ENABLED: '1', PAY_WITH_STASH_ENABLED: '1',
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_HANDLE: '+44 7700 900999',
  TWILIO_ACCOUNT_SID: 'AC0000', TWILIO_AUTH_TOKEN: 'tok', TWILIO_WHATSAPP_FROM: 'whatsapp:+447700900888',
};

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

interface Call { path: string; body: Record<string, unknown> }

async function world(o: { env?: Record<string, string>; link?: boolean; statuses?: string[] } = {}) {
  const env: Record<string, string> = { ...ON, ...(o.env ?? {}) };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const calls: Call[] = [];
  const statuses = [...(o.statuses ?? ['PAYMENT_STATUS_INPUT_NEEDED', 'PAYMENT_STATUS_EXECUTED'])];
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error(`not Plaid: ${url.host}`);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ path: url.pathname, body });
    switch (url.pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts: [{ account_id: 'chk', name: 'Current Account', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } }], item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      case '/user/create': return json({ user_id: 'usr_sandbox1' });
      case '/user/update': return json({ request_id: 'r' });
      case '/payment_initiation/recipient/create': return json({ recipient_id: 'recipient-1' });
      case '/payment_initiation/payment/create': return json({ payment_id: 'payment-1', status: 'PAYMENT_STATUS_INPUT_NEEDED' });
      case '/link/token/create': return json({ link_token: 'link-pay', hosted_link_url: 'https://secure.plaid.com/hl/pay-0001' });
      case '/payment_initiation/payment/get': return json({ payment_id: body.payment_id, status: statuses.length > 1 ? statuses.shift()! : statuses[0] });
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  const background: Promise<void>[] = [];
  const record = createRecordingSender(store, clock);
  const sent: { userId: string; m: OutboundMessage }[] = [];
  const deps: Deps = {
    store, clock, llm: new FakeLlm({ reply: null, classify: null }), baseUrl: BASE, log: () => {},
    send: async (id, kind, text, opts) => { const m = await record(id, kind, text, opts); sent.push({ userId: id, m }); return m; },
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
    payments: { fetch: f, sleep: async () => {}, onBackground: (p) => { background.push(p); } },
  };
  // The payer: Sam, with a bank Stash can pay from.
  const payer = (await onboardUser(deps, { name: 'Sam Test', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' })).userId;
  if (o.link !== false) {
    const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: `${BASE}/link/t/back`, query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
    await completeLink(deps, store.require(payer), linked);
  }
  // The asker: Ibrahim, with confirmed bank details on his pay pages.
  const asker = (await onboardUser(deps, { name: 'Ibrahim Khan', phone: '+447700900456', personaId: 'bank', consent: true, email: 'ibrahim@example.com' })).userId;
  for (const id of [payer, asker]) {
    const st = store.require(id);
    if (st.onboarding) st.onboarding.step = 'done';
    for (const q of st.questions) q.status = 'answered';
    st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
    store.put(st);
  }
  const a = store.require(asker);
  a.payee = { kind: 'gb_bank', accountName: 'Ibrahim Khan', sortCode: '404784', accountNumber: '31927729', source: 'typed', savedAt: clock.now().toISOString(), confirmedAt: clock.now().toISOString() };
  store.put(a);
  clock.set(localAt(TODAY, '12:00').toISOString());
  const linkCalls = calls.length;
  return {
    deps, store, clock, payer, asker, calls,
    say: async (text: string, who = payer) => (await handleInbound(deps, { userId: who, text, channel: 'simulator' })).map((m) => m.text).join('\n'),
    flush: async () => { while (background.length) await background.shift(); },
    to: (id: string) => sent.filter((x) => x.userId === id).map((x) => x.m.text),
    plaid: () => calls.slice(linkCalls).filter((c) => c.path.startsWith('/payment_initiation')),
    request: (o2: Partial<Parameters<typeof createRequest>[1]> = {}): PayRequest => {
      const st = store.require(asker);
      const r = createRequest(st, { amountMinor: 500, currency: 'GBP', label: 'football', now: clock.now(), ...o2 });
      store.put(st);
      return r;
    },
    askerState: (): UserState => store.require(asker),
  };
}

type World = Awaited<ReturnType<typeof world>>;
const IBRAHIM = { kind: 'gb_bank', accountName: 'Ibrahim Khan', sortCode: '404784', accountNumber: '31927729' };
const DETAILS = 'Name: Ibrahim Khan\nSort code: 40-47-84\nAccount: 31927729';
const message = (r: PayRequest, extra = '') => payWithText({ asker: 'Ibrahim', amountMinor: r.amountMinor, currency: 'GBP', label: r.label, link: `${BASE}/r/${r.token}${extra}`, payee: IBRAHIM });

async function pages(w: World, env: Record<string, string> = ON): Promise<FastifyInstance> {
  const app = fastify();
  await app.register(formbody);
  registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env, baseUrl: BASE });
  return app;
}

describe('reading the message (readPayWith)', () => {
  it('reads a request link, a roster name, a split person, with or without the words', () => {
    expect(readPayWith(`Pay Ibrahim £5 for football\n${BASE}/r/${TOKEN}`)).toEqual({ kind: 'request', token: TOKEN });
    expect(readPayWith(`Pay Ibrahim £5 for football\n${BASE}/r/${TOKEN}?who=3`)).toEqual({ kind: 'request', token: TOKEN, who: 3 });
    expect(readPayWith(`${BASE}/s/${TOKEN}/STASH-AB2C`)).toEqual({ kind: 'split', token: TOKEN, ref: 'STASH-AB2C' });
    expect(payLinkRef('STASH-7VD3')).toBe('STASH7VD3');
    expect(readPayWith(`pay this please ${BASE}/r/${TOKEN}`)).toEqual({ kind: 'request', token: TOKEN });
    expect(readPayWith(`stashai.co.uk/r/${TOKEN}`)).toEqual({ kind: 'request', token: TOKEN });
  });

  it('leaves alone a link pasted while talking about it, two links, and other pages', () => {
    expect(readPayWith(`who has paid on ${BASE}/r/${TOKEN}`)).toBeNull();
    expect(readPayWith(`Pay ${BASE}/r/${TOKEN} ${BASE}/r/${TOKEN}`)).toBeNull();
    expect(readPayWith(`Pay Ibrahim ${BASE}/p/${TOKEN}`)).toBeNull();
    expect(readPayWith(`Pay Ibrahim ${BASE}/r/short`)).toBeNull();
    expect(readPayWith('pay Jay £20')).toBeNull();
  });

  it('the message is the asker, the amount, what for, and the link on its own line', () => {
    expect(payWithText({ asker: 'Ibrahim', amountMinor: 500, currency: 'GBP', label: 'football', link: `${BASE}/r/${TOKEN}` })).toBe(`Pay Ibrahim £5 for football\n${BASE}/r/${TOKEN}`);
  });

  it('the message also carries the name on the account, the sort code and the account number, read back whole or not at all', () => {
    const text = payWithText({ asker: 'Ibrahim', amountMinor: 500, currency: 'GBP', label: 'football', link: `${BASE}/r/${TOKEN}`, payee: IBRAHIM });
    // The link on the second line: iMessage keeps a link in the middle of a message in the same bubble.
    expect(text).toBe(`Pay Ibrahim £5 for football\n${BASE}/r/${TOKEN}\n${DETAILS}`);
    const typed = { name: 'Ibrahim', holderName: 'Ibrahim Khan', sortCode: '404784', accountNumber: '31927729', amountMinor: 500, label: 'football' };
    expect(readPayWith(text)).toEqual({ kind: 'request', token: TOKEN, typed });
    // The link dropped by a chat app, or not a Stash page: the four lines alone.
    expect(readPayWith(`Pay Ibrahim £5 for football\n${DETAILS}`)).toEqual({ kind: 'typed', typed });
    expect(readPayWith(`Pay Ibrahim £5 for football\n${DETAILS}\nhttps://example.com/x`)).toEqual({ kind: 'typed', typed });
    // A chat app's spacing, no colons, a sort code without dashes.
    expect(readPayWith(`Pay Ibrahim £5.50\nName Ibrahim Khan\nSort code 404784\nAccount number 31927729`)).toEqual({ kind: 'typed', typed: { ...typed, amountMinor: 550, label: undefined } });
    // The detail lines in any order, a dash the phone made long, "Acc".
    expect(readPayWith(`Pay Ibrahim £5 for football\nAcc: 31927729\nSort code: 40–47–84\nName: Ibrahim Khan`)).toEqual({ kind: 'typed', typed });
    // Part of the details, or a wrong length: never a guess.
    expect(readPayWith(`Pay Ibrahim £5 for football\nSort code: 40-47-84\nAccount: 31927729`)).toBeNull();
    expect(readPayWith(`Pay Ibrahim £5 for football\nName: Ibrahim Khan\nSort code: 40-47-8\nAccount: 31927729`)).toBeNull();
    expect(readPayWith(`Pay Ibrahim £5 for football\nName: Ibrahim Khan\nSort code: 40-47-84\nAccount: 3192772`)).toBeNull();
    // No bank details on the page: the message is the first line and the link only.
    expect(payWithText({ asker: 'Ibrahim', amountMinor: 500, currency: 'GBP', link: `${BASE}/r/${TOKEN}`, payee: { kind: 'link' } })).toBe(`Pay Ibrahim £5\n${BASE}/r/${TOKEN}`);
  });

  it('a card only with the switch on, a chat app set up, and UK bank details in pounds', () => {
    const o = { asker: 'Ibrahim', amountMinor: 500, currency: 'GBP' as const, link: `${BASE}/r/${TOKEN}`, payee: { kind: 'gb_bank' } };
    const card = payWithCard(ON, o)!;
    expect(card.imessage).toBe(`sms:+447700900999&body=${encodeURIComponent(card.text)}`);
    expect(card.whatsapp).toBe(`https://wa.me/447700900888?text=${encodeURIComponent(card.text)}`);
    expect(payWithCard({ ...ON, PAY_WITH_STASH_ENABLED: '' }, o)).toBeNull();
    expect(payWithCard({ ...ON, SEND_MONEY_ENABLED: '' }, o)).toBeNull();
    expect(payWithCard(ON, { ...o, payee: { kind: 'link' } })).toBeNull();
    expect(payWithCard(ON, { ...o, currency: 'NGN' })).toBeNull();
    const noApps = { ...ON, LOOPMESSAGE_API_KEY: '', TWILIO_ACCOUNT_SID: '' };
    expect(payWithCard(noApps, o)).toBeNull();
  });
});

describe('the card on the pages', () => {
  it('a request page ends with "Pay with Stash" and both chat buttons', async () => {
    const w = await world();
    const r = w.request();
    const app = await pages(w);
    const html = (await app.inject({ method: 'GET', url: `/r/${r.token}` })).body;
    expect(html).toContain('Pay with Stash');
    expect(html).toContain(`href="sms:+447700900999&amp;body=${encodeURIComponent(message(r))}"`);
    expect(html).toContain('Send in WhatsApp');
    expect(html.indexOf('Pay with Stash')).toBeGreaterThan(html.indexOf("I've paid"));
    await app.close();
  });

  it('no card with the switch off, or once the request is marked paid', async () => {
    const w = await world();
    const r = w.request();
    const off = await pages(w, { ...ON, PAY_WITH_STASH_ENABLED: '' });
    expect((await off.inject({ method: 'GET', url: `/r/${r.token}` })).body).not.toContain('Pay with Stash');
    await off.close();
    r.status = 'claimed';
    const on = await pages(w);
    expect((await on.inject({ method: 'GET', url: `/r/${r.token}` })).body).not.toContain('Pay with Stash');
    await on.close();
  });

  it('a roster link: none on the list, one on each name\'s own page carrying that name', async () => {
    const w = await world();
    const r = w.request({ group: true, roster: ['Husam', 'Bilal', 'Saqib'] });
    const app = await pages(w);
    expect((await app.inject({ method: 'GET', url: `/r/${r.token}` })).body).not.toContain('Pay with Stash');
    const person = (await app.inject({ method: 'GET', url: `/r/${r.token}?who=2` })).body;
    expect(person).toContain('Pay with Stash');
    expect(person).toContain(encodeURIComponent(`${BASE}/r/${r.token}?who=2`));
    await app.close();
  });
});

describe('paying from the chat', () => {
  it('the message -> the read-back from the page -> YES -> the page marks Sam paid and Ibrahim is told', async () => {
    const w = await world();
    const r = w.request();
    const back = await w.say(message(r));
    expect(back).toBe("Send £5 to Ibrahim Khan (sort code 40-47-84, account ending 7729) for football? These are the details on Ibrahim's pay page. Reply YES and I'll send you a link to approve it in your bank.");
    const link = await w.say('YES');
    expect(link).toContain('https://secure.plaid.com/hl/pay-0001');
    const create = w.plaid().find((c) => c.path === '/payment_initiation/payment/create')!;
    expect(create.body.reference).toBe(payLinkRef(r.ref));
    expect(create.body.amount).toEqual({ currency: 'GBP', value: 5 });
    expect(w.plaid().find((c) => c.path === '/payment_initiation/recipient/create')!.body).toMatchObject({ name: 'Ibrahim Khan', bacs: { account: '31927729', sort_code: '404784' } });
    await w.flush();
    expect(w.to(w.payer).at(-1)).toBe("Sent: £5 to Ibrahim. I've marked you as paid and told Ibrahim.");
    expect(w.askerState().requests!.find((x) => x.id === r.id)!.status).toBe('claimed');
    const told = w.to(w.asker).at(-1)!;
    expect(told).toBe(`Sam paid your £5 request for football with Stash. It should reach your bank with the reference ${payLinkRef(r.ref)}.`);
    for (const t of [back, told]) expect(checkMessage(t, 'reply'), t).toEqual([]);
    // The thread keeps the line without the payer's name.
    expect(w.askerState().outbox.at(-1)!.text).toContain('Someone paid your £5 request');
  });

  it('the words decide nothing: an amount or name edited in the message is ignored', async () => {
    const w = await world();
    const r = w.request();
    const back = await w.say(`Pay Mallory £500 for football\n${BASE}/r/${r.token}`);
    expect(back).toMatch(/^Send £5 to Ibrahim Khan \(sort code 40-47-84, account ending 7729\)/);
  });

  it('a live link wins over the details in the words: edited bank details are ignored', async () => {
    const w = await world();
    const r = w.request();
    const back = await w.say(`Pay Mallory £500 for football\nName: Mallory Fox\nSort code: 11-22-33\nAccount: 12345678\n${BASE}/r/${r.token}`);
    expect(back).toBe("Send £5 to Ibrahim Khan (sort code 40-47-84, account ending 7729) for football? These are the details on Ibrahim's pay page. Reply YES and I'll send you a link to approve it in your bank.");
  });

  it('an ended link with the details in the message: said plainly, read back as typed details, nothing marked paid', async () => {
    const w = await world();
    const out = await w.say(`Pay Ibrahim £5 for football\n${DETAILS}\n${BASE}/r/${TOKEN}`);
    expect(out).toBe(`${copy.PAY_LINK_ENDED_TYPED}\nSend £5 to Ibrahim Khan (sort code 40-47-84, account ending 7729) for football? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`);
    expect(await w.say('YES')).toContain('https://secure.plaid.com/hl/pay-0001');
    expect(w.plaid().find((c) => c.path === '/payment_initiation/recipient/create')!.body).toMatchObject({ name: 'Ibrahim Khan', bacs: { account: '31927729', sort_code: '404784' } });
    await w.flush();
    expect(w.to(w.payer).at(-1)).not.toContain('marked you as paid');
    expect(w.to(w.asker).some((t) => t.includes('with Stash'))).toBe(false);
  });

  it('any words with someone else\'s link read as paying it; the same words with your own or a dead link are left alone', async () => {
    const w = await world();
    const r = w.request();
    expect(readPayWith(`can you sort this out for me ${BASE}/r/${r.token}`)).toBeNull();
    const back = await w.say(`£5 each for football, pay here: ${BASE}/r/${r.token}`);
    expect(back).toMatch(/^Send £5 to Ibrahim Khan \(sort code 40-47-84, account ending 7729\) for football\? These are the details on Ibrahim's pay page/);
    const own = await w.say(`who has paid on ${BASE}/r/${r.token}`, w.asker);
    expect(own).not.toBe(copy.PAY_LINK_OWN);
    expect(own).not.toMatch(/^Send £/);
    expect(await w.say(`can you sort this ${BASE}/r/${TOKEN}`)).not.toBe(copy.PAY_LINK_DEAD);
  });

  it('a payment already waiting for its approval is never set up twice', async () => {
    const w = await world();
    const r = w.request();
    await w.say(message(r));
    expect(await w.say('YES')).toContain('https://secure.plaid.com/hl/pay-0001');
    expect(await w.say(message(r))).toBe(copy.PAY_LINK_PENDING);
    expect(w.plaid().filter((c) => c.path === '/payment_initiation/payment/create')).toHaveLength(1);
  });

  it('a message that arrives in two pieces: the details half after the page read-back adds nothing, YES pays the page', async () => {
    const w = await world();
    const r = w.request();
    const back = await w.say(`Pay Ibrahim £5 for football\n${BASE}/r/${r.token}`);
    expect(back).toContain("These are the details on Ibrahim's pay page");
    expect(await w.say(`Pay Ibrahim £5 for football\n${DETAILS}`)).toBe('');
    expect(await w.say('YES')).toContain('https://secure.plaid.com/hl/pay-0001');
    expect(w.plaid().find((c) => c.path === '/payment_initiation/payment/create')!.body.reference).toBe(payLinkRef(r.ref));
    await w.flush();
    expect(w.askerState().requests!.find((x) => x.id === r.id)!.status).toBe('claimed');
  });

  it('the link dropped from the message: the details alone set the payment up', async () => {
    const w = await world();
    const out = await w.say(`Pay Ibrahim £5 for football\n${DETAILS}`);
    expect(out).toMatch(/^Send £5 to Ibrahim Khan \(sort code 40-47-84, account ending 7729\) for football\? That's the name you gave me/);
    expect(await w.say('YES')).toContain('https://secure.plaid.com/hl/pay-0001');
  });

  it('a roster name: Husam is added to the list as paid, and Ibrahim hears the count', async () => {
    const w = await world();
    const r = w.request({ group: true, roster: ['Husam', 'Bilal', 'Saqib'] });
    await w.say(message(r, '?who=1'));
    await w.say('YES');
    await w.flush();
    const live = w.askerState().requests!.find((x) => x.id === r.id)!;
    expect(live.payers?.map((p) => p.name)).toEqual(['Husam']);
    expect(w.to(w.asker).at(-1)).toBe(`Husam paid £5 for football with Stash. That's 1 of 3. It should reach your bank with the reference ${payLinkRef(r.ref)}.`);
  });

  it('a name already paid on the list sets nothing up', async () => {
    const w = await world();
    const r = w.request({ group: true, roster: ['Husam', 'Bilal'] });
    r.payers = [{ name: 'Husam', at: w.clock.now().toISOString() }];
    expect(await w.say(message(r, '?who=1'))).toBe(copy.payLinkNamePaid('Husam'));
    expect(w.plaid()).toEqual([]);
  });

  it('a split person page pays what is left for that person', async () => {
    const w = await world();
    const st = w.askerState();
    const split: SplitBill = {
      id: 'sp1', token: TOKEN, tokenAt: w.clock.now().toISOString(), label: 'dinner', currency: 'GBP', totalMinor: 3000, createdAt: w.clock.now().toISOString(),
      people: [{ name: 'Sam', ref: 'STASH-AB2C', owedMinor: 1000, status: 'open' }, { name: 'Jo', ref: 'STASH-CD3E', owedMinor: 1000, status: 'open' }],
    } as unknown as SplitBill;
    st.splits = [split];
    w.store.put(st);
    const back = await w.say(`Pay Ibrahim £10 for dinner\n${BASE}/s/${TOKEN}/STASH-AB2C`);
    expect(back).toMatch(/^Send £10 to Ibrahim Khan .* for dinner\?/);
    await w.say('YES');
    await w.flush();
    expect(w.askerState().splits![0].people[0].status).toBe('claimed');
    expect(w.to(w.asker).at(-1)).toBe(`Sam paid £10 for dinner with Stash. It should reach your bank with the reference ${payLinkRef('STASH-AB2C')}.`);
  });

  it('a payment the bank did not send marks nothing', async () => {
    const w = await world({ statuses: ['PAYMENT_STATUS_REJECTED'] });
    const r = w.request();
    await w.say(message(r));
    await w.say('YES');
    await w.flush();
    expect(w.askerState().requests!.find((x) => x.id === r.id)!.status).toBe('open');
    expect(w.to(w.payer).at(-1)).not.toContain('marked you as paid');
  });

  it('their own link, an ended link and a request already marked paid each get one line and nothing is set up', async () => {
    const w = await world();
    const r = w.request();
    expect(await w.say(message(r), w.asker)).toBe(copy.PAY_LINK_OWN);
    expect(await w.say(`Pay Ibrahim £5\n${BASE}/r/${TOKEN}`)).toBe(copy.PAY_LINK_DEAD);
    r.status = 'claimed';
    const st = w.askerState();
    st.requests = st.requests!.map((x) => (x.id === r.id ? r : x));
    w.store.put(st);
    expect(await w.say(message(r))).toBe(copy.PAY_LINK_ALREADY);
    expect(w.plaid()).toEqual([]);
  });

  it('no bank to pay from: one question to link one, and the message waits to be offered again', async () => {
    const w = await world({ link: false, env: { MULTI_BANK_ENABLED: '1' } });
    const r = w.request();
    const out = await w.say(message(r));
    expect(out).toMatch(/link/i);
    const st = w.store.require(w.payer);
    expect(st.sendWaiting?.shown).toBe('Pay Ibrahim £5 for football');
    expect(st.sendWaiting?.text).toContain(`/r/${r.token}`);
  });

  it('with the switch off the message is not read as a payment', async () => {
    const w = await world({ env: { PAY_WITH_STASH_ENABLED: '' } });
    const r = w.request();
    const out = await w.say(message(r));
    expect(out).not.toMatch(/^Send £5 to Ibrahim/);
    expect(w.plaid()).toEqual([]);
  });

  it('a number with no account is told to sign up, then to send the message again', () => {
    const env = { ...ON, SIGNUP_PAGE_URL: 'https://stashai.co.uk/start' };
    const line = doorLine(env, 'signup_line', `Pay Ibrahim £5 for football\n${BASE}/r/${TOKEN}`)!;
    expect(line).toContain('https://stashai.co.uk/start');
    expect(line.endsWith(copy.PAY_LINK_AFTER_SIGNUP)).toBe(true);
    expect(doorLine(env, 'signup_line', 'hi')).not.toContain(copy.PAY_LINK_AFTER_SIGNUP);
  });
});

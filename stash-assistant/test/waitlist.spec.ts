import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import {
  EARLY_ACCESS_PENCE, createCheckoutSession, signStripePayload, verifyStripeSignature, type CheckoutSession, type Fetch,
} from '../src/server/stripe';
import { createWaitlist, toWaitlistPhone, type Waitlist } from '../src/server/waitlist';
import { createStore } from '../src/store/store';

const dir = mkdtempSync(join(tmpdir(), 'stash-waitlist-'));
const webDir = join(dir, 'web');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const noop = async () => { throw new Error('not used'); };
const handlers = {
  onboard: noop, inbound: noop, view: () => { throw new Error('not used'); }, scenario: noop,
  setClock: noop, advanceClock: noop, reset: noop, setWhatsApp: () => {}, setIMessage: () => {},
} as unknown as AppHandlers;

const WHSEC = 'whsec_test_secret';
const env = { STRIPE_SECRET_KEY: 'sk_test_fake', STRIPE_WEBHOOK_SECRET: WHSEC, PUBLIC_BASE_URL: 'https://stash.example.test/' };

/** A fake Stripe: remembers the sessions it made and what was sent. */
function fakeStripe() {
  const sessions = new Map<string, CheckoutSession>();
  const calls: { method: string; url: string; body: URLSearchParams; headers: Record<string, string> }[] = [];
  let n = 0;
  let failNext = false;
  let failRefunds = false;
  const refunds: { pi: string; key: string }[] = [];
  const f: Fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: new URLSearchParams(String(init?.body ?? '')), headers: init?.headers as Record<string, string> });
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    if (failNext) { failNext = false; return json(401, { error: { message: 'Invalid API Key provided' } }); }
    if (method === 'POST' && url.endsWith('/refunds')) {
      if (failRefunds) return json(500, { error: { message: 'boom' } });
      const body = new URLSearchParams(String(init?.body));
      refunds.push({ pi: String(body.get('payment_intent')), key: (init?.headers as Record<string, string>)['Idempotency-Key'] });
      return json(200, { id: `re_${refunds.length}`, status: 'succeeded' });
    }
    if (method === 'POST' && url.endsWith('/checkout/sessions')) {
      const body = new URLSearchParams(String(init?.body));
      const id = `cs_test_fakeSession${String(++n).padStart(4, '0')}`;
      const s: CheckoutSession = {
        id, url: `https://checkout.stripe.com/c/pay/${id}`, status: 'open', payment_status: 'unpaid',
        amount_total: Number(body.get('line_items[0][price_data][unit_amount]')), currency: body.get('line_items[0][price_data][currency]'),
        client_reference_id: body.get('client_reference_id'), payment_intent: null, customer_details: null,
      };
      sessions.set(id, s);
      return json(200, s);
    }
    const m = url.match(/\/checkout\/sessions\/([^/?]+)$/);
    if (method === 'GET' && m) {
      const s = sessions.get(decodeURIComponent(m[1]));
      return s ? json(200, s) : json(404, { error: { message: 'No such checkout.session' } });
    }
    return json(404, { error: { message: 'unexpected call' } });
  };
  const pay = (id: string, email = 'sam@example.com') => {
    const s = sessions.get(id)!;
    Object.assign(s, { status: 'complete', payment_status: 'paid', payment_intent: `pi_${id.slice(-8)}`, customer_details: { email } });
    return s;
  };
  return { f, sessions, calls, pay, refunds, fail: () => { failNext = true; }, failRefunds: (on: boolean) => { failRefunds = on; } };
}

describe('toWaitlistPhone', () => {
  it.each([
    ['07700 900123', '+447700900123'],
    ['+44 7700 900123', '+447700900123'],
    ['+44 (0)7700 900123', '+447700900123'],
    ['0044 7700 900123', '+447700900123'],
    ['+1 415-523-8886', '+14155238886'],
  ])('%s -> %s', (raw, want) => expect(toWaitlistPhone(raw)).toBe(want));

  it.each(['', 'hello', '12345', '7700900123', '+0123456789', '+44 7700 900123 999999999'])('rejects %j', (raw) => {
    expect(toWaitlistPhone(raw)).toBeNull();
  });
});

describe('createWaitlist', () => {
  it('only gives a place in line once paid, and keeps it if told twice', () => {
    const w = createWaitlist();
    const a = w.start('+447700900123').entry;
    const b = w.start('+447700900456').entry;
    expect(w.start('+447700900123')).toEqual({ entry: a, alreadyPaid: false }); // same pending entry reused
    expect(a.position).toBeUndefined();
    expect(w.markPaid(b.id, { email: 'b@example.com', amount: 499, currency: 'gbp', paymentIntent: 'pi_b' })?.position).toBe(1);
    expect(w.markPaid(a.id, {})?.position).toBe(2);
    expect(w.markPaid(b.id, {})?.position).toBe(1);
    expect(w.start('+447700900456').alreadyPaid).toBe(true);
    expect(w.paidCount()).toBe(2);
  });

  it('takes a full refund off the list and lets the number pay again', () => {
    const w = createWaitlist();
    const a = w.start('+447700900123').entry;
    w.markPaid(a.id, { paymentIntent: 'pi_a' });
    expect(w.markRefunded('pi_a')?.status).toBe('refunded');
    expect(w.paidCount()).toBe(0);
    const again = w.start('+447700900123');
    expect(again.alreadyPaid).toBe(false);
    expect(again.entry.id).not.toBe(a.id);
  });

  it('survives a restart and drops entries from the old free list', () => {
    const file = join(dir, 'restart', 'waitlist.json');
    mkdirSync(join(dir, 'restart'), { recursive: true });
    writeFileSync(file, JSON.stringify({ entries: [{ phone: '+447700900999', joinedAt: '2026-11-08T12:00:00Z', position: 1 }] }));
    const w = createWaitlist({ file });
    const e = w.start('+447700900123', new Date('2026-11-08T12:00:00Z')).entry;
    w.attachSession(e.id, 'cs_test_abcdefghijkl');
    w.markPaid(e.id, { email: 'sam@example.com' }, new Date('2026-11-08T12:05:00Z'));
    const again = createWaitlist({ file });
    expect(again.paidCount()).toBe(1);
    expect(again.bySession('cs_test_abcdefghijkl')?.position).toBe(1);
    const saved = JSON.parse(readFileSync(file, 'utf8')).entries;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ phone: '+447700900123', status: 'paid', paidAt: '2026-11-08T12:05:00.000Z', email: 'sam@example.com' });
  });

  it('moves an unreadable file aside instead of overwriting it', () => {
    const file = join(dir, 'bad.json');
    writeFileSync(file, '{ not json');
    const warnings: string[] = [];
    const w = createWaitlist({ file, onWarn: (m) => warnings.push(m) });
    expect(warnings).toHaveLength(1);
    w.start('+447700900123');
    expect(existsSync(file)).toBe(true);
  });
});

describe('Stripe helpers', () => {
  it('verifies a signature Stripe would send, and nothing else', () => {
    const body = '{"type":"checkout.session.completed"}';
    const t = 1_762_600_000;
    const header = signStripePayload(body, WHSEC, t);
    expect(verifyStripeSignature(body, header, WHSEC, t * 1000)).toBe(true);
    expect(verifyStripeSignature(`${body} `, header, WHSEC, t * 1000)).toBe(false); // body changed
    expect(verifyStripeSignature(body, header, 'whsec_other', t * 1000)).toBe(false); // wrong secret
    expect(verifyStripeSignature(body, header, WHSEC, (t + 301) * 1000)).toBe(false); // too old
    expect(verifyStripeSignature(body, `t=${t},v1=deadbeef,${header.split(',')[1]}`, WHSEC, t * 1000)).toBe(true); // rolled secrets
    expect(verifyStripeSignature(body, undefined, WHSEC)).toBe(false);
    expect(verifyStripeSignature(body, 'garbage', WHSEC)).toBe(false);
  });

  it('asks Stripe for a £4.99 one-off with no phone number in it', async () => {
    const s = fakeStripe();
    await createCheckoutSession({ secretKey: 'sk_test_fake' }, { entryId: 'e1', baseUrl: 'https://x.test', attempt: 0 }, s.f);
    const { body, headers } = s.calls[0];
    expect(headers.Authorization).toBe('Bearer sk_test_fake');
    expect(headers['Idempotency-Key']).toBe('waitlist-e1-0');
    expect(body.get('mode')).toBe('payment');
    expect(body.get('line_items[0][price_data][unit_amount]')).toBe('499');
    expect(body.get('line_items[0][price_data][currency]')).toBe('gbp');
    expect(body.get('success_url')).toBe('https://x.test/waitlist?paid={CHECKOUT_SESSION_ID}');
    expect(body.get('cancel_url')).toBe('https://x.test/waitlist?cancelled=1');
    expect([...body.values()].join(' ')).not.toMatch(/\+44|7700/);
  });

  it('the page shows the price Stripe charges', () => {
    const html = readFileSync(fileURLToPath(new URL('../web/waitlist.html', import.meta.url)), 'utf8');
    const shown = `£${(EARLY_ACCESS_PENCE / 100).toFixed(2)}`;
    expect(html).toContain(shown);
    expect(html.match(/£\d+\.\d\d/g)?.every((p) => p === shown)).toBe(true);
  });
});

describe('paid waitlist API', () => {
  let app: FastifyInstance;
  let w: Waitlist;
  let s: ReturnType<typeof fakeStripe>;
  const logs: string[] = [];

  async function boot(e: Record<string, string> = env) {
    w = createWaitlist();
    s = fakeStripe();
    app = await buildServer({
      // (Production readiness R5-6: the in-app checkout exists only with WAITLIST_CHECKOUT_ENABLED=1.)
      store: createStore(), clock: createClock('2026-11-09T09:00:00.000Z'), handlers, env: { WAITLIST_CHECKOUT_ENABLED: '1', ...e }, webDir,
      waitlist: w, stripeFetch: s.f, log: (l) => logs.push(l),
    });
  }
  beforeEach(async () => { logs.length = 0; await boot(); });

  const checkout = (phone: unknown) => app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone } as object });
  const confirm = (id: string) => app.inject({ method: 'GET', url: `/api/waitlist/checkout/${id}` });
  const webhook = (event: unknown, secret = WHSEC) => {
    const body = JSON.stringify(event);
    return app.inject({
      method: 'POST', url: '/webhooks/stripe', payload: body,
      headers: { 'content-type': 'application/json', 'stripe-signature': signStripePayload(body, secret, Math.floor(Date.now() / 1000)) },
    });
  };

  it('opens checkout, then confirms the payment on return without a webhook', async () => {
    const res = await checkout('07700 900123');
    expect(res.statusCode).toBe(200);
    const { url } = res.json();
    expect(url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    expect(res.body).not.toContain('7700');
    const id = [...s.sessions.keys()][0];
    expect(s.calls[0].body.get('success_url')).toBe('https://stash.example.test/waitlist?paid={CHECKOUT_SESSION_ID}');

    expect((await confirm(id)).json()).toEqual({ status: 'pending' });
    s.pay(id);
    const done = await confirm(id);
    expect(done.json()).toEqual({ status: 'paid', position: 1 });
    expect(done.body).not.toContain('example.com');
    expect(w.bySession(id)).toMatchObject({ status: 'paid', email: 'sam@example.com', amount: 499, currency: 'gbp' });
  });

  it('keeps which app they were looking at, and ignores anything else', async () => {
    await app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone: '07700 900123', channel: 'imessage' } });
    await app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone: '07700 900456', channel: 'sms' } });
    const [a, b] = [...s.sessions.keys()].map((id) => w.bySession(id));
    expect(a?.channel).toBe('imessage');
    expect(b?.channel).toBeUndefined();
  });

  it("answers every number the same way: a paid number gets a checkout too (SRV-3)", async () => {
    await checkout('07700 900123');
    const id = [...s.sessions.keys()][0];
    s.pay(id);
    await confirm(id);
    const again = await checkout('+44 7700 900123');
    const fresh = await checkout('07700 900456');
    expect(again.statusCode).toBe(200);
    expect(Object.keys(again.json())).toEqual(['url']);
    expect(Object.keys(again.json())).toEqual(Object.keys(fresh.json()));
    expect(again.body).not.toContain('already');
    expect(s.sessions.size).toBe(3);
  });

  it('a repeat payment on a paid number is refunded automatically and the entry is left as it was (SRV-3)', async () => {
    await checkout('07700 900123');
    const first = [...s.sessions.keys()][0];
    const paid = s.pay(first);
    await webhook({ id: 'evt_first', type: 'checkout.session.completed', data: { object: paid } });
    const before = structuredClone(w.bySession(first));
    expect(before).toMatchObject({ status: 'paid', position: 1, paymentIntent: paid.payment_intent });

    await checkout('07700 900123');
    const second = [...s.sessions.keys()][1];
    // The fresh link's success page answers from Stripe, not from the entry: holding the link tells nobody the number already paid.
    expect((await confirm(second)).json()).toEqual({ status: 'pending' });

    const repeat = s.pay(second, 'other@example.com');
    await webhook({ id: 'evt_second', type: 'checkout.session.completed', data: { object: repeat } });
    expect(s.refunds).toEqual([{ pi: repeat.payment_intent, key: `waitlist-repeat-refund-${repeat.payment_intent}` }]);
    const refundCall = s.calls.find((c) => c.url.endsWith('/refunds'))!;
    expect(refundCall.body.get('reason')).toBe('duplicate');
    expect(logs.some((l) => /^OPERATOR: waitlist entry .+ paid a second time; the second payment was refunded automatically$/.test(l))).toBe(true);

    // Same page as a first payment; the entry keeps its place, email and payment.
    expect((await confirm(second)).json()).toEqual({ status: 'paid', position: 1 });
    const after = w.bySession(first)!;
    expect({ ...after, repeatSessions: undefined, repeatRefunds: undefined }).toEqual({ ...before, repeatSessions: undefined, repeatRefunds: undefined });
    expect(after.email).toBe('sam@example.com');
    expect(w.paidCount()).toBe(1);
    expect(s.refunds).toHaveLength(1); // the success page asking again does not refund twice

    // Our own refund coming back as charge.refunded does not take the real place away.
    await webhook({ id: 'evt_refund', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: repeat.payment_intent } } });
    expect(w.bySession(first)?.status).toBe('paid');
  });

  it('a failed repeat refund is an OPERATOR line and is tried again when asked again (SRV-3)', async () => {
    await checkout('07700 900123');
    const first = [...s.sessions.keys()][0];
    await webhook({ id: 'evt_a', type: 'checkout.session.completed', data: { object: s.pay(first) } });
    await checkout('07700 900123');
    const second = [...s.sessions.keys()][1];
    const repeat = s.pay(second);
    s.failRefunds(true);
    const res = await webhook({ id: 'evt_b', type: 'checkout.session.completed', data: { object: repeat } });
    expect(res.statusCode).toBe(200);
    expect(logs.some((l) => /^OPERATOR: .+ automatic refund failed .+refund it in the Stripe dashboard$/.test(l))).toBe(true);
    expect(s.refunds).toHaveLength(0);
    s.failRefunds(false);
    expect((await confirm(second)).json()).toEqual({ status: 'paid', position: 1 });
    expect(s.refunds.map((r) => r.pi)).toEqual([repeat.payment_intent]);
  });

  it('a second try before paying reuses the entry with a fresh session', async () => {
    await checkout('07700 900123');
    await checkout('07700 900123');
    expect(s.sessions.size).toBe(2);
    expect(s.calls.map((c) => c.headers['Idempotency-Key'])).toEqual([
      expect.stringMatching(/-0$/), expect.stringMatching(/-1$/),
    ]);
    const [a, b] = [...s.sessions.keys()];
    expect(w.bySession(a)?.id).toBe(w.bySession(b)?.id);
  });

  it('marks paid from a signed webhook, and ignores unsigned ones', async () => {
    await checkout('07700 900123');
    const id = [...s.sessions.keys()][0];
    const event = { type: 'checkout.session.completed', data: { object: s.pay(id) } };

    const forged = await webhook(event, 'whsec_wrong');
    expect(forged.statusCode).toBe(400);
    expect(w.paidCount()).toBe(0);

    const ok = await webhook(event);
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ received: true });
    expect(w.bySession(id)?.position).toBe(1);
    expect((await webhook(event)).statusCode).toBe(200); // Stripe retries: still place 1
    expect(w.bySession(id)?.position).toBe(1);
    expect((await confirm(id)).json()).toEqual({ status: 'paid', position: 1 });
  });

  it("won't count a session for less than the early-access price", async () => {
    await checkout('07700 900123');
    const id = [...s.sessions.keys()][0];
    const cheap = { ...s.pay(id), amount_total: 1 };
    await webhook({ type: 'checkout.session.completed', data: { object: cheap } });
    expect(w.paidCount()).toBe(0);
  });

  it('a full refund takes them off the list', async () => {
    await checkout('07700 900123');
    const id = [...s.sessions.keys()][0];
    const paid = s.pay(id);
    await webhook({ type: 'checkout.session.completed', data: { object: paid } });
    await webhook({ type: 'charge.refunded', data: { object: { refunded: true, payment_intent: paid.payment_intent } } });
    expect((await confirm(id)).json()).toEqual({ status: 'refunded' });
  });

  it('explains bad numbers, unknown payments, Stripe failures and missing keys in one line', async () => {
    expect((await checkout('my number')).json()).toEqual({ error: 'Enter your mobile number, like 07700 900123.' });
    expect((await checkout(undefined)).json()).toEqual({ error: 'Please send your mobile number.' });
    expect((await confirm('cs_test_doesNotExist123')).statusCode).toBe(404);
    expect((await confirm('not-a-session')).statusCode).toBe(404);

    s.fail();
    const down = await checkout('07700 900123');
    expect(down.statusCode).toBe(502);
    expect(down.json()).toEqual({ error: "Payments aren't working right now. Try again in a minute." });
    expect(logs.some((l) => l.includes('Invalid API Key'))).toBe(true);

    await boot({});
    const off = await checkout('07700 900123');
    expect(off.statusCode).toBe(503);
    expect(off.json()).toEqual({ error: "Payments aren't switched on yet." });
    expect((await webhook({ type: 'x' })).statusCode).toBe(503);
  });

  it('other JSON routes still parse normally next to the raw webhook route', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone: 'nope' } });
    expect(res.statusCode).toBe(400); // parsed as JSON, then refused by validation, not "not valid JSON"
    expect(res.json().error).toBe('Enter your mobile number, like 07700 900123.');
  });

  it('UK only (24 Nov 2026): a non-UK number gets no checkout', async () => {
    for (const phone of ['+1 201 555 0123', '+234 803 123 4567', '+33 6 12 34 56 78']) {
      const res = await app.inject({ method: 'POST', url: '/api/waitlist/checkout', payload: { phone } });
      expect(res.statusCode, phone).toBe(400);
      expect(res.json().error).toBe('Stash is UK only for now. Enter a UK mobile number, like 07700 900123.');
    }
  });

  it('serves the waitlist page', async () => {
    const pageDir = join(dir, 'pages');
    mkdirSync(pageDir, { recursive: true });
    writeFileSync(join(pageDir, 'waitlist.html'), '<h1>waitlist</h1>');
    const a = await buildServer({ store: createStore(), clock: createClock(), handlers, env: { ...env, WAITLIST_CHECKOUT_ENABLED: '1' }, webDir: pageDir, waitlist: createWaitlist() });
    const res = await a.inject({ method: 'GET', url: '/waitlist' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toContain('waitlist');
    await a.close();
  });
});

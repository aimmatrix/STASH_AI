// Task 6.2: analytics events. What an event may hold, where it is kept, that each action is counted exactly once (through the real
// router, scheduler, Twilio webhook and Stripe webhook, over a simulated week), that a failure to count never changes what a person
// is told, and that the metrics script reads them back.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, onTestFinished } from 'vitest';
import { DEFAULT_MONTHLY_MINOR, NG_MONTHLY_DEFAULT_KOBO } from '../src/billing/price';
import { cleanProps, EVENT_NAMES, EVENT_PROPS, pseudonym, track } from '../src/analytics';
import { createDemoBank } from '../src/bank';
import { handleStripeEvent } from '../src/billing/stripeEvents';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { createRealClock } from '../src/clock';
import { createLogSinks } from '../src/log';
import { tickAll } from '../src/scheduler/scheduler';
import { createTicker } from '../src/scheduler/ticker';
import { receiveInbound } from '../src/server/inbound';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { signStripePayload } from '../src/server/stripe';
import { createWaitlist } from '../src/server/waitlist';
import { createSqliteStore, readEventsFromFile, loadSqlite, type SqliteStore } from '../src/store/sqlite';
import { removeUser } from '../src/brain/identity';
import { handleInbound } from '../src/brain/router';
import { createSender } from '../src/transport';
import { markPaid } from '../src/brain/trial';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { computeSignature } from '../src/transport/twilio';
import type { AnalyticsEvent, AnalyticsEventName, Deps, Store, UserState } from '../src/types';

const dirs: string[] = [];
const tmp = (): string => { const d = mkdtempSync(join(tmpdir(), 'stash-analytics-')); dirs.push(d); return d; };
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

const KEY = { STORE_KEY: '8f1c2d3e4a5b60718293a4b5c6d7e8f9a0b1c2d3e4f5061728394a5b6c7d8e9f' };
const SIM: Record<string, string | undefined> = { SIMULATOR: '1' };
const NOW = '2026-11-09T09:00:00.000Z';
const HEX32 = /^[0-9a-f]{32}$/;

const base = (over: Partial<Parameters<Store['recordEvent']>[0]> = {}) => ({
  name: 'signed_up' as AnalyticsEventName, at: NOW, userId: 'u_AAAAAAAAAAAAAAAAAAAAAA', country: 'GB' as const, channel: 'whatsapp' as const, props: {}, ...over,
});

const stores: [string, () => Store][] = [
  ['the JSON store', () => createStore()],
  ['the SQLite store', () => createSqliteStore({ file: null, env: SIM })],
];

// =====================================================================================================================
describe('1. what an event may hold', () => {
  it('has the twelve events, and each may carry only the few plain properties listed for it', () => {
    expect([...EVENT_NAMES].sort()).toEqual(['bank_linked', 'cancelled', 'deleted', 'first_budget_sent', 'inbound_message', 'paid', 'question_answered', 'review_sent', 'signed_up', 'started', 'stopped', 'trial_ended', 'turn']);
    for (const name of EVENT_NAMES) expect(EVENT_PROPS[name].length).toBeLessThanOrEqual(name === 'turn' ? 4 : 2);
  });

  it('drops a property that is not listed, and a value that is not a plain word, a whole number or a boolean (the safe direction: leave it out)', () => {
    expect(cleanProps('question_answered', { kind: 'unknown_merchant', merchant: 'TESCO', amount: 1250 })).toEqual({ kind: 'unknown_merchant' });
    expect(cleanProps('question_answered', { kind: 'Tesco Stores 3317' })).toEqual({});
    expect(cleanProps('question_answered', { kind: 'a@b.co' })).toEqual({});
    expect(cleanProps('question_answered', { kind: '+447700900123' })).toEqual({});
    expect(cleanProps('paid', { trial_day: 3, subscription: 'sub_123' })).toEqual({ trial_day: 3 });
    expect(cleanProps('paid', { trial_day: 3.5 })).toEqual({});
    expect(cleanProps('paid', { trial_day: -1 })).toEqual({});
    expect(cleanProps('paid', { trial_day: Number.NaN })).toEqual({});
    expect(cleanProps('cancelled', { at_period_end: true })).toEqual({ at_period_end: true });
    expect(cleanProps('stopped', { anything: 'x' })).toEqual({});
  });

  it('the user key is a keyed hash: not the id, not a phone, and different under a different key', () => {
    const k1 = Buffer.from('k'.repeat(32));
    const k2 = Buffer.from('j'.repeat(32));
    const legacy = 'u_447700900123';
    const a = pseudonym(k1, legacy);
    expect(a).toMatch(HEX32);
    expect(a).not.toContain('7700900123');
    expect(pseudonym(k1, legacy)).toBe(a);
    expect(pseudonym(k2, legacy)).not.toBe(a);
    expect(pseudonym(k1, 'u_other')).not.toBe(a);
  });
});

// =====================================================================================================================
describe.each(stores)('2. %s keeps events', (_name, make) => {
  it('saves an event under a pseudonym (never the user id), lists oldest first, and a once-only key counts once', () => {
    const s = make();
    expect(s.recordEvent(base({ once: 'signed_up' }))).toBe(true);
    expect(s.recordEvent(base({ once: 'signed_up' }))).toBe(false);
    expect(s.recordEvent(base({ name: 'bank_linked', props: { provider: 'truelayer' }, at: '2026-11-09T09:05:00.000Z', once: 'bank_linked' }))).toBe(true);
    expect(s.recordEvent(base({ name: 'inbound_message', at: '2026-11-09T09:06:00.000Z' }))).toBe(true);
    expect(s.recordEvent(base({ name: 'inbound_message', at: '2026-11-09T09:07:00.000Z' }))).toBe(true); // no key: every one counts
    const list = s.listEvents();
    expect(list.map((e) => e.name)).toEqual(['signed_up', 'bank_linked', 'inbound_message', 'inbound_message']);
    expect(list[1]).toMatchObject({ country: 'GB', channel: 'whatsapp', props: { provider: 'truelayer' } });
    for (const e of list) {
      expect(e.user).toMatch(HEX32);
      expect(JSON.stringify(e)).not.toContain('u_AAAA');
    }
    expect(new Set(list.map((e) => e.user)).size).toBe(1); // the same person under the same key
  });

  it('the same key is once-only per person and per event, not across them', () => {
    const s = make();
    expect(s.recordEvent(base({ once: 'x' }))).toBe(true);
    expect(s.recordEvent(base({ userId: 'u_BBBBBBBBBBBBBBBBBBBBBB', once: 'x' }))).toBe(true); // another person
    expect(s.recordEvent(base({ name: 'paid', once: 'x' }))).toBe(true); // another event
    expect(s.listEvents()).toHaveLength(3);
  });

  it('a list is a copy: changing it changes nothing stored', () => {
    const s = make();
    s.recordEvent(base({ props: { } }));
    const first = s.listEvents();
    first[0].props.leak = 'x';
    first.pop();
    expect(s.listEvents()).toHaveLength(1);
    expect(s.listEvents()[0].props).toEqual({});
  });

  it('answers a health ping', () => {
    expect(make().ping?.()).toBe(true);
  });
});

describe('3. the SQLite events table', () => {
  const open: SqliteStore[] = [];
  afterAll(() => { for (const s of open) { try { s.close(); } catch { /* closed */ } } });
  const sqlite = (file: string, env: Record<string, string | undefined> = KEY): SqliteStore => {
    const s = createSqliteStore({ file, env });
    open.push(s);
    return s;
  };

  it('survives a restart, and a once-only key used before the restart is still used (a replay after a restart adds nothing)', () => {
    const file = join(tmp(), 'a.sqlite');
    const a = sqlite(file);
    expect(a.recordEvent(base({ userId: 'u_447700900123', once: 'signed_up' }))).toBe(true);
    a.close();
    const b = sqlite(file);
    expect(b.listEvents()).toHaveLength(1);
    expect(b.recordEvent(base({ userId: 'u_447700900123', once: 'signed_up' }))).toBe(false);
    expect(b.listEvents()).toHaveLength(1);
    // The same person gets the same pseudonym after the restart (the key comes from STORE_KEY).
    b.recordEvent(base({ userId: 'u_447700900123', name: 'paid' }));
    expect(new Set(b.listEvents().map((e) => e.user)).size).toBe(1);
  });

  it('the file holds no phone number (an id made from one is hashed), no user id and no text, and is readable without STORE_KEY', () => {
    const dir = tmp();
    const file = join(dir, 'b.sqlite');
    const s = sqlite(file);
    s.recordEvent(base({ userId: 'u_447700900123', once: 'signed_up', props: { flow: 'bank' } }));
    s.recordEvent(base({ userId: 'u_447700900123', name: 'paid', props: { trial_day: 2 }, once: 'paid:sub_SECRETSUBSCRIPTION' }));
    s.flush();
    const bytes = Buffer.concat(readdirSync(dir).filter((f) => f.startsWith('b.sqlite')).map((f) => readFileSync(join(dir, f)))).toString('latin1');
    expect(bytes).not.toContain('447700900123');
    expect(bytes).not.toContain('u_447700900123');
    expect(bytes).not.toContain('SECRETSUBSCRIPTION');
    expect(bytes).toContain('signed_up'); // the event names are in the clear on purpose
    // Read with no key and no lock, while the store is still open.
    const events = readEventsFromFile(file);
    expect(events.map((e) => e.name)).toEqual(['signed_up', 'paid']);
    expect(events[1].props).toEqual({ trial_day: 2 });
  });

  it('ANALYTICS_KEY changes the pseudonyms, and a key that is too short is ignored with a warning', () => {
    const warnings: string[] = [];
    const withKey = createSqliteStore({ file: null, env: { ...SIM, ANALYTICS_KEY: 'a-long-enough-analytics-key' } });
    const plain = createSqliteStore({ file: null, env: SIM });
    const short = createSqliteStore({ file: null, env: { ...SIM, ANALYTICS_KEY: 'tiny-key-7' }, onWarn: (m) => warnings.push(m) });
    for (const s of [withKey, plain, short]) s.recordEvent(base());
    expect(withKey.listEvents()[0].user).not.toBe(plain.listEvents()[0].user);
    expect(short.listEvents()[0].user).toBe(plain.listEvents()[0].user); // fell back to the derived key
    expect(warnings).toEqual([expect.stringContaining('ANALYTICS_KEY is too short')]);
    expect(warnings.join('')).not.toContain('tiny-key-7'); // the value is never echoed
  });

  it('a database made before this task (no events table) reads as having no events, and gets the table when the store opens it', () => {
    const file = join(tmp(), 'old.sqlite');
    const { DatabaseSync } = loadSqlite();
    const raw = new DatabaseSync(file);
    raw.exec('CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT NOT NULL) STRICT;');
    raw.close();
    expect(readEventsFromFile(file)).toEqual([]);
    const s = sqlite(file, SIM);
    expect(s.recordEvent(base())).toBe(true);
  });
});

// =====================================================================================================================
// 4. a simulated week
// =====================================================================================================================
const WHSEC = 'whsec_week_test';
const TW_TOKEN = 'twilio-week-test-token';
const BASE_URL = 'https://stash.test';
const PHONES = { a: '+447700900101', b: '+447700900102', c: '+447700900103', d: '+447700900104' };
const NO_FEED = { everyday: false } as const;
const day = (d: number, hhmm: string): string => `2026-11-${String(d).padStart(2, '0')}T${hhmm}:00.000Z`; // GMT: London time is UTC in November

interface Week {
  store: SqliteStore;
  deps: Deps;
  at: (iso: string) => void;
  tick: (iso: string) => Promise<void>;
  /** Every instant ticked, in order (a restarted scheduler replays them). */
  ticked: string[];
  text: (who: keyof typeof PHONES, body: string) => Promise<void>;
  replayText: () => Promise<number>;
  stripe: (event: Record<string, unknown>) => Promise<{ status: number }>;
  id: (who: keyof typeof PHONES) => string;
  lines: string[];
  sent: { inbound: number };
  app: Awaited<ReturnType<typeof buildServer>>;
}

async function week(): Promise<Week> {
  let t = new Date(day(9, '09:00')).getTime();
  const store = createSqliteStore({ file: null, env: SIM });
  const clock = createRealClock(() => new Date(t));
  const lines: string[] = [];
  const sinks = createLogSinks({ simulator: false, now: () => new Date(t), out: (l) => lines.push(l) });
  const deps: Deps = {
    store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE_URL, log: sinks.log, guardLog: sinks.guardLog,
  };
  const env = {
    TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TW_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', PUBLIC_BASE_URL: BASE_URL,
    ALLOWED_WHATSAPP_NUMBERS: Object.values(PHONES).join(','), STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: WHSEC,
  };
  const handlers = {
    inbound: (i: { phone?: string; userId?: string; text: string; channel: 'whatsapp' | 'imessage' | 'simulator' }) => receiveInbound(deps, { flushHeld: async () => 0 }, i),
  } as unknown as AppHandlers;
  const app = await buildServer({
    store, clock, handlers, env, webDir: '/nonexistent', log: sinks.log, waitlist: createWaitlist(), now: () => t,
    onStripeEvent: (e) => handleStripeEvent(deps, {}, e),
  });
  let sid = 0;
  const sent = { inbound: 0 };
  const ticked: string[] = [];
  let lastSid: { who: keyof typeof PHONES; body: string; sid: string } | undefined;
  const post = (who: keyof typeof PHONES, body: string, messageSid: string) => {
    const p = { From: `whatsapp:${PHONES[who]}`, To: 'whatsapp:+14155238886', Body: body, MessageSid: messageSid, NumMedia: '0' };
    return app.inject({
      method: 'POST', url: '/webhooks/twilio',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TW_TOKEN, `${BASE_URL}/webhooks/twilio`, p) },
      payload: new URLSearchParams(p).toString(),
    });
  };
  return {
    store, deps, app, lines, sent, ticked,
    at: (iso) => { t = new Date(iso).getTime(); },
    tick: async (iso) => { ticked.push(iso); t = new Date(iso).getTime(); await tickAll(deps, new Date(iso), NO_FEED); },
    text: async (who, body) => {
      const messageSid = `SM${++sid}`;
      lastSid = { who, body, sid: messageSid };
      const existed = store.findByPhone(PHONES[who]) !== undefined;
      const r = await post(who, body, messageSid);
      expect(r.statusCode).toBe(200);
      if (existed) sent.inbound += 1; // every text from a person Stash knows is recorded, whatever it then does with it
    },
    replayText: async () => {
      if (!lastSid) throw new Error('no text to replay');
      const r = await post(lastSid.who, lastSid.body, lastSid.sid); // the same MessageSid: Twilio's retry
      return r.statusCode;
    },
    stripe: async (event) => {
      const raw = JSON.stringify(event);
      const r = await app.inject({
        method: 'POST', url: '/webhooks/stripe', payload: raw,
        headers: { 'content-type': 'application/json', 'stripe-signature': signStripePayload(raw, WHSEC, Math.floor(Date.now() / 1000)) },
      });
      return { status: r.statusCode };
    },
    id: (who) => store.findByPhone(PHONES[who])!.profile.userId,
  };
}

const counts = (events: AnalyticsEvent[]): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const e of events) out[e.name] = (out[e.name] ?? 0) + 1;
  return out;
};
let evSeq = 0;
const stripeEvent = (type: string, object: Record<string, unknown>, created: number) => ({ id: `evt_week_${++evSeq}`, type, created, data: { object } });
const unix = (iso: string) => Math.floor(Date.parse(iso) / 1000);

describe('4. events fire once each in a simulated week', () => {
  it('sign-up, bank link, first budget, answers, texts, Sunday review, trial end, payment; one person who STOPs, one who cancels, one who deletes', { timeout: 30_000 }, async () => {
    const w = await week();
    const { deps, store } = w;
    const link = async (who: keyof typeof PHONES, persona: string) =>
      completeLink(deps, store.require(w.id(who)), await createDemoBank(() => new Date(deps.clock.now())).finish({ token: 't', callbackUrl: 'x', query: { persona } }), { personaId: persona });
    const signUp = async (who: keyof typeof PHONES, name: string) =>
      onboardUser(deps, { name, phone: PHONES[who], personaId: 'bank', consent: true, email: `${name.toLowerCase()}@example.test` });

    // ---- Monday 9 Nov, 09:00: everyone signs up; three link their bank ---------------------------------------------------
    for (const [who, name] of [['a', 'Ana'], ['b', 'Ben'], ['c', 'Cat'], ['d', 'Dan']] as const) await signUp(who, name);
    expect(counts(store.listEvents())).toEqual({ signed_up: 4 });
    // Signing the same number up again (the form again, or someone else typing it) adds nothing.
    await signUp('a', 'Ana');
    expect(counts(store.listEvents())).toEqual({ signed_up: 4 });

    await link('a', 'sam');
    await link('b', 'jay');
    await link('c', 'priya');
    expect(counts(store.listEvents())).toEqual({ signed_up: 4, bank_linked: 3 });
    // A second bank result for someone already linked is refused by the linking code: no second event.
    await completeLink(deps, store.require(w.id('a')), await createDemoBank(() => new Date(deps.clock.now())).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } }), { personaId: 'sam' });
    expect(counts(store.listEvents()).bank_linked).toBe(3);

    // Their texts arrive on the Twilio webhook: goal skipped, the first budget, reminders, then the first questions.
    for (const who of ['a', 'b', 'c'] as const) {
      await w.text(who, 'skip');
      await w.text(who, 'yes');
    }
    expect(counts(store.listEvents())).toMatchObject({ first_budget_sent: 3 });
    // Twilio retries the last text: the replay guard answers 200 and nothing changes.
    const before = store.listEvents().length;
    expect(await w.replayText()).toBe(200);
    expect(store.listEvents()).toHaveLength(before);

    // Answers to the questions Stash asked (1 = the first option each time).
    await w.text('a', '1');
    // (Five seconds on: the second "1" answers the NEXT question, which Ana has had time to read. Sent in the same instant it would be a
    // double tap of the first answer and dropped: server/dedupe.ts QUESTION_READ_MS.)
    w.at(new Date(new Date(deps.clock.now()).getTime() + 5000).toISOString());
    await w.text('a', '1');
    await w.text('b', '1');
    await w.text('c', '1');

    // Dan changes his mind: asks for his data to be deleted, and confirms.
    await w.text('d', 'delete my data');
    await w.text('d', 'DELETE');
    expect(store.findByPhone(PHONES.d)).toBeUndefined();

    // ---- the days go by: every slot of every day, through the real scheduler ----------------------------------------------------
    const slots = (d: number, hhmm: string[]) => hhmm.map((h) => day(d, h));
    for (const iso of slots(9, ['13:00', '18:00', '20:30'])) await w.tick(iso);
    for (const iso of slots(10, ['08:00', '13:00', '18:00', '20:30'])) await w.tick(iso);

    // Wed: Ben texts STOP, then STOP again (no second confirmation, no second event).
    await w.tick(day(11, '08:00'));
    w.at(day(11, '10:00'));
    await w.text('b', 'STOP');
    const optouts = () => store.require(w.id('b')).outbox.filter((m) => m.kind === 'optout').length;
    expect(optouts()).toBe(1);
    // (A minute later, well outside the duplicate-text window: and STOP is never a duplicate anyway, server/dedupe.ts neverDuplicate.)
    w.at(day(11, '10:01'));
    await w.text('b', 'stop');
    expect(optouts()).toBe(1); // already stopped: no second confirmation
    expect(store.require(w.id('b')).inbox.filter((m) => /^stop$/i.test(m.text))).toHaveLength(2); // but the text was read (one inbound event each)
    for (const iso of slots(11, ['13:00', '18:00', '20:30'])) await w.tick(iso);

    // Thu: Cat pays (Stripe's checkout webhook).
    await w.tick(day(12, '08:00'));
    w.at(day(12, '10:00'));
    const c = store.require(w.id('c'));
    const checkout = stripeEvent('checkout.session.completed', {
      id: 'cs_test_weekcat0001', object: 'checkout.session', mode: 'subscription', status: 'complete', payment_status: 'paid', amount_total: 499, currency: 'gbp',
      client_reference_id: c.profile.userId, customer: 'cus_cat', subscription: 'sub_cat', invoice: 'in_cat', metadata: { stash_pay_token: c.profile.payToken },
    }, unix(day(12, '10:00')));
    expect((await w.stripe(checkout)).status).toBe(200);
    expect((await w.stripe(checkout)).status).toBe(200); // the identical delivery again: the replay guard
    // A second checkout event for the same payment (the return page, a retry with a new id): the person already has access, so no second `paid`.
    await w.stripe(stripeEvent('checkout.session.completed', { ...checkout.data.object }, unix(day(12, '10:01'))));
    expect(counts(store.listEvents()).paid).toBe(1);
    for (const iso of slots(12, ['13:00', '18:00', '20:30'])) await w.tick(iso);

    // Fri: Cat asks to cancel at the end of the period (the subscription update), once.
    await w.tick(day(13, '08:00'));
    w.at(day(13, '10:00'));
    const sub = (cancel: boolean, status = 'active') => ({
      id: 'sub_cat', object: 'subscription', customer: 'cus_cat', status, cancel_at_period_end: cancel, current_period_end: unix('2026-12-12T10:00:00Z'),
      latest_invoice: 'in_cat', items: { data: [{ price: { unit_amount: 499, currency: 'gbp' } }] }, metadata: { stash_user: c.profile.userId },
    });
    const cancel = stripeEvent('customer.subscription.updated', sub(true), unix(day(13, '10:00')));
    await w.stripe(cancel);
    await w.stripe(cancel);
    await w.stripe(stripeEvent('customer.subscription.updated', sub(true), unix(day(13, '10:05')))); // Stripe says it again, with a new id
    expect(counts(store.listEvents()).cancelled).toBe(1);
    for (const iso of slots(13, ['13:00', '18:00', '20:30'])) await w.tick(iso);
    for (const iso of slots(14, ['08:00', '13:00', '18:00', '20:30'])) await w.tick(iso);

    // Sun: the weekly review goes at 18:00.
    for (const iso of slots(15, ['08:00', '13:00'])) await w.tick(iso);
    expect(counts(store.listEvents()).review_sent ?? 0).toBe(0);
    await w.tick(day(15, '18:00'));
    expect(counts(store.listEvents()).review_sent).toBe(2); // Ana and Cat; Ben has opted out and Dan is gone
    // The same slot again (a second tick, the ticker running twice): nothing.
    await w.tick(day(15, '18:00'));
    await createTicker({ deps, opts: NO_FEED }).tick();
    expect(counts(store.listEvents()).review_sent).toBe(2);
    await w.tick(day(15, '20:30'));

    // Mon 16: Ben starts again; the last trial day passes.
    await w.tick(day(16, '08:00'));
    w.at(day(16, '10:00'));
    await w.text('b', 'START');
    expect(counts(store.listEvents()).trial_ended ?? 0).toBe(0); // the last day itself is not the end
    for (const iso of slots(16, ['13:00', '18:00', '20:30'])) await w.tick(iso);

    // Tue 17: the first slot after the last trial day notices the end. Ana pays that evening.
    await w.tick(day(17, '08:00'));
    expect(counts(store.listEvents()).trial_ended).toBe(2); // Ana and Ben (Cat paid; Dan is gone)
    for (const iso of slots(17, ['13:00', '18:00'])) await w.tick(iso);
    await w.tick(day(18, '08:00'));
    expect(counts(store.listEvents()).trial_ended).toBe(2); // once each, however many days pass

    w.at(day(17, '19:00'));
    const a = store.require(w.id('a'));
    const aCheckout = stripeEvent('checkout.session.completed', {
      id: 'cs_test_weekana0001', object: 'checkout.session', mode: 'subscription', status: 'complete', payment_status: 'paid', amount_total: 499, currency: 'gbp',
      client_reference_id: a.profile.userId, customer: 'cus_ana', subscription: 'sub_ana', invoice: 'in_ana', metadata: { stash_pay_token: a.profile.payToken },
    }, unix(day(17, '19:00')));
    await w.stripe(aCheckout);
    await w.stripe(aCheckout);
    // Cat's subscription finally ends at the period's close: Stripe's `deleted` event is not a second cancellation.
    await w.stripe(stripeEvent('customer.subscription.deleted', sub(true, 'canceled'), unix(day(17, '19:30'))));

    // ---- the totals ---------------------------------------------------------------------------------------------------------
    const events = store.listEvents();
    const total = counts(events);
    expect(total).toMatchObject({
      signed_up: 4, bank_linked: 3, first_budget_sent: 3, review_sent: 2, trial_ended: 2, paid: 2, cancelled: 1, stopped: 1, started: 1, deleted: 1,
    });
    // One answer applied = one "got it" message from Stash = one event. (At least Ana's two, Ben's and Cat's.)
    const acks = store.list().reduce((n, u) => n + u.outbox.filter((m) => m.kind === 'answer_ack').length, 0);
    expect(acks).toBeGreaterThanOrEqual(4);
    expect(total.question_answered).toBe(acks);
    // Every text that reached a person who was there is one inbound event.
    expect(total.inbound_message).toBe(w.sent.inbound);
    expect(total.inbound_message).toBe(15); // Ana 4, Ben 6, Cat 3, Dan 2
    expect(Object.keys(total).sort()).toEqual([...EVENT_NAMES].sort()); // and nothing else

    // The events say nothing about anyone: a keyed hash for the user, a country, an app, and plain properties.
    const text = JSON.stringify(events);
    for (const secret of ['447700900101', '447700900102', '447700900103', '447700900104', 'example.test', 'Ana', 'Cat', 'sub_cat', 'sub_ana', 'cus_', 'in_cat', 'cs_test']) {
      expect(text, secret).not.toContain(secret);
    }
    for (const u of store.list()) expect(text).not.toContain(u.profile.userId);
    for (const e of events) {
      expect(e.user).toMatch(HEX32);
      expect(e.country).toBe('GB');
      expect(e.channel).toBe('whatsapp');
      expect(Object.keys(e.props).every((k) => (EVENT_PROPS[e.name] as readonly string[]).includes(k))).toBe(true);
      expect(Number.isFinite(Date.parse(e.at))).toBe(true);
    }
    expect(events.filter((e) => e.name === 'paid').map((e) => e.props.trial_day).sort()).toEqual([3, 8]);
    expect(events.filter((e) => e.name === 'cancelled')[0].props).toEqual({ at_period_end: true });
    expect(events.filter((e) => e.name === 'signed_up').every((e) => e.props.flow === 'bank')).toBe(true);
    expect(events.filter((e) => e.name === 'bank_linked').every((e) => e.props.provider === 'demo')).toBe(true);
    // Four people signed up, so four distinct keys; each person's events share theirs.
    expect(new Set(events.filter((e) => e.name === 'signed_up').map((e) => e.user)).size).toBe(4);

    // Everything the server logged on the way is one JSON object per line, and none of it names anyone.
    expect(w.lines.length).toBeGreaterThan(5);
    for (const line of w.lines) {
      const rec = JSON.parse(line) as Record<string, unknown>;
      expect(Object.keys(rec).every((k) => ['time', 'level', 'area', 'user', 'msg'].includes(k))).toBe(true);
      expect(['info', 'warn', 'error']).toContain(rec.level);
    }
    expect(w.lines.join('\n')).not.toContain('447700900101');

    // ---- a restart of the scheduler and a replay of every webhook add nothing ------------------------------------------------
    const stable = store.listEvents().length;
    const ticker2 = createTicker({ deps, opts: NO_FEED }); // a scheduler that has just restarted
    for (const iso of w.ticked) { w.at(iso); await ticker2.tick(); }
    w.at(day(18, '09:00'));
    await w.stripe(checkout);
    await w.stripe(aCheckout);
    await w.stripe(cancel);
    expect(store.listEvents()).toHaveLength(stable);
    await w.app.close();
    store.close();
  });
});

// =====================================================================================================================
describe('5. counting never changes what a person is told', () => {
  const script = async (store: Store) => {
    const clock = createRealClock(() => new Date(NOW));
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE_URL };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'bank', consent: true, email: 'sam@example.test' });
    await completeLink(deps, store.require(userId), await createDemoBank(() => new Date(NOW)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } }), { personaId: 'sam' });
    await receiveInbound(deps, { flushHeld: async () => 0 }, { userId, text: 'skip', channel: 'simulator' });
    await receiveInbound(deps, { flushHeld: async () => 0 }, { userId, text: 'yes', channel: 'simulator' });
    await receiveInbound(deps, { flushHeld: async () => 0 }, { userId, text: '1', channel: 'simulator' });
    await receiveInbound(deps, { flushHeld: async () => 0 }, { userId, text: 'stop', channel: 'simulator' });
    return store.require(userId).outbox.map((m) => `${m.kind}|${m.text.replace(/\/link\/\S+/g, '/link/X').replace(/\/pay\/\S+/g, '/pay/X')}`);
  };

  it('a store that cannot save events (it throws) leaves every message exactly as it was, and the failure is logged without detail', async () => {
    const good = createStore();
    const expected = await script(good);
    expect(good.listEvents().length).toBeGreaterThan(5);
    const broken = createStore();
    broken.recordEvent = () => { throw new Error('disk is full: +447700900101 sam@example.test'); };
    const lines: string[] = [];
    const clock = createRealClock(() => new Date(NOW));
    const deps: Deps = { store: broken, clock, llm: null, send: createRecordingSender(broken, clock), log: (l) => lines.push(l) };
    // The same script through a store whose event table is broken.
    const got = await script(broken);
    expect(got).toEqual(expected);
    expect(broken.listEvents()).toEqual([]);
    // track itself says so on a log, in a few plain words: never the error's message.
    const state = newUserState({ userId: 'u_x', name: 'X', phone: PHONES.a, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: NOW, joinedAt: NOW }, []);
    expect(track(deps, state, 'stopped')).toBe(false);
    expect(lines).toEqual(['analytics: an event was not saved (Error)']);
  });

  it('a store with no event methods at all (an older fake) is survived too', () => {
    const bare = { ...createStore() } as Record<string, unknown>;
    delete bare.recordEvent;
    const clock = createRealClock(() => new Date(NOW));
    const state = newUserState({ userId: 'u_x', name: 'X', phone: PHONES.a, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: NOW, joinedAt: NOW }, []);
    expect(track({ store: bare as unknown as Store, clock }, state, 'stopped')).toBe(false);
  });

  it('a user with a legacy phone-built id never has it in an event', () => {
    const s = createStore();
    const clock = createRealClock(() => new Date(NOW));
    const state: UserState = newUserState({ userId: 'u_447700900123', name: 'X', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: NOW, joinedAt: NOW }, []);
    expect(track({ store: s, clock }, state, 'stopped')).toBe(true);
    expect(JSON.stringify(s.listEvents())).not.toContain('7700900123');
    expect(s.listEvents()[0].user).toMatch(HEX32);
  });
});

// =====================================================================================================================
describe('6. the edges: what is NOT counted', () => {
  const clockAt = (iso: string) => { let t = new Date(iso).getTime(); return { clock: createRealClock(() => new Date(t)), at: (i: string) => { t = new Date(i).getTime(); } }; };
  const names = (s: Store) => s.listEvents().map((e) => e.name);

  it('a demo persona sign-up is a sign-up with flow "demo"; a person removed from the panel is not "deleted" (only their own DELETE is)', async () => {
    const store = createStore();
    const { clock } = clockAt(NOW);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    expect(store.listEvents()).toMatchObject([{ name: 'signed_up', props: { flow: 'demo' } }]);
    removeUser(deps, userId);
    expect(names(store)).toEqual(['signed_up']);
  });

  it('a bank result that arrives after the person deleted their data, or opted out, counts as nothing (and brings nobody back)', async () => {
    const store = createStore();
    const { clock } = clockAt(NOW);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const link = async (id: string) => completeLink(deps, store.require(id), await createDemoBank(() => new Date(NOW)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } }), { personaId: 'sam' });
    const a = (await onboardUser(deps, { name: 'Ann', phone: PHONES.a, personaId: 'bank', consent: true, email: 'ann@example.test' })).userId;
    const b = (await onboardUser(deps, { name: 'Bo', phone: PHONES.b, personaId: 'bank', consent: true, email: 'bo@example.test' })).userId;
    const stale = store.require(a);
    removeUser(deps, a); // deleted while the bank page was open
    await completeLink(deps, stale, await createDemoBank(() => new Date(NOW)).finish({ token: 't', callbackUrl: 'x', query: { persona: 'sam' } }), { personaId: 'sam' });
    store.require(b).profile.stopped = true;
    await link(b);
    expect(names(store)).toEqual(['signed_up', 'signed_up']);
  });

  it('a question that is skipped is not an answer', async () => {
    const store = createStore();
    const { clock } = clockAt(NOW);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    expect(store.require(userId).questions.some((q) => q.status === 'asked')).toBe(true);
    await handleInbound(deps, { userId, text: 'skip', channel: 'simulator' });
    expect(names(store).filter((n) => n === 'question_answered')).toEqual([]);
    expect(names(store).filter((n) => n === 'inbound_message')).toHaveLength(1);
  });

  it('a Sunday review that went nowhere (the number has not texted Stash first, so nothing is sent) is not counted as sent', async () => {
    const store = createStore();
    const t = clockAt(day(15, '17:00'));
    const env = { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TW_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: PHONES.a };
    const send = createSender({ store, clock: t.clock, env, fetchImpl: (async () => { throw new Error('no network'); }) as typeof fetch });
    const deps: Deps = { store, clock: t.clock, llm: null, send };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true, sendToWhatsApp: true });
    for (const q of store.require(userId).questions) q.status = 'answered';
    await tickAll(deps, new Date(day(15, '17:00')), NO_FEED); // first sight
    t.at(day(15, '18:00'));
    await tickAll(deps, new Date(day(15, '18:00')), NO_FEED);
    const review = store.require(userId).outbox.filter((m) => m.kind === 'weekly_review');
    expect(review).toHaveLength(1);
    expect(review[0].delivery?.status).toBe('unverified'); // recorded, never sent
    expect(names(store)).not.toContain('review_sent');
  });

  it('a trial that never ends (no price in their country yet) has no end to count', async () => {
    // Task 8.3: Nigeria has a price by default now (₦6,000); it stands in here for a country with no price at all.
    DEFAULT_MONTHLY_MINOR.NG = null;
    onTestFinished(() => { DEFAULT_MONTHLY_MINOR.NG = NG_MONTHLY_DEFAULT_KOBO; });
    const store = createStore();
    const t = clockAt(day(9, '09:00'));
    const deps: Deps = { store, clock: t.clock, llm: null, send: createRecordingSender(store, t.clock) };
    const { userId } = await onboardUser(deps, { name: 'Ada', phone: '+2348012345678', personaId: 'bank', consent: true, email: 'ada@example.test' });
    expect(store.require(userId).profile.country).toBe('NG');
    for (const iso of [day(9, '13:00'), day(18, '08:00'), day(19, '08:00'), day(25, '08:00')]) { t.at(iso); await tickAll(deps, new Date(iso), NO_FEED); }
    expect(names(store)).toEqual(['signed_up']);
    expect(store.listEvents()[0].country).toBe('NG');
  });

  it('a subscription Stripe ends outright (no cancel at period end first) is one "cancelled" with at_period_end false; its repeat adds none', async () => {
    const store = createStore();
    const t = clockAt(day(9, '09:00'));
    const deps: Deps = { store, clock: t.clock, llm: null, send: createRecordingSender(store, t.clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    const s = store.require(userId);
    s.profile.subscription = { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: false, eventAt: 1 };
    s.profile.paidAt = NOW;
    store.put(s);
    const gone = (id: string, created: number) => ({ id, type: 'customer.subscription.deleted', created, data: { object: { id: 'sub_1', customer: 'cus_1', status: 'canceled', cancel_at_period_end: false } } });
    await handleStripeEvent(deps, {}, gone('evt_a', 100));
    await handleStripeEvent(deps, {}, gone('evt_b', 101));
    expect(store.listEvents().filter((e) => e.name === 'cancelled')).toMatchObject([{ props: { at_period_end: false } }]);
  });

  it('a subscription that was already ending before it is first seen here is not counted as cancelled when it finally ends', async () => {
    const store = createStore();
    const t = clockAt(day(9, '09:00'));
    const deps: Deps = { store, clock: t.clock, llm: null, send: createRecordingSender(store, t.clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    const s = store.require(userId);
    s.profile.subscription = { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'active', cancelAtPeriodEnd: true, eventAt: 1 }; // cancelled before analytics existed
    s.profile.paidAt = NOW;
    store.put(s);
    await handleStripeEvent(deps, {}, { id: 'evt_a', type: 'customer.subscription.deleted', created: 100, data: { object: { id: 'sub_1', customer: 'cus_1', status: 'canceled', cancel_at_period_end: true } } });
    expect(names(store)).toEqual(['signed_up']);
  });

  it('a second payment while access is still running (another subscription id) is not a second "paid"', async () => {
    const store = createStore();
    const t = clockAt(day(9, '09:00'));
    const deps: Deps = { store, clock: t.clock, llm: null, send: createRecordingSender(store, t.clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    const sub = (id: string) => ({ customerId: 'cus_1', subscriptionId: id, status: 'active' as const, cancelAtPeriodEnd: false, eventAt: 1 });
    await markPaid(deps, store.require(userId), sub('sub_1'));
    await markPaid(deps, store.require(userId), sub('sub_2'));
    expect(names(store).filter((n) => n === 'paid')).toHaveLength(1);
  });

  it('the same payment recorded twice when access has already lapsed (a late replay of an old checkout) is still one "paid"', async () => {
    const store = createStore();
    const t = clockAt(day(9, '09:00'));
    const deps: Deps = { store, clock: t.clock, llm: null, send: createRecordingSender(store, t.clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    const lapsed = { customerId: 'cus_1', subscriptionId: 'sub_1', status: 'canceled' as const, cancelAtPeriodEnd: false, eventAt: 1, currentPeriodEnd: '2026-01-01T00:00:00.000Z' };
    await markPaid(deps, store.require(userId), { ...lapsed });
    await markPaid(deps, store.require(userId), { ...lapsed });
    expect(names(store).filter((n) => n === 'paid')).toHaveLength(1);
  });

  it('a person who comes back after STOP and stops again is two opt-outs; a STOP while already stopped is not', async () => {
    const store = createStore();
    const t = clockAt(day(9, '09:00'));
    const deps: Deps = { store, clock: t.clock, llm: null, send: createRecordingSender(store, t.clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: PHONES.a, personaId: 'sam', consent: true });
    for (const text of ['stop', 'stop', 'start', 'stop']) await handleInbound(deps, { userId, text, channel: 'simulator' }); // the clock does not move: the keys must not depend on it
    expect(names(store).filter((n) => n !== 'signed_up' && n !== 'inbound_message' && n !== 'turn')).toEqual(['stopped', 'started', 'stopped']);
  });
});

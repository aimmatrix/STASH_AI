// Phase 3, task 3.2: nobody can reach, reset or message another person's account by knowing or typing their phone number.
//   1  user ids are random (and a store saved with phone-derived ids keeps working)
//   2  link and pay tokens are unguessable, expire, and cannot be used twice
//   3  ?demo= and ?persona= do nothing outside the simulator
//   4  a bank callback can only attach an account to the user whose link it is
//   5  signing up again with a known number never deletes, resets or re-welcomes anyone
//   6  a number is only messaged once it has texted Stash first
//   7  removing a user takes back everything of theirs, including their votes in the shared category library
// No network: fastify inject, fake banks and a fake fetch behind the real sender.
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterAll, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createSender } from '../src/transport';
import { plainForIMessage } from '../src/transport/loopmessage';
import { onboardUser } from '../src/brain/onboard';
import { completeLink, findByLinkToken, findByPayToken, findPayer, linkUrl, payUrl } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { receiveInbound } from '../src/server/inbound';
import { recordInbound } from '../src/transport/outbox';
import { consentEnded } from '../src/bank/sync';
import { createProviders } from '../src/bank';
import { createCategoryLibrary, learnFromUser } from '../src/engine/categoryLibrary';
import { runScenario } from '../src/scheduler/scenarios';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createVault } from '../src/bank/vault';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { signStripePayload } from '../src/server/stripe';
import { createWaitlist } from '../src/server/waitlist';
import { TEXT_FIRST_LINE, alreadySetUp, trialEnded } from '../src/copy/linking';
import type { LinkedBank } from '../src/bank/types';
import type { Deps, UserState, UserView } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { TL_REFRESH, bankWorld, fakeBank } from './support/fakeBank';

type Env = Record<string, string | undefined>;

const MON = '2026-11-09T10:00:00.000Z'; // 10:00 London
const PHONE = '+447700900123';
const NG_PHONE = '+2348012345678';
const BASE = 'https://stash.test';
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const plus = (iso: string, ms: number) => new Date(new Date(iso).getTime() + ms).toISOString();
const sam = { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true };
const bankSignUp = { name: 'Sam', phone: PHONE, personaId: 'bank', consent: true, email: 'sam@example.com' };
const get = (app: FastifyInstance, url: string) => app.inject({ method: 'GET', url });
const settle = () => new Promise((r) => setTimeout(r, 15));

const TL_ENV = { TRUELAYER_CLIENT_ID: 'sandbox-x', TRUELAYER_CLIENT_SECRET: 's', TRUELAYER_REDIRECT_URI: 'http://localhost:3000/callback' };

/** The link and pay pages, on a virtual clock, with a recording sender (nothing leaves the process). */
async function pages(env: Env = {}, f: typeof fetch = globalThis.fetch as typeof fetch) {
  const store = createStore();
  const clock = createClock(MON);
  const library = createCategoryLibrary();
  const providers = createProviders(env, f, () => clock.now());
  // (Production readiness R6-2, Builder F: a server always has a vault; with none, a real bank's credential is not kept and the link is
  // refused. A test vault keeps it, as the simulator does.)
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library, baseUrl: BASE, bank: { providers, vault: createVault({ VITEST: '1' }) } };
  const pending: Promise<void>[] = [];
  const app = fastify();
  await app.register(formbody);
  registerLinkRoutes(app, { deps, providers, env, baseUrl: BASE, onBackground: (p) => { pending.push(p); } });
  return { store, clock, deps, app, providers, library, done: () => Promise.all(pending) };
}

/** A sign-up that goes through the REAL sender, with a fake fetch that records everything that would reach a phone. */
function live(o: { hold?: Promise<void>; file?: string } = {}) {
  const store = createStore(o.file ? { file: o.file } : {});
  const clock = createClock(MON);
  const sent: { channel: 'whatsapp' | 'imessage'; to: string; text: string }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    if (String(url).includes('api.twilio.com')) {
      const b = new URLSearchParams(String(init.body));
      sent.push({ channel: 'whatsapp', to: String(b.get('To')), text: String(b.get('Body')) });
      await o.hold; // a slow provider: the call is on its way and has not come back yet
      return new Response(JSON.stringify({ sid: `SM${sent.length}` }), { status: 201 });
    }
    const b = JSON.parse(String(init.body)) as { contact: string; text: string };
    sent.push({ channel: 'imessage', to: b.contact, text: b.text });
    await o.hold;
    return new Response(JSON.stringify({ message_id: `LM${sent.length}`, success: true }), { status: 200 });
  }) as unknown as typeof fetch;
  const env: Env = {
    TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio-secret', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
    LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_HANDLE: '+44 7700 900500',
    ALLOWED_WHATSAPP_NUMBERS: `${PHONE},+447700900456`, ALLOWED_IMESSAGE_NUMBERS: `${PHONE},+447700900456`,
  };
  const send = createSender({ store, clock, env, fetchImpl });
  const deps: Deps = { store, clock, llm: null, send, library: createCategoryLibrary(), baseUrl: BASE };
  const whatsapp = { ...sam, channel: 'whatsapp' as const, sendToWhatsApp: true };
  const imessage = { ...sam, channel: 'imessage' as const, sendToIMessage: true };
  return { store, clock, deps, send, sent, whatsapp, imessage };
}

// =====================================================================================================================
describe('1. user ids are random', () => {
  it('a new user gets u_ + 128 random bits, never anything built from the phone number', async () => {
    const ids = new Set<string>();
    for (const personaId of ['sam', 'bank']) {
      const store = createStore();
      const clock = createClock(MON);
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
      const { userId } = await onboardUser(deps, { ...sam, personaId, email: 'sam@example.com' });
      expect(userId).toMatch(/^u_[A-Za-z0-9_-]{22}$/);
      expect(userId).not.toContain('447700900123');
      expect(userId).not.toContain('7700900123');
      ids.add(userId);
    }
    expect(ids.size).toBe(2); // the same number in two places is two different ids
  });

  it('50 sign-ups give 50 different ids, and a number is found through store.findByPhone', async () => {
    const store = createStore();
    const clock = createClock(MON);
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const ids = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const phone = `+4477009${String(10000 + i)}`;
      const { userId } = await onboardUser(deps, { ...sam, phone, personaId: 'bank', email: `u${i}@example.com` });
      ids.add(userId);
      expect(store.findByPhone(phone.replace('+44', '0'))?.profile.userId).toBe(userId);
    }
    expect(ids.size).toBe(50);
  });

  it('a store saved with phone-derived ids loads untouched, field for field, and keeps working (the ids are KEPT)', async () => {
    // A real-shaped stored user: linked bank with a sealed credential, memories, rules, flags, an open flow, cash logs, paid.
    // The credential is sealed to the user's id, so renaming the id would orphan it: keeping every old id is the fail-safe choice.
    const w = await bankWorld({ clock: 'virtual', start: MON });
    const legacyId = 'u_447700900123';
    const vault = w.deps.bank!.vault;
    const state = structuredClone(w.store.require(w.userId));
    state.profile.userId = legacyId;
    state.bank!.credential = vault.seal(vault.open(state.bank!.credential!, w.userId), legacyId);
    state.outbox = state.outbox.map((m) => ({ ...m, userId: legacyId }));
    state.inbox = state.inbox.map((m) => ({ ...m, userId: legacyId }));
    state.memories = [{ id: 'm1', kind: 'event', key: 'event:2026-11-14:night out', label: 'Night out', day: '2026-11-14', at: MON, status: 'active', promised: true }];
    state.rules = [{ key: 'TRANSFER 12000', meaning: 'own_account', direction: 'out' }, { key: 'ZQX HOLDINGS', meaning: 'category', category: 'Transport', direction: 'out' }];
    state.flags.slotsFired = [`${legacyId}|review|2026-11-08`];
    state.flags.heldPay = [{ day: '2026-11-09', weekStart: '2026-11-09', label: 'ACME LTD', amount: 100000, estimate: 90000, before: 25000 }];
    state.flags.subRemindersOwed = [{ key: 'o1:2026-11-10', label: 'Netflix', amount: 1099, day: '2026-11-10' }];
    state.flags.lastInboundAt = MON;
    state.txns.push({ id: 'cash1', date: '2026-11-09', amount: -800, description: 'haircut', type: 'cash_manual' });
    const dir = mkdtempSync(join(tmpdir(), 'stash-legacy-'));
    try {
      const file = join(dir, 'state.json');
      writeFileSync(file, JSON.stringify({ version: 1, meta: {}, users: { [legacyId]: state } }));
      const store = createStore({ file });
      expect(store.list()).toHaveLength(1);
      expect(store.get(legacyId)).toEqual(state);
      expect(store.findByPhone('07700 900123')?.profile.userId).toBe(legacyId);
      expect(vault.open(store.require(legacyId).bank!.credential!, legacyId)).toBe(TL_REFRESH);

      const clock = createClock(MON);
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE, bank: w.deps.bank };
      // Texting from the number reaches the old user ...
      const replies = await handleInbound(deps, { phone: PHONE, text: 'how much today', channel: 'whatsapp' });
      expect(replies.length).toBeGreaterThan(0);
      // ... and signing up again with it neither removes nor renames anyone.
      const again = await onboardUser(deps, { ...bankSignUp, name: 'Someone Else' });
      expect(again.userId).toBe(legacyId);
      expect(store.list()).toHaveLength(1);
      const after = store.require(legacyId);
      expect(after.profile.name).toBe('Sam');
      expect(after.bank).toEqual(state.bank);
      expect(after.memories).toEqual(state.memories);
      expect(after.rules).toEqual(state.rules);
      expect(after.txns.some((t) => t.id === 'cash1')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// =====================================================================================================================
describe('2. link and pay tokens', () => {
  it('are 128 random bits, url-safe, different for every user, and not built from the number', async () => {
    const w = await pages();
    const a = await onboardUser(w.deps, bankSignUp);
    const b = await onboardUser(w.deps, { ...bankSignUp, phone: '+447700900456' });
    const tokens = [a.userId, b.userId].flatMap((id) => [w.store.require(id).onboarding!.linkToken, w.store.require(id).profile.payToken!]);
    for (const t of tokens) {
      expect(t).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(t).not.toContain('7700900');
    }
    expect(new Set(tokens).size).toBe(4);
  });

  it('LINK_TTL_MS is real: an expired link page is refused, and texting gets a fresh one', async () => {
    const w = await pages();
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const token = w.store.require(userId).onboarding!.linkToken;
    // Just inside 24 hours the link is live (TrueLayer is not set up here, so a live link answers "not switched on yet").
    w.clock.set(plus(MON, DAY - 60_000));
    expect((await get(w.app, `/link/${token}`)).body).toContain('Not switched on yet');
    // Just past it, the page refuses, the way back refuses, and nothing changes.
    w.clock.set(plus(MON, DAY + 60_000));
    const before = JSON.stringify(w.store.require(userId));
    const stale = await get(w.app, `/link/${token}`);
    expect(stale.statusCode).toBe(404);
    expect(stale.body).toContain('expired');
    expect((await get(w.app, `/link/${token}/back?code=x`)).statusCode).toBe(404);
    expect(JSON.stringify(w.store.require(userId))).toBe(before);
    expect(findByLinkToken(w.deps, token)).toBeUndefined();
    // They text: a new link comes back, the old one stays dead, the new one works.
    await handleInbound(w.deps, { userId, text: 'hello?', channel: 'simulator' });
    const last = w.store.require(userId).outbox.at(-1)!;
    const fresh = w.store.require(userId).onboarding!.linkToken;
    expect(last.kind).toBe('link');
    expect(fresh).not.toBe(token);
    expect(last.text).toContain(`/link/${fresh}`);
    expect((await get(w.app, `/link/${fresh}`)).body).toContain('Not switched on yet');
    expect((await get(w.app, `/link/${token}`)).statusCode).toBe(404);
  });

  it('a token is matched exactly: a prefix, another case, a list or an oversized string never finds anyone', async () => {
    const w = await pages();
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const token = w.store.require(userId).onboarding!.linkToken;
    expect(findByLinkToken(w.deps, token)?.profile.userId).toBe(userId);
    for (const bad of [token.slice(0, 21), `${token}x`, token.toUpperCase(), '', ' ' + token, token + ' ', ['a'] as unknown as string, 'x'.repeat(5000)]) {
      expect(findByLinkToken(w.deps, bad), JSON.stringify(bad).slice(0, 40)).toBeUndefined();
    }
    expect(findByPayToken(w.deps, w.store.require(userId).profile.payToken!)?.profile.userId).toBe(userId);
    expect(findByPayToken(w.deps, '')).toBeUndefined();
  });

  it('a pay link expires after PAY_TOKEN_TTL_MS, and a text that carries one always has at least a week left on it', async () => {
    const w = await pages();
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const state = w.store.require(userId);
    const first = state.profile.payToken!;
    // Early on the page answers (no Stripe here, so the test-build page) ...
    w.clock.set(plus(MON, 13 * DAY));
    expect((await get(w.app, `/pay/${first}`)).statusCode).toBe(503);
    // ... and past 14 days it is refused.
    w.clock.set(plus(MON, 14 * DAY + 60_000));
    const old = await get(w.app, `/pay/${first}`);
    expect(old.statusCode).toBe(404);
    expect(old.body).toContain('expired');
    // The next pay text carries a new token with a full life; the old one stays dead.
    const url = payUrl(w.deps, w.store.require(userId));
    const second = w.store.require(userId).profile.payToken!;
    expect(second).not.toBe(first);
    expect(url).toBe(`${BASE}/pay/${second}`);
    expect((await get(w.app, `/pay/${second}`)).statusCode).toBe(503);
    expect((await get(w.app, `/pay/${first}`)).statusCode).toBe(404);
    // A token with plenty of life is reused (the text for the same day does not break the earlier one) ...
    w.clock.set(plus(MON, 14 * DAY + 60_000 + 6 * DAY));
    expect(payUrl(w.deps, w.store.require(userId))).toBe(url);
    // ... one with under 7 days left is replaced before it goes out.
    w.clock.set(plus(MON, 14 * DAY + 60_000 + 8 * DAY));
    expect(payUrl(w.deps, w.store.require(userId))).not.toBe(url);
  });

  it('a Stripe webhook finds the payer even when the pay token has since been replaced (by the user id Stash sent)', async () => {
    const w = await pages();
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const state = w.store.require(userId);
    const opened = state.profile.payToken!;
    w.clock.set(plus(MON, 15 * DAY));
    payUrl(w.deps, w.store.require(userId)); // a later text replaced the token the Checkout session carries
    expect(findByPayToken(w.deps, opened, { anyAge: true })).toBeUndefined();
    expect(findPayer(w.deps, opened, userId)?.profile.userId).toBe(userId);
    expect(findPayer(w.deps, opened)).toBeUndefined();
    // The webhook route hands the handler both the token and the user id from the signed event.
    const calls: unknown[][] = [];
    const secret = 'whsec_test';
    const app = await buildServer({
      store: createStore(), clock: createClock(MON), env: { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: secret },
      handlers: {} as AppHandlers, webDir: tmpDir(), waitlist: createWaitlist(),
      onSubscriptionPaid: async (...a) => { calls.push(a); },
    });
    const raw = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed', data: { object: { id: 'cs_test_abcdefghijkl', mode: 'subscription', client_reference_id: userId, metadata: { stash_pay_token: opened } } } });
    const res = await app.inject({
      method: 'POST', url: '/webhooks/stripe', payload: raw,
      headers: { 'content-type': 'application/json', 'stripe-signature': signStripePayload(raw, secret, Math.floor(Date.now() / 1000)) },
    });
    expect(res.statusCode).toBe(200);
    expect(calls).toEqual([[opened, userId]]);
  });

  it('a link that was used cannot attach a second bank: not again, and not at the same time', async () => {
    const bank = fakeBank(() => new Date(MON));
    bank.items.push({ id: 'a1', at: '2026-11-05T10:00:00Z', desc: 'PRET A MANGER', amount: 4.5, type: 'DEBIT', category: 'PURCHASE' });
    const w = await pages(TL_ENV, bank.fetch);
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const token = w.store.require(userId).onboarding!.linkToken;
    expect((await get(w.app, `/link/${token}`)).statusCode).toBe(302);

    // Two callbacks arrive together while the bank is still being asked: only one of them is let in.
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const real = w.providers.truelayer.finish.bind(w.providers.truelayer);
    w.providers.truelayer.finish = async (i) => { await gate; return real(i); };
    const first = get(w.app, `/link/${token}/back?code=c1&state=${token}`);
    const second = get(w.app, `/link/${token}/back?code=c2&state=${token}`);
    await settle();
    release();
    const [r1, r2] = await Promise.all([first, second]);
    await w.done();
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 404]);
    expect(w.store.require(userId).outbox.filter((m) => m.kind === 'bank_linked')).toHaveLength(1);

    // Later, the same link again: refused, nothing changes.
    const snapshot = JSON.stringify(w.store.require(userId));
    expect((await get(w.app, `/link/${token}/back?code=c3&state=${token}`)).statusCode).toBe(404);
    expect(JSON.stringify(w.store.require(userId))).toBe(snapshot);
  });

  it('completeLink itself refuses a user who is no longer at the link step (a second bank never replaces the first)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: MON });
    const state = w.store.require(w.userId);
    expect(state.onboarding!.step).toBe('done');
    const before = JSON.stringify(state);
    const other = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'other' } });
    await completeLink(w.deps, state, { ...other, institution: 'A DIFFERENT BANK', credential: 'rt-other-0000' });
    expect(JSON.stringify(w.store.require(w.userId))).toBe(before);
  });

  it('the re-link link expires after RELINK_TTL_MS, and texting LINK sends a new one', async () => {
    const w = await bankWorld({ clock: 'virtual', start: MON });
    const s = w.store.require(w.userId);
    consentEnded(s, w.clock.now());
    w.store.put(s);
    const token = s.bank!.relinkToken!;
    const server = fastify();
    await server.register(formbody);
    registerLinkRoutes(server, { deps: w.deps, providers: w.deps.bank!.providers, env: w.env, baseUrl: BASE });
    w.setNow(plus(MON, 7 * DAY - 60_000));
    expect((await get(server, `/link/${token}`)).statusCode).toBe(302);
    w.setNow(plus(MON, 7 * DAY + 60_000));
    expect((await get(server, `/link/${token}`)).statusCode).toBe(404);
    expect((await get(server, `/link/${token}/back?code=c&state=${token}`)).statusCode).toBe(404);
    expect(w.store.require(w.userId).bank!.status).toBe('needs_relink');
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'link', channel: 'simulator' });
    const fresh = w.store.require(w.userId).bank!.relinkToken!;
    expect(fresh).not.toBe(token);
    expect(out[0].text).toContain(`/link/${fresh}`);
    expect((await get(server, `/link/${fresh}`)).statusCode).toBe(302);
  });
});

// =====================================================================================================================
describe('3. the demo bank exists only with SIMULATOR=1', () => {
  it('?demo=1 on a link outside the simulator still goes to the user\'s own country provider', async () => {
    const w = await pages({ ...TL_ENV, MONO_SECRET_KEY: 'test_sk_x' }, (async () => new Response(JSON.stringify({ data: { mono_url: 'https://link.mono.co/XYZ', customer: 'c1' } }))) as typeof fetch);
    const uk = await onboardUser(w.deps, bankSignUp);
    const ukGo = await get(w.app, `/link/${w.store.require(uk.userId).onboarding!.linkToken}?demo=1`);
    expect(ukGo.statusCode).toBe(302);
    expect(String(ukGo.headers.location)).toContain('auth.truelayer-sandbox.com');
    const ng = await onboardUser(w.deps, { ...bankSignUp, phone: NG_PHONE });
    const ngGo = await get(w.app, `/link/${w.store.require(ng.userId).onboarding!.linkToken}?demo=1`);
    expect(ngGo.statusCode).toBe(302);
    expect(ngGo.headers.location).toBe('https://link.mono.co/XYZ');
    // No provider set up: still the plain "not switched on yet", never the list of made-up banks.
    const bare = await pages();
    const u = await onboardUser(bare.deps, bankSignUp);
    const page = await get(bare.app, `/link/${bare.store.require(u.userId).onboarding!.linkToken}?demo=1`);
    expect(page.statusCode).toBe(503);
    expect(page.body).not.toContain('persona=');
  });

  it('?persona= on the way back loads no made-up history into a real account outside the simulator', async () => {
    const w = await pages(TL_ENV, fakeBank(() => new Date(MON)).fetch);
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const token = w.store.require(userId).onboarding!.linkToken;
    await get(w.app, `/link/${token}`); // started: the provider is TrueLayer
    await get(w.app, `/link/${token}/back?persona=sam`);
    await w.done();
    const s = w.store.require(userId);
    expect(s.txns).toHaveLength(0);
    expect(s.bank).toBeUndefined();
    expect(s.outbox.map((m) => m.kind)).not.toContain('bank_linked');
    // A link that was never started cannot be finished at all, with or without ?persona=.
    const fresh = await pages(TL_ENV);
    const f = await onboardUser(fresh.deps, bankSignUp);
    const t = fresh.store.require(f.userId).onboarding!.linkToken;
    const snapshot = JSON.stringify(fresh.store.require(f.userId));
    expect((await get(fresh.app, `/link/${t}/back?persona=sam`)).statusCode).toBe(404);
    expect((await get(fresh.app, `/link/${t}/back`)).statusCode).toBe(404);
    expect(JSON.stringify(fresh.store.require(f.userId))).toBe(snapshot);
  });

  it('createProviders builds a demo bank that refuses to start or finish unless SIMULATOR=1', async () => {
    const off = createProviders({}, globalThis.fetch as typeof fetch);
    expect(off.demo.configured).toBe(false);
    await expect(off.demo.finish({ token: 't', callbackUrl: '', query: { persona: 'sam' } })).rejects.toThrow(/simulator/);
    const on = createProviders({ SIMULATOR: '1' }, globalThis.fetch as typeof fetch);
    expect(on.demo.configured).toBe(true);
    expect((await on.demo.finish({ token: 't', callbackUrl: '', query: { persona: 'sam' } })).provider).toBe('demo');
  });

  it('with SIMULATOR=1 the demo list and the persona callback still work', async () => {
    const w = await pages(ADMIN_ENV);
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const token = w.store.require(userId).onboarding!.linkToken;
    expect((await get(w.app, `/link/${token}?demo=1`)).body).toContain(`/link/${token}/back?persona=sam`);
    expect((await get(w.app, `/link/${token}/back?persona=sam`)).body).toContain('Bank linked');
    await w.done();
    expect(w.store.require(userId).txns.length).toBeGreaterThan(100);
  });
});

// =====================================================================================================================
describe('4. a bank callback attaches an account only to the user whose link it is', () => {
  const linkedMock: LinkedBank = { provider: 'truelayer', institution: 'Mock Bank', currency: 'GBP', txns: [], credential: 'rt-1',
    accounts: [{ id: 'a', name: 'Current', type: 'TRANSACTION', currency: 'GBP', balance: null, used: true }] };

  it('TrueLayer: the callback\'s state must be THIS link\'s token (a mismatch changes nothing for either user)', async () => {
    const bank = fakeBank(() => new Date(MON));
    const w = await pages(TL_ENV, bank.fetch);
    const a = await onboardUser(w.deps, bankSignUp);
    const b = await onboardUser(w.deps, { ...bankSignUp, phone: '+447700900456' });
    const ta = w.store.require(a.userId).onboarding!.linkToken;
    const tb = w.store.require(b.userId).onboarding!.linkToken;
    await get(w.app, `/link/${ta}`);
    await get(w.app, `/link/${tb}`);
    const snapshot = JSON.stringify(w.store.list());
    // B's state on A's path (and A's on B's): refused.
    expect((await get(w.app, `/link/${ta}/back?code=c&state=${tb}`)).statusCode).toBe(404);
    expect((await get(w.app, `/link/${tb}/back?code=c&state=${ta}`)).statusCode).toBe(404);
    // No state, a wrong state, an empty one, on the registered redirect: nothing is found, the bank is not even asked.
    for (const url of ['/callback?code=c', '/callback?code=c&state=', '/callback?code=c&state=nope', `/callback?code=c&state=${ta}x`]) {
      expect((await get(w.app, url)).statusCode, url).toBe(404);
    }
    expect(JSON.stringify(w.store.list())).toBe(snapshot);
    expect(bank.calls.filter((c) => c.includes('/connect/token'))).toHaveLength(0);
    // The right state attaches to A and only A.
    expect((await get(w.app, `/callback?code=c&state=${ta}`)).body).toContain('Bank linked');
    await w.done();
    expect(w.store.require(a.userId).outbox.map((m) => m.kind)).toContain('bank_linked');
    expect(w.store.require(b.userId).outbox.map((m) => m.kind)).not.toContain('bank_linked');
    expect(w.store.require(b.userId).onboarding!.step).toBe('link');
  });

  it('an expired token on the way back changes nothing, and the bank is not asked', async () => {
    const bank = fakeBank(() => new Date(MON));
    const w = await pages(TL_ENV, bank.fetch);
    const { userId } = await onboardUser(w.deps, bankSignUp);
    const token = w.store.require(userId).onboarding!.linkToken;
    await get(w.app, `/link/${token}`);
    w.clock.set(plus(MON, DAY + 60_000));
    const snapshot = JSON.stringify(w.store.require(userId));
    expect((await get(w.app, `/callback?code=c&state=${token}`)).statusCode).toBe(404);
    expect(JSON.stringify(w.store.require(userId))).toBe(snapshot);
    expect(bank.calls.filter((c) => c.includes('/connect/token'))).toHaveLength(0);
  });

  it('Mono: with no customer id from the start of THIS link, nobody\'s account is taken (the newest account of anyone used to be)', async () => {
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    const SOMEONE_ELSES = '6af1000000000000000000aa';
    const f = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v2/accounts/initiate')) return json({ data: { mono_url: 'https://link.mono.co/XYZ' } }); // no customer in the answer
      if (url.endsWith('/v2/accounts')) return json({ data: [{ id: SOMEONE_ELSES, customer: { id: 'another-customer' } }] });
      if (url.endsWith(`/v2/accounts/${SOMEONE_ELSES}`)) return json({ data: { meta: { data_status: 'AVAILABLE' }, account: { name: 'THEM', currency: 'NGN', institution: { name: 'Kuda Bank' } } } });
      if (url.includes('/transactions')) return json({ data: [] });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    const w = await pages({ MONO_SECRET_KEY: 'test_sk_x' }, f);
    const { userId } = await onboardUser(w.deps, { ...bankSignUp, phone: NG_PHONE });
    const token = w.store.require(userId).onboarding!.linkToken;
    expect((await get(w.app, `/link/${token}`)).statusCode).toBe(302);
    const back = await get(w.app, `/link/${token}/back?status=linked&reason=account_linked`);
    await w.done();
    expect(back.body).not.toContain('Bank linked');
    const s = w.store.require(userId);
    expect(s.bank).toBeUndefined();
    expect(s.onboarding!.institution).toBeUndefined();
    expect(s.outbox.map((m) => m.kind)).not.toContain('bank_linked');
    expect(JSON.stringify(s)).not.toContain(SOMEONE_ELSES);
  });

  it('Mono: with the customer id from the start of this link, only that customer\'s account is used', async () => {
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    const MINE = '6af1000000000000000000a1';
    const f = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/v2/accounts/initiate')) return json({ data: { mono_url: 'https://link.mono.co/XYZ', customer: 'mine' } });
      if (url.endsWith('/v2/accounts')) return json({ data: [{ id: MINE, customer: { id: 'mine' } }, { id: '6af1000000000000000000ff', customer: { id: 'theirs' } }] });
      if (url.endsWith(`/v2/accounts/${MINE}`)) return json({ data: { meta: { data_status: 'AVAILABLE' }, account: { name: 'ADA', currency: 'NGN', institution: { name: 'Kuda Bank' } } } });
      if (url.includes('/transactions')) return json({ data: [] });
      return new Response('{}', { status: 404 });
    }) as typeof fetch;
    const w = await pages({ MONO_SECRET_KEY: 'test_sk_x' }, f);
    const { userId } = await onboardUser(w.deps, { ...bankSignUp, phone: NG_PHONE });
    const token = w.store.require(userId).onboarding!.linkToken;
    await get(w.app, `/link/${token}`);
    expect((await get(w.app, `/link/${token}/back?status=linked&reason=account_linked`)).body).toContain('Bank linked');
    await w.done();
    expect(w.store.require(userId).onboarding!.institution).toBe('Kuda Bank');
  });

  it('a link finished for one user leaves another user\'s record byte for byte alone', async () => {
    const w = await pages(ADMIN_ENV);
    const a = await onboardUser(w.deps, bankSignUp);
    const b = await onboardUser(w.deps, { ...bankSignUp, phone: '+447700900456' });
    const before = JSON.stringify(w.store.require(b.userId));
    await get(w.app, `/link/${w.store.require(a.userId).onboarding!.linkToken}/back?persona=sam`);
    await w.done();
    expect(w.store.require(a.userId).txns.length).toBeGreaterThan(100);
    expect(JSON.stringify(w.store.require(b.userId))).toBe(before);
    // completeLink on a record that is not at the link step does nothing (the same guard, direct).
    await completeLink(w.deps, w.store.require(a.userId), linkedMock);
    expect(w.store.require(a.userId).onboarding!.institution).toBe('Demo bank (Sam)');
  });
});

// =====================================================================================================================
describe('5. signing up again with a known number never deletes, resets or re-welcomes anyone', () => {
  /** A paid, linked user with something in every part of the record that a reset would lose. */
  async function rich(o: { texted: boolean; paid?: boolean } = { texted: true }) {
    const w = await bankWorld({ clock: 'virtual', start: MON, paid: o.paid });
    const library = createCategoryLibrary();
    w.deps.library = library;
    const s = w.store.require(w.userId);
    s.memories = [{ id: 'm1', kind: 'event', key: 'event:2026-11-14:night out', label: 'Night out', day: '2026-11-14', at: MON, status: 'active', promised: true }];
    s.rules = [{ key: 'TRANSFER 12000', meaning: 'own_account', direction: 'out' }, { key: 'ZQX HOLDINGS', meaning: 'category', category: 'Transport', direction: 'out' }];
    s.flags.slotsFired = [`${w.userId}|weekly_review|2026-11-08`];
    s.flags.heldPay = [{ day: '2026-11-09', weekStart: '2026-11-09', label: 'ACME LTD', amount: 100000, estimate: 90000, before: 25000 }];
    s.flags.subRemindersOwed = [{ key: 'o1:2026-11-10', label: 'Netflix', amount: 1099, day: '2026-11-10' }];
    s.flags.subReminders = true;
    s.flow = { type: 'same_payment', cashId: 'cash1', bankId: 'tl_a1', at: MON, day: '2026-11-09' };
    s.txns.push({ id: 'cash1', date: '2026-11-09', amount: -800, description: 'haircut', type: 'cash_manual' });
    s.goals = [{ id: 'g1', name: 'Holiday', target: 40000, saved: 5000, weeklyContribution: 2000, status: 'active', createdAt: MON }];
    if (o.texted) s.flags.lastInboundAt = MON;
    w.store.put(s);
    const now = new Date(MON);
    for (const id of [w.userId, 'u-other-1', 'u-other-2']) learnFromUser(library, { userId: id, country: 'GB', key: 'ZQX HOLDINGS', category: 'Transport', now, bankTypes: ['card'] });
    return { ...w, library, before: structuredClone(w.store.require(w.userId)) };
  }
  const strip = (s: UserState) => ({ ...s, outbox: undefined, inbox: undefined });
  const GROUPS: [string, (s: UserState) => unknown][] = [
    ['paidAt, trial dates and the pay token', (s) => [s.profile.paidAt, s.profile.trialEndsAt, s.profile.joinedAt, s.profile.payToken, s.profile.payTokenAt]],
    ['the linked bank (bank.*) and its sealed credential', (s) => s.bank],
    ['the linking state', (s) => s.onboarding],
    ['transactions and cash logs', (s) => s.txns],
    ['flags.slotsFired', (s) => s.flags.slotsFired],
    ['heldPay', (s) => s.flags.heldPay],
    ['subRemindersOwed and the reminder switch', (s) => [s.flags.subRemindersOwed, s.flags.subReminders]],
    ['an open same_payment flow', (s) => s.flow],
    ['memories (MemoryItem.promised)', (s) => s.memories],
    ['their own rules (remembered answers, keyed with an amount for bare wording)', (s) => s.rules],
    ['goals and questions', (s) => [s.goals, s.questions]],
    ['name, email, persona and consent', (s) => [s.profile.name, s.profile.email, s.profile.personaId, s.profile.consentAt]],
  ];
  const stranger = { name: 'Mallory', phone: PHONE, personaId: 'bank', consent: true, email: 'mallory@example.com', channel: 'imessage' as const, sendToIMessage: true };

  it.each(GROUPS)('%s survive a sign-up for the same number (and are not empty to begin with)', async (_name, pick) => {
    const w = await rich();
    expect(JSON.stringify(pick(w.before)).length).toBeGreaterThan(8);
    const out = await onboardUser(w.deps, stranger);
    expect(out.userId).toBe(w.userId);
    expect(w.store.list()).toHaveLength(1);
    expect(pick(w.store.require(w.userId))).toEqual(pick(w.before));
    // The same through a demo-bank sign-up form.
    await onboardUser(w.deps, { ...stranger, personaId: 'sam' });
    expect(pick(w.store.require(w.userId))).toEqual(pick(w.before));
  });

  it('re-sign-up keeps paidAt and trial dates (and an unpaid trial is not restarted)', async () => {
    const w = await rich({ texted: true, paid: true });
    expect(w.before.profile.paidAt).toBeDefined();
    await onboardUser(w.deps, stranger);
    expect(w.store.require(w.userId).profile.paidAt).toBe(w.before.profile.paidAt);
    expect(w.store.require(w.userId).profile.trialEndsAt).toBe(w.before.profile.trialEndsAt);

    const u = await rich({ texted: true, paid: false });
    u.setNow(plus(MON, 5 * DAY));
    await onboardUser(u.deps, stranger);
    const s = u.store.require(u.userId);
    expect(s.profile.paidAt).toBeUndefined();
    expect(s.profile.trialEndsAt).toBe(u.before.profile.trialEndsAt);
    expect(s.profile.joinedAt).toBe(u.before.profile.joinedAt);
    expect(s.profile.payToken).toBe(u.before.profile.payToken);
  });

  it('their votes in the shared category library survive', async () => {
    const w = await rich();
    await onboardUser(w.deps, stranger);
    expect(w.library.get('ZQX HOLDINGS', 'GB')).toMatchObject({ source: 'user', category: 'Transport' });
    expect(w.library.contributors('ZQX HOLDINGS', 'GB')).toContain(w.userId);
  });

  it('a trusted number (it has texted): NOTHING changes, no second welcome, one short line', async () => {
    const w = await rich({ texted: true });
    const out = await onboardUser(w.deps, stranger);
    expect(out).toEqual({ userId: w.userId, existing: true });
    const after = w.store.require(w.userId);
    expect(strip(after)).toEqual(strip(w.before)); // not even the consent time, the app or the name
    expect(after.outbox.slice(w.before.outbox.length).map((m) => [m.kind, m.text])).toEqual([['reply', alreadySetUp()]]);
    expect(after.outbox.filter((m) => m.kind === 'intro' || m.kind === 'welcome')).toHaveLength(w.before.outbox.filter((m) => m.kind === 'intro' || m.kind === 'welcome').length);
    // Typing the number again soon after sends nothing more.
    await onboardUser(w.deps, stranger);
    expect(w.store.require(w.userId).outbox).toHaveLength(after.outbox.length);
  });

  it('the line is not sent in quiet hours, while paused, or to a number that has not texted', async () => {
    const quiet = await rich({ texted: true });
    quiet.setNow('2026-11-09T22:00:00.000Z');
    await onboardUser(quiet.deps, stranger);
    expect(quiet.store.require(quiet.userId).outbox).toHaveLength(quiet.before.outbox.length);

    const paused = await rich({ texted: true });
    const p = paused.store.require(paused.userId);
    p.profile.paused = true;
    paused.store.put(p);
    await onboardUser(paused.deps, stranger);
    expect(paused.store.require(paused.userId).outbox).toHaveLength(paused.before.outbox.length);

    const pending = await rich({ texted: false });
    await onboardUser(pending.deps, stranger);
    expect(pending.store.require(pending.userId).outbox).toHaveLength(pending.before.outbox.length);
  });

  it('a pending number (nobody has texted from it yet) takes only a new consent time and app choice; nothing is sent', async () => {
    const w = await rich({ texted: false });
    w.setNow(plus(MON, HOUR));
    await onboardUser(w.deps, stranger);
    const after = w.store.require(w.userId);
    const expected = structuredClone(w.before);
    expected.profile.consentAt = plus(MON, HOUR);
    expected.flags.channel = 'imessage';
    expected.flags.sendToIMessage = true;
    expected.flags.sendToWhatsApp = false;
    expect(strip(after)).toEqual(strip(expected));
    expect(after.outbox).toHaveLength(w.before.outbox.length);
    expect(after.profile.name).toBe('Sam');
    expect(after.profile.email).toBe('sam@example.com');
  });

  // Task 8.2 rework: the name and email above are kept because this account has something at stake (paidAt, a pay token, a bank).
  // The same pending number with NOTHING at stake has a disputed name and email cleared (onboard.ts CLEAR_DISPUTED_SIGN_UP), never replaced.
  it('a pending number with no payment, subscription or bank: a different name or email clears both; consent and app as above; nothing sent', async () => {
    const w = await rich({ texted: false });
    const s = w.store.require(w.userId);
    delete s.profile.paidAt;
    delete s.profile.subscription;
    delete s.bank;
    w.store.put(s);
    const before = structuredClone(s);
    w.setNow(plus(MON, HOUR));
    await onboardUser(w.deps, stranger);
    const after = w.store.require(w.userId);
    const expected = structuredClone(before);
    expected.profile.consentAt = plus(MON, HOUR);
    expected.profile.name = '';
    delete expected.profile.email;
    expected.flags.channel = 'imessage';
    expected.flags.sendToIMessage = true;
    expected.flags.sendToWhatsApp = false;
    expect(strip(after)).toEqual(strip(expected));
    expect(after.outbox).toHaveLength(before.outbox.length);
    expect(after.profile.name).not.toBe(stranger.name);
  });

  it('a sign-up that is not valid still fails for a known number, and nothing changes', async () => {
    const w = await rich();
    await expect(onboardUser(w.deps, { ...stranger, consent: false })).rejects.toThrow('Tick the box');
    await expect(onboardUser(w.deps, { ...stranger, email: 'not an email' })).rejects.toThrow('email');
    expect(strip(w.store.require(w.userId))).toEqual(strip(w.before));
  });
});

// =====================================================================================================================
describe('6. a number is only messaged once it has texted Stash first', () => {
  it('WhatsApp: a web sign-up sends NOTHING; the first text from the number releases the welcome and first question, in order', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, w.whatsapp);
    const welcome = w.store.require(userId).outbox.map((m) => m.kind);
    expect(welcome).toEqual(['welcome', 'question']);
    expect(w.sent).toHaveLength(0);
    expect(w.store.require(userId).outbox.map((m) => m.delivery)).toEqual([
      { channel: 'whatsapp', ok: false, status: 'held' }, { channel: 'whatsapp', ok: false, status: 'held' },
    ]);
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
    expect(w.sent.map((m) => [m.channel, m.to])).toEqual([['whatsapp', `whatsapp:${PHONE}`], ['whatsapp', `whatsapp:${PHONE}`]]);
    expect(w.sent.map((m) => m.text)).toEqual(w.store.require(userId).outbox.map((m) => m.text));
    expect(w.store.require(userId).outbox).toHaveLength(2); // "Hi Stash" got no reply of its own
    expect(w.store.require(userId).outbox.every((m) => m.delivery?.ok === true)).toBe(true);
    // From now on the number is trusted: a text gets an answer on WhatsApp.
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'how much can I spend today', channel: 'whatsapp' });
    expect(w.sent.length).toBeGreaterThan(2);
  });

  it('the bank-in-chat flow: the intro and the bank link wait too', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, { ...w.whatsapp, personaId: 'bank', email: 'sam@example.com' });
    expect(w.store.require(userId).outbox.map((m) => m.kind)).toEqual(['intro', 'link']);
    expect(w.sent).toHaveLength(0);
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
    expect(w.sent).toHaveLength(2);
    expect(w.sent[1].text).toContain('/link/');
  });

  it('iMessage: the same rule (this was already so for iMessage)', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, w.imessage);
    expect(w.sent).toHaveLength(0);
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'imessage' });
    expect(w.sent).toHaveLength(w.store.require(userId).outbox.length);
    expect(w.sent.every((m) => m.channel === 'imessage')).toBe(true);
  });

  it('nothing proactive, no pay text and no link text ever goes to a number that has not texted; after it texts, they do', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, w.whatsapp);
    const kinds = ['daily_reminder', 'over_alert', 'eod_rebalance', 'weekly_review', 'bill_heads_up', 'income_landed', 'sub_reminder', 'event_eve', 'reply'] as const;
    for (const k of kinds) await w.deps.send(userId, k, `proactive ${k}`);
    await w.deps.send(userId, 'trial', trialEnded(payUrl(w.deps, w.store.require(userId)), '£4.99 a month'));
    await w.deps.send(userId, 'link', `A link ${linkUrl(w.deps, 'abc')}`);
    expect(w.sent).toHaveLength(0);
    const statuses = w.store.require(userId).outbox.slice(2).map((m) => m.delivery?.status);
    expect(statuses.slice(0, -1)).toEqual([...kinds, 'trial'].map(() => 'unverified'));
    expect(statuses.at(-1)).toBe('held'); // a link text waits like the welcome does
    // A text from the simulator is not the person: it does not make the number trusted.
    await handleInbound(w.deps, { userId, text: 'hi', channel: 'simulator' });
    await w.deps.send(userId, 'weekly_review', 'still nothing');
    expect(w.sent).toHaveLength(0);
    // The person texts: the sign-up messages and the held link go (in order), the proactive ones that were not sent stay unsent.
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
    expect(w.sent.map((m) => m.text)).toEqual([
      ...w.store.require(userId).outbox.filter((m) => m.delivery?.status !== 'unverified' && m.kind !== 'reply' && m.text !== 'still nothing').map((m) => m.text),
    ]);
    expect(w.sent.some((m) => m.text.includes('proactive'))).toBe(false);
    const n = w.sent.length;
    await w.deps.send(userId, 'weekly_review', 'now it goes');
    expect(w.sent).toHaveLength(n + 1);
  });

  it('a text from one number never releases, or trusts, another number\'s account', async () => {
    const w = live();
    const a = await onboardUser(w.deps, w.whatsapp);
    const b = await onboardUser(w.deps, { ...w.whatsapp, phone: '+447700900456' });
    await receiveInbound(w.deps, w.send, { phone: '+447700900456', text: 'Hi Stash', channel: 'whatsapp' });
    expect(w.sent.every((m) => m.to === 'whatsapp:+447700900456')).toBe(true);
    expect(w.sent).toHaveLength(2);
    expect(w.store.require(a.userId).outbox.every((m) => m.delivery?.status === 'held')).toBe(true);
    expect(w.store.require(b.userId).outbox.every((m) => m.delivery?.ok === true)).toBe(true);
  });

  it('trust is per app: a first text on iMessage does not open WhatsApp', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, w.whatsapp);
    await handleInbound(w.deps, { phone: PHONE, text: 'Hi', channel: 'imessage' });
    const s = w.store.require(userId);
    s.flags.channel = 'whatsapp'; // they go back to answering on WhatsApp
    w.store.put(s);
    await w.deps.send(userId, 'weekly_review', 'x');
    expect(w.sent.filter((m) => m.channel === 'whatsapp')).toHaveLength(0);
  });

  it('a sign-up for a number that belongs to a trusted user cannot change that user\'s name, email, app or anything else, and sends one line', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, w.whatsapp);
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
    w.sent.length = 0;
    const before = structuredClone(w.store.require(userId));
    const out = await onboardUser(w.deps, { name: 'Mallory', phone: '07700 900123', personaId: 'bank', consent: true, email: 'mallory@example.com', channel: 'imessage', sendToIMessage: true });
    expect(out.userId).toBe(userId);
    const after = w.store.require(userId);
    expect(after.profile).toEqual(before.profile);
    expect(after.flags).toEqual(before.flags);
    expect(after.txns).toEqual(before.txns);
    expect(w.sent.map((m) => m.text)).toEqual([alreadySetUp()]);
    expect(w.sent[0].channel).toBe('whatsapp');
  });

  it('the sign-up response tells everyone the same one line, and never says whether the number already had a Stash', async () => {
    const dir = tmpDir();
    const w = live();
    const handlers: AppHandlers = {
      onboard: (i) => onboardUser(w.deps, i), inbound: async () => {}, view: () => ({}) as UserView, scenario: async () => {},
      setClock: async () => {}, advanceClock: async () => {}, reset: async () => {}, setWhatsApp: () => {}, setIMessage: () => {},
    };
    const app = asAdmin(await buildServer({ store: w.store, clock: w.clock, handlers, env: ADMIN_ENV, webDir: dir, waitlist: createWaitlist() }));
    const body = { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true };
    const first = await app.inject({ method: 'POST', url: '/api/onboard', payload: body });
    const second = await app.inject({ method: 'POST', url: '/api/onboard', payload: { ...body, name: 'Somebody else' } });
    for (const r of [first, second]) {
      expect(r.statusCode).toBe(200);
      expect(Object.keys(r.json()).sort()).toEqual(['textFirst', 'userId']);
      expect(r.json().textFirst).toBe(TEXT_FIRST_LINE);
    }
    expect(second.json().userId).toBe(first.json().userId);
    expect(TEXT_FIRST_LINE).not.toContain('\n');
    expect(TEXT_FIRST_LINE).toMatch(/text Stash/i);
    expect(w.store.list()).toHaveLength(1);
  });
});

describe('6b. held messages are released once, even when two first texts arrive together', () => {
  const slow = () => { let release!: () => void; const hold = new Promise<void>((r) => { release = r; }); return { hold, release }; };

  for (const app of ['whatsapp', 'imessage'] as const) {
    it(`${app}: two first texts at once send the welcome and the first question exactly once each`, async () => {
      const { hold, release } = slow();
      const w = live({ hold });
      const { userId } = await onboardUser(w.deps, app === 'whatsapp' ? w.whatsapp : w.imessage);
      const [welcome, question] = w.store.require(userId).outbox.map((m) => m.text);
      const a = receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi', channel: app });
      const b = receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Stash', channel: app });
      await settle();
      release();
      await Promise.all([a, b]);
      // (Production readiness R8-2: iMessage is sent the words without the bold stars; the thread keeps them.)
      const went = (t: string) => (app === 'imessage' ? plainForIMessage(t) : t);
      expect(w.sent.filter((m) => m.text === went(welcome))).toHaveLength(1);
      expect(w.sent.filter((m) => m.text === went(question))).toHaveLength(1);
      expect(w.store.require(userId).outbox.slice(0, 2).every((m) => m.delivery?.ok === true)).toBe(true);
      // The second text was read after the welcome, as an ordinary text.
      expect(w.store.require(userId).inbox.map((m) => m.text)).toEqual(['Hi', 'Stash']);
    });

    it(`${app}: two flushes at once (nothing above them to queue) still send each held message once`, async () => {
      const { hold, release } = slow();
      const w = live({ hold });
      const { userId } = await onboardUser(w.deps, app === 'whatsapp' ? w.whatsapp : w.imessage);
      recordInbound(w.store, w.clock, userId, 'Hi Stash', app);
      const first = w.send.flushHeld(userId);
      const second = w.send.flushHeld(userId);
      await settle();
      release();
      expect(await Promise.all([first, second])).toEqual([2, 0]);
      expect(w.sent).toHaveLength(2);
    });
  }

  it('a restart in the middle of a flush sends nothing twice (what was claimed is not sent again)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-restart-'));
    try {
      const file = join(dir, 'state.json');
      const { hold, release } = slow();
      const w = live({ hold, file });
      const { userId } = await onboardUser(w.deps, w.whatsapp);
      const [welcome, question] = w.store.require(userId).outbox.map((m) => m.text);
      const first = receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
      await settle();
      expect(w.sent).toHaveLength(1); // the welcome is out at the provider; the first send has not come back
      // The process restarts here: a new store is read from the file the first one wrote, with its own sender.
      const again = live({ file });
      expect(again.store.require(userId).outbox.slice(0, 2).map((m) => m.delivery?.status)).toEqual(['sending', 'sending']);
      await receiveInbound(again.deps, again.send, { phone: PHONE, text: 'Hi again', channel: 'whatsapp' });
      await again.send.flushHeld(userId);
      expect(again.sent.some((m) => m.text === welcome || m.text === question)).toBe(false);
      release();
      await first;
      expect(w.sent.filter((m) => m.text === welcome)).toHaveLength(1);
      expect(w.sent.filter((m) => m.text === question)).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a link held since sign-up is made again when it is released after LINK_TTL_MS, so the first link works', async () => {
    const w = live();
    const { userId } = await onboardUser(w.deps, { ...w.whatsapp, personaId: 'bank', email: 'sam@example.com' });
    const old = w.store.require(userId).onboarding!.linkToken;
    w.clock.set(plus(MON, DAY + 60_000));
    await receiveInbound(w.deps, w.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
    const fresh = w.store.require(userId).onboarding!.linkToken;
    expect(fresh).not.toBe(old);
    const linkText = w.sent.find((m) => m.text.includes('/link/'))!.text;
    expect(linkText).toContain(`/link/${fresh}`);
    expect(linkText).not.toContain(old);
    expect(findByLinkToken(w.deps, fresh)?.profile.userId).toBe(userId);
    expect(findByLinkToken(w.deps, old)).toBeUndefined();
    // Released inside the window, the link is left as it was.
    const w2 = live();
    const u2 = await onboardUser(w2.deps, { ...w2.whatsapp, personaId: 'bank', email: 'sam@example.com' });
    const same = w2.store.require(u2.userId).onboarding!.linkToken;
    await receiveInbound(w2.deps, w2.send, { phone: PHONE, text: 'Hi Stash', channel: 'whatsapp' });
    expect(w2.store.require(u2.userId).onboarding!.linkToken).toBe(same);
  });
});

// =====================================================================================================================
describe('7. removing a user takes back everything of theirs', () => {
  const NOW = new Date(MON);
  const SHOP = 'ZQX HOLDINGS';
  async function withVotes() {
    const store = createStore();
    const clock = createClock(MON);
    const library = createCategoryLibrary();
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library, baseUrl: BASE };
    const { userId } = await onboardUser(deps, sam);
    for (const id of [userId, 'u-b', 'u-c']) learnFromUser(library, { userId: id, country: 'GB', key: SHOP, category: 'Food', now: NOW, bankTypes: ['card'] });
    expect(library.get(SHOP, 'GB')).toMatchObject({ source: 'user', category: 'Food' });
    expect(library.contributors(SHOP, 'GB')).toContain(userId);
    return { store, deps, library, userId };
  }

  it('the control panel\'s reset scenario also removes their votes from the shared library', async () => {
    const w = await withVotes();
    await runScenario(w.deps, w.userId, 'reset');
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.library.get(SHOP, 'GB')).toBeUndefined(); // the promotion they were part of is withdrawn
    expect(w.library.contributors(SHOP, 'GB')).toEqual([]);
  });

  it('the Welcome replay is a reset (same id, fresh record, votes taken back)', async () => {
    const w = await withVotes();
    const s = w.store.require(w.userId);
    s.flags.streak = 3;
    w.store.put(s);
    await runScenario(w.deps, w.userId, 'welcome');
    expect(w.store.require(w.userId).flags.streak).toBe(0);
    expect(w.library.contributors(SHOP, 'GB')).not.toContain(w.userId);
    expect(w.library.get(SHOP, 'GB')).toBeUndefined();
  });

  it('removeUser and removeAllUsers do the same for the admin reset routes, and no one else\'s votes are touched', async () => {
    const { removeAllUsers, removeUser } = await import('../src/brain/identity');
    const w = await withVotes();
    learnFromUser(w.library, { userId: 'u-d', country: 'GB', key: 'OTHER SHOP LTD', category: 'Bills', now: NOW, bankTypes: ['card'] });
    removeUser(w.deps, w.userId);
    expect(w.store.list()).toHaveLength(0);
    expect(w.library.contributors(SHOP, 'GB')).toEqual([]);
    const second = await withVotes();
    const other = await onboardUser(second.deps, { ...sam, phone: '+447700900456' });
    removeAllUsers(second.deps);
    expect(second.store.list()).toHaveLength(0);
    expect(second.library.get(SHOP, 'GB')).toBeUndefined();
    expect(other.userId).toBeDefined();
  });

  it('leaves no field of theirs in the saved store file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-gone-'));
    try {
      const file = join(dir, 'state.json');
      const store = createStore({ file });
      const clock = createClock(MON);
      const library = createCategoryLibrary();
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library, baseUrl: BASE };
      const { userId } = await onboardUser(deps, { name: 'Zebediah', phone: '+447700911222', personaId: 'bank', consent: true, email: 'zeb.unique@example.com' });
      const s = store.require(userId);
      s.bank = { provider: 'truelayer', credential: 'v1.sealed-credential-zzz', accounts: [], ownNames: ['ZEBEDIAH QUINCE'], status: 'ok', relinkToken: 'relink-token-zzz' };
      s.memories = [{ id: 'm', kind: 'fact', key: 'fact:student', label: 'Student zzz', at: MON, status: 'active' }];
      store.put(s);
      const other = await onboardUser(deps, { ...sam, personaId: 'bank', email: 'other@example.com' });
      const token = s.onboarding!.linkToken;
      const payToken = s.profile.payToken!;
      expect(readFileSync(file, 'utf8')).toContain('zeb.unique@example.com');
      await runScenario(deps, userId, 'reset');
      const text = readFileSync(file, 'utf8');
      for (const trace of [userId, '+447700911222', '447700911222', 'zeb.unique@example.com', 'Zebediah', 'ZEBEDIAH', 'sealed-credential-zzz', 'relink-token-zzz', token, payToken, 'Student zzz']) {
        expect(text, trace).not.toContain(trace);
      }
      expect(text).toContain(other.userId); // the other user is still there
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('no code outside brain/identity.ts removes a user directly (it would skip the library clean-up)', () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p);
      }
    };
    walk(join(__dirname, '..', 'src'));
    walk(join(__dirname, '..', 'scripts'));
    const offenders = files.filter((f) => !f.endsWith(join('store', 'store.ts')) && !f.endsWith(join('brain', 'identity.ts')))
      .filter((f) => /\bstore\.(?:remove|clear)\(/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});

// ---- helpers that need the filesystem ----------------------------------------------------------------------------
const dirs: string[] = [];
function tmpDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'stash-identity-web-'));
  mkdirSync(join(dir, 'sub'));
  writeFileSync(join(dir, 'onboard.html'), '<h1>onboard</h1>');
  dirs.push(dir);
  return dir;
}
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

// Security audit, promise P4 ("someone holding the phone cannot redirect money or take the record"): the recovery reply NOT ME that every
// S6.4 notice names, and the bypasses found in the P4 area. Through the real router, the real link, verify and split routes and the
// software authenticator making real ES256 answers. Demo persona Sam, Monday 16 Nov 2026 London. Synthetic people only; no network.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { createProviders } from '../src/bank';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { clearVerifiedHooks } from '../src/lock/verifyLink';
import { enrol, startEnrol } from '../src/lock/passkey';
import { PASSKEY_TRUST_MS } from '../src/lock/strength';
import { privateModeOn } from '../src/lock/privateMode';
import * as sec from '../src/copy/security';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { softAuthenticator, type SoftAuthenticator } from './helpers/softAuthenticator';
import type { Deps, OutboundMessage, UserState } from '../src/types';

const BASE = 'https://stash.test';
const MON = '2026-11-16';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NAME = 'Zebedee Quartermain';
const OLD = `my bank details are 40-11-62 87654321 ${NAME}`;
const NEW = `my bank details are 20-97-31 73190428 ${NAME}`;

afterEach(() => { vi.unstubAllEnvs(); clearVerifiedHooks(); });

type Env = Record<string, string>;
const ON: Env = { PASSKEY_ENABLED: '1', SPLIT_ENABLED: '1' };

async function world(env: Env = ON) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(londonAt(MON, '09:00').toISOString());
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
  const app: FastifyInstance = asAdmin(fastify());
  await app.register(formbody);
  const routeEnv = { ...ADMIN_ENV, ...env, PUBLIC_BASE_URL: BASE };
  registerLinkRoutes(app, { deps, providers: createProviders(routeEnv, globalThis.fetch, () => clock.now()), env: routeEnv, baseUrl: BASE });
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'whatsapp' });
  const later = (ms: number) => clock.set(new Date(clock.now().getTime() + ms).toISOString());
  const post = (token: string, step: 'options' | 'result', body: unknown = {}) =>
    app.inject({ method: 'POST', url: `/verify/${token}/${step}`, headers: { 'content-type': 'application/json', origin: BASE }, payload: JSON.stringify(body) });
  const check = async (token: string, auth: SoftAuthenticator) => {
    const opt = await post(token, 'options');
    if (opt.statusCode !== 200) return { mode: 'dead', status: opt.statusCode, body: {} as Record<string, unknown> };
    const o2 = opt.json() as { mode: string; publicKey: { challenge: string; rp?: { id: string }; rpId?: string; user?: { id: string } } };
    const pk = o2.publicKey;
    const answer = o2.mode === 'create'
      ? auth.create({ challenge: pk.challenge, rpId: pk.rp!.id, origin: BASE, userHandle: pk.user!.id })
      : auth.get({ challenge: pk.challenge, rpId: pk.rpId!, origin: BASE });
    const res = await post(token, 'result', answer);
    return { mode: o2.mode, status: res.statusCode, body: res.json() as Record<string, unknown> };
  };
  return { store, clock, deps, app, userId, s, say, later, post, check };
}
type World = Awaited<ReturnType<typeof world>>;

/** A passkey added straight through lock/passkey.ts. Default: a day old (strong). `young`: added now. `origin` as the route records it. */
function addPasskey(w: World, o: { young?: boolean; origin?: 'bank_link' | 'chat' | 'risky_link' } = {}): SoftAuthenticator {
  const auth = softAuthenticator();
  const st = w.s();
  const opts = { baseUrl: BASE, env: { PASSKEY_ENABLED: '1' } };
  const started = startEnrol(st, opts, 'test-enrol', w.clock.now());
  if (!started.ok) throw new Error(started.why);
  const added = enrol(st, opts, auth.create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: BASE, userHandle: started.options.user.id }), 'test-enrol', w.clock.now());
  if (!added.ok) throw new Error(added.why);
  const cred = st.passkey!.creds.find((c) => c.id === added.credentialId)!;
  if (!o.young) cred.addedAt = new Date(w.clock.now().getTime() - DAY).toISOString() as never;
  if (o.origin) cred.origin = o.origin;
  w.store.put(st);
  return auth;
}

const tokenIn = (text: string): string => /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';
const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const credIds = (s: UserState) => (s.passkey?.creds ?? []).map((c) => c.id);
const last4 = (s: UserState) => (s.payee && s.payee.kind === 'gb_bank' ? s.payee.accountNumber.slice(-4) : null);

/** Sam's confirmed pay-back details (first time: applied at once). */
async function confirmedPayee(w: World): Promise<void> {
  await w.say(OLD);
  await w.say('yes');
  expect(last4(w.s())).toBe('4321');
}

describe('P4 gap: a phone holder enrols their own passkey on an account that has none', () => {
  it('the owner\'s "NOT ME" removes the holder\'s young passkey, so it never becomes strong', async () => {
    const w = await world();
    await confirmedPayee(w);
    // The holder: "add face id", opens the link on their own phone and adds THEIR passkey (the account had none: no step-up).
    const holder = softAuthenticator();
    const add = await w.say('add face id');
    const added = await w.check(tokenIn(add[0]!.text), holder);
    expect(added.mode).toBe('create');
    expect(credIds(w.s())).toEqual([holder.credentialId]);
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_FACE_ID_ADDED);
    // The owner reads "Face ID was added ... Not you? Reply NOT ME." and replies.
    w.later(HOUR);
    const out = await w.say('NOT ME');
    expect(texts(out)).toEqual([sec.NOT_ME_DONE]);
    expect(w.s().passkey?.creds ?? []).toEqual([]);
    // Past PASSKEY_TRUST_MS the holder's passkey would have been strong: now there is none, so a change of pay-back details only holds.
    w.later(PASSKEY_TRUST_MS);
    const change = await w.say(NEW);
    expect(change[0]!.text).toMatch(/Put it on your split pages/);
    const held = await w.say('yes');
    expect(held[0]!.text).toMatch(/^Your pay-back details were changed\. They switch over at /);
    expect(held[0]!.text).not.toMatch(/\/verify\//);
    expect(last4(w.s())).toBe('4321');
    await w.app.close();
  });
});

describe('P4 NOT ME: it only cancels or undoes', () => {
  it('a holder who turned private mode on with their new passkey: NOT ME removes it; private mode stays on (FAIL-SAFE) and stays reachable', async () => {
    const w = await world();
    const holder = softAuthenticator();
    const on = await w.say('private mode on');
    expect((await w.check(tokenIn(on[0]!.text), holder)).mode).toBe('create'); // no passkey: added on the spot, counts for private_on
    expect(privateModeOn(w.s())).toBe(true);
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_PRIVATE_ON);
    expect(texts(await w.say('not me'))).toEqual([sec.NOT_ME_DONE]);
    expect(w.s().passkey).toBeUndefined();
    // Not turned off by a text: whoever sent it would then read the figures in chat.
    expect(privateModeOn(w.s())).toBe(true);
    // Reachable: the owner's "private mode off" link adds the owner's Face ID (it cannot pass yet), and once that is 12 hours old it does.
    const owner = softAuthenticator();
    const off = await w.say('private mode off');
    const first = await w.check(tokenIn(off[0]!.text), owner);
    expect(first).toMatchObject({ mode: 'create', body: { ok: true, wait: 'added' } });
    expect(privateModeOn(w.s())).toBe(true);
    w.later(PASSKEY_TRUST_MS);
    const again = await w.say('private mode off');
    expect((await w.check(tokenIn(again[0]!.text), owner)).body).toEqual({ ok: true });
    expect(privateModeOn(w.s())).toBe(false);
    await w.app.close();
  });

  it('never removes a strong passkey (a day old, or from the bank-link page even when new); removes only the young ones', async () => {
    const w = await world();
    const old = addPasskey(w);
    const bank = addPasskey(w, { young: true, origin: 'bank_link' });
    const chat = addPasskey(w, { young: true, origin: 'chat' });
    const risky = addPasskey(w, { young: true, origin: 'risky_link' });
    expect(credIds(w.s())).toHaveLength(4);
    expect(texts(await w.say('that wasn\'t me'))).toEqual([sec.NOT_ME_DONE]);
    expect(credIds(w.s()).sort()).toEqual([old.credentialId, bank.credentialId].sort());
    expect(credIds(w.s())).not.toContain(chat.credentialId);
    expect(credIds(w.s())).not.toContain(risky.credentialId);
    await w.app.close();
  });

  it('discards a waiting payback change and ends every live link; confirmed details stay exactly as they were', async () => {
    const w = await world();
    await confirmedPayee(w);
    const payee = JSON.stringify(w.s().payee);
    addPasskey(w, { young: true, origin: 'chat' }); // only a young one: the change waits (the hold), no link
    await w.say(NEW);
    await w.say('yes');
    expect(w.s().payeeChange).toBeDefined();
    const links = [await w.say('remove face id'), await w.say('private mode on')].map((o) => tokenIn(o[0]!.text));
    for (const t of links) expect((await w.post(t, 'options')).statusCode).toBe(200);
    expect(texts(await w.say('NOT ME!'))).toEqual([sec.NOT_ME_DONE]);
    expect(w.s().payeeChange).toBeUndefined();
    expect(JSON.stringify(w.s().payee)).toBe(payee);
    expect(w.s().verifyLinks).toBeUndefined();
    for (const t of links) expect((await w.post(t, 'options')).statusCode).toBe(404);
    // The hold can never switch over now: past it, the old details are still the ones in force.
    w.later(PASSKEY_TRUST_MS + HOUR);
    await w.say('hi');
    expect(last4(w.s())).toBe('4321');
    await w.app.close();
  });

  it('a strong passkey alone, a waiting change made with it: NOT ME discards the change and leaves the passkey', async () => {
    const w = await world();
    await confirmedPayee(w);
    const owner = addPasskey(w);
    await w.say(NEW);
    const verify = await w.say('yes');
    expect(verify[0]!.text).toMatch(/^To change your pay-back details, confirm it's you: /);
    expect(texts(await w.say('not me'))).toEqual([sec.NOT_ME_DONE]);
    expect(credIds(w.s())).toEqual([owner.credentialId]);
    expect(w.s().payeeChange).toBeUndefined();
    expect((await w.post(tokenIn(verify[0]!.text), 'options')).statusCode).toBe(404);
    expect(last4(w.s())).toBe('4321');
    await w.app.close();
  });

  it('with nothing to cancel and no recent notice, "not me" is an ordinary message: the reply is the one it gets with the switch off', async () => {
    const off = await world({ SPLIT_ENABLED: '1' });
    const base = texts(await off.say('not me'));
    await off.app.close();
    const w = await world();
    addPasskey(w); // a strong one: nothing to cancel
    const before = JSON.stringify(w.s().passkey);
    expect(texts(await w.say('not me'))).toEqual(base);
    expect(base).not.toEqual([sec.NOT_ME_DONE]);
    expect(JSON.stringify(w.s().passkey)).toBe(before);
    // In a sentence it is never the reply.
    addPasskey(w, { young: true });
    const n = credIds(w.s()).length;
    await w.say('it was not me who spent that');
    expect(credIds(w.s())).toHaveLength(n);
    await w.app.close();
  });

  it('switch off: "not me" and HELP are exactly as before, and nothing is written', async () => {
    const env: Env = { SPLIT_ENABLED: '1' };
    const a = await world(env);
    const b = await world(env);
    for (const t of ['NOT ME', 'not me', "that wasn't me", 'help']) expect(texts(await b.say(t)), t).toEqual(texts(await a.say(t)));
    expect(b.s().lock).toBeUndefined();
    await a.app.close();
    await b.app.close();
  });

  it('HELP keeps its usual line and gains one line naming NOT ME only while a notice is recent', async () => {
    const off = await world({ SPLIT_ENABLED: '1' });
    const usual = texts(await off.say('help'));
    await off.app.close();
    const w = await world();
    expect(texts(await w.say('help'))).toEqual(usual); // no notice yet
    const add = await w.say('add face id');
    await w.check(tokenIn(add[0]!.text), softAuthenticator());
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_FACE_ID_ADDED);
    const withLine = texts(await w.say('help'));
    expect(withLine).toEqual([`${usual[0]}\n${sec.NOT_ME_HELP_LINE}`]);
    w.later(25 * HOUR);
    expect(texts(await w.say('help'))).toEqual(usual);
    await w.app.close();
  });

  it(`rate limit: the reply goes ${3} times in 24 hours; after that NOT ME still cancels, with no reply`, async () => {
    const w = await world();
    const add = await w.say('add face id');
    await w.check(tokenIn(add[0]!.text), softAuthenticator());
    for (let i = 0; i < 3; i += 1) expect(texts(await w.say('not me'))).toEqual([sec.NOT_ME_DONE]);
    addPasskey(w, { young: true });
    expect(texts(await w.say('not me'))).toEqual([]);
    expect(w.s().passkey).toBeUndefined(); // still cancelled
    w.later(DAY + HOUR);
    addPasskey(w, { young: true });
    expect(texts(await w.say('not me'))).toEqual([sec.NOT_ME_DONE]);
    await w.app.close();
  });

  it('a dormant number (DORMANT_GUARD=1): NOT ME gets only the verify line and strips nothing (the new holder of a recycled number)', async () => {
    const w = await world({ ...ON, DORMANT_GUARD: '1' });
    w.later(91 * DAY);
    const owner = addPasskey(w, { young: true, origin: 'chat' });
    const out = await w.say('not me');
    expect(out).toHaveLength(1);
    expect(out[0]!.text).toMatch(/^It's been a while\. Confirm it's you to carry on: https:\/\/stash\.test\/verify\//);
    expect(credIds(w.s())).toEqual([owner.credentialId]);
    await w.app.close();
  });

  it('private mode with a held message: NOT ME does not use up the release (the next text still releases it)', async () => {
    const w = await world();
    addPasskey(w);
    addPasskey(w, { young: true });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() as never, privateHeld: [{ at: w.clock.now().toISOString() as never, kind: 'daily_reminder', open: 'Morning. Have a good day.' }] };
    w.store.put(st);
    expect(texts(await w.say('not me'))).toEqual([sec.NOT_ME_DONE]);
    expect(w.s().lock?.privateHeld).toHaveLength(1);
    expect(texts(await w.say('ok'))).toEqual(['Morning. Have a good day.']);
    await w.app.close();
  });

  it('every new line is short, plain and asks nothing; each notice names NOT ME', () => {
    for (const l of [sec.NOT_ME_DONE, sec.NOT_ME_HELP_LINE]) {
      expect(checkMessage(l, 'reply'), l).toEqual([]);
      expect(l.replace('12 hours', ''), l).not.toMatch(/\?|[£₦$€]|\d/);
      expect(l.length).toBeLessThan(160);
    }
    for (const l of [sec.NOTICE_PAYEE_CHANGED, sec.NOTICE_FACE_ID_ADDED, sec.NOTICE_FACE_ID_REMOVED, sec.NOTICE_FACE_ID_REMOVED_PRIVATE_OFF,
      sec.NOTICE_DORMANT_VERIFIED, sec.NOTICE_PRIVATE_ON, sec.NOTICE_PRIVATE_OFF, sec.NOTICE_EXPORTED]) {
      expect(l.endsWith(sec.NOTICE_NOT_YOU)).toBe(true);
    }
    expect(sec.NOTICE_NOT_YOU).toBe('Not you? Reply NOT ME.');
  });
});

describe('P4 audit: bypasses found in the verify page', () => {
  it('a live "remove face id" link, once every passkey is gone, never adds one (it used to add the opener\'s passkey with no notice)', async () => {
    const w = await world();
    const owner = addPasskey(w, { young: true, origin: 'chat' });
    const l1 = tokenIn((await w.say('remove face id'))[0]!.text);
    const l2 = tokenIn((await w.say('remove face id'))[0]!.text);
    expect((await w.check(l1, owner)).body).toEqual({ ok: true });
    expect(w.s().passkey).toBeUndefined();
    const sent = w.s().outbox.length;
    // Whoever opens the second link now (the phone holder, or someone it was forwarded to) gets nothing: no ceremony, no passkey.
    const holder = softAuthenticator();
    const r = await w.check(l2, holder);
    expect(r.mode).not.toBe('create');
    expect(w.s().passkey?.creds ?? []).toEqual([]);
    expect(w.s().outbox.length).toBe(sent);
    await w.app.close();
  });
});

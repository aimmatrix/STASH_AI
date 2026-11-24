// Security run S4.2 (adding Face ID where they already are), S4.3 (the risky moments: pay-back details) and S4.5 (a number that went
// quiet), with the S6.4 notices. Through the real router (brain/router.ts), the real link, verify and split routes (server/linkRoutes.ts
// registers them) and the software authenticator making real ES256 answers. Demo persona Sam, Monday 16 Nov 2026 London.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { relinkUrl } from '../src/brain/linking';
import { createProviders } from '../src/bank';
import { createCategoryLibrary } from '../src/engine/categoryLibrary';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { advanceTo } from '../src/scheduler/scheduler';
import { buildSplitView } from '../src/split/page';
import { clearVerifiedHooks, createVerifyLink } from '../src/lock/verifyLink';
import { enrol, startEnrol } from '../src/lock/passkey';
import { DORMANT_DAYS, isDormant, lastProvedMs } from '../src/lock/dormant';
import { PAYEE_CHANGE_HOLD_MS } from '../src/lock/payeeChange';
import { HIDDEN_GENERAL, HIDDEN_LINES, hiddenFormText } from '../src/lock/hiddenForm';
import * as sec from '../src/copy/security';
import * as vcopy from '../src/copy/verify';
import { help } from '../src/copy/replies';
import { checkMessage } from '../src/copy/format';
import { signUp } from './support/signUp';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { bankWorld } from './support/fakeBank';
import { softAuthenticator, type SoftAuthenticator } from './helpers/softAuthenticator';
import { SCENARIO_STEPS } from './helpers/sweep';
import type { Deps, OutboundKind, OutboundMessage, UserState } from '../src/types';

const BASE = 'https://stash.test';
const MON = '2026-11-16';
const DAY = 24 * 60 * 60 * 1000;
const NAME = 'Zebedee Quartermain';
const OLD = `my bank details are 40-11-62 87654321 ${NAME}`;
const NEW = `my bank details are 20-97-31 73190428 ${NAME}`;

afterEach(() => { vi.unstubAllEnvs(); clearVerifiedHooks(); });

type Env = Record<string, string>;
const ON: Env = { PASSKEY_ENABLED: '1', SPLIT_ENABLED: '1', DORMANT_GUARD: '1' };

/** A world: one demo person (Sam), the link, verify and split routes, and helpers to text and to pass a Face ID check over HTTP. */
async function world(env: Env = ON, o: { persona?: string } = {}) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(londonAt(MON, '09:00').toISOString());
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library: createCategoryLibrary(), baseUrl: BASE };
  const pending: Promise<void>[] = [];
  const app: FastifyInstance = asAdmin(fastify());
  await app.register(formbody);
  const routeEnv = { ...ADMIN_ENV, ...env, PUBLIC_BASE_URL: BASE };
  registerLinkRoutes(app, {
    deps, providers: createProviders(routeEnv, globalThis.fetch, () => clock.now()), env: routeEnv, baseUrl: BASE, onBackground: (p) => { pending.push(p); },
  });
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: o.persona ?? 'sam', consent: true });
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
  /** One whole check through HTTP: options, the authenticator, result. */
  const check = async (token: string, auth: SoftAuthenticator) => {
    const o2 = (await post(token, 'options')).json() as { mode: string; publicKey: { challenge: string; rp?: { id: string }; rpId?: string; user?: { id: string } } };
    const pk = o2.publicKey;
    const answer = o2.mode === 'create'
      ? auth.create({ challenge: pk.challenge, rpId: pk.rp!.id, origin: BASE, userHandle: pk.user!.id })
      : auth.get({ challenge: pk.challenge, rpId: pk.rpId!, origin: BASE });
    const res = await post(token, 'result', answer);
    return { mode: o2.mode, status: res.statusCode, body: res.json() as { ok?: boolean; tip?: string } };
  };
  return { store, clock, deps, app, pending, userId, s, say, later, check, post };
}
type World = Awaited<ReturnType<typeof world>>;

/**
 * A passkey added straight through lock/passkey.ts (no link), as the isolation sweep does. By default it was added a day ago (old enough
 * to pass a strong check, lock/strength.ts); `young: true` keeps it new, as a chat "add face id" just now would be.
 */
function addPasskey(w: World, auth = softAuthenticator(), o2: { young?: boolean } = {}): SoftAuthenticator {
  const st = w.s();
  const o = { baseUrl: BASE, env: { PASSKEY_ENABLED: '1' } };
  const started = startEnrol(st, o, 'test-enrol', w.clock.now());
  if (!started.ok) throw new Error(started.why);
  const added = enrol(st, o, auth.create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: BASE, userHandle: started.options.user.id }), 'test-enrol', w.clock.now());
  if (!added.ok) throw new Error(added.why);
  if (!o2.young) for (const c of st.passkey!.creds) c.addedAt = new Date(w.clock.now().getTime() - DAY).toISOString() as never;
  w.store.put(st);
  return auth;
}

const tokenIn = (text: string): string => /\/verify\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';
const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const last4 = (s: UserState) => (s.payee && s.payee.kind === 'gb_bank' ? s.payee.accountNumber.slice(-4) : null);

/** Sam's first split, so there is a split page. */
async function withSplit(w: World): Promise<string> {
  await w.say('split £60 dinner with Jay and Priya');
  await w.say('yes');
  const split = w.s().splits?.[0];
  if (!split) throw new Error('no split');
  return split.token;
}
/** Jay's own page of the split: the one that shows how to pay. */
const pageAt = (w: World, token: string) => {
  const ref = w.s().splits!.find((x) => x.token === token)!.people.find((p) => p.status !== 'cancelled')!.ref;
  return w.app.inject({ method: 'GET', url: `/s/${token}/${ref}` });
};

// ---------------------------------------------------------------------------------------------------------------------------------------
// S4.2
// ---------------------------------------------------------------------------------------------------------------------------------------

/** The demo bank's way back, for a new person on the link page. */
async function linkBack(w: World, ua?: string) {
  const { userId } = await onboardUser(w.deps, { name: 'Ada', phone: '+447700900555', personaId: 'bank', consent: true, email: 'ada@example.net' });
  const token = w.store.require(userId).onboarding!.linkToken;
  const r = await w.app.inject({ method: 'GET', url: `/link/${token}/back?persona=sam`, ...(ua ? { headers: { 'user-agent': ua } } : {}) });
  await Promise.all(w.pending);
  return { r, userId };
}
// The page under the brand header: main and the buttons below it (server/theme.ts themedPage, the stashai.co.uk look since 24 Nov).
const card = (body: string) => /<\/header>([\s\S]*)<\/div>\s*<\/body>/.exec(body)?.[1] ?? '';

describe('S4.2 adding Face ID where they already are', () => {
  it('switch off (unset or not exactly 1): the page after the bank step is byte-identical to the base, and there is no "Not now" page', async () => {
    let BASE_CARD: string | undefined;
    for (const env of [{}, { PASSKEY_ENABLED: '0' }, { PASSKEY_ENABLED: 'true' }] as Env[]) {
      const w = await world(env);
      const { r, userId } = await linkBack(w);
      BASE_CARD ??= card(r.body);
      expect(BASE_CARD).toContain('Bank linked');
      expect(BASE_CARD).toContain('Stash is reading your transactions and will text you in a moment.');
      expect(BASE_CARD).not.toContain('/verify/');
      expect(BASE_CARD).not.toContain('/protect/later');
      expect(card(r.body), JSON.stringify(env)).toBe(BASE_CARD);
      expect(w.store.require(userId).verifyLinks).toBeUndefined();
      expect((await w.app.inject({ method: 'GET', url: '/protect/later?app=whatsapp' })).statusCode).toBe(404);
      await w.app.close();
    }
  });

  it('on: one button and a small "Not now" right after the bank step; Android says fingerprint or face', async () => {
    const w = await world();
    const { r } = await linkBack(w);
    const c = card(r.body);
    expect(c.match(/class="btn"/g)).toHaveLength(1);
    expect(c).toContain(`>${vcopy.PROTECT_BUTTON}</a>`);
    expect(c).toMatch(new RegExp(`href="/protect/later\\?app=whatsapp&amp;t=[A-Za-z0-9_-]+">${vcopy.PROTECT_NOT_NOW}</a>`));
    expect(c).toMatch(/href="\/verify\/[A-Za-z0-9_-]+"/);
    const android = await linkBack(await world(), 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120');
    expect(card(android.r.body)).toContain(vcopy.PROTECT_BUTTON_ANDROID);
    await w.app.close();
  });

  // Audit 16 Nov: the add link made on the bank-link page gives a passkey that is trusted at once ('bank_link'). "Not now" used to leave
  // it live for VERIFY_LINK_TTL_MS, so whoever reopened the page (Back, the history, a forwarded address) could still add a trusted one.
  it('"Not now" ends the bank-link page\'s add link; a wrong or missing token changes nothing', async () => {
    const w = await world();
    const { r } = await linkBack(w);
    const c = card(r.body);
    const token = /href="\/verify\/([A-Za-z0-9_-]+)"/.exec(c)![1];
    const later = /href="(\/protect\/later\?[^"]+)"/.exec(c)![1].replace(/&amp;/g, '&');
    const open = async () => (await w.app.inject({ method: 'GET', url: `/verify/${token}` })).statusCode;
    expect(await open()).toBe(200);
    const plain = await w.app.inject({ method: 'GET', url: '/protect/later?app=whatsapp' });
    const wrong = await w.app.inject({ method: 'GET', url: '/protect/later?app=whatsapp&t=AAAAAAAAAAAAAAAAAAAAAA' });
    expect(await open()).toBe(200);
    const done = await w.app.inject({ method: 'GET', url: later });
    expect(done.statusCode).toBe(200);
    expect(done.body).toBe(plain.body); // the same page whatever the token did
    expect(wrong.body).toBe(plain.body);
    expect(await open()).toBe(404);
    await w.app.close();
  });

  it('"Not now" changes nothing and is never asked again in chat', async () => {
    const w = await world();
    const { r, userId } = await linkBack(w);
    // Audit 16 Nov: the one thing "Not now" does is end the add link the page offered; everything else in the record is as it was.
    const without = () => JSON.stringify({ ...w.store.require(userId), verifyLinks: undefined });
    const before = without();
    expect(w.store.require(userId).verifyLinks).toHaveLength(1);
    const later = await w.app.inject({ method: 'GET', url: /href="(\/protect\/later\?app=whatsapp[^"]*)"/.exec(r.body)![1]!.replace(/&amp;/g, '&') });
    expect(later.statusCode).toBe(200);
    expect(card(later.body)).toContain('No <span class="mark">problem.</span></h1>');
    expect(card(later.body)).toContain(`<p>${vcopy.TIP_WHATSAPP}</p>`);
    expect(without()).toBe(before);
    expect(w.store.require(userId).verifyLinks).toBeUndefined();
    // Sam texts for a week of everyday things: nothing ever mentions Face ID or sends a verify link.
    const out: OutboundMessage[] = [];
    for (const t of ['hi', 'what can I spend today', 'spent £12 on lunch', "how's my week going", 'thanks']) out.push(...(await w.say(t)));
    await advanceTo(w.deps, new Date(w.clock.now().getTime() + 3 * DAY));
    for (const m of [...out, ...w.s().outbox]) expect(m.text, m.text).not.toMatch(/face id|fingerprint|\/verify\//i);
    await w.app.close();
  });

  it('the button adds exactly one passkey, the page shows the one tip line, and one notice line goes (S6.4)', async () => {
    const w = await world();
    const { r, userId } = await linkBack(w);
    const token = tokenIn(r.body);
    const auth = softAuthenticator();
    const done = await w.check(token, auth);
    expect(done.mode).toBe('create');
    expect(done.body).toEqual({ ok: true, tip: 'whatsapp' });
    expect(w.store.require(userId).passkey?.creds.map((c) => c.id)).toEqual([auth.credentialId]);
    expect(w.store.require(userId).outbox.at(-1)?.text).toBe(sec.NOTICE_FACE_ID_ADDED);
    // Single use: the same link again adds nothing.
    expect((await w.post(token, 'options')).statusCode).toBe(404);
    expect(w.store.require(userId).passkey?.creds).toHaveLength(1);
    // The page holds the tip line hidden until then, the same bytes for everyone.
    const page = await w.app.inject({ method: 'GET', url: `/verify/${tokenIn((await w.say('add face id'))[0]!.text)}` });
    expect(page.body).toContain(`${vcopy.VERIFY_ENROLLED} ${vcopy.TIP_WHATSAPP}`);
    await w.app.close();
  });

  it('already has Face ID: no button on the page', async () => {
    const w = await world();
    const { userId } = await onboardUser(w.deps, { name: 'Ada', phone: '+447700900555', personaId: 'bank', consent: true, email: 'ada@example.net' });
    const st = w.store.require(userId);
    const o = { baseUrl: BASE, env: { PASSKEY_ENABLED: '1' } };
    const started = startEnrol(st, o, 'x', w.clock.now());
    if (!started.ok) throw new Error('no');
    const auth = softAuthenticator();
    expect(enrol(st, o, auth.create({ challenge: started.options.challenge, rpId: started.options.rp.id, origin: BASE, userHandle: started.options.user.id }), 'x', w.clock.now()).ok).toBe(true);
    w.store.put(st);
    const r = await w.app.inject({ method: 'GET', url: `/link/${st.onboarding!.linkToken}/back?persona=sam` });
    expect(card(r.body)).not.toContain(vcopy.PROTECT_BUTTON);
    await w.app.close();
  });

  it('"add face id" sends the link; "remove face id" needs a check first, then removes it with one notice', async () => {
    const w = await world();
    const add = await w.say('add face id');
    expect(texts(add)).toEqual([sec.faceIdAddLink(`${BASE}/verify/${tokenIn(add[0]!.text)}`)]);
    const auth = softAuthenticator();
    expect((await w.check(tokenIn(add[0]!.text), auth)).body.ok).toBe(true);
    expect(w.s().passkey?.creds).toHaveLength(1);

    const rm = await w.say('remove face id');
    expect(texts(rm)).toEqual([sec.faceIdRemoveLink(`${BASE}/verify/${tokenIn(rm[0]!.text)}`)]);
    expect(w.s().passkey?.creds).toHaveLength(1); // not before the check
    const r = await w.check(tokenIn(rm[0]!.text), auth);
    expect(r.mode).toBe('get');
    expect(r.body).toEqual({ ok: true });
    expect(w.s().passkey).toBeUndefined();
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_FACE_ID_REMOVED);
    expect(texts(await w.say('remove face id'))).toEqual([sec.FACE_ID_NONE]);
    await w.app.close();
  });

  it('switch off: "add face id" and "remove face id" are read exactly as before (no link)', async () => {
    const off = await world({ SPLIT_ENABLED: '1' });
    for (const t of ['add face id', 'remove face id', 'undo change']) {
      for (const m of await off.say(t)) expect(m.text, t).not.toContain('/verify/');
    }
    expect(off.s().verifyLinks).toBeUndefined();
    await off.app.close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// S4.3
// ---------------------------------------------------------------------------------------------------------------------------------------

describe('S4.3 the risky moments: replacing pay-back details', () => {
  it('first-time details apply at once, with no step and no link', async () => {
    const w = await world();
    addPasskey(w);
    const split = await withSplit(w);
    await w.say(OLD);
    const yes = await w.say('yes');
    expect(texts(yes).join(' ')).not.toContain('/verify/');
    expect(last4(w.s())).toBe('4321');
    expect((await pageAt(w, split)).body).toContain('87654321');
    expect(w.s().payeeChange).toBeUndefined();
    await w.app.close();
  });

  it('with Face ID: the change applies at once after the check, and not before', async () => {
    const w = await world();
    const auth = addPasskey(w);
    const split = await withSplit(w);
    await w.say(OLD); await w.say('yes');
    await w.say(NEW);
    const yes = await w.say('yes');
    expect(texts(yes)).toEqual([sec.payeeChangeVerify(`${BASE}/verify/${tokenIn(yes[0]!.text)}`)]);
    // Not before: the record, the split page and a later page view all keep the old details.
    expect(last4(w.s())).toBe('4321');
    expect((await pageAt(w, split)).body).toContain('87654321');
    w.later(5 * 60_000); // with Face ID there is no hold: time alone never switches it
    await w.say('hi');
    expect((await pageAt(w, split)).body).not.toContain('73190428');
    expect(w.s().payeeChange?.until).toBeUndefined();
    const r = await w.check(tokenIn(yes[0]!.text), auth);
    expect(r).toMatchObject({ mode: 'get', body: { ok: true } });
    expect(last4(w.s())).toBe('0428');
    expect((await pageAt(w, split)).body).toContain('73190428');
    expect((await pageAt(w, split)).body).not.toContain('87654321');
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_PAYEE_CHANGED);
    expect(w.s().payeeChange).toBeUndefined();
    await w.app.close();
  });

  it('a failed check changes nothing (FAIL-SAFE: unsure means it did not pass)', async () => {
    const w = await world();
    addPasskey(w);
    await w.say(OLD); await w.say('yes');
    await w.say(NEW);
    const yes = await w.say('yes');
    const r = await w.check(tokenIn(yes[0]!.text), softAuthenticator()); // another phone's passkey
    expect(r.body.ok).not.toBe(true);
    expect(last4(w.s())).toBe('4321');
    await w.app.close();
  });

  it('without Face ID: one hold line at once; a split page during the hold shows the old details, and the new after it', async () => {
    const w = await world();
    const split = await withSplit(w);
    await w.say(OLD); await w.say('yes');
    await w.say(NEW);
    const yes = await w.say('yes');
    expect(yes).toHaveLength(1);
    // Final-review rework: no link on the hold line (a link alone is not proof).
    expect(yes[0]!.text).toBe(sec.payeeChangeHeld('12am tomorrow', null));
    expect(yes[0]!.text).not.toContain('/verify/');
    expect(yes[0]!.text).toContain('Not you? Reply UNDO CHANGE.');
    w.later(PAYEE_CHANGE_HOLD_MS - 60_000);
    expect((await pageAt(w, split)).body).toContain('87654321');
    expect(buildSplitView(w.s(), w.s().splits![0]!, w.clock.now()).payee).toMatchObject({ accountNumber: '87654321' });
    w.later(2 * 60_000);
    expect((await pageAt(w, split)).body).toContain('73190428');
    expect((await pageAt(w, split)).body).not.toContain('87654321');
    // The next text puts it in force in the record too.
    await w.say('hi');
    expect(last4(w.s())).toBe('0428');
    expect(w.s().payeeChange).toBeUndefined();
    await w.app.close();
  });

  it('PROBE (final-review): no Face ID, a payback-change link answered with a brand-new authenticator from any device: saved, but the split page keeps the old account until the hold ends', async () => {
    const w = await world();
    const split = await withSplit(w);
    await w.say(OLD); await w.say('yes');
    await w.say(NEW);
    await w.say('yes');
    // A link for the waiting change, as the old hold line carried (forwarded or seen over a shoulder).
    const st = w.s();
    const url = createVerifyLink(w.deps, st, 'payee_change', { id: st.payeeChange!.id });
    w.store.put(st);
    const r = await w.check(tokenIn(url!), softAuthenticator());
    expect(r).toMatchObject({ mode: 'create', body: { ok: true, wait: 'added' } });
    expect(w.s().passkey?.creds.map((c) => c.origin)).toEqual(['risky_link']);
    expect(last4(w.s())).toBe('4321');
    expect((await pageAt(w, split)).body).toContain('87654321');
    expect((await pageAt(w, split)).body).not.toContain('73190428');
    w.later(PAYEE_CHANGE_HOLD_MS - 60_000);
    expect((await pageAt(w, split)).body).not.toContain('73190428');
    w.later(2 * 60_000);
    expect((await pageAt(w, split)).body).toContain('73190428');
    await w.app.close();
  });

  it('a young Face ID added from chat ("add face id") cannot pass a payback change: the hold runs, with no link', async () => {
    const w = await world();
    await w.say(OLD); await w.say('yes');
    const add = await w.say('add face id');
    const auth = softAuthenticator();
    expect((await w.check(tokenIn(add[0]!.text), auth)).body.ok).toBe(true);
    expect(w.s().passkey?.creds.map((c) => c.origin)).toEqual(['chat']);
    await w.say(NEW);
    const yes = await w.say('yes');
    expect(yes[0]!.text).toMatch(/^Your pay-back details were changed\. They switch over at /);
    expect(yes[0]!.text).not.toContain('/verify/');
    // Even a link made by hand for it is not passed by the young passkey.
    const st = w.s();
    const url = createVerifyLink(w.deps, st, 'payee_change', { id: st.payeeChange!.id });
    w.store.put(st);
    expect(await w.check(tokenIn(url!), auth)).toMatchObject({ mode: 'get', body: { ok: true, wait: 'young' } });
    expect(last4(w.s())).toBe('4321');
    await w.app.close();
  });

  it('a Face ID older than the hold passes at once; so does one added from the bank-link page, at once', async () => {
    const old = await world();
    const a = addPasskey(old, softAuthenticator(), { young: true });
    old.later(PAYEE_CHANGE_HOLD_MS + 60_000);
    await old.say(OLD); await old.say('yes');
    await old.say(NEW);
    const yes = await old.say('yes');
    expect(await old.check(tokenIn(yes[0]!.text), a)).toMatchObject({ mode: 'get', body: { ok: true } });
    expect(last4(old.s())).toBe('0428');
    await old.app.close();

    const w = await world();
    const { r, userId } = await linkBack(w);
    const auth = softAuthenticator();
    expect((await w.check(tokenIn(r.body), auth)).body.ok).toBe(true);
    const ada = w.store.require(userId);
    expect(ada.passkey?.creds.map((c) => c.origin)).toEqual(['bank_link']);
    const url = createVerifyLink(w.deps, ada, 'export', undefined);
    w.store.put(ada);
    expect((await w.check(tokenIn(url!), auth)).body).toEqual({ ok: true });
    await w.app.close();
  });

  it('PROBE (final-review): "export my data" answered with a brand-new authenticator returns no download, and a young passkey returns none either', async () => {
    const w = await world({ ...ON, DATA_VIEW_ENABLED: '1' });
    const out = await w.say('export my data');
    const tok = tokenIn(out.map((m) => m.text).join(' '));
    expect(tok).not.toBe('');
    const auth = softAuthenticator();
    const r = await w.check(tok, auth);
    expect(r.body).toEqual({ ok: true, wait: 'added' });
    const again = await w.say('export my data');
    const r2 = await w.check(tokenIn(again.map((m) => m.text).join(' ')), auth);
    expect(r2.body).toEqual({ ok: true, wait: 'young' });
    expect(JSON.stringify([r.body, r2.body])).not.toContain('download');
    await w.app.close();
  });

  it('UNDO CHANGE inside the hold discards the new details; the link stops working and the hold never switches', async () => {
    const w = await world();
    const split = await withSplit(w);
    await w.say(OLD); await w.say('yes');
    await w.say(NEW);
    const yes = await w.say('yes');
    w.later(60 * 60_000);
    expect(texts(await w.say('UNDO CHANGE'))).toEqual([sec.PAYEE_CHANGE_UNDONE]);
    expect(w.s().payeeChange).toBeUndefined();
    expect((await w.post(tokenIn(yes[0]!.text), 'options')).statusCode).toBe(404);
    w.later(PAYEE_CHANGE_HOLD_MS);
    expect((await pageAt(w, split)).body).toContain('87654321');
    await w.say('hi');
    expect(last4(w.s())).toBe('4321');
    await w.app.close();
  });

  it('forgetting the details and adding new ones is still a change (cannot skip the check)', async () => {
    const w = await world();
    addPasskey(w);
    await w.say(OLD); await w.say('yes');
    await w.say('forget my bank details');
    expect(w.s().payee).toBeUndefined();
    await w.say(NEW);
    const yes = await w.say('yes');
    expect(yes[0]!.text).toBe(sec.payeeChangeVerify(`${BASE}/verify/${tokenIn(yes[0]!.text)}`));
    expect(w.s().payee).toBeUndefined();
    await w.app.close();
  });

  it('the same details confirmed again are not a change', async () => {
    const w = await world();
    addPasskey(w);
    await w.say(OLD); await w.say('yes');
    await w.say(OLD);
    expect(texts(await w.say('yes')).join(' ')).not.toContain('/verify/');
    expect(w.s().payeeChange).toBeUndefined();
    await w.app.close();
  });

  it('switch off: a change applies at once, exactly as before', async () => {
    const w = await world({ SPLIT_ENABLED: '1' });
    await w.say(OLD); await w.say('yes');
    await w.say(NEW);
    expect(texts(await w.say('yes')).join(' ')).not.toContain('/verify/');
    expect(last4(w.s())).toBe('0428');
    expect(w.s().payeeChange).toBeUndefined();
    await w.app.close();
  });

  it('every everyday scenario text gets no link and no extra line (a person with Face ID, every new switch on, against every switch off)', async () => {
    const run = async (env: Env, faceId: boolean) => {
      const w = await world(env);
      if (faceId) addPasskey(w);
      const out: string[] = [];
      for (const steps of Object.values(SCENARIO_STEPS)) for (const step of steps) if ('text' in step) out.push(...texts(await w.say(step.text)));
      await w.app.close();
      return out;
    };
    const on = await run(ON, true);
    const off = await run({ SPLIT_ENABLED: '1' }, false);
    expect(on.length).toBeGreaterThan(5);
    expect(on).toEqual(off);
    for (const t of on) expect(t).not.toContain('/verify/');
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// S4.5
// ---------------------------------------------------------------------------------------------------------------------------------------

/** Sam texts on day 0, then (clock moved `days` on) texts again. */
async function quiet(days: number, env: Env = ON, o: { faceId?: boolean } = {}) {
  const w = await world(env);
  const auth = o.faceId ? addPasskey(w) : undefined;
  await w.say('hi');
  w.later(days * DAY);
  return { w, auth };
}
const DORMANT_LINE = /^It's been a while\. Confirm it's you to carry on: https:\/\/stash\.test\/(?:verify|link)\/[A-Za-z0-9_-]+$/;

describe('S4.5 a number that went quiet', () => {
  it(`day ${DORMANT_DAYS - 1} is normal, day ${DORMANT_DAYS + 1} is dormant`, async () => {
    const a = await quiet(DORMANT_DAYS - 1, ON, { faceId: true });
    const normal = await a.w.say('what can I spend today');
    expect(normal[0]!.text).not.toMatch(/It's been a while/);
    expect(a.w.s().lock?.dormantSince).toBeUndefined();
    await a.w.app.close();

    const b = await quiet(DORMANT_DAYS + 1, ON, { faceId: true });
    const dormant = await b.w.say('what can I spend today');
    expect(texts(dormant)).toHaveLength(1);
    expect(dormant[0]!.text).toMatch(DORMANT_LINE);
    expect(dormant[0]!.text).toContain('/verify/');
    expect(b.w.s().lock?.dormantSince).toBeTruthy();
    await b.w.app.close();
  });

  it('no reply to a dormant number holds a figure until verified; HELP, STOP and START work as today; passing the check ends it', async () => {
    const { w, auth } = await quiet(DORMANT_DAYS + 1, ON, { faceId: true });
    const probes = [
      'what can I spend today', "how's my week going", "what's my balance", 'my splits', 'who owes me', 'what do you know about me',
      'spent £12 on lunch', 'billing', 'cancel', 'add face id', 'remove face id', 'undo change', 'yes', 'split £30 with Jay',
      'can I afford a £60 jacket this week?', '1',
    ];
    let link = '';
    for (const p of probes) {
      const out = await w.say(p);
      expect(out, p).toHaveLength(1);
      expect(out[0]!.text, p).toMatch(DORMANT_LINE);
      link = out[0]!.text;
    }
    expect(w.s().txns.some((t) => t.amount === -1200 && t.type === 'cash_manual')).toBe(false); // nothing was read as a spend
    expect(texts(await w.say('help'))).toEqual([help()]);
    // The scheduler: proactive messages go in the hidden form, with no figure.
    const tick = await advanceTo(w.deps, new Date(w.clock.now().getTime() + 2 * DAY));
    for (const m of tick) expect([HIDDEN_GENERAL, ...Object.values(HIDDEN_LINES)], m.text).toContain(m.text);
    // The reply after the hidden form is the verify line, never the held message.
    expect((await w.say('ok send it'))[0]!.text).toMatch(DORMANT_LINE);
    // STOP and START work exactly as today.
    const stop = await w.say('STOP');
    expect(stop[0]!.kind).toBe('optout');
    expect((await w.say('START'))[0]!.kind).toBe('optout');
    // The check (one glance) ends it, with one notice line, and the next text is answered as usual.
    const fresh = await w.say('hi');
    const r = await w.check(tokenIn(fresh[0]!.text), auth!);
    expect(r).toMatchObject({ mode: 'get', body: { ok: true } });
    expect(w.s().lock?.dormantSince).toBeUndefined();
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_DORMANT_VERIFIED);
    expect((await w.say('what can I spend today'))[0]!.text).not.toMatch(/It's been a while/);
    expect(link).toBeTruthy();
    await w.app.close();
  });

  it('a new holder who adds a passkey of their own on a dormant link proves nothing', async () => {
    const { w, auth } = await quiet(DORMANT_DAYS + 1, ON, { faceId: true });
    const out = await w.say('hi');
    const st = w.s();
    delete st.passkey; // (as if the old owner had none left)
    w.store.put(st);
    // P4 audit: a dormant link can only be passed by USING a passkey, so with none left it is a dead link: nothing is added at all
    // (before, the page offered to add one and saved the new holder's passkey on the old owner's record).
    const options = await w.post(tokenIn(out[0]!.text), 'options');
    expect(options.statusCode).toBe(404);
    expect(w.s().passkey).toBeUndefined();
    expect(w.s().lock?.dormantSince).toBeTruthy();
    // Still dormant, and (no Face ID, no bank on this persona) the next text gets the fresh-start offer: no figure either way.
    expect(texts(await w.say('what can I spend today'))).toEqual([sec.DORMANT_FRESH_START_ASK]);
    expect(auth).toBeTruthy();
    await w.app.close();
  });

  it('no Face ID and no bank: a fresh start is offered, and YES removes the old record (owner question D2)', async () => {
    const { w } = await quiet(DORMANT_DAYS + 1);
    expect(texts(await w.say('hi'))).toEqual([sec.DORMANT_FRESH_START_ASK]);
    expect(texts(await w.say('what can I spend today'))).toEqual([sec.DORMANT_FRESH_START_ASK]);
    expect(texts(await w.say('yes'))).toEqual([sec.DORMANT_FRESH_START_DONE]);
    expect(w.store.get(w.userId)).toBeUndefined();
    await w.app.close();
  });

  it('"delete my data" still works while dormant', async () => {
    const { w } = await quiet(DORMANT_DAYS + 1, ON, { faceId: true });
    const ask = await w.say('delete my data');
    expect(ask[0]!.kind).toBe('optout');
    await w.say('DELETE');
    expect(w.store.get(w.userId)).toBeUndefined();
    await w.app.close();
  });

  it('before any text: proactive messages to a number quiet for longer than DORMANT_DAYS are in the hidden form', async () => {
    const w = await world();
    w.clock.set(londonAt(addDays(MON, DORMANT_DAYS + 2), '06:00').toISOString());
    expect(isDormant(w.s(), w.clock.now())).toBe(true);
    const sent = await advanceTo(w.deps, londonAt(addDays(MON, DORMANT_DAYS + 3), '21:00'));
    expect(sent.length).toBeGreaterThan(0);
    for (const m of sent) {
      expect(m.text).toBe(hiddenFormText(m.kind as OutboundKind));
      expect(m.text).not.toMatch(/[£₦$]|\d/);
    }
    await w.app.close();
  });

  it('an unreadable time counts as dormant (FAIL-SAFE)', async () => {
    const w = await world();
    const st = w.s();
    st.profile.joinedAt = 'not a time' as never;
    st.inbox = [];
    delete st.flags.lastInboundAt;
    delete st.onboarding;
    expect(lastProvedMs(st)).toBeNull();
    expect(isDormant(st, w.clock.now())).toBe(true);
    await w.app.close();
  });

  it('switch off: day 91 is answered as before, and nothing is written', async () => {
    const { w } = await quiet(DORMANT_DAYS + 1, { SPLIT_ENABLED: '1' });
    const out = await w.say('what can I spend today');
    expect(out[0]!.text).not.toMatch(/It's been a while/);
    expect(w.s().lock).toBeUndefined();
    await w.app.close();
  });
});

describe('S4.5 with a working bank: the bank step is the proof', () => {
  async function server(w: Awaited<ReturnType<typeof bankWorld>>, env: Env) {
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...w.env, ...env } as Record<string, string>, baseUrl: 'https://stash.test' });
    return app;
  }
  const say = (w: Awaited<ReturnType<typeof bankWorld>>, text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' });

  it('a dormant number with a bank gets the re-link step; signing in to the bank ends the dormancy, with one notice', async () => {
    vi.stubEnv('DORMANT_GUARD', '1');
    vi.stubEnv('PASSKEY_ENABLED', '1');
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-16T09:00:00Z' });
    await say(w, 'hi');
    w.setNow(new Date(Date.parse('2026-11-16T12:00:00Z') + (DORMANT_DAYS + 1) * DAY).toISOString());
    const out = await say(w, "what's my balance");
    expect(out).toHaveLength(1);
    expect(out[0]!.text).toMatch(DORMANT_LINE);
    const token = /\/link\/([A-Za-z0-9_-]+)/.exec(out[0]!.text)![1]!;
    expect(w.store.require(w.userId).bank!.status).toBe('ok'); // a working bank: the re-link token is accepted only for the dormancy
    const app = await server(w, { DORMANT_GUARD: '1', PASSKEY_ENABLED: '1' });
    const go = await app.inject({ method: 'GET', url: `/link/${token}` });
    expect(go.statusCode).toBe(302);
    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.body).toContain('Bank linked again');
    const st = w.store.require(w.userId);
    expect(st.lock?.dormantSince).toBeUndefined();
    expect(st.lock?.bankProvedAt).toBeTruthy();
    expect(st.outbox.at(-1)?.text).toBe(sec.NOTICE_DORMANT_VERIFIED);
    expect((await say(w, 'what can I spend today'))[0]!.text).not.toMatch(/It's been a while/);
    await app.close();
  });

  it('a bank re-link on day 80 resets the clock (day 91 since the last text is then normal)', async () => {
    vi.stubEnv('DORMANT_GUARD', '1');
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-16T09:00:00Z' });
    await say(w, 'hi');
    const t0 = Date.parse('2026-11-16T12:00:00Z');
    w.setNow(new Date(t0 + 80 * DAY).toISOString());
    const st = w.store.require(w.userId);
    st.bank!.status = 'needs_relink';
    const token = relinkUrl(w.deps, st).split('/link/')[1]!;
    w.store.put(st);
    const app = await server(w, { DORMANT_GUARD: '1' });
    expect((await app.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    expect((await app.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` })).body).toContain('Bank linked again');
    expect(w.store.require(w.userId).lock?.bankProvedAt).toBe(new Date(t0 + 80 * DAY).toISOString());
    w.setNow(new Date(t0 + (DORMANT_DAYS + 1) * DAY).toISOString());
    expect((await say(w, 'what can I spend today'))[0]!.text).not.toMatch(/It's been a while/);
    // (the text on day 91 above is itself a proof: from it, another DORMANT_DAYS + 1)
    w.setNow(new Date(t0 + (DORMANT_DAYS + 1 + DORMANT_DAYS + 1) * DAY).toISOString());
    expect((await say(w, 'what can I spend today'))[0]!.text).toMatch(DORMANT_LINE);
    await app.close();
  });

  it('switch off: a re-link records nothing new', async () => {
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-16T09:00:00Z' });
    const st = w.store.require(w.userId);
    st.bank!.status = 'needs_relink';
    const token = relinkUrl(w.deps, st).split('/link/')[1]!;
    w.store.put(st);
    const app = await server(w, {});
    await app.inject({ method: 'GET', url: `/link/${token}` });
    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.body).toContain('Bank linked again');
    expect(back.body).not.toContain(vcopy.PROTECT_NOT_NOW);
    expect(w.store.require(w.userId).lock).toBeUndefined();
    await app.close();
  });
});

describe('S4 copy', () => {
  it('every chat line is short, plain and asks at most one thing; the hidden forms carry no figure', () => {
    const url = `${BASE}/verify/${'A'.repeat(22)}`;
    const lines = [
      sec.faceIdAddLink(url), sec.FACE_ID_FULL, sec.faceIdRemoveLink(url), sec.FACE_ID_NONE, sec.LOCK_UNAVAILABLE, sec.payeeChangeVerify(url),
      sec.payeeChangeHeld('9:30pm tomorrow', url), sec.payeeChangeHeld('9pm', null), sec.PAYEE_CHANGE_UNDONE, sec.PAYEE_CHANGE_KEPT,
      sec.dormantVerify(url), sec.DORMANT_FRESH_START_ASK, sec.DORMANT_FRESH_START_DONE, sec.DORMANT_TRY_LATER,
      sec.NOTICE_PAYEE_CHANGED, sec.NOTICE_FACE_ID_ADDED, sec.NOTICE_FACE_ID_REMOVED, sec.NOTICE_DORMANT_VERIFIED,
      HIDDEN_GENERAL, ...Object.values(HIDDEN_LINES),
    ];
    for (const l of lines) {
      expect(checkMessage(l, 'reply'), l).toEqual([]);
      expect((l.match(/\?/g) ?? []).length, l).toBeLessThanOrEqual(1);
    }
    for (const l of [HIDDEN_GENERAL, ...Object.values(HIDDEN_LINES)]) expect(l).not.toMatch(/[£₦$€]|\d/);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// Rework round 1
// ---------------------------------------------------------------------------------------------------------------------------------------

describe('S4 rework 1: a phone holder cannot add their own passkey to an account that has one', () => {
  it('"add face id" with passkey A: B cannot add one without first using A; the same link adds B only after A was used', async () => {
    const w = await world();
    const a = addPasskey(w);
    const out = await w.say('add face id');
    const token = tokenIn(out[0]!.text);
    const b = softAuthenticator();
    // The page asks to USE a passkey first, never to make one.
    const o1 = (await w.post(token, 'options')).json() as { mode: string; publicKey: { challenge: string; rpId: string } };
    expect(o1.mode).toBe('get');
    // B answers with a new key of its own: refused, nothing added.
    const forged = b.create({ challenge: o1.publicKey.challenge, rpId: o1.publicKey.rpId, origin: BASE, userHandle: 'AAAAAAAAAAAAAAAAAAAAAA' });
    expect((await w.post(token, 'result', forged)).json()).toEqual({ ok: false });
    // B answers the get with its own key: unknown credential, refused.
    expect((await w.check(token, b)).body.ok).not.toBe(true);
    expect(w.s().passkey?.creds).toHaveLength(1);
    // The owner uses A on the same link: the step-up, nothing added yet; then the same link adds B.
    const step = await w.check(token, a);
    expect(step).toMatchObject({ mode: 'get', body: { ok: true, next: 'create' } });
    expect(w.s().passkey?.creds).toHaveLength(1);
    const add = await w.check(token, b);
    expect(add).toMatchObject({ mode: 'create', body: { ok: true } });
    expect(w.s().passkey?.creds.map((c) => c.id)).toEqual([a.credentialId, b.credentialId]);
    await w.app.close();
  });

  it('a create challenge issued while the account had none cannot add a second key once one exists', async () => {
    const w = await world();
    const first = (await w.say('add face id'))[0]!.text;
    const second = (await w.say('add face id'))[0]!.text;
    const o2 = (await w.post(tokenIn(second), 'options')).json() as { mode: string; publicKey: { challenge: string; rp: { id: string }; user: { id: string } } };
    expect(o2.mode).toBe('create');
    expect((await w.check(tokenIn(first), softAuthenticator())).body.ok).toBe(true);
    expect(w.s().passkey?.creds).toHaveLength(1);
    // (the second link's challenge is gone with the first ceremony; a stale create answer is refused either way)
    const late = softAuthenticator().create({ challenge: o2.publicKey.challenge, rpId: o2.publicKey.rp.id, origin: BASE, userHandle: o2.publicKey.user.id });
    expect((await w.post(tokenIn(second), 'result', late)).json()).toEqual({ ok: false });
    expect(w.s().passkey?.creds).toHaveLength(1);
    await w.app.close();
  });

  it('every other link (payee change, private mode off, export, dormant) only ever USES a passkey: B is refused', async () => {
    const w = await world();
    addPasskey(w);
    const b = softAuthenticator();
    for (const action of ['payee_change', 'private_off', 'private_on', 'export', 'dormant', 'remove_passkey'] as const) {
      const st = w.s();
      const url = createVerifyLink(w.deps, st, action, { id: 'x' });
      w.store.put(st);
      const r = await w.check(tokenIn(url!), b);
      expect(r.mode, action).toBe('get');
      expect(r.body.ok, action).not.toBe(true);
      expect(w.s().passkey?.creds, action).toHaveLength(1);
    }
    await w.app.close();
  });

  it('removing the last passkey while private mode is on turns private mode off and says so', async () => {
    const w = await world();
    const a = addPasskey(w);
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() as never };
    w.store.put(st);
    const rm = await w.say('remove face id');
    expect((await w.check(tokenIn(rm[0]!.text), a)).body.ok).toBe(true);
    expect(w.s().passkey).toBeUndefined();
    expect(w.s().lock?.privateSince).toBeUndefined();
    expect(w.s().outbox.at(-1)?.text).toBe(sec.NOTICE_FACE_ID_REMOVED_PRIVATE_OFF);
    await w.app.close();
  });
});

describe('S4.3 rework 1: forget, then new details, for details saved before the switch went on', () => {
  it('saved with PASSKEY_ENABLED unset, switch on, "forget my bank details", new details: the hold line, and the page shows nothing new', async () => {
    const w = await world({ SPLIT_ENABLED: '1' });
    const split = await withSplit(w);
    await w.say(OLD); await w.say('yes');
    expect(w.s().lock).toBeUndefined();
    vi.stubEnv('PASSKEY_ENABLED', '1');
    await w.say('forget my bank details');
    expect(w.s().payee).toBeUndefined();
    expect(w.s().lock?.payeeSetAt).toBeTruthy();
    await w.say(NEW);
    const yes = await w.say('yes');
    expect(yes[0]!.text).toMatch(/^Your pay-back details were changed\. They switch over at /);
    expect(w.s().payee).toBeUndefined();
    const page = (await pageAt(w, split)).body;
    expect(page).not.toContain('73190428');
    expect(page).not.toContain('87654321');
    await w.app.close();
  });

  it('switch off: forgetting writes nothing new', async () => {
    const w = await world({ SPLIT_ENABLED: '1' });
    await w.say(OLD); await w.say('yes');
    await w.say('forget my bank details');
    expect(w.s().lock).toBeUndefined();
    await w.app.close();
  });
});

describe('S4.5 rework 1: a dormant number\'s bank sign-in must return an account the record already holds', () => {
  it('a different account: refused, its consent ended at the provider, nothing merged, still dormant, next reply only the verify line', async () => {
    vi.stubEnv('DORMANT_GUARD', '1');
    vi.stubEnv('PASSKEY_ENABLED', '1');
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-16T09:00:00Z' });
    const say = (text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' });
    await say('hi');
    w.setNow(new Date(Date.parse('2026-11-16T12:00:00Z') + (DORMANT_DAYS + 1) * DAY).toISOString());
    const token = /\/link\/([A-Za-z0-9_-]+)/.exec((await say('hi'))[0]!.text)![1]!;
    const tl = w.deps.bank!.providers.truelayer;
    const finish = tl.finish.bind(tl);
    const revoked: string[] = [];
    tl.finish = async (o) => { const l = await finish(o); return { ...l, accounts: l.accounts.map((a) => ({ ...a, id: `someone-else-${a.id}` })) }; };
    tl.revoke = async (cred: string) => { revoked.push(cred); };
    const before = w.store.require(w.userId);
    const keep = JSON.stringify({ txns: before.txns, accounts: before.bank!.accounts, credential: before.bank!.credential, onboarding: before.onboarding });
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...w.env, DORMANT_GUARD: '1', PASSKEY_ENABLED: '1' } as Record<string, string>, baseUrl: 'https://stash.test' });
    expect((await app.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    const back = await app.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` });
    expect(back.body).toContain(sec.DORMANT_OTHER_BANK.replace("'", '&#39;'));
    expect(back.body).not.toContain('Bank linked');
    expect(revoked).toHaveLength(1);
    const after = w.store.require(w.userId);
    expect(JSON.stringify({ txns: after.txns, accounts: after.bank!.accounts, credential: after.bank!.credential, onboarding: after.onboarding })).toBe(keep);
    expect(after.lock?.dormantSince).toBeTruthy();
    expect(after.lock?.bankProvedAt).toBeUndefined();
    const next = await say('what can I spend today');
    expect(next).toHaveLength(1);
    expect(next[0]!.text).toMatch(DORMANT_LINE);
    await app.close();
  });
});

describe('S4.5 rework 1: a fresh start never removes a record that holds billing', () => {
  it('a payment on file, a subscription record or founder months: no fresh-start offer, the try-later line, the record kept', async () => {
    const { w } = await quiet(DORMANT_DAYS + 1);
    const st = w.s();
    st.profile.paidAt = '2026-11-16T09:00:00.000Z' as never;
    w.store.put(st);
    expect(texts(await w.say('hi'))).toEqual([sec.DORMANT_TRY_LATER]);
    expect(texts(await w.say('yes'))).toEqual([sec.DORMANT_TRY_LATER]);
    expect(w.store.get(w.userId)).toBeDefined();
    await w.app.close();
  });

  it('billing that appears after the offer: YES keeps the record', async () => {
    const { w } = await quiet(DORMANT_DAYS + 1);
    expect(texts(await w.say('hi'))).toEqual([sec.DORMANT_FRESH_START_ASK]);
    const st = w.s();
    st.profile.subscription = { subscriptionId: 'sub_x', status: 'active' } as never;
    w.store.put(st);
    expect(texts(await w.say('yes'))).toEqual([sec.DORMANT_TRY_LATER]);
    expect(w.store.get(w.userId)).toBeDefined();
    await w.app.close();
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------------
// Final-review fix: only the first link and a same-account re-link make a trusted ('bank_link') passkey
// ---------------------------------------------------------------------------------------------------------------------------------------

describe('final-review fix: which link pages make a trusted passkey', () => {
  const ENV = { PASSKEY_ENABLED: '1', SPLIT_ENABLED: '1', DATA_VIEW_ENABLED: '1', MULTI_BANK_ENABLED: '1' };
  async function bw() {
    for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
    const w = await bankWorld({ clock: 'virtual', start: '2026-11-16T09:00:00Z' });
    const app = fastify();
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...w.env, ...ENV, PUBLIC_BASE_URL: BASE } as Record<string, string>, baseUrl: BASE });
    const say = (text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' });
    const post = (token: string, step: 'options' | 'result', body: unknown = {}) =>
      app.inject({ method: 'POST', url: `/verify/${token}/${step}`, headers: { 'content-type': 'application/json', origin: BASE }, payload: JSON.stringify(body) });
    const check = async (token: string, auth: SoftAuthenticator) => {
      const o2 = (await post(token, 'options')).json() as { mode: string; publicKey: { challenge: string; rp?: { id: string }; rpId?: string; user?: { id: string } } };
      const pk = o2.publicKey;
      const answer = o2.mode === 'create'
        ? auth.create({ challenge: pk.challenge, rpId: pk.rp!.id, origin: BASE, userHandle: pk.user!.id })
        : auth.get({ challenge: pk.challenge, rpId: pk.rpId!, origin: BASE });
      return { mode: o2.mode, body: (await post(token, 'result', answer)).json() as { ok?: boolean; wait?: string; download?: unknown } };
    };
    /** The bank's answer returns accounts this record has never held (someone else's bank). */
    const otherAccounts = () => {
      const tl = w.deps.bank!.providers.truelayer;
      const finish = tl.finish.bind(tl);
      tl.finish = async (o) => { const l = await finish(o); return { ...l, institution: 'Other Bank', accounts: l.accounts.map((a) => ({ ...a, id: `other-${a.id}` })) }; };
    };
    const relink = async () => {
      const st = w.store.require(w.userId);
      st.bank!.status = 'needs_relink';
      const token = relinkUrl(w.deps, st).split('/link/')[1]!;
      w.store.put(st);
      expect((await app.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
      return (await app.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` })).body;
    };
    return { w, app, say, check, otherAccounts, relink, s: () => w.store.require(w.userId) };
  }

  it('PROBE: "add a bank" with someone else\'s bank, then Face ID from that page: not trusted; a payback change holds with no link and the export waits', async () => {
    const b = await bw();
    await b.say(OLD); await b.say('yes');
    b.otherAccounts();
    const token = /\/link\/([A-Za-z0-9_-]+)/.exec((await b.say('add a bank')).map((m) => m.text).join(' '))![1]!;
    expect((await b.app.inject({ method: 'GET', url: `/link/${token}` })).statusCode).toBe(302);
    const page = (await b.app.inject({ method: 'GET', url: `/link/${token}/back?code=fresh&state=${token}` })).body;
    expect(page).toContain('Bank linked');
    const auth = softAuthenticator();
    expect((await b.check(tokenIn(page), auth)).body.ok).toBe(true);
    expect(b.s().passkey?.creds.map((c) => c.origin)).toEqual(['chat']);
    await b.say(NEW);
    const yes = await b.say('yes');
    expect(yes[0]!.text).toMatch(/^Your pay-back details were changed\. They switch over at /);
    expect(yes[0]!.text).not.toContain('/verify/');
    expect(last4(b.s())).toBe('4321');
    const exp = await b.say('export my data');
    const r = await b.check(tokenIn(exp.map((m) => m.text).join(' ')), auth);
    expect(r.body).toEqual({ ok: true, wait: 'young' });
    await b.app.close();
  });

  it('a re-link returning an account the record already holds: trusted at once; a re-link returning a new account: not', async () => {
    const same = await bw();
    const page = await same.relink();
    expect(page).toContain('Bank linked again');
    expect((await same.check(tokenIn(page), softAuthenticator())).body.ok).toBe(true);
    expect(same.s().passkey?.creds.map((c) => c.origin)).toEqual(['bank_link']);
    await same.app.close();

    const other = await bw();
    other.otherAccounts();
    const page2 = await other.relink();
    expect(page2).toContain('Bank linked again');
    expect((await other.check(tokenIn(page2), softAuthenticator())).body.ok).toBe(true);
    expect(other.s().passkey?.creds.map((c) => c.origin)).toEqual(['chat']);
    await other.app.close();
  });

  it('the first link at sign-up is still trusted at once', async () => {
    const w = await world();
    const { r, userId } = await linkBack(w);
    expect((await w.check(tokenIn(r.body), softAuthenticator())).body.ok).toBe(true);
    expect(w.store.require(userId).passkey?.creds.map((c) => c.origin)).toEqual(['bank_link']);
    await w.app.close();
  });

  it('"remove face id" while private mode is on needs an established passkey: a young one is refused, nothing changes', async () => {
    const w = await world();
    const a = addPasskey(w, softAuthenticator(), { young: true });
    const st = w.s();
    st.lock = { ...(st.lock ?? {}), privateSince: w.clock.now().toISOString() as never };
    w.store.put(st);
    const rm = await w.say('remove face id');
    expect(await w.check(tokenIn(rm[0]!.text), a)).toMatchObject({ mode: 'get', body: { ok: true, wait: 'young' } });
    expect(w.s().passkey?.creds).toHaveLength(1);
    expect(w.s().lock?.privateSince).toBeTruthy();
    // Private mode off: a young passkey removes Face ID as before.
    const st2 = w.s();
    delete st2.lock!.privateSince;
    w.store.put(st2);
    const rm2 = await w.say('remove face id');
    expect((await w.check(tokenIn(rm2[0]!.text), a)).body).toEqual({ ok: true });
    expect(w.s().passkey).toBeUndefined();
    await w.app.close();
  });
});

// Security run S4.1: the /verify/<token> page and its two JSON routes (server/verifyRoutes.ts), through the real server (buildServer +
// registerLinkRoutes, as production wires them), with the software authenticator making real ES256 / RS256 answers.
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createProviders } from '../src/bank';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createWaitlist } from '../src/server/waitlist';
import { VERIFY_PAGE_PER_IP } from '../src/server/verifyRoutes';
import { clearVerifiedHooks, createVerifyLink, onVerified, type VerifiedContext } from '../src/lock/verifyLink';
import { VERIFY_LINK_TTL_MS, VERIFY_MAX_FAILS } from '../src/lock/config';
import { RISKY_ACTIONS } from '../src/lock/risky';
import { PASSKEY_TRUST_MS } from '../src/lock/strength';
import type { Deps, UserState } from '../src/types';
import { softAuthenticator, type Alg, type SoftAuthenticator } from './helpers/softAuthenticator';

const BASE = 'https://stash.test';
const WEB = join(__dirname, '..', 'web');
const ON = { PASSKEY_ENABLED: '1', PUBLIC_BASE_URL: BASE };
const JSON_HEADERS = { 'content-type': 'application/json', origin: BASE };

afterEach(() => { clearVerifiedHooks(); vi.restoreAllMocks(); });

async function boot(env: Record<string, string> = ON, baseUrl = BASE) {
  const store = createStore();
  const clock = createClock('2026-11-16T10:00:00Z');
  const logs: string[] = [];
  const log = (l: string) => { logs.push(l); };
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl, log };
  let wall = 0;
  const app: FastifyInstance = await buildServer({
    store, clock, env, webDir: WEB, log, waitlist: createWaitlist(), now: () => wall,
    handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
    register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(env, globalThis.fetch, () => clock.now()), env, baseUrl, log, now: () => wall }),
  });
  const newPerson = async (name: string, phone: string): Promise<UserState> => {
    const { userId } = await onboardUser(deps, { name, phone, personaId: 'bank', consent: true, email: `${name.toLowerCase()}@example.net` });
    return store.require(userId);
  };
  /** A verify link for `state`, saved, and its token. */
  const link = (state: UserState, action: Parameters<typeof createVerifyLink>[2], payload?: Record<string, string>) => {
    const url = createVerifyLink(deps, state, action, payload, env);
    if (!url) throw new Error('no link');
    store.put(state);
    return url.slice(`${baseUrl}/verify/`.length);
  };
  const post = (token: string, step: 'options' | 'result', body: unknown = {}) =>
    app.inject({ method: 'POST', url: `/verify/${token}/${step}`, headers: { ...JSON_HEADERS, origin: new URL(baseUrl).origin }, payload: JSON.stringify(body) });
  /** One whole check through HTTP: options, the authenticator, result. */
  const check = async (token: string, auth: SoftAuthenticator, knobs = {}) => {
    const opt = await post(token, 'options');
    const o = opt.json() as { mode: string; publicKey: Record<string, unknown> };
    const pk = o.publicKey as { challenge: string; rp?: { id: string }; rpId?: string; user?: { id: string } };
    const answer = o.mode === 'create'
      ? auth.create({ challenge: pk.challenge, rpId: pk.rp!.id, origin: new URL(baseUrl).origin, userHandle: pk.user!.id }, knobs)
      : auth.get({ challenge: pk.challenge, rpId: pk.rpId!, origin: new URL(baseUrl).origin }, knobs);
    const res = await post(token, 'result', answer);
    return { mode: o.mode, options: o, answer, res, body: res.json() as { ok?: boolean; error?: string } };
  };
  return { app, store, clock, deps, logs, newPerson, link, post, check, advanceWall: (ms: number) => { wall += ms; } };
}

describe('S4.1 verify routes: the switch', () => {
  it('off (unset, 0, true, " 1"): no /verify route, /assets/verify.js is a 404, and no link is ever made', async () => {
    for (const v of [undefined, '0', 'true', ' 1']) {
      const env: Record<string, string> = { PUBLIC_BASE_URL: BASE, ...(v !== undefined ? { PASSKEY_ENABLED: v } : {}) };
      const w = await boot(env);
      const notThere = await w.app.inject({ method: 'GET', url: '/nothing-here' });
      const s = await w.newPerson('Sam', '+447700900123');
      expect(createVerifyLink(w.deps, s, 'enrol', undefined, env), String(v)).toBeNull();
      expect(s.verifyLinks).toBeUndefined();
      for (const req of [
        { method: 'GET' as const, url: '/verify/abcdefghijklmnopqrstuv' },
        { method: 'POST' as const, url: '/verify/abcdefghijklmnopqrstuv/options' },
        { method: 'POST' as const, url: '/verify/abcdefghijklmnopqrstuv/result' },
        { method: 'GET' as const, url: '/assets/verify.js' },
      ]) {
        const r = await w.app.inject({ ...req, ...(req.method === 'POST' ? { headers: JSON_HEADERS, payload: '{}' } : {}) });
        expect(r.statusCode, `${String(v)} ${req.url}`).toBe(404);
        // Hardening round 3 (rig T2 WEB-13) changed this line: a GET of a /verify/ page gets the shared dead-link page (no-referrer),
        // like every other token route; the POSTs and the script are still the plain 404.
        if (req.method === 'GET' && req.url.startsWith('/verify/')) {
          expect(r.body).toContain("This link isn&#39;t working");
          expect(r.headers['referrer-policy']).toBe('no-referrer');
        } else expect(r.body).toBe(notThere.body);
      }
      expect(w.app.hasRoute({ method: 'GET', url: '/verify/:token' })).toBe(false);
      await w.app.close();
    }
  });

  it('on: the page script is served from this origin', async () => {
    const w = await boot();
    const r = await w.app.inject({ method: 'GET', url: '/assets/verify.js' });
    expect(r.statusCode).toBe(200);
    expect(r.body).toContain('navigator.credentials');
    await w.app.close();
  });
});

describe('S4.1 verify routes: the page', () => {
  it('a live token gets the same page for everyone, with nothing about the person, and the strict headers', async () => {
    const w = await boot();
    const sam = await w.newPerson('Rosalind', '+447700900123');
    const jo = await w.newPerson('Ottoline', '+447700900987');
    const a = await w.app.inject({ method: 'GET', url: `/verify/${w.link(sam, 'payee_change', { id: 'p1' })}` });
    const b = await w.app.inject({ method: 'GET', url: `/verify/${w.link(jo, 'enrol')}` });
    expect(a.statusCode).toBe(200);
    expect(a.body).toBe(b.body);
    for (const c of ['Rosalind', 'Ottoline', '7700', 'example.net', sam.profile.userId, 'payee', 'p1']) expect(a.body, c).not.toContain(c);
    expect(a.headers['cache-control']).toBe('no-store');
    expect(a.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(a.headers['referrer-policy']).toBe('no-referrer');
    expect(a.headers['x-content-type-options']).toBe('nosniff');
    expect(a.headers['strict-transport-security']).toContain('max-age=');
    const csp = String(a.headers['content-security-policy']);
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-inline');
    // No inline script: the only script is the static same-origin file.
    expect([...a.body.matchAll(/<script\b[^>]*>/g)].map((m) => m[0])).toEqual(['<script src="/assets/verify.js" defer>']);
    // The one inline style is allowed by its hash, and only by it.
    const style = /<style>([\s\S]*?)<\/style>/.exec(a.body)![1]!;
    expect(csp).toContain(`'sha256-${createHash('sha256').update(style).digest('base64')}'`);
    await w.app.close();
  });

  it('every dead token gets the identical "This link isn\'t working" page: unknown, used, expired, failed out, stopped, malformed', async () => {
    const w = await boot();
    const s = await w.newPerson('Sam', '+447700900123');
    const dead: string[] = [];
    // unknown
    dead.push('abcdefghijklmnopqrstuv');
    // used
    const used = w.link(s, 'enrol');
    expect((await w.check(used, softAuthenticator())).body.ok).toBe(true);
    dead.push(used);
    // failed out
    const failing = w.link(w.store.require(s.profile.userId), 'export');
    const auth = softAuthenticator();
    for (let i = 0; i < VERIFY_MAX_FAILS; i++) await w.check(failing, auth, { badSignature: true });
    dead.push(failing);
    // expired
    const old = w.link(w.store.require(s.profile.userId), 'export');
    // stopped
    const t = await w.newPerson('Jo', '+447700900555');
    const stoppedTok = w.link(t, 'enrol');
    t.profile.stopped = true;
    w.store.put(t);
    dead.push(stoppedTok);
    w.clock.set(new Date(w.clock.now().getTime() + VERIFY_LINK_TTL_MS + 1000).toISOString());
    dead.push(old);
    // ('..' is not here: the router resolves /verify/.. to / before any route sees it; a parameter over 100 characters is the router's own 414.)
    dead.push('x', '%00', 'Z'.repeat(99), "' OR '1'='1");

    const pages = await Promise.all(dead.map((tok) => w.app.inject({ method: 'GET', url: `/verify/${encodeURIComponent(tok)}` })));
    const first = pages[0]!;
    expect(first.statusCode).toBe(404);
    expect(first.body).toContain('This link isn&#39;t working');
    expect(first.body).not.toContain('<script');
    for (const [i, p] of pages.entries()) {
      expect(p.statusCode, dead[i]).toBe(404);
      expect(p.body, dead[i]).toBe(first.body);
      expect(p.headers['content-security-policy']).toBe(first.headers['content-security-policy']);
      expect(p.headers['cache-control']).toBe('no-store');
    }
    // The JSON routes: one answer for all of them too.
    const answers = await Promise.all(dead.map((tok) => w.post(encodeURIComponent(tok), 'options')));
    for (const a of answers) { expect(a.statusCode).toBe(404); expect(a.body).toBe(answers[0]!.body); }
    await w.app.close();
  });

  it('rate limited per address, with the existing limiter', async () => {
    const w = await boot();
    for (let i = 0; i < VERIFY_PAGE_PER_IP.limit; i++) expect((await w.app.inject({ method: 'GET', url: '/verify/abcdefghijklmnopqrstuv' })).statusCode).toBe(404);
    const r = await w.app.inject({ method: 'GET', url: '/verify/abcdefghijklmnopqrstuv' });
    expect(r.statusCode).toBe(429);
    expect(r.headers['cache-control']).toBe('no-store');
    w.advanceWall(VERIFY_PAGE_PER_IP.windowMs + 1);
    expect((await w.app.inject({ method: 'GET', url: '/verify/abcdefghijklmnopqrstuv' })).statusCode).toBe(404);
    await w.app.close();
  });

  it('a POST from another site, or not JSON, is refused and changes nothing', async () => {
    const w = await boot();
    const s = await w.newPerson('Sam', '+447700900123');
    const tok = w.link(s, 'enrol');
    for (const headers of [
      { 'content-type': 'application/json', origin: 'https://evil.example' },
      { 'content-type': 'application/json', origin: 'null' },
      { 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' },
      { 'content-type': 'application/x-www-form-urlencoded', origin: BASE },
    ]) {
      const r = await w.app.inject({ method: 'POST', url: `/verify/${tok}/options`, headers, payload: headers['content-type'].includes('json') ? '{}' : 'a=1' });
      expect(r.statusCode, JSON.stringify(headers)).toBe(403);
    }
    expect(w.store.require(s.profile.userId).passkey).toBeUndefined();
    await w.app.close();
  });
});

describe('S4.1 verify routes: adding and using Face ID over HTTP', () => {
  it.each<[string, Alg]>([['ES256', -7], ['RS256', -257]])('%s: enrol, then a risky action is verified once, and its hook runs once with the payload', async (_n, alg) => {
    const w = await boot();
    const seen: VerifiedContext[] = [];
    onVerified('enrol', (c) => { seen.push(c); });
    onVerified('payee_change', (c) => { seen.push(c); });
    const s = await w.newPerson('Sam', '+447700900123');
    const auth = softAuthenticator(alg);

    const enrolTok = w.link(s, 'enrol');
    const added = await w.check(enrolTok, auth);
    expect(added.mode).toBe('create');
    // S4.2: an "add" link's success also names the app whose tip line the page shows (only once the check passed).
    expect(added.body).toEqual({ ok: true, tip: 'whatsapp' });
    const st = w.store.require(s.profile.userId);
    expect(st.passkey?.creds.map((c) => [c.id, c.alg])).toEqual([[auth.credentialId, alg]]);
    expect(st.verifyLinks ?? []).toHaveLength(0);
    expect(seen.map((c) => [c.action, c.how])).toEqual([['enrol', 'enrolled']]);

    w.clock.set(new Date(w.clock.now().getTime() + PASSKEY_TRUST_MS + 60_000).toISOString()); // final-review rework: a new passkey waits (lock/strength.ts)
    const tok = w.link(st, 'payee_change', { pending: 'new-details' });
    const ok = await w.check(tok, auth);
    expect(ok.mode).toBe('get');
    expect((ok.options.publicKey as { allowCredentials: { id: string }[] }).allowCredentials.map((c) => c.id)).toEqual([auth.credentialId]);
    expect(ok.body).toEqual({ ok: true });
    expect(seen.map((c) => [c.action, c.how, c.payload?.pending])).toEqual([['enrol', 'enrolled', undefined], ['payee_change', 'verified', 'new-details']]);
    expect(seen[1]!.state.profile.userId).toBe(s.profile.userId);

    // Single use: the same answer again, or the page again, finds a dead link; the hook does not run twice.
    const again = await w.post(tok, 'result', ok.answer);
    expect(again.statusCode).toBe(404);
    expect((await w.app.inject({ method: 'GET', url: `/verify/${tok}` })).statusCode).toBe(404);
    expect(seen).toHaveLength(2);
    await w.app.close();
  });

  it('someone with no Face ID yet: adding one on a STRONG action\'s link is saved but does not pass it; on private_on it counts (S4.3, final-review rework)', async () => {
    const w = await boot();
    const seen: VerifiedContext[] = [];
    onVerified('export', (c) => { seen.push(c); });
    onVerified('private_on', (c) => { seen.push(c); });
    const s = await w.newPerson('Sam', '+447700900123');
    const r = await w.check(w.link(s, 'export'), softAuthenticator());
    expect(r.mode).toBe('create');
    expect(r.body).toEqual({ ok: true, wait: 'added' });
    expect(seen).toEqual([]);
    expect(w.store.require(s.profile.userId).passkey?.creds.map((c) => c.origin)).toEqual(['risky_link']);
    const jo = await w.newPerson('Jo', '+447700900987');
    const p = await w.check(w.link(jo, 'private_on'), softAuthenticator());
    expect(p.body.ok).toBe(true);
    expect(seen.map((c) => [c.action, c.how])).toEqual([['private_on', 'enrolled']]);
    await w.app.close();
  });

  it('a failed check does not run the action; the link survives until VERIFY_MAX_FAILS failures', async () => {
    const w = await boot();
    let ran = 0;
    for (const a of RISKY_ACTIONS) onVerified(a, () => { ran += 1; });
    const s = await w.newPerson('Sam', '+447700900123');
    const auth = softAuthenticator();
    await w.check(w.link(s, 'enrol'), auth);
    w.clock.set(new Date(w.clock.now().getTime() + PASSKEY_TRUST_MS + 60_000).toISOString()); // final-review rework: a new passkey waits (lock/strength.ts)
    const tok = w.link(w.store.require(s.profile.userId), 'payee_change');
    const bad = await w.check(tok, auth, { badSignature: true });
    expect(bad.body).toEqual({ ok: false });
    expect(ran).toBe(0);
    expect((await w.check(tok, auth)).body).toEqual({ ok: true });
    expect(ran).toBe(1);
    await w.app.close();
  });

  it("someone else's passkey cannot pass another person's link", async () => {
    const w = await boot();
    const a = await w.newPerson('Sam', '+447700900123');
    const b = await w.newPerson('Jo', '+447700900987');
    const aAuth = softAuthenticator();
    const bAuth = softAuthenticator();
    await w.check(w.link(a, 'enrol'), aAuth);
    await w.check(w.link(b, 'enrol'), bAuth);
    const r = await w.check(w.link(w.store.require(a.profile.userId), 'export'), bAuth);
    expect(r.body).toEqual({ ok: false });
    await w.app.close();
  });

  it('on a temporary address adding Face ID is refused without the override, and allowed with it', async () => {
    const railway = 'https://stash-demo.up.railway.app';
    const off = await boot({ ...ON, PUBLIC_BASE_URL: railway }, railway);
    const s = await off.newPerson('Sam', '+447700900123');
    const r = await off.post(off.link(s, 'enrol'), 'options');
    expect(r.json()).toEqual({ mode: 'unavailable' });
    expect(off.store.require(s.profile.userId).passkey).toBeUndefined();
    await off.app.close();

    const on = await boot({ ...ON, PUBLIC_BASE_URL: railway, PASSKEY_ALLOW_TEMP_DOMAIN: '1' }, railway);
    const t = await on.newPerson('Sam', '+447700900123');
    expect((await on.check(on.link(t, 'enrol'), softAuthenticator())).body.ok).toBe(true);
    await on.app.close();
  });

  it('a sign count going backwards is refused with ONE fixed operator line, naming nothing', async () => {
    const w = await boot();
    const s = await w.newPerson('Sam', '+447700900123');
    const auth = softAuthenticator(-7, { counter: 10 });
    await w.check(w.link(s, 'enrol'), auth);
    const before = w.logs.length;
    const r = await w.check(w.link(w.store.require(s.profile.userId), 'export'), auth, { signCount: 4 });
    expect(r.body).toEqual({ ok: false });
    const lines = w.logs.slice(before);
    expect(lines).toEqual(['passkey check refused: the sign count went backwards (the passkey may have been copied)']);
    await w.app.close();
  });
});

describe('S4.1 verify routes: no secret anywhere', () => {
  it('no token, challenge, credential id or key in a log line, the console, an event, the thread or the panel view', async () => {
    const consoleLines: string[] = [];
    for (const level of ['log', 'warn', 'error', 'info'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { consoleLines.push(args.map(String).join(' ')); });
    }
    const w = await boot();
    onVerified('export', () => { throw new Error('boom'); });
    const s = await w.newPerson('Sam', '+447700900123');
    const auth = softAuthenticator(-7, { counter: 3 });
    const secrets: string[] = [];
    const t1 = w.link(s, 'enrol');
    const r1 = await w.check(t1, auth);
    secrets.push(t1, auth.credentialId, (r1.options.publicKey as { challenge: string }).challenge, (r1.answer as { publicKey: string }).publicKey);
    const st = w.store.require(s.profile.userId);
    secrets.push(st.passkey!.userHandle);
    w.clock.set(new Date(w.clock.now().getTime() + PASSKEY_TRUST_MS + 60_000).toISOString()); // final-review rework: a new passkey waits (lock/strength.ts)
    const t2 = w.link(st, 'export');
    const r2 = await w.check(t2, auth); // the hook throws: logged by error name only
    expect(r2.body).toEqual({ ok: false, error: 'server' });
    secrets.push(t2, (r2.options.publicKey as { challenge: string }).challenge);
    const t3 = w.link(w.store.require(s.profile.userId), 'export');
    await w.check(t3, auth, { signCount: 1 }); // the operator line
    await w.check(t3, auth, { badSignature: true });
    secrets.push(t3);
    expect(w.logs.length).toBeGreaterThan(0);

    const final = w.store.require(s.profile.userId);
    const places: [string, string][] = [
      ['logs', w.logs.join('\n')],
      ['console', consoleLines.join('\n')],
      ['events', JSON.stringify(w.store.listEvents())],
      ['outbox', JSON.stringify(final.outbox)],
      ['inbox', JSON.stringify(final.inbox)],
      ['profile', JSON.stringify(final.profile)],
      ['flags', JSON.stringify(final.flags)],
    ];
    for (const sec of secrets) {
      expect(sec.length).toBeGreaterThan(8);
      for (const [where, text] of places) expect(text.includes(sec), `${where} carries a secret`).toBe(false);
    }
    expect(w.logs.some((l) => l.includes('verify action failed'))).toBe(true);
    await w.app.close();
  });

  it('the page script keeps nothing and builds no markup from data', () => {
    const js = readFileSync(join(WEB, 'verify.js'), 'utf8');
    for (const banned of ['localStorage', 'sessionStorage', 'document.cookie', 'innerHTML', 'eval(', 'console.']) expect(js, banned).not.toContain(banned);
    expect(js).toContain("referrerPolicy: 'same-origin'");
  });
});

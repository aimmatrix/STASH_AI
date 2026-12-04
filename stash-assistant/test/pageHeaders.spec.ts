// Security run S5.3: every HTML page the server returns carries the shared header set (server/pageHeaders.ts), through the real server
// (buildServer + registerLinkRoutes, as production wires them) with the real web/ folder.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createProviders } from '../src/bank';
import { newToken } from '../src/brain/identity';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createWaitlist } from '../src/server/waitlist';
import { createVerifyLink } from '../src/lock/verifyLink';
import {
  HSTS_VALUE, PERMISSIONS_POLICY, fallbackPageHeaders, hashSource, inlineHashes, linkPageHeaders, splitPageHeaders, WAITLIST_FONT_ORIGINS, WAITLIST_STYLE_ORIGINS,
} from '../src/server/pageHeaders';
import { SPLIT_HEADERS } from '../src/server/splitRoutes';
import type { Deps } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';

const WEB = join(__dirname, '..', 'web');
const HTTPS = 'https://stash.test';

async function boot(base: string | undefined) {
  const env: Record<string, string | undefined> = {
    ...ADMIN_ENV, SPLIT_ENABLED: '1', SEND_MONEY_ENABLED: '1', PASSKEY_ENABLED: '1', PASSKEY_ALLOW_TEMP_DOMAIN: '1', ...(base ? { PUBLIC_BASE_URL: base } : {}),
    WAITLIST_CHECKOUT_ENABLED: '1', // production readiness R5-6: the in-app waitlist page exists only with this
  };
  const baseUrl = base ?? 'http://localhost:4441';
  const store = createStore();
  const clock = createClock('2026-11-16T10:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl };
  const app: FastifyInstance = asAdmin(await buildServer({
    store, clock, env, webDir: WEB, waitlist: createWaitlist(),
    handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
    register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(env, globalThis.fetch, () => clock.now()), env, baseUrl }),
  }));
  const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.net' });
  const state = store.require(userId);
  state.profile.payToken = newToken();
  state.profile.payTokenAt = clock.now().toISOString();
  const verifyUrl = createVerifyLink(deps, state, 'enrol', undefined, env);
  store.put(state);
  return {
    app, store,
    linkToken: state.onboarding!.linkToken,
    payToken: state.profile.payToken,
    verifyToken: verifyUrl!.slice(`${baseUrl}/verify/`.length),
  };
}

type Kind = 'token' | 'split' | 'public';
/** Every HTML page the server answers with, and whether a token reaches it. */
function pages(w: Awaited<ReturnType<typeof boot>>): { name: string; url: string; kind: Kind; headers?: Record<string, string> }[] {
  return [
    { name: 'waitlist', url: '/waitlist', kind: 'public' },
    { name: 'sign-up simulator /', url: '/', kind: 'public' },
    { name: 'control panel /chat', url: '/chat', kind: 'public' },
    { name: 'admin sign-in page', url: '/chat', kind: 'token', headers: { 'x-admin-secret': '', accept: 'text/html' } },
    { name: 'link page (demo bank list)', url: `/link/${w.linkToken}?demo=1`, kind: 'token' },
    { name: 'link page, dead token', url: '/link/not-a-token', kind: 'token' },
    { name: 'linked page with the Face ID button (S4.2)', url: `/link/${w.linkToken}/back?persona=sam`, kind: 'token' },
    { name: 'Face ID "Not now" page (S4.2)', url: '/protect/later?app=whatsapp', kind: 'token' },
    { name: 'link back, dead token', url: '/link/not-a-token/back', kind: 'token' },
    { name: 'pay page (payments off)', url: `/pay/${w.payToken}`, kind: 'token' },
    { name: 'pay page, dead token', url: '/pay/not-a-token', kind: 'token' },
    { name: 'billing page, dead token', url: '/billing/not-a-token', kind: 'token' },
    { name: 'billing back', url: '/billing/back', kind: 'token' },
    { name: 'send money back (SEND_MONEY_ENABLED=1)', url: '/send/back', kind: 'token' },
    // D2: a dead split token gets the one shared dead-link page (no form on it, so no-referrer like every other token page).
    { name: 'split page, dead token', url: '/s/AAAAAAAAAAAAAAAAAAAAAA', kind: 'token' },
    { name: 'split person page, dead token', url: '/s/AAAAAAAAAAAAAAAAAAAAAA/ref', kind: 'token' },
    { name: 'verify page', url: `/verify/${w.verifyToken}`, kind: 'token' },
    { name: 'verify page, dead token', url: '/verify/not-a-token', kind: 'token' },
  ];
}

describe('hardening round 3 (rig T2 WEB-13): /verify/<bad> with private mode switched off', () => {
  it('gets the shared dead-link page with no-referrer, never raw JSON', async () => {
    const env: Record<string, string | undefined> = { ...ADMIN_ENV, SPLIT_ENABLED: '1' };
    const store = createStore();
    const clock = createClock('2026-11-16T10:00:00Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'http://localhost:4441' };
    const app: FastifyInstance = asAdmin(await buildServer({
      store, clock, env, webDir: WEB, waitlist: createWaitlist(),
      handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
      register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(env, globalThis.fetch, () => clock.now()), env, baseUrl: 'http://localhost:4441' }),
    }));
    const dead = await app.inject({ method: 'GET', url: '/pay/not-a-token' });
    for (const url of ['/verify/not-a-token', '/verify/not-a-token/options']) {
      const r = await app.inject({ method: 'GET', url });
      expect(r.statusCode, url).toBe(404);
      expect(r.headers['referrer-policy'], url).toBe('no-referrer');
      expect(String(r.headers['content-type']), url).toMatch(/^text\/html/);
      expect(r.body, url).toBe(dead.body);
    }
    // Anything else unknown is still the JSON 404.
    expect((await app.inject({ method: 'GET', url: '/nothing-here' })).json()).toEqual({ error: 'That page does not exist.' });
    await app.close();
  });
});

describe('S5.3 headers on every HTML page', () => {
  it('every HTML route carries the set, HSTS on an https address', async () => {
    const w = await boot(HTTPS);
    for (const p of pages(w)) {
      const r = await w.app.inject({ method: 'GET', url: p.url, ...(p.headers ? { headers: p.headers } : {}) });
      const h = r.headers;
      expect(String(h['content-type']), p.name).toMatch(/^text\/html/);
      expect(h['cache-control'], p.name).toBe('no-store');
      expect(h['x-robots-tag'], p.name).toBe('noindex, nofollow');
      expect(h['x-content-type-options'], p.name).toBe('nosniff');
      expect(h['strict-transport-security'], p.name).toBe(HSTS_VALUE);
      // 4 Dec 2026 (second pass): no page can be framed (older browsers read this, not frame-ancestors), no page keeps a handle on a
      // window that opened it, and no page may ask for the camera, microphone, location or the Payment Request sheet.
      expect(h['x-frame-options'], p.name).toBe('DENY');
      expect(h['cross-origin-opener-policy'], p.name).toBe('same-origin');
      expect(h['permissions-policy'], p.name).toBe(PERMISSIONS_POLICY);
      for (const feature of ['camera', 'microphone', 'geolocation', 'payment']) expect(PERMISSIONS_POLICY, feature).toContain(`${feature}=()`);
      const csp = String(h['content-security-policy']);
      expect(csp, p.name).toContain("default-src 'none'");
      expect(csp, p.name).toContain("frame-ancestors 'none'");
      expect(csp, p.name).toContain("base-uri 'none'");
      expect(csp, p.name).not.toMatch(/script-src[^;]*'unsafe-(inline|eval)'/);
      expect(h['referrer-policy'], p.name).toBe(p.kind === 'token' ? 'no-referrer' : 'same-origin');
    }
    await w.app.close();
  });

  it('every inline style and script a page carries is allowed by that page\'s own CSP (so nothing on it is blocked)', async () => {
    const w = await boot(HTTPS);
    for (const p of pages(w)) {
      const r = await w.app.inject({ method: 'GET', url: p.url, ...(p.headers ? { headers: p.headers } : {}) });
      const csp = String(r.headers['content-security-policy']);
      const dir = (name: string) => (csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '').split(' ').slice(1);
      const inline = inlineHashes(r.body);
      const styleSrc = dir('style-src');
      if (!styleSrc.includes("'unsafe-inline'")) {
        for (const h of inline.styles) expect(styleSrc, `${p.name}: inline <style>`).toContain(h);
        expect(/\sstyle="/.test(r.body), `${p.name}: a style attribute needs 'unsafe-inline'`).toBe(false);
      }
      for (const h of inline.scripts) expect(dir('script-src'), `${p.name}: inline <script>`).toContain(h);
      if (/<script\b[^>]*\bsrc=/i.test(r.body)) expect(dir('script-src'), `${p.name}: <script src>`).toContain("'self'");
    }
    await w.app.close();
  });

  it('the link pages (link, re-link, pay, billing, Face ID offer) use linkPageHeaders: no script, the style by hash', async () => {
    const w = await boot(HTTPS);
    const linkUrls = [`/link/${w.linkToken}?demo=1`, '/link/not-a-token', `/pay/${w.payToken}`, '/pay/not-a-token', '/billing/not-a-token', '/billing/back',
      '/send/back', '/protect/later?app=whatsapp', `/link/${w.linkToken}/back?persona=sam`];
    let sawButton = false;
    for (const url of linkUrls) {
      const r = await w.app.inject({ method: 'GET', url });
      const csp = String(r.headers['content-security-policy']);
      expect(csp, url).not.toContain('script-src');
      expect(csp, url).not.toContain('unsafe-inline');
      expect(csp, url).toMatch(/style-src 'sha256-/);
      expect(r.body, url).not.toMatch(/<script/i);
      if (r.body.includes('href="/verify/')) sawButton = true;
    }
    expect(sawButton).toBe(true); // the Face ID button is a plain link: the verify page loads its own script under its own CSP
    await w.app.close();
  });

  it('no HSTS when the public address is http or not set', async () => {
    for (const base of ['http://stash.test', undefined]) {
      const w = await boot(base);
      for (const p of pages(w)) {
        const r = await w.app.inject({ method: 'GET', url: p.url, ...(p.headers ? { headers: p.headers } : {}) });
        expect(r.headers['strict-transport-security'], `${p.name} ${base}`).toBeUndefined();
        expect(r.headers['cache-control'], p.name).toBe('no-store');
      }
      await w.app.close();
    }
  });

  it('the waitlist page allows exactly its own inline import map and style (by hash), its scripts and its fonts', async () => {
    const w = await boot(HTTPS);
    const csp = String((await w.app.inject({ method: 'GET', url: '/waitlist' })).headers['content-security-policy']);
    const html = readFileSync(join(WEB, 'waitlist.html'), 'utf8');
    const map = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html)![1];
    const style = /<style>([\s\S]*?)<\/style>/.exec(html)![1];
    const sha = (t: string) => `'sha256-${createHash('sha256').update(t).digest('base64')}'`;
    const dir = (name: string) => csp.split('; ').find((d) => d.startsWith(`${name} `)) ?? '';
    expect(dir('script-src')).toBe(`script-src 'self' ${sha(map)}`);
    expect(dir('style-src')).toBe(`style-src 'self' ${sha(style)} ${WAITLIST_STYLE_ORIGINS.join(' ')}`);
    expect(dir('font-src')).toBe(`font-src ${WAITLIST_FONT_ORIGINS.join(' ')}`);
    expect(dir('connect-src')).toBe("connect-src 'self'");
    // Every outside origin the page LOADS (a <link> or a src; an <a href> is a link to follow, not a load) is one the CSP allows.
    const named = new Set([...html.matchAll(/(?:<link\b[^>]*\bhref|\bsrc)="(https:\/\/[^/"]+)/g)].map((m) => m[1]));
    expect(named.size).toBeGreaterThan(0);
    for (const origin of named) expect(csp, origin).toContain(origin);
    await w.app.close();
  });

  it('the page body is unchanged: the waitlist bytes are the file', async () => {
    const w = await boot(HTTPS);
    const r = await w.app.inject({ method: 'GET', url: '/waitlist' });
    expect(r.body).toBe(readFileSync(join(WEB, 'waitlist.html'), 'utf8'));
    await w.app.close();
  });

  it('JSON and asset answers are left as they were', async () => {
    const w = await boot(HTTPS);
    const health = await w.app.inject({ method: 'GET', url: '/api/health' });
    expect(health.headers['content-security-policy']).toBeUndefined();
    const js = await w.app.inject({ method: 'GET', url: '/assets/waitlist.js' });
    expect(js.headers['content-security-policy']).toBeUndefined();
    expect(js.headers['cache-control']).toBe('no-cache');
    await w.app.close();
  });

  it('a page nobody listed (the admin sign-in page) gets the strict fallback: no script at all', async () => {
    const w = await boot(HTTPS);
    const r = await w.app.inject({ method: 'GET', url: '/', headers: { 'x-admin-secret': '', accept: 'text/html' } });
    expect(r.statusCode).toBe(401);
    expect(r.headers['content-security-policy']).toBe(fallbackPageHeaders(HTTPS)['Content-Security-Policy']);
    expect(String(r.headers['content-security-policy'])).not.toContain('script-src');
    await w.app.close();
  });

  // Hardening round 3 (rig T2 SECPAGE-4) changed this test: the split pages are no-referrer now (was same-origin).
  it('the split pages keep their own strict set, no-referrer', () => {
    const { 'Content-Type': _type, ...rest } = SPLIT_HEADERS;
    expect(rest).toEqual(splitPageHeaders());
    expect(SPLIT_HEADERS['Content-Security-Policy']).toBe("default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    expect(SPLIT_HEADERS['Referrer-Policy']).toBe('no-referrer');
    expect(splitPageHeaders(HTTPS)['Strict-Transport-Security']).toBe(HSTS_VALUE);
  });

  it('linkPageHeaders: the style by hash, no script, no-referrer, and no Plaid origin (Plaid Link is its hosted page, reached by a redirect)', () => {
    const style = 'body{margin:0}';
    const h = linkPageHeaders(HTTPS, style);
    expect(h['Content-Security-Policy']).toBe(`default-src 'none'; style-src ${hashSource(style)} https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`);
    expect(h['Referrer-Policy']).toBe('no-referrer');
    expect(h['Content-Security-Policy']).not.toMatch(/plaid/i);
    expect(h['Strict-Transport-Security']).toBe(HSTS_VALUE);
    expect(linkPageHeaders('http://localhost:4441', style)['Strict-Transport-Security']).toBeUndefined();
  });

  it('inlineHashes takes inline blocks only, never a script with src', () => {
    const got = inlineHashes('<script src="/a.js"></script><script type="importmap">{"a":1}</script><style>p{}</style>');
    expect(got.scripts).toEqual([hashSource('{"a":1}')]);
    expect(got.styles).toEqual([hashSource('p{}')]);
  });
});

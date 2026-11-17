// Hardening R6: "export my data" without Face ID (DATA_VIEW_ENABLED=1, PASSKEY_ENABLED unset): one-time, 10-minute export page, built the
// way verify links work. Through the real router and the real link routes; a fake bank; nothing reaches the network.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { londonAt } from '../src/clock';
import { EXPORTS_PER_DAY } from '../src/lock/export';
import { VERIFY_MAX_FAILS } from '../src/lock/config';
import * as sec from '../src/copy/security';
import { checkMessage } from '../src/copy/format';
import { exportReady } from '../src/copy/dataExport';
import { DEAD_LINK_HTML } from '../src/server/deadLink';
import { bankWorld, TL_REFRESH } from './support/fakeBank';
import type { OutboundMessage } from '../src/types';

const BASE = 'https://stash.test';
const START = londonAt('2026-11-16', '09:00').toISOString();
const ON = { DATA_VIEW_ENABLED: '1' };
type Env = Record<string, string>;
afterEach(() => { vi.unstubAllEnvs(); });
const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const tokenIn = (text: string): string => /\/export\/([A-Za-z0-9_-]+)/.exec(text)?.[1] ?? '';

async function world(env: Env = ON) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const w = await bankWorld({ clock: 'virtual', start: START });
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'That page does not exist.' }));
  registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...w.env, ...env, PUBLIC_BASE_URL: BASE } as Env, baseUrl: BASE });
  const s = () => w.store.require(w.userId);
  const say = (text: string) => handleInbound(w.deps, { userId: w.userId, text, channel: 'whatsapp' });
  const open = (token: string) => app.inject({ method: 'GET', url: `/export/${token}` });
  const tap = (token: string, o: { t?: string; headers?: Record<string, string> } = {}) => app.inject({
    method: 'POST', url: `/export/${token}`,
    headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'null', 'sec-fetch-site': 'same-origin', ...(o.headers ?? {}) },
    payload: new URLSearchParams({ t: o.t ?? token }).toString(),
  });
  return { ...w, app, s, say, open, tap };
}

describe('R6: export my data through a one-time page', () => {
  it('the chat line is the agreed wording, with a 22-character token link, and passes the message rules', async () => {
    const w = await world();
    const [line] = texts(await w.say('send me my data'));
    const token = tokenIn(line!);
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(line).toBe(exportReady(`${BASE}/export/${token}`));
    expect(line).toBe(`Here's your data. The link works once, for 10 minutes: ${BASE}/export/${token}`);
    expect(checkMessage(line!, 'reply')).toEqual([]);
  });

  it('opening the link shows nothing about the person and does not use it up; the tap shows the allow-listed data once', async () => {
    const w = await world();
    const st = w.s();
    st.goals.push({ id: 'g1', name: 'Kilimanjaro trip', target: 120000, saved: 0, weeklyContribution: 1000, status: 'active', createdAt: START });
    w.store.put(st);
    const token = tokenIn(texts(await w.say('export my data'))[0]!);
    const first = await w.open(token);
    const again = await w.open(token); // a link preview, then the person: both see the same button page
    for (const r of [first, again]) {
      expect(r.statusCode).toBe(200);
      expect(r.body).toContain('Show my data');
      expect(r.body).not.toContain('Kilimanjaro');
      expect(r.body).not.toContain(st.profile.name ?? '~~');
      expect(r.headers['cache-control']).toBe('no-store');
      expect(r.headers['referrer-policy']).toBe('no-referrer');
      const csp = String(r.headers['content-security-policy']);
      expect(csp).toContain("default-src 'none'");
      expect(csp).toContain("form-action 'self'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toMatch(/script-src|unsafe-inline/);
    }
    const shown = await w.tap(token);
    expect(shown.statusCode).toBe(200);
    expect(shown.body).toContain('Kilimanjaro trip');
    expect(shown.body).toContain('About you');
    expect(shown.headers['cache-control']).toBe('no-store');
    // Never the bank credential, the user id or the export link itself.
    for (const secret of [TL_REFRESH, w.userId, token]) expect(shown.body, secret).not.toContain(secret);
    expect(w.s().lock?.exportsAt).toHaveLength(1);
    // Single use: a second tap and a later open get the shared dead-link page.
    for (const r of [await w.tap(token), await w.open(token)]) {
      expect(r.statusCode).toBe(404);
      expect(r.body).toBe(DEAD_LINK_HTML);
    }
    expect(w.s().exportLinks).toBeUndefined();
  });

  it('dead after 10 minutes', async () => {
    const w = await world();
    const token = tokenIn(texts(await w.say('export my data'))[0]!);
    w.clock.set(new Date(Date.parse(START) + 10 * 60 * 1000 + 1000).toISOString());
    expect((await w.open(token)).statusCode).toBe(404);
    expect((await w.tap(token)).statusCode).toBe(404);
    expect(w.s().lock?.exportsAt).toBeUndefined();
  });

  it(`a tap without the token in the form, or from another site, shows nothing and counts; at ${VERIFY_MAX_FAILS} the link is dead`, async () => {
    const w = await world();
    const token = tokenIn(texts(await w.say('export my data'))[0]!);
    const cross = await w.tap(token, { headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } });
    expect(cross.statusCode).toBe(403);
    expect(cross.body).toContain(sec.LOCK_UNAVAILABLE.replace("'", '&#39;'));
    for (let i = 1; i < VERIFY_MAX_FAILS; i++) expect((await w.tap(token, { t: 'wrong' })).statusCode).toBe(403);
    expect(w.s().lock?.exportsAt).toBeUndefined();
    expect((await w.tap(token)).statusCode).toBe(404);
  });

  it(`at most ${EXPORTS_PER_DAY} a day: asked again past it, no link`, async () => {
    const w = await world();
    for (let i = 0; i < EXPORTS_PER_DAY; i++) {
      const token = tokenIn(texts(await w.say('export my data'))[0]!);
      expect((await w.tap(token)).statusCode).toBe(200);
    }
    expect(texts(await w.say('export my data'))).toEqual([sec.EXPORT_LIMIT]);
  });

  it('a link made earlier is refused at the tap once the day\'s limit is used', async () => {
    const w = await world();
    const a = tokenIn(texts(await w.say('export my data'))[0]!);
    const b = tokenIn(texts(await w.say('export my data'))[0]!);
    const c = tokenIn(texts(await w.say('export my data'))[0]!); // only 2 kept: the oldest is dropped
    expect((await w.open(a)).statusCode).toBe(404);
    expect((await w.tap(b)).statusCode).toBe(200);
    expect((await w.tap(c)).statusCode).toBe(200);
    expect(w.s().lock?.exportsAt).toHaveLength(2);
  });

  it('with PASSKEY_ENABLED=1 the Face ID step stays in front: a verify link, and no /export page at all', async () => {
    const w = await world({ DATA_VIEW_ENABLED: '1', PASSKEY_ENABLED: '1' });
    const [line] = texts(await w.say('export my data'));
    expect(line).toMatch(/\/verify\//);
    expect(w.s().exportLinks).toBeUndefined();
    expect((await w.open('A'.repeat(22))).json()).toEqual({ error: 'That page does not exist.' });
  });

  it('with DATA_VIEW_ENABLED unset: exactly as before (no link, no route)', async () => {
    const w = await world({});
    const out = texts(await w.say('export my data'));
    expect(out.join(' ')).not.toMatch(/\/export\//);
    expect(w.s().exportLinks).toBeUndefined();
    expect((await w.open('A'.repeat(22))).statusCode).toBe(404);
  });
});

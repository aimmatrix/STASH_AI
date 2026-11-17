// Task 6.2: the one health route, GET /api/health. Public, cheap, flags and ages only; never a user, a count of users, a key or a provider call.
import { describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createTicker } from '../src/scheduler/ticker';
import { createWaitlist } from '../src/server/waitlist';
import { createSqliteStore } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import type { Deps, Store } from '../src/types';
import { ADMIN_ENV } from './support/admin';

const SECRETS = {
  TWILIO_ACCOUNT_SID: 'ACsecretsid0123456789', TWILIO_AUTH_TOKEN: 'twilio-secret-token-xyz', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  ALLOWED_WHATSAPP_NUMBERS: '+447700900123', LOOPMESSAGE_API_KEY: 'loop-secret-key-abc', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-secret-hook-abc',
  STRIPE_SECRET_KEY: 'sk_test_secretstripekey123', STRIPE_WEBHOOK_SECRET: 'whsec_secretwebhook123',
};
const T = Date.parse('2026-11-10T12:00:00.000Z');
const HEALTH_SECRET = 'health-secret-0123456789';
/** How many tick intervals without a finished tick make it degraded (src/server/health.ts STALE_TICKS; checked below). */
const STALE_TICKS = 5;
// The pure parts are loaded when a test needs them, so on a commit without src/server/health.ts the route tests above still fail on what they see.
const health = () => import('../src/server/health');

async function boot(o: { store?: Store; env?: Record<string, string | undefined>; now?: () => number; health?: Parameters<typeof buildServer>[0]['health']; stripeFetch?: typeof fetch } = {}) {
  const store = o.store ?? createStore();
  const app = await buildServer({
    store, clock: createClock('2026-11-10T12:00:00Z'), handlers: {} as AppHandlers, env: { ...(o.env ?? {}), HEALTH_SECRET }, webDir: '/nonexistent', waitlist: createWaitlist(),
    llm: true, now: o.now, health: o.health, stripeFetch: o.stripeFetch,
  });
  // Hardening D2 (SRV-9): the detail below is the protected view, so these tests ask with the secret (the public view: hardenD2.spec.ts).
  return { app, store, get: () => app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } }) };
}

describe('GET /api/health', () => {
  it('answers 200 with status, version, uptime, store, ticker and one yes/no per provider', async () => {
    let now = T;
    const w = await boot({ now: () => now, env: SECRETS, health: { version: 'abc123def456', bank: { truelayer: true, mono: false } } });
    now = T + 90_500;
    const r = await w.get();
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({
      ok: true, status: 'ok', version: 'abc123def456', uptimeSeconds: 90, store: { ok: true }, clock: 'virtual', ticker: { on: false },
      whatsapp: { configured: true }, imessage: { configured: true }, llm: true, stripe: { configured: true },
      bank: { truelayer: { configured: true }, mono: { configured: false } },
    });
    await w.app.close();
  });

  it('is public: it needs no admin secret, even when the simulator and the admin routes are on', async () => {
    const w = await boot({ env: { ...ADMIN_ENV } });
    expect((await w.get()).statusCode).toBe(200);
    await w.app.close();
  });

  it('holds no secret, no user and nothing that grows with the number of users', async () => {
    const empty = await boot({ env: SECRETS, now: () => T });
    const before = (await empty.get()).body;
    const store = createStore();
    for (let i = 0; i < 5; i++) {
      store.put(newUserState({
        userId: `u_person${i}`, name: `Marker${i}`, phone: `+4477009001${i}0`, email: `marker${i}@example.test`, personaId: 'sam', tz: 'Europe/London',
        dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
      }, []));
    }
    const full = await boot({ env: SECRETS, store, now: () => T });
    const body = (await full.get()).body;
    expect(body).toBe(before); // same bytes: the five people change nothing
    for (const secret of Object.values(SECRETS)) expect(body).not.toContain(secret);
    for (const marker of ['Marker', 'example.test', 'u_person', '77009001', 'sk_test', 'whsec']) expect(body).not.toContain(marker);
    // Every value is a boolean, a small number, or one of the two short words (status, version).
    const leaves: unknown[] = [];
    const walk = (v: unknown) => { if (v && typeof v === 'object') Object.values(v).forEach(walk); else leaves.push(v); };
    walk(JSON.parse(body));
    for (const leaf of leaves) expect(['boolean', 'number', 'string']).toContain(typeof leaf);
    expect(leaves.filter((l) => typeof l === 'string').sort()).toEqual(['ok', 'unknown', 'virtual']);
    await empty.app.close();
    await full.app.close();
  });

  it('never calls a provider: a configured Stripe, Twilio and bank are only read from settings', async () => {
    const calls: string[] = [];
    const stripeFetch = (async (url: unknown) => { calls.push(String(url)); return new Response('{}'); }) as typeof fetch;
    const w = await boot({ env: SECRETS, stripeFetch, health: { bank: { truelayer: true, mono: true } } });
    for (let i = 0; i < 3; i++) expect((await w.get()).statusCode).toBe(200);
    expect(calls).toEqual([]);
    await w.app.close();
  });

  it('asks the store one cheap question, and answers 503 "degraded" (never a throw) when it cannot be read', async () => {
    const store = createStore();
    let asked = 0;
    store.ping = () => { asked += 1; return true; };
    const w = await boot({ store });
    expect((await w.get()).statusCode).toBe(200);
    expect(asked).toBe(1);
    store.ping = () => { throw new Error('database disk image is malformed'); };
    const bad = await w.get();
    expect(bad.statusCode).toBe(503);
    expect(bad.json()).toMatchObject({ ok: false, status: 'degraded', store: { ok: false } });
    expect(bad.body).not.toContain('malformed');
    store.ping = () => false;
    expect((await w.get()).statusCode).toBe(503);
    await w.app.close();
  });

  it('the SQLite store answers it with a real query, and a closed database is "degraded"', async () => {
    const store = createSqliteStore({ file: null, env: { SIMULATOR: '1' } });
    const w = await boot({ store });
    expect((await w.get()).json()).toMatchObject({ ok: true, store: { ok: true } });
    store.close();
    const closed = await w.get();
    expect(closed.statusCode).toBe(503);
    expect(closed.json().store).toEqual({ ok: false });
    await w.app.close();
  });
});

describe('the clock mode in the health answer (task 8.7)', () => {
  it('says "virtual" by default and "real" when the server is told it runs on the real clock; never a secret', async () => {
    const virtual = await boot({ env: SECRETS, now: () => T });
    expect((await virtual.get()).json().clock).toBe('virtual');
    await virtual.app.close();
    const real = await boot({ env: SECRETS, now: () => T, health: { clock: 'real', ticker: { lastRunAt: () => T - 1_000, intervalMs: 60_000 } } });
    const r = await real.get();
    expect(r.json().clock).toBe('real');
    for (const secret of Object.values(SECRETS)) expect(r.body).not.toContain(secret);
    await real.app.close();
  });

  it('a live server (no SIMULATOR) that is not on the real clock gets one clear warning; the simulator and a real clock get none', async () => {
    const { liveClockWarning } = await import('../src/clock');
    const warning = liveClockWarning('virtual', false);
    expect(warning).toContain('CLOCK_MODE=real');
    expect(warning).toContain('virtual clock');
    expect(liveClockWarning('real', false)).toBeNull();
    expect(liveClockWarning('virtual', true)).toBeNull();
    expect(liveClockWarning('real', true)).toBeNull();
  });
});

describe('the ticker in the health answer', () => {
  const deps = (): Deps => ({ store: createStore(), clock: createClock('2026-11-10T12:00:00Z'), llm: null, send: (async () => ({})) as never });

  it('the ticker remembers when its last tick finished, even a tick that threw', async () => {
    let wall = 1_000;
    const failing = createTicker({ deps: deps(), wallNow: () => wall, onError: () => {} });
    expect(failing.lastRunAt()).toBeNull();
    expect(failing.intervalMs).toBe(60_000);
    wall = 5_000;
    await failing.tick();
    expect(failing.lastRunAt()).toBe(5_000);
    const throwing = createTicker({ deps: { ...deps(), store: { list: () => { throw new Error('x'); } } as unknown as Store }, wallNow: () => wall, onError: () => {} });
    wall = 9_000;
    await throwing.tick();
    expect(throwing.lastRunAt()).toBe(9_000);
  });

  it('shows the age of the last tick, and is fine until STALE_TICKS intervals pass without one', async () => {
    let now = T;
    const status = { lastRunAt: () => T - 30_000 as number | null, intervalMs: 60_000 };
    const w = await boot({ now: () => now, health: { ticker: status } });
    let r = await w.get();
    expect(r.statusCode).toBe(200);
    expect(r.json().ticker).toEqual({ on: true, lastRunAgeSeconds: 30 });
    now = T - 30_000 + STALE_TICKS * 60_000; // exactly at the limit: still fine
    expect((await w.get()).statusCode).toBe(200);
    now += 1_000;
    r = await w.get();
    expect(r.statusCode).toBe(503);
    expect(r.json()).toMatchObject({ ok: false, status: 'degraded', store: { ok: true }, ticker: { on: true } });
    await w.app.close();
  });

  it('a ticker that has never finished a tick is given STALE_TICKS intervals from start-up, then it is degraded', async () => {
    let now = T;
    const w = await boot({ now: () => now, health: { ticker: { lastRunAt: () => null, intervalMs: 60_000 } } });
    const r = await w.get();
    expect(r.statusCode).toBe(200);
    expect(r.json().ticker).toEqual({ on: true, lastRunAgeSeconds: null });
    now = T + STALE_TICKS * 60_000 + 1;
    expect((await w.get()).statusCode).toBe(503);
    await w.app.close();
  });

  it('buildHealth is pure: the same inputs, the same answer', async () => {
    const { buildHealth, STALE_TICKS: limit } = await health();
    expect(limit).toBe(STALE_TICKS);
    const i = {
      now: T, startedAt: T - 5_000, version: 'v', storeOk: true, clock: 'virtual' as const, ticker: null, whatsapp: false, imessage: false, llm: false, stripe: false, truelayer: false, mono: false,
    };
    expect(buildHealth(i)).toEqual(buildHealth(i));
    expect(buildHealth({ ...i, startedAt: T + 10_000 }).uptimeSeconds).toBe(0); // a clock that went back is never a negative uptime
  });
});

describe('the version', () => {
  it('is the git commit when the host sets one (a hex hash, twelve characters), else the package version', async () => {
    const { versionFrom } = await health();
    expect(versionFrom({ GIT_SHA: 'A1B2C3D4E5F60718293A4B5C6D7E8F9012345678' }, '0.1.0')).toBe('a1b2c3d4e5f6');
    expect(versionFrom({ SOURCE_VERSION: 'abcdef1' }, '0.1.0')).toBe('abcdef1');
    expect(versionFrom({}, '0.1.0')).toBe('0.1.0');
  });
  it('never echoes anything else that is in those variables', async () => {
    const { versionFrom } = await health();
    expect(versionFrom({ GIT_SHA: 'sk_test_notahash_secret' }, '0.1.0')).toBe('0.1.0');
    expect(versionFrom({ GIT_SHA: '../../etc/passwd' }, '0.1.0')).toBe('0.1.0');
    expect(versionFrom({}, 'x'.repeat(80))).toBe('unknown');
    expect(versionFrom({}, '')).toBe('unknown');
  });
});

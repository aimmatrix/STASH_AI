// Security run S5.4: watching for trouble. In-memory counters, one operator line per threshold (fixed words, no value), and plain counts
// on /api/health, all only with SECURITY_WATCH_ENABLED=1.
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { createProviders } from '../src/bank';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { createWaitlist } from '../src/server/waitlist';
import { SPLIT_PAGE_PER_IP } from '../src/server/splitRoutes';
import { VERIFY_PAGE_PER_IP } from '../src/server/verifyRoutes';
import {
  createSecurityCounters, DEAD_TOKEN_ALERT_PER_ADDRESS, DORMANT_FAIL_ALERT_DEFAULT, dormantFailAlert, noteDormantVerifyFailure,
  PASSKEY_ALERT_PER_HOUR_DEFAULT, passkeyAlertPerHour, securityCounters, useSecurityCounters, WATCH_LINES, WEBHOOK_SIG_ALERT_PER_HOUR,
} from '../src/server/securityCounters';
import type { Deps } from '../src/types';
import { onboardUser } from '../src/brain/onboard';
import { createVerifyLink } from '../src/lock/verifyLink';

const ON = { SECURITY_WATCH_ENABLED: '1' };
const HOUR = 60 * 60 * 1000;

afterEach(() => { useSecurityCounters(createSecurityCounters({ env: {} })); });

function counters(env: Record<string, string> = ON) {
  let t = 1_800_000_000_000;
  const lines: string[] = [];
  const c = createSecurityCounters({ env, now: () => t, log: (l) => { lines.push(l); } });
  return { c, lines, advance: (ms: number) => { t += ms; } };
}

describe('S5.4 counters', () => {
  it('off unless SECURITY_WATCH_ENABLED is exactly 1: nothing counted, no line', () => {
    for (const v of [undefined, '0', 'true', ' 1', '']) {
      const w = counters(v === undefined ? {} : { SECURITY_WATCH_ENABLED: v });
      for (let i = 0; i < 100; i++) { w.c.passkeyFailed(); w.c.deadToken('1.2.3.4'); w.c.webhookSignatureFailed(); w.c.dormantVerifyFailed('u1'); }
      expect(w.lines).toEqual([]);
      expect(Object.values(w.c.counts()).every((n) => n === 0)).toBe(true);
    }
  });

  it('failed Face ID checks across everyone: one line once past PASSKEY_ALERT_PER_HOUR, then quiet for the hour', () => {
    const w = counters();
    for (let i = 0; i < PASSKEY_ALERT_PER_HOUR_DEFAULT; i++) w.c.passkeyFailed();
    expect(w.lines).toEqual([]);
    for (let i = 0; i < 50; i++) w.c.passkeyFailed();
    expect(w.lines).toEqual([WATCH_LINES.passkey(PASSKEY_ALERT_PER_HOUR_DEFAULT)]);
    expect(w.c.counts().failedFaceIdChecksThisHour).toBe(PASSKEY_ALERT_PER_HOUR_DEFAULT + 50);
    w.advance(HOUR);
    expect(w.c.counts().failedFaceIdChecksThisHour).toBe(0);
    for (let i = 0; i <= PASSKEY_ALERT_PER_HOUR_DEFAULT; i++) w.c.passkeyFailed();
    expect(w.lines).toHaveLength(2);
  });

  it('dead links from one address: one line past the limiter threshold; many addresses under it say nothing; no address in the line', () => {
    const w = counters();
    for (let a = 0; a < 200; a++) for (let i = 0; i < DEAD_TOKEN_ALERT_PER_ADDRESS; i++) w.c.deadToken(`10.0.0.${a}`);
    expect(w.lines).toEqual([]);
    w.c.deadToken('10.0.0.7');
    expect(w.lines).toEqual([WATCH_LINES.deadToken(DEAD_TOKEN_ALERT_PER_ADDRESS)]);
    expect(w.lines[0]).not.toMatch(/10\.0\.0/);
  });

  it('the dead-link threshold is the page limiters\' own', () => {
    expect(DEAD_TOKEN_ALERT_PER_ADDRESS).toBe(SPLIT_PAGE_PER_IP.limit);
    expect(DEAD_TOKEN_ALERT_PER_ADDRESS).toBe(VERIFY_PAGE_PER_IP.limit);
  });

  it('webhook signature failures: one line past WEBHOOK_SIG_ALERT_PER_HOUR', () => {
    const w = counters();
    for (let i = 0; i < WEBHOOK_SIG_ALERT_PER_HOUR + 10; i++) w.c.webhookSignatureFailed();
    expect(w.lines).toEqual([WATCH_LINES.webhook(WEBHOOK_SIG_ALERT_PER_HOUR)]);
  });

  it('a dormant number: one line the moment it passes DORMANT_FAIL_ALERT, once per number, no key in it', () => {
    const w = counters();
    for (let i = 0; i < DORMANT_FAIL_ALERT_DEFAULT; i++) w.c.dormantVerifyFailed('u_secret_key_1');
    expect(w.lines).toEqual([]);
    w.c.dormantVerifyFailed('u_secret_key_1');
    w.c.dormantVerifyFailed('u_secret_key_1');
    expect(w.lines).toEqual([WATCH_LINES.dormant(DORMANT_FAIL_ALERT_DEFAULT)]);
    for (let i = 0; i <= DORMANT_FAIL_ALERT_DEFAULT; i++) w.c.dormantVerifyFailed('u_secret_key_2');
    expect(w.lines).toHaveLength(2);
    expect(w.lines.join(' ')).not.toContain('u_secret');
  });

  it('noteDormantVerifyFailure reaches the counters the server installed', () => {
    const w = counters();
    useSecurityCounters(w.c);
    for (let i = 0; i <= DORMANT_FAIL_ALERT_DEFAULT; i++) noteDormantVerifyFailure('k');
    expect(w.lines).toEqual([WATCH_LINES.dormant(DORMANT_FAIL_ALERT_DEFAULT)]);
    expect(securityCounters()).toBe(w.c);
  });

  it('thresholds from the environment: whole numbers only, anything else keeps the default', () => {
    expect(passkeyAlertPerHour({ PASSKEY_ALERT_PER_HOUR: '3' })).toBe(3);
    for (const bad of ['0', '-1', 'abc', '2.5', '', ' ', '9999999']) expect(passkeyAlertPerHour({ PASSKEY_ALERT_PER_HOUR: bad })).toBe(PASSKEY_ALERT_PER_HOUR_DEFAULT);
    expect(dormantFailAlert({ DORMANT_FAIL_ALERT: '2' })).toBe(2);
    expect(dormantFailAlert({ DORMANT_FAIL_ALERT: 'x' })).toBe(DORMANT_FAIL_ALERT_DEFAULT);
    const w = counters({ ...ON, PASSKEY_ALERT_PER_HOUR: '3' });
    for (let i = 0; i < 4; i++) w.c.passkeyFailed();
    expect(w.lines).toEqual([WATCH_LINES.passkey(3)]);
  });
});

describe('S5.4 through the server', () => {
  const HEALTH_SECRET = 'health-secret-0123456789';
  const BASE = 'https://stash.test';
  const STRIPE = { STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test_secret' };

  async function boot(env: Record<string, string>) {
    const store = createStore();
    const clock = createClock('2026-11-16T10:00:00Z');
    const logs: string[] = [];
    let wall = 1_800_000_000_000;
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: BASE };
    const app = await buildServer({
      // D2 (SRV-9): the counts are on the detailed health view, which needs HEALTH_SECRET.
      store, clock, env: { ...env, HEALTH_SECRET }, webDir: join(__dirname, '..', 'web'), waitlist: createWaitlist(), now: () => wall, log: (l) => { logs.push(l); },
      handlers: {} as AppHandlers,
      register: (a) => registerLinkRoutes(a, { deps, providers: createProviders(env, globalThis.fetch, () => clock.now()), env, baseUrl: BASE, now: () => wall }),
    });
    return { app, logs, deps, store, env, advance: (ms: number) => { wall += ms; } };
  }

  it('switch off: /api/health is exactly as before (no security block) and bad webhooks write no watch line', async () => {
    const w = await boot({ ...STRIPE });
    for (let i = 0; i < WEBHOOK_SIG_ALERT_PER_HOUR + 5; i++) {
      await w.app.inject({ method: 'POST', url: '/webhooks/stripe', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=bad' }, payload: '{}' });
    }
    const h = (await w.app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } })).json() as Record<string, unknown>;
    expect('security' in h).toBe(false);
    expect(w.logs.filter((l) => l.startsWith('security:'))).toEqual([]);
    await w.app.close();
  });

  it('bad Stripe signatures, dead verify and split links: counted, one line each, health has plain counts only', async () => {
    const w = await boot({ ...ON, ...STRIPE, PASSKEY_ENABLED: '1', SPLIT_ENABLED: '1', PUBLIC_BASE_URL: BASE });
    for (let i = 0; i < WEBHOOK_SIG_ALERT_PER_HOUR + 5; i++) {
      const r = await w.app.inject({ method: 'POST', url: '/webhooks/stripe', headers: { 'content-type': 'application/json', 'stripe-signature': 't=1,v1=bad' }, payload: '{}' });
      expect(r.statusCode).toBe(400);
    }
    // Dead links from one address, across the hour (the per-minute limiter lets 30 a minute through).
    for (let i = 0; i < 20; i++) expect((await w.app.inject({ method: 'GET', url: `/verify/guess${i}` })).statusCode).toBe(404);
    w.advance(2 * 60 * 1000);
    for (let i = 0; i < 11; i++) expect((await w.app.inject({ method: 'GET', url: `/s/AAAAAAAAAAAAAAAAAAAA${String(i).padStart(2, '0')}` })).statusCode).toBe(404);
    const watch = w.logs.filter((l) => l.startsWith('security:'));
    expect(watch).toEqual([WATCH_LINES.webhook(WEBHOOK_SIG_ALERT_PER_HOUR), WATCH_LINES.deadToken(DEAD_TOKEN_ALERT_PER_ADDRESS)]);
    const r = await w.app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } });
    const body = r.json() as { security: Record<string, unknown> };
    expect(body.security).toEqual({
      failedFaceIdChecksThisHour: 0, deadLinkHitsThisHour: 31, badWebhookSignaturesThisHour: WEBHOOK_SIG_ALERT_PER_HOUR + 5,
      dormantVerifyFailuresThisHour: 0, scamShapedMessagesThisHour: 0, scamPaymentsRefusedThisHour: 0, secondAppFirstTextsThisHour: 0,
      alertsSinceStart: 2,
    });
    expect(Object.values(body.security).every((v) => typeof v === 'number')).toBe(true);
    // Nothing about anyone: no address, no token guess.
    expect(r.body).not.toMatch(/127\.0\.0\.1|guess|AAAAAAAA/);
    await w.app.close();
  });

  it('a dormant number\'s failed verify is counted under a hash, never the phone or the id, and one line past DORMANT_FAIL_ALERT', async () => {
    const w = await boot({ ...ON, PASSKEY_ENABLED: '1', PASSKEY_ALLOW_TEMP_DOMAIN: '1', DORMANT_GUARD: '1', DORMANT_FAIL_ALERT: '2', PUBLIC_BASE_URL: BASE });
    const { userId } = await onboardUser(w.deps, { name: 'Dee', phone: '+447700900321', personaId: 'bank', consent: true, email: 'dee@example.net' });
    const fail = async (action: 'dormant' | 'enrol') => {
      const state = w.store.require(userId);
      const url = createVerifyLink(w.deps, state, action, undefined, w.env);
      w.store.put(state);
      const token = url!.slice(`${BASE}/verify/`.length);
      const r = await w.app.inject({ method: 'POST', url: `/verify/${token}/result`, headers: { 'content-type': 'application/json', origin: BASE }, payload: '{}' });
      expect(r.statusCode).toBe(400);
    };
    await fail('enrol'); // not a dormant check: Face ID count only
    for (let i = 0; i < 3; i++) await fail('dormant');
    const h = (await w.app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } })).json() as { security: Record<string, number> };
    expect(h.security.dormantVerifyFailuresThisHour).toBe(3);
    expect(h.security.failedFaceIdChecksThisHour).toBe(4);
    const watch = w.logs.filter((l) => l.startsWith('security:'));
    expect(watch).toEqual([WATCH_LINES.dormant(2)]);
    expect(w.logs.join('\n')).not.toContain(userId);
    expect(w.logs.join('\n')).not.toContain('+447700900321');
    await w.app.close();
  });

  it('Twilio and LoopMessage signature failures count only when the provider is set up', async () => {
    const env = {
      ...ON, TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'tok', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', PUBLIC_BASE_URL: BASE,
      LOOPMESSAGE_API_KEY: 'k', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-secret',
    };
    const w = await boot(env);
    await w.app.inject({ method: 'POST', url: '/webhooks/twilio', headers: { 'x-twilio-signature': 'bad' }, payload: { From: 'whatsapp:+447700900123', Body: 'hi' } });
    await w.app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: 'wrong' }, payload: {} });
    const h = (await w.app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } })).json() as { security: { badWebhookSignaturesThisHour: number } };
    expect(h.security.badWebhookSignaturesThisHour).toBe(2);
    await w.app.close();
    const bare = await boot({ ...ON });
    await bare.app.inject({ method: 'POST', url: '/webhooks/twilio', headers: { 'x-twilio-signature': 'bad' }, payload: {} });
    await bare.app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: 'wrong' }, payload: {} });
    const h2 = (await bare.app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } })).json() as { security: { badWebhookSignaturesThisHour: number } };
    expect(h2.security.badWebhookSignaturesThisHour).toBe(0);
    await bare.app.close();
  });
});

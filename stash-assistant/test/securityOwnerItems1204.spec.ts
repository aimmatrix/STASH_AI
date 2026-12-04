// Security review, 4 Dec 2026, the owner's items. Synthetic people only; nothing reaches the network.
//  1. ALERT_TEXT_TO: an alert reaches the owner's phone. A change of health and a `security:` line are texted; the daily summary is not;
//     at most ALERT_TEXTS_PER_HOUR an hour; a failed text is one log line with no number in it.
//  2. A `security:` line from the real server (SECURITY_WATCH_ENABLED=1) reaches the alerts as well as the log.
//  (3. The checkout carries no sign-up email: test/linkRoutes.spec.ts "with Stripe".)
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { ALERT_MIN_GAP_MS, ALERT_TEXTS_PER_HOUR, alertTextTo, createAlerts } from '../src/server/alerts';
import { WATCH_LINES, WEBHOOK_SIG_ALERT_PER_HOUR } from '../src/server/securityCounters';

const OWNER = '+447700900999';

function hook(status = 200) {
  const posts: string[] = [];
  const fn = (async (_url: unknown, init?: RequestInit) => {
    posts.push((JSON.parse(String(init?.body)) as { text: string }).text);
    return new Response('ok', { status });
  }) as typeof fetch;
  return { fn, posts };
}

describe('ALERT_TEXT_TO: an alert reaches a phone', () => {
  it('is a number with its country code, or nothing', () => {
    expect(alertTextTo({ ALERT_TEXT_TO: ` ${OWNER} ` })).toBe(OWNER);
    expect(alertTextTo({ ALERT_TEXT_TO: '07700900999' })).toBeNull();
    expect(alertTextTo({ ALERT_TEXT_TO: 'me@example.com' })).toBeNull();
    expect(alertTextTo({})).toBeNull();
  });

  it('texts a change of health and a security line, with no webhook at all; never the daily summary', async () => {
    let t = 0;
    const texts: string[] = [];
    const lines: string[] = [];
    const a = createAlerts({ text: async (l) => { texts.push(l); return null; }, label: 'Stash Assistant (abc)', now: () => t, log: (l) => lines.push(l) });
    a.health(false, ['the scheduler has not ticked for 5 minutes']);
    await a.idle();
    a.note('daily summary (since start): turns 3');
    await a.idle();
    a.security(WATCH_LINES.webhook(WEBHOOK_SIG_ALERT_PER_HOUR));
    await a.idle();
    t += ALERT_MIN_GAP_MS;
    a.health(true, []);
    await a.idle();
    expect(texts).toEqual([
      'Stash Assistant (abc) is degraded: the scheduler has not ticked for 5 minutes.',
      `Stash Assistant (abc): ${WATCH_LINES.webhook(WEBHOOK_SIG_ALERT_PER_HOUR)}`,
      'Stash Assistant (abc) is healthy again.',
    ]);
    expect(lines).toEqual([]);
  });

  it('with a webhook too: every line goes to the webhook, the summary only there', async () => {
    const h = hook();
    const texts: string[] = [];
    const a = createAlerts({ url: 'https://hooks.example/x', text: async (l) => { texts.push(l); return null; }, label: 'S', fetchImpl: h.fn, now: () => 0 });
    a.security('security: one');
    await a.idle();
    a.note('daily summary: turns 3');
    await a.idle();
    expect(h.posts).toEqual(['S: security: one', 'S: daily summary: turns 3']);
    expect(texts).toEqual(['S: security: one']);
  });

  it(`sends at most ${ALERT_TEXTS_PER_HOUR} texts in an hour, then starts again`, async () => {
    let t = 0;
    const texts: string[] = [];
    const a = createAlerts({ text: async (l) => { texts.push(l); return null; }, label: 'S', now: () => t });
    for (let i = 0; i < ALERT_TEXTS_PER_HOUR + 20; i += 1) { a.security(`security: ${i}`); await a.idle(); t += 60_000; }
    expect(texts).toHaveLength(ALERT_TEXTS_PER_HOUR);
    t += 60 * 60_000;
    a.security('security: later');
    await a.idle();
    expect(texts).toHaveLength(ALERT_TEXTS_PER_HOUR + 1);
  });

  it('a text that fails is one log line with no number in it, and a broken webhook does not stop the text', async () => {
    const lines: string[] = [];
    const refused = createAlerts({ text: async () => `LoopMessage 120 ${OWNER}`, label: 'S', now: () => 0, log: (l) => lines.push(l) });
    refused.security('security: one');
    await refused.idle();
    const thrown = createAlerts({ text: async () => { throw new TypeError(`fetch failed for ${OWNER}`); }, label: 'S', now: () => 0, log: (l) => lines.push(l) });
    thrown.security('security: one');
    await thrown.idle();
    expect(lines).toEqual(['alert text was not sent (LoopMessage 120)', 'alert text failed (TypeError)']);
    const texts: string[] = [];
    const down = createAlerts({
      url: 'https://hooks.example/x', text: async (l) => { texts.push(l); return null; }, label: 'S', now: () => 0,
      fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as typeof fetch,
    });
    down.health(false, ['x']);
    await down.idle();
    expect(texts).toEqual(['S is degraded: x.']);
  });
});

describe('a security line from the server reaches the alerts', () => {
  it(`more than ${WEBHOOK_SIG_ALERT_PER_HOUR} webhook requests with a bad signature: one line, to the log and to onSecurityLine`, async () => {
    const logged: string[] = [];
    const heard: string[] = [];
    const app = await buildServer({
      store: createStore(), clock: createClock('2026-12-04T10:00:00Z'), webDir: join(__dirname, '..', 'web'),
      env: { PUBLIC_BASE_URL: 'https://stash.test', SECURITY_WATCH_ENABLED: '1', LOOPMESSAGE_API_KEY: 'k', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-secret' },
      now: () => 1_000_000, log: (l) => logged.push(l), onSecurityLine: (l) => heard.push(l),
      handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
    });
    for (let i = 0; i < WEBHOOK_SIG_ALERT_PER_HOUR + 5; i += 1) {
      await app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: 'wrong' }, payload: {}, remoteAddress: `198.51.100.${i + 1}` });
    }
    const line = WATCH_LINES.webhook(WEBHOOK_SIG_ALERT_PER_HOUR);
    expect(heard).toEqual([line]);
    expect(logged.filter((l) => l === line)).toHaveLength(1);
    await app.close();
  });

  it('a sink that throws never breaks the request', async () => {
    const app = await buildServer({
      store: createStore(), clock: createClock('2026-12-04T10:00:00Z'), webDir: join(__dirname, '..', 'web'),
      env: { PUBLIC_BASE_URL: 'https://stash.test', SECURITY_WATCH_ENABLED: '1', LOOPMESSAGE_API_KEY: 'k', LOOPMESSAGE_WEBHOOK_SECRET: 'loop-secret' },
      now: () => 1_000_000, onSecurityLine: () => { throw new Error('sink down'); },
      handlers: { onboard: async () => ({ userId: 'nobody' }), inbound: async () => {} } as unknown as AppHandlers,
    });
    const codes = new Set<number>();
    for (let i = 0; i < WEBHOOK_SIG_ALERT_PER_HOUR + 5; i += 1) {
      codes.add((await app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: 'wrong' }, payload: {}, remoteAddress: `198.51.100.${i + 1}` })).statusCode);
    }
    expect([...codes].every((c) => c < 500)).toBe(true);
    await app.close();
  });
});

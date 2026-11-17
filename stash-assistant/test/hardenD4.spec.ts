// Hardening D4 (OPS-3), narrowed after the PR #333 review: a reply that provably never reached the provider (DNS, refused, no route) is
// tried twice more; a 5xx, a reset, a timeout or a 4xx is never retried (it may have gone, or it certainly did not and never will); every
// send that still fails is counted.
import { beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { recordInbound } from '../src/transport/outbox';
import { createSender } from '../src/transport';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';

const ALLOWED = '+447700900123';
const ENV = { LOOPMESSAGE_API_KEY: 'loop-key', ALLOWED_IMESSAGE_NUMBERS: ALLOWED, TWILIO_ACCOUNT_SID: 'ACx', TWILIO_AUTH_TOKEN: 'tok', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: ALLOWED };

type Answer = number | 'throw' | 'reset' | 'hang';

function setup(channel: 'imessage' | 'whatsapp', answers: Answer[]) {
  const store = createStore();
  const clock = createClock('2026-11-17T10:00:00.000Z');
  const s = newUserState({
    userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  s.flags.channel = channel;
  s.flags.sendToIMessage = true;
  s.flags.sendToWhatsApp = true;
  store.put(s);
  recordInbound(store, clock, 'u1', 'hi', channel); // texted first, just now: replies go straight out
  let calls = 0;
  const fetchImpl = (async () => {
    const a = answers[Math.min(calls, answers.length - 1)];
    calls += 1;
    if (a === 'throw') throw new TypeError('fetch failed', { cause: Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }) });
    if (a === 'reset') throw new TypeError('fetch failed', { cause: Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }) });
    if (a === 'hang') return new Promise<Response>(() => {});
    const body = channel === 'imessage' ? { message_id: `LM${calls}`, success: a < 400 } : { sid: `SM${calls}` };
    return new Response(JSON.stringify(body), { status: a, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  const logs: string[] = [];
  const send = createSender({ store, clock, env: ENV, fetchImpl, retryDelaysMs: [0, 0], log: (l) => logs.push(l) });
  return { store, send, calls: () => calls, logs };
}

beforeEach(() => { resetOpsCounts(); });

describe('D4 (OPS-3): sends that were not accepted are tried again', () => {
  for (const channel of ['imessage', 'whatsapp'] as const) {
    it(`${channel}: never reached (connection refused) then a 200 is one message, delivered, after two calls`, async () => {
      const t = setup(channel, ['throw', 200]);
      const m = await t.send('u1', 'reply', '£20 left today.');
      expect(t.calls()).toBe(2);
      expect(m.delivery).toMatchObject({ channel, ok: true });
      expect(t.store.require('u1').outbox.filter((o) => o.text === '£20 left today.')).toHaveLength(1);
      expect(opsCounts()).toMatchObject({ sends: 1, sendRetries: 1, sendFailures: 0 });
    });

    it(`${channel}: three refused connections give up after the third call and count one failure`, async () => {
      const t = setup(channel, ['throw', 'throw', 'throw', 200]);
      const m = await t.send('u1', 'reply', '£20 left today.');
      expect(t.calls()).toBe(3);
      expect(m.delivery).toMatchObject({ channel, ok: false });
      expect(opsCounts()).toMatchObject({ sends: 1, sendRetries: 2, sendFailures: 1 });
    });

    it(`${channel}: a 503 is never retried (the provider may have created the message; PR #333 review)`, async () => {
      const t = setup(channel, [503, 200]);
      const m = await t.send('u1', 'reply', '£20 left today.');
      expect(t.calls()).toBe(1);
      expect(m.delivery).toMatchObject({ channel, ok: false });
      expect(opsCounts()).toMatchObject({ sends: 1, sendRetries: 0, sendFailures: 1 });
    });

    it(`${channel}: a reset mid-request is never retried (it may have gone)`, async () => {
      const t = setup(channel, ['reset', 200]);
      expect((await t.send('u1', 'reply', 'ok')).delivery).toMatchObject({ ok: false });
      expect(t.calls()).toBe(1);
    });
  }

  it('no connection at all is retried too', async () => {
    const t = setup('imessage', ['throw', 200]);
    expect((await t.send('u1', 'reply', 'ok')).delivery).toMatchObject({ ok: true });
    expect(t.calls()).toBe(2);
  });

  it('a 4xx is never retried (it certainly did not go, and will not)', async () => {
    const t = setup('whatsapp', [400, 200]);
    expect((await t.send('u1', 'reply', 'ok')).delivery).toMatchObject({ ok: false, status: 'refused' });
    expect(t.calls()).toBe(1);
    expect(opsCounts()).toMatchObject({ sends: 1, sendRetries: 0, sendFailures: 1 });
  });

  it('a timeout is never retried (it may have gone; a second text is worse than a lost one)', async () => {
    const { SEND_TIMEOUT_MS } = await import('../src/transport/timeout');
    expect(SEND_TIMEOUT_MS).toBe(10_000);
    const t = setup('imessage', ['hang', 200]);
    const { vi } = await import('vitest');
    vi.useFakeTimers();
    try {
      const pending = t.send('u1', 'reply', 'ok');
      await vi.advanceTimersByTimeAsync(SEND_TIMEOUT_MS + 10);
      const m = await pending;
      expect(m.delivery).toMatchObject({ ok: false });
      expect(t.calls()).toBe(1);
      expect(opsCounts()).toMatchObject({ sendRetries: 0, sendFailures: 1 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('is not tried again for someone who texted STOP while the first try was failing', async () => {
    const t = setup('imessage', ['throw', 200]);
    const s = t.store.require('u1');
    const first = t.send('u1', 'reply', 'ok');
    s.profile.stopped = true;
    t.store.put(s);
    await first;
    expect(t.calls()).toBe(1);
  });
});

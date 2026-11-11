import { describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { createSender, whatsappStatus } from '../src/transport';
import { simulatorTransport } from '../src/transport/simulator';
import type { Store, UserState } from '../src/types';

const ALLOWED = '+447700900123';
const STRANGER = '+447700900999';
const env = {
  TWILIO_ACCOUNT_SID: 'ACtest',
  TWILIO_AUTH_TOKEN: 'secret-token',
  TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  ALLOWED_WHATSAPP_NUMBERS: ALLOWED,
};

// These tests are about delivery, so the person has already texted Stash (a number is only sent to once it has: task 3.2, test/identity.spec.ts).
function setup(phone: string, opts: { sendToWhatsApp: boolean; env?: Record<string, string | undefined>; respond?: () => Response }) {
  const store: Store = createStore();
  const clock = createClock('2026-11-09T10:00:00.000Z');
  const state = newUserState({
    userId: 'u1', name: 'Sam', phone, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  state.flags.sendToWhatsApp = opts.sendToWhatsApp;
  state.flags.lastInboundAt = '2026-11-09T09:00:00.000Z';
  store.put(state);
  const calls: { url: string; body: URLSearchParams }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: new URLSearchParams(init.body as string) });
    return opts.respond ? opts.respond() : new Response(JSON.stringify({ sid: 'SM42' }), { status: 201 });
  }) as unknown as typeof fetch;
  const logs: string[] = [];
  const send = createSender({ store, clock, env: opts.env ?? env, fetchImpl, log: (l) => logs.push(l) });
  return { store, clock, send, calls, logs };
}

describe('createSender', () => {
  it('sends to an allow-listed number when enabled and configured, and records both', async () => {
    const t = setup('07700 900123', { sendToWhatsApp: true });
    const m = await t.send('u1', 'reply', 'You have £40 today');
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].body.get('To')).toBe(`whatsapp:${ALLOWED}`);
    expect(t.calls[0].body.get('Body')).toBe('You have £40 today');
    expect(m.delivery).toEqual({ channel: 'whatsapp', ok: true, providerId: 'SM42' });
    const stored = t.store.require('u1').outbox;
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ kind: 'reply', text: 'You have £40 today', at: '2026-11-09T10:00:00.000Z' });
    expect(stored[0].delivery).toEqual({ channel: 'whatsapp', ok: true, providerId: 'SM42' });
  });

  it('never texts a number outside the allow-list, but still records it', async () => {
    const t = setup(STRANGER, { sendToWhatsApp: true });
    const m = await t.send('u1', 'welcome', 'Hello');
    expect(t.calls).toHaveLength(0);
    expect(m.delivery).toEqual({ channel: 'simulator', ok: true });
    expect(t.store.require('u1').outbox).toHaveLength(1);
    expect(t.logs.join('\n')).toContain('not in allow-list');
  });

  it('suppresses everything when the allow-list is empty', async () => {
    const t = setup(ALLOWED, { sendToWhatsApp: true, env: { ...env, ALLOWED_WHATSAPP_NUMBERS: '' } });
    await t.send('u1', 'reply', 'x');
    expect(t.calls).toHaveLength(0);
  });

  it('stays on the simulator when the toggle is off', async () => {
    const t = setup(ALLOWED, { sendToWhatsApp: false });
    const m = await t.send('u1', 'reply', 'x');
    expect(t.calls).toHaveLength(0);
    expect(m.delivery).toEqual({ channel: 'simulator', ok: true });
    expect(t.store.require('u1').outbox[0].delivery).toEqual({ channel: 'simulator', ok: true });
  });

  it('stays on the simulator when Twilio is not configured', async () => {
    const t = setup(ALLOWED, { sendToWhatsApp: true, env: { ALLOWED_WHATSAPP_NUMBERS: ALLOWED } });
    const m = await t.send('u1', 'reply', 'x');
    expect(t.calls).toHaveLength(0);
    expect(m.delivery?.channel).toBe('simulator');
  });

  it('records a failed WhatsApp send without hiding the message or leaking the token', async () => {
    const t = setup(ALLOWED, {
      sendToWhatsApp: true,
      respond: () => new Response(JSON.stringify({ code: 63016, message: 'Window closed, secret-token' }), { status: 400 }),
    });
    const m = await t.send('u1', 'reply', 'x');
    expect(m.delivery?.channel).toBe('whatsapp');
    expect(m.delivery?.ok).toBe(false);
    expect(m.delivery?.error).toContain('63016');
    expect(JSON.stringify(t.store.require('u1').outbox)).not.toContain('secret-token');
    expect(t.logs.join('\n')).not.toContain('secret-token');
    expect(t.store.require('u1').outbox).toHaveLength(1);
  });

  it('emits the message to listeners (so SSE sees it)', async () => {
    const t = setup(ALLOWED, { sendToWhatsApp: false });
    const seen: string[] = [];
    t.store.onChange((e) => { if (e.type === 'message') seen.push(e.message.text); });
    await t.send('u1', 'reply', 'hello there');
    expect(seen).toEqual(['hello there']);
  });
});

describe('whatsappStatus', () => {
  const base = (): UserState => newUserState({
    userId: 'u1', name: 'Sam', phone: '07700 900123', personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  const now = new Date('2026-11-09T12:00:00.000Z');

  it('reports configured, allowed and enabled', () => {
    const s = base();
    s.flags.sendToWhatsApp = true;
    expect(whatsappStatus(s, env, now)).toMatchObject({ configured: true, allowed: true, enabled: true, sessionOpen: false });
    s.profile.phone = STRANGER;
    s.flags.sendToWhatsApp = false;
    expect(whatsappStatus(s, {}, now)).toMatchObject({ configured: false, allowed: false, enabled: false });
  });

  it('has the session open within 24h of the last inbound and closed after', () => {
    const s = base();
    s.flags.lastInboundAt = '2026-11-08T12:00:01.000Z'; // 23h59m59s ago
    expect(whatsappStatus(s, env, now).sessionOpen).toBe(true);
    // Exactly 24h: CLOSED (task 8.1). WhatsApp's window is 24 hours from their last message; at the boundary Stash is not sure it is still
    // open, and the safe direction is closed (transport/templates.ts windowOpen). The sender uses the same rule.
    s.flags.lastInboundAt = '2026-11-08T12:00:00.000Z'; // exactly 24h
    expect(whatsappStatus(s, env, now).sessionOpen).toBe(false);
    s.flags.lastInboundAt = '2026-11-08T11:59:59.000Z'; // just over
    const closed = whatsappStatus(s, env, now);
    expect(closed.sessionOpen).toBe(false);
    expect(closed.lastInboundAt).toBe('2026-11-08T11:59:59.000Z');
  });

  it('is closed when they have never texted', () => {
    expect(whatsappStatus(base(), env, now)).toMatchObject({ sessionOpen: false, lastInboundAt: undefined });
  });
});

describe('simulator transport', () => {
  it('always reports success', async () => {
    const s = newUserState({
      userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London',
      dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
    }, []);
    expect(await simulatorTransport.send({} as never, s.profile)).toEqual({ channel: 'simulator', ok: true });
  });
});

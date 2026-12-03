// WhatsApp like iMessage (owner, 3 Dec 2026): LoopMessage reports an iMessage it could not deliver (message_failed), and the person's
// next text then sends the lost reply again. Twilio said nothing after taking a message, so a WhatsApp reply that never arrived was kept
// as delivered. Now every WhatsApp send carries a StatusCallback, and a 'failed' / 'undelivered' report marks the message the same way.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { lostReplies } from '../src/server/inbound';
import { createStore, newUserState } from '../src/store/store';
import { TWILIO_STATUS_PATH, computeSignature, sendWhatsApp, sendWhatsAppTemplate, twilioConfig, twilioFailedStatus } from '../src/transport/twilio';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { ADMIN_ENV, asAdmin } from './support/admin';
import type { UserView } from '../src/types';

const ALLOWED = '+447700900123';
const BASE = 'https://stash.example.test';
const TOKEN = 'twilio-test-token';
const TWILIO = { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886' };
const ENV = { ...ADMIN_ENV, ...TWILIO, ALLOWED_WHATSAPP_NUMBERS: ALLOWED, PUBLIC_BASE_URL: BASE };
const NOW = '2026-12-03T18:00:00.000Z';

const webDir = mkdtempSync(join(tmpdir(), 'stash-web-wa-status-'));
writeFileSync(join(webDir, 'onboard.html'), '<h1>onboard</h1>');
afterAll(() => rmSync(webDir, { recursive: true, force: true }));
beforeEach(() => resetOpsCounts());

describe('every WhatsApp send asks Twilio to report what became of it', () => {
  it('the report address is this server\'s own, and only over https', () => {
    expect(twilioConfig({ ...TWILIO, PUBLIC_BASE_URL: `${BASE}/` })?.statusCallback).toBe(`${BASE}${TWILIO_STATUS_PATH}`);
    expect(twilioConfig({ ...TWILIO, PUBLIC_BASE_URL: 'http://localhost:4400' })?.statusCallback).toBeUndefined();
    expect(twilioConfig(TWILIO)?.statusCallback).toBeUndefined();
  });

  it('a text and a template both carry StatusCallback; with no address, neither does', async () => {
    const bodies: URLSearchParams[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      bodies.push(new URLSearchParams(init.body as string));
      return new Response(JSON.stringify({ sid: 'SM1' }), { status: 201, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
    const cfg = twilioConfig({ ...TWILIO, PUBLIC_BASE_URL: BASE })!;
    await sendWhatsApp(cfg, ALLOWED, 'hi', fetchImpl);
    await sendWhatsAppTemplate(cfg, ALLOWED, `HX${'a'.repeat(32)}`, ['£5'], fetchImpl);
    await sendWhatsApp(twilioConfig(TWILIO)!, ALLOWED, 'hi', fetchImpl);
    expect(bodies.map((b) => b.get('StatusCallback'))).toEqual([`${BASE}${TWILIO_STATUS_PATH}`, `${BASE}${TWILIO_STATUS_PATH}`, null]);
  });

  it('only failed and undelivered are failures', () => {
    expect(twilioFailedStatus({ MessageSid: 'SM1', MessageStatus: 'undelivered', ErrorCode: '63051' })).toEqual({ sid: 'SM1', code: '63051' });
    expect(twilioFailedStatus({ MessageSid: 'SM1', MessageStatus: 'failed' })).toEqual({ sid: 'SM1' });
    expect(twilioFailedStatus({ MessageSid: 'SM1', MessageStatus: 'failed', ErrorCode: '<b>x</b>' })).toEqual({ sid: 'SM1' });
    for (const s of ['queued', 'sent', 'delivered', 'read', '']) expect(twilioFailedStatus({ MessageSid: 'SM1', MessageStatus: s })).toBeNull();
    expect(twilioFailedStatus({ MessageStatus: 'failed' })).toBeNull();
  });
});

async function server() {
  const store = createStore();
  const state = newUserState({
    userId: 'u1', name: 'Sam', phone: ALLOWED, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, []);
  state.inbox.push({ id: 'i1', userId: 'u1', text: 'what can I spend today', at: '2026-12-03T17:59:00.000Z', channel: 'whatsapp' });
  state.outbox.push({ id: 'o1', userId: 'u1', kind: 'reply', text: 'You can spend £14 today.', at: '2026-12-03T17:59:02.000Z', inMark: 1, delivery: { channel: 'whatsapp', ok: true, providerId: 'SMreply1' } });
  store.put(state);
  const noop = async () => {};
  const handlers: AppHandlers = {
    onboard: async () => ({ userId: 'u1' }), inbound: noop, view: () => ({}) as UserView,
    scenario: noop, setClock: noop, advanceClock: noop, reset: noop, setWhatsApp: () => {}, setIMessage: () => {},
  };
  const app = asAdmin(await buildServer({ store, clock: createClock(NOW), handlers, env: ENV, webDir }));
  const report = (params: Record<string, string>, o: { signed?: boolean } = {}) => app.inject({
    method: 'POST', url: TWILIO_STATUS_PATH,
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      ...(o.signed === false ? {} : { 'x-twilio-signature': computeSignature(TOKEN, `${BASE}${TWILIO_STATUS_PATH}`, params) }),
    },
    payload: new URLSearchParams(params).toString(),
  });
  return { app, store, report };
}

describe('Twilio\'s report on a WhatsApp message (POST /webhooks/twilio/status)', () => {
  it('a message WhatsApp did not deliver is marked, counted once, and goes again on their next text', async () => {
    const s = await server();
    expect(lostReplies(s.store.require('u1'), 'hello?', new Date(NOW))).toEqual([]);
    const failed = { MessageSid: 'SMreply1', MessageStatus: 'undelivered', ErrorCode: '63051', To: `whatsapp:${ALLOWED}` };
    expect((await s.report(failed)).statusCode).toBe(200);
    expect((await s.report({ ...failed, MessageStatus: 'failed' })).statusCode).toBe(200); // Twilio saying it twice
    expect(s.store.require('u1').outbox[0].delivery).toMatchObject({ channel: 'whatsapp', ok: false, providerId: 'SMreply1', error: "WhatsApp didn't deliver this (code 63051)." });
    expect(opsCounts().sendFailures).toBe(1);
    expect(lostReplies(s.store.require('u1'), 'hello?', new Date(NOW)).map((m) => m.id)).toEqual(['o1']);
  });

  it('sent, delivered and read change nothing', async () => {
    const s = await server();
    for (const MessageStatus of ['sent', 'delivered', 'read']) expect((await s.report({ MessageSid: 'SMreply1', MessageStatus })).statusCode).toBe(200);
    expect(s.store.require('u1').outbox[0].delivery).toEqual({ channel: 'whatsapp', ok: true, providerId: 'SMreply1' });
    expect(opsCounts().sendFailures).toBe(0);
  });

  it('a report for a message nobody holds is answered and changes nothing', async () => {
    const s = await server();
    expect((await s.report({ MessageSid: 'SMother', MessageStatus: 'failed' })).statusCode).toBe(200);
    expect(s.store.require('u1').outbox[0].delivery?.ok).toBe(true);
    expect(opsCounts().sendFailures).toBe(0);
  });

  it('a report Twilio did not sign is refused and changes nothing', async () => {
    const s = await server();
    const params = { MessageSid: 'SMreply1', MessageStatus: 'failed' };
    expect((await s.report(params, { signed: false })).statusCode).toBe(403);
    const wrongUrl = await s.app.inject({
      method: 'POST', url: TWILIO_STATUS_PATH,
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TOKEN, `${BASE}/webhooks/twilio`, params) },
      payload: new URLSearchParams(params).toString(),
    });
    expect(wrongUrl.statusCode).toBe(403);
    expect(s.store.require('u1').outbox[0].delivery?.ok).toBe(true);
  });
});

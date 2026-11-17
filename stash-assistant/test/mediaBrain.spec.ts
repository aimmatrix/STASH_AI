// Task 9.4: Twilio, LoopMessage and simulator messages with pictures reach the brain with `media` (and the images in memory) set,
// only with MEDIA_ENABLED=1. The router is replaced by a spy here so the test sees exactly what the brain is handed.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const brain = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('../src/brain/router', () => ({
  handleInbound: vi.fn(async (_deps: unknown, i: unknown) => { brain.calls.push(i); return []; }),
}));

import { createClock } from '../src/clock';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { receiveInbound } from '../src/server/inbound';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { computeSignature } from '../src/transport/twilio';
import { ADMIN_ENV, asAdmin } from './support/admin';
import type { Deps, Store, UserView } from '../src/types';

const PHONE = '+447700900123';
const TOKEN = 'webhook-test-token';
const BASE = 'https://stash.example.test';
const LOOP_SECRET = 'loop-webhook-secret';
const ENV = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: PHONE,
  LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, ALLOWED_IMESSAGE_NUMBERS: PHONE,
  PUBLIC_BASE_URL: BASE, ...ADMIN_ENV,
};
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from('pixels'), 0xff, 0xd9]);
const TWILIO_MEDIA = 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM1/Media/ME1';
const LOOP_MEDIA = 'https://cdn.loopmessage.com/att/1.jpg';

const webDir = mkdtempSync(join(tmpdir(), 'stash-web-'));
afterAll(() => rmSync(webDir, { recursive: true, force: true }));

let store: Store;
let fetched: string[];
async function boot(env: Record<string, string | undefined>) {
  store = createStore();
  const clock = createClock('2026-11-09T09:00:00.000Z');
  store.put(newUserState({ userId: 'u1', name: 'Sam', phone: PHONE, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  fetched = [];
  const mediaFetch = (async (input: string | URL | Request) => { fetched.push(String(input)); return new Response(JPEG, { status: 200 }); }) as typeof fetch;
  const stub = async () => {};
  const handlers: AppHandlers = {
    onboard: async () => ({ userId: 'u9' }),
    inbound: (i) => receiveInbound(deps, { flushHeld: async () => 0 }, i),
    view: () => ({}) as UserView, scenario: stub, setClock: stub, advanceClock: stub, reset: stub, setWhatsApp: () => {}, setIMessage: () => {},
  };
  return asAdmin(await buildServer({ store, clock, handlers, env, webDir, mediaFetch, providerFetch: mediaFetch }));
}

const twilioParams = (body: string) => ({
  From: `whatsapp:${PHONE}`, To: 'whatsapp:+14155238886', Body: body, MessageSid: `SM${Math.random()}`,
  NumMedia: '1', MediaUrl0: TWILIO_MEDIA, MediaContentType0: 'image/jpeg',
});
type App = Awaited<ReturnType<typeof boot>>;
const twilio = (app: App, p: Record<string, string>) => app.inject({
  method: 'POST', url: '/webhooks/twilio',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TOKEN, `${BASE}/webhooks/twilio`, p) },
  payload: new URLSearchParams(p).toString(),
});
const loop = (app: App, body: Record<string, unknown>) => app.inject({
  method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET, 'content-type': 'application/json' },
  payload: { event: 'message_inbound', contact: PHONE, webhook_id: `w${Math.random()}`, message_id: `m${Math.random()}`, ...body },
});

beforeEach(() => { brain.calls.length = 0; });

describe('MEDIA_ENABLED=1: pictures reach the brain', () => {
  const env = { ...ENV, MEDIA_ENABLED: '1' };

  it('a Twilio fixture with media (no text) reaches the brain with media and the image set', async () => {
    const app = await boot(env);
    expect((await twilio(app, twilioParams(''))).statusCode).toBe(200);
    expect(brain.calls).toHaveLength(1);
    const i = brain.calls[0] as { media: unknown; images: { bytes: Uint8Array; contentType: string }[]; text: string; channel: string };
    expect(i.media).toEqual([{ url: TWILIO_MEDIA, contentType: 'image/jpeg' }]);
    expect(i.images).toHaveLength(1);
    expect(i.images[0].contentType).toBe('image/jpeg');
    expect(Array.from(i.images[0].bytes)).toEqual(Array.from(JPEG));
    expect(i.text).toBe('');
    expect(i.channel).toBe('whatsapp');
    expect(fetched).toEqual([TWILIO_MEDIA]);
  });

  it('a Twilio fixture with text and media carries both', async () => {
    const app = await boot(env);
    await twilio(app, twilioParams('my lunch'));
    expect(brain.calls[0]).toMatchObject({ text: 'my lunch', media: [{ url: TWILIO_MEDIA, contentType: 'image/jpeg' }] });
  });

  it('a LoopMessage fixture with an attachment (no text) reaches the brain with media and the image set', async () => {
    const app = await boot(env);
    expect((await loop(app, { text: '', attachments: [LOOP_MEDIA] })).statusCode).toBe(200);
    expect(brain.calls).toHaveLength(1);
    const i = brain.calls[0] as { media: unknown; images: unknown[]; channel: string };
    expect(i.media).toEqual([{ url: LOOP_MEDIA, contentType: '' }]);
    expect(i.images).toHaveLength(1);
    expect(i.channel).toBe('imessage');
  });

  it('the simulator takes a base64 picture and hands it over in memory, named by its place only', async () => {
    const app = await boot(env);
    const r = await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: 'u1', image: { data: Buffer.from(JPEG).toString('base64') } } });
    expect(r.json()).toEqual({ ok: true });
    const i = brain.calls[0] as { media: { url: string }[]; images: unknown[]; text: string; channel: string };
    expect(i.media).toEqual([{ url: 'simulator:1', contentType: 'image/jpeg' }]);
    expect(i.images).toHaveLength(1);
    expect(i.text).toBe('');
    expect(i.channel).toBe('simulator');
    expect(fetched).toEqual([]);
    // Nothing at all is still refused, and the old checks hold.
    expect((await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: 'u1', text: '  ' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: 'ghost', image: { data: 'AAAA' } } })).statusCode).toBe(404);
  });
});

describe('MEDIA_ENABLED unset: exactly as before', () => {
  it('a Twilio media-only message is dropped; with text, the brain gets the text and nothing else', async () => {
    const app = await boot(ENV);
    expect((await twilio(app, twilioParams(''))).statusCode).toBe(200);
    expect(brain.calls).toHaveLength(0);
    await twilio(app, twilioParams('my lunch'));
    // (alreadyRecorded: server/inbound.ts records the text with its provider id before the brain; transport quality push, part C.)
    expect(brain.calls).toEqual([{ phone: PHONE, text: 'my lunch', channel: 'whatsapp', alreadyRecorded: true }]);
    expect(fetched).toEqual([]);
  });

  it('a LoopMessage attachment-only message is ignored; with text, no media', async () => {
    const app = await boot(ENV);
    await loop(app, { text: '', attachments: [LOOP_MEDIA] });
    expect(brain.calls).toHaveLength(0);
    await loop(app, { text: 'hi', attachments: [LOOP_MEDIA] });
    expect(brain.calls).toEqual([{ phone: PHONE, text: 'hi', channel: 'imessage', alreadyRecorded: true }]);
    expect(fetched).toEqual([]);
  });

  it('the simulator ignores a picture and still needs text', async () => {
    const app = await boot({ ...ENV, MEDIA_ENABLED: 'true' }); // not '1': off
    expect((await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: 'u1', image: { data: 'AAAA' } } })).statusCode).toBe(400);
    await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: 'u1', text: 'hi', image: { data: 'AAAA' } } });
    expect(brain.calls).toEqual([{ userId: 'u1', text: 'hi', channel: 'simulator' }]);
  });
});

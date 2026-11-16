// Task 9.4 end to end with the real brain: the written lines for pictures, the flag-off behaviour, a slow photo answered as a reply,
// and the privacy line: no image byte is written anywhere (the store and its file, the inbox, the outbox, store events, the log sink).
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { FakeLlm } from '../src/brain/llm';
import { createClock } from '../src/clock';
import { createLogSinks } from '../src/log';
import { MEDIA_FAILED_LINE, MEDIA_NO_MODEL_LINE, MEDIA_TOO_BIG_LINE, MEDIA_TYPES_LINE } from '../src/media/lines';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { receiveInbound } from '../src/server/inbound';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { computeSignature } from '../src/transport/twilio';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { signUp } from './support/signUp';
import type { Deps, LlmClient, StoreEvent, UserView } from '../src/types';

const PHONE = '+447700900123';
const TOKEN = 'webhook-test-token';
const BASE = 'https://stash.example.test';
const ENV = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: PHONE,
  PUBLIC_BASE_URL: BASE, ...ADMIN_ENV,
};
const ON = { ...ENV, MEDIA_ENABLED: '1' };
/** A marker no other part of Stash would ever write. */
const MARKER = 'PIXELS-9d1e7c-NEVER-STORED';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Buffer.from(MARKER.repeat(8)), 0xff, 0xd9]);
const HEIC = new Uint8Array([0, 0, 0, 0x18, ...Buffer.from('ftypheic'), ...Buffer.from(MARKER)]);
const TWILIO_MEDIA = 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages/MM1/Media/ME1';
/** Every way the bytes could show up in text: raw, base64 (and a base64 slice, for a shifted encoding), hex. */
const TRACES = [MARKER, Buffer.from(JPEG).toString('base64'), Buffer.from(JPEG).toString('base64').slice(8, 40), Buffer.from(JPEG).toString('hex').slice(8, 60)];

const dirs: string[] = [];
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

interface World {
  app: Awaited<ReturnType<typeof buildServer>>;
  deps: Deps;
  file: string;
  lines: string[];
  events: StoreEvent[];
  fetched: string[];
  userId: string;
}

async function boot(o: { env?: Record<string, string | undefined>; llm?: LlmClient | null; body?: Uint8Array; delayMs?: number; webhookWaitMs?: number; stopped?: boolean; seeded?: boolean } = {}): Promise<World> {
  const dir = mkdtempSync(join(tmpdir(), 'stash-media-'));
  dirs.push(dir);
  const file = join(dir, 'state.json');
  const store = createStore({ file });
  const clock = createClock('2026-11-09T09:00:00.000Z');
  const state = newUserState({ userId: 'u1', name: 'Sam', phone: PHONE, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
  if (o.stopped) { state.profile.stopped = true; state.profile.paused = true; }
  if (!o.seeded) store.put(state);
  const lines: string[] = [];
  const events: StoreEvent[] = [];
  store.onChange((e) => events.push(e));
  // The real log sinks, with the simulator's file on (the most that is ever written): both go to `lines`.
  const { log, guardLog } = createLogSinks({ simulator: true, now: () => clock.now(), out: (l) => lines.push(l), appendFile: (l) => lines.push(l) });
  const deps: Deps = { store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock), log, guardLog };
  // A demo persona signed up for real (bank history, welcome sent), for a test where the brain answers words.
  const userId = o.seeded ? (await signUp(deps, { name: 'Sam', phone: PHONE, personaId: 'sam', consent: true, channel: 'whatsapp' })).userId : 'u1';
  const fetched: string[] = [];
  const mediaFetch = (async (input: string | URL | Request) => {
    fetched.push(String(input));
    if (o.delayMs) await new Promise((r) => setTimeout(r, o.delayMs));
    return new Response((o.body ?? JPEG) as unknown as BodyInit, { status: 200 });
  }) as typeof fetch;
  const stub = async () => {};
  const handlers: AppHandlers = {
    onboard: async () => ({ userId: 'u9' }),
    inbound: (i) => receiveInbound(deps, { flushHeld: async () => 0 }, i),
    view: () => ({}) as UserView, scenario: stub, setClock: stub, advanceClock: stub, reset: stub, setWhatsApp: () => {}, setIMessage: () => {},
  };
  const app = asAdmin(await buildServer({ store, clock, handlers, env: o.env ?? ON, webDir: dir, log, mediaFetch, providerFetch: mediaFetch, webhookWaitMs: o.webhookWaitMs }));
  return { app, deps, file, lines, events, fetched, userId };
}

let sid = 0;
const params = (body: string, media: Record<string, string> = { NumMedia: '1', MediaUrl0: TWILIO_MEDIA, MediaContentType0: 'image/jpeg' }) =>
  ({ From: `whatsapp:${PHONE}`, To: 'whatsapp:+14155238886', Body: body, MessageSid: `SM${(sid += 1)}`, ...media });
const twilio = (w: World, p: Record<string, string>) => w.app.inject({
  method: 'POST', url: '/webhooks/twilio',
  headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TOKEN, `${BASE}/webhooks/twilio`, p) },
  payload: new URLSearchParams(p).toString(),
});
const outbox = (w: World) => w.deps.store.require(w.userId).outbox.map((m) => ({ kind: m.kind, text: m.text }));

/** Everything Stash wrote or kept, as text. */
function written(w: World): string {
  // The JSON store writes its file on every put (synchronously).
  return [readFileSync(w.file, 'utf8'), JSON.stringify(w.deps.store.list()), JSON.stringify(w.events), ...w.lines].join('\n');
}

describe('MEDIA_ENABLED=1: the one written line', () => {
  it('no model key: a picture-only message gets exactly one line, as a reply', async () => {
    const w = await boot();
    await twilio(w, params(''));
    expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_NO_MODEL_LINE }]);
    expect(w.fetched).toEqual([TWILIO_MEDIA]);
  });

  it('a model that cannot read images (key set, no vision) is the same as no key', async () => {
    const w = await boot({ llm: new FakeLlm() });
    await twilio(w, params(''));
    expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_NO_MODEL_LINE }]);
  });

  it('a model that can read images: nothing is sent yet (tasks 10.3 and 13.1 act on the picture), and no line is made up', async () => {
    const llm = new FakeLlm({ vision: { kind: 'other' } });
    const w = await boot({ llm });
    await twilio(w, params(''));
    expect(outbox(w)).toEqual([]);
    expect(llm.visionCalls).toHaveLength(0); // the router does not call readImage yet
  });

  it('a HEIC, a video, a voice note or a PDF gets one line saying what Stash can read', async () => {
    const heic = await boot({ body: HEIC });
    await twilio(heic, params(''));
    expect(outbox(heic)).toEqual([{ kind: 'reply', text: MEDIA_TYPES_LINE }]);
    for (const type of ['video/mp4', 'audio/ogg', 'application/pdf']) {
      const w = await boot();
      await twilio(w, params('', { NumMedia: '1', MediaUrl0: TWILIO_MEDIA, MediaContentType0: type }));
      expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_TYPES_LINE }]);
      expect(w.fetched).toEqual([]); // refused before downloading
    }
  });

  it('a URL on another host is refused unfetched, with one line', async () => {
    const w = await boot();
    await twilio(w, params('', { NumMedia: '1', MediaUrl0: 'https://evil.example.test/a.jpg', MediaContentType0: 'image/jpeg' }));
    expect(w.fetched).toEqual([]);
    expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_FAILED_LINE }]);
    // the log names the reason and (16 Nov 2026) the refused host only, so a provider's new media host can be added; never the path
    expect(w.lines.some((l) => l.includes('/a.jpg'))).toBe(false);
    expect(w.lines.some((l) => l.includes('host=evil.example.test'))).toBe(true);
    expect(w.lines.some((l) => l.includes('not read (host)'))).toBe(true);
  });

  it('an oversized picture is refused with one line', async () => {
    const w = await boot({ body: new Uint8Array(5 * 1024 * 1024 + 10).fill(0xff) });
    await twilio(w, params(''));
    expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_TOO_BIG_LINE }]);
  });

  it('a message with words is answered by the brain alone: no second line beside its reply', async () => {
    const w = await boot({ seeded: true });
    const before = outbox(w).length;
    await twilio(w, params('help'));
    const out = outbox(w).slice(before);
    expect(out.length).toBeGreaterThan(0);
    expect(out.some((m) => m.text === MEDIA_NO_MODEL_LINE)).toBe(false);
  });

  it('a stopped person sending a picture gets nothing, and the picture is not even fetched', async () => {
    const w = await boot({ stopped: true });
    await twilio(w, params(''));
    expect(outbox(w)).toEqual([]);
    expect(w.fetched).toEqual([]);
  });

  it('a photo slower than the webhook wait is answered later by the normal sender, as a reply', async () => {
    const w = await boot({ delayMs: 150, webhookWaitMs: 20 });
    const t0 = Date.now();
    expect((await twilio(w, params(''))).statusCode).toBe(200);
    expect(Date.now() - t0).toBeLessThan(140);
    expect(outbox(w)).toEqual([]);
    await vi.waitFor(() => expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_NO_MODEL_LINE }]), { timeout: 2000, interval: 20 });
  });
});

describe('MEDIA_ENABLED unset: today\'s behaviour', () => {
  it('a picture-only message is dropped: nothing recorded, nothing sent, nothing fetched', async () => {
    const w = await boot({ env: ENV });
    const before = w.deps.store.require(w.userId).inbox.length;
    await twilio(w, params(''));
    expect(w.deps.store.require(w.userId).inbox.length).toBe(before);
    expect(outbox(w)).toEqual([]);
    expect(w.fetched).toEqual([]);
  });
});

describe('privacy: no image byte is written anywhere', () => {
  it('Twilio: not the store or its file, not the inbox, not the outbox, not a store event, not the log sink', async () => {
    for (const llm of [null, new FakeLlm({ vision: { kind: 'other' } })]) {
      const w = await boot({ llm, seeded: true });
      await twilio(w, params(''));
      await twilio(w, params('help'));
      const all = written(w);
      for (const t of TRACES) expect(all.includes(t), `found ${t.slice(0, 12)}…`).toBe(false);
      const inbox = w.deps.store.require(w.userId).inbox.slice(-2);
      expect(inbox.map((m) => m.text)).toEqual(['', 'help']);
      for (const m of inbox) expect(m.media).toBeUndefined(); // the saved inbox keeps the words only
    }
  });

  it('the simulator\'s base64 picture is never stored either (no data: URL, no bytes)', async () => {
    const w = await boot();
    const b64 = Buffer.from(JPEG).toString('base64');
    expect((await w.app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId: 'u1', image: { data: `data:image/jpeg;base64,${b64}` } } })).statusCode).toBe(200);
    expect(outbox(w)).toEqual([{ kind: 'reply', text: MEDIA_NO_MODEL_LINE }]);
    const all = written(w);
    for (const t of [...TRACES, 'data:image']) expect(all.includes(t)).toBe(false);
  });
});

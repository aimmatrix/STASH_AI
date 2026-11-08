// HTTP API + pages (PLAN.md 10.2 / 10.4). All JSON in/out; every error is
// `{ error: '<one plain sentence>' }`. Business logic lives behind AppHandlers.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import formbody from '@fastify/formbody';
import { ZodError, z } from 'zod';
import { isQuietHours, toIsoDay } from '../clock';
import { PERSONA_LIST } from '../fixtures/personas';
import { normalisePhone } from '../store/store';
import { allowList, twilioConfig, verifySignature } from '../transport/twilio';
import { SCENARIOS } from '../types';
import type { Clock, InboundMessage, IsoTime, ScenarioId, Store, ThreadItem, UserView } from '../types';
import { attachSse, inboundToItem, outboundToItem } from './sse';

export interface AppHandlers {
  onboard(i: { name: string; phone: string; personaId: string; consent: boolean }): Promise<{ userId: string }>;
  inbound(i: { userId?: string; phone?: string; text: string; channel: 'whatsapp' | 'simulator' }): Promise<void>;
  view(userId: string): UserView;
  scenario(userId: string, id: ScenarioId): Promise<string | void>; // optional one-line note for the panel
  setClock(iso: IsoTime): Promise<void>;
  advanceClock(minutes: number): Promise<void>;
  reset(userId?: string): Promise<void>;
  setWhatsApp(userId: string, on: boolean): void;
}

export interface BuildServerOptions {
  store: Store;
  clock: Clock;
  handlers: AppHandlers;
  env: Record<string, string | undefined>;
  webDir: string;
  /** Whether an LLM is configured; only shown on /api/health. */
  llm?: boolean;
  /** Longest the Twilio webhook waits for the brain before answering (Twilio gives up at 15s). */
  webhookWaitMs?: number;
  log?: (line: string) => void;
}

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const WEBHOOK_PATH = '/webhooks/twilio';

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const unknownUser = () => new HttpError(404, 'We could not find that user.');

// Plain-sentence validation messages (zod's defaults read like code).
const need = (what: string) => `Please send ${what}.`;
const text = (what: string, max = 2000) =>
  z.string({ error: need(what) }).refine((s) => s.trim().length > 0, need(what)).refine((s) => s.length <= max, `That ${what.replace(/^the /, '')} is too long.`);
const id = (what: string) => z.string({ error: need(what) }).min(1, need(what)).max(200, need(what));

const onboardBody = z.object({
  name: text('your name', 80),
  phone: text('your phone number', 40),
  personaId: id('which bank to link'),
  consent: z.boolean({ error: need('whether you agree to WhatsApp messages') }),
});
const simInboundBody = z.object({ userId: id('a user'), text: text('a message', 1600) });
const whatsappBody = z.object({ on: z.boolean({ error: need('on as true or false') }) });
const scenarioBody = z.object({
  userId: id('a user'),
  scenario: z.enum(SCENARIOS.map((s) => s.id) as [ScenarioId, ...ScenarioId[]], { error: 'That scenario does not exist.' }),
});
const resetBody = z.object({ userId: id('a user').optional() });
const clockBody = z.object({
  set: z.string({ error: 'That time is not valid.' }).optional(),
  advanceMinutes: z.number({ error: 'Minutes must be a number.' }).optional(),
});

function parse<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  return schema.parse(body ?? {});
}

/** Run a handler; whatever it throws becomes a 400 with its own message. */
async function run<T>(fn: () => Promise<T> | T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, err instanceof Error && err.message ? err.message : 'That did not work.');
  }
}

/** Inbox + outbox as one thread: by time, then by the order they were recorded. */
export function mergeThread(inbox: InboundMessage[], outbox: Parameters<typeof outboundToItem>[0][]): ThreadItem[] {
  // Both kinds of message are stamped with the same virtual time when the clock
  // is still, so ties fall back to the sequence number inside the message id.
  const seq = (itemId: string) => {
    const n = parseInt(itemId.split('_').pop() ?? '', 36);
    return Number.isFinite(n) ? n : null;
  };
  const items = [...inbox.map(inboundToItem), ...outbox.map(outboundToItem)].map((item, index) => ({ item, index }));
  items.sort((a, b) => {
    const t = new Date(a.item.at).getTime() - new Date(b.item.at).getTime();
    if (t !== 0) return t;
    const sa = seq(a.item.id);
    const sb = seq(b.item.id);
    if (sa !== null && sb !== null && sa !== sb) return sa - sb;
    return a.index - b.index;
  });
  return items.map((x) => x.item);
}

export async function buildServer(o: BuildServerOptions): Promise<FastifyInstance> {
  const { store, clock, handlers, env, webDir } = o;
  const log = o.log ?? (() => {});
  const app = fastify({ logger: false, bodyLimit: 256 * 1024 });

  await app.register(formbody);
  // JSON parser that accepts an empty body (e.g. POST /api/reset with nothing) as {}.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const raw = typeof body === 'string' ? body : body.toString('utf8');
    if (raw.trim() === '') return done(null, {});
    try { done(null, JSON.parse(raw)); } catch { done(new HttpError(400, 'That request was not valid JSON.')); }
  });

  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
    if (err instanceof ZodError) {
      return reply.code(400).send({ error: err.issues[0]?.message ?? 'That request could not be read.' });
    }
    const status = err.statusCode ?? 500;
    if (status === 413) return reply.code(413).send({ error: 'That request is too big.' });
    if (status >= 400 && status < 500) return reply.code(400).send({ error: 'That request could not be read.' });
    log(`server error: ${err.message}`);
    return reply.code(500).send({ error: 'Something went wrong on our side.' });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'That page does not exist.' }));

  // ---- pages and assets ---------------------------------------------------
  if (existsSync(webDir)) {
    await app.register(fastifyStatic, {
      root: webDir,
      prefix: '/assets/',
      index: false,
      dotfiles: 'ignore',
      cacheControl: false,
      setHeaders: (reply) => { reply.header('Cache-Control', 'no-cache'); },
    });
    const page = (file: string) => (_req: FastifyRequest, reply: FastifyReply) => {
      if (!existsSync(join(webDir, file))) return reply.code(404).send({ error: 'That page does not exist.' });
      return reply.sendFile(file);
    };
    app.get('/', page('onboard.html'));
    app.get('/chat', page('chat.html'));
  }

  // ---- API ------------------------------------------------------------------
  const userOr404 = (userId: string) => {
    const s = store.get(userId);
    if (!s) throw unknownUser();
    return s;
  };
  const clockState = () => {
    const now = clock.now();
    return { now: now.toISOString(), today: toIsoDay(now), quiet: isQuietHours(now) };
  };

  app.get('/api/health', async () => ({
    ok: true,
    whatsapp: { configured: twilioConfig(env) !== null },
    llm: o.llm === true,
  }));

  app.get('/api/personas', async () => ({
    personas: PERSONA_LIST.map((p) => ({ id: p.id, name: p.name, age: p.age, blurb: p.blurb })),
  }));
  app.get('/api/scenarios', async () => ({ scenarios: SCENARIOS }));

  app.post('/api/onboard', async (req) => {
    const b = parse(onboardBody, req.body);
    const { userId } = await run(() => handlers.onboard({ ...b, name: b.name.trim(), phone: b.phone.trim() }));
    return { userId };
  });

  app.post('/api/sim/inbound', async (req) => {
    const b = parse(simInboundBody, req.body);
    userOr404(b.userId);
    await run(() => handlers.inbound({ userId: b.userId, text: b.text, channel: 'simulator' }));
    return { ok: true };
  });

  app.get('/api/users', async () => ({
    users: store.list().map((u) => ({
      userId: u.profile.userId, name: u.profile.name, personaId: u.profile.personaId, phone: u.profile.phone,
    })),
  }));

  app.get<{ Params: { id: string } }>('/api/users/:id/state', async (req) => {
    userOr404(req.params.id);
    return run(() => handlers.view(req.params.id));
  });

  app.get<{ Params: { id: string } }>('/api/users/:id/thread', async (req) => {
    const u = userOr404(req.params.id);
    return { items: mergeThread(u.inbox, u.outbox) };
  });

  app.post<{ Params: { id: string } }>('/api/users/:id/whatsapp', async (req) => {
    const b = parse(whatsappBody, req.body);
    userOr404(req.params.id);
    await run(() => handlers.setWhatsApp(req.params.id, b.on));
    return { ok: true, enabled: b.on };
  });

  app.post('/api/scenario', async (req) => {
    const b = parse(scenarioBody, req.body);
    userOr404(b.userId);
    const note = await run(() => handlers.scenario(b.userId, b.scenario));
    return note ? { ok: true, note } : { ok: true };
  });

  app.get('/api/clock', async () => clockState());
  app.post('/api/clock', async (req) => {
    const b = parse(clockBody, req.body);
    const hasSet = b.set !== undefined;
    const hasAdvance = b.advanceMinutes !== undefined;
    if (hasSet === hasAdvance) throw new HttpError(400, 'Send either a time to set or minutes to advance, not both.');
    if (hasSet) {
      const ms = Date.parse(b.set as string);
      if (!Number.isFinite(ms)) throw new HttpError(400, 'That time is not valid.');
      await run(() => handlers.setClock(new Date(ms).toISOString()));
    } else {
      const m = b.advanceMinutes as number;
      if (!Number.isFinite(m) || m <= 0 || m > 525_600) {
        throw new HttpError(400, 'Minutes must be more than 0 and no more than a year.');
      }
      await run(() => handlers.advanceClock(m));
    }
    return clockState();
  });

  app.post('/api/reset', async (req) => {
    const b = parse(resetBody, req.body);
    if (b.userId) userOr404(b.userId);
    await run(() => handlers.reset(b.userId));
    return { ok: true };
  });

  app.get<{ Querystring: { userId?: string } }>('/api/stream', (req, reply) => {
    const userId = typeof req.query.userId === 'string' && req.query.userId ? req.query.userId : undefined;
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    attachSse(store, {
      write: (chunk) => { raw.write(chunk); },
      end: () => { raw.end(); },
      // Only the response's 'close': on Node 16+ the request's 'close' fires as soon as the (empty) request body is read.
      onClose: (cb) => { raw.on('close', cb); },
    }, userId);
  });

  // ---- Twilio webhook -------------------------------------------------------
  app.post(WEBHOOK_PATH, async (req, reply) => {
    const cfg = twilioConfig(env);
    const params = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, string | string[]>;
    const sig = req.headers['x-twilio-signature'];
    const base = env.PUBLIC_BASE_URL?.trim()
      ? env.PUBLIC_BASE_URL.trim().replace(/\/+$/, '')
      : `${String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim()}://${req.headers.host ?? 'localhost'}`;
    if (!cfg || typeof sig !== 'string' || !verifySignature(cfg.authToken, base + WEBHOOK_PATH, params, sig)) {
      return reply.code(403).send({ error: 'This request was not signed by Twilio.' });
    }
    const xml = (r: FastifyReply) => r.code(200).header('Content-Type', 'text/xml; charset=utf-8').send(EMPTY_TWIML);

    const from = typeof params.From === 'string' ? normalisePhone(params.From) : '';
    const body = typeof params.Body === 'string' ? params.Body : '';
    if (!from || !allowList(env).includes(from)) return xml(reply); // not on the allow-list: ignored
    if (body.trim() === '') return xml(reply); // media-only message: nothing to read

    // Replies go out through the REST API (so they land in the outbox), not TwiML.
    // Wait for the brain, but never past the cap: Twilio times out at 15 seconds.
    const work = Promise.resolve()
      .then(() => handlers.inbound({ phone: from, text: body, channel: 'whatsapp' }))
      .catch((err) => { log(`webhook inbound failed: ${err instanceof Error ? err.message : String(err)}`); });
    let timer: NodeJS.Timeout | undefined;
    const cap = new Promise<void>((resolve) => { timer = setTimeout(resolve, o.webhookWaitMs ?? 10_000); });
    await Promise.race([work, cap]);
    clearTimeout(timer);
    return xml(reply);
  });

  return app;
}

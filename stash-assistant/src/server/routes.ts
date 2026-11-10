// HTTP API + pages (PLAN.md 10.2 / 10.4). All JSON in/out; every error is
// `{ error: '<one plain sentence>' }`. Business logic lives behind AppHandlers.
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import formbody from '@fastify/formbody';
import { ZodError, z } from 'zod';
import { isQuietHours, toIsoDay } from '../clock';
import { PERSONA_LIST } from '../fixtures/personas';
import { normalisePhone } from '../store/store';
import {
  createSeenIds, imessageAllowList, imessageStartHref, loopConfig, parseLoopWebhook, verifyLoopWebhook,
} from '../transport/loopmessage';
import { recordFailureByProviderId } from '../transport/outbox';
import { allowList, twilioConfig, verifySignature } from '../transport/twilio';
import { SCENARIOS } from '../types';
import type { Channel, Clock, InboundMessage, IsoTime, ScenarioId, Store, ThreadItem, UserView } from '../types';
import { attachSse, inboundToItem, outboundToItem } from './sse';
import {
  CHECKOUT_SESSION_ID, EARLY_ACCESS_CURRENCY, EARLY_ACCESS_PENCE, StripeError, createCheckoutSession, retrieveCheckoutSession,
  stripeConfig, verifyStripeSignature, type CheckoutSession, type Fetch,
} from './stripe';
import { createWaitlist, toWaitlistPhone, type Waitlist, type WaitlistEntry } from './waitlist';

export interface AppHandlers {
  onboard(i: { name: string; phone: string; personaId: string; consent: boolean; channel: Channel; email?: string }): Promise<{ userId: string }>;
  inbound(i: { userId?: string; phone?: string; text: string; channel: InboundMessage['channel'] }): Promise<void>;
  view(userId: string): UserView;
  scenario(userId: string, id: ScenarioId): Promise<string | void>; // optional one-line note for the panel
  setClock(iso: IsoTime): Promise<void>;
  advanceClock(minutes: number): Promise<void>;
  reset(userId?: string): Promise<void>;
  setWhatsApp(userId: string, on: boolean): void;
  setIMessage(userId: string, on: boolean): void;
}

export interface BuildServerOptions {
  store: Store;
  clock: Clock;
  handlers: AppHandlers;
  env: Record<string, string | undefined>;
  webDir: string;
  /** Whether an LLM is configured; only shown on /api/health. */
  llm?: boolean;
  /** Longest a messaging webhook waits for the brain before answering (Twilio and LoopMessage give up at 15s). */
  webhookWaitMs?: number;
  log?: (line: string) => void;
  /** Waitlist store; defaults to data/waitlist.json beside webDir. */
  waitlist?: Waitlist;
  /** fetch used for Stripe calls (tests pass a fake; nothing in tests reaches the network). */
  stripeFetch?: Fetch;
  /** Extra routes (bank linking and payment pages, server/linkRoutes.ts). */
  register?: (app: FastifyInstance) => void;
  /** A Stash subscription checkout completed (webhook), by the pay token in its metadata. */
  onSubscriptionPaid?: (payToken: string) => Promise<void>;
}

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const WEBHOOK_PATH = '/webhooks/twilio';
const LOOP_WEBHOOK_PATH = '/webhooks/loopmessage';
/** What a new person sends to start, unless the WhatsApp sandbox needs its join code. */
const START_TEXT = 'Hi Stash';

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
  email: z.string().max(254, 'That email is too long.').optional(),
  consent: z.boolean({ error: need('whether you agree to text messages from Stash') }),
  channel: z.enum(['whatsapp', 'imessage'], { error: 'Choose iMessage or WhatsApp.' }).default('whatsapp'),
});
const simInboundBody = z.object({ userId: id('a user'), text: text('a message', 1600) });
const whatsappBody = z.object({ on: z.boolean({ error: need('on as true or false') }) });
const scenarioBody = z.object({
  userId: id('a user'),
  scenario: z.enum(SCENARIOS.map((s) => s.id) as [ScenarioId, ...ScenarioId[]], { error: 'That scenario does not exist.' }),
});
const waitlistBody = z.object({
  phone: text('your mobile number', 40),
  // Which app they were looking at on the page: a hint for which to build first, not a promise.
  channel: z.enum(['whatsapp', 'imessage']).optional().catch(undefined),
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
  const waitlist = o.waitlist ?? createWaitlist({ file: join(dirname(webDir), 'data', 'waitlist.json'), onWarn: log });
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
    app.get('/waitlist', page('waitlist.html'));
  }

  // ---- API ------------------------------------------------------------------
  const userOr404 = (userId: string) => {
    const s = store.get(userId);
    if (!s) throw unknownUser();
    return s;
  };
  const clockState = () => {
    const now = clock.now();
    // LONDON values, for the panel header only (the field names are fixed by the panel and its tests).
    // Each user's own zone drives what Stash actually sends; see timeZoneFor.
    return { now: now.toISOString(), today: toIsoDay(now), quiet: isQuietHours(now) };
  };

  app.get('/api/health', async () => ({
    ok: true,
    whatsapp: { configured: twilioConfig(env) !== null },
    imessage: { configured: loopConfig(env) !== null },
    llm: o.llm === true,
  }));

  // The "Text Stash to start" buttons on the sign-up page: one per app that is set up.
  app.get('/api/start-links', async () => {
    const wa = twilioConfig(env);
    const loop = loopConfig(env);
    const join = env.TWILIO_WHATSAPP_JOIN_TEXT?.trim() || START_TEXT;
    return {
      whatsapp: wa
        ? { href: `https://wa.me/${wa.from.replace(/\D/g, '')}?text=${encodeURIComponent(join)}`, to: wa.from, text: join }
        : null,
      imessage: loop?.handle ? { href: imessageStartHref(loop.handle, START_TEXT), to: loop.handle, text: START_TEXT } : null,
    };
  });

  app.get('/api/personas', async () => ({
    personas: PERSONA_LIST.map((p) => ({ id: p.id, name: p.name, age: p.age, blurb: p.blurb })),
  }));
  app.get('/api/scenarios', async () => ({ scenarios: SCENARIOS }));

  // ---- paid waitlist (Stripe Checkout) ---------------------------------------
  // The number and email are never sent back: the page only needs the place in line.
  const stripeFetch = o.stripeFetch ?? fetch;
  const paymentsDown = () => new HttpError(502, "Payments aren't working right now. Try again in a minute.");
  const stripeCall = async <T>(fn: () => Promise<T>): Promise<T> => {
    try { return await fn(); } catch (err) {
      log(`stripe: ${err instanceof StripeError ? err.message : String(err)}`);
      throw paymentsDown();
    }
  };
  const baseUrlOf = (req: FastifyRequest) => env.PUBLIC_BASE_URL?.trim()
    ? env.PUBLIC_BASE_URL.trim().replace(/\/+$/, '')
    : `${String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim()}://${req.headers.host ?? 'localhost'}`;
  /** Record a paid session against its entry. Only the full early-access price counts. */
  const settle = (s: CheckoutSession): WaitlistEntry | undefined => {
    const entry = waitlist.bySession(s.id) ?? (s.client_reference_id ? waitlist.byId(s.client_reference_id) : undefined);
    if (!entry) { log(`stripe: paid session ${s.id} matches no waitlist entry`); return undefined; }
    if (s.payment_status !== 'paid' || (s.amount_total ?? 0) < EARLY_ACCESS_PENCE || s.currency !== EARLY_ACCESS_CURRENCY) {
      log(`stripe: session ${s.id} not counted (${s.payment_status}, ${s.amount_total} ${s.currency})`);
      return undefined;
    }
    waitlist.attachSession(entry.id, s.id);
    return waitlist.markPaid(entry.id, {
      email: s.customer_details?.email, amount: s.amount_total, currency: s.currency, paymentIntent: s.payment_intent,
    });
  };
  const noPayment = () => new HttpError(404, "We couldn't find that payment.");

  app.post('/api/waitlist/checkout', async (req) => {
    const cfg = stripeConfig(env);
    if (!cfg) throw new HttpError(503, "Payments aren't switched on yet.");
    const b = parse(waitlistBody, req.body);
    const phone = toWaitlistPhone(b.phone);
    if (!phone) throw new HttpError(400, 'Enter your mobile number, like 07700 900123.');
    const { entry, alreadyPaid } = waitlist.start(phone, new Date(), b.channel);
    if (alreadyPaid) return { already: true };
    const session = await stripeCall(() =>
      createCheckoutSession(cfg, { entryId: entry.id, baseUrl: baseUrlOf(req), attempt: entry.sessionIds.length }, stripeFetch));
    if (!session.url) throw paymentsDown();
    waitlist.attachSession(entry.id, session.id);
    return { url: session.url };
  });

  // The success page asks this, so a missed webhook (e.g. no tunnel) never loses a payment.
  app.get('/api/waitlist/checkout/:sessionId', async (req) => {
    const { sessionId } = req.params as { sessionId: string };
    if (!CHECKOUT_SESSION_ID.test(sessionId)) throw noPayment();
    const entry = waitlist.bySession(sessionId);
    if (!entry) throw noPayment();
    if (entry.status === 'paid') return { status: 'paid', position: entry.position };
    if (entry.status === 'refunded') return { status: 'refunded' };
    const cfg = stripeConfig(env);
    if (!cfg) throw new HttpError(503, "Payments aren't switched on yet.");
    const s = await stripeCall(() => retrieveCheckoutSession(cfg, sessionId, stripeFetch));
    const paid = settle(s);
    if (paid?.status === 'paid') return { status: 'paid', position: paid.position };
    return { status: s.status === 'expired' ? 'expired' : 'pending' };
  });

  // Stripe signs the exact bytes it sends, so this route reads the body raw.
  await app.register(async (sub) => {
    sub.removeContentTypeParser('application/json');
    sub.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));
    sub.post('/webhooks/stripe', async (req, reply) => {
      const cfg = stripeConfig(env);
      if (!cfg?.webhookSecret) return reply.code(503).send({ error: 'Stripe webhooks are not set up.' });
      const raw = typeof req.body === 'string' ? req.body : '';
      const sig = req.headers['stripe-signature'];
      if (!verifyStripeSignature(raw, typeof sig === 'string' ? sig : undefined, cfg.webhookSecret)) {
        return reply.code(400).send({ error: 'This request was not signed by Stripe.' });
      }
      let event: { type?: string; data?: { object?: Record<string, unknown> } };
      try { event = JSON.parse(raw); } catch { return reply.code(400).send({ error: 'That request was not valid JSON.' }); }
      const obj = event.data?.object ?? {};
      const subToken = (obj.metadata as Record<string, unknown> | undefined)?.stash_pay_token;
      if (event.type === 'checkout.session.completed' && obj.mode === 'subscription' && typeof subToken === 'string') {
        await o.onSubscriptionPaid?.(subToken);
        log('stripe: Stash subscription paid');
      } else if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
        const e = settle(obj as unknown as CheckoutSession);
        if (e) log(`stripe: waitlist entry ${e.id} paid, place ${e.position}`);
      } else if (event.type === 'charge.refunded' && obj.refunded === true && typeof obj.payment_intent === 'string') {
        const e = waitlist.markRefunded(obj.payment_intent);
        if (e) log(`stripe: waitlist entry ${e.id} refunded`);
      }
      return { received: true };
    });
  });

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

  app.post<{ Params: { id: string } }>('/api/users/:id/imessage', async (req) => {
    const b = parse(whatsappBody, req.body);
    userOr404(req.params.id);
    await run(() => handlers.setIMessage(req.params.id, b.on));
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

  // ---- LoopMessage (iMessage) webhook ----------------------------------------
  // LoopMessage sends the Authorization header set in its dashboard; it must equal
  // LOOPMESSAGE_WEBHOOK_SECRET. Anything that isn't for Stash still gets a 200,
  // or LoopMessage retries it up to 30 times.
  const seen = createSeenIds();
  app.post(LOOP_WEBHOOK_PATH, async (req, reply) => {
    const cfg = loopConfig(env);
    if (!cfg || !verifyLoopWebhook(cfg.webhookSecret, req.headers.authorization)) {
      return reply.code(403).send({ error: 'This request was not sent by LoopMessage.' });
    }
    const ev = parseLoopWebhook(req.body);
    if (!seen.first(ev.webhookId)) return { ok: true };
    if (ev.type === 'failed') {
      recordFailureByProviderId(store, ev.messageId, `iMessage didn't deliver this${ev.errorCode ? ` (code ${ev.errorCode})` : ''}.`);
      log(`imessage delivery failed for ${ev.messageId}${ev.errorCode ? ` (code ${ev.errorCode})` : ''}`);
      return { ok: true };
    }
    if (ev.type === 'ignore') return { ok: true };
    if (!imessageAllowList(env).includes(ev.phone)) return { ok: true }; // not on the allow-list: ignored

    const work = Promise.resolve()
      .then(() => handlers.inbound({ phone: ev.phone, text: ev.text, channel: 'imessage' }))
      .catch((err) => { log(`imessage inbound failed: ${err instanceof Error ? err.message : String(err)}`); });
    let timer: NodeJS.Timeout | undefined;
    const cap = new Promise<void>((resolve) => { timer = setTimeout(resolve, o.webhookWaitMs ?? 10_000); });
    await Promise.race([work, cap]);
    clearTimeout(timer);
    return { ok: true };
  });

  o.register?.(app);
  return app;
}

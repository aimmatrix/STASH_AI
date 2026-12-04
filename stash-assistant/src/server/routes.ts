// HTTP API + pages (PLAN.md sections 4, 9.2, 11 and 12.4). All JSON in/out; every error is
// `{ error: '<one plain sentence>' }`. Business logic lives behind AppHandlers.
//
// ROUTE TABLE (Phase 3 task 3.1). Every route belongs to exactly one group; a new route must be added here.
//
//   PUBLIC (always on; no user data)
//     GET  /api/health                       ok, status, version; the detail only with the HEALTH_SECRET header (hardening D2)
//     GET  /assets/*                         static files (the panel's own scripts excepted)
//     GET  /waitlist                         the paid-waitlist page        } R5-6: only with WAITLIST_CHECKOUT_ENABLED=1; off, the usual
//     POST /api/waitlist/checkout            opens Stripe Checkout         }   404 (founders come from the Payment Link's buyers only)
//     GET  /api/waitlist/checkout/:sessionId place in line for a session  }
//     GET  /link/:token, /link/:token/back, the TrueLayer redirect path, GET /pay/:token   (server/linkRoutes.ts; the token is the key;
//          /billing/:token, /billing/back, /protect/later   with these, rate limited per address together: LINK_PAGE_PER_IP)
//     Every answer that is not HTML carries nosniff and Cache-Control no-store unless its route set its own (the onSend hook below).
//     Per-address limits count an IPv6 caller by its /64 (server/rateLimit.ts addressKey).
//     GET  /verify/:token, POST /verify/:token/options, POST /verify/:token/result      (server/verifyRoutes.ts, PASSKEY_ENABLED=1 only;
//                                            registered from linkRoutes; the token is the key, rate limited per IP, same-origin JSON POSTs)
//     POST /api/signup                       the public sign-up (task 8.2): rate limited per IP and per phone, SIGNUP_BODY_LIMIT,
//     OPTIONS /api/signup                    SIGNUP_ALLOWED_ORIGINS (CORS); the same answer for everyone, never a user id
//
//   WEBHOOK (always on; the provider's signature is checked first, a bad or missing one changes nothing)
//     POST /webhooks/twilio                  X-Twilio-Signature, HMAC-SHA1 over the public URL + sorted params
//     POST /webhooks/loopmessage             shared secret in the Authorization header   (scheme UNVERIFIED, see below)
//                                            MEDIA_ENABLED=1 (task 9.4): both also read pictures; a message with pictures and no
//                                            text then reaches the brain (only through the 'brain' door), the pictures fetched in
//                                            memory by media/fetch.ts. Unset: pictures are not read, a picture-only message is dropped.
//     POST /webhooks/stripe                  Stripe-Signature, HMAC-SHA256 over `t.rawBody`, 5 minute tolerance
//     POST /webhooks/fena                    Fena consent events. UNSIGNED, so the body is never believed: only its consent id is
//                                            read, the status is read again from Fena's API with our key, and only logged. Changes nothing.
//
//   ADMIN (NOT REGISTERED unless SIMULATOR=1; even then the admin secret is needed; see server/adminAuth.ts. A POST a browser says came
//          from another page, a sibling site included, is refused: fromAnotherSite)
//     GET  /  and  GET /chat                 the sign-up simulator page and the control panel
//     GET  /assets/app.js, /assets/onboard.js   the panel's scripts (cookie or header)
//     POST /admin/login                      trades the secret for the panel cookie (the one admin route that is not behind the guard)
//     GET  /api/start-links  /api/personas  /api/scenarios
//     POST /api/onboard  /api/sim/inbound  /api/scenario  /api/reset
//     GET  /api/users  /api/users/:id/state  /api/users/:id/thread
//     POST /api/users/:id/whatsapp  /api/users/:id/imessage
//     GET  /api/clock   POST /api/clock
//     GET  /api/stream                       (server-sent events; the panel cookie carries the secret, never the URL)
//     POST /pay/:token/test                  the "pretend I paid" button (server/linkRoutes.ts, same rule)
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import formbody from '@fastify/formbody';
import { ZodError, z } from 'zod';
import { isQuietHours, toIsoDay } from '../clock';
import { errorName } from '../log';
import { PERSONA_LIST } from '../fixtures/personas';
import { dropTrunkZero, normaliseEmail, normalisePhone } from '../store/store';
import { TEXT_FIRST_LINE } from '../copy/linking';
import { betaSignupNote } from '../copy/replies';
import { displayName } from '../copy/format';
import { BANK_IN_CHAT } from '../brain/onboard';
import { betaOpen } from '../billing/founders';
import { COUNTRIES, countryOpen, isUkMobile, JOIN_UK_ONLY_LINE } from '../bank/countries';
import {
  imessageStartHref, loopConfig, parseLoopWebhook, sendIMessage, verifyLoopWebhook,
} from '../transport/loopmessage';
import { recordFailureByProviderId, threadLength } from '../transport/outbox';
import { recordReaction } from '../transport/replyTo';
import { claimText, finishedText } from './dedupe';
import { maskUserId } from '../log';
import { TWILIO_STATUS_PATH, sendWhatsApp, twilioConfig, twilioFailedStatus, twilioMedia, twilioMediaAuth, verifySignature } from '../transport/twilio';
import { featureOn } from '../features';
import { IMESSAGE_READY_CAP_MS, IMESSAGE_TYPING_HOLD_MS, LOOP_NO_RECENT_CHAT, reactIMessage, reactWhatsApp, typingIMessage, typingWhatsApp, typingWhile, WHATSAPP_TYPING_MS, type CallOpts } from '../transport/presence';
import { pickReaction, REACTION_EMOJI } from '../brain/reaction';
import { capInboundText } from '../brain/promptGuard';
import { isCommandText, isDeleteAskText, isOptOutInput, isStopText } from '../brain/stop';
import { IMESSAGE_EMAIL_LINE } from '../copy/turn';
import { MAX_IMAGES, MAX_IMAGE_BYTES, decodeSimImage, fetchMedia, type MediaFetchResult } from '../media/fetch';
import { SCENARIOS } from '../types';
import type { Channel, Clock, CountryCode, InboundMessage, IsoTime, ScenarioId, Store, ThreadItem, UserView } from '../types';
import { ADMIN_LOGIN_PATH, adminSecretProblem, createAdminAuth, simulatorOn } from './adminAuth';
import {
  DOOR_LINES_PER_DAY, DOOR_LINE_PER_PHONE, FENA_HOOK_LOOKUPS, INBOUND_PER_SENDER, SIGNUP_BODY_LIMIT, SIGNUP_PER_IP, SIGNUP_PER_PHONE, WAITLIST_PER_IP,
  WAITLIST_PER_PHONE, createRateLimiter,
} from './rateLimit';
import {
  admitInbound, appAllowList, doorLine, listedByHand, openDoorLetsIn, waitlistPageUrl, type InboundDoor, type InboundInput, type InboundPhotos,
} from './inbound';
import { trustProxyFn } from './proxy';
import { createReplayGuard } from './replayGuard';
import { fenaConfig, fenaWebhookConsentId, fetchConsentStatus } from '../bank/fena';
import { BILLING_EVENT_TYPES, type StripeEvent } from '../billing/stripeEvents';
import { attachSse, inboundToItem, outboundToItem } from './sse';
import { buildHealth, type TickerStatus } from './health';
import {
  CHECKOUT_SESSION_ID, EARLY_ACCESS_CURRENCY, EARLY_ACCESS_PENCE, createCheckoutSession, refundPaymentAtStripe, retrieveCheckoutSession,
  stripeConfig, stripeWhy, verifyStripeSignature, type CheckoutSession, type Fetch,
} from './stripe';
import { createWaitlist, toWaitlistPhone, waitlistCheckoutOn, type Waitlist, type WaitlistEntry } from './waitlist';
import { createHolding, waitlistMode, type WaitlistApp } from '../waitlist/holding';
import { waitlistSignupNote } from '../copy/waitlist';
import { adminPageHeaders, fallbackPageHeaders, HSTS_VALUE, hstsOn, publicBaseUrl, waitlistPageHeaders } from './pageHeaders';
import { sendDeadLink } from './deadLink';
import { HEALTH_SECRET_HEADER, healthDetailAllowed } from './health';
import { createSecurityCounters, useSecurityCounters } from './securityCounters';
import { countOp } from '../opsCounters';
import { isAcceptedReport, loopConfirm } from '../transport/loopConfirm';

export interface AppHandlers {
  onboard(i: { name: string; phone: string; personaId: string; consent: boolean; channel: Channel; email?: string }): Promise<{ userId: string }>;
  /** `photos` only with MEDIA_ENABLED=1 and at least one picture (task 9.4, server/inbound.ts InboundInput). */
  inbound(i: InboundInput): Promise<void>;
  view(userId: string): UserView;
  scenario(userId: string, id: ScenarioId): Promise<string | void>; // optional one-line note for the panel
  setClock(iso: IsoTime): Promise<void>;
  advanceClock(minutes: number): Promise<void>;
  reset(userId?: string): Promise<void>;
  setWhatsApp(userId: string, on: boolean): void;
  setIMessage(userId: string, on: boolean): void;
  /**
   * Waitlist holding mode only (WAITLIST_MODE=1): "delete my data" and the answer to its ask, from a number that has an account. Runs ONLY
   * the brain's delete step (server/inbound.ts receiveHoldingDelete), never the rest of the brain and never a model. Absent: such a
   * request only opts the number out and nothing is sent (waitlist/holding.ts).
   */
  holdingDelete?(i: { phone: string; text: string; channel: 'whatsapp' | 'imessage' }): Promise<'deleted' | 'kept'>;
  /**
   * Hardening A2 (LLM-12): a person with an account went past INBOUND_PER_SENDER. Sends the one "slow down" line (server/inbound.ts
   * receiveSlowDown), at most once per window per number (the route decides that). Absent: the extra texts are dropped silently, as before.
   */
  slowDown?(i: { phone: string; channel: 'whatsapp' | 'imessage' }): Promise<void>;
}

export interface BuildServerOptions {
  store: Store;
  clock: Clock;
  handlers: AppHandlers;
  env: Record<string, string | undefined>;
  webDir: string;
  /** Whether an LLM is configured; only shown on /api/health. */
  llm?: boolean;
  /** What /api/health reports beyond the settings it can read itself (src/server/health.ts). */
  health?: {
    /** The git commit or package version. Default 'unknown'. */
    version?: string;
    /** Which clock the server runs on, shown as "real" or "virtual". Default: "real" when a ticker runs, else "virtual". */
    clock?: 'real' | 'virtual';
    /** The real-time ticker, when one runs. Absent: the virtual clock, nothing ticks by itself. */
    ticker?: TickerStatus | null;
    /** Which bank providers are configured (booleans only). */
    bank?: { truelayer: boolean; mono: boolean };
    /** Hardening D7: the in-process counters, shown only on the detailed view (HEALTH_SECRET). */
    counters?: () => Record<string, number>;
    /** Gemini move: today's model calls, tokens and estimated cost (brain/modelQuota.ts usageToday), detailed view only. Numbers only. */
    modelToday?: () => unknown;
  };
  /** Longest a messaging webhook waits for the brain before answering (Twilio and LoopMessage give up at 15s). */
  webhookWaitMs?: number;
  /** iMessage: how long the reply waits once the typing bubble is up (default IMESSAGE_TYPING_HOLD_MS; tests pass 0). */
  typingHoldMs?: number;
  log?: (line: string) => void;
  /** Hears each `security:` operator line (server/securityCounters.ts WATCH_LINES) as well as the log: the alerts (server/alerts.ts). */
  onSecurityLine?: (line: string) => void;
  /** Waitlist store; defaults to data/waitlist.json beside webDir. */
  waitlist?: Waitlist;
  /** fetch used for Stripe calls (tests pass a fake; nothing in tests reaches the network). */
  stripeFetch?: Fetch;
  /** Extra routes (bank linking and payment pages, server/linkRoutes.ts). */
  register?: (app: FastifyInstance) => void;
  /**
   * Every signed subscription event (checkout completed, subscription created / updated / deleted, invoice paid / payment failed, charge
   * refunded) after the signature and replay checks (task 5.2: billing/stripeEvents.ts decides what each one means). A throw is logged by
   * name only and answered 200: the replay guard has recorded the id, so a retry would be dropped anyway.
   */
  onStripeEvent?: (event: StripeEvent) => Promise<unknown>;
  /**
   * LEGACY hook, called for a subscription checkout that carries the pay token (by the pay token in its metadata and the user id in
   * client_reference_id). It checks nothing: production wiring uses onStripeEvent, which does. Kept for the two route tests that use it.
   */
  onSubscriptionPaid?: (payToken: string, userId?: string) => Promise<void>;
  /** Wall-clock milliseconds for rate limits and the replay memory (tests pass a fake they move by hand). Default Date.now. */
  now?: () => number;
  /**
   * fetch for the one-line answers to numbers Stash does not let in (task 8.2), which have no account and so no sender of their own.
   * Default the global fetch; tests pass a fake (nothing in tests reaches the network).
   */
  providerFetch?: typeof fetch;
  /** fetch for the pictures people send (task 9.4, MEDIA_ENABLED=1). Default providerFetch; tests pass a fake. */
  mediaFetch?: typeof fetch;
}

/** Files under /assets that belong to the simulator / panel: served only to an admin, and only with SIMULATOR=1. */
const PANEL_ASSETS = ['app.js', 'onboard.js', 'chat.html', 'onboard.html'];

const EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>';
const WEBHOOK_PATH = '/webhooks/twilio';
const LOOP_WEBHOOK_PATH = '/webhooks/loopmessage';
/** What a new person sends to start, unless the WhatsApp sandbox needs its join code. */
const START_TEXT = 'Hi Stash';

/** The "open a chat with Stash" link for one app, or null when that app is not set up. */
function startLink(env: Record<string, string | undefined>, app: Channel): { href: string; to: string; text: string } | null {
  if (app === 'whatsapp') {
    const wa = twilioConfig(env);
    const join = env.TWILIO_WHATSAPP_JOIN_TEXT?.trim() || START_TEXT;
    return wa ? { href: `https://wa.me/${wa.from.replace(/\D/g, '')}?text=${encodeURIComponent(join)}`, to: wa.from, text: join } : null;
  }
  const loop = loopConfig(env);
  return loop?.handle ? { href: imessageStartHref(loop.handle, START_TEXT), to: loop.handle, text: START_TEXT } : null;
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const unknownUser = () => new HttpError(404, 'We could not find that user.');
const tooManyTries = () => new HttpError(429, 'That is too many tries. Please wait a little and try again.');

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
/** Base64 of one MAX_IMAGE_BYTES picture, with room for a data: prefix. */
const SIM_IMAGE_CHARS = Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64;
/** The simulator's body limit with MEDIA_ENABLED=1: MAX_IMAGES pictures plus the text. Without the flag the route keeps the default. */
const SIM_MEDIA_BODY_LIMIT = MAX_IMAGES * SIM_IMAGE_CHARS + 64 * 1024;
const simImage = z.object({
  data: z.string({ error: need('the picture as base64') }).min(1, need('the picture as base64')).max(SIM_IMAGE_CHARS, 'That picture is too big.'),
  contentType: z.string().max(100).optional(),
});
/**
 * The simulator's inbound with MEDIA_ENABLED=1 (task 9.4): the text may be empty when a picture comes with it. One picture (`image`)
 * or up to MAX_IMAGES (`images`), base64. They are decoded in memory, handed to the brain and never stored.
 */
const simInboundMediaBody = z.object({
  userId: id('a user'),
  text: z.string().max(1600, 'That message is too long.').optional(),
  image: simImage.optional(),
  images: z.array(simImage).max(MAX_IMAGES, `Send at most ${MAX_IMAGES} pictures.`).optional(),
}).refine((b) => (b.text ?? '').trim().length > 0 || b.image !== undefined || (b.images?.length ?? 0) > 0, need('a message'));

/** The simulator's pictures as an InboundPhotos: decoded (size and magic bytes, media/fetch.ts) in memory, nothing fetched. */
function simPhotos(items: z.infer<typeof simImage>[]): InboundPhotos | undefined {
  if (items.length === 0) return undefined;
  const decoded = items.map((it) => decodeSimImage(it.data));
  const loaded: MediaFetchResult = { images: [], refused: [] };
  decoded.forEach((d, index) => { if (d.ok) loaded.images.push(d.image); else loaded.refused.push({ index, why: d.why }); });
  return {
    // Never a data: URL: the picture is named by its place only.
    media: items.map((it, k) => {
      const d = decoded[k];
      return { url: `simulator:${k + 1}`, contentType: d.ok ? d.image.contentType : (it.contentType ?? '').trim().toLowerCase().slice(0, 100) };
    }),
    loadImages: async () => loaded,
  };
}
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
// The public sign-up form (task 8.2). Unknown keys (a userId, a personaId) are dropped: only these reach onboarding.
const signupBody = z.object({
  name: text('your name', 80),
  phone: text('your phone number', 40),
  email: text('your email', 254),
  app: z.enum(['whatsapp', 'imessage'], { error: 'Choose iMessage or WhatsApp.' }),
  // CA and US are read here but refused below unless NORTH_AMERICA_BANKS_ENABLED=1 (the same message as any other country).
  country: z.enum(['GB', 'NG', 'CA', 'US'], { error: 'Choose the country you bank in.' }),
  consent: z.literal(true, { error: 'Tick the box so Stash can message you.' }),
});

/**
 * The number as E.164 from the form: a national number ("07700 900123", "0803 123 4567") takes the chosen country's code; a number
 * already written with + or 00 is kept. Anything else is returned as typed and fails the E.164 check (FAIL-SAFE: never guessed).
 */
export function signupPhone(raw: string, country: CountryCode): string {
  const s = raw.trim().replace(/^whatsapp:/i, '').replace(/[\s().-]/g, '');
  if (s.startsWith('+')) return dropTrunkZero(s); // hardening B10 (DAT-10): '+44 (0)7700…' is '+447700…'
  if (s.startsWith('00')) return dropTrunkZero(`+${s.slice(2)}`);
  // Canada and the US (NORTH_AMERICA_BANKS_ENABLED): ten digits, or eleven starting 1 ('(416) 555-0123', '1 416 555 0123').
  if ((country === 'CA' || country === 'US') && /^1?\d{10}$/.test(s)) return `+1${s.slice(-10)}`;
  if (/^0\d+$/.test(s)) return `+${COUNTRIES[country].dial}${s.slice(1)}`;
  return s;
}

/** SIGNUP_ALLOWED_ORIGINS: a comma list of site origins (https://stashai.co.uk). `*` and anything that is not an http(s) origin is skipped. */
export function signupOrigins(env: Record<string, string | undefined>): Set<string> {
  const out = new Set<string>();
  const add = (raw: string | undefined) => {
    const v = raw?.trim();
    if (!v || v === '*') return;
    try {
      const u = new URL(v);
      if (u.protocol === 'https:' || u.protocol === 'http:') out.add(u.origin);
    } catch { /* not an origin: skipped */ }
  };
  for (const part of (env.SIGNUP_ALLOWED_ORIGINS ?? '').split(',')) add(part);
  add(env.PUBLIC_BASE_URL); // this server's own pages
  return out;
}
/**
 * True when a browser says this request was sent by a page on another origin: Sec-Fetch-Site anything but same-origin / none (every
 * current browser sends it, and a page cannot set it), else, for an older browser, an Origin whose host is not the one asked (the
 * address the panel was opened at; never PUBLIC_BASE_URL, so a demo opened at its host's own address still works). No header at all
 * (a script, curl) is not a browser page and is not refused here.
 */
export function fromAnotherSite(req: FastifyRequest): boolean {
  const site = req.headers['sec-fetch-site'];
  if (typeof site === 'string' && site !== '') return site !== 'same-origin' && site !== 'none';
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || origin === '') return false;
  try { return new URL(origin).host !== String(req.headers.host ?? ''); } catch { return true; } // 'null' or junk: not this page
}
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
  const now = o.now ?? Date.now;
  // The simulator and every admin route exist only with SIMULATOR=1 AND a usable ADMIN_SECRET. A half-set
  // server does not start: that is safer than one that starts open.
  const simulator = simulatorOn(env);
  if (simulator) {
    const problem = adminSecretProblem(env);
    if (problem) throw new Error(problem);
  }
  const admin = simulator ? createAdminAuth(env, { now }) : null;
  const replay = createReplayGuard(store, now);
  // Security run S5.4 (SECURITY_WATCH_ENABLED=1 only; unset, these count nothing and write nothing): the server's counters, which the page
  // routes registered from linkRoutes reach through server/securityCounters.ts.
  const watch = createSecurityCounters({ env, now, log: (line) => { log(line); try { o.onSecurityLine?.(line); } catch { /* an alert sink never breaks a request */ } } });
  useSecurityCounters(watch);
  const signupByIp = createRateLimiter({ ...SIGNUP_PER_IP, now, byAddress: true });
  const signupByPhone = createRateLimiter({ ...SIGNUP_PER_PHONE, now });
  const waitlistByIp = createRateLimiter({ ...WAITLIST_PER_IP, now, byAddress: true });
  const waitlistByPhone = createRateLimiter({ ...WAITLIST_PER_PHONE, now });
  const inboundBySender = createRateLimiter({ ...INBOUND_PER_SENDER, now });
  // Hardening A2 (LLM-12): one "slow down" line per number per window, never one per dropped text.
  const slowDownBySender = createRateLimiter({ limit: 1, windowMs: INBOUND_PER_SENDER.windowMs, now });
  const tooFast = (door: InboundDoor, app: 'whatsapp' | 'imessage', phone: string): void => {
    log(`inbound rate limit: dropped ${app === 'whatsapp' ? 'a whatsapp' : 'an imessage'} text`);
    countOp('rateLimited'); // hardening D7
    if (door !== 'brain' || !handlers.slowDown || !slowDownBySender.take(phone).ok) return;
    void handlers.slowDown({ phone, channel: app }).catch((err) => { log(`slow down line failed (${errorName(err)})`); });
  };
  const doorLineByPhone = createRateLimiter({ ...DOOR_LINE_PER_PHONE, now });
  const doorLinesAll = createRateLimiter({ ...DOOR_LINES_PER_DAY, now });
  const providerFetch = o.providerFetch ?? fetch;
  // Task 9.4: pictures in, only with MEDIA_ENABLED=1. FAIL-SAFE: unset or anything but '1' leaves every route exactly as before.
  const mediaOn = featureOn(env, 'MEDIA_ENABLED');
  const mediaFetch = o.mediaFetch ?? providerFetch;
  // Waitlist holding mode (task 8.9, WAITLIST_MODE=1; admitInbound gives the door 'holding'). It never waits: the webhook answers 200 at
  // once, and the reply is claimed in the ledger before the provider is asked, so a provider retry or a second text cannot send it twice.
  const holding = createHolding({
    store, clock, env, fetchImpl: providerFetch, log,
    accountDelete: handlers.holdingDelete ? (i) => handlers.holdingDelete!(i) : undefined,
  });
  /**
   * Production readiness R5-11: sends that run after the webhook has its answer and are not a turn (the holding reply, a door line): the
   * server's close waits for them (an onClose hook below, inside the shutdown budget), so a deploy does not cut one off mid-send.
   */
  const sideJobs = new Set<Promise<unknown>>();
  const trackOnClose = <T>(p: Promise<T>): Promise<T> => {
    sideJobs.add(p);
    void p.then(() => sideJobs.delete(p), () => sideJobs.delete(p));
    return p;
  };
  const runHolding = (app: WaitlistApp, phone: string, text: string): void => {
    void trackOnClose(holding.receive({ app, phone, text })).catch((err) => { log(`waitlist holding on ${app} failed (${errorName(err)})`); });
  };
  // The typing bubble and a reaction on the person's text (TYPING_ENABLED=1 / REACTIONS_ENABLED=1, transport/presence.ts). Only for a
  // text that goes to the brain from a known person who has not opted out, and never for STOP / START / HELP / DELETE or a text while a
  // delete is being confirmed. Both are fire-and-forget: a slow or failing provider never delays the reply or the webhook's 200.
  const typingOn = featureOn(env, 'TYPING_ENABLED');
  const reactionsOn = featureOn(env, 'REACTIONS_ENABLED');
  /**
   * Starts the bubble and the reaction for one text. Returns `ready` (start the reply after it: at most TYPING_READY_CAP_MS) and
   * `finish` (call when the reply is done, to stop the bubble's repeats). Off, or not for this text: ready at once, nothing sent.
   */
  const presence = (p: { app: Channel; phone: string; messageId: string; text: string }): { ready: Promise<void>; finish: () => void; active?: true } => {
    const none = { ready: Promise.resolve(), finish: () => {} };
    if ((!typingOn && !reactionsOn) || !p.messageId) return none;
    const state = store.findByPhone(p.phone);
    if (!state || state.profile.stopped || isOptOutInput(state, p.text) || isCommandText(p.text)) return none;
    const userId = state.profile.userId;
    // Hardening D10: the thread's length counts trimmed messages (threadLength), so a trim at the reply never hides that it went.
    const sentBefore = threadLength(state).outbox;
    // A message has gone to them since this text came in (the reply, or the first of several): no more bubbles after it.
    const replied = () => { const now = store.get(userId); return (now ? threadLength(now).outbox : sentBefore) !== sentBefore; };
    let finish: () => void = () => {};
    const ended = new Promise<void>((resolve) => { finish = resolve; });
    const fail = (what: string) => (r: { error?: string }) => { log(`${p.app} ${what}: not shown (${r.error ?? 'error'})`); };
    const reaction = reactionsOn ? pickReaction(p.text) : null;
    let ready = Promise.resolve();
    if (p.app === 'imessage') {
      const cfg = loopConfig(env);
      if (!cfg) return none;
      // The tapback goes first: it is a message from Stash, so it can open the "two-way in the last 5 minutes" window LoopMessage
      // wants before it shows a bubble (code 510). A 510 is tried once more after the tapback lands; with no tapback, once is all.
      const reacted = reaction
        ? reactIMessage(cfg, p.phone, p.messageId, reaction, providerFetch).then((r) => { if (!r.ok) fail('reaction')(r); return r.ok; })
        : Promise.resolve(false);
      const show = async (c: CallOpts) => {
        const r = await typingIMessage(cfg, p.messageId, 15, providerFetch, c);
        if (r.ok || r.code !== LOOP_NO_RECENT_CHAT || !(await reacted) || c.signal?.aborted) return r;
        return typingIMessage(cfg, p.messageId, 15, providerFetch, c);
      };
      // A 15-second bubble, shown again every 12 seconds while the reply is worked on, 3 times at most. LoopMessage hides it when the
      // reply goes, so the reply waits a moment once it is up (IMESSAGE_TYPING_HOLD_MS), or a quick reply hides it before it is seen.
      if (typingOn) ready = typingWhile(ended, show, { everyMs: 12_000, maxShows: 3, onFail: fail('typing'), replied, holdMs: o.typingHoldMs ?? IMESSAGE_TYPING_HOLD_MS, readyCapMs: IMESSAGE_READY_CAP_MS });
      return { ready, finish, active: true };
    }
    const cfg = twilioConfig(env);
    if (!cfg) return none;
    // WhatsApp hides the bubble after 25 seconds, so it is shown again just before that, twice at most.
    if (typingOn) ready = typingWhile(ended, (c) => typingWhatsApp(cfg, p.messageId, providerFetch, c), { everyMs: WHATSAPP_TYPING_MS - 3_000, maxShows: 2, onFail: fail('typing'), replied });
    if (reaction) void reactWhatsApp().then((r) => { if (!r.ok) log(`whatsapp reaction ${REACTION_EMOJI[reaction]}: not sent (${r.error})`); });
    return { ready, finish, active: true };
  };

  /**
   * Transport part A at the webhook door, before the typing bubble (server/dedupe.ts claimText): 'duplicate' to drop it now, or this
   * text's claim: `token` resolves to the claim to run, or null when it waited for the same text's turn and that turn was answered.
   * `replyTo`: the provider id of the message it is an inline reply to (part of the fingerprint). Null for a number with no account.
   */
  const claimAtDoor = (phone: string, text: string, media: InboundMessage['media'], channel: Channel, replyTo: string | undefined): { userId: string; token: Promise<string | null> } | 'duplicate' | null => {
    const who = store.findByPhone(phone);
    if (!who) return null;
    const c = claimText({ store, userId: who.profile.userId, text, channel, media: media ?? [], ...(replyTo ? { replyTo } : {}), now: clock.now(), log });
    return c === null ? 'duplicate' : { userId: who.profile.userId, token: Promise.resolve(c) };
  };

  /**
   * Production readiness R7-1: the control panel's send switches (flags.sendToWhatsApp / sendToIMessage) were set once, at sign-up, for
   * the app the person picked, so someone who signed up on WhatsApp and texts from iMessage (or the reverse) got silence. A person let in
   * at the door who texts on an app whose provider is set up (the webhook proves it) has that app's switch turned on: their first text on
   * it is the opt-in the trust rule already relies on. DECISION: a switch the operator turned OFF by hand on the control panel
   * (POST /api/users/:id/whatsapp|imessage with on:false, SIMULATOR=1 only) is kept off; that choice is kept on the record
   * (flags.sendSwitchOffByHand, Builder F), so it survives a restart. "Never set" (sign-up chose the other app) and "set off at sign-up"
   * cannot be told apart in the record, and both are turned on.
   */
  const optInApp = (app: 'whatsapp' | 'imessage', phone: string): void => {
    const who = store.findByPhone(phone);
    if (!who) return;
    const on = app === 'imessage' ? who.flags.sendToIMessage === true : who.flags.sendToWhatsApp === true;
    if (on || who.flags.sendSwitchOffByHand?.[app]) return;
    if (app === 'imessage') who.flags.sendToIMessage = true; else who.flags.sendToWhatsApp = true;
    store.put(who);
    log(`${app} send switch turned on for ${maskUserId(who.profile.userId)}: they texted Stash on it`);
  };

  /**
   * The work for one webhook text once it is through the door: (for the brain) wait out a claim on the same text, show the typing bubble,
   * run it, and release a claim its turn never finished (as not kept: the same words again then run). finishedText acts only on this
   * text's own claim, and only if nothing finished it already. The promise never rejects.
   */
  const doorWork = (o2: {
    claim: { userId: string; token: Promise<string | null> } | null; viaBrain: boolean; app: 'whatsapp' | 'imessage'; phone: string; messageId: string; text: string;
    run: (claimed: string | undefined, ready?: Promise<void>) => Promise<unknown>; failed: string;
  }): Promise<void> => (o2.claim?.token ?? Promise.resolve(undefined))
    .then(async (token) => {
      if (token === null) return; // the same text, answered while this one waited
      const pres = o2.viaBrain ? presence({ app: o2.app, phone: o2.phone, messageId: o2.messageId, text: o2.text }) : { ready: Promise.resolve(), finish: () => {} };
      try {
        // Production readiness R5-4: the text takes its place in the person's lane NOW, in the order it came in; the bubble's wait (a
        // network call of varying length) is awaited inside the lane (server/inbound.ts handleOne), so it can never reorder two texts.
        await o2.run(token, 'active' in pres && pres.active ? pres.ready : undefined);
      } finally {
        pres.finish();
        if (o2.claim && token) finishedText(store, o2.claim.userId, token, false);
      }
    })
    .catch((err) => { log(`${o2.failed} (${errorName(err)})`); });
  /** LOOP_SHAPE_LOG=1: one line per thread or reaction webhook with its KEYS and ids only (never words), to confirm the real shape live. */
  const shapeLog = env.LOOP_SHAPE_LOG === '1';
  const logLoopShape = (body: unknown): void => {
    const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const thread = b.thread && typeof b.thread === 'object' ? b.thread as Record<string, unknown> : null;
    if (!thread && b.event !== 'message_reaction') return;
    const idsOf = (o: Record<string, unknown>) => Object.entries(o).filter(([k, v]) => /id$/i.test(k) && typeof v === 'string').map(([k, v]) => `${k}=${String(v).slice(0, 64)}`);
    log(`loopmessage shape: event=${String(b.event ?? '')} keys=[${Object.keys(b).join(',')}] ids=[${idsOf(b).join(',')}]${thread ? ` thread.keys=[${Object.keys(thread).join(',')}] thread.ids=[${idsOf(thread).join(',')}]` : ''}`);
  };

  const waitlist = o.waitlist ?? createWaitlist({ file: join(dirname(webDir), 'data', 'waitlist.json'), onWarn: log });
  const checkoutOn = waitlistCheckoutOn(env); // R5-6
  // Behind a tunnel or proxy every request comes from one address; TRUST_PROXY=<hops> makes the rate limits use the address the
  // last trusted proxy saw (server/proxy.ts). Never the left-most X-Forwarded-For: the caller writes that one. Off by default.
  // Hardening D2 (live probe 8.1): a token far longer than any real one reaches its route (which answers the one dead-link page) instead of
  // the framework's own 414. Node's header limit (16 KB) still caps the whole request line.
  const app = fastify({ logger: false, bodyLimit: 256 * 1024, trustProxy: trustProxyFn(env.TRUST_PROXY), maxParamLength: 16 * 1024 });

  await app.register(formbody);
  app.addHook('onClose', async () => { await Promise.allSettled([...sideJobs]); }); // R5-11
  // Security run S5.3 (always on; brief rule 2 names it): every HTML page carries the shared header set (server/pageHeaders.ts). A route
  // that sets its own (split, verify, and the link pages once they use linkPageHeaders) keeps it; every other HTML answer gets the set for
  // its page: the waitlist, the admin pages, or the strict fallback (no script at all). Never a page body, so out/ is unchanged.
  const pagesBase = publicBaseUrl(env);
  let waitlistFile: { mtimeMs: number; headers: Record<string, string> } | null = null;
  /** The waitlist page's set, made from the file we ship (its inline import map and style by hash), remade when the file changes. */
  const waitlistHeaders = (): Record<string, string> => {
    const file = join(webDir, 'waitlist.html');
    try {
      const mtimeMs = statSync(file).mtimeMs;
      if (!waitlistFile || waitlistFile.mtimeMs !== mtimeMs) waitlistFile = { mtimeMs, headers: waitlistPageHeaders(pagesBase, readFileSync(file, 'utf8')) };
      return waitlistFile.headers;
    } catch {
      return fallbackPageHeaders(pagesBase); // FAIL-SAFE: a page we cannot read gets the strictest set
    }
  };
  app.addHook('onSend', async (req, reply, payload) => {
    // Hardening D2 (live probe 8.1): HSTS on EVERY answer from an https server (JSON 404s and redirects included), not only HTML pages.
    if (hstsOn(pagesBase) && reply.getHeader('strict-transport-security') === undefined) reply.header('Strict-Transport-Security', HSTS_VALUE);
    if (!/^text\/html\b/i.test(String(reply.getHeader('content-type') ?? ''))) {
      // Security audit (HTTP edge; always on, never a body): every answer that is not HTML (JSON, TwiML, a redirect) is never cached and
      // never sniffed as something else. Some carry a person's data or a token: the admin API, the place in line for a session id, a
      // redirect to a bank or to Stripe. A header the route set itself is kept (/assets/* keeps its 'no-cache').
      if (reply.getHeader('x-content-type-options') === undefined) reply.header('X-Content-Type-Options', 'nosniff');
      if (reply.getHeader('cache-control') === undefined) reply.header('Cache-Control', 'no-store');
      return payload;
    }
    if (reply.getHeader('content-security-policy') !== undefined) return payload;
    const route = req.routeOptions?.url;
    const ok = reply.statusCode === 200;
    const set = ok && route === '/waitlist' ? waitlistHeaders()
      : ok && admin && (route === '/' || route === '/chat') ? adminPageHeaders(pagesBase)
        : fallbackPageHeaders(pagesBase);
    reply.headers(set);
    return payload;
  });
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
    log(`server error: ${errorName(err)}`);
    return reply.code(500).send({ error: 'Something went wrong on our side.' });
  });
  // Hardening round 3 (rig T2 WEB-13): a token page that has no route on this server (/verify/... with PASSKEY_ENABLED off) gets the one
  // shared dead-link page and its no-referrer headers (server/deadLink.ts), never raw JSON.
  // (Production readiness R5-18: /r/, /p/ and /export/ too, so a feature switched off does not show as a different answer.)
  app.setNotFoundHandler((req, reply) => (req.method === 'GET' && /^\/(?:verify|link|pay|billing|s|r|p|export)\//.test(req.url)
    ? sendDeadLink(reply, pagesBase)
    : reply.code(404).send({ error: 'That page does not exist.' })));

  // ---- pages and assets ---------------------------------------------------
  if (existsSync(webDir)) {
    await app.register(fastifyStatic, {
      root: webDir,
      prefix: '/assets/',
      index: false,
      dotfiles: 'ignore',
      cacheControl: false,
      setHeaders: (reply) => { reply.header('Cache-Control', 'no-cache'); },
      // The panel's own scripts are not for the public (a 404, as if they were not there).
      allowedPath: (pathName, _root, request) => {
        if (!PANEL_ASSETS.includes(pathName.replace(/^\/+/, '').toLowerCase())) return true;
        return admin !== null && admin.isAdmin(request);
      },
    });
    const page = (file: string) => (_req: FastifyRequest, reply: FastifyReply) => {
      if (!existsSync(join(webDir, file))) return reply.code(404).send({ error: 'That page does not exist.' });
      return reply.sendFile(file);
    };
    // The waitlist page is public (R5-6: only with WAITLIST_CHECKOUT_ENABLED=1). The sign-up simulator (/) and the control panel (/chat) are admin only.
    if (checkoutOn) app.get('/waitlist', page('waitlist.html'));
    if (admin) {
      app.get('/', { onRequest: admin.guard }, page('onboard.html'));
      app.get('/chat', { onRequest: admin.guard }, page('chat.html'));
    }
  }
  if (admin) app.post(ADMIN_LOGIN_PATH, admin.login);

  // ---- API ------------------------------------------------------------------
  const userOr404 = (userId: string) => {
    const s = store.get(userId);
    if (!s) throw unknownUser();
    return s;
  };
  /** R7-1: the operator's toggle on the control panel, kept on the record (off by hand: a text on that app leaves it off). */
  const markSwitchByHand = (userId: string, app: 'whatsapp' | 'imessage', on: boolean): void => {
    const s = store.get(userId);
    if (!s) return;
    const marks = { ...(s.flags.sendSwitchOffByHand ?? {}) };
    if (on) delete marks[app]; else marks[app] = true;
    if (Object.keys(marks).length > 0) s.flags.sendSwitchOffByHand = marks; else delete s.flags.sendSwitchOffByHand;
    store.put(s);
  };
  const clockState = () => {
    const now = clock.now();
    // LONDON values, for the panel header only (the field names are fixed by the panel and its tests).
    // Each user's own zone drives what Stash actually sends; see timeZoneFor.
    return { now: now.toISOString(), today: toIsoDay(now), quiet: isQuietHours(now) };
  };

  // Public: ok, status and version only (hardening D2, SRV-9). The detail (uptime, which providers are set up, the ticker, the counters)
  // only with the HEALTH_SECRET header (server/health.ts healthDetailAllowed); unset, the detail is never served. It reads settings and
  // asks the store one cheap question; it never calls a provider. 503 when the store or the ticker is unhealthy, either way.
  const startedAt = now();
  app.get('/api/health', async (req, reply) => {
    let storeOk = false;
    try { storeOk = store.ping ? store.ping() === true : true; } catch { storeOk = false; }
    const h = buildHealth({
      now: now(), startedAt, version: o.health?.version ?? 'unknown', storeOk, ticker: o.health?.ticker ?? null,
      clock: o.health?.clock ?? (o.health?.ticker ? 'real' : 'virtual'),
      whatsapp: twilioConfig(env) !== null, imessage: loopConfig(env) !== null, llm: o.llm === true,
      stripe: stripeConfig(env) !== null, truelayer: o.health?.bank?.truelayer === true, mono: o.health?.bank?.mono === true,
    });
    if (!healthDetailAllowed(env, req.headers[HEALTH_SECRET_HEADER])) return reply.code(h.ok ? 200 : 503).send({ ok: h.ok, status: h.status, version: h.version });
    // S5.4 (SECURITY_WATCH_ENABLED=1 only): plain counts for the hour, nothing about a person.
    const counters = o.health?.counters?.();
    // A total that cannot be read leaves the view as it was: metering never breaks the health answer.
    let modelToday: unknown;
    try { modelToday = o.health?.modelToday?.(); } catch { modelToday = undefined; }
    return reply.code(h.ok ? 200 : 503).send({
      ...h, ...(watch.on ? { security: watch.counts() } : {}), ...(counters ? { counters } : {}), ...(modelToday !== undefined ? { modelToday } : {}),
    });
  });

  // ---- paid waitlist (Stripe Checkout) ---------------------------------------
  // The number and email are never sent back: the page only needs the place in line.
  const stripeFetch = o.stripeFetch ?? fetch;
  const paymentsDown = () => new HttpError(502, "Payments aren't working right now. Try again in a minute.");
  const stripeCall = async <T>(fn: () => Promise<T>): Promise<T> => {
    try { return await fn(); } catch (err) {
      log(`stripe call failed: ${errorName(err)}${stripeWhy(err)}`);
      throw paymentsDown();
    }
  };
  const baseUrlOf = (req: FastifyRequest) => env.PUBLIC_BASE_URL?.trim()
    ? env.PUBLIC_BASE_URL.trim().replace(/\/+$/, '')
    : `${String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim()}://${req.headers.host ?? 'localhost'}`;
  /**
   * SRV-3: a payment on a session opened for a number that already held a paid place (or a second session of the same entry paid with a
   * different payment), refunded in full through Stripe. The entry is left exactly as it was. Never throws: a refund Stripe refuses or that
   * times out is an OPERATOR line (refund it by hand), and it is asked for again the next time the success page or Stripe asks.
   */
  const refundRepeat = async (entry: WaitlistEntry, s: CheckoutSession): Promise<void> => {
    const pi = s.payment_intent;
    if (!pi) { log(`OPERATOR: waitlist entry ${entry.id} was paid a second time with no payment id: refund it in the Stripe dashboard`); return; }
    if (entry.repeatRefunds?.includes(pi)) return;
    const cfg = stripeConfig(env);
    if (!cfg) { log(`OPERATOR: waitlist entry ${entry.id} was paid a second time and payments are off: refund it in the Stripe dashboard`); return; }
    try {
      await refundPaymentAtStripe(cfg, pi, stripeFetch);
      waitlist.markRepeatRefunded(entry.id, pi);
      log(`OPERATOR: waitlist entry ${entry.id} was paid a second time; the second payment was refunded automatically`);
    } catch (err) {
      log(`OPERATOR: waitlist entry ${entry.id} was paid a second time and the automatic refund failed (${errorName(err)}${stripeWhy(err)}): refund it in the Stripe dashboard`);
    }
  };
  /** Record a paid session against its entry. Only the full early-access price counts. A repeat payment is refunded (SRV-3). */
  const settle = async (s: CheckoutSession): Promise<WaitlistEntry | undefined> => {
    const entry = waitlist.bySession(s.id) ?? (s.client_reference_id ? waitlist.byId(s.client_reference_id) : undefined);
    if (!entry) { log('stripe: a paid session matches no waitlist entry'); return undefined; }
    if (s.payment_status !== 'paid' || (s.amount_total ?? 0) < EARLY_ACCESS_PENCE || s.currency !== EARLY_ACCESS_CURRENCY) {
      log(`stripe: a session was not counted (${s.payment_status === 'paid' ? 'amount or currency differs' : 'not paid'})`);
      return undefined;
    }
    const repeat = entry.status === 'paid' && (waitlist.isRepeatSession(entry.id, s.id)
      || (!!entry.paymentIntent && !!s.payment_intent && s.payment_intent !== entry.paymentIntent));
    if (repeat) { await refundRepeat(entry, s); return entry; }
    waitlist.attachSession(entry.id, s.id);
    return waitlist.markPaid(entry.id, {
      email: s.customer_details?.email, amount: s.amount_total, currency: s.currency, paymentIntent: s.payment_intent,
    });
  };
  const noPayment = () => new HttpError(404, "We couldn't find that payment.");

  // R5-6: the checkout and its poll only with WAITLIST_CHECKOUT_ENABLED=1 (off: the usual 404, like any unknown path).
  if (checkoutOn) app.post('/api/waitlist/checkout', async (req) => {
    const cfg = stripeConfig(env);
    if (!cfg) throw new HttpError(503, "Payments aren't switched on yet.");
    if (!waitlistByIp.take(req.ip).ok) throw tooManyTries();
    const b = parse(waitlistBody, req.body);
    const phone = toWaitlistPhone(b.phone);
    if (!phone) throw new HttpError(400, 'Enter your mobile number, like 07700 900123.');
    if (!isUkMobile(phone)) throw new HttpError(400, JOIN_UK_ONLY_LINE); // UK only for now (24 Nov 2026)
    if (!waitlistByPhone.take(phone).ok) throw tooManyTries();
    // SRV-3: the answer is the same for every number, so nobody can learn from it whether a number paid for early access. A number that
    // already holds a paid place gets a checkout too; a payment on it is refunded automatically when Stripe confirms it (settle).
    const { entry, alreadyPaid } = waitlist.start(phone, new Date(), b.channel);
    const attempt = entry.sessionIds.length + (entry.repeatSessions?.length ?? 0);
    const session = await stripeCall(() => createCheckoutSession(cfg, { entryId: entry.id, baseUrl: baseUrlOf(req), attempt }, stripeFetch));
    if (!session.url) throw paymentsDown();
    if (alreadyPaid) waitlist.attachRepeatSession(entry.id, session.id);
    else waitlist.attachSession(entry.id, session.id);
    return { url: session.url };
  });

  // The success page asks this, so a missed webhook (e.g. no tunnel) never loses a payment.
  if (checkoutOn) app.get('/api/waitlist/checkout/:sessionId', async (req) => {
    const { sessionId } = req.params as { sessionId: string };
    if (!CHECKOUT_SESSION_ID.test(sessionId)) throw noPayment();
    const entry = waitlist.bySession(sessionId);
    if (!entry) throw noPayment();
    // SRV-3: a session opened after the entry was paid answers from Stripe like any unpaid entry's session (never from the entry, which
    // would tell the holder of a fresh checkout link that the number already paid). Once Stripe says it is paid, the page shows the
    // same "You're in" as a first payment; the repeat payment is refunded in settle.
    const repeatSession = waitlist.isRepeatSession(entry.id, sessionId);
    if (!repeatSession && entry.status === 'paid') return { status: 'paid', position: entry.position };
    if (!repeatSession && entry.status === 'refunded') return { status: 'refunded' };
    const cfg = stripeConfig(env);
    if (!cfg) throw new HttpError(503, "Payments aren't switched on yet.");
    const s = await stripeCall(() => retrieveCheckoutSession(cfg, sessionId, stripeFetch));
    const paid = await settle(s);
    if (paid?.status === 'paid') return { status: 'paid', position: paid.position };
    return { status: s.status === 'expired' ? 'expired' : 'pending' };
  });

  // ---- public sign-up (task 8.2) ---------------------------------------------------------------------------------------------
  // FAIL-SAFE throughout: when unsure, create nothing and send nothing. And THE ANSWER IS THE SAME FOR EVERYONE who gets past the checks
  // that read only the request (origin, the rate limits, the form): the text-first line, the link that opens a chat with Stash, and in the
  // beta one fixed note. Never a user id, a token, whether the number has an account, or whether the number or email is on the waitlist
  // (a page that said "you're in" for a typed number would tell anyone who is a founder). A founder simply finds that Stash answers when
  // they text from their own phone; anyone else who texts gets one line a day pointing to the waitlist (only their own phone sees it).
  // The account is made after the answer has gone, so how long the answer takes says nothing either (an existing, trusted number may be
  // sent "You're already set up", which is a network call).
  const origins = signupOrigins(env);
  /** CORS for the marketing site. No Origin header (not a browser page) passes; a page on any other site is refused. */
  const signupOrigin = (req: FastifyRequest, reply: FastifyReply): boolean => {
    const origin = req.headers.origin;
    if (origin === undefined) return true;
    if (typeof origin !== 'string' || !origins.has(origin)) return false;
    reply.header('Access-Control-Allow-Origin', origin).header('Vary', 'Origin');
    return true;
  };
  const signupsInFlight = new Set<Promise<unknown>>();
  app.addHook('onClose', async () => { await Promise.allSettled([...signupsInFlight]); });
  app.options('/api/signup', async (req, reply) => {
    if (!signupOrigin(req, reply)) return reply.code(403).send({ error: 'Sign up from the Stash website.' });
    return reply.code(204)
      .header('Access-Control-Allow-Methods', 'POST')
      .header('Access-Control-Allow-Headers', 'content-type')
      .header('Access-Control-Max-Age', '600')
      .send();
  });
  app.post('/api/signup', {
    bodyLimit: SIGNUP_BODY_LIMIT,
    onRequest: async (req, reply) => {
      if (!signupOrigin(req, reply)) return reply.code(403).send({ error: 'Sign up from the Stash website.' });
      if (!signupByIp.take(req.ip).ok) throw tooManyTries();
    },
  }, async (req) => {
    const b = parse(signupBody, req.body);
    // FAIL-SAFE: Canada and the US only with NORTH_AMERICA_BANKS_ENABLED=1; off, they are refused exactly like any unknown country.
    if (!countryOpen(b.country, env)) throw new HttpError(400, 'Choose the country you bank in.');
    // The checks onboardUser makes, made here first: the account is made after the answer, so it must not fail for a reason we could have said.
    const name = displayName(b.name);
    if (name.length === 0) throw new HttpError(400, 'Add the name you would like me to use.');
    if (name.length > 40) throw new HttpError(400, 'Use a shorter name, up to 40 letters.');
    const phone = signupPhone(b.phone, b.country);
    if (!/^\+\d{8,15}$/.test(phone)) throw new HttpError(400, 'Enter your mobile number, like 07700 900123.');
    // UK only for now (owner decision of 24 Nov 2026, as on stashai.co.uk): another country, or a number from one, is refused with one
    // plain line. The answer reads only the request, so it says nothing about whether the number has an account.
    // Owner, 3 Dec 2026: a number the owner wrote in the app's list BY HAND (a team tester) may be from any country; they still choose
    // the UK (country GB) and bank in the UK. `*` never counts as by hand, so the public form stays UK mobiles only.
    const list = appAllowList(env, b.app);
    if (b.country !== 'GB' || (!isUkMobile(phone) && !listedByHand(list, phone))) throw new HttpError(400, JOIN_UK_ONLY_LINE);
    const email = normaliseEmail(b.email);
    if (!email) throw new HttpError(400, 'Check your email address, like sam@example.com.');
    if (!signupByPhone.take(phone).ok) throw tooManyTries();

    const at = clock.now();
    // WAITLIST HOLDING MODE (WAITLIST_MODE=1; owner decision of 11 Nov 2026, question 105): Stash is not open, so the form makes no
    // account and sends nothing, for anyone (a founder, a number listed by hand, a number that already has an account: all the same).
    // The answer keeps its shape, with one fixed note in `beta`. FAIL-SAFE: nothing is created, nothing is sent, nothing is looked up
    // about the number or the email, so the answer and its timing say nothing about either.
    if (waitlistMode(env)) {
      log('public sign-up: waitlist holding mode (no account made)');
      return {
        ok: true, holding: true, waitlist: waitlistPageUrl(env),
        textFirst: TEXT_FIRST_LINE, chat: startLink(env, b.app), beta: waitlistSignupNote(waitlistPageUrl(env)),
      };
    }
    // Who may be made an account: a number written in the app's list by hand (as today), or anyone through `*` (from launch; in the beta
    // only a founder, matched by this phone or this email). Nobody else: nothing is made. A known number is never changed beyond what
    // onboardUser's signUpAgain allows (a trusted number keeps everything; it may get one "already set up" line on its own phone).
    const letIn = listedByHand(list, phone) || (list.all && openDoorLetsIn(env, at, { phone, email }));
    if (letIn) {
      const job = Promise.resolve()
        .then(() => handlers.onboard({ name: b.name.trim(), phone, email, personaId: BANK_IN_CHAT, consent: true, channel: b.app }))
        .catch((err) => { log(`public sign-up failed (${errorName(err)})`); });
      signupsInFlight.add(job);
      void job.finally(() => signupsInFlight.delete(job));
    } else {
      log('public sign-up: not let in (no account made)');
    }
    const beta = betaOpen(at, env);
    return {
      ok: true,
      textFirst: TEXT_FIRST_LINE,
      chat: startLink(env, b.app),
      ...(beta ? { beta: betaSignupNote(waitlistPageUrl(env)) } : {}),
    };
  });

  /**
   * The one line a number that is not let in may get (InboundDoor 'signup_line' / 'waitlist_line'): at most DOOR_LINE_PER_PHONE (one a day
   * per number) and DOOR_LINES_PER_DAY in all, sent straight to the provider because there is no account (none is made). Nothing is
   * recorded about the number. FAIL-SAFE: no address configured, a STOP text, a limit reached, or the app not set up: nothing goes.
   */
  const sendDoorLine = (door: InboundDoor, app: 'whatsapp' | 'imessage', phone: string, text: string): Promise<void> => {
    const line = doorLine(env, door, text);
    if (!line) return Promise.resolve();
    return sendCappedLine(app, phone, line, door.replace('_', ' '));
  };
  /**
   * One fixed line straight to the provider, inside the door-line caps (one a day per address, DOOR_LINES_PER_DAY in all). Tracked for
   * shutdown (R5-11). `what` names it in the log (never the address or the words).
   */
  const sendCappedLine = (app: 'whatsapp' | 'imessage', to: string, line: string, what: string): Promise<void> => {
    if (!doorLinesAll.peek('all') || !doorLineByPhone.take(to).ok) return Promise.resolve();
    doorLinesAll.take('all');
    return trackOnClose((async () => {
      const result = app === 'whatsapp'
        ? await (async () => { const cfg = twilioConfig(env); return cfg ? sendWhatsApp(cfg, to, line, providerFetch) : null; })()
        : await (async () => { const cfg = loopConfig(env); return cfg ? sendIMessage(cfg, to, line, providerFetch) : null; })();
      log(`${what} on ${app}: ${result?.ok ? 'sent' : `not sent${result?.code ? ` (${result.code})` : ''}`}`);
    })());
  };

  // Fena AIS consent events (bank/fena.ts). Fena does not sign them, so nothing here acts on the body: the consent id it names is read
  // again from Fena's own API (our key), and the line is logged (never the id in full). A link finishes on its own back page
  // (bank/fena.ts finish waits for ACTIVE) and a sync finds an ended consent itself, so this route only says Fena reached us.
  // Security review, 4 Dec 2026: the route is open to anyone (no signature exists to check), and each call with an id made one request to
  // Fena with OUR key. The per-address limit alone let many addresses together spend that key's allowance, which every person's bank sync
  // shares. FENA_HOOK_LOOKUPS caps the lookups for everyone together; past it the notice is still answered 200 (Fena never retries for
  // it) and nothing is asked. One id is looked up at most once a minute. The event name is logged as letters only (it is the caller's text).
  const fenaHooks = createRateLimiter({ limit: 60, windowMs: 60_000, now, byAddress: true });
  const fenaLookups = createRateLimiter({ ...FENA_HOOK_LOOKUPS, now });
  const fenaLookupById = createRateLimiter({ limit: 1, windowMs: 60_000, now });
  app.post('/webhooks/fena', { bodyLimit: 64 * 1024 }, async (req, reply) => {
    if (!fenaHooks.take(req.ip).ok) return reply.code(429).send({ error: 'Too many requests.' });
    const cfg = fenaConfig(env);
    if (!cfg) return reply.code(404).send({ error: 'Not found.' });
    const id = fenaWebhookConsentId(req.body);
    const named = (req.body as { eventName?: unknown } | null)?.eventName;
    const event = (typeof named === 'string' ? named.replace(/[^A-Za-z0-9_.-]/g, '').slice(0, 40) : '') || 'unknown';
    if (!id) { log(`fena webhook: ${event}, no consent id`); return { received: true }; }
    if (!fenaLookupById.take(id).ok) return { received: true }; // the same consent again within the minute: already looked up
    if (!fenaLookups.take('all').ok) { countOp('rateLimited'); return { received: true }; }
    const status = await fetchConsentStatus(cfg, id, providerFetch);
    log(`fena webhook: ${event}, consent …${id.slice(-4)} is ${status ?? 'unreadable'} at Fena`);
    return { received: true };
  });

  // Stripe signs the exact bytes it sends, so this route reads the body raw.
  await app.register(async (sub) => {
    sub.removeContentTypeParser('application/json');
    sub.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));
    sub.post('/webhooks/stripe', async (req, reply) => {
      const cfg = stripeConfig(env);
      // No endpoint secret = refuse (never "accept unsigned"), in the simulator too.
      if (!cfg?.webhookSecret) return reply.code(503).send({ error: 'Stripe webhooks are not set up.' });
      const raw = typeof req.body === 'string' ? req.body : '';
      const sig = req.headers['stripe-signature'];
      if (!verifyStripeSignature(raw, typeof sig === 'string' ? sig : undefined, cfg.webhookSecret)) {
        watch.webhookSignatureFailed(); // S5.4: a count, nothing from the request
        return reply.code(400).send({ error: 'This request was not signed by Stripe.' });
      }
      let event: StripeEvent;
      try { event = JSON.parse(raw); } catch { return reply.code(400).send({ error: 'That request was not valid JSON.' }); }
      // A delivery seen before (Stripe retries, or a captured request replayed inside the signature window) is
      // answered 200 and does nothing. Real Stripe events always carry an id; one without is still processed, because
      // everything below is idempotent (a paid entry keeps its place), and it is only reachable with a valid signature.
      if (typeof event.id === 'string' && event.id && !replay.firstTime('stripe', event.id)) return { received: true };
      const obj = event.data?.object ?? {};
      const subToken = (obj.metadata as Record<string, unknown> | undefined)?.stash_pay_token;
      const type = typeof event.type === 'string' ? event.type : '';
      const billing = async () => {
        try { await o.onStripeEvent?.(event); } catch (err) { log(`stripe event handler failed: ${errorName(err)}`); }
      };
      const sessionEvent = type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded';
      if (sessionEvent && obj.mode === 'subscription') {
        if (typeof subToken === 'string') await o.onSubscriptionPaid?.(subToken, typeof obj.client_reference_id === 'string' ? obj.client_reference_id : undefined);
        await billing();
      } else if (BILLING_EVENT_TYPES.has(type) && !sessionEvent && type !== 'charge.refunded') {
        await billing();
      } else if (sessionEvent) {
        const e = await settle(obj as unknown as CheckoutSession);
        if (e) log(`stripe: waitlist entry ${e.id} paid, place ${e.position}`);
      } else if (type === 'charge.refunded') {
        // A refund is for the paid waitlist (an early-access entry) or for a subscriber: each looks its own up and the other finds nothing.
        if (obj.refunded === true && typeof obj.payment_intent === 'string') {
          const e = waitlist.markRefunded(obj.payment_intent);
          if (e) log(`stripe: waitlist entry ${e.id} refunded`);
        }
        await billing();
      }
      return { received: true };
    });
  });

  // ---- admin / simulator routes: only registered with SIMULATOR=1, and every one needs the admin secret -----------
  if (admin) {
    await app.register(async (sub) => {
      sub.addHook('onRequest', admin.guard);
      // Security audit (HTTP edge; a refusal that changes no normal answer): the panel cookie is SameSite=Strict, which still goes with a
      // form posted from a sibling site (another *.stashai.co.uk page is "same-site"), and formbody reads such a form: one page there
      // could wipe everyone (/api/reset). A browser says where a request came from, so a change from anywhere but this page is refused.
      // A script with the secret header and no browser headers is not a browser page and passes, as before.
      sub.addHook('onRequest', async (req, reply) => {
        if (req.method === 'GET' || req.method === 'HEAD') return;
        if (fromAnotherSite(req)) return reply.code(403).send({ error: 'Use the control panel on this site.' });
      });

    // The "Text Stash to start" buttons on the sign-up page: one per app that is set up.
    sub.get('/api/start-links', async () => ({ whatsapp: startLink(env, 'whatsapp'), imessage: startLink(env, 'imessage') }));

    sub.get('/api/personas', async () => ({
      personas: PERSONA_LIST.map((p) => ({ id: p.id, name: p.name, age: p.age, blurb: p.blurb })),
    }));
    sub.get('/api/scenarios', async () => ({ scenarios: SCENARIOS }));

    sub.post('/api/onboard', async (req) => {
      if (!signupByIp.take(req.ip).ok) throw tooManyTries();
      const b = parse(onboardBody, req.body);
      if (!signupByPhone.take(normalisePhone(b.phone.trim())).ok) throw tooManyTries();
      const { userId } = await run(() => handlers.onboard({ ...b, name: b.name.trim(), phone: b.phone.trim() }));
      // Whether the number already had a Stash is never said here (it would tell a stranger who is a customer). Everyone is told the same thing:
      // nothing is sent to a number until it has texted Stash first.
      return { userId, textFirst: TEXT_FIRST_LINE };
    });

    if (mediaOn) {
      sub.post('/api/sim/inbound', { bodyLimit: SIM_MEDIA_BODY_LIMIT }, async (req) => {
        const b = parse(simInboundMediaBody, req.body);
        userOr404(b.userId);
        const photos = simPhotos(b.image ? [b.image, ...(b.images ?? [])].slice(0, MAX_IMAGES) : (b.images ?? []));
        await run(() => handlers.inbound({ userId: b.userId, text: b.text ?? '', channel: 'simulator', noDuplicateCheck: true, ...(photos ? { photos } : {}) }));
        return { ok: true };
      });
    } else {
      sub.post('/api/sim/inbound', async (req) => {
        const b = parse(simInboundBody, req.body);
        userOr404(b.userId);
        await run(() => handlers.inbound({ userId: b.userId, text: b.text, channel: 'simulator', noDuplicateCheck: true }));
        return { ok: true };
      });
    }

    sub.get('/api/users', async () => ({
      users: store.list().map((u) => ({
        userId: u.profile.userId, name: u.profile.name, personaId: u.profile.personaId, phone: u.profile.phone,
      })),
    }));

    sub.get<{ Params: { id: string } }>('/api/users/:id/state', async (req) => {
      userOr404(req.params.id);
      return run(() => handlers.view(req.params.id));
    });

    sub.get<{ Params: { id: string } }>('/api/users/:id/thread', async (req) => {
      const u = userOr404(req.params.id);
      return { items: mergeThread(u.inbox, u.outbox) };
    });

    sub.post<{ Params: { id: string } }>('/api/users/:id/whatsapp', async (req) => {
      const b = parse(whatsappBody, req.body);
      userOr404(req.params.id);
      await run(() => handlers.setWhatsApp(req.params.id, b.on));
      markSwitchByHand(req.params.id, 'whatsapp', b.on); // R7-1
      return { ok: true, enabled: b.on };
    });

    sub.post<{ Params: { id: string } }>('/api/users/:id/imessage', async (req) => {
      const b = parse(whatsappBody, req.body);
      userOr404(req.params.id);
      await run(() => handlers.setIMessage(req.params.id, b.on));
      markSwitchByHand(req.params.id, 'imessage', b.on); // R7-1
      return { ok: true, enabled: b.on };
    });

    // Transport quality push: the LoopMessage webhook for the local rig (this admin scope: SIMULATOR=1 and the admin secret only). Post the
    // JSON LoopMessage would: the same text twice, an inline reply (thread.initial_message_id = a message id from /api/users/:id/thread),
    // a message_reaction. It runs the webhook's own path (loopBody below) minus the LoopMessage secret and the iMessage allow-list: the rest
    // of the entry check (inbound.ts admitInbound: a whole number, waitlist holding mode) still runs, and the person needs an account.
    // REFUSED (409) while LoopMessage is set up on this server: a text posted here would be answered over REAL iMessage (to a number that
    // is on the allow-list), which this route must never do by accident. (A SIMULATOR=1 demo may well carry a LoopMessage key for its real
    // webhook, so the server is not refused at start the way server/liveGuard.ts refuses live banks; only this route is.)
    sub.post('/api/sim/loopmessage', async (req, reply) => {
      if (loopConfig(env)) {
        return reply.code(409).send({ error: 'LoopMessage is set up on this server, so replies would go to real iMessage. Use this route on the local rig (no LOOPMESSAGE_API_KEY).' });
      }
      return loopBody(req.body, { sim: true });
    });

    sub.post('/api/scenario', async (req) => {
      const b = parse(scenarioBody, req.body);
      userOr404(b.userId);
      const note = await run(() => handlers.scenario(b.userId, b.scenario));
      return note ? { ok: true, note } : { ok: true };
    });

    sub.get('/api/clock', async () => clockState());
    sub.post('/api/clock', async (req) => {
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

    sub.post('/api/reset', async (req) => {
      const b = parse(resetBody, req.body);
      if (b.userId) userOr404(b.userId);
      await run(() => handlers.reset(b.userId));
      return { ok: true };
    });

    sub.get<{ Querystring: { userId?: string } }>('/api/stream', (req, reply) => {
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
    });
  }

  // ---- Twilio webhook -------------------------------------------------------
  // Order matters, and every step before the work refuses by changing nothing:
  //   signature -> allow-list -> replay (MessageSid) -> per-sender rate limit -> the brain (WAITLIST_MODE=1: the holding path instead).
  // The signed URL comes from PUBLIC_BASE_URL. Only the simulator (SIMULATOR=1) may fall back to the request's own
  // Host / X-Forwarded-Proto headers; a live server with no PUBLIC_BASE_URL refuses every Twilio webhook.
  app.post(WEBHOOK_PATH, async (req, reply) => {
    const cfg = twilioConfig(env);
    const params = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, string | string[]>;
    const sig = req.headers['x-twilio-signature'];
    const configured = env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
    const base = configured
      || (simulator ? `${String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim()}://${req.headers.host ?? 'localhost'}` : '');
    if (!cfg || !base || typeof sig !== 'string' || !verifySignature(cfg.authToken, base + WEBHOOK_PATH, params, sig)) {
      if (cfg && base) watch.webhookSignatureFailed(); // S5.4: set up, and the signature was wrong or missing (a count only)
      return reply.code(403).send({ error: 'This request was not signed by Twilio.' });
    }
    const xml = (r: FastifyReply) => r.code(200).header('Content-Type', 'text/xml; charset=utf-8').send(EMPTY_TWIML);

    const from = typeof params.From === 'string' ? normalisePhone(params.From) : '';
    // Guardrails: cut at the door (promptGuard.ts MAX_INBOUND_CHARS), before anything reads it.
    const body = capInboundText(params.Body);
    // Not on the allow-list: ignored. With `*`, a number not let in gets at most the one line (inbound.ts admitInbound).
    const door = from ? admitInbound({ env, store, now: clock.now(), app: 'whatsapp', phone: from, text: body }) : 'ignore';
    if (door === 'ignore') return xml(reply);
    // Pictures are read only with MEDIA_ENABLED=1 (task 9.4), and a picture-only message goes only through the 'brain' door (never a
    // door line or the holding reply). Unset: a media-only message is dropped, as it always was.
    const media = mediaOn ? twilioMedia(params) : [];
    if (body.trim() === '' && (media.length === 0 || door !== 'brain')) return xml(reply); // media-only message: nothing to read
    // A message Twilio sent before (its retry, or a captured request replayed): 200 and nothing else. Twilio always
    // sends a MessageSid, and it is inside the signed data, so a replay cannot shed it.
    const sid = typeof params.MessageSid === 'string' ? params.MessageSid : '';
    if (sid && !replay.firstTime('twilio', sid)) return xml(reply);
    // Too many texts from one number in a minute: dropped, no reply (a "slow down" text could itself be a loop or land in quiet hours).
    if (!inboundBySender.take(from).ok) { tooFast(door, 'whatsapp', from); return xml(reply); }
    if (door === 'holding') { runHolding('whatsapp', from, body); return xml(reply); } // task 8.9: never the brain

    // Replies go out through the REST API (so they land in the outbox), not TwiML.
    // Wait for the brain, but never past the cap: Twilio times out at 15 seconds.
    // Transport part A: the same text again from the same person moments after the first was answered: 200 and nothing else; while the
    // first is still being answered it waits for it (server/dedupe.ts)
    // (no typing bubble, no turn). Twilio part D1: OriginalRepliedMessageSid names the message a WhatsApp reply quotes (last 7 days).
    const quoted = typeof params.OriginalRepliedMessageSid === 'string' && params.OriginalRepliedMessageSid.trim() ? params.OriginalRepliedMessageSid.trim() : '';
    const claim = door === 'brain' ? claimAtDoor(from, body, media, 'whatsapp', quoted || undefined) : null;
    if (claim === 'duplicate') return xml(reply);
    if (door === 'brain') optInApp('whatsapp', from); // R7-1
    const work = doorWork({
      claim, viaBrain: door === 'brain', app: 'whatsapp', phone: from, messageId: sid, text: body, failed: 'webhook inbound failed',
      run: (claimed, ready) => (door === 'brain'
        ? handlers.inbound({
          phone: from, text: body, channel: 'whatsapp',
          ...(sid ? { providerId: sid } : {}), ...(quoted ? { replyToRef: { providerId: quoted, exact: true } } : {}), ...(claimed ? { claimed } : {}),
          ...(ready ? { ready } : {}),
          // The pictures are fetched inside the person's lane (server/inbound.ts), with the account's basic auth sent to api.twilio.com only.
          ...(media.length > 0 ? { photos: { media, loadImages: () => fetchMedia(media, { provider: 'twilio', fetchImpl: mediaFetch, auth: twilioMediaAuth(cfg) }) } } : {}),
        })
        : sendDoorLine(door, 'whatsapp', from, body)),
    });
    let timer: NodeJS.Timeout | undefined;
    const cap = new Promise<void>((resolve) => { timer = setTimeout(resolve, o.webhookWaitMs ?? 10_000); });
    await Promise.race([work, cap]);
    clearTimeout(timer);
    return xml(reply);
  });

  // ---- Twilio status callback ------------------------------------------------
  // WhatsApp like iMessage: a message Twilio took and WhatsApp then did not deliver ('failed' / 'undelivered') is marked on the record, as
  // LoopMessage's message_failed is, so it counts as a failed send and the person's next text sends a lost reply again (server/inbound.ts
  // lostReplies). Signed like the inbound webhook, with this route's own URL (Twilio is given it per message: transport/twilio.ts
  // StatusCallback). Every other status is answered 200 and nothing else. Twilio may report one status twice: counted once.
  app.post(TWILIO_STATUS_PATH, async (req, reply) => {
    const cfg = twilioConfig(env);
    const params = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, string | string[]>;
    const sig = req.headers['x-twilio-signature'];
    if (!cfg?.statusCallback || typeof sig !== 'string' || !verifySignature(cfg.authToken, cfg.statusCallback, params, sig)) {
      if (cfg?.statusCallback) watch.webhookSignatureFailed();
      return reply.code(403).send({ error: 'This request was not signed by Twilio.' });
    }
    const failed = twilioFailedStatus(params);
    if (failed && replay.firstTime('twilio', `status:${failed.sid}`)) {
      if (recordFailureByProviderId(store, failed.sid, `WhatsApp didn't deliver this${failed.code ? ` (code ${failed.code})` : ''}.`)) countOp('sendFailures');
      log(`whatsapp delivery failed${failed.code ? ` (code ${failed.code})` : ''}`);
    }
    return reply.code(200).header('Content-Type', 'text/xml; charset=utf-8').send(EMPTY_TWIML);
  });

  // ---- LoopMessage (iMessage) webhook ----------------------------------------
  // UNVERIFIED scheme: this assumes LoopMessage sends back, as the Authorization header, the exact value typed into
  // its dashboard's webhook settings (compared in constant time with LOOPMESSAGE_WEBHOOK_SECRET). Re-check against
  // LoopMessage's current docs before going live; if it signs the body instead, change verifyLoopWebhook only.
  // No secret configured = refuse everything (403), in the simulator too. Anything that isn't for Stash still gets a
  // 200 after the check, or LoopMessage retries it up to 30 times. Replay: webhook_id, and for a text its message_id.
  app.post(LOOP_WEBHOOK_PATH, async (req, reply) => {
    const cfg = loopConfig(env);
    if (!cfg || !verifyLoopWebhook(cfg.webhookSecret, req.headers.authorization)) {
      if (cfg) watch.webhookSignatureFailed(); // S5.4: set up, and the shared secret was wrong or missing (a count only)
      return reply.code(403).send({ error: 'This request was not sent by LoopMessage.' });
    }
    return loopBody(req.body, { sim: false });
  });

  /**
   * One LoopMessage webhook body, after its Authorization check (or, for the simulator's own copy of this route, after the admin check).
   * `sim`: SIMULATOR=1's POST /api/sim/loopmessage: the person needs an account, not a place on the iMessage allow-list (the rest of
   * admitInbound runs), a message_id is made up when the body has none, and the replies go to the simulator (the route refuses while a
   * LoopMessage key is set). Everything else is the real path.
   */
  /** The LoopMessage report event names already logged by this process (known-bugs fix: one line each, the name only). */
  const reportKindsSeen = new Set<string>();
  const loopBody = async (body: unknown, mode: { sim: boolean }): Promise<{ ok: true }> => {
    /** The entry check (inbound.ts admitInbound); for the simulator's route, as if the number were on the iMessage allow-list. */
    const loopDoor = (phone: string, text: string): InboundDoor => (mode.sim
      ? (store.findByPhone(phone) ? admitInbound({ env: { ...env, ALLOWED_IMESSAGE_NUMBERS: phone }, store, now: clock.now(), app: 'imessage', phone, text }) : 'ignore')
      : admitInbound({ env, store, now: clock.now(), app: 'imessage', phone, text }));
    const ev = parseLoopWebhook(body, { media: mediaOn });
    if (ev.webhookId && !replay.firstTime('loopmessage', `hook:${ev.webhookId}`)) return { ok: true };
    // Known-bugs fix (20 Nov 2026): LoopMessage's reports on our own sends tell the sender which messages it has (loopConfirm.ts).
    if (ev.type === 'status') {
      if (loopConfirm().reported(ev.event, ev.passthrough, ev.messageId)) {
        countOp('imessageReports');
        if (isAcceptedReport(ev.event)) countOp('imessageReportsAccepted');
        // (Once per process per event name, and the name only: which kind of report LoopMessage sends decides whether the retry can arm.)
        if (!reportKindsSeen.has(ev.event)) { reportKindsSeen.add(ev.event); log(`imessage report kind seen: ${ev.event}`); }
      }
      return { ok: true };
    }
    if (ev.type === 'failed') {
      if (loopConfirm().reported('message_failed', ev.passthrough, ev.messageId)) countOp('imessageReports');
      // (Production readiness R5-1: a send that failed after LoopMessage took it is a failed send too, counted with the rest; the person's
      // next text sends it again, server/inbound.ts lostReplies.)
      if (recordFailureByProviderId(store, ev.messageId, `iMessage didn't deliver this${ev.errorCode ? ` (code ${ev.errorCode})` : ''}.`)) countOp('sendFailures');
      log(`imessage delivery failed${ev.errorCode ? ` (code ${ev.errorCode})` : ''}`);
      return { ok: true };
    }
    if (ev.type === 'ignore') {
      // R5-3: a text from an Apple ID email: one fixed line back to that address (never on the rig's route, never for STOP or a delete
      // ask), at most once a day per address and inside the day's door-line cap. Nothing is recorded about the address.
      const e = ev.email;
      if (e && !mode.sim && !isStopText(e.text) && !isDeleteAskText(e.text) && (!e.messageId || replay.firstTime('loopmessage', `msg:${e.messageId}`))) {
        void sendCappedLine('imessage', e.address, IMESSAGE_EMAIL_LINE, 'phone-number line (email address)').catch((err) => { log(`phone-number line failed (${errorName(err)})`); });
      }
      return { ok: true };
    }
    if (shapeLog) logLoopShape(body);
    if (ev.type === 'reaction') {
      // Transport part D5: a tapback on a Stash message is recorded against it, silently: no turn, no reply, never read as an answer.
      const who = store.findByPhone(ev.phone);
      const door = who ? loopDoor(ev.phone, '') : 'ignore';
      if (!who || door !== 'brain' || who.profile.stopped) return { ok: true };
      const at = clock.now().toISOString();
      const onto = recordReaction(store, who.profile.userId, { providerId: ev.messageId, text: ev.text, reaction: ev.reaction, at });
      countOp('tapbacksIn');
      log(`imessage tapback from ${maskUserId(who.profile.userId)}: ${onto ? 'recorded' : 'no stored message matched'}${onto ? '' : ` (message id ${ev.messageId ? 'given' : 'missing'})`}`);
      return { ok: true };
    }
    // Hardening D2 (SRV-2): LoopMessage puts a message_id on every inbound text; one without it is not LoopMessage's and could dodge the
    // replay guard, so it is answered 200 and nothing else (a 4xx would only make a real sender retry). LoopMessage's webhook carries no
    // send time, so there is no age check to make here.
    if (!ev.messageId && mode.sim) ev.messageId = `sim_${clock.now().getTime().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    if (!ev.messageId) { log('imessage inbound refused: no message id'); return { ok: true }; }
    if (ev.oddThreadKeys) log(`loopmessage shape: thread without a readable message id (keys: ${ev.oddThreadKeys.join(', ')})`);
    ev.text = capInboundText(ev.text); // guardrails: cut at the door (promptGuard.ts MAX_INBOUND_CHARS), before anything reads it
    // Not on the allow-list: ignored. With `*`, a number not let in gets at most the one line (inbound.ts admitInbound).
    const door = loopDoor(ev.phone, ev.text);
    if (door === 'ignore') return { ok: true };
    // MEDIA_ENABLED=1 only (task 9.4): a picture-only message goes only through the 'brain' door. Unset, parseLoopWebhook never
    // returns one (a message with no text is ignored there, as before).
    const media = ev.media ?? [];
    if (!ev.text.trim() && (media.length === 0 || door !== 'brain')) return { ok: true };
    if (ev.messageId && !replay.firstTime('loopmessage', `msg:${ev.messageId}`)) return { ok: true }; // same text, new webhook id
    if (!inboundBySender.take(ev.phone).ok) { tooFast(door, 'imessage', ev.phone); return { ok: true }; }
    if (door === 'holding') { runHolding('imessage', ev.phone, ev.text); return { ok: true }; } // task 8.9: never the brain
    // Transport part A: the same text again from the same person moments after the first was answered: nothing more (while the first is
    // still being answered, it waits for it: server/dedupe.ts).
    // (The message it inline-replies to is part of the fingerprint: "yes" to one message and "yes" to another are two texts.)
    const claim = door === 'brain' ? claimAtDoor(ev.phone, ev.text, media, 'imessage', ev.replyTo?.providerId) : null;
    if (claim === 'duplicate') return { ok: true };
    if (door === 'brain' && !mode.sim) optInApp('imessage', ev.phone); // R7-1 (the rig's route has no LoopMessage set up)

    const messageId = ev.messageId;
    const replyTo = ev.replyTo;
    const text = ev.text;
    const work = doorWork({
      claim, viaBrain: door === 'brain', app: 'imessage', phone: ev.phone, messageId, text, failed: 'imessage inbound failed',
      run: (claimed, ready) => (door === 'brain'
        ? handlers.inbound({
          phone: ev.phone, text, channel: 'imessage', providerId: messageId,
          ...(replyTo ? { replyToRef: { providerId: replyTo.providerId, exact: replyTo.exact, ...(replyTo.threadId ? { threadId: replyTo.threadId } : {}) } } : {}),
          ...(claimed ? { claimed } : {}), ...(ready ? { ready } : {}),
          // NOT VERIFIED: LoopMessage's attachment URLs are assumed fetchable without the API key (it is never sent with them).
          ...(media.length > 0 ? { photos: { media, loadImages: () => fetchMedia(media, { provider: 'loopmessage', fetchImpl: mediaFetch }) } } : {}),
        })
        : sendDoorLine(door, 'imessage', ev.phone, text)),
    });
    let timer: NodeJS.Timeout | undefined;
    const cap = new Promise<void>((resolve) => { timer = setTimeout(resolve, o.webhookWaitMs ?? 10_000); });
    await Promise.race([work, cap]);
    clearTimeout(timer);
    return { ok: true };
  };

  o.register?.(app);
  return app;
}

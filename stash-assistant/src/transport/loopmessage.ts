// iMessage through LoopMessage (https://loopmessage.com/apidocs) over plain REST:
// config, allow-list, send, webhook auth and inbound parsing.
//
// How LoopMessage works (checked against its docs on 9 Nov 2026; re-check before
// relying on it):
//  - The person texts Stash first. A sender cannot start a conversation unless
//    it has the paid "init conversations" option, so Stash holds its first
//    messages until they text (see transport/index.ts).
//  - Replies to someone who just texted can go out straight away. Messages to
//    people who haven't texted recently must be at least 2 minutes apart, or
//    LoopMessage may reject them, so those go through a pacer.
//  - The sandbox (free, 5 contacts) only lets Stash reply within 24 hours of the
//    person's last message. A paid sender has no such window.
//  - Webhooks: POST JSON, must get a 200 within 15 seconds or LoopMessage
//    retries (up to 30 times), so webhook_id (and a text's message_id) is used to drop repeats.
//  - Webhook authentication: the Authorization header equal to the value set in the dashboard.
//    UNVERIFIED: this scheme is assumed, not confirmed against LoopMessage's current docs.
import { timingSafeEqual } from 'node:crypto';
import { normalisePhone } from '../store/store';
import { SEND_TIMEOUT_MS, isTimeout, withSendTimeout } from './timeout';
import type { SendResult } from './twilio';
import { parseAllowList, type AllowList } from './trust';
import type { InboundMedia } from '../types';

export interface LoopConfig {
  apiKey: string;
  /** Sender name ID. Optional: the sandbox ignores it, and one sender needs none. */
  sender?: string;
  /** The exact Authorization header LoopMessage is told to send with webhooks. */
  webhookSecret?: string;
  /** The phone number or iMessage address people text to start (for the sign-up link). */
  handle?: string;
}

type Env = Record<string, string | undefined>;

const SEND_URL = 'https://a.loopmessage.com/api/v1/message/send/';

/** LoopMessage settings, or null when the API key is missing. */
export function loopConfig(env: Env): LoopConfig | null {
  const apiKey = env.LOOPMESSAGE_API_KEY?.trim();
  if (!apiKey) return null;
  const cfg: LoopConfig = { apiKey };
  const sender = env.LOOPMESSAGE_SENDER?.trim();
  const webhookSecret = env.LOOPMESSAGE_WEBHOOK_SECRET?.trim();
  const handle = env.LOOPMESSAGE_HANDLE?.trim();
  if (sender) cfg.sender = sender;
  if (webhookSecret) cfg.webhookSecret = webhookSecret;
  if (handle) cfg.handle = handle;
  return cfg;
}

/** ALLOWED_IMESSAGE_NUMBERS: comma list -> E.164 numbers. Only these can ever get an iMessage; `*` opens it to everyone signed up (transport/trust.ts AllowList). */
export function imessageAllowList(env: Env): AllowList {
  return parseAllowList(env.ALLOWED_IMESSAGE_NUMBERS, normalisePhone);
}

/** POST one iMessage. Never throws; never puts the API key in `error`. */
export async function sendIMessage(
  cfg: LoopConfig,
  toE164: string,
  text: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  const scrub = (s: string) => s.split(cfg.apiKey).join('[hidden]');
  const body: Record<string, string> = { contact: normalisePhone(toE164), text };
  if (cfg.sender) body.sender = cfg.sender;
  try {
    return await withSendTimeout(async (signal) => {
      const res = await fetchImpl(SEND_URL, {
        method: 'POST',
        headers: { Authorization: cfg.apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
        signal,
      });
      let json: { message_id?: unknown; success?: unknown; code?: unknown; message?: unknown } = {};
      try { json = (await res.json()) as typeof json; } catch { /* non-JSON error page */ }
      if (res.ok && json.success !== false) {
        return { ok: true, providerId: typeof json.message_id === 'string' ? json.message_id : undefined } as SendResult;
      }
      const code = json.code !== undefined ? ` (code ${String(json.code)})` : '';
      const message = typeof json.message === 'string' ? json.message : `HTTP ${res.status}`;
      const short = typeof json.code === 'number' || (typeof json.code === 'string' && /^\d{1,6}$/.test(json.code)) ? `LoopMessage ${json.code}` : `HTTP ${res.status}`;
      const r: SendResult = { ok: false, error: scrub(`LoopMessage rejected the message${code}: ${message}`), code: short };
      // It answered and said no (a 4xx, or a 2xx with success: false): certainly not sent. A 5xx may have gone (twilio.ts SendResult).
      if ((res.status >= 400 && res.status < 500) || (res.ok && json.success === false)) r.refused = true;
      if (res.status >= 500) r.retryable = true; // hardening D4: a 5xx was not accepted, so it may be tried again
      return r;
    });
  } catch (err) {
    const timedOut = isTimeout(err);
    const message = timedOut ? `timed out after ${SEND_TIMEOUT_MS / 1000} seconds` : err instanceof Error ? err.message : 'unknown error';
    const r: SendResult = { ok: false, error: scrub(`Could not reach LoopMessage: ${message}`), code: timedOut ? 'timed out' : 'no answer' };
    if (!timedOut) r.retryable = true; // hardening D4: never reached LoopMessage; a timeout may have gone, so it is never retried
    return r;
  }
}

/** Constant-time check of the webhook's Authorization header against the configured secret. */
export function verifyLoopWebhook(secret: string | undefined, header: unknown): boolean {
  if (!secret || typeof header !== 'string' || header.length === 0) return false;
  const want = Buffer.from(secret);
  const got = Buffer.from(header);
  if (want.length !== got.length) return false;
  return timingSafeEqual(want, got);
}

export type LoopEvent =
  | { type: 'inbound'; webhookId?: string; messageId?: string; phone: string; text: string; /** Task 9.4, only with `media: true`. */ media?: InboundMedia[] }
  | { type: 'failed'; webhookId?: string; messageId: string; errorCode?: number }
  | { type: 'ignore'; webhookId?: string; reason: string };

/**
 * The attachments on one inbound LoopMessage webhook (task 9.4).
 * NOT VERIFIED against LoopMessage's docs or a live webhook: the field is assumed to be `attachments`, a list of URLs (a plain string,
 * or an object with `url` and a `mime_type` / `content_type`). Re-check before relying on it; anything else is ignored (no media).
 */
export function loopAttachments(b: Record<string, unknown>): InboundMedia[] {
  const list = Array.isArray(b.attachments) ? b.attachments : [];
  const out: InboundMedia[] = [];
  for (const a of list.slice(0, 10)) {
    if (typeof a === 'string' && a.trim()) { out.push({ url: a.trim(), contentType: '' }); continue; }
    if (!a || typeof a !== 'object') continue;
    const o = a as Record<string, unknown>;
    const url = typeof o.url === 'string' ? o.url.trim() : '';
    const type = typeof o.mime_type === 'string' ? o.mime_type : typeof o.content_type === 'string' ? o.content_type : '';
    if (url) out.push({ url, contentType: type.trim().toLowerCase() });
  }
  return out;
}

/**
 * What one webhook body means for Stash. Only one-to-one texts (or voice notes
 * LoopMessage transcribed) from a phone number count; groups, reactions and
 * iMessage email addresses are ignored, because Stash knows people by number.
 * With `o.media` (MEDIA_ENABLED=1, task 9.4) the attachments are read too, and a message with pictures but no text counts; without
 * it the result is exactly as before (no `media`, a message with no text is ignored).
 */
export function parseLoopWebhook(body: unknown, o: { media?: boolean } = {}): LoopEvent {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const webhookId = typeof b.webhook_id === 'string' ? b.webhook_id : undefined;
  const event = typeof b.event === 'string' ? b.event : '';
  if (event === 'message_failed') {
    if (typeof b.message_id !== 'string') return { type: 'ignore', webhookId, reason: 'failure without a message id' };
    const out: LoopEvent = { type: 'failed', webhookId, messageId: b.message_id };
    if (typeof b.error_code === 'number') out.errorCode = b.error_code;
    return out;
  }
  if (event !== 'message_inbound') return { type: 'ignore', webhookId, reason: `event ${event || 'unknown'}` };
  if (b.group && typeof b.group === 'object') return { type: 'ignore', webhookId, reason: 'group chat' };
  const contact = typeof b.contact === 'string' ? b.contact : '';
  const phone = normalisePhone(contact);
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) return { type: 'ignore', webhookId, reason: 'not a phone number' };
  const speech = b.speech && typeof b.speech === 'object' ? (b.speech as Record<string, unknown>).text : undefined;
  const text = typeof b.text === 'string' && b.text.trim() ? b.text : typeof speech === 'string' ? speech : '';
  const media = o.media ? loopAttachments(b) : [];
  if (!text.trim() && media.length === 0) return { type: 'ignore', webhookId, reason: 'nothing to read' };
  const messageId = typeof b.message_id === 'string' && b.message_id ? b.message_id : undefined;
  return { type: 'inbound', webhookId, ...(messageId ? { messageId } : {}), phone, text: text.trim() ? text : '', ...(media.length > 0 ? { media } : {}) };
}

/** In-memory dedupe, kept for its tests. The server uses the persisted server/replayGuard.ts instead. */
export function createSeenIds(max = 1000) {
  const seen = new Set<string>();
  return {
    /** True the first time an id is seen (and always for a missing id). */
    first(id: string | undefined): boolean {
      if (!id) return true;
      if (seen.has(id)) return false;
      seen.add(id);
      if (seen.size > max) seen.delete(seen.values().next().value as string);
      return true;
    },
  };
}

/**
 * Runs jobs one at a time with at least `gapMs` between their starts. Used for
 * iMessages to people who haven't texted recently (LoopMessage asks for 2 minutes).
 */
export function createPacer(gapMs: number, o: { now?: () => number; sleep?: (ms: number) => Promise<void> } = {}) {
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let tail: Promise<unknown> = Promise.resolve();
  let lastStart = -Infinity;
  return {
    run<T>(job: () => Promise<T>): Promise<T> {
      const next = tail.then(async () => {
        const wait = lastStart + gapMs - now();
        if (wait > 0) await sleep(wait);
        lastStart = now();
        return job();
      });
      tail = next.catch(() => undefined);
      return next;
    },
  };
}

/** The link that opens Messages with "Hi Stash" ready to send to the Stash handle. */
export function imessageStartHref(handle: string, text = 'Hi Stash'): string {
  return `sms:${handle.replace(/\s+/g, '')}&body=${encodeURIComponent(text)}`;
}

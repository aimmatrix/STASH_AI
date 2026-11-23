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
import { SEND_TIMEOUT_MS, isTimeout, neverReached, withSendTimeout } from './timeout';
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

/**
 * Production readiness R8-2: the copy marks figures bold with single asterisks ("*£28 left to spend today.*"), which WhatsApp shows as bold
 * and iMessage shows as raw stars. iMessage gets the words without the pair, at send time only (the thread and WhatsApp keep them). Only a
 * pair that hugs its words on one line is taken off: an opening star not after a letter or digit with no space after it, a closing star
 * with no space before it and no letter or digit after it. A lone star, "2 * 3" and "2*3*4" are left exactly as they are.
 */
export function plainForIMessage(text: string): string {
  if (!text.includes('*')) return text;
  return text.replace(/(^|[^\p{L}\p{N}*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\p{L}\p{N}*])/gu, '$1$2');
}

/** POST one iMessage. Never throws; never puts the API key in `error`. */
export async function sendIMessage(
  cfg: LoopConfig,
  toE164: string,
  text: string,
  fetchImpl: typeof fetch = fetch,
  /** Transport (inline replies): `replyToId` sends it as an inline reply to that inbound message_id (LoopMessage `reply_to_id`, documented). */
  /** `passthrough`: a tag LoopMessage sends back on every webhook about this message (documented; transport/loopConfirm.ts). */
  o: { replyToId?: string; passthrough?: string } = {},
): Promise<SendResult> {
  const scrub = (s: string) => s.split(cfg.apiKey).join('[hidden]');
  // (R5-3: an Apple ID email address is sent to as it is, only ever with the one fixed line asking for the number.)
  const contact = appleIdEmail(toE164) ?? normalisePhone(toE164);
  const body: Record<string, string> = { contact, text: plainForIMessage(text) }; // R8-2: no raw bold stars
  if (cfg.sender) body.sender = cfg.sender;
  if (o.replyToId) body.reply_to_id = o.replyToId;
  if (o.passthrough) body.passthrough = o.passthrough;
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
      // Production readiness R5-1: a 429 ("slow down") certainly created nothing, so it is tried again after the sender's backoff.
      if (res.status === 429) r.retryable = true;
      return r;
    });
  } catch (err) {
    const timedOut = isTimeout(err);
    const message = timedOut ? `timed out after ${SEND_TIMEOUT_MS / 1000} seconds` : err instanceof Error ? err.message : 'unknown error';
    const r: SendResult = { ok: false, error: scrub(`Could not reach LoopMessage: ${message}`), code: timedOut ? 'timed out' : 'no answer' };
    if (!timedOut && neverReached(err)) r.retryable = true; // only a send that never reached LoopMessage (PR #333 review); a 5xx, reset or timeout may have gone
    // (A timed-out send is never retried HERE: LoopMessage's send API (docs.loopmessage.com, send-message) takes no idempotency or dedupe
    // key, and its status lookup needs the message_id a timed-out send never got. The sender (transport/index.ts deliverIMessage) may
    // send it once more, but only when LoopMessage's own reports, which echo `passthrough`, show it never got the first: loopConfirm.ts.)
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
  | {
    type: 'inbound'; webhookId?: string; messageId?: string; phone: string; text: string; /** Task 9.4, only with `media: true`. */ media?: InboundMedia[];
    /**
     * Transport (inline replies): the message this text is an inline reply to, as LoopMessage names it. DOCUMENTED: a `thread` object with
     * `thread_id` and `initial_message_id` ("the first message ID to which reply-to was applied"), so in a thread with several replies it is
     * the thread's FIRST message, not always the one tapped. ASSUMED (tolerated, never seen documented): a plain `reply_to_id` /
     * `reply_to_message_id` field, or `thread.reply_to_id` / `thread.message_id`. `exact` says the id names the very message replied to.
     */
    replyTo?: { providerId: string; threadId?: string; exact: boolean };
    /** The keys of a `thread` object that did not hold a readable id (for one operator line: keys only, never values). */
    oddThreadKeys?: string[];
  }
  | { type: 'failed'; webhookId?: string; messageId: string; errorCode?: number; /** our tag on the send, echoed back (loopConfirm.ts) */ passthrough?: string }
  /**
   * Known-bugs fix (20 Nov 2026): LoopMessage's report on one of OUR sends that is not a failure (message_scheduled, message_sent,
   * message_delivered), with the `passthrough` tag the send carried (DOCUMENTED: sent "alongside all webhooks associated with the outbound
   * message"). Never a turn and never answered: it only tells the sender LoopMessage has that message (transport/loopConfirm.ts).
   */
  | { type: 'status'; webhookId?: string; event: string; passthrough: string; messageId?: string }
  /**
   * Transport (tapbacks): a person's reaction on a message. DOCUMENTED: event `message_reaction` with `contact`, `reaction` (love, like,
   * dislike, laugh, emphasize, question, or an emoji) and `message_id`; the docs' example also carries `text`. ASSUMED: `message_id` is the
   * id of the message reacted to (Stash's send response gave it), and a removal comes as the reaction with a leading '-' (as on sends).
   */
  | { type: 'reaction'; webhookId?: string; messageId?: string; phone: string; reaction: string; text?: string }
  | {
    type: 'ignore'; webhookId?: string; reason: string;
    /**
     * Production readiness R5-3: a one-to-one text from an iMessage address that is an email (an Apple ID with the phone number not on
     * for iMessage). Stash knows people by number, so it is still not read, but the route answers it with one fixed line (a door line).
     */
    email?: { address: string; text: string; messageId?: string };
  };

/** R5-3: an iMessage address that is an email ("sam@icloud.com"), lower-cased, or null. */
export function appleIdEmail(contact: string): string | null {
  const s = contact.trim().toLowerCase().replace(/^mailto:/, '');
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** The inline-reply reference on one inbound body (see LoopEvent 'inbound'.replyTo). */
export function loopReplyTo(b: Record<string, unknown>): { replyTo?: { providerId: string; threadId?: string; exact: boolean }; oddThreadKeys?: string[] } {
  const direct = str(b.reply_to_id) ?? str(b.reply_to_message_id);
  if (direct) return { replyTo: { providerId: direct, exact: true } };
  const t = b.thread;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return {};
  const o = t as Record<string, unknown>;
  const exactId = str(o.reply_to_id) ?? str(o.reply_to_message_id);
  const root = str(o.initial_message_id) ?? str(o.message_id);
  const threadId = str(o.thread_id) ?? str(o.id);
  if (exactId) return { replyTo: { providerId: exactId, exact: true, ...(threadId ? { threadId } : {}) } };
  if (root) return { replyTo: { providerId: root, exact: false, ...(threadId ? { threadId } : {}) } };
  return { oddThreadKeys: Object.keys(o).slice(0, 12) };
}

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
 * LoopMessage transcribed) from a phone number count; groups and iMessage email addresses are ignored, because Stash knows people by
 * number. A one-to-one tapback (message_reaction) is returned as a 'reaction' (recorded, never answered: server/routes.ts).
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
    const tag = str(b.passthrough);
    if (tag) out.passthrough = tag;
    return out;
  }
  if (event === 'message_scheduled' || event === 'message_sent' || event === 'message_delivered') {
    const tag = str(b.passthrough);
    if (!tag) return { type: 'ignore', webhookId, reason: `event ${event}` };
    const messageId = str(b.message_id);
    return { type: 'status', webhookId, event, passthrough: tag.slice(0, 200), ...(messageId ? { messageId } : {}) };
  }
  if (event !== 'message_inbound' && event !== 'message_reaction') return { type: 'ignore', webhookId, reason: `event ${event || 'unknown'}` };
  if (b.group && typeof b.group === 'object') return { type: 'ignore', webhookId, reason: 'group chat' };
  const contact = typeof b.contact === 'string' ? b.contact : '';
  const phone = normalisePhone(contact);
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    // R5-3: a text (never a tapback) from an email address is still not read, but it carries what the route needs for its one line.
    const address = event === 'message_inbound' ? appleIdEmail(contact) : null;
    if (!address) return { type: 'ignore', webhookId, reason: 'not a phone number' };
    const said = typeof b.text === 'string' ? b.text : '';
    const mid = str(b.message_id);
    return { type: 'ignore', webhookId, reason: 'not a phone number', email: { address, text: said, ...(mid ? { messageId: mid } : {}) } };
  }
  if (event === 'message_reaction') {
    const reaction = str(b.reaction);
    if (!reaction) return { type: 'ignore', webhookId, reason: 'reaction without a reaction' };
    const messageId = str(b.message_id);
    const text = typeof b.text === 'string' && b.text.trim() ? b.text : undefined;
    return { type: 'reaction', webhookId, ...(messageId ? { messageId } : {}), phone, reaction: reaction.slice(0, 32), ...(text ? { text } : {}) };
  }
  // Review finding 6: `message_type` on a message_inbound (DOCUMENTED: text, reaction, sticker, location, audio, attachments). A reaction
  // is a tapback whatever event carries it: it goes to the reaction path (recorded, never a turn, never read as an answer), never to the
  // brain. Its own message_id is the reaction's, not the message reacted to (ASSUMED), so the message is found by the reply reference it
  // carries (thread / reply_to_id), else by the words in `text`. With no reaction value it is ignored: its text ("Loved "…"") is never read.
  // Sticker, location, audio and attachments go on exactly as before: words (or LoopMessage's transcription of a voice note) are read; with
  // MEDIA_ENABLED=1 a sticker's or location's attachment is read as a picture or refused with the line that says what Stash can read
  // (media/lines.ts); with nothing readable the message is ignored ('nothing to read').
  const messageType = str(b.message_type)?.toLowerCase();
  if (messageType === 'reaction') {
    const reaction = str(b.reaction);
    if (!reaction) return { type: 'ignore', webhookId, reason: 'reaction without a reaction' };
    const target = loopReplyTo(b).replyTo?.providerId;
    const text = typeof b.text === 'string' && b.text.trim() ? b.text : undefined;
    return { type: 'reaction', webhookId, ...(target ? { messageId: target } : {}), phone, reaction: reaction.slice(0, 32), ...(text ? { text } : {}) };
  }
  const speech = b.speech && typeof b.speech === 'object' ? (b.speech as Record<string, unknown>).text : undefined;
  const text = typeof b.text === 'string' && b.text.trim() ? b.text : typeof speech === 'string' ? speech : '';
  const media = o.media ? loopAttachments(b) : [];
  if (!text.trim() && media.length === 0) return { type: 'ignore', webhookId, reason: 'nothing to read' };
  const messageId = typeof b.message_id === 'string' && b.message_id ? b.message_id : undefined;
  const ref = loopReplyTo(b);
  return {
    type: 'inbound', webhookId, ...(messageId ? { messageId } : {}), phone, text: text.trim() ? text : '', ...(media.length > 0 ? { media } : {}),
    ...(ref.replyTo && ref.replyTo.providerId !== messageId ? { replyTo: ref.replyTo } : {}), ...(ref.oddThreadKeys ? { oddThreadKeys: ref.oddThreadKeys } : {}),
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

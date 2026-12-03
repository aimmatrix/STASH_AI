// Twilio WhatsApp over plain REST (no SDK): config, allow-list, send, and
// webhook signature checks.
//
// Sandbox limits (verify against current Twilio docs before relying on them):
//  - A person must first text the sandbox join code ("join <two-words>") from
//    their own WhatsApp before the sandbox can message them.
//  - Free-form (non-template) messages are only allowed within 24 hours of
//    that person's last message to us. Outside the window Twilio rejects the
//    send (error 63016); the control panel shows the session as closed. Stash
//    itself sends only an approved template there (transport/templates.ts).
//  - Sandbox membership expires after a few days; the person must re-join.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { normalisePhone } from '../store/store';
import { SEND_TIMEOUT_MS, isTimeout, neverReached, withSendTimeout } from './timeout';
import { contentVariables } from './templates';
import { parseAllowList, type AllowList } from './trust';
import type { InboundMedia } from '../types';

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  /** Sender as E.164 (the sandbox number), without the 'whatsapp:' prefix. */
  from: string;
  /**
   * Where Twilio reports what became of each message (TWILIO_STATUS_PATH on PUBLIC_BASE_URL), sent with every message as StatusCallback.
   * Absent with no https PUBLIC_BASE_URL: then nothing is reported and a message Twilio took is taken as delivered, as before.
   */
  statusCallback?: string;
}

/** The route Twilio posts a message's status to (server/routes.ts). */
export const TWILIO_STATUS_PATH = '/webhooks/twilio/status';

type Env = Record<string, string | undefined>;

/** The three Twilio values, or null when any is missing/blank. */
export function twilioConfig(env: Env): TwilioConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = env.TWILIO_AUTH_TOKEN?.trim();
  const from = env.TWILIO_WHATSAPP_FROM?.trim();
  if (!accountSid || !authToken || !from) return null;
  const base = env.PUBLIC_BASE_URL?.trim().replace(/\/+$/, '');
  return { accountSid, authToken, from: normalisePhone(from), ...(base && /^https:\/\//i.test(base) ? { statusCallback: base + TWILIO_STATUS_PATH } : {}) };
}

/** ALLOWED_WHATSAPP_NUMBERS: comma list -> E.164 numbers. Only these can ever be texted; `*` opens it to everyone signed up (transport/trust.ts AllowList). */
export function allowList(env: Env): AllowList {
  return parseAllowList(env.ALLOWED_WHATSAPP_NUMBERS, normalisePhone);
}

/**
 * `code` is a short, safe word for logs ("Twilio 63016", "HTTP 502", "timed out", "no answer"); `error` is the longer text kept with the message.
 * `refused`: the provider answered and said no (an HTTP 4xx), so the message certainly did not go. A 5xx, a timeout or no answer is NOT
 * refused: it may have gone (FAIL-SAFE: the scheduler then counts the day as used, task 8.1).
 */
export interface SendResult {
  ok: boolean; providerId?: string; error?: string; code?: string; refused?: true;
  /**
   * Hardening D4 (OPS-3), narrowed after the PR #333 review: the provider could not be reached at all (timeout.ts neverReached: DNS,
   * refused, no route), so nothing was sent and it may be tried again (transport/index.ts SEND_RETRY_DELAYS_MS). A 5xx, a reset or a
   * timeout is never this: the provider may have created the message, and a second text is worse than a lost one.
   */
  retryable?: true;
}

/** POST one WhatsApp message through Twilio's REST API. Never throws; never puts the token in `error`. */
export async function sendWhatsApp(
  cfg: TwilioConfig,
  toE164: string,
  body: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  return postMessage(cfg, toE164, { Body: body }, fetchImpl);
}

/**
 * POST one approved WhatsApp template through Twilio's Content API (task 8.1): `ContentSid` and `ContentVariables` ({"1": "£198"}),
 * no Body. Used only outside the 24-hour window (transport/templates.ts). Never throws; never puts the token in `error`.
 */
export async function sendWhatsAppTemplate(
  cfg: TwilioConfig,
  toE164: string,
  contentSid: string,
  vars: readonly string[],
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  // A template with no variables is sent with its SID alone.
  const content: Record<string, string> = vars.length > 0 ? { ContentSid: contentSid, ContentVariables: contentVariables(vars) } : { ContentSid: contentSid };
  return postMessage(cfg, toE164, content, fetchImpl);
}

async function postMessage(
  cfg: TwilioConfig,
  toE164: string,
  content: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<SendResult> {
  const scrub = (s: string) => (cfg.authToken ? s.split(cfg.authToken).join('[hidden]') : s);
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`;
  const form = new URLSearchParams({
    From: `whatsapp:${normalisePhone(cfg.from)}`,
    To: `whatsapp:${normalisePhone(toE164)}`,
    ...content,
    ...(cfg.statusCallback ? { StatusCallback: cfg.statusCallback } : {}),
  });
  const auth = Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64');
  try {
    return await withSendTimeout(async (signal) => {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: form.toString(),
        signal,
      });
      let json: { sid?: unknown; code?: unknown; message?: unknown } = {};
      try { json = (await res.json()) as typeof json; } catch { /* non-JSON error page */ }
      if (res.ok) {
        return { ok: true, providerId: typeof json.sid === 'string' ? json.sid : undefined } as SendResult;
      }
      const code = json.code !== undefined ? ` (code ${String(json.code)})` : '';
      const message = typeof json.message === 'string' ? json.message : `HTTP ${res.status}`;
      const short = typeof json.code === 'number' || (typeof json.code === 'string' && /^\d{1,6}$/.test(json.code)) ? `Twilio ${json.code}` : `HTTP ${res.status}`;
      const r: SendResult = { ok: false, error: scrub(`Twilio rejected the message${code}: ${message}`), code: short };
      if (res.status >= 400 && res.status < 500) r.refused = true;
      // Production readiness R5-1: a rate limit (HTTP 429, Twilio error 20429) certainly created nothing: tried again after the backoff.
      if (res.status === 429 || json.code === 20429 || json.code === '20429') r.retryable = true;
      return r;
    });
  } catch (err) {
    const timedOut = isTimeout(err);
    const message = timedOut ? `timed out after ${SEND_TIMEOUT_MS / 1000} seconds` : err instanceof Error ? err.message : 'unknown error';
    const r: SendResult = { ok: false, error: scrub(`Could not reach Twilio: ${message}`), code: timedOut ? 'timed out' : 'no answer' };
    if (!timedOut && neverReached(err)) r.retryable = true; // PR #333 review: only a send that never reached Twilio is tried again
    return r;
  }
}

export type SignatureParams = Record<string, string | string[] | undefined>;

/**
 * X-Twilio-Signature: base64(HMAC-SHA1(authToken, fullUrl + each POST param
 * name+value, names sorted)). `url` must be exactly the URL Twilio was given
 * (scheme, host, path, query). A repeated param contributes each value in turn.
 */
export function computeSignature(authToken: string, url: string, params: SignatureParams): string {
  let data = url;
  for (const key of Object.keys(params).sort()) {
    const v = params[key];
    if (v === undefined) continue;
    for (const one of Array.isArray(v) ? [...v].sort() : [v]) data += key + one;
  }
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
}

/** Constant-time check of a received X-Twilio-Signature. */
export function verifySignature(authToken: string, url: string, params: SignatureParams, signature: string): boolean {
  if (typeof signature !== 'string' || signature.length === 0) return false;
  const expected = Buffer.from(computeSignature(authToken, url, params));
  const got = Buffer.from(signature);
  if (expected.length !== got.length) return false;
  return timingSafeEqual(expected, got);
}

/** Twilio sends at most 10 media items with one message. */
const TWILIO_MAX_MEDIA = 10;

/**
 * The pictures (or other files) on one Twilio webhook (task 9.4): NumMedia, then MediaUrl<n> and MediaContentType<n> for each.
 * Only read when MEDIA_ENABLED=1 (server/routes.ts). The URLs are Twilio's (api.twilio.com, fetched with the account's basic auth by
 * media/fetch.ts); a missing or odd entry is left out. FAIL-SAFE: an unreadable NumMedia means no media.
 */
export function twilioMedia(params: Record<string, unknown>): InboundMedia[] {
  const raw = typeof params.NumMedia === 'string' ? params.NumMedia.trim() : '';
  if (!/^\d{1,2}$/.test(raw)) return [];
  const n = Math.min(Number(raw), TWILIO_MAX_MEDIA);
  const out: InboundMedia[] = [];
  for (let i = 0; i < n; i += 1) {
    const url = params[`MediaUrl${i}`];
    const type = params[`MediaContentType${i}`];
    if (typeof url !== 'string' || !url.trim()) continue;
    out.push({ url: url.trim(), contentType: typeof type === 'string' ? type.trim().toLowerCase() : '' });
  }
  return out;
}

/** The Authorization header for fetching this account's media from api.twilio.com (never sent to any other host: media/fetch.ts). */
export function twilioMediaAuth(cfg: TwilioConfig): string {
  return `Basic ${Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64')}`;
}

/**
 * One Twilio status callback, read (WhatsApp like iMessage: LoopMessage reports a message it could not deliver, transport/loopmessage.ts
 * 'failed'). `failed` or `undelivered` is a message Twilio took and WhatsApp did not deliver (63016 outside the window, 63051 a blocked
 * sender, 63024 a number not on WhatsApp): { sid, code }. Every other status (queued, sent, delivered, read), or no MessageSid: null.
 */
export function twilioFailedStatus(params: Record<string, unknown>): { sid: string; code?: string } | null {
  const sid = typeof params.MessageSid === 'string' ? params.MessageSid.trim() : '';
  const status = typeof params.MessageStatus === 'string' ? params.MessageStatus.trim().toLowerCase() : '';
  if (!sid || (status !== 'failed' && status !== 'undelivered')) return null;
  const code = typeof params.ErrorCode === 'string' && /^\d{1,6}$/.test(params.ErrorCode.trim()) ? params.ErrorCode.trim() : undefined;
  return { sid, ...(code ? { code } : {}) };
}

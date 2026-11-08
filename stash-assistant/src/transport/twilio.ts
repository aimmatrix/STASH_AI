// Twilio WhatsApp over plain REST (no SDK): config, allow-list, send, and
// webhook signature checks.
//
// Sandbox limits (verify against current Twilio docs before relying on them):
//  - A person must first text the sandbox join code ("join <two-words>") from
//    their own WhatsApp before the sandbox can message them.
//  - Free-form (non-template) messages are only allowed within 24 hours of
//    that person's last message to us. Outside the window Twilio rejects the
//    send (error 63016); the control panel shows the session as closed.
//  - Sandbox membership expires after a few days; the person must re-join.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { normalisePhone } from '../store/store';

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  /** Sender as E.164 (the sandbox number), without the 'whatsapp:' prefix. */
  from: string;
}

type Env = Record<string, string | undefined>;

/** The three Twilio values, or null when any is missing/blank. */
export function twilioConfig(env: Env): TwilioConfig | null {
  const accountSid = env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = env.TWILIO_AUTH_TOKEN?.trim();
  const from = env.TWILIO_WHATSAPP_FROM?.trim();
  if (!accountSid || !authToken || !from) return null;
  return { accountSid, authToken, from: normalisePhone(from) };
}

/** ALLOWED_WHATSAPP_NUMBERS: comma list -> E.164 numbers. Only these can ever be texted. */
export function allowList(env: Env): string[] {
  return (env.ALLOWED_WHATSAPP_NUMBERS ?? '')
    .split(',')
    .map((s) => normalisePhone(s.trim()))
    .filter((s) => s.length > 0);
}

export interface SendResult { ok: boolean; providerId?: string; error?: string }

const SEND_TIMEOUT_MS = 10_000;

/** POST one WhatsApp message through Twilio's REST API. Never throws; never puts the token in `error`. */
export async function sendWhatsApp(
  cfg: TwilioConfig,
  toE164: string,
  body: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SendResult> {
  const scrub = (s: string) => (cfg.authToken ? s.split(cfg.authToken).join('[hidden]') : s);
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.accountSid)}/Messages.json`;
  const form = new URLSearchParams({
    From: `whatsapp:${normalisePhone(cfg.from)}`,
    To: `whatsapp:${normalisePhone(toE164)}`,
    Body: body,
  });
  const auth = Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
      signal: controller.signal,
    });
    let json: { sid?: unknown; code?: unknown; message?: unknown } = {};
    try { json = (await res.json()) as typeof json; } catch { /* non-JSON error page */ }
    if (res.ok) {
      return { ok: true, providerId: typeof json.sid === 'string' ? json.sid : undefined };
    }
    const code = json.code !== undefined ? ` (code ${String(json.code)})` : '';
    const message = typeof json.message === 'string' ? json.message : `HTTP ${res.status}`;
    return { ok: false, error: scrub(`Twilio rejected the message${code}: ${message}`) };
  } catch (err) {
    const aborted = err instanceof Error && err.name === 'AbortError';
    const message = aborted ? 'timed out after 10 seconds' : err instanceof Error ? err.message : 'unknown error';
    return { ok: false, error: scrub(`Could not reach Twilio: ${message}`) };
  } finally {
    clearTimeout(timer);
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

// The "Stash is typing…" bubble and reactions on a person's text (TYPING_ENABLED=1, REACTIONS_ENABLED=1).
//
// Provider facts (checked 15 Nov 2026; re-check before relying on them):
//  - LoopMessage (iMessage): POST /api/v1/message/show-typing/ with the inbound `message_id`, `typing` (seconds, max 60) and `read`
//    (marks the chat read). The bubble hides itself when Stash's reply goes. It fails if the chat has had no two-way traffic for 5
//    minutes, so it is only ever shown right after the person texted. Tapbacks: POST /api/v1/message/send/ with `contact`, the inbound
//    `message_id` and `reaction` (love, like, dislike, laugh, emphasize, question).
//  - Twilio (WhatsApp): POST https://messaging.twilio.com/v3/Indicators/Typing.json, JSON {"channel": "WHATSAPP", "messageId": <the
//    inbound MessageSid>}, basic auth with the account SID and token. It also marks their message read, and shows for at most 25
//    seconds or until the reply lands. Probed live 15 Nov 2026: "WHATSAPP" is accepted (a made-up SID gets 404 code 21211), a
//    lower-case "whatsapp" gets 400. Public Beta at Twilio.
//  - Twilio documents NO way for a business to send a WhatsApp reaction (Meta's own Cloud API has one; searched 15 Nov 2026, and an
//    independent check found none either). So on WhatsApp a reaction is not sent: `reactWhatsApp` answers { ok: false, unsupported: true } without a network call, and the caller only logs it.
//
// Every call here is a nicety: it never throws, never blocks a reply for long (the shared send timeout), and never puts a key in a log.
import type { LoopConfig } from './loopmessage';
import type { TwilioConfig } from './twilio';
import { normalisePhone } from '../store/store';
import { SEND_TIMEOUT_MS, isTimeout, withSendTimeout } from './timeout';
import type { Reaction } from '../brain/reaction';

export interface PresenceResult { ok: boolean; error?: string; unsupported?: true; /** The provider's error code, when it gave one (LoopMessage 510 = no two-way chat in 5 minutes). */ code?: string }

const LOOP_TYPING_URL = 'https://a.loopmessage.com/api/v1/message/show-typing/';
const LOOP_SEND_URL = 'https://a.loopmessage.com/api/v1/message/send/';
const TWILIO_TYPING_URL = 'https://messaging.twilio.com/v3/Indicators/Typing.json';

/** LoopMessage's longest typing bubble, in seconds. */
export const IMESSAGE_TYPING_MAX_S = 60;
/** How long WhatsApp shows the bubble before it hides by itself. */
export const WHATSAPP_TYPING_MS = 25_000;

/** Per-call options: `signal` aborts the request (the reply went, or the wait ran out); `timeoutMs` defaults to the shared send timeout. */
export interface CallOpts { signal?: AbortSignal; timeoutMs?: number }

async function post(url: string, headers: Record<string, string>, body: string, fetchImpl: typeof fetch, secrets: string[], who: string, o: CallOpts = {}): Promise<PresenceResult> {
  const scrub = (s: string) => secrets.reduce((acc, k) => (k ? acc.split(k).join('[hidden]') : acc), s);
  if (o.signal?.aborted) return { ok: false, error: `${who}: not asked, the reply already went` };
  try {
    return await withSendTimeout(async (timeoutSignal) => {
      const signal = o.signal ? AbortSignal.any([timeoutSignal, o.signal]) : timeoutSignal;
      const res = await fetchImpl(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' }, body, signal });
      let json: { success?: unknown; code?: unknown; message?: unknown } = {};
      try { json = (await res.json()) as typeof json; } catch { /* non-JSON answer */ }
      if (res.ok && json.success !== false) return { ok: true };
      const code = json.code !== undefined ? String(json.code) : undefined;
      const message = typeof json.message === 'string' ? json.message : `HTTP ${res.status}`;
      return { ok: false, error: scrub(`${who} said no${code ? ` (code ${code})` : ''}: ${message}`), ...(code ? { code } : {}) };
    }, o.timeoutMs ?? SEND_TIMEOUT_MS);
  } catch (err) {
    const message = isTimeout(err) ? (o.signal?.aborted ? 'stopped, the reply already went' : `timed out after ${(o.timeoutMs ?? SEND_TIMEOUT_MS) / 1000} seconds`) : err instanceof Error ? err.message : 'unknown error';
    return { ok: false, error: scrub(`Could not reach ${who}: ${message}`) };
  }
}

/** Shows the typing bubble in the iMessage chat for `seconds` (1 to 60) and marks the person's text read. */
export function typingIMessage(cfg: LoopConfig, messageId: string, seconds: number, fetchImpl: typeof fetch = fetch, o: CallOpts = {}): Promise<PresenceResult> {
  const typing = Math.max(1, Math.min(IMESSAGE_TYPING_MAX_S, Math.round(seconds)));
  return post(LOOP_TYPING_URL, { Authorization: cfg.apiKey }, JSON.stringify({ message_id: messageId, typing, read: true }), fetchImpl, [cfg.apiKey], 'LoopMessage', o);
}

/** Puts a tapback on the person's iMessage. */
export function reactIMessage(cfg: LoopConfig, toE164: string, messageId: string, reaction: Reaction, fetchImpl: typeof fetch = fetch): Promise<PresenceResult> {
  const body: Record<string, string> = { contact: normalisePhone(toE164), message_id: messageId, reaction };
  if (cfg.sender) body.sender = cfg.sender;
  return post(LOOP_SEND_URL, { Authorization: cfg.apiKey }, JSON.stringify(body), fetchImpl, [cfg.apiKey], 'LoopMessage');
}

/** Shows the typing bubble in the WhatsApp chat (and marks the person's message read). */
export function typingWhatsApp(cfg: TwilioConfig, messageSid: string, fetchImpl: typeof fetch = fetch, o: CallOpts = {}): Promise<PresenceResult> {
  const auth = Buffer.from(`${cfg.accountSid}:${cfg.authToken}`).toString('base64');
  return post(TWILIO_TYPING_URL, { Authorization: `Basic ${auth}` }, JSON.stringify({ channel: 'WHATSAPP', messageId: messageSid }), fetchImpl, [cfg.authToken, auth], 'Twilio', o);
}

/** Twilio documents no way to send a WhatsApp reaction (see the header): nothing is sent. */
export async function reactWhatsApp(): Promise<PresenceResult> {
  return { ok: false, unsupported: true, error: 'Twilio documents no API for sending a WhatsApp reaction' };
}

/** Longest the reply waits for the first typing call; the call itself is cut off (aborted) at the same moment. */
export const TYPING_READY_CAP_MS = 1_500;
/** LoopMessage's "no recent conversation" refusal: the chat has had no two-way traffic in the last 5 minutes. */
export const LOOP_NO_RECENT_CHAT = '510';
/**
 * iMessage: once LoopMessage has taken the bubble, the reply waits this long before it starts. A rules reply is ready in well under a
 * second, and the reply hides the bubble, so without a hold the bubble came and went before the person's phone drew it (seen live
 * 15 Nov 2026: three accepted bubbles, none on screen).
 */
export const IMESSAGE_TYPING_HOLD_MS = 1_500;
/** iMessage's cap on the first bubble: room for the tapback and one more try after a 510. */
export const IMESSAGE_READY_CAP_MS = 2_500;
/** Longest a repeat of the bubble may take before it is cut off. */
const TYPING_REPEAT_TIMEOUT_MS = 3_000;

/**
 * Keeps a typing bubble up until `ended` settles: shows it at once, then again every `everyMs`, at most `maxShows` times in all (a stuck
 * reply must not leave "typing…" up for minutes). A repeat is skipped once `replied()` says a message has gone to the person.
 * Returns a promise that settles when the first show has been answered or after `readyCapMs`, whichever is first; the caller starts the
 * reply after it. When the cap is hit, or `ended` settles, every typing request still in flight is ABORTED. Limit, said plainly: an
 * abort stops our side; a request the provider had already accepted may still show the bubble briefly (LoopMessage hides it on the
 * next message; WhatsApp after 25 seconds). It never rejects. A refusal stops the repeats (asking again would get the same no).
 * `holdMs`: once the first show is accepted (inside the cap), the promise settles that much later, so the bubble is seen.
 */
export function typingWhile(
  ended: Promise<unknown>,
  show: (o: CallOpts) => Promise<PresenceResult>,
  o: { everyMs: number; maxShows: number; onFail?: (r: PresenceResult) => void; readyCapMs?: number; replied?: () => boolean; holdMs?: number },
): Promise<void> {
  const capMs = o.readyCapMs ?? TYPING_READY_CAP_MS;
  const stopAll = new AbortController();
  let done = false;
  let shows = 0;
  let timer: NodeJS.Timeout | undefined;
  const stop = () => { done = true; if (timer) clearTimeout(timer); stopAll.abort(); };
  const once = (timeoutMs: number): Promise<void> => {
    if (done || shows >= o.maxShows || (shows > 0 && o.replied?.())) return Promise.resolve();
    shows += 1;
    return show({ signal: stopAll.signal, timeoutMs }).then((r) => {
      if (done) return;
      if (!r.ok) { done = true; o.onFail?.(r); return; }
      if (shows < o.maxShows) { timer = setTimeout(() => { void once(TYPING_REPEAT_TIMEOUT_MS); }, o.everyMs); timer.unref?.(); }
    }, () => { done = true; });
  };
  ended.then(stop, stop);
  let cap: NodeJS.Timeout | undefined;
  const capped = new Promise<'cap'>((resolve) => { cap = setTimeout(() => resolve('cap'), capMs); cap.unref?.(); });
  let firstOk = false;
  const first = once(capMs).then(() => { firstOk = shows === 1 && !done; });
  return Promise.race([first.then(() => 'shown' as const), capped]).then((r) => {
    if (cap) clearTimeout(cap);
    if (r === 'cap') { stop(); return; } // too slow: the reply goes now, so a late bubble must not follow it
    // The bubble is up: give it a moment on screen before the reply (which hides it) can go. Never after a refusal.
    const hold = o.holdMs ?? 0;
    if (firstOk && hold > 0) return new Promise<void>((resolve) => { setTimeout(resolve, hold).unref?.(); });
  });
}

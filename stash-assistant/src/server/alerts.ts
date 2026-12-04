// Production readiness (23 Nov 2026, review R6-7): nothing paged the owner. ALERT_WEBHOOK_URL (optional, https) gets a short POST
// `{"text": "..."}` (the shape Slack incoming webhooks and Discord's /slack-compatible hooks take) when the service turns degraded, when
// it is healthy again, and with the daily summary line. The text is fixed sentences and counts: no person, no id, no number, no message,
// no value of a setting. The address itself holds a token: it is never logged.
//
// No retry storm: each post has a 5-second limit and is never retried; a change is posted at most once every ALERT_MIN_GAP_MS (a service
// that flaps posts the state it is in at the end of the gap, once); one post at a time.
//
// Security review 4 Dec 2026: ALERT_TEXT_TO (optional, the owner's number with its country code) gets the same lines as an iMessage, so
// an alert reaches a phone with no Slack or Discord to set up. Texted: a change into or out of degraded, and a `security:` line
// (server/securityCounters.ts). NOT texted: the daily summary (it stays in the log and the webhook). At most ALERT_TEXTS_PER_HOUR an
// hour, never retried, and the number is never logged. LIMIT: when iMessage itself is what broke, the text cannot arrive; the webhook
// and an uptime monitor on /api/health cover that.
import { errorName } from '../log';

type Env = Record<string, string | undefined>;

export const ALERT_TIMEOUT_MS = 5_000;
export const ALERT_MIN_GAP_MS = 10 * 60_000;
/** The most alert texts in one hour (a fixed window from the first): an alert must never become a flood on the owner's phone. */
export const ALERT_TEXTS_PER_HOUR = 6;
const HOUR_MS = 60 * 60_000;

/** The webhook address, or null when unset or not https. */
export function alertWebhookUrl(env: Env): string | null {
  const raw = env.ALERT_WEBHOOK_URL?.trim();
  if (!raw) return null;
  try { return new URL(raw).protocol === 'https:' ? raw : null; } catch { return null; }
}

/** The number alerts are texted to (E.164), or null when unset or not a number with its country code. */
export function alertTextTo(env: Env): string | null {
  const raw = env.ALERT_TEXT_TO?.trim();
  return raw && /^\+\d{8,15}$/.test(raw) ? raw : null;
}

/**
 * Owner request, 4 Dec 2026 (brain/reportTurn.ts): where a report from the chat is texted. REPORT_TEXT_TO when set (another number than
 * the alerts), else ALERT_TEXT_TO; null when neither is a number with its country code.
 */
export function reportTextTo(env: Env): string | null {
  const raw = env.REPORT_TEXT_TO?.trim();
  if (raw) return /^\+\d{8,15}$/.test(raw) ? raw : null;
  return alertTextTo(env);
}

export interface Alerts {
  /** The health now: posts only on a change (into or out of degraded), at most once per ALERT_MIN_GAP_MS. */
  health(ok: boolean, reasons: string[]): void;
  /** One line as it is (the daily summary: counts only). The webhook only: never texted. */
  note(text: string): void;
  /** A `security:` line (fixed words and one count): the webhook and the text. */
  security(text: string): void;
  /** Settles when the post in flight (if any) has finished (tests). */
  idle(): Promise<void>;
}

export function createAlerts(o: {
  /** The webhook address (alertWebhookUrl), when there is one. */
  url?: string | null;
  /** Sends one line to the owner's phone; answers null when sent, else a short reason (never the number). */
  text?: (line: string) => Promise<string | null>;
  label: string; fetchImpl?: typeof fetch; now?: () => number; log?: (line: string) => void;
}): Alerts {
  const fetchImpl = o.fetchImpl ?? fetch;
  const now = o.now ?? Date.now;
  let postedOk = true; // a server starts healthy: only a change is worth a message
  let lastChangePostAt = -Infinity;
  let inFlight: Promise<void> = Promise.resolve();
  let busy = false;
  let textWindowStart = -Infinity;
  let textsInWindow = 0;
  /** May one more text go this hour? (Counts it when it may.) */
  const textAllowed = (): boolean => {
    const t = now();
    if (!(t - textWindowStart < HOUR_MS)) { textWindowStart = t; textsInWindow = 0; }
    if (textsInWindow >= ALERT_TEXTS_PER_HOUR) return false;
    textsInWindow += 1;
    return true;
  };
  const post = (text: string, toPhone: boolean): boolean => {
    if (busy) return false;
    const texting = toPhone && o.text !== undefined && textAllowed();
    if (!o.url && !texting) return false;
    busy = true;
    inFlight = (async () => {
      try {
        if (o.url) {
          try {
            const res = await fetchImpl(o.url, {
              method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
            });
            try { await res.arrayBuffer(); } catch { /* nothing to read */ }
            if (!res.ok) o.log?.(`alert webhook answered ${res.status}`);
          } catch (err) {
            o.log?.(`alert webhook failed (${errorName(err)})`);
          }
        }
        if (texting) {
          try {
            const why = await o.text!(text);
            // The reason is a short provider code; anything that could be a phone number (7 or more digits in a row) is dropped anyway.
            if (why !== null) o.log?.(`alert text was not sent (${why.replace(/[^A-Za-z0-9 ]/g, '').replace(/\d{7,}/g, '').trim().slice(0, 40)})`);
          } catch (err) {
            o.log?.(`alert text failed (${errorName(err)})`);
          }
        }
      } finally {
        busy = false;
      }
    })();
    return true;
  };
  return {
    health(ok, reasons) {
      if (ok === postedOk) return;
      if (now() - lastChangePostAt < ALERT_MIN_GAP_MS) return;
      const text = ok ? `${o.label} is healthy again.` : `${o.label} is degraded: ${reasons.join('; ') || 'see the detailed health view'}.`;
      if (post(text, true)) { postedOk = ok; lastChangePostAt = now(); }
    },
    note(text) { post(`${o.label}: ${text}`, false); },
    security(text) { post(`${o.label}: ${text}`, true); },
    idle: () => inFlight,
  };
}

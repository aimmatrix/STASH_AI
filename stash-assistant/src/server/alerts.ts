// Production readiness (23 Nov 2026, review R6-7): nothing paged the owner. ALERT_WEBHOOK_URL (optional, https) gets a short POST
// `{"text": "..."}` (the shape Slack incoming webhooks and Discord's /slack-compatible hooks take) when the service turns degraded, when
// it is healthy again, and with the daily summary line. The text is fixed sentences and counts: no person, no id, no number, no message,
// no value of a setting. The address itself holds a token: it is never logged.
//
// No retry storm: each post has a 5-second limit and is never retried; a change is posted at most once every ALERT_MIN_GAP_MS (a service
// that flaps posts the state it is in at the end of the gap, once); one post at a time.
import { errorName } from '../log';

type Env = Record<string, string | undefined>;

export const ALERT_TIMEOUT_MS = 5_000;
export const ALERT_MIN_GAP_MS = 10 * 60_000;

/** The webhook address, or null when unset or not https. */
export function alertWebhookUrl(env: Env): string | null {
  const raw = env.ALERT_WEBHOOK_URL?.trim();
  if (!raw) return null;
  try { return new URL(raw).protocol === 'https:' ? raw : null; } catch { return null; }
}

export interface Alerts {
  /** The health now: posts only on a change (into or out of degraded), at most once per ALERT_MIN_GAP_MS. */
  health(ok: boolean, reasons: string[]): void;
  /** One line as it is (the daily summary: counts only). */
  note(text: string): void;
  /** Settles when the post in flight (if any) has finished (tests). */
  idle(): Promise<void>;
}

export function createAlerts(o: { url: string; label: string; fetchImpl?: typeof fetch; now?: () => number; log?: (line: string) => void }): Alerts {
  const fetchImpl = o.fetchImpl ?? fetch;
  const now = o.now ?? Date.now;
  let postedOk = true; // a server starts healthy: only a change is worth a message
  let lastChangePostAt = -Infinity;
  let inFlight: Promise<void> = Promise.resolve();
  let busy = false;
  const post = (text: string): boolean => {
    if (busy) return false;
    busy = true;
    inFlight = (async () => {
      try {
        const res = await fetchImpl(o.url, {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(ALERT_TIMEOUT_MS),
        });
        try { await res.arrayBuffer(); } catch { /* nothing to read */ }
        if (!res.ok) o.log?.(`alert webhook answered ${res.status}`);
      } catch (err) {
        o.log?.(`alert webhook failed (${errorName(err)})`);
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
      if (post(text)) { postedOk = ok; lastChangePostAt = now(); }
    },
    note(text) { post(`${o.label}: ${text}`); },
    idle: () => inFlight,
  };
}

/**
 * Analytics delivery health (final_design.md §A.3, §D.3).
 *
 * The SDK loses events silently in four ways, and this counts each one in
 * memory for the life of the process:
 *   - httpDrops      a batch (/batch/) got an HTTP error after its retries; the
 *                    SDK then DELETES the batch (5xx and 429 included)
 *   - networkErrors  a PostHog request failed without a response (a flush
 *                    keeps its batch)
 *   - overflow       an event was enqueued into a full queue (1000), so the
 *                    oldest queued event was dropped
 *   - shed           before_send dropped a `$autocapture` because the queue was
 *                    already 60% full (lib/analyticsContext.ts)
 *   - policyFailures the before_send policy backstop failed and dropped an event
 *
 * On the first `background` after any loss (drop, overflow, shed or policy
 * failure; network errors alone lose nothing) it sends one
 * `analytics_delivery_issue` with every counter as a count band, at most once
 * per process. No SDK numbers change.
 *
 * Imported by lib/posthog.ts, so it must not import lib/analytics.ts or
 * lib/posthog.ts at load time (that would be a require cycle); `track` is
 * required lazily when the one event is sent. Nothing here ever throws.
 */

import { AppState, type AppStateStatus } from 'react-native';
import { countBand } from './analyticsPolicy';

/** The SDK's own queue cap (lib/posthog.ts maxQueueSize). */
export const QUEUE_MAX = 1000;

type HealthCounters = {
  httpDrops: number;
  networkErrors: number;
  overflow: number;
  shed: number;
  policyFailures: number;
};

/** The few client members read here (the real PostHog client, or a test double). */
export type HealthClient = {
  on?: (event: string, cb: (...args: unknown[]) => void) => unknown;
  getPersistedProperty?: (key: never) => unknown;
};

const counters: HealthCounters = { httpDrops: 0, networkErrors: 0, overflow: 0, shed: 0, policyFailures: 0 };
let client: HealthClient | null = null;
let started = false;
let reported = false;
let appStateSub: { remove: () => void } | null = null;
let errorUnsub: (() => void) | null = null;

/**
 * Events waiting in the SDK queue, or null when unknown. `getPersistedProperty`
 * reads the SDK's preloaded in-memory copy; the key is the literal 'queue'
 * (PostHogPersistedProperty.Queue, not re-exported by the RN package).
 */
export function readQueueLength(target: HealthClient | null | undefined = client): number | null {
  try {
    if (!target || typeof target.getPersistedProperty !== 'function') return null;
    const queue = target.getPersistedProperty('queue' as never);
    return Array.isArray(queue) ? queue.length : null;
  } catch {
    return null;
  }
}

/** Called for every event about to be enqueued: a full queue drops its oldest event. */
export function noteQueueLength(length: number | null): void {
  if (typeof length === 'number' && length >= QUEUE_MAX) counters.overflow += 1;
}

/** before_send shed a `$autocapture` under backpressure. */
export function noteShed(): void {
  counters.shed += 1;
}

/** The before_send policy backstop failed internally and dropped an event. */
export function notePolicyFailure(): void {
  counters.policyFailures += 1;
}

function lossCount(): number {
  return counters.httpDrops + counters.overflow + counters.shed + counters.policyFailures;
}

function reportOnce(): void {
  if (reported || lossCount() <= 0) return;
  reported = true;
  const queue = readQueueLength();
  // Lazy: lib/analytics imports lib/posthog, which imports this module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { track } = require('./analytics') as typeof import('./analytics');
  track('analytics_delivery_issue', {
    http_drops_band: countBand(counters.httpDrops),
    overflow_band: countBand(counters.overflow),
    shed_band: countBand(counters.shed),
    network_errors_band: countBand(counters.networkErrors),
    policy_failures_band: countBand(counters.policyFailures),
    queue_band: countBand(queue ?? 0),
  });
}

/**
 * The URL a failed PostHog request went to, or ''. A `PostHogFetchHttpError`
 * keeps the fetch Response, and RN's fetch sets `Response.url` (falling back to
 * the request URL).
 */
function failedRequestUrl(err: object): string {
  const response = (err as { response?: unknown }).response;
  const url = response && typeof response === 'object' ? (response as { url?: unknown }).url : undefined;
  return typeof url === 'string' ? url : '';
}

/**
 * The SDK emits 'error' for every failed request, not only event batches:
 * /flags, remote config (/array/<key>/config) and surveys failures lose no
 * event, so an HTTP error counts as a drop only for the batch endpoint. A
 * network error carries no URL, so every one counts (network errors never
 * trigger the report on their own). Anything else (a JSON parse failure, the
 * surveys status Error) is not delivery and is ignored.
 */
function onError(err: unknown): void {
  try {
    if (!err || typeof err !== 'object') return;
    const name = (err as { name?: unknown }).name;
    if (name === 'PostHogFetchHttpError') {
      if (failedRequestUrl(err).includes('/batch')) counters.httpDrops += 1;
    } else if (name === 'PostHogFetchNetworkError') {
      counters.networkErrors += 1;
    }
  } catch {
    // counting only
  }
}

/**
 * Start counting for the real client (lib/posthog.ts, right after construction).
 * Idempotent; never throws.
 */
export function startAnalyticsHealth(target: HealthClient): void {
  try {
    if (started) return;
    started = true;
    client = target;
    if (typeof target.on === 'function') {
      const unsub = target.on('error', onError);
      if (typeof unsub === 'function') errorUnsub = unsub as () => void;
    }
    appStateSub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next !== 'background') return;
      try {
        reportOnce();
      } catch {
        // Health reporting must never reach the app.
      }
    });
  } catch {
    // Analytics must never crash the app.
  }
}

/** A copy of the counters (tests, diagnostics). */
export function getAnalyticsHealthCounters(): Readonly<HealthCounters> {
  return { ...counters };
}

export function __resetAnalyticsHealthForTests(): void {
  counters.httpDrops = 0;
  counters.networkErrors = 0;
  counters.overflow = 0;
  counters.shed = 0;
  counters.policyFailures = 0;
  reported = false;
  started = false;
  client = null;
  try {
    appStateSub?.remove();
  } catch {
    // ignore
  }
  appStateSub = null;
  try {
    errorUnsub?.();
  } catch {
    // ignore
  }
  errorUnsub = null;
}

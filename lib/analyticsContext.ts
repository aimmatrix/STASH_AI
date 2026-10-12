/**
 * Common analytics context and the SDK-side policy (final_design.md §B, §D.1).
 *
 * - `buildAppProperties(base)`: the static per-process context PostHog stamps on
 *   EVERY message (custom events, `$screen`, `$autocapture`, lifecycle,
 *   `$identify`/`$set`), passed as `customAppProperties` in lib/posthog.ts.
 *   Never `register()`ed, so `reset()` cannot clear it and an OTA never carries
 *   the previous bundle's values.
 * - `BEFORE_SEND`: the SDK's before_send pipeline, in order: drop launch URLs,
 *   shed `$autocapture` under queue pressure, the privacy backstop, then the
 *   event's local time. The SDK runs each step fail-open, so each catches its
 *   own errors (the backstop fails CLOSED: its event is dropped).
 * - The identity-reset cause note that AuthContext reads when it resets.
 *
 * Imported by lib/posthog.ts: it must not import lib/analytics.ts or
 * lib/posthog.ts (a require cycle). Native modules are required lazily inside
 * try, so a missing one only drops its own properties.
 */

import { Platform } from 'react-native';
import { ANALYTICS_SCHEMA } from './analyticsCatalogue';
import { noteQueueLength, notePolicyFailure, noteShed, readQueueLength, type HealthClient } from './analyticsHealth';
import { FORBIDDEN_KEYS, FORBIDDEN_KEY_PATTERNS, LEGACY_EXEMPTIONS, recordPolicyViolation } from './analyticsPolicy';
import { scrubLifecycleUrls } from './posthogAutocapture';

type Props = Record<string, unknown>;

/** The before_send event shape (@posthog/core CaptureEvent), loosely typed. */
export type BeforeSendEvent = {
  uuid?: string;
  event: string;
  properties?: Props;
  $set?: Props;
  $set_once?: Props;
  timestamp?: Date;
};

// ─── Static per-process context (§B.1) ───────────────────────────────────────

type ExpoUpdatesLike = {
  updateId?: string | null;
  isEmbeddedLaunch?: boolean;
  isEmergencyLaunch?: boolean;
  channel?: string | null;
};

const KNOWN_CHANNELS = new Set(['production', 'preview', 'development']);
const ANDROID_EMULATOR_MODEL = /sdk_gphone|Emulator|Android SDK built for/;

function isDevBundle(): boolean {
  try {
    return typeof __DEV__ !== 'undefined' && __DEV__ === true;
  } catch {
    return false;
  }
}

function platformConstants(): Record<string, unknown> {
  const constants = (Platform as unknown as { constants?: unknown }).constants;
  return constants && typeof constants === 'object' ? (constants as Record<string, unknown>) : {};
}

function osName(): string {
  if (Platform.OS === 'ios') return 'iOS';
  if (Platform.OS === 'android') return 'Android';
  return String(Platform.OS);
}

function osVersion(): string | undefined {
  if (Platform.OS === 'android') {
    const release = platformConstants().Release;
    if (typeof release === 'string' && release) return release;
  }
  const version = Platform.Version as unknown;
  return version === undefined || version === null || version === '' ? undefined : String(version);
}

/** true/false, or undefined when it cannot be told (then the property is omitted). */
function isEmulator(): boolean | undefined {
  try {
    if (Platform.OS === 'ios') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const fs = require('expo-file-system/legacy') as { documentDirectory?: unknown };
      const dir = fs?.documentDirectory;
      return typeof dir === 'string' && dir ? dir.includes('/CoreSimulator/') : undefined;
    }
    if (Platform.OS === 'android') {
      const c = platformConstants();
      const fingerprint = typeof c.Fingerprint === 'string' ? c.Fingerprint : null;
      const model = typeof c.Model === 'string' ? c.Model : null;
      if (fingerprint === null && model === null) return undefined;
      if (fingerprint && (fingerprint.startsWith('generic') || fingerprint.includes('emulator'))) return true;
      if (model && ANDROID_EMULATOR_MODEL.test(model)) return true;
      return false;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** The expo-updates fields, or {} when the module is missing or throws. */
function otaProperties(): { props: Props; channel: string | null } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Updates = require('expo-updates') as ExpoUpdatesLike;
    if (!Updates || typeof Updates !== 'object') return { props: {}, channel: null };
    const props: Props = {};
    props.ota_update_id = typeof Updates.updateId === 'string' && Updates.updateId ? Updates.updateId : null;
    if (typeof Updates.isEmbeddedLaunch === 'boolean') props.ota_embedded = Updates.isEmbeddedLaunch;
    if (typeof Updates.isEmergencyLaunch === 'boolean') props.ota_emergency = Updates.isEmergencyLaunch;
    const channel = typeof Updates.channel === 'string' ? Updates.channel : null;
    return { props, channel };
  } catch {
    return { props: {}, channel: null };
  }
}

/**
 * `customAppProperties` for the PostHog client: a SUPERSET of the SDK's own
 * `base` (it must keep `$app_build` / `$app_version`, or `Application
 * Installed/Updated` silently stop). Adds `$os_name`, `$os_version`,
 * `$is_emulator` (omitted when unknown), `ota_update_id`, `ota_embedded`,
 * `ota_emergency`, `app_environment` (development | production | preview |
 * unknown; never called `environment`, which purchase events use for
 * sandbox/production) and `analytics_schema`. On any throw it returns `base`.
 */
export function buildAppProperties<T extends object>(base: T): T {
  try {
    const ours: Props = {};
    ours.$os_name = osName();
    const version = osVersion();
    if (version !== undefined) ours.$os_version = version;
    const emulator = isEmulator();
    if (emulator !== undefined) ours.$is_emulator = emulator;
    const ota = otaProperties();
    Object.assign(ours, ota.props);
    ours.app_environment = isDevBundle()
      ? 'development'
      : ota.channel && KNOWN_CHANNELS.has(ota.channel)
        ? ota.channel
        : 'unknown';
    ours.analytics_schema = ANALYTICS_SCHEMA;
    return { ...base, ...ours } as T;
  } catch {
    return base;
  }
}

// ─── Client binding (queue reads) ────────────────────────────────────────────

let boundClient: HealthClient | null = null;

/** lib/posthog.ts hands over the real client so before_send can read the queue length. */
export function bindClient(client: HealthClient | null): void {
  boundClient = client;
}

// ─── before_send steps (§B.2, §B.4) ──────────────────────────────────────────

/** $autocapture is shed once the queue is this full (60% of 1000). */
export const AUTOCAPTURE_SHED_AT = 600;

/**
 * Backpressure: `$autocapture` is about half of all events. During a long
 * offline stretch it would push early `transaction_logged` rows out of the
 * queue as "the oldest", so it is dropped once the queue is 60% full (a no-op
 * for nearly everyone). Also counts enqueues into a full queue (overflow): only
 * for an event that goes on to the queue, so a shed one is never also counted
 * as an overflow.
 */
export function autocaptureBackpressure(event: BeforeSendEvent | null): BeforeSendEvent | null {
  try {
    if (!event) return event;
    const length = readQueueLength(boundClient);
    if (event.event === '$autocapture' && length !== null && length >= AUTOCAPTURE_SHED_AT) {
      noteShed();
      return null;
    }
    noteQueueLength(length);
    return event;
  } catch {
    return event;
  }
}

function isExempt(event: string, key: string): boolean {
  return LEGACY_EXEMPTIONS.some((x) => x.event === event && x.key === key);
}

function isPrimitive(v: unknown): boolean {
  return v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

/**
 * Defence in depth for anything that bypassed track() (the raw `activated` /
 * `sign_up` captures, any future direct capture). Non-`$` events only, and
 * only their non-`$` property keys: forbidden keys and nested objects are
 * dropped; `$set` / `$set_once` (e.g. `activated_at`) and SDK `$` props stay.
 * Fails CLOSED: an internal error drops the event and counts a policy failure.
 */
export function policyBackstop(event: BeforeSendEvent | null): BeforeSendEvent | null {
  try {
    if (!event || typeof event.event !== 'string' || event.event.startsWith('$')) return event;
    const props = event.properties;
    if (props === undefined || props === null) return event;
    if (typeof props !== 'object' || Array.isArray(props)) throw new Error('properties is not an object');
    const out: Props = {};
    let changed = false;
    for (const key of Object.keys(props)) {
      const value = props[key];
      if (key.startsWith('$') || isExempt(event.event, key)) {
        out[key] = value;
        continue;
      }
      if (FORBIDDEN_KEYS.has(key) || (value !== null && value !== undefined && FORBIDDEN_KEY_PATTERNS.some((m) => m(key, value)))) {
        changed = true;
        recordPolicyViolation({ event: event.event, key, rule: 'backstop_forbidden_key' });
        continue;
      }
      if (value !== null && typeof value === 'object' && !(Array.isArray(value) && value.every(isPrimitive))) {
        changed = true;
        recordPolicyViolation({ event: event.event, key, rule: 'backstop_nested_dropped' });
        continue;
      }
      out[key] = value;
    }
    return changed ? { ...event, properties: out } : event;
  } catch {
    try {
      notePolicyFailure();
    } catch {
      // counting only
    }
    return null;
  }
}

/**
 * The event's local time on the device, from the SDK's own enqueue timestamp
 * (so a deferred, offline or reconstructed event keeps its real local time):
 * `local_hour` 0-23, `local_dow` ISO 1 = Mon .. 7 = Sun (HogQL toDayOfWeek) and
 * `utc_offset_min` (BST 60, GMT 0). Every non-`$` event and `$screen`; never
 * `$autocapture`, `$identify`, `$set` or any other `$` event.
 */
export function withOccurrenceContext(event: BeforeSendEvent | null): BeforeSendEvent | null {
  try {
    if (!event || typeof event.event !== 'string') return event;
    if (event.event.startsWith('$') && event.event !== '$screen') return event;
    const ts = event.timestamp as unknown;
    const d = ts instanceof Date && !Number.isNaN(ts.getTime()) ? ts : new Date();
    const dow = d.getDay(); // 0 = Sunday
    const offset = -d.getTimezoneOffset();
    return {
      ...event,
      properties: {
        ...(event.properties ?? {}),
        local_hour: d.getHours(),
        local_dow: dow === 0 ? 7 : dow,
        utc_offset_min: offset === 0 ? 0 : offset, // never -0
      },
    };
  } catch {
    return event;
  }
}

/** Order matters: scrub, shed, police, then add local time to what survives. */
export const BEFORE_SEND: ((event: BeforeSendEvent | null) => BeforeSendEvent | null)[] = [
  scrubLifecycleUrls,
  autocaptureBackpressure,
  policyBackstop,
  withOccurrenceContext,
];

// ─── Identity reset cause (§D.1) ─────────────────────────────────────────────

export type IdentityResetCause = 'user_sign_out' | 'account_deleted' | 'account_switch' | 'server_or_expired';

/** A note older than this is stale: the reset that follows was not the one noted. */
const CAUSE_TTL_MS = 60_000;

let pendingCause: { cause: IdentityResetCause; at: number } | null = null;

/**
 * Say why the NEXT `posthog.reset()` happens (Profile sign-out, account
 * deletion, account switch). In memory only; never throws.
 */
export function noteIdentityResetCause(cause: IdentityResetCause): void {
  try {
    pendingCause = { cause, at: Date.now() };
  } catch {
    // ignore
  }
}

/** The fresh (≤60 s) note, cleared on read; otherwise 'server_or_expired'. */
export function takeIdentityResetCause(): IdentityResetCause {
  try {
    const note = pendingCause;
    pendingCause = null;
    if (note && Date.now() - note.at <= CAUSE_TTL_MS && note.at <= Date.now()) return note.cause;
    return 'server_or_expired';
  } catch {
    return 'server_or_expired';
  }
}

/**
 * Re-apply what `reset()` clears and the device keeps: the `market_device`
 * super property. Required lazily: lib/analyticsTraits imports lib/analytics and
 * lib/posthog, which import this module. Never throws. context/AuthContext.tsx
 * runs the same step as a direct `registerDeviceMarket()` right after its
 * `posthog.reset()` (pinned by __tests__/analyticsTraits.test.ts); any other
 * reset site uses this.
 */
export function afterAnalyticsReset(): void {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { registerDeviceMarket } = require('./analyticsTraits') as typeof import('./analyticsTraits');
    registerDeviceMarket();
  } catch {
    // Analytics must never crash the app.
  }
}

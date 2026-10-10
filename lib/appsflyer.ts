/**
 * Stash AI ↔ AppsFlyer — install attribution + a small set of conversion events.
 *
 * WHY THIS EXISTS (and why it is not "another analytics stack")
 * ------------------------------------------------------------
 * PostHog stays the product-analytics source of truth and RevenueCat stays the
 * revenue source of truth. AppsFlyer answers exactly one question neither can:
 * *which ad / referral link produced this install, and did that install go on to
 * convert*. So only the handful of events an acquisition channel is optimised
 * against are mirrored here (see lib/appsflyerEvents.ts) — not the full PostHog
 * event stream.
 *
 * iOS only for now (see isAppsFlyerConfigured); Android is a one-line change
 * plus the Android key on EAS if/when Play ships.
 *
 * DESIGN NOTES
 * ------------
 *  - The native module is resolved with a guarded require, never a static
 *    import: react-native-appsflyer's entry touches NativeModules at import
 *    time, so on any binary built before this module existed (dev clients, and
 *    OTA-updated installs of an older build) a static import would crash the
 *    app at launch.
 *  - SDK 7 uses manual startup: init() → registerSessionReadyListener() →
 *    start() from inside that callback. start() is what actually sends the
 *    install/session.
 *  - App Tracking Transparency (BUILD_SPEC D16, 2026-09-23) follows the
 *    BINARY, never the bundle. A binary whose native config declares tracking
 *    (app.json's privacy manifest NSPrivacyTracking + the AppsFlyer
 *    NSPrivacyTrackingDomains, NSUserTrackingUsageDescription, and
 *    app.config.js's expo-tracking-transparency plugin) must ask: on iOS 17+
 *    requests to declared tracking domains fail unless ATT was granted, and
 *    declaring tracking without asking is a common App Review rejection.
 *    Every binary up to LAST_TRACKING_DECLARED_NATIVE_VERSION (2.2.6) declares
 *    it, so an OTA of this bundle to those binaries keeps asking. That costs
 *    nothing: their embedded bundle already asked at first launch, so the
 *    call returns the stored answer without a prompt. D16 (no prompt) takes
 *    effect from the first native build past it, which must stop declaring
 *    tracking: __tests__/appsflyerNativeGuard.test.ts fails once app.json's
 *    version is past LAST_TRACKING_DECLARED_NATIVE_VERSION while the privacy
 *    manifest still declares tracking. Undoing D16 = raise the constant and
 *    keep the declaration.
 *  - Events fired before start() are queued (bounded) and flushed on start,
 *    so a conversion during a cold-start race is not silently dropped.
 *  - Nothing in here may throw into a caller. Attribution failing is never a
 *    reason for the app to misbehave.
 */

import { Platform, TurboModuleRegistry } from 'react-native';

/**
 * Config is read lazily, through a guarded require, for the same reason the SDK
 * is: importing expo-constants at module load drags the native module graph in,
 * which breaks any consumer imported in a bare jest environment (see repo
 * memory: jest expo-modules-core load crash) and would make lib/analytics.ts
 * unimportable without it.
 */
function readConfig(): { devKey?: string; appId?: string } {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Constants = require('expo-constants').default;
    const extra = Constants?.expoConfig?.extra ?? {};
    return {
      devKey: extra.appsflyerDevKey as string | undefined,
      appId: extra.appsflyerAppId as string | undefined,
    };
  } catch {
    return {};
  }
}

/**
 * AppsFlyer is only wired for iOS builds that were given both values at build
 * time. Anything else (Android, Expo Go, a build missing the EAS vars) makes
 * every export in this file a no-op rather than an error.
 */
export function isAppsFlyerConfigured(): boolean {
  if (Platform.OS !== 'ios') return false;
  const { devKey, appId } = readConfig();
  return !!devKey && !!appId;
}

type AppsFlyerSdk = {
  init(params: { devKey: string; appId?: string | null }): Promise<void>;
  registerSessionReadyListener(onReady: () => void): Promise<void>;
  start(params?: { awaitResponse?: boolean }): Promise<void>;
  logEvent(params: {
    eventName: string;
    eventValues?: Record<string, unknown> | null;
  }): Promise<void>;
  setCustomerUserId(params: { customerId: string }): Promise<void>;
  enableDebug(params: { enabled: boolean }): Promise<void>;
  /** Optional: a binary whose SDK predates it simply never reports conversion data. */
  registerConversionListener?(callbacks: {
    onConversionDataSuccess?: (data: Record<string, unknown>) => void;
    onConversionDataFail?: (error: unknown) => void;
  }): Promise<void>;
};

function loadSdk(): AppsFlyerSdk | null {
  try {
    // The SDK constructs NativeEventEmitter during import. Metro may surface
    // that error even when require is caught, so check the native binary first.
    if (!TurboModuleRegistry.get('RNAppsFlyer')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-appsflyer').default as AppsFlyerSdk;
  } catch {
    return null;
  }
}

type TrackingTransparency = {
  getTrackingPermissionsAsync(): Promise<{ status: string; canAskAgain: boolean }>;
  requestTrackingPermissionsAsync(): Promise<{ status: string }>;
};

function loadTrackingTransparency(): TrackingTransparency | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-tracking-transparency') as TrackingTransparency;
  } catch {
    return null;
  }
}

// ─── State ───────────────────────────────────────────────────────────────────

/** Bounded so a never-starting SDK can't grow this without limit. */
const MAX_QUEUED_EVENTS = 50;

type QueuedEvent = { eventName: string; eventValues: Record<string, unknown> };

let sdk: AppsFlyerSdk | null = null;
let started = false;
let initPromise: Promise<void> | null = null;
let queuedEvents: QueuedEvent[] = [];
let queuedCustomerUserId: string | null = null;
let conversionHandler: ((data: Record<string, unknown>) => void) | null = null;

function warn(message: string, err?: unknown): void {
  if (__DEV__) console.warn(`[AppsFlyer] ${message}`, err ?? '');
}

// ─── ATT ─────────────────────────────────────────────────────────────────────

/**
 * The newest native app version whose binary still declares tracking (see the
 * header). The shipped 2.2.6 binary does; D16 drops the declaration, and the
 * prompt, from the next native build.
 */
export const LAST_TRACKING_DECLARED_NATIVE_VERSION = '2.2.6';

/** Negative, zero or positive, like a comparator. Dotted numeric versions only. */
function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * PURE. Does the running binary declare tracking, so AppsFlyer needs the ATT
 * answer? Unknown or malformed versions read as no (a real build always has
 * one; never prompt from a binary that may lack the purpose string).
 */
export function binaryDeclaresTracking(nativeVersion: string | null | undefined): boolean {
  if (typeof nativeVersion !== 'string' || !/^\d+(\.\d+)*$/.test(nativeVersion.trim())) return false;
  return compareVersions(nativeVersion.trim(), LAST_TRACKING_DECLARED_NATIVE_VERSION) <= 0;
}

/** CFBundleShortVersionString of the running binary (not the OTA bundle). Null when unreadable. */
function readNativeAppVersion(): string | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Application = require('expo-application') as { nativeApplicationVersion?: string | null };
    return Application?.nativeApplicationVersion ?? null;
  } catch {
    return null;
  }
}

/**
 * Ask for App Tracking Transparency. Called from initAppsFlyer only on a
 * binary that declares tracking (binaryDeclaresTracking). Asking needs
 * NSUserTrackingUsageDescription in the binary being asked from.
 *
 * Resolves immediately (without prompting) when the user has already answered,
 * when the OS won't ask again, or when the native module isn't in this binary.
 * The returned value is informational only: a denial does not stop the SDK
 * from starting (what reaches AppsFlyer then depends on the privacy manifest,
 * see the header).
 */
export async function requestTrackingPermission(): Promise<'granted' | 'denied' | 'unavailable'> {
  const att = loadTrackingTransparency();
  if (!att) return 'unavailable';
  try {
    const current = await att.getTrackingPermissionsAsync();
    if (current.status === 'granted') return 'granted';
    if (!current.canAskAgain) return 'denied';
    const next = await att.requestTrackingPermissionsAsync();
    return next.status === 'granted' ? 'granted' : 'denied';
  } catch (err) {
    warn('ATT request failed', err);
    return 'unavailable';
  }
}

// ─── Conversion data ─────────────────────────────────────────────────────────

/**
 * Where AppsFlyer's install-conversion data goes (organic vs a tagged click,
 * media source, campaign). Until 2026-10 nothing registered for it, so even a
 * working SDK reported to the AppsFlyer dashboard only and never into PostHog
 * or Supabase. Set before initAppsFlyer(); lib/installAttributionCapture.ts
 * decides what may be kept. A throwing handler never reaches the SDK.
 */
export function setAppsFlyerConversionHandler(handler: ((data: Record<string, unknown>) => void) | null): void {
  conversionHandler = handler;
}

async function registerConversionData(instance: AppsFlyerSdk): Promise<void> {
  if (typeof instance.registerConversionListener !== 'function') return;
  try {
    await instance.registerConversionListener({
      onConversionDataSuccess: (data) => {
        try {
          conversionHandler?.(data);
        } catch (err) {
          warn('conversion handler threw', err);
        }
      },
      onConversionDataFail: (err) => warn('conversion data failed', err),
    });
  } catch (err) {
    warn('registerConversionListener failed', err);
  }
}

// ─── Init ────────────────────────────────────────────────────────────────────

/**
 * Idempotent. Safe to call from more than one place and on every mount.
 *
 * Call it once the app is interactive rather than at module load. It asks for
 * tracking only on a binary that declares it (see the header); the binaries
 * that do already asked at first launch, so in practice no prompt shows.
 */
export function initAppsFlyer(): Promise<void> {
  if (initPromise) return initPromise;
  const { devKey, appId } = readConfig();
  if (!isAppsFlyerConfigured()) {
    warn('not configured (iOS-only; needs appsflyerDevKey + appsflyerAppId in extra)');
    initPromise = Promise.resolve();
    return initPromise;
  }

  initPromise = (async () => {
    const instance = loadSdk();
    if (!instance) {
      warn('native module missing from this binary — needs a rebuild');
      return;
    }
    sdk = instance;

    try {
      if (__DEV__) await instance.enableDebug({ enabled: true });

      await instance.init({ devKey: devKey!, appId: appId! });

      // D16 follows the binary: one that declares tracking must ask, or its
      // AppsFlyer traffic is blocked (iOS 17+) and App Review can reject it.
      if (binaryDeclaresTracking(readNativeAppVersion())) await requestTrackingPermission();

      // Before start(): the conversion callback fires from the first session.
      await registerConversionData(instance);

      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        instance
          .registerSessionReadyListener(() => {
            instance
              .start()
              .then(() => {
                started = true;
                flushQueue();
              })
              .catch((err) => warn('start failed', err))
              .finally(finish);
          })
          .catch((err) => {
            warn('registerSessionReadyListener failed', err);
            finish();
          });
        // Never let a session that never becomes ready keep this promise (and
        // any awaiting caller) pending forever.
        setTimeout(finish, 10_000);
      });
    } catch (err) {
      warn('init failed', err);
    }
  })();

  return initPromise;
}

function flushQueue(): void {
  if (!sdk || !started) return;
  if (queuedCustomerUserId) {
    const id = queuedCustomerUserId;
    queuedCustomerUserId = null;
    sdk.setCustomerUserId({ customerId: id }).catch((err) => warn('setCustomerUserId failed', err));
  }
  const pending = queuedEvents;
  queuedEvents = [];
  for (const event of pending) {
    sdk.logEvent(event).catch((err) => warn(`logEvent(${event.eventName}) failed`, err));
  }
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Send one AppsFlyer event. Fire-and-forget: queued if the SDK hasn't started
 * yet, dropped silently if AppsFlyer isn't configured for this build.
 */
export function logAppsFlyerEvent(
  eventName: string,
  eventValues: Record<string, unknown> = {}
): void {
  if (!isAppsFlyerConfigured()) return;
  try {
    if (sdk && started) {
      sdk.logEvent({ eventName, eventValues }).catch((err) => warn(`logEvent(${eventName}) failed`, err));
      return;
    }
    if (queuedEvents.length < MAX_QUEUED_EVENTS) {
      queuedEvents.push({ eventName, eventValues });
    }
  } catch (err) {
    warn(`logEvent(${eventName}) threw`, err);
  }
}

/**
 * Tie the AppsFlyer device to our own user id so attribution reports and the
 * Supabase user can be joined. Call it at sign-in, alongside identifyUser().
 */
export function setAppsFlyerCustomerUserId(userId: string): void {
  if (!isAppsFlyerConfigured() || !userId) return;
  try {
    if (sdk && started) {
      sdk.setCustomerUserId({ customerId: userId }).catch((err) =>
        warn('setCustomerUserId failed', err)
      );
      return;
    }
    queuedCustomerUserId = userId;
  } catch (err) {
    warn('setCustomerUserId threw', err);
  }
}

/** Test seam — resets module state between jest cases. */
export function __resetAppsFlyerForTests(): void {
  sdk = null;
  started = false;
  initPromise = null;
  queuedEvents = [];
  queuedCustomerUserId = null;
  conversionHandler = null;
}

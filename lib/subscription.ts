import { getStudentStatus, isStudentPackage } from './studentVerification';
import Purchases, {
  CustomerInfo,
  PurchasesOffering,
  PurchasesPackage,
  SubscriptionOption,
  LOG_LEVEL,
  PACKAGE_TYPE,
} from 'react-native-purchases';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { accessBlocks } from './access/accessGateRegistry';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';
import { STASH_PRO_NAME } from './proFeatures';
import { notifySubscriptionsChanged, subscribeToSubscriptionChanges } from './subscriptionEvents';
import { emitDashboardInvalidate } from './offlineEvents';
import { readServerGrantedProWindow, invalidateServerGrantCache } from './serverGrant';
import { invokeAuthedFunction } from './functionAuth';
import { evaluateSolonFreeCallEligibility } from './solonFreeCall';
import { profileProActive } from './profileEntitlement';
import { purchaseErrorCode, type ErrorCode } from './analyticsPolicy';

// RevenueCat requires a real native build — skip in Expo Go
// appOwnership === 'expo'  → older Expo SDK
// executionEnvironment === 'storeClient' → Expo SDK 49+
export const isExpoGo =
  Constants.appOwnership === 'expo' ||
  (Constants.executionEnvironment as string) === 'storeClient';

const ENTITLEMENT_ID = 'stash_ai_pro';
const LAST_KNOWN_PRO_KEY_PREFIX = '@stashai:last_known_pro';
const LEGACY_LAST_KNOWN_PRO_KEY = '@stashai:last_known_pro';

type ProSyncState = {
  userId: string;
  isPro: boolean;
  cycle: ProCycle;
  willRenew?: boolean;
};

type SubscriptionStatusSource = 'revenuecat' | 'profile' | 'cache' | 'unavailable';

type SubscriptionStatusOptions = {
  /** Forces a Supabase profile + billing-row sync from the live RevenueCat state. */
  forceSync?: boolean;
  /** Allows profile/cache fallback when RevenueCat is unavailable. Defaults to true. */
  allowFallback?: boolean;
};

type SubscriptionStatus = {
  isPro: boolean;
  expiresAt: Date | null;
  customerInfo: CustomerInfo | null;
  source: SubscriptionStatusSource;
  /**
   * Presentational only: the active Pro entitlement is the one-time Lifetime
   * purchase (Apple non-consumable, no expiry). ADDITIVE —
   * no gate reads it; the profile/customer-center surfaces use it to drop the
   * "manage / cancel subscription" affordances that have nothing to manage.
   * Always `false` on the DB/cache fallback paths.
   */
  lifetime: boolean;
};

// ─── Lifetime (one-time) plan ────────────────────────────────────────────────
// Substring detection on purpose: the store product id is
// owned by App Store Connect / RevenueCat (`stash_ai_pro_lifetime`), so detect
// by marker and by RC package type, and degrade to `false` rather than throw.

/** Substring that marks the one-time Lifetime product/package id. */
export const LIFETIME_PRODUCT_MARKER = 'lifetime';

function containsLifetimeMarker(value: unknown): boolean {
  return typeof value === 'string' && value.toLowerCase().includes(LIFETIME_PRODUCT_MARKER);
}

/** True when a RevenueCat package is the one-time Lifetime purchase. */
export function isLifetimePackage(pkg: PurchasesPackage | null | undefined): boolean {
  if (!pkg) return false;
  if (pkg.packageType === PACKAGE_TYPE.LIFETIME) return true;
  return containsLifetimeMarker(pkg.product?.identifier) || containsLifetimeMarker(pkg.identifier);
}

/**
 * True when the customer's ACTIVE Pro entitlement came from the Lifetime
 * product: no expiration date AND the product id carries the marker. A promo or
 * comped grant also has no expiry but is not visible to RevenueCat, so the
 * marker check keeps those from reading as "lifetime".
 */
export function isLifetimeEntitlement(customerInfo: CustomerInfo | null | undefined): boolean {
  const ent = customerInfo?.entitlements?.active?.[ENTITLEMENT_ID];
  if (!ent) return false;
  return !ent.expirationDate && containsLifetimeMarker((ent as any)?.productIdentifier);
}

/** Billing cycle of a Pro product id. 'lifetime' is a one-time purchase, never a recurring row. */
export type ProCycle = 'monthly' | 'yearly' | 'lifetime';

// FIX E — BUG-7: robust billing-cycle detection that doesn't rely on
// substring matches like productId.includes('year'). Explicit tokens catch
// RevenueCat product IDs like `pro_1y`, `pro.yearly`, `stash_pro:annual`,
// `stash_ai_pro-annual`, `pro_12m`, etc. Falls back to monthly for anything
// unrecognised (safer default — misbilling a monthly as yearly would cause
// worse UX than the other way around).
//
// This is a pure function, unit-testable and mirrored in the RevenueCat
// webhook. If the actual product IDs differ, extend the regex — the cerebrum
// note + migration (20260423000003_normalize_subscription_cycle.sql) will
// still keep DB state tidy.
export function detectCycle(productId: string): ProCycle {
  if (!productId) return 'monthly';
  const id = productId.toLowerCase();
  if (id.includes(LIFETIME_PRODUCT_MARKER)) return 'lifetime';
  // Explicit yearly tokens: `_1y`, `_y`, `-y`, `.yearly`, `:yearly`, `_yearly`,
  // `_annual`, whole words `yearly`/`annual`, and suffixes `12m` / `_12m` (some
  // stores list yearly as a 12-month renewal).
  const YEARLY_PATTERNS = /(?:\b(?:yearly|annual)\b)|(?:[_.\-:](?:yearly|annual|y|1y|12m))(?:$|[_.\-:])|(?:[_.\-:]?12m(?:$|[_.\-:]))|(?:[_.\-]1?y$)/i;
  return YEARLY_PATTERNS.test(id) ? 'yearly' : 'monthly';
}

// ─── Initialisation ──────────────────────────────────────────────────────────

let _rcConfigured = false;

// ─── Sign-out / sign-in ordering ────────────────────────────────────────────
// AuthContext.signOut stops WAITING for logOutRevenueCat after a few seconds,
// but the SDK call keeps running. Without this, a late logOut could land after
// the next account's logIn and leave that account anonymous in RevenueCat
// (purchases and entitlements on the wrong customer).

/** How long a sign-in waits for the previous account's logOut to finish. */
export const RC_PENDING_LOGOUT_WAIT_MS = 4000;
/** The previous account's logOut, while it is still running. */
let _rcLogOutInFlight: Promise<void> | null = null;
/** Bumped by every logOut; identifies the one in flight. */
let _rcLogOutGen = 0;
/** The logOut generation that was in flight when the last logIn/configure was issued. */
let _rcLogInIssuedDuringGen = -1;
/** The account RevenueCat should be identified as (null after a logOut). */
let _rcTargetUserId: string | null = null;

export async function initRevenueCat(userId: string): Promise<void> {
  if (isExpoGo) {
    if (__DEV__) console.log('[RevenueCat] Skipping init — running in Expo Go');
    return;
  }
  _rcTargetUserId = userId;
  // Never identify the new account while the previous one's logOut is still
  // running: wait for it (bounded). If it is still running after the wait, the
  // logOut re-identifies this account when it finally lands (see logOutRevenueCat).
  const pendingLogOut = _rcLogOutInFlight;
  if (pendingLogOut) {
    await withTimeout(pendingLogOut, RC_PENDING_LOGOUT_WAIT_MS, 'RevenueCat pending logOut').catch(() => {});
    // A different account signed in while this one waited: it owns RevenueCat now.
    if (_rcTargetUserId !== userId) return;
  }
  if (_rcLogOutInFlight) _rcLogInIssuedDuringGen = _rcLogOutGen;
  // Already configured — just switch the user ID, don't reconfigure
  if (_rcConfigured) {
    try {
      await Purchases.logIn(userId);
    } catch (e) {
      if (__DEV__) console.warn('[RevenueCat] logIn failed:', (e as Error).message);
    }
    return;
  }
  try {
    const apiKey =
      Platform.OS === 'ios'
        ? process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY!
        : process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY!;

    if (__DEV__) console.log('[RevenueCat] isExpoGo:', isExpoGo, 'appOwnership:', Constants.appOwnership, 'executionEnvironment:', Constants.executionEnvironment);

    if (__DEV__) {
      Purchases.setLogLevel(LOG_LEVEL.DEBUG);
      console.log('[RevenueCat] Platform:', Platform.OS);
      console.log('[RevenueCat] API Key:', apiKey);
      console.log('[RevenueCat] Key length:', apiKey?.length);
    }

    Purchases.configure({ apiKey, appUserID: userId });
    _rcConfigured = true;

    // Keep RevenueCat and Supabase in sync whenever subscription status changes
    Purchases.addCustomerInfoUpdateListener(async (customerInfo) => {
      await syncToSupabase(customerInfo);
    });

    // Apple Search Ads attribution (Q4 paid test, 2026-09-28): hand the
    // AdServices token to RevenueCat so Search Ads installs, trials and revenue
    // are credited to the campaign instead of reading as organic. iOS 14.3+,
    // no tracking prompt. Fire-and-forget and last: attribution must never
    // block or break Pro.
    if (Platform.OS === 'ios' && typeof Purchases.enableAdServicesAttributionTokenCollection === 'function') {
      try {
        void Purchases.enableAdServicesAttributionTokenCollection().catch(() => {});
      } catch {
        // attribution is best-effort
      }
    }
  } catch (e) {
    if (__DEV__) console.warn('[RevenueCat] init failed:', (e as Error).message);
  }
}

export async function logOutRevenueCat(): Promise<void> {
  resetProSyncState();
  if (isExpoGo || !_rcConfigured) return;
  const gen = ++_rcLogOutGen;
  _rcTargetUserId = null;
  const run = (async () => {
    try {
      await Purchases.logOut();
      if (_rcLogInIssuedDuringGen === gen && _rcTargetUserId) {
        // The next account was identified while this logOut was still running,
        // and the logOut just undid that: identify it again.
        try {
          await Purchases.logIn(_rcTargetUserId);
        } catch (e) {
          if (__DEV__) console.warn('[RevenueCat] re-logIn after late logOut failed:', (e as Error).message);
        }
      } else {
        _rcConfigured = false;
      }
    } catch (e) {
      if (__DEV__) console.warn('[RevenueCat] logOut failed:', (e as Error).message);
    }
  })();
  _rcLogOutInFlight = run;
  const settle = () => {
    if (_rcLogOutInFlight === run) _rcLogOutInFlight = null;
  };
  void run.then(settle, settle);
  return run;
}

// ─── Entitlement check ───────────────────────────────────────────────────────

const SUBSCRIPTION_STATUS_TIMEOUT_MS = 5000;

// Hard ceiling for every best-effort network call on the subscription SYNC path
// (RevenueCat offerings + Supabase writes). The sync is a NON-authoritative hint
// reconciled by the RevenueCat webhook, so a stalled connection must never let it
// hang the awaited chain. Without this, a mid-flight network stall right after the
// App Store payment sheet (radio re-wake at conversion time) left users stranded
// on the no-back "Loading…" upgrade screen after they had already paid — perceived
// as a frozen phone. Previously ONLY getCustomerInfo() was timeout-wrapped.
const SYNC_NETWORK_TIMEOUT_MS = 8000;

export async function withTimeout<T>(promise: PromiseLike<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout`)), timeoutMs);
      }),
    ]);
  } finally { if (timer) clearTimeout(timer); }
}

// Run a Supabase write with a hard timeout. A stalled write resolves to an error
// result — treated as a failed write (the dedup cache stays un-poisoned so the
// next call retries, and the webhook reconciles authoritatively) — instead of
// hanging the awaited sync chain (and any UI gated on it) indefinitely.
function boundedWrite(
  builder: PromiseLike<{ error: unknown }>,
  label: string,
): Promise<{ error: unknown }> {
  return withTimeout(builder, SYNC_NETWORK_TIMEOUT_MS, label).catch((e) => ({ error: e }));
}

function getUserProCacheKey(userId: string): string {
  return `${LAST_KNOWN_PRO_KEY_PREFIX}:${userId}`;
}

// ─── Server entitlement reconcile ────────────────────────────────────────────
//
// profiles.is_pro is a SERVER-OWNED column: the guard_profile_entitlement_columns
// trigger silently no-ops client writes, so the client can no longer set it
// itself. That means a freshly-started trial (or a dropped INITIAL_PURCHASE
// webhook) leaves the user Pro on-device but NOT in our DB — and every
// server-side Pro gate (the gemini-proxy scan/tax/insights actions, net-worth,
// cashflow, the create_sub_goal / goal_chat_fetch SQL gates, …) reads that DB
// column and would wrongly return "Pro required".
//
// When RevenueCat reports Pro we ping the sync-entitlement edge function, which
// re-verifies against RevenueCat server-side (un-spoofable) and backfills
// profiles.is_pro. Best-effort, bounded, and deduped (TTL) so it never blocks
// the entitlement check or hammers the function on every status read.
const SERVER_ENTITLEMENT_SYNC_TTL_MS = 5 * 60 * 1000;
let _lastServerEntitlementSync: { userId: string; at: number } | null = null;

/** Resolves true when the server reconcile ran and answered (false: skipped by the TTL, or failed). */
async function requestServerEntitlementSync(userId: string, force: boolean): Promise<boolean> {
  const last = _lastServerEntitlementSync;
  if (!force && last && last.userId === userId && Date.now() - last.at < SERVER_ENTITLEMENT_SYNC_TTL_MS) {
    return false;
  }
  // Mark attempted up front so concurrent callers don't pile on; restore on
  // failure so a transient error doesn't suppress the next genuine attempt.
  _lastServerEntitlementSync = { userId, at: Date.now() };
  try {
    const res = await withTimeout(
      invokeAuthedFunction('sync-entitlement', { body: {} }),
      SYNC_NETWORK_TIMEOUT_MS,
      'sync-entitlement',
    );
    // supabase.functions.invoke RESOLVES (doesn't throw) on a non-2xx response,
    // so a 401/500/etc. would otherwise be cached as "done" and suppress retries
    // for the whole TTL. Treat a returned error as a failed reconcile.
    if ((res as { error?: unknown } | null)?.error) {
      throw (res as { error: unknown }).error;
    }
    return true;
  } catch (e) {
    _lastServerEntitlementSync = last;
    if (__DEV__) console.warn('[entitlement] server reconcile failed:', (e as Error)?.message ?? e);
    return false;
  }
}

/**
 * Re-verify the store entitlement on the server now and wait for it. For the
 * seven-day access pilot (context/AccessContext.tsx, ACCEPTANCE B08): a member
 * whose purchase has not reached profiles yet is refused a write with 402, and
 * must never be asked to pay again — this backfills before the one retry.
 */
export async function syncServerEntitlementNow(): Promise<boolean> {
  const userId = await getCurrentUserId();
  if (!userId) return false;
  return requestServerEntitlementSync(userId, true);
}

async function getCurrentUserId(): Promise<string | null> {
  // Local session read — auth is validated app-wide by AuthContext; avoids a
  // network round-trip on every entitlement check (see useDashboardData.ts).
  const auth = supabase.auth as {
    getSession?: () => Promise<{ data: { session: { user?: { id?: string } } | null } }>;
    getUser?: () => Promise<{ data: { user: { id?: string } | null } }>;
  };
  if (typeof auth.getSession === 'function') {
    const { data: { session } } = await auth.getSession();
    return session?.user?.id ?? null;
  }
  if (typeof auth.getUser === 'function') {
    const { data: { user } } = await auth.getUser();
    return user?.id ?? null;
  }
  return null;
}

async function setCachedProStatus(userId: string, isPro: boolean, expiresAt?: string | null,
  finite = false): Promise<void> {
  const userKey = getUserProCacheKey(userId);
  if (isPro) {
    // Only a FINITE, non-renewing window (a creator gift, a server grant) gets a
    // stored expiry. An auto-renewing subscription's expirationDate is just the
    // end of the current billing period: storing it here would turn this cache —
    // whose entire job is "never downgrade a real subscriber while offline" —
    // into a device-clock kill switch that fires on their renewal date.
    await AsyncStorage.setItem(userKey, finite && expiresAt ? JSON.stringify({ expiresAt }) : '1');
    return;
  }

  await AsyncStorage.removeItem(userKey);
  // Remove the old global cache so one Pro account cannot unlock another
  // account on the same device after sign-out/sign-in.
  await AsyncStorage.removeItem(LEGACY_LAST_KNOWN_PRO_KEY);
}

async function readFallbackSubscriptionStatus(): Promise<SubscriptionStatus> {
  const userId = await getCurrentUserId();

  if (userId) {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('is_pro, subscription_status, subscription_current_period_end')
        .eq('id', userId)
        .maybeSingle();

      if (data) {
        // Mirror the server-side guard (_shared/auth.ts): a stale is_pro flag —
        // period ended but the EXPIRATION webhook never landed (common with
        // sandbox subs) — must NOT unlock Pro on the client. Honor the period
        // end the webhook persists, and the status, so the client and edge
        // functions agree (lib/profileEntitlement.ts).
        const periodEnd = data.subscription_current_period_end
          ? new Date(data.subscription_current_period_end)
          : null;
        const isPro = profileProActive(data);
        // A server-granted window (promo, creator gift) is finite and never renews.
        await setCachedProStatus(userId, isPro, data.subscription_current_period_end, true).catch(() => {});
        return {
          isPro,
          expiresAt: periodEnd,
          customerInfo: null,
          source: 'profile',
          // The DB knows nothing about which product was purchased.
          lifetime: false,
        };
      }
    } catch (e) {
      if (__DEV__) console.warn('[RevenueCat] profile fallback failed:', e);
    }

    try {
      const cached = await AsyncStorage.getItem(getUserProCacheKey(userId));
      const cachedExpiry = cached && cached !== '1' ? new Date(JSON.parse(cached).expiresAt) : null;
      if (cached === '1' || (cachedExpiry && cachedExpiry.getTime() > Date.now())) {
        return { isPro: true, expiresAt: cachedExpiry, customerInfo: null, source: 'cache', lifetime: false };
      }
    } catch {
      // ignore cache failures
    }
  }

  return { isPro: false, expiresAt: null, customerInfo: null, source: 'unavailable', lifetime: false };
}

// Coalesce concurrent getSubscriptionStatus calls that share compatible options.
const _subscriptionStatusInFlight = new Map<string, Promise<SubscriptionStatus>>();

function subscriptionStatusInflightKey(options: SubscriptionStatusOptions): string {
  // Key on every option that changes the result shape — a coalesced
  // fallback answer must never be handed to an allowFallback:false caller.
  const force = options.forceSync ? 'forceSync' : 'default';
  const fallback = options.allowFallback === false ? ':strict' : '';
  return `${force}${fallback}`;
}

let _subscriptionInvalidationRegistered = false;

function registerSubscriptionInvalidationListener(): void {
  if (_subscriptionInvalidationRegistered) return;
  _subscriptionInvalidationRegistered = true;
  if (typeof subscribeToSubscriptionChanges !== 'function') return;
  subscribeToSubscriptionChanges(() => {
    _subscriptionStatusInFlight.clear();
    invalidateServerGrantCache();
  });
}

async function resolveSubscriptionStatus(options: SubscriptionStatusOptions = {}): Promise<SubscriptionStatus> {
  const allowFallback = options.allowFallback !== false;
  if (isExpoGo) {
    return allowFallback
      ? readFallbackSubscriptionStatus()
      : { isPro: false, expiresAt: null, customerInfo: null, source: 'unavailable', lifetime: false };
  }

  try {
    const customerInfo = await withTimeout(
      Purchases.getCustomerInfo(),
      SUBSCRIPTION_STATUS_TIMEOUT_MS,
      'RevenueCat'
    );
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const expiresAt = entitlement?.expirationDate
      ? new Date(entitlement.expirationDate)
      : null;
    // A cached non-renewing gift cannot outlive its receipt expiry. Renewing
    // subscriptions retain RevenueCat's active/grace-period decision.
    const isPro = !!entitlement && !(entitlement.willRenew === false && expiresAt && expiresAt.getTime() <= Date.now());

    const userId = await getCurrentUserId();
    if (userId) {
      await setCachedProStatus(userId, isPro, entitlement?.expirationDate, entitlement?.willRenew === false).catch(() => {});

      // RevenueCat says Pro but profiles.is_pro is server-owned — prime it via
      // the sync-entitlement function so the server-side gates (and the SQL Pro
      // gates) agree without waiting for the RevenueCat webhook. Fire-and-forget.
      if (isPro) void requestServerEntitlementSync(userId, !!options.forceSync);

      // Keep profiles.is_pro and the tracked Stash Pro subscription in lockstep
      // with the live RevenueCat result. This handles both upgrades and expiry.
      const productId = (entitlement as any)?.productIdentifier ?? '';
      const currentCycle = isPro ? detectCycle(productId) : 'monthly';
      const needsSync =
        options.forceSync ||
        _lastProfileSyncState?.userId !== userId ||
        _lastProfileSyncState?.isPro !== isPro ||
        _lastProfileSyncState?.cycle !== currentCycle ||
        _lastProfileSyncState?.willRenew !== entitlement?.willRenew ||
        _lastSyncedProState?.userId !== userId ||
        _lastSyncedProState?.isPro !== isPro ||
        _lastSyncedProState?.cycle !== currentCycle ||
        _lastSyncedProState?.willRenew !== entitlement?.willRenew;

      if (needsSync) {
        await syncToSupabase(customerInfo);
      }
    }

    // Honour a server-granted Pro window (e.g. a referral reward) that
    // RevenueCat can't see. Additive — only consulted when RC says not-Pro — so
    // it never downgrades a real subscriber. Guarded by the period end inside
    // readServerGrantedProWindow so a stale is_pro flag never unlocks Pro.
    //
    // This additive lookup does not overwrite the RC cache. The profile
    // fallback also caches its expiry, so finite grants cannot persist forever
    // when the network is unavailable.
    if (!isPro && userId) {
      const grant = await readServerGrantedProWindow(userId);
      if (grant.isPro) {
        return {
          isPro: true,
          expiresAt: grant.expiresAt,
          customerInfo,
          source: 'profile',
          lifetime: false,
        };
      }
    }

    return {
      isPro,
      expiresAt,
      customerInfo,
      source: 'revenuecat',
      lifetime: isLifetimeEntitlement(customerInfo),
    };
  } catch (e) {
    // Handled + falls back below; warn (not error) so it doesn't trigger a
    // blocking dev LogBox in the simulator where RevenueCat isn't configured.
    if (__DEV__) console.warn('[RevenueCat] getSubscriptionStatus error (handled, using fallback):', e);
    return allowFallback
      ? readFallbackSubscriptionStatus()
      : { isPro: false, expiresAt: null, customerInfo: null, source: 'unavailable', lifetime: false };
  }
}

export async function getSubscriptionStatus(options: SubscriptionStatusOptions = {}): Promise<SubscriptionStatus> {
  registerSubscriptionInvalidationListener();
  const key = subscriptionStatusInflightKey(options);
  const existing = _subscriptionStatusInFlight.get(key);
  if (existing) return existing;

  const task = resolveSubscriptionStatus(options).finally(() => {
    _subscriptionStatusInFlight.delete(key);
  });
  _subscriptionStatusInFlight.set(key, task);
  return task;
}

export async function isProUser(): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  return isPro;
}

/**
 * The last-known-Pro cache for this user, read without any network call:
 * '1' (renewing) or a still-future `{ expiresAt }` window means Pro. Same
 * semantics as the offline fallback in resolveSubscriptionStatus. False on a
 * miss, an expired window or any error.
 */
export async function readLastKnownPro(userId: string): Promise<boolean> {
  try {
    if (!userId) return false;
    const cached = await AsyncStorage.getItem(getUserProCacheKey(userId));
    if (cached === '1') return true;
    if (!cached) return false;
    const expiresAt = new Date(JSON.parse(cached).expiresAt).getTime();
    return Number.isFinite(expiresAt) && expiresAt > Date.now();
  } catch {
    return false;
  }
}

// ─── Offerings ───────────────────────────────────────────────────────────────

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  return loadOffering({ keepStudentPackages: false });
}

/**
 * The same offering with its student packages left in, whatever the viewer's
 * student status. For the onboarding offer, which shows the student price
 * BEFORE the student verifies. purchasePackage still refuses a student buy
 * until the server says the viewer is eligible, so this cannot sell one early.
 */
export async function getOfferingWithStudentPackages(): Promise<PurchasesOffering | null> {
  return loadOffering({ keepStudentPackages: true });
}

/**
 * Every offering except the current one (seven-day access pilot): an arm's
 * product may live in an offering other than the one a RevenueCat paywall test
 * is serving. Empty on failure.
 */
export async function getOtherOfferings(): Promise<PurchasesOffering[]> {
  if (isExpoGo) return [];
  try {
    const offerings = await withTimeout(Purchases.getOfferings(), SYNC_NETWORK_TIMEOUT_MS, 'RC offerings');
    const currentId = offerings.current?.identifier;
    return Object.values(offerings.all ?? {}).filter(o => o.identifier !== currentId);
  } catch {
    return [];
  }
}

async function loadOffering({ keepStudentPackages }: { keepStudentPackages: boolean }): Promise<PurchasesOffering | null> {
  if (isExpoGo) return null;
  try {
    const offerings = await withTimeout(Purchases.getOfferings(), SYNC_NETWORK_TIMEOUT_MS, 'RC offerings');
    // This binary opts in; older versions can keep the global current offering.
    // Test for the Lifetime PACKAGE, not the offering's package count. The
    // `lifetime` offering also carries monthly, which always resolves, so a
    // count check made this branch unconditional: the current offering was
    // never read, the annual plan (which lives only there) was never shown,
    // and the RevenueCat paywall experiment that drives `current` was dead.
    // Shipped that way in 2.2.5; fixed 2026-09-15.
    // A platform with no purchasable Lifetime product keeps its working catalog.
    const lifetime = offerings.all?.lifetime;
    const offering = lifetime?.availablePackages.some(isLifetimePackage) ? lifetime : offerings.current;
    if (!offering) {
      if (__DEV__) console.warn('[RevenueCat] No current offering (handled):', JSON.stringify({
        all: Object.keys(offerings.all),
        current: offerings.current,
      }));
    }
    if (!keepStudentPackages && offering?.availablePackages.some(isStudentPackage)) {
      const student = await getStudentStatus().catch(() => null);
      if (!student?.eligible || !student.pricingEnabled) {
        return { ...offering,
          availablePackages: offering.availablePackages.filter(pkg => !isStudentPackage(pkg)),
          monthly: isStudentPackage(offering.monthly) ? null : offering.monthly,
          annual: isStudentPackage(offering.annual) ? null : offering.annual,
        };
      }
    }
    return offering;
  } catch (e: any) {
    // Error code 23 = CONFIGURATION_ERROR — products not found in App Store Connect
    if (e?.code === 23 || e?.message?.includes('configuration')) {
      if (__DEV__) console.error(
        '[RevenueCat] Configuration error: Products could not be fetched from App Store Connect. ' +
        'Ensure products are created in App Store Connect and API credentials are set in RevenueCat.'
      );
    } else {
      if (__DEV__) console.error('[RevenueCat] getOfferings error:', e);
    }
    return null;
  }
}

// ─── Google Play student pricing ─────────────────────────────────────────────
//
// The App Store carries student pricing as its OWN auto-renewing product
// (stash_ai_pro_student_annual), which is why the iOS path filters student
// PACKAGES in and out of the offering. Google Play models the same thing
// differently and better: it is an OFFER on the annual base plan, so there is
// no student package to find — the discount is one of the annual product's
// `subscriptionOptions`.
//
// That difference is not cosmetic. A standalone student SKU renews at the
// student price forever, and the app cannot reprice a live subscription, so a
// single verification buys a permanent discount. The Play offer is a single
// discounted period that reverts to the base plan afterwards, which is what
// scripts/student/check-student-pricing-ready.mjs demands.
//
// The offer is matched on its Play Console TAG rather than its id, because the
// id is a Play-generated composite and the tag is the documented hook.
export const PLAY_STUDENT_OFFER_TAG = 'student';

/**
 * The Play subscription option carrying student pricing for this package, or
 * null on any platform/catalogue where that does not apply. Never returns the
 * base plan — buying that would charge full price while showing a discount.
 */
export function playStudentOption(pkg: PurchasesPackage | null | undefined): SubscriptionOption | null {
    if (Platform.OS !== 'android') return null;
    const options = pkg?.product?.subscriptionOptions;
    if (!Array.isArray(options)) return null;
    return options.find(o => o && !o.isBasePlan && (o.tags ?? []).includes(PLAY_STUDENT_OFFER_TAG)) ?? null;
}

/** The price a student actually pays first, e.g. "£29.99". */
export function studentOptionPriceString(option: SubscriptionOption | null | undefined): string | null {
    return option?.pricingPhases?.[0]?.price?.formatted ?? null;
}

// ─── Purchase ────────────────────────────────────────────────────────────────

export async function purchasePackage(
  pkg: PurchasesPackage,
  subscriptionOption?: SubscriptionOption | null,
): Promise<{
  success: boolean;
  isPro: boolean;
  error?: string;
  userCancelled?: boolean;
  isTrial?: boolean;
  /** The store started this purchase on a PAID introductory period (e.g. £3.99 first month), not a free trial. */
  isPaidIntro?: boolean;
  trialEndsAt?: string | null;
  /** Analytics only: RevenueCat's sandbox flag for the entitlement (TestFlight, Play test tracks). */
  isSandbox?: boolean;
  /** Analytics only: RevenueCat `Store` of the entitlement (APP_STORE, PLAY_STORE, ...). */
  store?: string;
  /** Analytics only: RevenueCat period type of the entitlement (TRIAL, INTRO, NORMAL). */
  periodType?: string;
  /** Analytics only, on failure: the closed error code for the RevenueCat error (never its message). */
  errorCode?: ErrorCode;
}> {
  if (isExpoGo) return { success: false, isPro: false, error: 'Purchases not available in Expo Go' };
  try {
    // Both shapes of student pricing gate on the same server-authoritative
    // check: the iOS standalone product, and the Play offer passed in here.
    const isStudentBuy = isStudentPackage(pkg)
      || (subscriptionOption?.tags ?? []).includes(PLAY_STUDENT_OFFER_TAG);
    if (isStudentBuy) {
      const student = await getStudentStatus();
      if (!student.eligible || !student.pricingEnabled) return { success: false, isPro: false, error: 'Student pricing requires current verification and an available student offer.' };
    }
    // purchaseSubscriptionOption is the only way to buy a specific Play offer;
    // purchasePackage would silently fall back to the base plan and charge full
    // price while the paywall showed the discount.
    const { customerInfo } = subscriptionOption
      ? await Purchases.purchaseSubscriptionOption(subscriptionOption)
      : await Purchases.purchasePackage(pkg);
    const isPro = !!customerInfo.entitlements.active[ENTITLEMENT_ID];
    // The entitlement is already known from customerInfo. The Supabase
    // bookkeeping sync is a best-effort hint (the RevenueCat webhook is
    // authoritative), so run it in the background — never make the paywall's
    // purchasing spinner wait on a network round-trip that could stall.
    void syncToSupabase(customerInfo);
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    return {
      success: true,
      isPro,
      isTrial: entitlement?.periodType === 'TRIAL',
      isPaidIntro: entitlement?.periodType === 'INTRO',
      trialEndsAt: entitlement?.expirationDate ?? null,
      isSandbox: typeof entitlement?.isSandbox === 'boolean' ? entitlement.isSandbox : undefined,
      store: typeof entitlement?.store === 'string' ? entitlement.store : undefined,
      periodType: typeof entitlement?.periodType === 'string' ? entitlement.periodType : undefined,
    };
  } catch (e: any) {
    if (e.userCancelled) {
      return { success: false, isPro: false, userCancelled: true, errorCode: purchaseErrorCode(e?.code) };
    }
    if (__DEV__) console.error('[RevenueCat] purchasePackage error:', e);
    return { success: false, isPro: false, error: e.message ?? 'Purchase failed', errorCode: purchaseErrorCode(e?.code) };
  }
}

// ─── Restore ─────────────────────────────────────────────────────────────────

export async function restorePurchases(): Promise<{
  success: boolean;
  isPro: boolean;
  error?: string;
}> {
  if (isExpoGo) return { success: false, isPro: false, error: 'Purchases not available in Expo Go' };
  try {
    const customerInfo = await Purchases.restorePurchases();
    const isPro = !!customerInfo.entitlements.active[ENTITLEMENT_ID];
    // Best-effort bookkeeping sync in the background (see purchasePackage).
    void syncToSupabase(customerInfo);
    return { success: true, isPro };
  } catch (e: any) {
    if (__DEV__) console.error('[RevenueCat] restorePurchases error:', e);
    return { success: false, isPro: false, error: e.message ?? 'Restore failed' };
  }
}

// ─── Atlas message gating ────────────────────────────────────────────────────

const FREE_ATLAS_LIMIT = 5;

// Re-uses the existing atlas_messages_this_month / atlas_messages_reset_at
// columns on profiles. Semantics: reset_at is the *end* of the current
// rolling 24h window (first_message_time + 24h). When null or in the past,
// the user has a fresh quota and the next send starts a new window.
export async function canUseAtlas(): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  resetAt: Date | null;
  reason?: string;
}> {
  // Seven-day access pilot: a member without access has no free tier.
  if (accessBlocks('premium')) return { allowed: false, used: 0, limit: 0, resetAt: null, reason: 'access_required' };
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return { allowed: true, used: 0, limit: Infinity, resetAt: null };

  const userId = await getCurrentUserId();
  if (!userId) {
    // Auth is still resolving — return optimistic allow so the client never
    // pre-emptively blocks a fresh account. The server (gemini-proxy) will
    // reject any unauthenticated request anyway, making this safe.
    return { allowed: true, used: 0, limit: FREE_ATLAS_LIMIT, resetAt: null, reason: 'Auth loading' };
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('atlas_messages_this_month, atlas_messages_reset_at')
    .eq('id', userId)
    .single();

  const resetAt = profile?.atlas_messages_reset_at
    ? new Date(profile.atlas_messages_reset_at)
    : null;
  const now = new Date();
  const used = profile?.atlas_messages_this_month ?? 0;

  // FIX D — BUG-4: legacy/stale rows can have reset_at populated while the
  // counter is still 0 (no message has actually been sent). Without this
  // guard, brand-new accounts see a countdown banner and the chat tab looks
  // blocked even though nothing has been used. We recover gracefully: treat
  // used === 0 && resetAt != null as a fresh quota. The migration
  // 20260423000002_reset_stale_atlas_windows.sql cleans these rows up; this
  // code path protects users whose profile row predates the migration.
  if (used === 0 && resetAt !== null) {
    return { allowed: true, used: 0, limit: FREE_ATLAS_LIMIT, resetAt: null };
  }

  // No active window (first use or previous window expired) → full quota.
  // The window is actually *started* on the next incrementAtlasCount() call,
  // so the 24h counter begins at the first message, not at the check.
  //
  // FIX (BUG-26-5): when we detect an expired window with a non-zero count,
  // proactively reset the DB row so stale state never survives past the
  // window. This self-heals accounts whose DB row was written before the
  // previous reset-migration landed, or any other stale state that
  // migration `20260423000002_reset_stale_atlas_windows.sql` missed because
  // it only touched rows with count = 0.
  if (!resetAt || now >= resetAt) {
    // Expired/empty window → fresh quota. The window is (re)started server-side by
    // consume_atlas_message() on the next send, so no client write here. (The
    // atlas_messages_* columns are server-only; the RPC self-heals stale rows.)
    return { allowed: true, used: 0, limit: FREE_ATLAS_LIMIT, resetAt: null };
  }

  if (used >= FREE_ATLAS_LIMIT) {
    return {
      allowed: false,
      used,
      limit: FREE_ATLAS_LIMIT,
      resetAt,
      reason: `You've used all ${FREE_ATLAS_LIMIT} free Atlas messages. Resets in ${formatTimeUntilReset(resetAt, now)} — or upgrade to Pro for unlimited chat.`,
    };
  }

  return { allowed: true, used, limit: FREE_ATLAS_LIMIT, resetAt };
}

// Format a countdown like "23h 45m", "5h", "12m" for user-facing banners.
export function formatTimeUntilReset(resetAt: Date | null, now: Date = new Date()): string {
  if (!resetAt) return 'soon';
  const ms = resetAt.getTime() - now.getTime();
  if (ms <= 0) return 'any moment';
  const totalMinutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 1 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours >= 1) return `${hours}h`;
  return `${minutes}m`;
}

// No-op: the free-Atlas quota is now consumed SERVER-SIDE by gemini-proxy (it
// calls consume_atlas_message(p_user_id) for the capped chat actions before
// generating). The client no longer writes the counter — the atlas_messages_*
// columns are server-only — so this would double-count if it also consumed.
// Kept as an exported no-op so call sites stay valid; canUseAtlas() remains the
// optimistic pre-send display check, reading the server-maintained counters.
export async function incrementAtlasCount(): Promise<void> {
  // Intentionally empty. See note above.
}

// ─── Solon voice call gating ─────────────────────────────────────────────────

// READ-SIDE check (does NOT consume — that happens server-side in gemini-proxy
// via consume_solon_call). Mirrors canUseAtlas(): drives the Phone button + the
// celebratory "free call" banner. `isFreeCall` is true only for the one-time
// free allowance (never for Pro). The free call is lifetime-once for an account
// of any age (the 7-day signup window was dropped 2026-09-28), so there is no
// deadline to hint: `resetAt` is always null, kept so call sites stay valid.
export async function canUseSolonCall(): Promise<{
  allowed: boolean;
  isFreeCall: boolean;
  resetAt: Date | null;
}> {
  if (accessBlocks('premium')) return { allowed: false, isFreeCall: false, resetAt: null };
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return { allowed: true, isFreeCall: false, resetAt: null };

  const userId = await getCurrentUserId();
  if (!userId) return { allowed: false, isFreeCall: false, resetAt: null };

  const { data: profile } = await supabase
    .from('profiles')
    .select('solon_free_call_used')
    .eq('id', userId)
    .single();

  const eligibility = evaluateSolonFreeCallEligibility({
    isPro: false,
    accountExists: !!profile,
    solonFreeCallUsed: profile?.solon_free_call_used,
  });

  // Spent → only Pro unlocks Solon.
  return { allowed: eligibility.eligible, isFreeCall: eligibility.eligible, resetAt: null };
}

// ─── New conversation gating ─────────────────────────────────────────────────
// Conversations are unlimited for all users — the daily Atlas message counter
// (canUseAtlas) is the only thing that limits usage. Starting a new chat does
// NOT reset the daily count, which is stored per-user on the profile.

export async function canCreateNewConversation(): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  reason?: string;
}> {
  return { allowed: true, used: 0, limit: Infinity };
}

// ─── Sync to Supabase ────────────────────────────────────────────────────────

// FIX C — BUG-2: when this function silently swallows errors the server-side
// `requireProUser` check (which reads profiles.is_pro) can incorrectly reject
// Pro users. We now: (1) retry the profile update once after 1s on failure,
// (2) log every failure with a tag so it's grep-able in telemetry, and
// (3) return a boolean success result so callers can decide how to respond.
async function syncToSupabase(customerInfo: CustomerInfo): Promise<boolean> {
  try {
    const userId = await getCurrentUserId();
    if (!userId) return false;

    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const expiresAt = entitlement?.expirationDate ?? null;
    const isPro = !!entitlement && !(entitlement.willRenew === false && expiresAt && Date.parse(expiresAt) <= Date.now());
    const cycle = isPro
      ? detectCycle((entitlement as any)?.productIdentifier ?? '')
      : 'monthly';

    // NOTE: is_pro / subscription_* are SERVER-OWNED columns. As of migration
    // 20260610000000 a BEFORE UPDATE trigger (guard_profile_entitlement_columns)
    // silently no-ops client writes to them so a user can't self-promote to Pro.
    // The authoritative writer is the RevenueCat webhook (service_role). This
    // client write is kept as a harmless best-effort hint and is reconciled by
    // the webhook; do NOT rely on it to set entitlement state.
    const runProfileUpdate = () =>
      boundedWrite(
        supabase
          .from('profiles')
          .update({
            is_pro: isPro,
            subscription_status: isPro ? 'active' : 'inactive',
            subscription_current_period_end: expiresAt,
          })
          .eq('id', userId),
        'profiles update',
      );

    // 1. Update profiles table — with one retry on failure.
    let { error: profileErr } = await runProfileUpdate();
    if (profileErr) {
      console.error('[subscription-sync-failed] profile update failed, retrying in 1s:', (profileErr as Error)?.message);
      await new Promise((r) => setTimeout(r, 1000));
      const retry = await runProfileUpdate();
      if (retry.error) {
        console.error('[subscription-sync-failed] profile update retry ALSO failed:', (retry.error as Error)?.message);
        // Best-effort: keep going to attempt the subscriptions/recurring_payments sync
        // but return false so callers know this Pro status may not be visible server-side.
        try {
          await syncStashProSubscription(userId, isPro, customerInfo);
        } catch {
          // already logged downstream
        }
        return false;
      }
    }

    _lastProfileSyncState = { userId, isPro, cycle, willRenew: entitlement?.willRenew };

    // 2. Auto-manage "Stash AI Pro" in recurring_payments
    await syncStashProSubscription(userId, isPro, customerInfo);
    await setCachedProStatus(userId, isPro, entitlement?.expirationDate, entitlement?.willRenew === false).catch(() => {});
    return true;
  } catch (e) {
    console.error('[subscription-sync-failed] syncToSupabase threw:', (e as Error)?.message ?? e);
    return false;
  }
}

// ─── Auto-add/remove Stash Pro from recurring_payments ───────────────────────
// Module-level guard: track last synced Pro state so we don't hammer the DB
// on every app focus. Reset to null on module load (app restart) or sign-out.
let _lastSyncedProState: ProSyncState | null = null;
let _lastProfileSyncState: ProSyncState | null = null;

// Per-user mutex: prevents concurrent callers (addCustomerInfoUpdateListener +
// ensureStashProSync racing on subscribe) from both running DELETE+INSERT at
// the same time, which would produce duplicate rows even with the unique index.
const _stashProSyncInProgress = new Map<string, Promise<void>>();

/** Call on sign-out / account deletion so the next user syncs from scratch. */
export function resetProSyncState(): void {
  _lastSyncedProState = null;
  _lastProfileSyncState = null;
  _lastServerEntitlementSync = null;
}

export async function syncStashProSubscription(
  userId: string,
  isPro: boolean,
  customerInfo: CustomerInfo,
): Promise<void> {
  // Per-user mutex: if a sync is already running for this user, await it and return.
  // This prevents the RevenueCat listener and ensureStashProSync from racing and
  // both inserting a row before the unique index can protect against it.
  const existing = _stashProSyncInProgress.get(userId);
  if (existing) { await existing; return; }

  const task = (async () => {
    try {
      // Determine cycle up front so we can include it in the dedup cache key.
      // FIX E — BUG-7 defect #2: substring-based detection was fragile and
      // missed IDs like `pro_1y`. detectCycle uses explicit regex patterns.
      const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
      const productId = (entitlement as any)?.productIdentifier ?? '';
      const cycle: ProCycle = isPro ? detectCycle(productId) : 'monthly';

      // FIX E — BUG-7 defect #1: the previous cache key was (userId, isPro)
      // which caused monthly→yearly upgrades to early-return without touching
      // the DB. Extending the key to (userId, isPro, cycle) ensures plan
      // changes always trigger a fresh sync.
      if (
        _lastSyncedProState?.userId === userId &&
        _lastSyncedProState.isPro === isPro &&
        _lastSyncedProState.cycle === cycle &&
        _lastSyncedProState.willRenew === entitlement?.willRenew
      ) {
        return;
      }

      // Track whether every write succeeded. If ANY write fails we keep the
      // cache un-poisoned so the next call retries — the previous version set
      // `_lastSyncedProState` unconditionally, so a single transient/RLS
      // failure permanently hid the row from the SubscriptionCarousel
      // (bug-160).
      let allWritesOk = true;

      // A Lifetime purchase is paid once: it is NOT a recurring payment and must
      // not be bookkept as a monthly bill (that row feeds safe-to-spend and the
      // subscriptions total). It takes the "not subscribed" branch below, which
      // removes any Stash Pro rows left from an earlier monthly/annual plan.
      // Non-renewing gifts and cancelled subscriptions likewise have no next
      // charge, even while their current access window is still active.
      if (isPro && cycle !== 'lifetime' && entitlement?.willRenew !== false) {
        const isAnnual = cycle === 'yearly';
        const frequency = cycle;   // 'monthly' | 'yearly' — no 'annual' remap.

        // Pull the user's actual paid price from RevenueCat offerings. Without
        // this, every user gets the hardcoded GBP fallback even if they paid
        // in Naira, USD, or any other local currency — and the carousel /
        // recurring_payments end up wildly wrong (a ₦4,999/mo plan shows as
        // £4.99 owed each cycle). RC's `product.price` is already in major
        // units of the user's storefront currency, so we can store it
        // directly without FX conversion.
        let amount = isAnnual ? 44.99 : 4.99; // fallback if RC offerings unavailable
        // Storefront currency of the price above. Stays NULL when we couldn't
        // read live offerings (the GBP-ish fallback) — NULL means "display
        // currency" to the readers, which is the legacy behaviour.
        let storeCurrency: string | null = null;
        if (!isExpoGo) {
          try {
            const offerings = await withTimeout(Purchases.getOfferings(), SYNC_NETWORK_TIMEOUT_MS, 'RC offerings');
            const allPackages: PurchasesPackage[] = [];
            if (offerings.current) allPackages.push(...offerings.current.availablePackages);
            for (const o of Object.values(offerings.all || {})) {
              allPackages.push(...(o as PurchasesOffering).availablePackages);
            }
            const matchById = allPackages.find((p) => p.product?.identifier === productId);
            const matchByCycle = matchById ?? allPackages.find((p) => {
              // Fall back to the first package whose detected cycle matches.
              const pid = (p.product?.identifier as string) ?? '';
              return detectCycle(pid) === cycle;
            });
            const livePrice = matchByCycle?.product?.price;
            if (typeof livePrice === 'number' && Number.isFinite(livePrice) && livePrice > 0) {
              // RC reports `price` as a plain number in the storefront's
              // currency (e.g. 6.99 for GBP, 6990 for IDR — RC never uses
              // minor units here, see RC SDK docs). Rounding to 2 decimals
              // avoids ugly floating-point trailing digits.
              amount = Math.round(livePrice * 100) / 100;
              // Keep the currency WITH the number. Without it, a Nigeria
              // storefront price (₦9,900) rendered with the user's display
              // currency symbol ("£9,900") whenever the two differ.
              const liveCurrency = matchByCycle?.product?.currencyCode;
              if (typeof liveCurrency === 'string' && liveCurrency.trim().length === 3) {
                storeCurrency = liveCurrency.trim().toUpperCase();
              }
            }
          } catch (priceErr) {
            console.warn('[subscription-sync] Could not read RC offering price:', priceErr);
          }
        }

        // Use expiration date as next_due_date if available
        const expiresAt = entitlement?.expirationDate;
        const nextDueDate = expiresAt
          ? new Date(expiresAt).toISOString().split('T')[0]
          : (() => {
            const d = new Date();
            if (isAnnual) d.setFullYear(d.getFullYear() + 1);
            else d.setMonth(d.getMonth() + 1);
            return d.toISOString().split('T')[0];
          })();

        // Write to recurring_payments (billing tracker)
        const recurringRes = await boundedWrite(
          supabase
            .from('recurring_payments')
            .upsert({
              user_id: userId,
              name: STASH_PRO_NAME,
              amount,
              currency_code: storeCurrency,
              frequency,
              next_due_date: nextDueDate,
              source: 'stash_pro',
            }, { onConflict: 'user_id,name', ignoreDuplicates: false }),
          'recurring_payments upsert',
        );
        if (recurringRes.error) {
          allWritesOk = false;
          console.error('[subscription-sync-failed] recurring_payments upsert:', (recurringRes.error as Error)?.message);
        }

        // Write to subscriptions table using upsert to prevent duplicate rows.
        // The unique index on (user_id, merchant) — added in migration
        // 20260421000001 — ensures concurrent callers cannot create two rows.
        // FIX E — BUG-7 defect #3: writer previously stored `'annual'`, but
        // the reader (SubscriptionCarousel and monthlyTotal) only understood
        // `'yearly'`. Standardise on `'yearly'`. Migration
        // 20260423000003_normalize_subscription_cycle.sql rewrites existing
        // rows so carousel totals + yearly-plan detection finally agree.
        const subRes = await boundedWrite(
          supabase
            .from('subscriptions')
            .upsert({
              user_id: userId,
              name: STASH_PRO_NAME,
              merchant: STASH_PRO_NAME,
              amount,
              currency_code: storeCurrency,
              cycle,
              category: 'Subscriptions',
              billing_day: new Date().getDate(),
              next_billing_date: nextDueDate,
              is_active: true,
            }, { onConflict: 'user_id,merchant' }),
          'subscriptions upsert',
        );
        if (subRes.error) {
          allWritesOk = false;
          console.error('[subscription-sync-failed] subscriptions upsert:', (subRes.error as Error)?.message);
        }

      } else {
        // Remove Stash Pro from recurring payments on unsubscribe
        const delRes = await boundedWrite(
          supabase
            .from('recurring_payments')
            .delete()
            .eq('user_id', userId)
            .eq('name', STASH_PRO_NAME)
            .eq('source', 'stash_pro'),
          'recurring_payments delete',
        );
        if (delRes.error) {
          allWritesOk = false;
          console.error('[subscription-sync-failed] recurring_payments delete:', (delRes.error as Error)?.message);
        }

        // Deactivate in subscriptions table
        const updRes = await boundedWrite(
          supabase
            .from('subscriptions')
            .update({ is_active: false })
            .eq('user_id', userId)
            .eq('merchant', STASH_PRO_NAME),
          'subscriptions deactivate',
        );
        if (updRes.error) {
          allWritesOk = false;
          console.error('[subscription-sync-failed] subscriptions deactivate:', (updRes.error as Error)?.message);
        }
      }

      // Only cache "synced" when every write actually landed. Otherwise the
      // next call retries (which is the only way to recover from a transient
      // failure without an app restart).
      if (allWritesOk) {
        _lastSyncedProState = { userId, isPro, cycle, willRenew: entitlement?.willRenew };
        // Broadcast so the SubscriptionCarousel (and any other listener)
        // refetches and shows / hides Stash AI Pro immediately. Without this
        // event, the carousel only ever picks up the new row when its parent
        // remounts — which only happens via the dashboard paywall's
        // subRefreshKey hack, leaving every other paywall entry point stale.
        notifySubscriptionsChanged();
        // The Stash Pro bill row feeds the bill reserve (safe-to-spend). Only
        // reached when the synced state actually changed (see the cache guard
        // above), so this can't loop with the dashboard's focus sync.
        emitDashboardInvalidate('stash-pro-bill-synced');
      }
    } catch (e) {
      console.error('[subscription-sync-failed] syncStashProSubscription threw:', (e as Error)?.message ?? e);
    }
  })();

  _stashProSyncInProgress.set(userId, task);
  try { await task; } finally { _stashProSyncInProgress.delete(userId); }
}

// ─── Ensure Stash Pro sync on demand (call on app focus) ────────────────────

export async function ensureStashProSync(): Promise<SubscriptionStatus> {
  return getSubscriptionStatus({ forceSync: true });
}

// ─── Free tier limits ────────────────────────────────────────────────────────

export const FREE_LIMITS = {
  pots: 3,
  goals: 3,
  atlasMessages: FREE_ATLAS_LIMIT,
} as const;

// ─── Pot / Goal creation guards ──────────────────────────────────────────────

export async function canCreatePot(userId: string): Promise<boolean> {
  // Seven-day access pilot: a member without access starts or subscribes first.
  if (accessBlocks('coreWrite')) return false;
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return true;

  // The free-tier pot cap should only count savings pots. Debt pots are a
  // separate concept tracked from the Debt card.
  const { count } = await supabase
    .from('pots')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .neq('goal_type', 'debt_payoff');

  return (count ?? 0) < FREE_LIMITS.pots;
}

export async function canCreateGoal(userId: string): Promise<boolean> {
  if (accessBlocks('coreWrite')) return false;
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return true;

  // Reached goals don't hold a free slot: they leave the Goals list and wait
  // for auto-archive, so only goals still in progress count.
  const { count } = await supabase
    .from('goals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('completed_at', null);

  return (count ?? 0) < FREE_LIMITS.goals;
}

// ─── Phase 02: Sub-goals + Group Chat Pro gates ──────────────────────────────

/**
 * Phase 02 D-12 — Pro gate for sub-goal creation.
 *
 * The server enforces the same check inside the create_sub_goal RPC (raises
 * 'pro_required'). This client helper is for hiding the "+ Add sub-goal"
 * affordance from non-Pro users; do NOT rely on it as the security boundary.
 */
export async function canCreateSubGoal(): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  return isPro;
}

/**
 * Phase 02 D-13 — Pro gate for the chat scroll-back journal.
 *
 * Non-Pro members see only the most recent 50 messages, enforced server-side
 * by goal_chat_fetch. This client helper is for hiding the "load older" CTA
 * and showing the upsell card; do NOT rely on it as the security boundary.
 */
export async function canScrollFullChatHistory(): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  return isPro;
}

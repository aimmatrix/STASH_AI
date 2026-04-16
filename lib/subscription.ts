import Purchases, {
  CustomerInfo,
  PurchasesOffering,
  PurchasesPackage,
  LOG_LEVEL,
} from 'react-native-purchases';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';

// RevenueCat requires a real native build — skip in Expo Go
// appOwnership === 'expo'  → older Expo SDK
// executionEnvironment === 'storeClient' → Expo SDK 49+
export const isExpoGo =
  Constants.appOwnership === 'expo' ||
  (Constants.executionEnvironment as string) === 'storeClient';

const ENTITLEMENT_ID = 'stash_ai_pro';
type ProSyncState = {
  userId: string;
  isPro: boolean;
};

// ─── Initialisation ──────────────────────────────────────────────────────────

let _rcConfigured = false;

export async function initRevenueCat(userId: string): Promise<void> {
  if (isExpoGo) {
    if (__DEV__) console.log('[RevenueCat] Skipping init — running in Expo Go');
    return;
  }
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
  } catch (e) {
    if (__DEV__) console.warn('[RevenueCat] init failed:', (e as Error).message);
  }
}

export async function logOutRevenueCat(): Promise<void> {
  resetProSyncState();
  if (isExpoGo || !_rcConfigured) return;
  try {
    await Purchases.logOut();
    _rcConfigured = false;
  } catch (e) {
    if (__DEV__) console.warn('[RevenueCat] logOut failed:', (e as Error).message);
  }
}

// ─── Entitlement check ───────────────────────────────────────────────────────

const SUBSCRIPTION_STATUS_TIMEOUT_MS = 5000;

export async function getSubscriptionStatus(): Promise<{
  isPro: boolean;
  expiresAt: Date | null;
  customerInfo: CustomerInfo | null;
}> {
  if (isExpoGo) return { isPro: false, expiresAt: null, customerInfo: null };
  try {
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('RevenueCat timeout')), SUBSCRIPTION_STATUS_TIMEOUT_MS)
    );
    const customerInfo = await Promise.race([Purchases.getCustomerInfo(), timeout]);
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    return {
      isPro: !!entitlement,
      expiresAt: entitlement?.expirationDate
        ? new Date(entitlement.expirationDate)
        : null,
      customerInfo,
    };
  } catch (e) {
    if (__DEV__) console.error('[RevenueCat] getSubscriptionStatus error:', e);
    return { isPro: false, expiresAt: null, customerInfo: null };
  }
}

export async function isProUser(): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  return isPro;
}

// ─── Offerings ───────────────────────────────────────────────────────────────

export async function getCurrentOffering(): Promise<PurchasesOffering | null> {
  if (isExpoGo) return null;
  try {
    const offerings = await Purchases.getOfferings();
    if (!offerings.current) {
      console.error('[RevenueCat] Error fetching offerings:', JSON.stringify({
        all: Object.keys(offerings.all),
        current: offerings.current,
      }));
    }
    return offerings.current;
  } catch (e: any) {
    // Error code 23 = CONFIGURATION_ERROR — products not found in App Store Connect
    if (e?.code === 23 || e?.message?.includes('configuration')) {
      console.error(
        '[RevenueCat] Configuration error: Products could not be fetched from App Store Connect. ' +
        'Ensure products are created in App Store Connect and API credentials are set in RevenueCat.'
      );
    } else {
      if (__DEV__) console.error('[RevenueCat] getOfferings error:', e);
    }
    return null;
  }
}

// ─── Purchase ────────────────────────────────────────────────────────────────

export async function purchasePackage(pkg: PurchasesPackage): Promise<{
  success: boolean;
  isPro: boolean;
  error?: string;
  userCancelled?: boolean;
}> {
  if (isExpoGo) return { success: false, isPro: false, error: 'Purchases not available in Expo Go' };
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    await syncToSupabase(customerInfo);
    const isPro = !!customerInfo.entitlements.active[ENTITLEMENT_ID];
    return { success: true, isPro };
  } catch (e: any) {
    if (e.userCancelled) {
      return { success: false, isPro: false, userCancelled: true };
    }
    if (__DEV__) console.error('[RevenueCat] purchasePackage error:', e);
    return { success: false, isPro: false, error: e.message ?? 'Purchase failed' };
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
    await syncToSupabase(customerInfo);
    const isPro = !!customerInfo.entitlements.active[ENTITLEMENT_ID];
    return { success: true, isPro };
  } catch (e: any) {
    if (__DEV__) console.error('[RevenueCat] restorePurchases error:', e);
    return { success: false, isPro: false, error: e.message ?? 'Restore failed' };
  }
}

// ─── Atlas message gating ────────────────────────────────────────────────────

const FREE_ATLAS_LIMIT = 5;

export async function canUseAtlas(): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  reason?: string;
}> {
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return { allowed: true, used: 0, limit: Infinity };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { allowed: false, used: 0, limit: FREE_ATLAS_LIMIT, reason: 'Not logged in' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('atlas_messages_this_month, atlas_messages_reset_at')
    .eq('id', user.id)
    .single();

  const resetAt = profile?.atlas_messages_reset_at
    ? new Date(profile.atlas_messages_reset_at)
    : new Date(0);

  const now = new Date();
  const isNewMonth =
    now.getMonth() !== resetAt.getMonth() ||
    now.getFullYear() !== resetAt.getFullYear();

  if (isNewMonth) {
    await supabase
      .from('profiles')
      .update({ atlas_messages_this_month: 0, atlas_messages_reset_at: now.toISOString() })
      .eq('id', user.id);
    return { allowed: true, used: 0, limit: FREE_ATLAS_LIMIT };
  }

  const used = profile?.atlas_messages_this_month ?? 0;
  if (used >= FREE_ATLAS_LIMIT) {
    return {
      allowed: false,
      used,
      limit: FREE_ATLAS_LIMIT,
      reason: `You've used all ${FREE_ATLAS_LIMIT} free Atlas messages this month. Upgrade to Pro for unlimited access.`,
    };
  }

  return { allowed: true, used, limit: FREE_ATLAS_LIMIT };
}

export async function incrementAtlasCount(): Promise<void> {
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  // Atomic server-side increment — avoids read-modify-write race and is
  // naturally idempotent on retry because the DB does the addition.
  await supabase.rpc('increment_atlas_count', { user_id: user.id });
}

// ─── New conversation gating ─────────────────────────────────────────────────

const FREE_CONVERSATIONS_PER_MONTH = 5;

export async function canCreateNewConversation(): Promise<{
  allowed: boolean;
  used: number;
  limit: number;
  reason?: string;
}> {
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return { allowed: true, used: 0, limit: Infinity };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { allowed: false, used: 0, limit: FREE_CONVERSATIONS_PER_MONTH, reason: 'Not logged in' };

  // Count conversations created this calendar month
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const { count } = await supabase
    .from('conversations')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', startOfMonth);

  const used = count ?? 0;
  if (used >= FREE_CONVERSATIONS_PER_MONTH) {
    return {
      allowed: false,
      used,
      limit: FREE_CONVERSATIONS_PER_MONTH,
      reason: `Free users can start ${FREE_CONVERSATIONS_PER_MONTH} new conversations per month. Upgrade to Pro for unlimited chats.`,
    };
  }

  return { allowed: true, used, limit: FREE_CONVERSATIONS_PER_MONTH };
}

// ─── Sync to Supabase ────────────────────────────────────────────────────────

async function syncToSupabase(customerInfo: CustomerInfo): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const isPro = !!entitlement;
    const expiresAt = entitlement?.expirationDate ?? null;

    // 1. Update profiles table
    await supabase
      .from('profiles')
      .update({
        is_pro: isPro,
        subscription_status: isPro ? 'active' : 'inactive',
        subscription_current_period_end: expiresAt,
      })
      .eq('id', user.id);

    // 2. Auto-manage "Stash AI Pro" in recurring_payments
    await syncStashProSubscription(user.id, isPro, customerInfo);

  } catch (e) {
    if (__DEV__) console.error('[RevenueCat] syncToSupabase error:', e);
  }
}

// ─── Auto-add/remove Stash Pro from recurring_payments ───────────────────────
// Module-level guard: track last synced Pro state so we don't hammer the DB
// on every app focus. Reset to null on module load (app restart) or sign-out.
let _lastSyncedProState: ProSyncState | null = null;

/** Call on sign-out / account deletion so the next user syncs from scratch. */
export function resetProSyncState(): void {
  _lastSyncedProState = null;
}

export async function syncStashProSubscription(
  userId: string,
  isPro: boolean,
  customerInfo: CustomerInfo,
): Promise<void> {
  try {
    const STASH_PRO_NAME = 'Stash AI Pro';

    // Skip if state hasn't changed since last sync (prevents duplicate DB writes on every app focus)
    if (
      _lastSyncedProState?.userId === userId &&
      _lastSyncedProState.isPro === isPro
    ) {
      return;
    }

    if (isPro) {
      // Determine billing period and price from the active package
      const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];

      // Try to detect billing period from productIdentifier
      const productId = (entitlement as any)?.productIdentifier ?? '';
      const isAnnual = productId.toLowerCase().includes('annual') ||
        productId.toLowerCase().includes('yearly') ||
        productId.toLowerCase().includes('year');

      const frequency = isAnnual ? 'yearly' : 'monthly';
      const amount = isAnnual ? 49.99 : 4.99;   // fallback prices; real price comes from RC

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
      await supabase
        .from('recurring_payments')
        .upsert({
          user_id: userId,
          name: STASH_PRO_NAME,
          amount,
          frequency,
          next_due_date: nextDueDate,
          source: 'stash_pro',
        }, { onConflict: 'user_id,name', ignoreDuplicates: false });

      // Also write to subscriptions table so it appears in the Subscriptions tab
      // Delete all existing Stash Pro rows first (prevents duplicates across app opens)
      await supabase
        .from('subscriptions')
        .delete()
        .eq('user_id', userId)
        .eq('merchant', STASH_PRO_NAME);

      // Insert a single clean row
      await supabase
        .from('subscriptions')
        .insert({
          user_id: userId,
          name: STASH_PRO_NAME,
          merchant: STASH_PRO_NAME,
          amount,
          cycle: frequency === 'yearly' ? 'annual' : 'monthly',
          category: 'Software',
          billing_day: new Date().getDate(),
          next_billing_date: nextDueDate,
          is_active: true,
        });

    } else {
      // Remove Stash Pro from recurring payments on unsubscribe
      await supabase
        .from('recurring_payments')
        .delete()
        .eq('user_id', userId)
        .eq('name', STASH_PRO_NAME)
        .eq('source', 'stash_pro');

      // Deactivate in subscriptions table
      await supabase
        .from('subscriptions')
        .update({ is_active: false })
        .eq('user_id', userId)
        .eq('merchant', STASH_PRO_NAME);
    }

    // Mark this state as synced so we skip redundant writes next time
    _lastSyncedProState = { userId, isPro };
  } catch (e) {
    if (__DEV__) console.warn('[RevenueCat] syncStashProSubscription error:', e);
  }
}

// ─── Ensure Stash Pro sync on demand (call on app focus) ────────────────────

export async function ensureStashProSync(): Promise<void> {
  if (isExpoGo) return;
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const isPro = !!entitlement;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await syncStashProSubscription(user.id, isPro, customerInfo);
  } catch (e) {
    if (__DEV__) console.warn('[RevenueCat] ensureStashProSync error:', e);
  }
}

// ─── Free tier limits ────────────────────────────────────────────────────────

export const FREE_LIMITS = {
  pots: 3,
  goals: 3,
  atlasMessages: FREE_ATLAS_LIMIT,
} as const;

// ─── Pot / Goal creation guards ──────────────────────────────────────────────

export async function canCreatePot(userId: string): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return true;

  const { count } = await supabase
    .from('pots')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  return (count ?? 0) < FREE_LIMITS.pots;
}

export async function canCreateGoal(userId: string): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return true;

  const { count } = await supabase
    .from('goals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);

  return (count ?? 0) < FREE_LIMITS.goals;
}

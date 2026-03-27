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
const isExpoGo =
  Constants.appOwnership === 'expo' ||
  (Constants.executionEnvironment as string) === 'storeClient';

const ENTITLEMENT_ID = 'Stash AI Pro';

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

    if (__DEV__) {
      Purchases.setLogLevel(LOG_LEVEL.DEBUG);
      console.log('[RevenueCat] Platform:', Platform.OS);
      console.log('[RevenueCat] API Key:', apiKey);
      console.log('[RevenueCat] Key length:', apiKey?.length);
      console.log('[RevenueCat] isExpoGo:', isExpoGo);
      console.log('[RevenueCat] appOwnership:', Constants.appOwnership);
      console.log('[RevenueCat] executionEnvironment:', Constants.executionEnvironment);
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

// ─── Entitlement check ───────────────────────────────────────────────────────

export async function getSubscriptionStatus(): Promise<{
  isPro: boolean;
  expiresAt: Date | null;
  customerInfo: CustomerInfo | null;
}> {
  if (isExpoGo) return { isPro: false, expiresAt: null, customerInfo: null };
  try {
    const customerInfo = await Purchases.getCustomerInfo();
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

  const { data: profile } = await supabase
    .from('profiles')
    .select('atlas_messages_this_month')
    .eq('id', user.id)
    .single();

  await supabase
    .from('profiles')
    .update({ atlas_messages_this_month: (profile?.atlas_messages_this_month ?? 0) + 1 })
    .eq('id', user.id);
}

// ─── Sync to Supabase ────────────────────────────────────────────────────────

async function syncToSupabase(customerInfo: CustomerInfo): Promise<void> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const entitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const isPro = !!entitlement;

    await supabase
      .from('profiles')
      .update({
        subscription_tier: isPro ? 'pro' : 'free',
        subscription_status: isPro ? 'active' : 'inactive',
        subscription_expires_at: entitlement?.expirationDate ?? null,
      })
      .eq('id', user.id);
  } catch (e) {
    if (__DEV__) console.error('[RevenueCat] syncToSupabase error:', e);
  }
}

// ─── Free tier limits ────────────────────────────────────────────────────────

export const FREE_LIMITS = {
  pots: 3,
  goals: 3,
  atlasMessages: FREE_ATLAS_LIMIT,
} as const;

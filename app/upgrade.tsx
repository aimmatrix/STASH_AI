import React, { useState } from 'react';
import { View, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';
import Purchases, { PurchasesOffering } from 'react-native-purchases';
import { useRouter } from 'expo-router';
import { safeGoBack } from '@/lib/navigation';
import { ensureStashProSync, getCurrentOffering, restorePurchases } from '@/lib/subscription';
import { Analytics } from '@/lib/analytics';
import { scheduleTrialEndingReminder } from '@/lib/notificationService';
import { emitProWelcome } from '@/lib/proWelcome';

const ENTITLEMENT_ID = 'stash_ai_pro';
const BG = '#111827';
const TEXT_PRIMARY = '#F9FAFB';
const TEXT_MUTED = '#9CA3AF';
const ACCENT = '#10B981';
const PAYWALL_ERROR_TITLE = 'Upgrade unavailable';
const PAYWALL_ERROR_MESSAGE = 'We couldn’t load upgrade options. Please try again.';

// Convert a RevenueCat introPrice period to whole days, matching ProPaywallModal.
function introToDays(introPrice: { periodNumberOfUnits?: number; periodUnit?: string } | null | undefined): number | null {
  if (!introPrice?.periodNumberOfUnits) return null;
  const unit = (introPrice.periodUnit ?? '').toUpperCase();
  const n = introPrice.periodNumberOfUnits;
  if (unit === 'WEEK') return n * 7;
  if (unit === 'MONTH') return n * 30;
  if (unit === 'YEAR') return n * 365;
  return n; // DAY or unknown
}

export default function UpgradeScreen() {
  const router = useRouter();
  const [restoring, setRestoring] = useState(false);
  const [paywallPending, setPaywallPending] = useState(true);

  // Always have a safe way off this screen: pop if we can, otherwise go to the
  // dashboard. Used by Cancel/Error/exception paths and the manual Close link so
  // the bare "Loading…" screen can never become a dead end.
  const leave = () => {
    setPaywallPending(false);
    safeGoBack('/(tabs)');
  };

  // This is the ONLY surface that presents the RevenueCat-HOSTED paywall (the
  // `default_redesign` A/B experiment, prexp01673ed922). It previously fired no
  // analytics at all, so PostHog was blind to the experiment's views AND
  // conversions. We read the served offering identifier (the arm) and fire
  // paywall_viewed + the conversion events ourselves so the experiment is
  // evaluable in PostHog, not just inside RevenueCat (growth plan #9).
  const fireConversion = async (arm: string | undefined, offering: PurchasesOffering | null) => {
    try {
      const info = await Purchases.getCustomerInfo();
      const ent = info.entitlements.active[ENTITLEMENT_ID];
      if (!ent) return;
      const productId = ent.productIdentifier;
      const pkg = offering?.availablePackages.find((p) => p.product.identifier === productId) ?? null;
      const trialLen = introToDays(pkg?.product.introPrice) ?? undefined;
      Analytics.subscriptionStarted({
        product_id: productId,
        price: pkg?.product.price ?? 0,
        currency: pkg?.product.currencyCode,
        arm,
        trigger: 'upgrade',
        trial_length: trialLen,
      });
      const periodType = String(ent.periodType ?? '').toUpperCase();
      if (periodType === 'TRIAL' || periodType === 'INTRO') {
        Analytics.freeTrialStarted({ arm, trigger: 'upgrade', trial_length: trialLen });
        void scheduleTrialEndingReminder({ trialDays: introToDays(pkg?.product.introPrice) });
      }
    } catch {
      // Conversion analytics must never block the upgrade flow.
    }
  };

  // Present the full-screen RevenueCat paywall
  // This uses the Offering and Paywall you configure in the RevenueCat dashboard
  const handlePaywall = async () => {
    setPaywallPending(true);
    try {
      // Capture the served arm BEFORE presenting so paywall_viewed + conversion
      // share the same offering identifier.
      const offering = await getCurrentOffering();
      const arm = offering?.identifier;
      Analytics.paywallViewed({ trigger: 'upgrade', arm });

      const result = await RevenueCatUI.presentPaywallIfNeeded({
        requiredEntitlementIdentifier: ENTITLEMENT_ID,
      });

      switch (result) {
        case PAYWALL_RESULT.PURCHASED:
        case PAYWALL_RESULT.RESTORED:
        case PAYWALL_RESULT.NOT_PRESENTED:
          // Navigate IMMEDIATELY. The conversion analytics + RC→Supabase sync are
          // best-effort: the RevenueCat webhook is authoritative for entitlement
          // and the dashboard re-syncs on focus, so neither must EVER gate
          // navigation. A stalled network at conversion time (radio re-wake right
          // after the App Store payment sheet) previously hung the awaited sync and
          // stranded the user on this no-back "Loading…" screen after they had
          // already paid — perceived as the phone freezing. RESTORED/NOT_PRESENTED
          // are not new conversions, so only fire conversion analytics on PURCHASED.
          if (result === PAYWALL_RESULT.PURCHASED) {
            void fireConversion(arm, offering);
            // Celebration is queued, never awaited — same rule as the sync
            // above: nothing here may gate navigation for someone who has
            // already paid. ProWelcomeHost is mounted at the root, so it
            // survives this screen being replaced.
            void emitProWelcome({ trigger: 'purchase', arm: arm ?? null });
          }
          void ensureStashProSync();
          router.replace('/(tabs)');
          break;
        case PAYWALL_RESULT.ERROR:
          setPaywallPending(false);
          Alert.alert(PAYWALL_ERROR_TITLE, PAYWALL_ERROR_MESSAGE, [
            { text: 'OK', onPress: leave },
          ]);
          break;
        case PAYWALL_RESULT.CANCELLED:
        default:
          leave();
          break;
      }
    } catch {
      setPaywallPending(false);
      // SDK/App Store errors can contain implementation details. Keep the
      // user-facing copy fixed and actionable.
      Alert.alert(PAYWALL_ERROR_TITLE, PAYWALL_ERROR_MESSAGE, [
        { text: 'OK', onPress: leave },
      ]);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    const { success, isPro } = await restorePurchases();
    setRestoring(false);

    if (success && isPro) {
      await ensureStashProSync();
      Alert.alert('Restored!', 'Your Pro subscription has been restored.', [
        { text: 'Continue', onPress: () => router.replace('/(tabs)') },
      ]);
    } else {
      Alert.alert('No subscription found', 'We couldn\'t find an active subscription to restore.');
    }
  };

  // Auto-present the paywall on mount
  React.useEffect(() => {
    handlePaywall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container} testID="upgrade-screen">
      <ActivityIndicator size="large" color={ACCENT} accessibilityLabel="Loading upgrade options" />
      <Text style={styles.text}>{paywallPending ? 'Loading upgrade options…' : 'Upgrade unavailable'}</Text>

      <Pressable
        onPress={handleRestore}
        disabled={restoring}
        style={styles.restore}
        accessibilityRole="button"
        accessibilityLabel="Restore purchases"
        accessibilityState={{ disabled: restoring, busy: restoring }}
      >
        <Text style={styles.restoreText}>
          {restoring ? 'Restoring…' : 'Restore purchases'}
        </Text>
      </Pressable>

      <Pressable
        onPress={leave}
        style={styles.close}
        accessibilityRole="button"
        accessibilityLabel="Close upgrade screen"
      >
        <Text style={styles.closeText}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    backgroundColor: BG,
    paddingHorizontal: 24,
  },
  text: { color: TEXT_MUTED, fontSize: 14, fontFamily: 'Inter_400Regular' },
  restore: { marginTop: 8, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  restoreText: { color: ACCENT, fontSize: 14, textDecorationLine: 'underline', fontFamily: 'Inter_600SemiBold' },
  close: { marginTop: 4, minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  closeText: { color: TEXT_PRIMARY, fontSize: 14, fontFamily: 'Inter_500Medium' },
});

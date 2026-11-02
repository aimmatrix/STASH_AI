import React from 'react';
import { View, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { useRouter } from 'expo-router';
import { safeGoBack } from '@/lib/navigation';
import { ensureStashProSync, restorePurchases } from '@/lib/subscription';
import { useProStatus } from '@/context/ProStatusContext';
import { Analytics } from '@/lib/analytics';
import { emitRestoreStarted } from '@/lib/purchaseFunnel';

const BG = '#111827';
const TEXT_PRIMARY = '#F9FAFB';
const TEXT_MUTED = '#9CA3AF';
const ACCENT = '#10B981';

// /upgrade is a deep-link + notification landing route, not a screen anyone
// browses to. It used to present the RevenueCat-HOSTED paywall
// (RevenueCatUI.presentPaywallIfNeeded), which is templated in the RevenueCat
// dashboard and has no idea the Lifetime product exists: it would have shown
// this one entry point a subscription-only wall while every other surface in
// the app offered "pay once". So the hosted paywall is gone (2026-09-07) and
// this route now opens the SAME in-app paywall as every gate —
// ProPaywallModal, mounted once at the root by ProStatusProvider — then gets
// out of the way, because the modal outlives this route.
//
// Analytics: ProPaywallModal fires paywall_viewed (with the offering arm) and
// every conversion event itself, so nothing is fired here — doing so would
// double-count views for this trigger alone.
export default function UpgradeScreen() {
  const router = useRouter();
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const [restoring, setRestoring] = React.useState(false);
  const handedOffRef = React.useRef(false);

  // Always have a safe way off this screen: pop if we can, otherwise go to the
  // dashboard. Used by the hand-off and the manual Close link so the bare
  // "Loading…" screen can never become a dead end.
  const leave = () => {
    safeGoBack('/(tabs)');
  };

  React.useEffect(() => {
    if (handedOffRef.current) return;
    // proStatusLoading must gate this: viewerIsPro is `false` until the
    // entitlement read lands, and opening a paywall to someone who already pays
    // is exactly the punish-on-false case ProStatusContext warns about.
    if (proStatusLoading) return;
    handedOffRef.current = true;
    if (viewerIsPro) {
      router.replace('/(tabs)');
      return;
    }
    openPaywall('upgrade');
    leave();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proStatusLoading, viewerIsPro]);

  const handleRestore = async () => {
    setRestoring(true);
    emitRestoreStarted('upgrade');
    const { success, isPro } = await restorePurchases();
    setRestoring(false);
    try {
      Analytics.purchasesRestored({
        surface: 'upgrade',
        result: !success ? 'error' : isPro ? 'restored' : 'nothing_to_restore',
      });
    } catch { /* best-effort */ }

    if (success && isPro) {
      await ensureStashProSync();
      Alert.alert('Restored!', 'Your Pro subscription has been restored.', [
        { text: 'Continue', onPress: () => router.replace('/(tabs)') },
      ]);
    } else {
      Alert.alert('No subscription found', 'We couldn\'t find an active subscription to restore.');
    }
  };

  return (
    <View style={styles.container} testID="upgrade-screen">
      <ActivityIndicator size="large" color={ACCENT} accessibilityLabel="Loading upgrade options" />
      <Text style={styles.text}>Loading upgrade options…</Text>

      <Pressable
        ph-label="upgrade.restore"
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
        ph-label="upgrade.close"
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

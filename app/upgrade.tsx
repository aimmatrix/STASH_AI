import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { Text } from '../components/Text';
import RevenueCatUI, { PAYWALL_RESULT } from 'react-native-purchases-ui';
import { useRouter } from 'expo-router';
import { ensureStashProSync, restorePurchases } from '@/lib/subscription';

export default function UpgradeScreen() {
  const router = useRouter();
  const [restoring, setRestoring] = useState(false);

  // Present the full-screen RevenueCat paywall
  // This uses the Offering and Paywall you configure in the RevenueCat dashboard
  const handlePaywall = async () => {
    try {
      const result = await RevenueCatUI.presentPaywallIfNeeded({
        requiredEntitlementIdentifier: 'stash_ai_pro',
      });

      switch (result) {
        case PAYWALL_RESULT.PURCHASED:
        case PAYWALL_RESULT.RESTORED:
          await ensureStashProSync();
          router.replace('/(tabs)');
          break;
        case PAYWALL_RESULT.NOT_PRESENTED:
          // User already has Pro — go back
          await ensureStashProSync();
          router.replace('/(tabs)');
          break;
        case PAYWALL_RESULT.ERROR:
          Alert.alert('Error', 'Something went wrong. Please try again.');
          break;
        case PAYWALL_RESULT.CANCELLED:
        default:
          router.back();
          break;
      }
    } catch (e: any) {
      Alert.alert('Error', e.message ?? 'Something went wrong.');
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
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#10B981" />
      <Text style={styles.text}>Loading...</Text>

      <TouchableOpacity onPress={handleRestore} disabled={restoring} style={styles.restore}>
        <Text style={styles.restoreText}>
          {restoring ? 'Restoring...' : 'Restore purchases'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, backgroundColor: '#fff' },
  text: { color: '#6B7280', fontSize: 14 },
  restore: { marginTop: 8 },
  restoreText: { color: '#10B981', fontSize: 14, textDecorationLine: 'underline' },
});

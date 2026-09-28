/**
 * compare.tsx — "Why STASH" positioning screen (Feature G).
 *
 * Fetches the live RevenueCat monthly price (same getCurrentOffering() call as
 * ProPaywallModal) and passes it to CompareCard so the STASH row shows the real
 * subscription price. Falls back to null (CompareCard shows "Free + Pro") in
 * Expo Go / when offerings are unavailable.
 *
 * Entry points:
 *  - app/(tabs)/profile.tsx Money Tools accordion
 *  - Stack.Screen 'compare' in app/_layout.tsx
 */

import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { PACKAGE_TYPE } from 'react-native-purchases';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { CompareCard } from '../components/CompareCard';
import { Analytics } from '../lib/analytics';
import { getCurrentOffering, isExpoGo } from '../lib/subscription';
import { shareInvite } from '../lib/referral';
import { useProStatus } from '../context/ProStatusContext';
import { useAuth } from '../context/AuthContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { STASH_STUDENT_LINE } from '../lib/compareData';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';

export default function CompareScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { openPaywall, viewerIsPro, proStatusLoading } = useProStatus();
  const { username, nickname } = useAuth();

  // Fetch the live RevenueCat monthly priceString exactly like ProPaywallModal.
  // selectedPkg.priceString is the source of truth per spec CONFIRMED ANCHORS.
  const [stashPrice, setStashPrice] = useState<string | null>(null);

  useEffect(() => {
    Analytics.compareViewed();

    if (isExpoGo) return; // no offerings in Expo Go
    getCurrentOffering()
      .then((offering) => {
        if (!offering) return;
        // Default to monthly (same logic as ProPaywallModal L71)
        const monthly =
          offering.availablePackages.find(
            (p) => p.packageType === PACKAGE_TYPE.MONTHLY,
          ) ?? offering.availablePackages[0] ?? null;
        if (monthly) {
          setStashPrice(monthly.product.priceString);
        }
      })
      .catch(() => {
        // Silently fall back to null — CompareCard shows "Free + Pro"
      });
  }, []);

  const handleInvite = () => {
    Analytics.compareInviteTapped();
    void shareInvite(username, nickname, 'profile');
  };

  const handleSeePro = () => {
    // Entitlement hasn't been read yet — do nothing rather than guess (same
    // proStatusLoading gate as app/upgrade.tsx and the profile Pro card: a
    // false viewerIsPro during this window is "unknown", not "not Pro").
    if (proStatusLoading) return;
    // Already Pro: this button must never re-open the sales paywall for a
    // paying member. Send them to the subscription management screen instead.
    if (viewerIsPro) {
      router.push('/customer-center');
      return;
    }
    openPaywall('compare');
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header with back button (global Stack has headerShown:false, so screens
          must provide their own way back — mirrors debt-help.tsx). */}
      <View style={styles.header}>
        <Pressable
          onPress={() => safeGoBack(HOME_ROUTE)}
          hitSlop={10}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color="#F9FAFB" />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {translateUiString('How STASH compares')}
        </Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: 4, paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Comparison table + trust line — title suppressed; the header above
            already reads "How STASH compares". */}
        <CompareCard stashPrice={stashPrice} hideTitle />

      {/* Student / invite CTA */}
      <View style={styles.inviteSection}>
        <Text style={styles.studentLine}>
          {translateUiString(STASH_STUDENT_LINE)}
        </Text>
        <Pressable
          style={styles.inviteButton}
          onPress={handleInvite}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={translateUiString('Invite a friend')}
        >
          <Text style={styles.inviteButtonText}>
            {translateUiString('Invite a friend')}
          </Text>
        </Pressable>
      </View>

      {/* See Pro CTA */}
      <Pressable
        style={styles.seeProButton}
        onPress={handleSeePro}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={translateUiString('See Pro')}
      >
        <Text style={styles.seeProText}>
          {translateUiString('See Pro')}
        </Text>
      </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#111827',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  backBtn: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#F9FAFB',
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
  },
  container: {
    paddingHorizontal: 16,
  },
  inviteSection: {
    marginTop: 8,
    backgroundColor: '#161E2B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2D40',
    padding: 14,
    gap: 10,
  },
  studentLine: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
  },
  inviteButton: {
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  inviteButtonText: {
    color: '#0D1520',
    fontSize: 15,
    fontWeight: '700',
  },
  seeProButton: {
    marginTop: 12,
    backgroundColor: '#2F80ED',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  seeProText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

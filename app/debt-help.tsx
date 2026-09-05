/**
 * app/debt-help.tsx — Free Money Support screen.
 *
 * Always-reachable from Profile → Money Tools → "Free money support".
 * Renders DebtAdviceCard for the user's region.
 * Registered as Stack.Screen name="debt-help" in app/_layout.tsx.
 *
 * Added 2026-06-23 (Feature H-C).
 */

import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { DebtAdviceCard } from '../components/DebtAdviceCard';
import { useUserRegion } from '../hooks/useUserRegion';
import { translateUiString } from '../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

function DebtHelpScreenInner() {
  const { region } = useUserRegion();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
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
        <Text style={styles.headerTitle}>{translateUiString('Free money support')}</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <DebtAdviceCard region={region ?? ''} context="debt_help" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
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
  content: {
    padding: 20,
  },
});


export default function DebtHelpScreen() {
    if (!isFeatureAvailable('debtHelp')) return <FeatureUnavailable />;
    return <DebtHelpScreenInner />;
}

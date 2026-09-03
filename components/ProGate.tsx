// components/ProGate.tsx
//
// Full-content Pro gate. Wrap any Pro-only content:
//
//   <ProGate featureKey="netWorth"><NetWorthContent/></ProGate>
//
// If the viewer is Pro, the children render. If not, a dark gold lock card
// renders instead, with copy pulled from lib/proFeatures GATE_COPY and an
// "Unlock with Pro" button that opens the app-level paywall.
//
// Back-compat: existing callers pass { feature, description, isPro } explicitly
// (e.g. cashflow, manual-bank). Those still work — isPro overrides the context,
// and feature/description override the catalog copy.

import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { Crown } from 'lucide-react-native';
import { useProStatus } from '../context/ProStatusContext';
import { getGateCopy } from '../lib/proFeatures';
import { Analytics } from '../lib/analytics';

interface ProGateProps {
  children?: React.ReactNode;
  /** Pull title/description from the proFeatures catalog (preferred). */
  featureKey?: string;
  /** Explicit overrides (back-compat). */
  feature?: string;
  description?: string;
  /** Override the viewer's Pro status; falls back to context when omitted. */
  isPro?: boolean;
}

export function ProGate({ children, featureKey, feature, description, isPro }: ProGateProps) {
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const pro = isPro ?? viewerIsPro;
  // viewerIsPro is `false` while entitlement is still being read — an initial
  // value, not a verdict. Callers passing an explicit isPro own that decision;
  // for everyone else, hold a neutral spinner instead of flashing the gold
  // lock card (and a proGateViewed event) at a real Pro member.
  const entitlementPending = isPro === undefined && proStatusLoading;
  const viewedRef = useRef(false);

  const copy = getGateCopy(featureKey);
  const title = feature ?? copy?.title ?? 'Stash Pro';
  const desc = description ?? copy?.description ?? 'Upgrade to Stash Pro to unlock this feature.';
  const analyticsFeature = featureKey ?? feature ?? title;

  useEffect(() => {
    if (pro || entitlementPending || viewedRef.current) return;
    viewedRef.current = true;
    Analytics.proGateViewed({ gated_feature: analyticsFeature });
  }, [analyticsFeature, pro, entitlementPending]);

  if (pro) return <>{children}</>;

  if (entitlementPending) {
    return (
      <View style={styles.container}>
        <ActivityIndicator color="#FBBF24" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.iconRing}>
        <Crown size={26} color="#FBBF24" fill="#FBBF24" />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>{desc}</Text>
      <Pressable
        style={styles.button}
        onPress={() => openPaywall(featureKey)}
        accessibilityRole="button"
        accessibilityLabel={`Unlock ${title} with Stash Pro`}
      >
        <Crown size={15} color="#000000" fill="#000000" />
        <Text style={styles.buttonText}>Unlock with Pro</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 28,
    margin: 16,
    borderRadius: 20,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#FBBF2440',
  },
  iconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(251,191,36,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.25)',
  },
  title: {
    fontSize: 19,
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  description: {
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
    color: '#9CA3AF',
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    backgroundColor: '#FBBF24',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 14,
  },
  buttonText: {
    color: '#000000',
    fontFamily: 'Inter_700Bold',
    fontWeight: '800',
    fontSize: 15,
  },
});

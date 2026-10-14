// components/ProGate.tsx
//
// Full-content Pro gate. Wrap any Pro-only content:
//
//   <ProGate featureKey="netWorth"><NetWorthContent/></ProGate>
//
// If the viewer is Pro, the children render. If not, this shows a faded,
// non-interactive preview (neutral skeleton shapes, never real numbers) with
// the shared ProUpsellPanel below it: the feature's copy from lib/proFeatures
// GATE_COPY and one emerald button that opens the app-level paywall. It
// scrolls itself, with no absolute positioning, so it works full-screen and
// inline inside a ScrollView (net-worth, runway, money-personality, region-tax-chat,
// scan-expenses, split-bill/scan, DebtPayoffPlan, SimulationScreen).
//
// Back-compat: existing callers pass { feature, description, isPro } explicitly
// (e.g. cashflow, manual-bank). Those still work — isPro overrides the context,
// and feature/description override the catalog copy.

import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';
import { useProStatus } from '../context/ProStatusContext';
import { getGateCopy } from '../lib/proFeatures';
import { Analytics } from '../lib/analytics';
import { ProUpsellPanel } from './ProUpsellPanel';
import { accent, border, surface } from '../constants/designTokens';

interface ProGateProps {
  children?: React.ReactNode;
  /** Pull title/description from the proFeatures catalog (preferred). */
  featureKey?: string;
  /** Explicit overrides (back-compat). */
  feature?: string;
  description?: string;
  /** Override the viewer's Pro status; falls back to context when omitted. */
  isPro?: boolean;
  /**
   * Title override (wins over `feature` and the catalog). With `description`
   * it lets a caller say something the catalog cannot, such as how many free
   * uses the account had. Absent: the catalog copy, unchanged.
   */
  title?: string;
  /** One quiet, already-translated line under the panel (not a second CTA). */
  note?: string;
}

/** Bar heights (px) for the faded rising-line preview — neutral, not real data. */
const CHART_BAR_HEIGHTS = [18, 28, 22, 38, 32, 50];

export function ProGate({ children, featureKey, feature, description, isPro, title: titleOverride, note }: ProGateProps) {
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const pro = isPro ?? viewerIsPro;
  // viewerIsPro is `false` while entitlement is still being read — an initial
  // value, not a verdict. Callers passing an explicit isPro own that decision;
  // for everyone else, hold a neutral spinner instead of flashing the gate
  // (and a proGateViewed event) at a real Pro member.
  const entitlementPending = isPro === undefined && proStatusLoading;
  const viewedRef = useRef(false);

  const copy = getGateCopy(featureKey);
  const title = titleOverride ?? feature ?? copy?.title ?? 'Stash Pro';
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
      <View style={styles.spinnerContainer}>
        <ActivityIndicator color={accent.base} />
      </View>
    );
  }

  return (
    // Its own ScrollView: full-screen callers put the gate straight in a
    // SafeAreaView, and on a small phone (or a long translation) the button
    // would otherwise sit below the fold with no way to reach it. Inside a
    // parent ScrollView it just takes its content height.
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      bounces={false}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={styles.preview}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <View style={styles.skeletonBlock} />
        <View style={styles.skeletonPill} />
        <View style={styles.chartCard}>
          <View style={styles.chartRow}>
            {CHART_BAR_HEIGHTS.map((h, i) => (
              <View key={i} style={[styles.chartBar, { height: h }]} />
            ))}
          </View>
        </View>
      </View>
      <View style={styles.panel}>
        <ProUpsellPanel
          title={translateUiString(title)}
          body={translateUiString(desc)}
          onUpgrade={() => openPaywall(featureKey ?? 'pro_gate')}
          testID="pro-gate"
        />
        {note ? <Text style={styles.note} testID="pro-gate-note" translate={false}>{note}</Text> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  spinnerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  scroll: {
    flexGrow: 0,
  },
  container: {
    paddingBottom: 24,
  },
  preview: {
    opacity: 0.32,
    gap: 18,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  skeletonBlock: {
    width: 190,
    height: 40,
    borderRadius: 10,
    backgroundColor: 'rgba(148,163,184,0.22)',
  },
  skeletonPill: {
    width: 110,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(16,185,129,0.45)',
  },
  chartCard: {
    height: 110,
    backgroundColor: surface.card,
    borderWidth: 1,
    borderColor: border.hairline,
    borderRadius: 16,
    justifyContent: 'flex-end',
    padding: 16,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  chartBar: {
    flex: 1,
    borderRadius: 4,
    backgroundColor: accent.base,
  },
  note: {
    fontSize: 13,
    lineHeight: 18,
    color: '#9CA3AF',
    textAlign: 'center',
  },
  panel: {
    backgroundColor: surface.card,
    borderWidth: 1,
    borderColor: border.hairline,
    borderRadius: 24,
    marginHorizontal: 16,
    marginTop: 16,
    padding: 20,
    gap: 14,
  },
});

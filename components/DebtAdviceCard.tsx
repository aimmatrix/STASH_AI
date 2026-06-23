/**
 * components/DebtAdviceCard.tsx
 *
 * Gentle, non-alarming amber card surfacing free debt-support services.
 * Resources come from lib/debtAdvice.ts — NEVER from an LLM.
 *
 * Tappable rows:
 *   - Resource name row → opens official website in in-app browser (expo-web-browser)
 *   - Phone number chip → opens dialler (Linking.openURL)
 *
 * Analytics: fires debtAdviceShown on mount; fires debt_resource_tapped on row tap.
 * Added 2026-06-23 (Feature H-C). Tappable links added 2026-06-23.
 */

import React, { useEffect } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';
import { getDebtAdvice } from '../lib/debtAdvice';
import { Analytics, track } from '../lib/analytics';

interface DebtAdviceCardProps {
  region: string;
  /** Analytics context: which surface is rendering this card. */
  context: 'audit' | 'debt_help';
}

export function DebtAdviceCard({ region, context }: DebtAdviceCardProps) {
  const advice = getDebtAdvice(region);

  useEffect(() => {
    Analytics.debtAdviceShown({ context });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={styles.container} accessible accessibilityRole="none">
      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={styles.headerEmoji}>🤝</Text>
        <Text style={styles.title}>{translateUiString('Free support is available')}</Text>
      </View>

      {/* Intro */}
      <Text style={styles.intro}>{advice.intro}</Text>

      {/* Resource list (UK only — non-UK has empty array) */}
      {advice.resources.length > 0 && (
        <View style={styles.resourceList}>
          {advice.resources.map((res, i) => (
            <View key={i} style={styles.resourceRow}>
              <View style={styles.resourceDot} />
              <View style={styles.resourceText}>
                {/* Name — tappable if URL present */}
                {res.url ? (
                  <Pressable
                    onPress={() => {
                      track('debt_resource_tapped', { name: res.name });
                      void WebBrowser.openBrowserAsync(res.url as string);
                    }}
                    accessibilityRole="link"
                    accessibilityLabel={res.name}
                    style={({ pressed }) => [styles.nameRow, pressed && styles.nameRowPressed]}
                  >
                    <Text style={[styles.resourceName, styles.resourceNameLink]}>{res.name}</Text>
                    <Text style={styles.externalAffordance}> ↗</Text>
                  </Pressable>
                ) : (
                  <View style={styles.nameRow}>
                    <Text style={styles.resourceName}>{res.name}</Text>
                  </View>
                )}
                <Text style={styles.resourceWhat}>{res.what}</Text>

                {/* Phone chip */}
                {res.tel ? (
                  <Pressable
                    onPress={() => void Linking.openURL(res.tel as string)}
                    accessibilityRole="button"
                    accessibilityLabel={`Call ${res.name}`}
                    style={({ pressed }) => [styles.telChip, pressed && styles.telChipPressed]}
                  >
                    <Text style={styles.telText}>{res.tel.replace('tel:', '')}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Footer disclosure */}
      <Text style={styles.footer}>
        {translateUiString('Not financial advice. These are free, independent services.')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#F59E0B30',
    borderLeftWidth: 3,
    borderLeftColor: '#F59E0B',
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerEmoji: {
    fontSize: 20,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F9FAFB',
    fontFamily: 'Inter_700Bold',
    flex: 1,
  },
  intro: {
    fontSize: 13,
    color: '#D1D5DB',
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
  },
  resourceList: {
    gap: 10,
    marginTop: 2,
  },
  resourceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  resourceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F59E0B',
    marginTop: 6,
    flexShrink: 0,
  },
  resourceText: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  nameRowPressed: {
    opacity: 0.7,
  },
  resourceName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#F9FAFB',
    fontFamily: 'Inter_600SemiBold',
  },
  resourceNameLink: {
    color: '#F59E0B',
  },
  externalAffordance: {
    fontSize: 12,
    color: '#F59E0B',
    fontFamily: 'Inter_400Regular',
  },
  resourceWhat: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    lineHeight: 17,
  },
  telChip: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: '#374151',
    borderWidth: 1,
    borderColor: '#4B5563',
  },
  telChipPressed: {
    backgroundColor: '#4B5563',
  },
  telText: {
    fontSize: 11,
    color: '#D1D5DB',
    fontFamily: 'Inter_400Regular',
  },
  footer: {
    fontSize: 11,
    color: '#6B7280',
    fontStyle: 'italic',
    fontFamily: 'Inter_400Regular',
    lineHeight: 16,
    marginTop: 2,
  },
});

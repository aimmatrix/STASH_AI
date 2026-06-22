/**
 * components/ComplaintCard.tsx — Atlas in-chat card for complaint detection.
 *
 * Rendered when Atlas responds with type='complaint'. Shows a summary of the
 * detected issue and a CTA to open the Complaint Assistant composer.
 *
 * Visual language mirrors AffordabilityCard / SimulationCard:
 *   dark bg #161E2B, borderRadius 12, borderWidth 1, padding 16, marginVertical 8,
 *   width 85%, alignSelf flex-start.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { translateUiString } from '../lib/i18n/translationStore';

const ACCENT = '#7C3AED'; // purple — distinct from affordability green/amber/red

interface ComplaintCardData {
  issue_type: string;
  merchant: string | null;
  amount: number | null;
  suggested_description: string | null;
}

interface ComplaintCardProps {
  data: ComplaintCardData;
  currencySymbol: string;
  onStartDraft: () => void;
}

export const ComplaintCard = ({ data, currencySymbol, onStartDraft }: ComplaintCardProps) => {
  // Build a one-line summary: merchant + amount if present.
  const summaryParts: string[] = [];
  if (data.merchant) summaryParts.push(data.merchant);
  if (data.amount !== null && data.amount !== undefined) {
    summaryParts.push(`${currencySymbol}${data.amount.toLocaleString()}`);
  }
  const summary = data.suggested_description
    ? data.suggested_description
    : summaryParts.length > 0
      ? summaryParts.join(' · ')
      : null;

  return (
    <Animated.View entering={FadeInDown.duration(380)} style={styles.card}>
      {/* Header row */}
      <View style={styles.headerRow}>
        <Text style={styles.icon}>⚖️</Text>
        <View style={styles.pill}>
          <Text style={styles.pillText}>{translateUiString('Complaint Assistant')}</Text>
        </View>
      </View>

      {/* Title */}
      <Text style={styles.title}>{translateUiString('Draft a complaint')}</Text>

      {/* Summary line */}
      {summary ? (
        <Text style={styles.summary} numberOfLines={2}>{summary}</Text>
      ) : null}

      {/* CTA */}
      <Pressable style={styles.ctaBtn} onPress={onStartDraft} accessibilityRole="button">
        <Text style={styles.ctaBtnText}>{translateUiString('Draft my complaint')}</Text>
      </Pressable>

      {/* Legal disclosure */}
      <Text style={styles.disclosure}>
        {translateUiString('General guidance, not legal advice.')}
      </Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#161E2B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ACCENT,
    padding: 16,
    marginVertical: 8,
    width: '85%',
    alignSelf: 'flex-start',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    gap: 8,
  },
  icon: {
    fontSize: 20,
  },
  pill: {
    backgroundColor: ACCENT,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 20,
  },
  pillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  title: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  summary: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  ctaBtn: {
    backgroundColor: ACCENT,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 10,
  },
  ctaBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 14,
  },
  disclosure: {
    color: '#5A6475',
    fontSize: 10,
    lineHeight: 15,
  },
});

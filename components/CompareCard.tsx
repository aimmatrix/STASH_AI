/**
 * CompareCard — "How STASH compares" positioning table (Feature G).
 *
 * Renders a competitor comparison grid (AI voice / Complaint help /
 * Can I afford it?) and a trust line below. Used in:
 *   - app/compare.tsx  (full)
 *   - components/ProPaywallModal.tsx  (compact prop = true)
 *
 * Dark card tokens mirror AffordabilityCard / AIAuditCarousel (#161E2B bg,
 * radius 12, border 1).
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { buildCompareRows, STASH_TRUST_LINE } from '../lib/compareData';
import { translateUiString } from '../lib/i18n/translationStore';

interface CompareCardProps {
  stashPrice?: string | null;
  /** When true, reduce padding and font sizes for inline paywall use. */
  compact?: boolean;
  /**
   * When true, hide the internal "How STASH compares" title — used on the full
   * compare screen, where the navigation header already provides that title and
   * a second one would be redundant.
   */
  hideTitle?: boolean;
}

const CHECK = '✓';
const DASH = '—';

export function CompareCard({ stashPrice, compact = false, hideTitle = false }: CompareCardProps) {
  const rows = buildCompareRows(stashPrice ?? null);

  const colHeaders = [
    translateUiString('AI voice'),
    translateUiString('Complaint help'),
    translateUiString('Can I afford it?'),
  ];

  return (
    <View style={[styles.card, compact && styles.cardCompact]}>
      {!hideTitle && (
        <Text style={[styles.cardTitle, compact && styles.cardTitleCompact]}>
          {translateUiString('How STASH compares')}
        </Text>
      )}

      {/* Column headers */}
      <View style={styles.headerRow}>
        <View style={styles.nameCol} />
        <View style={styles.priceCol} />
        {colHeaders.map((h) => (
          <View key={h} style={styles.boolCol}>
            <Text style={[styles.headerText, compact && styles.headerTextCompact]} numberOfLines={2}>
              {h}
            </Text>
          </View>
        ))}
      </View>

      {/* Data rows */}
      {rows.map((row, idx) => {
        const isStash = !!row.isStash;
        const oneLiner = translateUiString(row.oneLiner);
        return (
          <View
            key={row.name}
            style={[
              styles.dataRow,
              idx % 2 === 0 ? styles.dataRowEven : styles.dataRowOdd,
              isStash && styles.stashRow,
            ]}
          >
            <View style={styles.nameCol}>
              <Text style={[styles.nameText, isStash && styles.stashNameText, compact && styles.nameTextCompact]}>
                {row.name}
              </Text>
              {!compact && (
                <Text style={[styles.oneLineText, isStash && styles.stashOneLineText]} numberOfLines={2}>
                  {oneLiner}
                </Text>
              )}
            </View>

            <View style={styles.priceCol}>
              <Text style={[styles.priceText, isStash && styles.stashPriceText, compact && styles.priceTextCompact]}>
                {row.price}
              </Text>
            </View>

            <View style={styles.boolCol}>
              <Text style={[styles.boolText, row.aiVoice ? styles.boolYes : styles.boolNo]}>
                {row.aiVoice ? CHECK : DASH}
              </Text>
            </View>
            <View style={styles.boolCol}>
              <Text style={[styles.boolText, row.complaintHelp ? styles.boolYes : styles.boolNo]}>
                {row.complaintHelp ? CHECK : DASH}
              </Text>
            </View>
            <View style={styles.boolCol}>
              <Text style={[styles.boolText, row.affordability ? styles.boolYes : styles.boolNo]}>
                {row.affordability ? CHECK : DASH}
              </Text>
            </View>
          </View>
        );
      })}

      {/* Trust line */}
      <View style={styles.trustRow}>
        <Text style={[styles.trustText, compact && styles.trustTextCompact]}>
          {'🔒 '}{translateUiString(STASH_TRUST_LINE)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#161E2B',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2D40',
    padding: 14,
    marginVertical: 8,
  },
  cardCompact: {
    padding: 10,
    marginVertical: 4,
  },
  cardTitle: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 10,
  },
  cardTitleCompact: {
    fontSize: 13,
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 4,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#263347',
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
  },
  dataRowEven: {
    backgroundColor: 'transparent',
  },
  dataRowOdd: {
    backgroundColor: '#0D1520',
    borderRadius: 6,
  },
  // STASH row gets an accent border + subtle bg to make it pop
  stashRow: {
    backgroundColor: '#0F2236',
    borderWidth: 1,
    borderColor: '#2F80ED',
    borderRadius: 8,
    marginVertical: 2,
  },
  nameCol: {
    flex: 2,
    paddingRight: 4,
  },
  priceCol: {
    flex: 1.4,
    paddingRight: 4,
  },
  boolCol: {
    flex: 1,
    alignItems: 'center',
  },
  headerText: {
    color: '#9CA3AF',
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 13,
  },
  headerTextCompact: {
    fontSize: 9,
  },
  nameText: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '600',
  },
  nameTextCompact: {
    fontSize: 11,
  },
  stashNameText: {
    color: '#60A5FA',
    fontWeight: '700',
  },
  oneLineText: {
    color: '#6B7280',
    fontSize: 10,
    marginTop: 1,
    lineHeight: 13,
  },
  stashOneLineText: {
    color: '#93C5FD',
  },
  priceText: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  priceTextCompact: {
    fontSize: 10,
  },
  stashPriceText: {
    color: '#34D399',
    fontWeight: '600',
  },
  boolText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  boolYes: {
    color: '#10B981',
  },
  boolNo: {
    color: '#6B7280',
  },
  trustRow: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#263347',
  },
  trustText: {
    color: '#9CA3AF',
    fontSize: 11,
    lineHeight: 16,
  },
  trustTextCompact: {
    fontSize: 10,
    lineHeight: 14,
  },
});

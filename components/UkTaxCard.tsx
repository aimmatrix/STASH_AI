import { useRouter } from 'expo-router';
import { ChevronRight, ReceiptText } from 'lucide-react-native';
import React, { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { UkTaxAiButton } from './UkTaxAiButton';
import { useUserRegion } from '../hooks/useUserRegion';
import {
  calculateUkTax,
  formatPenceAsPounds,
  poundsToPence,
} from '../lib/tax/ukTaxCalculator';
import type { EmploymentType } from '../lib/tax/types';
import { monthlyTakeHomePence } from '../lib/tax/monthlyTakeHome';

type UkTaxCardProps = {
  gross: number;
  employmentType: EmploymentType;
};

function formatRound(pencePence: number): string {
  const formatted = formatPenceAsPounds(pencePence);
  return formatted.replace(/\.00$/, '');
}

// Memoized — dashboard-render-cost pass. Rendered from the dashboard's widget
// switch, which redraws every widget's JSX on any unrelated re-render; both
// props are primitives (number / string literal) so default shallow compare
// is enough to skip re-rendering when neither has changed.
export const UkTaxCard = memo(function UkTaxCard({ gross, employmentType }: UkTaxCardProps) {
  const router = useRouter();
  const { isUk } = useUserRegion();
  const result = useMemo(
    () =>
      calculateUkTax({
        grossPence: poundsToPence(gross),
        employmentType,
      }),
    [employmentType, gross],
  );

  const grossPence = result.grossPence ?? 0;
  const takeHomePence = result.takeHomePence ?? 0;
  const taxPence = result.incomeTax?.totalPence ?? 0;
  const niPence = result.nationalInsurance?.totalPence ?? 0;
  const monthlyPence = monthlyTakeHomePence(takeHomePence);

  const chatContext = useMemo(
    () =>
      [
        'Tax year 2025/26',
        `Gross income: ${formatPenceAsPounds(grossPence)}`,
        `Employment: ${employmentType === 'employed' ? 'Employed' : 'Self-employed'}`,
        `Estimated take-home: ${formatPenceAsPounds(takeHomePence)} a year (≈ ${formatPenceAsPounds(monthlyPence)} a month)`,
        `Income Tax: ${formatPenceAsPounds(taxPence)}`,
        `National Insurance: ${formatPenceAsPounds(niPence)}`,
      ].join('\n'),
    [employmentType, grossPence, monthlyPence, niPence, takeHomePence, taxPence],
  );

  if (!isUk) return null;

  const effectiveRate = `${((result.effectiveRate ?? 0) * 100).toFixed(1)}%`;

  const safeGross = grossPence > 0 ? grossPence : 1;
  const takeHomePct = Math.max(0, Math.min(100, (takeHomePence / safeGross) * 100));
  const taxPct = Math.max(0, Math.min(100, (taxPence / safeGross) * 100));
  const niPct = Math.max(0, 100 - takeHomePct - taxPct);

  return (
    <View style={styles.cardStack}>
      <View style={styles.card}>
      <Pressable
        style={({ pressed }) => [styles.cardInner, pressed && styles.cardPressed]}
        onPress={() => router.push('/uk-tax')}
        accessible={true}
        accessibilityRole="button"
        accessibilityLabel={`UK tax estimate. Take-home ${formatPenceAsPounds(
          takeHomePence,
        )} a year, about ${formatPenceAsPounds(
          monthlyPence,
        )} a month, from ${formatPenceAsPounds(grossPence)} gross. Tap to open calculator.`}
      >
        {/* Header — icon on the left, title/subtitle stacked next to it, chevron on the right */}
        <View style={styles.header}>
          <View style={styles.iconWrap}>
            <ReceiptText size={22} color="#94A3B8" strokeWidth={1.8} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.title}>UK Tax</Text>
            <Text style={styles.subtitle}>2025/26 ESTIMATE</Text>
          </View>
          <ChevronRight size={20} color="#9CA3AF" strokeWidth={2} />
        </View>

        {/* Hero — centred take-home focal point */}
        <View style={styles.hero}>
          <Text style={styles.heroLabel}>TAKE-HOME</Text>
          <View style={styles.heroAmountWrap}>
            <Text
              style={styles.heroAmount}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {formatPenceAsPounds(takeHomePence)}
            </Text>
          </View>
          <Text style={styles.heroMonthly}>≈ {formatRound(monthlyPence)}/month</Text>
          <Text style={styles.heroContext}>
            from {formatRound(grossPence)} gross · {effectiveRate} to HMRC
          </Text>
        </View>

        {/* Breakdown sub-card — proportion bar + legend */}
        <View style={styles.breakdown}>
          <View style={styles.bar} accessible={false}>
            <View style={[styles.barSegment, { flex: takeHomePct, backgroundColor: '#10B981' }]} />
            <View style={[styles.barSegment, { flex: taxPct, backgroundColor: '#F59E0B' }]} />
            <View style={[styles.barSegment, { flex: niPct, backgroundColor: '#94A3B8' }]} />
          </View>

          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={styles.legendLeft}>
                <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                <Text style={styles.legendLabel}>Take-home</Text>
              </View>
              <Text style={styles.legendValue}>{formatRound(takeHomePence)}</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={styles.legendLeft}>
                <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />
                <Text style={styles.legendLabel}>Income tax</Text>
              </View>
              <Text style={styles.legendValue}>{formatRound(taxPence)}</Text>
            </View>
            <View style={[styles.legendItem, styles.legendItemLast]}>
              <View style={styles.legendLeft}>
                <View style={[styles.dot, { backgroundColor: '#94A3B8' }]} />
                <Text style={styles.legendLabel}>National Insurance</Text>
              </View>
              <Text style={styles.legendValue}>{formatRound(niPence)}</Text>
            </View>
          </View>
        </View>
      </Pressable>
      </View>
      <UkTaxAiButton calculatorContext={chatContext} compact />
    </View>
  );
});

const styles = StyleSheet.create({
  cardStack: {
    alignSelf: 'stretch',
    marginTop: 4,
    marginBottom: 20,
  },
  // Outer card — matches the May 2026 Review card on the same dashboard so
  // the eye reads it as part of the same card family. Slate `#1F2937` bg
  // with a subtle dark border. Border + bg live on a plain `View` to dodge
  // the iOS New Arch Pressable-drops-border quirk.
  card: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#222222',
    overflow: 'hidden',
  },
  cardInner: {
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderRadius: 16,
  },
  cardPressed: {
    opacity: 0.88,
  },

  // ─── header ──────────────────────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerText: {
    flex: 1,
    marginRight: 8,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
    marginTop: 3,
  },

  // ─── hero ────────────────────────────────────────────────────────────────
  hero: {
    alignItems: 'center',
    marginBottom: 18,
  },
  heroLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontFamily: 'Inter_500Medium',
    textTransform: 'uppercase',
    letterSpacing: 1.4,
    textAlign: 'center',
  },
  heroAmountWrap: {
    alignSelf: 'stretch',
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 2,
    paddingHorizontal: 4,
  },
  heroAmount: {
    color: '#34D399',
    fontSize: 30,
    fontWeight: '800',
    fontFamily: 'Inter_700Bold',
    letterSpacing: -0.4,
    lineHeight: 36,
    includeFontPadding: false,
    textAlign: 'center',
  },
  heroMonthly: {
    color: '#6EE7B7',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 2,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  heroContext: {
    color: '#9CA3AF',
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: 6,
    lineHeight: 17,
    textAlign: 'center',
  },

  // ─── breakdown sub-card — sits inside the outer card, slightly darker
  breakdown: {
    backgroundColor: '#111827',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#222222',
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  bar: {
    flexDirection: 'row',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: '#1F2937',
    marginBottom: 14,
  },
  barSegment: {
    height: '100%',
  },

  // ─── legend ──────────────────────────────────────────────────────────────
  legend: {},
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  legendItemLast: {
    marginBottom: 0,
  },
  legendLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
    minWidth: 0,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    marginRight: 10,
  },
  legendLabel: {
    flex: 1,
    color: '#E5E7EB',
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
  },
  legendValue: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
    paddingLeft: 8,
    textAlign: 'right',
  },
});

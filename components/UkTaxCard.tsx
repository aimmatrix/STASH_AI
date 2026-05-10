import { useRouter } from 'expo-router';
import { ChevronRight, ReceiptText } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  calculateUkTax,
  formatPenceAsPounds,
  poundsToPence,
} from '../lib/tax/ukTaxCalculator';
import type { EmploymentType } from '../lib/tax/types';

type UkTaxCardProps = {
  gross: number;
  employmentType: EmploymentType;
};

export function UkTaxCard({ gross, employmentType }: UkTaxCardProps) {
  const router = useRouter();
  const result = useMemo(
    () =>
      calculateUkTax({
        grossPence: poundsToPence(gross),
        employmentType,
      }),
    [employmentType, gross],
  );
  const taxPence = result.incomeTax?.totalPence ?? 0;
  const takeHomePence = result.takeHomePence ?? 0;
  const effectiveRate = `${((result.effectiveRate ?? 0) * 100).toFixed(1)}%`;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push('/uk-tax')}
      accessible={true}
      accessibilityRole="button"
      accessibilityLabel={`UK tax estimate. Gross ${formatPenceAsPounds(result.grossPence)}, take-home ${formatPenceAsPounds(takeHomePence)}. Tap to open calculator.`}
    >
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <ReceiptText size={20} color="#10B981" strokeWidth={1.8} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>UK Tax</Text>
          <Text style={styles.subtitle}>2025/26 estimate</Text>
        </View>
        <ChevronRight size={18} color="#6B7280" strokeWidth={2} />
      </View>

      <View style={styles.primaryRow}>
        <View style={styles.primaryItem}>
          <Text style={styles.label}>Gross</Text>
          <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {formatPenceAsPounds(result.grossPence)}
          </Text>
        </View>
        <View style={styles.primaryItem}>
          <Text style={styles.label}>Take-home</Text>
          <Text style={[styles.amount, styles.takeHome]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {formatPenceAsPounds(takeHomePence)}
          </Text>
        </View>
      </View>

      <View style={styles.metrics}>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>{formatPenceAsPounds(taxPence)}</Text>
          <Text style={styles.metricLabel}>Tax</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>{formatPenceAsPounds(result.nationalInsurance.totalPence)}</Text>
          <Text style={styles.metricLabel}>NI</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>{effectiveRate}</Text>
          <Text style={styles.metricLabel}>Effective</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#243244',
    padding: 18,
    gap: 16,
  },
  cardPressed: {
    opacity: 0.86,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  primaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  primaryItem: {
    flex: 1,
    minWidth: 0,
  },
  label: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 4,
    fontFamily: 'Inter_400Regular',
  },
  amount: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  takeHome: {
    color: '#10B981',
  },
  metrics: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#263445',
    paddingTop: 14,
    gap: 10,
  },
  metric: {
    flex: 1,
    minWidth: 0,
  },
  metricValue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  metricLabel: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
});

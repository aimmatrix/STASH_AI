import { useRouter } from 'expo-router';
import { ChevronRight, ReceiptText } from 'lucide-react-native';
import React, { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { RegionTaxAiButton } from './RegionTaxAiButton';
import { useRegionTax } from '../hooks/useRegionTax';
import { calculateRegionTax, formatRegionMoney } from '../lib/tax/regions/engine';
import { SUPPORTED_CURRENCIES, currencyFractionDigits } from '../constants/Currencies';
import { monthlyTakeHomeMajor } from '../lib/tax/monthlyTakeHome';

type RegionTaxCardProps = {
  /** Gross ANNUAL income in major currency units. */
  gross: number;
};

// Memoized — dashboard-render-cost pass. Rendered from the dashboard's widget
// switch, which redraws every widget's JSX on any unrelated re-render; the
// only prop is a primitive number, so default shallow compare is enough to
// skip re-rendering when it hasn't changed.
export const RegionTaxCard = memo(function RegionTaxCard({ gross }: RegionTaxCardProps) {
  const router = useRouter();
  const { jurisdiction } = useRegionTax();

  // Only 'single' and 'europe' jurisdictions get a regional tax card. UK has its
  // own bespoke UkTaxCard; 'unsupported' renders nothing.
  const model =
    jurisdiction.kind === 'single' || jurisdiction.kind === 'europe' ? jurisdiction.model : null;

  const result = useMemo(
    () => (model ? calculateRegionTax({ model, grossAnnual: gross }) : null),
    [model, gross],
  );

  const locale = model ? SUPPORTED_CURRENCIES[model.currency]?.locale ?? 'en-US' : 'en-US';

  const fmt = useMemo(
    () => (amount: number) => (model ? formatRegionMoney(amount, model.currency, locale) : ''),
    [model, locale],
  );

  const monthlyTakeHome =
    model && result
      ? monthlyTakeHomeMajor(result.takeHome, currencyFractionDigits(model.currency))
      : 0;

  const chatContext = useMemo(() => {
    if (!model || !result) return undefined;
    const lines = [
      `Country: ${model.name}`,
      `Tax year ${model.taxYearLabel}`,
      `Gross annual income: ${fmt(result.gross)}`,
    ];
    if (result.hasIncomeTax) {
      lines.push(
        `Estimated take-home: ${fmt(result.takeHome)} a year (≈ ${fmt(monthlyTakeHome)} a month)`,
      );
      lines.push(`Income tax: ${fmt(result.incomeTax)}`);
      lines.push(`Contributions: ${fmt(result.totalContributions)}`);
    } else {
      lines.push('No personal income tax — take-home equals gross.');
    }
    return lines.join('\n');
  }, [model, result, fmt, monthlyTakeHome]);

  if (!model || !result) return null;

  const subtitle = `${model.taxYearLabel} ESTIMATE`;

  // ── UAE / no-personal-income-tax state ───────────────────────────────────────
  if (!result.hasIncomeTax) {
    return (
      <View style={styles.cardStack}>
        <View style={styles.card}>
          <Pressable
            style={({ pressed }) => [styles.cardInner, pressed && styles.cardPressed]}
            onPress={() => router.push('/region-tax')}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={`${model.name} tax estimate. No personal income tax — take-home ${fmt(
              result.takeHome,
            )} equals gross. Tap to open details.`}
          >
            <View style={styles.header}>
              <View style={styles.iconWrap}>
                <Text style={styles.flag} allowFontScaling={false}>
                  {model.flag}
                </Text>
              </View>
              <View style={styles.headerText}>
                <Text style={styles.title}>{model.name}</Text>
                <Text style={styles.subtitle}>{subtitle}</Text>
              </View>
              <ChevronRight size={20} color="#9CA3AF" strokeWidth={2} />
            </View>

            <View style={styles.hero}>
              <Text style={styles.heroLabel}>TAKE-HOME</Text>
              <View style={styles.heroAmountWrap}>
                <Text
                  style={styles.heroAmount}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.65}
                >
                  {fmt(result.takeHome)}
                </Text>
              </View>
              <Text style={styles.heroMonthly}>≈ {fmt(monthlyTakeHome)}/month</Text>
              <Text style={styles.heroContext}>No personal income tax · take-home = gross</Text>
            </View>

            <View style={styles.noteCard}>
              <ReceiptText size={16} color="#34D399" strokeWidth={1.8} />
              <Text style={styles.noteText}>
                {model.name} levies no personal income tax — your salary is paid in full.
              </Text>
            </View>
            </Pressable>
        </View>
        <RegionTaxAiButton calculatorContext={chatContext} regionName={model.name} compact />
      </View>
    );
  }

  // ── Standard income-tax breakdown ─────────────────────────────────────────────
  const effectiveRate = `${((result.effectiveRate ?? 0) * 100).toFixed(1)}%`;

  const safeGross = result.gross > 0 ? result.gross : 1;
  const takeHomePct = Math.max(0, Math.min(100, (result.takeHome / safeGross) * 100));
  const taxPct = Math.max(0, Math.min(100, (result.incomeTax / safeGross) * 100));
  const contribPct = Math.max(0, 100 - takeHomePct - taxPct);

  return (
    <View style={styles.cardStack}>
      <View style={styles.card}>
        <Pressable
          style={({ pressed }) => [styles.cardInner, pressed && styles.cardPressed]}
          onPress={() => router.push('/region-tax')}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`${model.name} tax estimate. Take-home ${fmt(
            result.takeHome,
          )} from ${fmt(result.gross)} gross. Tap to open calculator.`}
        >
          {/* Header — flag on the left, title/subtitle stacked, chevron on the right */}
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Text style={styles.flag} allowFontScaling={false}>
                {model.flag}
              </Text>
            </View>
            <View style={styles.headerText}>
              <Text style={styles.title}>{model.name}</Text>
              <Text style={styles.subtitle}>{subtitle}</Text>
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
                {fmt(result.takeHome)}
              </Text>
            </View>
            <Text style={styles.heroMonthly}>≈ {fmt(monthlyTakeHome)}/month</Text>
            <Text style={styles.heroContext}>
              from {fmt(result.gross)} gross · {effectiveRate} deducted
            </Text>
          </View>

          {/* Breakdown sub-card — proportion bar + legend */}
          <View style={styles.breakdown}>
            <View style={styles.bar} accessible={false}>
              <View
                style={[styles.barSegment, { flex: takeHomePct, backgroundColor: '#10B981' }]}
              />
              <View style={[styles.barSegment, { flex: taxPct, backgroundColor: '#F59E0B' }]} />
              <View
                style={[styles.barSegment, { flex: contribPct, backgroundColor: '#94A3B8' }]}
              />
            </View>

            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <View style={styles.legendLeft}>
                  <View style={[styles.dot, { backgroundColor: '#10B981' }]} />
                  <Text style={styles.legendLabel}>Take-home</Text>
                </View>
                <Text style={styles.legendValue}>{fmt(result.takeHome)}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={styles.legendLeft}>
                  <View style={[styles.dot, { backgroundColor: '#F59E0B' }]} />
                  <Text style={styles.legendLabel}>Income tax</Text>
                </View>
                <Text style={styles.legendValue}>{fmt(result.incomeTax)}</Text>
              </View>
              <View style={[styles.legendItem, styles.legendItemLast]}>
                <View style={styles.legendLeft}>
                  <View style={[styles.dot, { backgroundColor: '#94A3B8' }]} />
                  <Text style={styles.legendLabel}>Contributions</Text>
                </View>
                <Text style={styles.legendValue}>{fmt(result.totalContributions)}</Text>
              </View>
            </View>
          </View>
        </Pressable>
      </View>
      <RegionTaxAiButton calculatorContext={chatContext} regionName={model.name} compact />
    </View>
  );
});

const styles = StyleSheet.create({
  cardStack: {
    alignSelf: 'stretch',
    marginTop: 4,
    marginBottom: 20,
  },
  // Outer card — matches the May 2026 Review / UK Tax cards on the same dashboard
  // so the eye reads it as part of the same card family. Slate `#1F2937` bg with
  // a subtle dark border. Border + bg live on a plain `View` to dodge the iOS
  // New Arch Pressable-drops-border quirk.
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
  flag: {
    fontSize: 22,
    lineHeight: 28,
    includeFontPadding: false,
    textAlign: 'center',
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

  // ─── no-income-tax note (UAE) ──────────────────────────────────────────────
  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#222222',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  noteText: {
    flex: 1,
    color: '#E5E7EB',
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
    marginLeft: 10,
  },
});

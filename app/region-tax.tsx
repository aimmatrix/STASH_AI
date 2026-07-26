import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, BadgeCheck, Calculator, ExternalLink, Info, ReceiptText } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RegionTaxAiButton } from '../components/RegionTaxAiButton';
import { SUPPORTED_CURRENCIES, currencyFractionDigits } from '../constants/Currencies';
import { useRegionTax } from '../hooks/useRegionTax';
import {
  calculateRegionTax,
  formatRatePercent,
  formatRegionMoney,
} from '../lib/tax/regions/engine';
import type { RegionTaxModel } from '../lib/tax/regions/types';
import { monthlyTakeHomeMajor } from '../lib/tax/monthlyTakeHome';
import { parseMoneyInput } from '../lib/parseMoneyInput';

function openSource(url: string) {
  Linking.openURL(url).catch(() => {
    // Nothing the user can recover from here — the URL is captured in the
    // model's citations[] so it can still be read/copied if Linking fails.
  });
}

function parsePositiveNumber(value: string): number {
  // Locale-aware: "1.234,56" / "12,50" parse correctly. See parseMoneyInput.
  const parsed = parseMoneyInput(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

/** Resolve the Intl locale for a model's currency, defaulting to en-US. */
function localeForCurrency(currency: RegionTaxModel['currency']): string {
  return SUPPORTED_CURRENCIES[currency]?.locale ?? 'en-US';
}

/** Resolve the currency symbol used as the money-input prefix. */
function symbolForCurrency(currency: RegionTaxModel['currency']): string {
  return SUPPORTED_CURRENCIES[currency]?.symbol ?? '';
}

export default function RegionTaxScreen() {
  const router = useRouter();
  const { jurisdiction } = useRegionTax();

  // ── Resolve the active model from the jurisdiction ──────────────────────────
  // Europe shows a country picker over jurisdiction.picker, defaulting to its
  // model; single jurisdictions use their one model directly. UK/unsupported
  // fall through to the "not available" state below.
  const europePicker = jurisdiction.kind === 'europe' ? jurisdiction.picker : null;
  const initialCode =
    jurisdiction.kind === 'europe'
      ? jurisdiction.model.code
      : jurisdiction.kind === 'single'
        ? jurisdiction.model.code
        : null;

  const [selectedCode, setSelectedCode] = useState<string | null>(initialCode);

  // Re-sync the selected country if the resolved jurisdiction changes underneath us.
  useEffect(() => {
    setSelectedCode(initialCode);
  }, [initialCode]);

  const model: RegionTaxModel | null = useMemo(() => {
    if (jurisdiction.kind === 'single') return jurisdiction.model;
    if (jurisdiction.kind === 'europe') {
      const picked = jurisdiction.picker.find((m) => m.code === selectedCode);
      return picked ?? jurisdiction.model;
    }
    return null;
  }, [jurisdiction, selectedCode]);

  const [grossInput, setGrossInput] = useState('50000');

  const grossAnnual = parsePositiveNumber(grossInput);

  const result = useMemo(
    () => (model ? calculateRegionTax({ model, grossAnnual }) : null),
    [model, grossAnnual],
  );

  const locale = model ? localeForCurrency(model.currency) : 'en-US';
  const fmt = (amount: number) => formatRegionMoney(amount, model?.currency ?? 'USD', locale);
  const monthlyTakeHome = result
    ? monthlyTakeHomeMajor(result.takeHome, currencyFractionDigits(model?.currency ?? 'USD'))
    : 0;

  const calculatorContext = useMemo(() => {
    if (!model || !result) return '';
    if (!result.hasIncomeTax) {
      return [
        `${model.name} — ${model.taxYearLabel}`,
        `Gross annual income: ${fmt(result.gross)}`,
        `${model.name} levies no personal income tax — take-home equals gross pay.`,
        `Estimated take-home: ${fmt(result.takeHome)} a year (≈ ${fmt(monthlyTakeHome)} a month)`,
      ].join('\n');
    }
    const contributionLines = result.contributions.map(
      (c) => `${c.name}: ${fmt(c.amount)}`,
    );
    return [
      `${model.name} — ${model.taxYearLabel}`,
      `Gross annual income: ${fmt(result.gross)}`,
      model.incomeTax.personalAllowance
        ? `Tax-free allowance: ${fmt(result.allowance)}`
        : null,
      `Income tax: ${fmt(result.incomeTax)}`,
      ...contributionLines,
      `Total deductions: ${fmt(result.totalDeductions)}`,
      `Estimated take-home: ${fmt(result.takeHome)} a year (≈ ${fmt(monthlyTakeHome)} a month)`,
      `Effective rate: ${formatRatePercent(result.effectiveRate)}`,
    ]
      .filter(Boolean)
      .join('\n');
    // `fmt` and `monthlyTakeHome` are deliberately omitted: both are derived
    // purely from model/result/locale, which ARE listed, so this memo cannot go
    // stale. Listing `fmt` would actively hurt — it is re-created on every
    // render, so it would invalidate this memo every single time and defeat it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, result, locale]);

  // ── UK / unsupported: not available for this region ─────────────────────────
  if (jurisdiction.kind === 'uk' || jurisdiction.kind === 'unsupported' || !model || !result) {
    const isUk = jurisdiction.kind === 'uk';
    return (
      <SafeAreaView style={styles.safeArea}>
        <Stack.Screen options={{ title: 'Regional Tax' }} />
        <View style={styles.unsupportedWrap}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={20} color="#E5E7EB" />
          </Pressable>
          <View style={styles.unsupportedCard}>
            <View style={styles.headerIcon}>
              <Info size={22} color="#94A3B8" strokeWidth={1.8} />
            </View>
            <Text style={styles.unsupportedTitle}>Not available for your country</Text>
            <Text style={styles.unsupportedBody}>
              {isUk
                ? 'The UK has its own dedicated tax helper. Open it from the dashboard to estimate Income Tax, National Insurance and student loans.'
                : "We don't yet have an official tax model for your country. We're adding more countries over time."}
            </Text>
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [styles.backCta, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Go back"
            >
              <Text style={styles.backCtaText}>Go back</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const noIncomeTax = result.hasIncomeTax === false;

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: `${model.name} Tax` }} />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.content}
          stickyHeaderIndices={[0]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Sticky back-button header — opaque background (bled over the
              content padding) so scrolled content doesn't show through,
              mirroring app/credit-card/[id].tsx. */}
          <View style={styles.stickyHeader}>
            <View style={styles.header}>
              <Pressable
                onPress={() => router.back()}
                style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <ArrowLeft size={20} color="#E5E7EB" />
              </Pressable>
              <View style={styles.headerCopy}>
                <Text style={styles.eyebrow}>{model.taxYearLabel}</Text>
                <Text style={styles.title}>
                  {model.flag} {model.name} Tax
                </Text>
              </View>
              <View style={styles.headerIcon}>
                <ReceiptText size={22} color="#10B981" strokeWidth={1.8} />
              </View>
            </View>
          </View>

          {/* Europe country picker — pill row over the EUROPE_PICKER models. */}
          {europePicker ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Country</Text>
              <View style={styles.planGrid}>
                {europePicker.map((m) => {
                  const active = m.code === model.code;
                  return (
                    <Pressable
                      key={m.code}
                      onPress={() => setSelectedCode(m.code)}
                      style={[styles.planButton, active && styles.planButtonActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Show ${m.name} tax`}
                    >
                      <Text style={[styles.planText, active && styles.planTextActive]}>
                        {m.flag} {m.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Disclaimer banner — lead from the first disclaimer, mirroring UK. */}
          {model.disclaimers.length > 0 ? (
            <View style={styles.disclaimerBanner}>
              <View style={styles.disclaimerHeader}>
                <Info size={14} color="#F9FAFB" />
                <Text style={styles.disclaimerLead}>
                  {model.disclaimers[0].text.split('.')[0]}.
                </Text>
              </View>
              <Text style={styles.disclaimerBody}>
                {model.disclaimers[0].text.split('.').slice(1).join('.').trim()}
              </Text>
              <Text style={styles.disclaimerMeta}>Tax year {model.taxYearLabel}</Text>
            </View>
          ) : null}

          {noIncomeTax ? (
            // ── UAE / no-personal-income-tax: authoritative info layout ──────────
            <View style={styles.infoCard}>
              <View style={styles.infoIconWrap}>
                <BadgeCheck size={26} color="#10B981" strokeWidth={1.8} />
              </View>
              <Text style={styles.infoTitle}>The {model.name} levies no personal income tax</Text>
              <Text style={styles.infoBody}>
                Your take-home pay equals your gross salary — there is no income tax,
                no bands, and no personal allowance to apply.
              </Text>
              <View style={styles.infoGrossWrap}>
                <Text style={styles.inputLabel}>Gross annual income</Text>
                <View style={styles.moneyInputWrap}>
                  <Text style={styles.inputPrefix}>{symbolForCurrency(model.currency)}</Text>
                  <TextInput
                    value={grossInput}
                    onChangeText={setGrossInput}
                    keyboardType="decimal-pad"
                    inputMode="decimal"
                    style={styles.moneyInput}
                    placeholder="0"
                    placeholderTextColor="#64748B"
                    accessibilityLabel="Gross annual income"
                  />
                </View>
                <View style={styles.infoTakeHomeRow}>
                  <Text style={styles.infoTakeHomeLabel}>Net take-home</Text>
                  <Text
                    style={styles.infoTakeHomeValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    {fmt(result.takeHome)}
                  </Text>
                </View>
                <View style={styles.infoTakeHomeRow}>
                  <Text style={styles.infoTakeHomeLabel}>Monthly take-home</Text>
                  <Text
                    style={styles.infoTakeHomeValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                  >
                    ≈ {fmt(monthlyTakeHome)}
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <>
              {/* Summary band — take-home + effective rate. */}
              <View style={styles.summaryBand}>
                <View>
                  <Text style={styles.summaryLabel}>Take-home (yearly)</Text>
                  <Text
                    style={styles.summaryAmount}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {fmt(result.takeHome)}
                  </Text>
                  <Text
                    style={styles.summaryMonthly}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    ≈ {fmt(monthlyTakeHome)}/month
                  </Text>
                </View>
                <View style={styles.summaryMeta}>
                  <Text style={styles.summaryMetaValue}>
                    {formatRatePercent(result.effectiveRate)}
                  </Text>
                  <Text style={styles.summaryMetaLabel}>Effective rate</Text>
                </View>
              </View>

              {/* Income input. */}
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Income</Text>
                <View style={styles.inputRow}>
                  <Text style={styles.inputLabel}>Gross annual income</Text>
                  <View style={styles.moneyInputWrap}>
                    <Text style={styles.inputPrefix}>{symbolForCurrency(model.currency)}</Text>
                    <TextInput
                      value={grossInput}
                      onChangeText={setGrossInput}
                      keyboardType="decimal-pad"
                      inputMode="decimal"
                      style={styles.moneyInput}
                      placeholder="0"
                      placeholderTextColor="#64748B"
                      accessibilityLabel="Gross annual income"
                    />
                  </View>
                </View>
              </View>

              {/* Breakdown card. */}
              <View style={styles.breakdown}>
                <View style={styles.breakdownHeader}>
                  <Calculator size={18} color="#10B981" />
                  <Text style={styles.breakdownTitle}>Breakdown</Text>
                </View>

                <BreakdownRow label="Gross" value={fmt(result.gross)} strong />
                {model.incomeTax.personalAllowance ? (
                  <BreakdownRow label="Tax-free allowance" value={fmt(result.allowance)} />
                ) : null}
                <BreakdownRow label="Income tax" value={`-${fmt(result.incomeTax)}`} />
                {result.contributions.map((c) => (
                  <BreakdownRow key={c.name} label={c.name} value={`-${fmt(c.amount)}`} />
                ))}
                <BreakdownRow
                  label="Total deductions"
                  value={`-${fmt(result.totalDeductions)}`}
                  strong
                />
                <BreakdownRow label="Take-home" value={fmt(result.takeHome)} strong accent />
                <BreakdownRow label="Monthly take-home" value={`≈ ${fmt(monthlyTakeHome)}`} accent />
              </View>
            </>
          )}

          <RegionTaxAiButton regionName={model.name} calculatorContext={calculatorContext} />

          {/* Disclaimers — full list. */}
          {model.disclaimers.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Disclaimers</Text>
              {model.disclaimers.map((d) => (
                <Text key={d.id} style={styles.disclaimerListItem}>
                  {d.text}
                </Text>
              ))}
            </View>
          ) : null}

          {/* Official sources — tappable citation rows. */}
          {model.citations.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Official sources</Text>
              <View style={styles.citationBlock}>
                {model.citations.map((cite) => (
                  <Pressable
                    key={cite.id}
                    onPress={() => openSource(cite.url)}
                    style={({ pressed }) => [styles.citationRow, pressed && styles.pressed]}
                    accessibilityRole="link"
                    accessibilityLabel={`Open ${cite.title}`}
                  >
                    <View style={styles.citationCopy}>
                      <Text style={styles.citationSection}>{cite.section}</Text>
                      <Text style={styles.citationTitle}>{cite.title}</Text>
                    </View>
                    <ExternalLink size={14} color="#10B981" />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Assumptions / simplifications block. */}
          {model.simplifications.length > 0 ? (
            <View style={styles.assumptionsBlock}>
              <Text style={styles.assumptionsTitle}>Assumptions &amp; simplifications</Text>
              {model.taxYearNote ? (
                <Text style={styles.assumptionsBody}>{model.taxYearNote}</Text>
              ) : null}
              {model.simplifications.map((s, i) => (
                <Text key={i} style={styles.assumptionsBody}>
                  • {s}
                </Text>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type BreakdownRowProps = {
  label: string;
  value: string;
  strong?: boolean;
  accent?: boolean;
};

function BreakdownRow({ label, value, strong = false, accent = false }: BreakdownRowProps) {
  return (
    <View style={styles.breakdownRow}>
      <Text style={[styles.breakdownLabel, strong && styles.breakdownStrong]} numberOfLines={2}>
        {label}
      </Text>
      <Text
        style={[styles.breakdownValue, strong && styles.breakdownStrong, accent && styles.breakdownAccent]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#111827',
  },
  keyboardView: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 18,
  },
  // Bleeds over the content padding (negative margins) and repaints the screen
  // background so content scrolling beneath the stuck header is hidden —
  // same approach as app/credit-card/[id].tsx's stickyHeader.
  stickyHeader: {
    backgroundColor: '#111827',
    marginTop: -20,
    marginHorizontal: -20,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1F2937',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#263445',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.82,
  },
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    color: '#10B981',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    textTransform: 'uppercase',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    marginTop: 2,
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBand: {
    backgroundColor: '#0F172A',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  summaryLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginBottom: 4,
  },
  summaryAmount: {
    color: '#10B981',
    fontSize: 34,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  summaryMonthly: {
    color: '#6EE7B7',
    fontSize: 14,
    fontFamily: 'Inter_600SemiBold',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  summaryMeta: {
    marginLeft: 'auto',
    alignItems: 'flex-end',
  },
  summaryMetaValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  summaryMetaLabel: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  section: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#263445',
    padding: 16,
    gap: 14,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  inputRow: {
    gap: 8,
  },
  inputLabel: {
    color: '#CBD5E1',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  moneyInputWrap: {
    height: 48,
    borderRadius: 12,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#334155',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  inputPrefix: {
    color: '#94A3B8',
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
    marginRight: 8,
  },
  moneyInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    paddingVertical: 0,
  },
  planGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  planButton: {
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  planButtonActive: {
    backgroundColor: '#10B981',
    borderColor: '#10B981',
  },
  planText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  planTextActive: {
    color: '#0B1220',
  },
  breakdown: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 16,
    gap: 12,
  },
  breakdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  breakdownTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  breakdownLabel: {
    color: '#94A3B8',
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    flex: 1,
  },
  breakdownValue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'right',
    maxWidth: '52%',
  },
  breakdownStrong: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  breakdownAccent: {
    color: '#10B981',
    fontSize: 17,
  },
  disclaimerBanner: {
    backgroundColor: '#1F2937',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#374151',
    padding: 12,
    gap: 6,
  },
  disclaimerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  disclaimerLead: {
    color: '#F9FAFB',
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    flex: 1,
  },
  disclaimerBody: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
  },
  disclaimerMeta: {
    color: '#64748B',
    fontSize: 10,
    fontFamily: 'Inter_400Regular',
    marginTop: 2,
  },
  disclaimerListItem: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
  },
  citationBlock: {
    gap: 8,
  },
  citationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#111827',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  citationCopy: {
    flex: 1,
    gap: 2,
  },
  citationSection: {
    color: '#64748B',
    fontSize: 10,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  citationTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  assumptionsBlock: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 14,
    gap: 8,
    marginTop: 4,
  },
  assumptionsTitle: {
    color: '#CBD5E1',
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
    marginBottom: 2,
  },
  assumptionsBody: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'Inter_400Regular',
  },
  // ── No-income-tax (UAE) info layout ─────────────────────────────────────────
  infoCard: {
    backgroundColor: '#0F172A',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 20,
    gap: 12,
    alignItems: 'center',
  },
  infoIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
    lineHeight: 24,
  },
  infoBody: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
  infoGrossWrap: {
    alignSelf: 'stretch',
    gap: 8,
    marginTop: 4,
  },
  infoTakeHomeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingTop: 12,
    marginTop: 4,
  },
  infoTakeHomeLabel: {
    color: '#94A3B8',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  infoTakeHomeValue: {
    color: '#10B981',
    fontSize: 22,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    flexShrink: 1,
    textAlign: 'right',
  },
  // ── UK / unsupported state ───────────────────────────────────────────────────
  unsupportedWrap: {
    flex: 1,
    padding: 20,
    gap: 18,
  },
  unsupportedCard: {
    backgroundColor: '#1F2937',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#263445',
    padding: 22,
    gap: 12,
    alignItems: 'center',
    marginTop: 24,
  },
  unsupportedTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
  },
  unsupportedBody: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
  },
  backCta: {
    marginTop: 4,
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  backCtaText: {
    color: '#0B1220',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
});

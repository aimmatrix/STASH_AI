import { Stack, useRouter } from 'expo-router';
import { AlertTriangle, ArrowLeft, Calculator, ExternalLink, Info, ReceiptText } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HMRC_LINKS, UK_TAX_DISCLAIMERS } from '../lib/tax/compliance';
import { RegionTaxAiButton } from '../components/RegionTaxAiButton';
import { UK_TAX_YEAR_LABEL } from '../lib/tax/brackets';
import {
  calculateUkTax,
  formatPenceAsPounds,
  poundsToPence,
} from '../lib/tax/ukTaxCalculator';
import type { EmploymentType, StudentLoanPlan, TaxRegion } from '../lib/tax/types';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import FeatureUnavailable from '../components/FeatureUnavailable';
import { isFeatureAvailable } from '../lib/featureGates';

const TAX_REGION_OPTIONS: { label: string; value: TaxRegion }[] = [
  { label: 'England, Wales or NI', value: 'england_wales_ni' },
  { label: 'Scotland', value: 'scotland' },
];

// UK tax year runs 6 April → 5 April. Warn the user when we're inside the
// last ~5 weeks so they know this year's figures won't apply to the new year.
function isTaxYearEnding(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0-indexed: 2 = March, 3 = April
  const date = now.getDate();
  if (month === 2 && date >= 1) return true;
  if (month === 3 && date <= 5) return true;
  return false;
}

function openHmrcLink(url: string) {
  Linking.openURL(url).catch(() => {
    // Surface nothing — the user can't recover from a broken Linking call,
    // and the URL is documented in compliance.ts so they can copy it.
  });
}

const STUDENT_LOAN_OPTIONS: { label: string; value: StudentLoanPlan }[] = [
  { label: 'None', value: 'none' },
  { label: 'Plan 1', value: 'plan1' },
  { label: 'Plan 2', value: 'plan2' },
  { label: 'Plan 4', value: 'plan4' },
  { label: 'Plan 5', value: 'plan5' },
  { label: 'Postgrad', value: 'postgraduate' },
];

function parsePositiveNumber(value: string, currency?: string): number {
  // Locale-aware: "1.234,56" / "12,50" parse correctly. See parseMoneyInput.
  const parsed = parseMoneyInput(value, currency);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function percentLabel(value: number | null): string {
  if (value === null) return '0.0%';
  return `${(value * 100).toFixed(1)}%`;
}

function UkTaxScreenInner() {
  const router = useRouter();
  const [grossInput, setGrossInput] = useState('50000');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('employed');
  const [taxRegion, setTaxRegion] = useState<TaxRegion>('england_wales_ni');
  const [pensionInput, setPensionInput] = useState('0');
  const [studentLoanPlan, setStudentLoanPlan] = useState<StudentLoanPlan>('none');
  const [marriageAllowance, setMarriageAllowance] = useState(false);
  const [expensesInput, setExpensesInput] = useState('0');
  const [useTradingAllowance, setUseTradingAllowance] = useState(true);

  const result = useMemo(
    () =>
      calculateUkTax({
        grossPence: poundsToPence(parsePositiveNumber(grossInput, 'GBP')),
        employmentType,
        taxRegion,
        pensionContributionPercent: parsePositiveNumber(pensionInput),
        studentLoanPlan,
        marriageAllowance,
        selfEmploymentExpensesPence: poundsToPence(parsePositiveNumber(expensesInput, 'GBP')),
        useTradingAllowance,
      }),
    [
      employmentType,
      expensesInput,
      grossInput,
      marriageAllowance,
      pensionInput,
      studentLoanPlan,
      taxRegion,
      useTradingAllowance,
    ],
  );

  const showTaxYearWarning = useMemo(() => isTaxYearEnding(), []);
  const scotlandUnsupported =
    taxRegion === 'scotland' && Boolean(result.unsupportedReason);

  const taxPence = result.incomeTax?.totalPence ?? 0;
  const takeHomePence = result.takeHomePence ?? 0;
  const statutoryPence = result.statutoryDeductionsPence ?? 0;

  const chatContext = useMemo(() => {
    const regionLabel =
      taxRegion === 'scotland' ? 'Scotland' : 'England, Wales or Northern Ireland';
    return [
      `Tax year ${UK_TAX_YEAR_LABEL}`,
      `Gross income: ${formatPenceAsPounds(result.grossPence)}`,
      `Employment: ${employmentType === 'employed' ? 'Employed' : 'Self-employed'}`,
      `Region: ${regionLabel}`,
      `Pension contribution: ${parsePositiveNumber(pensionInput)}%`,
      `Student loan: ${studentLoanPlan}`,
      `Marriage Allowance: ${marriageAllowance ? 'on' : 'off'}`,
      `Estimated take-home: ${formatPenceAsPounds(takeHomePence)}`,
      `Income Tax: ${formatPenceAsPounds(taxPence)}`,
      `National Insurance: ${formatPenceAsPounds(result.nationalInsurance.totalPence)}`,
    ].join('\n');
  }, [
    employmentType,
    marriageAllowance,
    pensionInput,
    result.grossPence,
    result.nationalInsurance.totalPence,
    studentLoanPlan,
    takeHomePence,
    taxPence,
    taxRegion,
  ]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <Stack.Screen options={{ title: 'UK Tax' }} />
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
                <Text style={styles.eyebrow}>{UK_TAX_YEAR_LABEL}</Text>
                <Text style={styles.title}>UK Tax Helper</Text>
              </View>
              <View style={styles.headerIcon}>
                <ReceiptText size={22} color="#10B981" strokeWidth={1.8} />
              </View>
            </View>
          </View>

          <View style={styles.disclaimerBanner}>
            <View style={styles.disclaimerHeader}>
              <Info size={14} color="#F9FAFB" />
              <Text style={styles.disclaimerLead}>{UK_TAX_DISCLAIMERS.not_advice.text.split('.')[0]}.</Text>
            </View>
            <Text style={styles.disclaimerBody}>
              {UK_TAX_DISCLAIMERS.not_advice.text.split('.').slice(1).join('.').trim()}
            </Text>
            <Text style={styles.disclaimerMeta}>
              Last reviewed {UK_TAX_DISCLAIMERS.not_advice.lastReviewed} · tax year 2026/27
            </Text>
          </View>

          {showTaxYearWarning ? (
            <View style={styles.warnBanner}>
              <View style={styles.warnHeader}>
                <AlertTriangle size={14} color="#FBBF24" />
                <Text style={styles.warnTitle}>Tax year ending soon</Text>
              </View>
              <Text style={styles.warnBody}>{UK_TAX_DISCLAIMERS.tax_year_ending.text}</Text>
              <Pressable
                onPress={() => openHmrcLink(HMRC_LINKS.income_tax_rates)}
                style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
                accessibilityRole="link"
                accessibilityLabel="Open Income Tax rates on gov.uk"
              >
                <Text style={styles.linkText}>Income Tax rates on gov.uk</Text>
                <ExternalLink size={12} color="#10B981" />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.summaryBand}>
            <View style={styles.summaryTakeHome}>
              <Text style={styles.summaryLabel}>Take-home</Text>
              <Text
                // Remount on content change so the auto-fitter measures afresh
                // instead of shrinking against the stale box.
                key={formatPenceAsPounds(takeHomePence)}
                style={styles.summaryAmount}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                {formatPenceAsPounds(takeHomePence)}
              </Text>
            </View>
            <View style={styles.summaryMeta}>
              <Text style={styles.summaryMetaValue}>{percentLabel(result.effectiveRate)}</Text>
              <Text style={styles.summaryMetaLabel}>Effective rate</Text>
            </View>
          </View>

          <RegionTaxAiButton calculatorContext={chatContext} regionName="UK" regionCode="GB" />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Income</Text>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Gross income</Text>
              <View style={styles.moneyInputWrap}>
                <Text style={styles.inputPrefix}>£</Text>
                <TextInput
                  value={grossInput}
                  onChangeText={setGrossInput}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  style={styles.moneyInput}
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
              </View>
            </View>

            <View style={styles.segmented}>
              {(['employed', 'self_employed'] as EmploymentType[]).map((option) => {
                const active = employmentType === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setEmploymentType(option)}
                    style={[styles.segment, active && styles.segmentActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {option === 'employed' ? 'Employed' : 'Self-employed'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Where do you live?</Text>
              <View style={styles.segmented}>
                {TAX_REGION_OPTIONS.map((option) => {
                  const active = taxRegion === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => setTaxRegion(option.value)}
                      style={[styles.segment, active && styles.segmentActive]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[styles.segmentText, active && styles.segmentTextActive]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Adjustments</Text>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>Pension contribution</Text>
              <View style={styles.percentInputWrap}>
                <TextInput
                  value={pensionInput}
                  onChangeText={setPensionInput}
                  keyboardType="decimal-pad"
                  inputMode="decimal"
                  style={styles.percentInput}
                  placeholder="0"
                  placeholderTextColor="#64748B"
                />
                <Text style={styles.inputSuffix}>%</Text>
              </View>
            </View>

            {employmentType === 'self_employed' ? (
              <>
                <View style={styles.inputRow}>
                  <Text style={styles.inputLabel}>Simplified expenses</Text>
                  <View style={styles.moneyInputWrap}>
                    <Text style={styles.inputPrefix}>£</Text>
                    <TextInput
                      value={expensesInput}
                      onChangeText={setExpensesInput}
                      keyboardType="decimal-pad"
                      inputMode="decimal"
                      style={styles.moneyInput}
                      placeholder="0"
                      placeholderTextColor="#64748B"
                    />
                  </View>
                </View>
                <View style={styles.toggleRow}>
                  <View>
                    <Text style={styles.toggleLabel}>Trading allowance</Text>
                    <Text style={styles.toggleValue}>
                      {useTradingAllowance ? '£1,000 allowance' : 'Use expenses'}
                    </Text>
                  </View>
                  <Switch
                    value={useTradingAllowance}
                    onValueChange={setUseTradingAllowance}
                    trackColor={{ false: '#334155', true: '#0F766E' }}
                    thumbColor={useTradingAllowance ? '#10B981' : '#CBD5E1'}
                  />
                </View>
              </>
            ) : null}

            <View style={styles.toggleRow}>
              <View>
                <Text style={styles.toggleLabel}>Marriage Allowance</Text>
                <Text style={styles.toggleValue}>
                  {marriageAllowance ? 'Applied where eligible' : 'Not applied'}
                </Text>
              </View>
              <Switch
                value={marriageAllowance}
                onValueChange={setMarriageAllowance}
                trackColor={{ false: '#334155', true: '#0F766E' }}
                thumbColor={marriageAllowance ? '#10B981' : '#CBD5E1'}
              />
            </View>

            <Pressable
              onPress={() => openHmrcLink(HMRC_LINKS.marriage_allowance)}
              style={({ pressed }) => [styles.eligibilityRow, pressed && styles.pressed]}
              accessibilityRole="link"
              accessibilityLabel="Open Marriage Allowance eligibility on gov.uk"
            >
              <Text style={styles.eligibilityText}>
                {UK_TAX_DISCLAIMERS.marriage_allowance_eligibility.text}
              </Text>
              <View style={styles.linkRow}>
                <Text style={styles.linkText}>Am I eligible? — gov.uk</Text>
                <ExternalLink size={12} color="#10B981" />
              </View>
            </Pressable>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Student Loan</Text>
            <View style={styles.planGrid}>
              {STUDENT_LOAN_OPTIONS.map((option) => {
                const active = studentLoanPlan === option.value;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => setStudentLoanPlan(option.value)}
                    style={[styles.planButton, active && styles.planButtonActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[styles.planText, active && styles.planTextActive]}>{option.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => openHmrcLink(HMRC_LINKS.student_loan_plans)}
              style={({ pressed }) => [styles.eligibilityRow, pressed && styles.pressed]}
              accessibilityRole="link"
              accessibilityLabel="Open student loan plan eligibility on gov.uk"
            >
              <Text style={styles.eligibilityText}>
                {UK_TAX_DISCLAIMERS.student_loan_plan_eligibility.text}
              </Text>
              <View style={styles.linkRow}>
                <Text style={styles.linkText}>Which plan am I on? — gov.uk</Text>
                <ExternalLink size={12} color="#10B981" />
              </View>
            </Pressable>
          </View>

          {scotlandUnsupported ? (
            <View style={styles.scotlandBanner}>
              <View style={styles.warnHeader}>
                <AlertTriangle size={14} color="#FBBF24" />
                <Text style={styles.warnTitle}>Scottish bands not yet supported</Text>
              </View>
              <Text style={styles.warnBody}>{UK_TAX_DISCLAIMERS.scotland_unsupported.text}</Text>
              <Pressable
                onPress={() => openHmrcLink(HMRC_LINKS.scottish_rates)}
                style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
                accessibilityRole="link"
                accessibilityLabel="Open Scottish Income Tax rates on gov.scot"
              >
                <Text style={styles.linkText}>Scottish Income Tax — gov.scot</Text>
                <ExternalLink size={12} color="#10B981" />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.breakdown}>
            <View style={styles.breakdownHeader}>
              <Calculator size={18} color="#10B981" />
              <Text style={styles.breakdownTitle}>Breakdown</Text>
            </View>

            <BreakdownRow label="Gross" value={formatPenceAsPounds(result.grossPence)} strong />
            {result.cashExpensesPence > 0 ? (
              <BreakdownRow label="Expenses" value={`-${formatPenceAsPounds(result.cashExpensesPence)}`} />
            ) : null}
            {result.pensionContributionPence > 0 ? (
              <BreakdownRow
                label={employmentType === 'employed' ? 'Salary sacrifice' : 'Pension'}
                value={`-${formatPenceAsPounds(result.pensionContributionPence)}`}
              />
            ) : null}
            <BreakdownRow label="Taxable income" value={formatPenceAsPounds(result.taxableIncomeSourcePence)} />
            <BreakdownRow label="Personal allowance" value={formatPenceAsPounds(result.incomeTax?.personalAllowancePence ?? 0)} />
            <BreakdownRow label="Income Tax" value={`-${formatPenceAsPounds(taxPence)}`} />
            <BreakdownRow label="National Insurance" value={`-${formatPenceAsPounds(result.nationalInsurance.totalPence)}`} />
            <BreakdownRow label="Student loan" value={`-${formatPenceAsPounds(result.studentLoan.totalPence)}`} />
            <BreakdownRow label="Tax + loan" value={`-${formatPenceAsPounds(statutoryPence)}`} strong />
            <BreakdownRow label="Take-home" value={formatPenceAsPounds(takeHomePence)} strong accent />
          </View>

          <View style={styles.assumptionsBlock}>
            <Text style={styles.assumptionsTitle}>Assumptions</Text>
            <Text style={styles.assumptionsBody}>
              Calculations apply England, Wales and Northern Ireland bands for the
              2026/27 tax year unless you select Scotland above.
            </Text>
            <Text style={styles.assumptionsBody}>
              {UK_TAX_DISCLAIMERS.pension_treatment.text}
            </Text>
            <Text style={styles.assumptionsBody}>
              {UK_TAX_DISCLAIMERS.ni_assumptions.text}
            </Text>
            <Pressable
              onPress={() => openHmrcLink(HMRC_LINKS.self_assessment)}
              style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
              accessibilityRole="link"
              accessibilityLabel="Open Self Assessment guide on gov.uk"
            >
              <Text style={styles.linkText}>Self Assessment — gov.uk</Text>
              <ExternalLink size={12} color="#10B981" />
            </Pressable>
          </View>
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
      <Text style={[styles.breakdownLabel, strong && styles.breakdownStrong]}>{label}</Text>
      <Text
        key={value}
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
    fontSize: 26,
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
  // Take-home column. Needs a real width constraint so the auto-fitting amount
  // measures against a stable box rather than an unbounded row slot.
  summaryTakeHome: {
    flex: 1,
    minWidth: 0,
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
  percentInputWrap: {
    height: 48,
    width: 140,
    borderRadius: 12,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#334155',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  percentInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'Inter_600SemiBold',
    paddingVertical: 0,
  },
  inputSuffix: {
    color: '#94A3B8',
    fontSize: 16,
    fontFamily: 'Inter_600SemiBold',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    minHeight: 40,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentActive: {
    backgroundColor: '#10B981',
  },
  segmentText: {
    color: '#94A3B8',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  segmentTextActive: {
    color: '#0B1220',
  },
  toggleRow: {
    minHeight: 52,
    borderTopWidth: 1,
    borderTopColor: '#263445',
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleLabel: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  toggleValue: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
  },
  planGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  planButton: {
    minWidth: '30%',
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
  },
  breakdownValue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'right',
    maxWidth: '58%',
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
  warnBanner: {
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
    padding: 12,
    gap: 6,
  },
  scotlandBanner: {
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    padding: 14,
    gap: 8,
  },
  warnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  warnTitle: {
    color: '#FBBF24',
    fontSize: 13,
    fontFamily: 'Inter_700Bold',
    fontWeight: '700',
  },
  warnBody: {
    color: '#FDE68A',
    fontSize: 12,
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  linkText: {
    color: '#10B981',
    fontSize: 12,
    fontFamily: 'Inter_600SemiBold',
    fontWeight: '600',
  },
  eligibilityRow: {
    borderTopWidth: 1,
    borderTopColor: '#263445',
    paddingTop: 10,
    gap: 4,
  },
  eligibilityText: {
    color: '#94A3B8',
    fontSize: 11,
    lineHeight: 16,
    fontFamily: 'Inter_400Regular',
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
});


export default function UkTaxScreen() {
    if (!isFeatureAvailable('tax')) return <FeatureUnavailable />;
    return <UkTaxScreenInner />;
}

import { Stack, useRouter } from 'expo-router';
import { ArrowLeft, Calculator, MessageCircle, ReceiptText } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  calculateUkTax,
  formatPenceAsPounds,
  poundsToPence,
} from '../lib/tax/ukTaxCalculator';
import type { EmploymentType, StudentLoanPlan } from '../lib/tax/types';

const STUDENT_LOAN_OPTIONS: { label: string; value: StudentLoanPlan }[] = [
  { label: 'None', value: 'none' },
  { label: 'Plan 1', value: 'plan1' },
  { label: 'Plan 2', value: 'plan2' },
  { label: 'Plan 4', value: 'plan4' },
  { label: 'Plan 5', value: 'plan5' },
  { label: 'Postgrad', value: 'postgraduate' },
];

function parsePositiveNumber(value: string): number {
  const parsed = Number(value.replace(/,/g, '').trim());
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function percentLabel(value: number | null): string {
  if (value === null) return '0.0%';
  return `${(value * 100).toFixed(1)}%`;
}

export default function UkTaxScreen() {
  const router = useRouter();
  const [grossInput, setGrossInput] = useState('50000');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('employed');
  const [pensionInput, setPensionInput] = useState('0');
  const [studentLoanPlan, setStudentLoanPlan] = useState<StudentLoanPlan>('none');
  const [marriageAllowance, setMarriageAllowance] = useState(false);
  const [expensesInput, setExpensesInput] = useState('0');
  const [useTradingAllowance, setUseTradingAllowance] = useState(true);

  const result = useMemo(
    () =>
      calculateUkTax({
        grossPence: poundsToPence(parsePositiveNumber(grossInput)),
        employmentType,
        pensionContributionPercent: parsePositiveNumber(pensionInput),
        studentLoanPlan,
        marriageAllowance,
        selfEmploymentExpensesPence: poundsToPence(parsePositiveNumber(expensesInput)),
        useTradingAllowance,
      }),
    [
      employmentType,
      expensesInput,
      grossInput,
      marriageAllowance,
      pensionInput,
      studentLoanPlan,
      useTradingAllowance,
    ],
  );

  const taxPence = result.incomeTax?.totalPence ?? 0;
  const takeHomePence = result.takeHomePence ?? 0;
  const statutoryPence = result.statutoryDeductionsPence ?? 0;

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
          keyboardShouldPersistTaps="handled"
        >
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
              <Text style={styles.eyebrow}>2025/26</Text>
              <Text style={styles.title}>UK Tax Helper</Text>
            </View>
            <View style={styles.headerIcon}>
              <ReceiptText size={22} color="#10B981" strokeWidth={1.8} />
            </View>
          </View>

          <View style={styles.summaryBand}>
            <View>
              <Text style={styles.summaryLabel}>Take-home</Text>
              <Text style={styles.summaryAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
                {formatPenceAsPounds(takeHomePence)}
              </Text>
            </View>
            <View style={styles.summaryMeta}>
              <Text style={styles.summaryMetaValue}>{percentLabel(result.effectiveRate)}</Text>
              <Text style={styles.summaryMetaLabel}>Effective rate</Text>
            </View>
          </View>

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
          </View>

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

          <Pressable
            onPress={() => undefined}
            style={({ pressed }) => [styles.chatButton, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Add tax estimate to chat"
          >
            <MessageCircle size={18} color="#0B1220" />
            <Text style={styles.chatButtonText}>Add to chat</Text>
          </Pressable>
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
  chatButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  chatButtonText: {
    color: '#0B1220',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
});

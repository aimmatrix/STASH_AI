import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { Check, Square } from 'lucide-react-native';
import { forwardRef, useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { WITHDRAWAL_REASONS } from '../lib/withdrawalReasons';
import { MathWithdrawChallenge } from './MathWithdrawChallenge';

export interface WithdrawConfirmSheetProps {
  potName?: string;
  /** Withdrawal amount in major units — math shown when > £5 */
  withdrawAmountMajor?: number;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export const WithdrawConfirmSheet = forwardRef<BottomSheet, WithdrawConfirmSheetProps>(
  function WithdrawConfirmSheet({ potName, withdrawAmountMajor = 0, onConfirm, onCancel }, ref) {
    const needsMath = withdrawAmountMajor > 5;
    const [phase, setPhase] = useState<'math' | 'reason'>(needsMath ? 'math' : 'reason');
    const [selectedReason, setSelectedReason] = useState<string | null>(null);
    const [acknowledged, setAcknowledged] = useState(false);

    useEffect(() => {
      setPhase(withdrawAmountMajor > 5 ? 'math' : 'reason');
      setSelectedReason(null);
      setAcknowledged(false);
    }, [withdrawAmountMajor]);

    const resetForm = useCallback(() => {
      setPhase(needsMath ? 'math' : 'reason');
      setSelectedReason(null);
      setAcknowledged(false);
    }, [needsMath]);

    const handleSheetChange = useCallback(
      (index: number) => {
        if (index === -1) {
          resetForm();
        } else {
          setPhase(withdrawAmountMajor > 5 ? 'math' : 'reason');
          setSelectedReason(null);
          setAcknowledged(false);
        }
      },
      [withdrawAmountMajor, resetForm],
    );

    const handleMathLockedOut = () => {
      Alert.alert('Withdrawal cancelled', 'Too many incorrect answers.');
      onCancel();
    };

    const canContinue = selectedReason !== null && acknowledged;

    const handleContinue = () => {
      if (!canContinue || !selectedReason) return;
      onConfirm(selectedReason);
    };

    return (
      <BottomSheet
        ref={ref}
        index={-1}
        snapPoints={['75%']}
        enablePanDownToClose
        onChange={handleSheetChange}
        onClose={onCancel}
        backgroundStyle={styles.sheetBg}
        handleIndicatorStyle={styles.handle}
      >
        <BottomSheetScrollView contentContainerStyle={styles.content}>
          {phase === 'math' ? (
            <>
              <Text style={styles.title}>Verify withdrawal</Text>
              {potName ? (
                <Text style={styles.subtitle}>From &ldquo;{potName}&rdquo;</Text>
              ) : null}
              <MathWithdrawChallenge
                amountMajor={withdrawAmountMajor}
                onVerified={() => setPhase('reason')}
                onLockedOut={handleMathLockedOut}
              />
              <Pressable
                onPress={onCancel}
                style={styles.btnCancelWide}
                accessibilityRole="button"
                accessibilityLabel="Cancel withdrawal"
              >
                <Text style={styles.btnCancelText}>Cancel</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.title}>Why withdraw?</Text>
              {potName ? (
                <Text style={styles.subtitle}>From &ldquo;{potName}&rdquo;</Text>
              ) : null}

              <Text style={styles.sectionLabel}>Reason</Text>
              <View style={styles.chips}>
                {WITHDRAWAL_REASONS.map((r) => {
                  const selected = selectedReason === r;
                  return (
                    <Pressable
                      key={r}
                      onPress={() => setSelectedReason(r)}
                      style={[styles.chip, selected && styles.chipSelected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`Reason: ${r}`}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{r}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => setAcknowledged((v) => !v)}
                style={styles.checkboxRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: acknowledged }}
                accessibilityLabel="I understand this resets progress toward this pot's purpose"
              >
                {acknowledged ? (
                  <Check color="#10B981" strokeWidth={2.5} size={22} />
                ) : (
                  <Square color="#666666" strokeWidth={1.5} size={22} />
                )}
                <Text style={styles.checkboxLabel}>
                  I understand this resets progress toward this pot&apos;s purpose.
                </Text>
              </Pressable>

              <View style={styles.actions}>
                <Pressable
                  onPress={onCancel}
                  style={styles.btnCancel}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel withdrawal"
                >
                  <Text style={styles.btnCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={handleContinue}
                  disabled={!canContinue}
                  style={[styles.btnContinue, !canContinue && styles.btnDisabled]}
                  accessibilityRole="button"
                  accessibilityLabel="Continue withdrawal"
                  accessibilityState={{ disabled: !canContinue }}
                >
                  <Text style={styles.btnContinueText}>Continue</Text>
                </Pressable>
              </View>
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheet>
    );
  },
);

WithdrawConfirmSheet.displayName = 'WithdrawConfirmSheet';

const styles = StyleSheet.create({
  sheetBg: {
    backgroundColor: '#1F2937',
  },
  handle: {
    backgroundColor: '#666666',
  },
  content: {
    padding: 20,
    gap: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    fontSize: 14,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    marginTop: -8,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#374151',
  },
  chipSelected: {
    borderColor: '#10B981',
    backgroundColor: '#064E3B',
  },
  chipText: {
    fontSize: 14,
    color: '#D1D5DB',
    fontFamily: 'Inter_400Regular',
  },
  chipTextSelected: {
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 4,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: 14,
    color: '#E5E7EB',
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  btnCancel: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333333',
    alignItems: 'center',
  },
  btnCancelWide: {
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333333',
    alignItems: 'center',
    marginTop: 8,
  },
  btnCancelText: {
    fontSize: 16,
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  btnContinue: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#10B981',
    alignItems: 'center',
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnContinueText: {
    fontSize: 16,
    color: '#000000',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
});

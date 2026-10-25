import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from './BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { GoalReachedCelebration } from './animations/GoalReachedCelebration';
import { Goal } from '../hooks/useGoals';
import { accessBlocks, openAccessFor } from '../lib/access/accessGateRegistry';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';

/** One-tap amounts, moved here from the goal card's old quick-add rail. */
const QUICK_ADD_AMOUNTS = [10, 25, 50] as const;

interface AddSavingsBottomSheetProps {
    onSavingsAdded: (goalId: string, amount: number) => Promise<boolean>;
    currencySymbol?: string;
    currencyCode: string;
    walletBalance?: number;
}

export interface AddSavingsBottomSheetRef {
    open: (goal: Goal) => void;
    close: () => void;
}

export const AddSavingsBottomSheet = forwardRef<AddSavingsBottomSheetRef, AddSavingsBottomSheetProps>(
    function AddSavingsBottomSheet({ onSavingsAdded, currencySymbol = '$', currencyCode, walletBalance }, ref) {
        const [amount, setAmount] = useState('');
        const [loading, setLoading] = useState(false);
        const [currentGoal, setCurrentGoal] = useState<Goal | null>(null);
        const [showCelebration, setShowCelebration] = useState(false);
        const bottomSheetRef = useRef<BottomSheet>(null);

        useImperativeHandle(ref, () => ({
            open: (goal: Goal) => {
                // Free Pro (the 14-day pilot): adding to a goal is new work. Once the free days
                // are over (or before they start) the one right screen opens instead of a sheet
                // whose save would be refused.
                if (accessBlocks('coreWrite')) {
                    openAccessFor('goal_contribution');
                    return;
                }
                setCurrentGoal(goal);
                setAmount('');
                setShowCelebration(false);
                bottomSheetRef.current?.expand();
            },
            close: () => {
                bottomSheetRef.current?.close();
            },
        }));

        const handleSubmit = async () => {
            const amountValue = parseMoneyInput(amount, currencyCode);
            if (isNaN(amountValue) || amountValue <= 0) {
                Alert.alert('Error', 'Please enter a valid amount');
                return;
            }

            if (!currentGoal) {
                Alert.alert('Error', 'No goal selected');
                return;
            }

            // Allocation guardrail: prevent adding more than available balance
            if (walletBalance !== undefined && amountValue > walletBalance) {
                Alert.alert(
                    'Insufficient Funds',
                    `You only have ${currencySymbol}${walletBalance.toFixed(2)} available. Please enter a smaller amount.`
                );
                return;
            }

            await executeTransfer(amountValue);
        };

        const executeTransfer = async (amountValue: number) => {
            setLoading(true);

            const success = await onSavingsAdded(currentGoal!.id, amountValue);

            if (success) {
                // Check if goal is now reached
                const newAmount = currentGoal!.current_amount + amountValue;
                const goalReached = newAmount >= currentGoal!.target_amount;

                if (goalReached) {
                    // Extra celebration haptics!
                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

                    // Update the goal reference with new amount for celebration
                    setCurrentGoal(prev => prev ? { ...prev, current_amount: newAmount } : null);
                    setShowCelebration(true);
                } else {
                    // Normal success haptic
                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    setAmount('');
                    bottomSheetRef.current?.close();
                }
            }

            setLoading(false);
        };

        const handleCloseCelebration = async () => {
            await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowCelebration(false);
            setAmount('');
            bottomSheetRef.current?.close();
        };

        const remaining = currentGoal
            ? Math.max(0, currentGoal.target_amount - currentGoal.current_amount)
            : 0;
        const goalCurrencyCode = (currentGoal?.currency_code || currencyCode) as CurrencyCode;

        return (
            <>
                <BottomSheet
                    ref={bottomSheetRef}
                    index={-1}
                    snapPoints={['60%']}
                    enablePanDownToClose
                    backgroundStyle={styles.bottomSheetBackground}
                    handleIndicatorStyle={styles.handleIndicator}
                    keyboardBehavior="interactive"
                    keyboardBlurBehavior="restore"
                    android_keyboardInputMode="adjustResize"
                >
                    <BottomSheetScrollView contentContainerStyle={styles.content}>
                        {currentGoal && (
                            <>
                                <View style={styles.header}>
                                    <View style={styles.headerLeft}>
                                        <Text style={styles.emoji}>{currentGoal.emoji}</Text>
                                        <Text style={styles.title}>{currentGoal.name}</Text>
                                    </View>
                                    <Pressable onPress={() => { Keyboard.dismiss(); bottomSheetRef.current?.close(); }} style={styles.doneButton}>
                                        <Text style={styles.doneButtonText}>Done</Text>
                                    </Pressable>
                                </View>

                                <View style={styles.progressInfo}>
                                    <Text style={styles.progressText}>
                                        {formatMoney(currentGoal.current_amount, goalCurrencyCode)} of {formatMoney(currentGoal.target_amount, goalCurrencyCode)}
                                    </Text>
                                    <Text style={styles.remainingText}>
                                        {remaining > 0 ? `${formatMoney(remaining, goalCurrencyCode)} remaining` : 'Goal complete! 🎉'}
                                    </Text>
                                </View>

                                {/* Amount Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Amount to Add</Text>
                                    <View style={styles.inputWithPrefix}>
                                        <Text style={styles.prefix}>{currencySymbol}</Text>
                                        <BottomSheetTextInput
                                            style={[styles.input, styles.inputWithPrefixField]}
                                            placeholder={translateUiString("0.00")}
                                            placeholderTextColor="#666666"
                                            value={amount}
                                            onChangeText={setAmount}
                                            keyboardType="decimal-pad"
                                            returnKeyType="done"
                                            onSubmitEditing={() => Keyboard.dismiss()}
                                        />
                                    </View>

                                    {/* The amounts the goal card used to carry as
                                        a four-button rail on every row. They live
                                        here now: one tap fills the field, the
                                        button below commits — so a mis-tap never
                                        moves money on its own. */}
                                    <View style={styles.quickRow}>
                                        {QUICK_ADD_AMOUNTS.map((preset) => {
                                            const selected = amount === String(preset);
                                            return (
                                                <Pressable
                                                    key={preset}
                                                    style={[styles.quickChip, selected && styles.quickChipActive]}
                                                    onPress={() => {
                                                        Haptics.selectionAsync();
                                                        setAmount(String(preset));
                                                    }}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${translateUiString('Add')} ${currencySymbol}${preset}`}
                                                >
                                                    <Text
                                                        style={[styles.quickChipText, selected && styles.quickChipTextActive]}
                                                        translate={false}
                                                    >
                                                        {currencySymbol}{preset}
                                                    </Text>
                                                </Pressable>
                                            );
                                        })}
                                    </View>
                                </View>

                                {/* Submit Button */}
                                <Pressable
                                    ph-label="goal.savings-sheet-confirm"
                                    style={[styles.button, loading && styles.buttonDisabled]}
                                    onPress={handleSubmit}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#000000" />
                                    ) : (
                                        <Text style={styles.buttonText}>Add Savings</Text>
                                    )}
                                </Pressable>

                            </>
                        )}
                    </BottomSheetScrollView>
                </BottomSheet>

                {/* B6 — full Goal Reached celebration (same as the goal detail screen) */}
                <GoalReachedCelebration
                    visible={showCelebration}
                    goalName={currentGoal?.name}
                    onDone={handleCloseCelebration}
                />
            </>
        );
    }
);

AddSavingsBottomSheet.displayName = 'AddSavingsBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    content: {
        padding: 20,
        gap: 20,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    quickRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 10,
    },
    quickChip: {
        flex: 1,
        height: 44,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    quickChipActive: {
        backgroundColor: 'rgba(16,185,129,0.14)',
        borderColor: 'rgba(16,185,129,0.5)',
    },
    quickChipText: {
        fontSize: 14,
        color: '#94A3B8',
        fontFamily: 'Inter_600SemiBold',
    },
    quickChipTextActive: {
        color: '#34D399',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    doneButton: {
        paddingVertical: 8,
        paddingHorizontal: 12,
    },
    doneButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    emoji: {
        fontSize: 32,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    progressInfo: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    progressText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    remainingText: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        marginLeft: 4,
        fontFamily: 'Inter_600SemiBold',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    prefix: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    inputWithPrefixField: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});

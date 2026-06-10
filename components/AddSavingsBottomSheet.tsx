import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { Goal } from '../hooks/useGoals';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { KeyboardDoneBar } from './KeyboardDoneBar';

interface AddSavingsBottomSheetProps {
    onSavingsAdded: (goalId: string, amount: number) => Promise<boolean>;
    currencySymbol?: string;
    currencyCode: string;
    walletBalance?: number;
}

const SAVINGS_INPUT_ACCESSORY_ID = 'savingsBottomSheetInputs';

export interface AddSavingsBottomSheetRef {
    open: (goal: Goal) => void;
    close: () => void;
}

// Goal Reached Celebration Component
function GoalReachedModal({
    visible,
    goalName,
    emoji,
    onClose
}: {
    visible: boolean;
    goalName: string;
    emoji: string;
    onClose: () => void;
}) {
    const scale = useSharedValue(0);
    const rotation = useSharedValue(0);

    useEffect(() => {
        if (visible) {
            // Pop-in animation
            scale.value = withSpring(1, { damping: 10, stiffness: 100 });
            // Wiggle animation on the emoji
            rotation.value = withSequence(
                withTiming(-15, { duration: 100 }),
                withRepeat(withTiming(15, { duration: 200 }), 3, true),
                withTiming(0, { duration: 100 })
            );
        } else {
            scale.value = 0;
        }
    }, [visible, scale, rotation]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { scale: scale.value },
            { rotate: `${rotation.value}deg` },
        ],
    }));

    if (!visible) return null;

    return (
        <Modal
            transparent
            visible={visible}
            animationType="fade"
            onRequestClose={onClose}
        >
            <View style={celebrationStyles.overlay}>
                <Animated.View style={[celebrationStyles.container, animatedStyle]}>
                    <Text style={celebrationStyles.confetti}>🎉</Text>
                    <Text style={celebrationStyles.emoji}>{emoji}</Text>
                    <Text style={celebrationStyles.title}>Goal Reached!</Text>
                    <Text style={celebrationStyles.goal}>{goalName}</Text>
                    <Text style={celebrationStyles.subtitle}>
                        Congratulations! You did it! 🎊
                    </Text>
                    <Pressable style={celebrationStyles.button} onPress={onClose}>
                        <Text style={celebrationStyles.buttonText}>Celebrate!</Text>
                    </Pressable>
                </Animated.View>
            </View>
        </Modal>
    );
}

const celebrationStyles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.85)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    container: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 32,
        alignItems: 'center',
        margin: 24,
        borderWidth: 2,
        borderColor: '#10B981',
    },
    confetti: {
        fontSize: 48,
        position: 'absolute',
        top: -24,
    },
    emoji: {
        fontSize: 64,
        marginBottom: 16,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    goal: {
        fontSize: 20,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: '#999999',
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
        textAlign: 'center',
    },
    button: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 48,
    },
    buttonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});

export const AddSavingsBottomSheet = forwardRef<AddSavingsBottomSheetRef, AddSavingsBottomSheetProps>(
    function AddSavingsBottomSheet({ onSavingsAdded, currencySymbol = '$', currencyCode, walletBalance }, ref) {
        const [amount, setAmount] = useState('');
        const [loading, setLoading] = useState(false);
        const [currentGoal, setCurrentGoal] = useState<Goal | null>(null);
        const [showCelebration, setShowCelebration] = useState(false);
        const bottomSheetRef = useRef<BottomSheet>(null);

        useImperativeHandle(ref, () => ({
            open: (goal: Goal) => {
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
            const amountValue = parseMoneyInput(amount);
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

            // The Interceptor
            Alert.alert(
                "Wait! Is this extra savings?",
                `Is this ${currencySymbol}${amountValue.toFixed(2)} coming out of your Daily Safe to Spend (fun money), or was this already part of your planned budget?`,
                [
                    {
                        text: "It's extra (Reduce Safe to Spend)",
                        onPress: () => executeTransfer(amountValue, true)
                    },
                    {
                        text: "Already planned (Keep Safe to Spend as is)",
                        style: "cancel",
                        onPress: () => executeTransfer(amountValue, false)
                    }
                ]
            );
        };

        const executeTransfer = async (amountValue: number, isExtra: boolean) => {
            setLoading(true);

            // Here we theoretically pass isExtra to onSavingsAdded if the DB/hook supports it.
            // For now we just call it normally as per spec.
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
            } else {
                Alert.alert('Error', 'Failed to add savings');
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
                                        {formatMoney(currentGoal.current_amount, currencyCode as CurrencyCode)} of {formatMoney(currentGoal.target_amount, currencyCode as CurrencyCode)}
                                    </Text>
                                    <Text style={styles.remainingText}>
                                        {remaining > 0 ? `${formatMoney(remaining, currencyCode as CurrencyCode)} remaining` : 'Goal complete! 🎉'}
                                    </Text>
                                </View>

                                {/* Amount Input */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.label}>Amount to Add</Text>
                                    <View style={styles.inputWithPrefix}>
                                        <Text style={styles.prefix}>{currencySymbol}</Text>
                                        <BottomSheetTextInput
                                            style={[styles.input, styles.inputWithPrefixField]}
                                            placeholder="0.00"
                                            placeholderTextColor="#666666"
                                            value={amount}
                                            onChangeText={setAmount}
                                            keyboardType="decimal-pad"
                                            returnKeyType="done"
                                            onSubmitEditing={() => Keyboard.dismiss()}
                                            inputAccessoryViewID={SAVINGS_INPUT_ACCESSORY_ID}
                                        />
                                    </View>
                                </View>

                                {/* Submit Button */}
                                <Pressable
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
                    <KeyboardDoneBar nativeID={SAVINGS_INPUT_ACCESSORY_ID} />
                </BottomSheet>

                {/* Goal Reached Celebration Modal */}
                {currentGoal && (
                    <GoalReachedModal
                        visible={showCelebration}
                        goalName={currentGoal.name}
                        emoji={currentGoal.emoji}
                        onClose={handleCloseCelebration}
                    />
                )}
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

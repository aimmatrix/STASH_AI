import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    Pressable,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { supabase } from '../lib/supabase';

const TXN_INPUT_ACCESSORY_ID = 'transactionBottomSheetInputs';

interface TransactionBottomSheetProps {
    onTransactionAdded: () => void;
    currencySymbol?: string;
}

export const TransactionBottomSheet = forwardRef<BottomSheet, TransactionBottomSheetProps>(
    function TransactionBottomSheet({ onTransactionAdded, currencySymbol = '$' }, ref) {
        const [amount, setAmount] = useState('');
        const [merchant, setMerchant] = useState('');
        const [selectedCategory, setSelectedCategory] = useState('Food');
        const [loading, setLoading] = useState(false);
        const { user } = useAuth();

        const handleSubmit = async () => {
            const amountValue = parseFloat(amount);
            if (isNaN(amountValue) || amountValue <= 0) {
                Alert.alert('Error', 'Please enter a valid amount');
                return;
            }

            if (!merchant.trim()) {
                Alert.alert('Error', 'Please enter a merchant name');
                return;
            }

            if (!user) {
                Alert.alert('Error', 'User not authenticated');
                return;
            }

            setLoading(true);

            try {
                // Fetch balance first and check affordability before inserting
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('manual_wallet_balance, wallet_balance')
                    .eq('id', user.id)
                    .single();

                const currentBalance = Number(profile?.manual_wallet_balance) || Number(profile?.wallet_balance) || 0;

                if (amountValue > currentBalance) {
                    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                    Alert.alert(
                        'Insufficient Funds',
                        `You don't have enough money for this. Your current balance is ${currencySymbol}${currentBalance.toFixed(2)} but this transaction is ${currencySymbol}${amountValue.toFixed(2)}.`
                    );
                    setLoading(false);
                    return;
                }

                const { error } = await supabase.from('transactions').insert({
                    user_id: user.id,
                    amount: -amountValue, // Negative for spending
                    merchant: merchant.trim(),
                    category: selectedCategory,
                    created_at: new Date().toISOString(),
                });

                if (error) {
                    Alert.alert('Error', error.message);
                    setLoading(false);
                    return;
                }

                // Deduct from manual_wallet_balance (and legacy wallet_balance)
                const newBalance = currentBalance - amountValue;
                await supabase
                    .from('profiles')
                    .update({
                        manual_wallet_balance: newBalance,
                        wallet_balance: newBalance,
                    })
                    .eq('id', user.id);

                // Auto-add to subscriptions if category is "Subscriptions"
                if (selectedCategory === 'Subscriptions') {
                    console.log('[TxnSheet] Category is Subscriptions — adding to subscriptions table...');
                    try {
                        const today = new Date();
                        const added = await confirmSubscription(
                            merchant.trim(),
                            amountValue,
                            'Subscriptions',
                            today.getDate(),
                            'monthly'
                        );
                        console.log('[TxnSheet] confirmSubscription result:', added);
                    } catch (subErr) {
                        console.error('[TxnSheet] Failed to auto-add subscription:', subErr);
                    }
                }

                // Success Haptic
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                // Reset form
                setAmount('');
                setMerchant('');
                setSelectedCategory('Food');
                setLoading(false);

                // Notify parent to refresh
                onTransactionAdded();

                // Close bottom sheet
                if (ref && typeof ref !== 'function' && ref.current) {
                    ref.current.close();
                }
            } catch {
                Alert.alert('Error', 'An unexpected error occurred');
                setLoading(false);
            }
        };

        return (
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['80%']}
                enablePanDownToClose
                backgroundStyle={styles.bottomSheetBackground}
                handleIndicatorStyle={styles.handleIndicator}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
            >
                <BottomSheetScrollView style={styles.scrollContent} contentContainerStyle={styles.content}>
                    {/* Header with Done button */}
                    <View style={styles.header}>
                        <Text style={styles.title}>Add Transaction</Text>
                        <Pressable onPress={() => { Keyboard.dismiss(); if (ref && typeof ref !== 'function' && ref.current) ref.current.close(); }} style={styles.doneButton}>
                            <Text style={styles.doneButtonText}>Done</Text>
                        </Pressable>
                    </View>

                    {/* Amount Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Amount</Text>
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
                                inputAccessoryViewID={TXN_INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Merchant Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Merchant</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder="e.g., Tesco"
                            placeholderTextColor="#666666"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            inputAccessoryViewID={TXN_INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Category Selector */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Category</Text>
                        <View style={styles.categoryGrid}>
                            {CATEGORIES.map((cat) => (
                                <Pressable
                                    key={cat.name}
                                    style={[
                                        styles.categoryChip,
                                        selectedCategory === cat.name && styles.categoryChipSelected,
                                    ]}
                                    onPress={() => setSelectedCategory(cat.name)}
                                >
                                    <Text
                                        style={[
                                            styles.categoryChipText,
                                            selectedCategory === cat.name && styles.categoryChipTextSelected,
                                        ]}
                                    >
                                        {cat.emoji} {cat.name}
                                    </Text>
                                </Pressable>
                            ))}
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
                            <Text style={styles.buttonText}>Add Transaction</Text>
                        )}
                    </Pressable>

                </BottomSheetScrollView>
                <KeyboardDoneBar nativeID={TXN_INPUT_ACCESSORY_ID} />
            </BottomSheet>
        );
    }
);

TransactionBottomSheet.displayName = 'TransactionBottomSheet';

const styles = StyleSheet.create({
    bottomSheetBackground: {
        backgroundColor: '#1F2937',
    },
    handleIndicator: {
        backgroundColor: '#666666',
    },
    scrollContent: {
        flex: 1,
    },
    content: {
        padding: 20,
        gap: 24,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    doneButton: {
        paddingHorizontal: 12,
        paddingVertical: 6,
    },
    doneButtonText: {
        fontSize: 16,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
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
    categoryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    categoryChip: {
        backgroundColor: '#111827',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#222222',
    },
    categoryChipSelected: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    categoryChipText: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    categoryChipTextSelected: {
        color: '#000000',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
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

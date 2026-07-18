import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { canCreatePot } from '../lib/subscription';
import { supabase } from '../lib/supabase';
import { getManualWalletBalance, moveMoneyToPot } from '../lib/wallet';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { Analytics } from '../lib/analytics';
import { ProPaywallModal } from './ProPaywallModal';
import { KeyboardDoneBar } from './KeyboardDoneBar';

interface PotBottomSheetProps {
    onPotAdded: () => void;
    currencySymbol?: string;
    initialName?: string;
    initialAmount?: string;
}

const POT_INPUT_ACCESSORY_ID = 'potBottomSheetInputs';

export const PotBottomSheet = forwardRef<BottomSheet, PotBottomSheetProps>(
    function PotBottomSheet({ onPotAdded, currencySymbol = '$', initialName, initialAmount }, ref) {
        const [name, setName] = useState(initialName || '');
        const [amount, setAmount] = useState(initialAmount || '');
        const [loading, setLoading] = useState(false);
        const [paywallVisible, setPaywallVisible] = useState(false);
        const { user } = useAuth();

        useEffect(() => {
            if (initialName) setName(initialName);
            if (initialAmount) setAmount(initialAmount);
        }, [initialName, initialAmount]);

        const handleSubmit = async () => {
            const amountValue = parseMoneyInput(amount);
            if (isNaN(amountValue) || amountValue <= 0) {
                Alert.alert('Error', 'Please enter a valid amount');
                return;
            }

            if (!name.trim()) {
                Alert.alert('Error', 'Please enter a pot name');
                return;
            }

            if (!user) {
                Alert.alert('Error', 'User not authenticated');
                return;
            }

            setLoading(true);

            try {
                // 0. Check if free user is at the pot limit
                const allowed = await canCreatePot(user.id);
                if (!allowed) {
                    setLoading(false);
                    setPaywallVisible(true);
                    return;
                }

                // 1. Check manual_wallet_balance has enough funds
                const currentWallet = await getManualWalletBalance(user.id);

                if (amountValue > currentWallet) {
                    Alert.alert(
                        'Insufficient Funds',
                        'Your wallet is too light for this Pot. Add some funds first!'
                    );
                    setLoading(false);
                    return;
                }

                // 2. Create the pot (with 0 balance — funds transferred in step 3)
                const potName = name.trim();
                const { data: newPot, error } = await supabase.from('pots').insert({
                    user_id: user.id,
                    name: potName,
                    amount_locked: 0,
                    created_at: new Date().toISOString(),
                }).select('id').single();

                if (error || !newPot) {
                    Alert.alert('Error', error?.message || 'Failed to create pot');
                    setLoading(false);
                    return;
                }

                // 3. Move money from manual_wallet_balance → pot (logs as 'Manual Stash')
                const result = await moveMoneyToPot(user.id, amountValue, newPot.id, potName);

                if (!result.success) {
                    Alert.alert('Error', result.error || 'Failed to move funds');
                    // Clean up the empty pot
                    await supabase.from('pots').delete().eq('id', newPot.id);
                    setLoading(false);
                    return;
                }

                Analytics.potCreated();

                // Success Haptic
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

                // Reset form
                setName('');
                setAmount('');
                setLoading(false);

                // Notify parent to refresh
                onPotAdded();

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
            <>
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
                        <Text style={styles.title}>Create New Pot</Text>
                        <Pressable onPress={() => { Keyboard.dismiss(); if (ref && typeof ref !== 'function' && ref.current) ref.current.close(); }} style={styles.doneButton}>
                            <Text style={styles.doneButtonText}>Done</Text>
                        </Pressable>
                    </View>

                    {/* Name Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Pot Name</Text>
                        <BottomSheetTextInput
                            style={styles.input}
                            placeholder={translateUiString("e.g., Rent, Emergency Fund")}
                            placeholderTextColor="#666666"
                            value={name}
                            onChangeText={setName}
                            returnKeyType="done"
                            onSubmitEditing={() => Keyboard.dismiss()}
                            inputAccessoryViewID={POT_INPUT_ACCESSORY_ID}
                        />
                    </View>

                    {/* Amount Input */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Amount to Lock</Text>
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
                                inputAccessoryViewID={POT_INPUT_ACCESSORY_ID}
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
                            <Text style={styles.buttonText}>Create Pot</Text>
                        )}
                    </Pressable>

                </BottomSheetScrollView>
                <KeyboardDoneBar nativeID={POT_INPUT_ACCESSORY_ID} />
            </BottomSheet>

            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
            />
        </>
        );
    }
);

PotBottomSheet.displayName = 'PotBottomSheet';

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

import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, KeyboardAvoidingView, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { KeyboardDoneBar } from './KeyboardDoneBar';

const INPUT_ACCESSORY_ID = 'editWalletInputs';

interface EditWalletModalProps {
    visible: boolean;
    onClose: () => void;
    currentBalance: number;
    currencySymbol: string;
    currencyCode: string;
    onBalanceUpdated: () => void;
}

export function EditWalletModal({
    visible,
    onClose,
    currentBalance,
    currencySymbol,
    currencyCode,
    onBalanceUpdated,
}: EditWalletModalProps) {
    const { user } = useAuth();
    const [newBalance, setNewBalance] = useState('');
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [showToast, setShowToast] = useState(false);
    const toastOpacity = useRef(new Animated.Value(0)).current;

    // Reset form when modal opens
    useEffect(() => {
        if (visible) {
            setNewBalance(currentBalance.toFixed(2));
            setReason('');
            setSaving(false);
        }
    }, [visible, currentBalance]);

    // Toast animation
    useEffect(() => {
        if (showToast) {
            Animated.sequence([
                Animated.timing(toastOpacity, {
                    toValue: 1,
                    duration: 250,
                    useNativeDriver: true,
                }),
                Animated.delay(1800),
                Animated.timing(toastOpacity, {
                    toValue: 0,
                    duration: 400,
                    useNativeDriver: true,
                }),
            ]).start(() => setShowToast(false));
        }
    }, [showToast, toastOpacity]);

    const handleSave = async () => {
        if (!user) return;

        const parsed = parseMoneyInput(newBalance);
        if (isNaN(parsed) || parsed < 0) {
            return;
        }

        const difference = parsed - currentBalance;
        if (difference === 0) {
            onClose();
            return;
        }

        setSaving(true);
        Keyboard.dismiss();

        try {
            // 1. Update manual_wallet_balance (and legacy wallet_balance) in profiles
            const { error: profileError } = await supabase
                .from('profiles')
                .update({
                    manual_wallet_balance: parsed,
                    wallet_balance: parsed, // keep legacy column in sync
                })
                .eq('id', user.id);

            if (profileError) {
                console.error('[EditWallet] Profile update failed:', profileError);
                setSaving(false);
                return;
            }

            // 2. Insert an Adjustment transaction so history explains the shift
            const description = reason.trim()
                ? `Balance Adjustment: ${reason.trim()}`
                : 'Manual Balance Adjustment';

            await supabase.from('transactions').insert({
                user_id: user.id,
                amount: difference, // positive if balance went up, negative if down
                merchant: description,
                category: 'Adjustment',
                is_one_off: false,
                created_at: new Date().toISOString(),
            });

            // 3. Success feedback
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // 4. Show toast, then close
            setShowToast(true);
            onBalanceUpdated();

            // Close after a short delay so user sees the toast
            setTimeout(() => onClose(), 600);
        } catch (err) {
            console.error('[EditWallet] Error:', err);
        } finally {
            setSaving(false);
        }
    };

    const parsed = parseMoneyInput(newBalance);
    const difference = !isNaN(parsed) ? parsed - currentBalance : 0;
    const isValid = !isNaN(parsed) && parsed >= 0;

    return (
        <>
            <Modal
                visible={visible}
                transparent
                animationType="fade"
                onRequestClose={onClose}
            >
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior="padding"
                >
                    <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose} />

                    <View style={styles.card}>
                        {/* Header */}
                        <View style={styles.header}>
                            <Text style={styles.title}>Edit Wallet Balance</Text>
                            <Pressable onPress={onClose} hitSlop={12}>
                                <X color="#666" size={22} />
                            </Pressable>
                        </View>

                        {/* Current Balance */}
                        <View style={styles.currentRow}>
                            <Text style={styles.currentLabel}>Current Balance</Text>
                            <Text style={styles.currentValue}>
                                {formatMoney(currentBalance, currencyCode as CurrencyCode)}
                            </Text>
                        </View>

                        {/* New Balance Input */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>New Balance</Text>
                            <View style={styles.inputRow}>
                                <Text style={styles.prefix}>{currencySymbol}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={newBalance}
                                    onChangeText={setNewBalance}
                                    keyboardType="decimal-pad"
                                    placeholder="0.00"
                                    placeholderTextColor="#444"
                                    selectTextOnFocus
                                    autoFocus
                                    inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                />
                            </View>
                        </View>

                        {/* Difference Preview */}
                        {difference !== 0 && isValid && (
                            <View style={styles.diffRow}>
                                <Text style={[
                                    styles.diffText,
                                    { color: difference > 0 ? '#10B981' : '#EF4444' },
                                ]}>
                                    {difference > 0 ? '+' : ''}{formatMoney(difference, currencyCode as CurrencyCode)}
                                </Text>
                                <Text style={styles.diffLabel}>
                                    {difference > 0 ? 'will be added' : 'will be deducted'}
                                </Text>
                            </View>
                        )}

                        {/* Reason (Optional) */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Reason <Text style={styles.optional}>(optional)</Text></Text>
                            <TextInput
                                style={styles.reasonInput}
                                value={reason}
                                onChangeText={setReason}
                                placeholder="e.g. Found cash, Forgot to log spend"
                                placeholderTextColor="#444"
                                maxLength={60}
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            />
                        </View>

                        {/* Save Button */}
                        <Pressable
                            style={[
                                styles.saveButton,
                                (!isValid || saving || difference === 0) && styles.saveButtonDisabled,
                            ]}
                            onPress={handleSave}
                            disabled={!isValid || saving || difference === 0}
                        >
                            <Text style={styles.saveButtonText}>
                                {saving ? 'Saving...' : 'Update Balance'}
                            </Text>
                        </Pressable>
                    </View>

                    <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
                </KeyboardAvoidingView>
            </Modal>

            {/* Toast Notification */}
            {showToast && (
                <Animated.View style={[styles.toast, { opacity: toastOpacity }]} pointerEvents="none">
                    <Text style={styles.toastText}>Balance Updated</Text>
                </Animated.View>
            )}
        </>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    card: {
        width: '88%',
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 24,
        borderWidth: 1,
        borderColor: '#222222',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    currentRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 14,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    currentLabel: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
    },
    currentValue: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    inputGroup: {
        marginBottom: 16,
    },
    label: {
        fontSize: 13,
        color: '#AAAAAA',
        marginBottom: 8,
        fontFamily: 'Inter_500Medium',
    },
    optional: {
        color: '#555555',
        fontWeight: '400',
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#333333',
    },
    prefix: {
        fontSize: 20,
        fontWeight: '600',
        color: '#10B981',
        paddingLeft: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    input: {
        flex: 1,
        fontSize: 20,
        fontWeight: '600',
        color: '#FFFFFF',
        paddingHorizontal: 12,
        paddingVertical: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    reasonInput: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    diffRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
        paddingLeft: 4,
    },
    diffText: {
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    diffLabel: {
        fontSize: 13,
        color: '#888888',
        fontFamily: 'Inter_400Regular',
    },
    saveButton: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 8,
    },
    saveButtonDisabled: {
        opacity: 0.4,
    },
    saveButtonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    toast: {
        position: 'absolute',
        bottom: 100,
        alignSelf: 'center',
        backgroundColor: '#10B981',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 30,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    toastText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
});

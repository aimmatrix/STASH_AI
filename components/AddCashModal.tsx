import * as Haptics from 'expo-haptics';
import { Check, ChevronDown, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Switch,
    Text,
    TextInput,
    View
} from 'react-native';
import { KeyboardDoneBar } from './KeyboardDoneBar';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface AddCashModalProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol: string;
    onSuccess: () => void;
}

interface Pot {
    id: string;
    name: string;
    target_amount: number;
    amount_locked: number;
    icon: string;
}

export function AddCashModal({ visible, onClose, currencySymbol, onSuccess }: AddCashModalProps) {
    const { user } = useAuth();
    const [amount, setAmount] = useState('');
    const [source, setSource] = useState('');
    const [moveToPot, setMoveToPot] = useState(false);
    const [loading, setLoading] = useState(false);
    const [pots, setPots] = useState<Pot[]>([]);
    const [selectedPot, setSelectedPot] = useState<Pot | null>(null);
    const [potDropdownVisible, setPotDropdownVisible] = useState(false);
    const [, setKeyboardVisible] = useState(false);

    useEffect(() => {
        if (visible) {
            fetchPots();
            setAmount('');
            setSource('');
            setMoveToPot(false);
            setSelectedPot(null);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Keyboard Listeners
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSubscription = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
        const hideSubscription = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    const fetchPots = async () => {
        if (!user) return;
        const { data } = await supabase
            .from('pots')
            .select('*')
            .eq('user_id', user.id);

        if (data) {
            setPots(data);
        }
    };

    const handleSave = async () => {
        if (!user) return;

        const value = parseFloat(amount);
        if (isNaN(value) || value <= 0) {
            alert('Please enter a valid amount');
            return;
        }
        if (!source.trim()) {
            alert('Please enter a source (e.g., Gift, Sold Item)');
            return;
        }
        if (moveToPot && !selectedPot) {
            alert('Please select a pot to move money to');
            return;
        }

        setLoading(true);
        try {
            // 1. Create Transaction
            // If moving to pot, description changes
            const description = moveToPot
                ? `Added to Pot: ${selectedPot?.name} (${source})`
                : source;

            // Important: one-off income is stored as POSITIVE amount in transactions?
            // Existing transactions seem to be negative for spending.
            // Income is usually not in transactions but in 'profiles'. 
            // EXCEPT for this new feature.
            // Let's assume POSITIVE amount implies income/injection.

            const { error: txError } = await supabase
                .from('transactions')
                .insert({
                    user_id: user.id,
                    amount: value, // Positive for income
                    merchant: description,
                    category: 'Income',
                    is_one_off: !moveToPot,
                    created_at: new Date().toISOString()
                });

            if (txError) throw txError;

            // 2. Add to manual_wallet_balance (and legacy wallet_balance)
            const { data: profile } = await supabase
                .from('profiles')
                .select('manual_wallet_balance, wallet_balance')
                .eq('id', user.id)
                .single();

            const currentWallet = Number(profile?.manual_wallet_balance) || Number(profile?.wallet_balance) || 0;

            if (moveToPot && selectedPot) {
                // Moving to pot: add to wallet then immediately move to pot
                // Net effect on wallet: 0 (money goes straight to pot)
                const newPotAmount = (Number(selectedPot.amount_locked) || 0) + value;

                const { error: potError } = await supabase
                    .from('pots')
                    .update({ amount_locked: newPotAmount })
                    .eq('id', selectedPot.id);

                if (potError) throw potError;

                // wallet stays the same (cash came in and went to pot)
            } else {
                // Cash stays in wallet
                const newBalance = currentWallet + value;
                await supabase
                    .from('profiles')
                    .update({
                        manual_wallet_balance: newBalance,
                        wallet_balance: newBalance,
                    })
                    .eq('id', user.id);
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onSuccess();
            onClose();

        } catch (error) {
            console.error('Error adding cash:', error);
            alert('Failed to add cash. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <Text style={styles.title}>Add One-Off Cash</Text>
                    <Pressable onPress={onClose} hitSlop={20}>
                        <X size={24} color="#666" />
                    </Pressable>
                </View>

                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={{ flex: 1 }}
                >
                    <ScrollView
                        contentContainerStyle={styles.content}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.inputWrapper}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.amountInput}
                                value={amount}
                                onChangeText={setAmount}
                                placeholder="0.00"
                                placeholderTextColor="#444"
                                keyboardType="decimal-pad"
                                autoFocus
                                inputAccessoryViewID="addCashDone"
                            />
                        </View>

                        <Text style={styles.label}>Source</Text>
                        <TextInput
                            style={styles.textInput}
                            value={source}
                            onChangeText={setSource}
                            placeholder="e.g. Birthday Gift, Sold Bike"
                            placeholderTextColor="#444"
                            inputAccessoryViewID="addCashDone"
                        />

                        <View style={styles.switchRow}>
                            <Text style={styles.switchLabel}>Move straight to Pot?</Text>
                            <Switch
                                value={moveToPot}
                                onValueChange={setMoveToPot}
                                trackColor={{ false: '#333', true: '#FBBF24' }}
                                thumbColor={moveToPot ? '#fff' : '#f4f3f4'}
                            />
                        </View>

                        {moveToPot && (
                            <View>
                                <Text style={styles.label}>Select Pot</Text>
                                <Pressable
                                    style={styles.dropdown}
                                    onPress={() => setPotDropdownVisible(true)}
                                >
                                    <Text style={selectedPot ? styles.dropdownText : styles.dropdownPlaceholder}>
                                        {selectedPot ? `${selectedPot.icon} ${selectedPot.name}` : 'Select a Pot'}
                                    </Text>
                                    <ChevronDown size={20} color="#666" />
                                </Pressable>
                            </View>
                        )}

                        <Pressable
                            style={[styles.saveBtn, loading && styles.disabledBtn]}
                            onPress={handleSave}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#000" />
                            ) : (
                                <Text style={styles.saveBtnText}>Add Cash</Text>
                            )}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>

                {/* Pot Selection Modal */}
                <Modal
                    visible={potDropdownVisible}
                    transparent
                    animationType="fade"
                    onRequestClose={() => setPotDropdownVisible(false)}
                >
                    <Pressable
                        style={styles.modalOverlay}
                        onPress={() => setPotDropdownVisible(false)}
                    >
                        <View style={styles.modalContent}>
                            <Text style={styles.modalTitle}>Select Pot</Text>
                            <FlatList
                                data={pots}
                                keyExtractor={item => item.id}
                                renderItem={({ item }) => (
                                    <Pressable
                                        style={styles.potOption}
                                        onPress={() => {
                                            setSelectedPot(item);
                                            setPotDropdownVisible(false);
                                        }}
                                    >
                                        <Text style={styles.potOptionText}>{item.icon} {item.name}</Text>
                                        {selectedPot?.id === item.id && <Check size={20} color="#FBBF24" />}
                                    </Pressable>
                                )}
                            />
                        </View>
                    </Pressable>
                </Modal>

                <KeyboardDoneBar nativeID="addCashDone" />
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#1F2937',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: '#fff',
        fontFamily: 'Inter_700Bold',
    },
    content: {
        padding: 20,
        gap: 20,
    },
    label: {
        color: '#888',
        marginBottom: 8,
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#000',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    currencyPrefix: {
        fontSize: 24,
        color: '#FBBF24',
        fontWeight: '600',
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        fontSize: 24,
        color: '#fff',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    textInput: {
        backgroundColor: '#000',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: '#333',
        color: '#fff',
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
    },
    switchRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#1A1A1A',
        padding: 16,
        borderRadius: 12,
        marginTop: 10,
    },
    switchLabel: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '500',
        fontFamily: 'Inter_500Medium',
    },
    dropdown: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#000',
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
        borderColor: '#333',
    },
    dropdownText: {
        color: '#fff',
        fontSize: 16,
    },
    dropdownPlaceholder: {
        color: '#666',
        fontSize: 16,
    },
    saveBtn: {
        backgroundColor: '#FBBF24',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        marginTop: 20,
    },
    disabledBtn: {
        opacity: 0.7,
    },
    saveBtnText: {
        color: '#000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    accessory: {
        backgroundColor: '#1A1A1A',
        padding: 12,
        alignItems: 'flex-end',
        borderTopWidth: 1,
        borderTopColor: '#333',
    },
    accessoryText: {
        color: '#FBBF24',
        fontWeight: '600',
        fontSize: 16,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: '#1A1A1A',
        borderRadius: 16,
        padding: 20,
        maxHeight: '60%',
    },
    modalTitle: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '600',
        marginBottom: 16,
    },
    potOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#333',
    },
    potOptionText: {
        color: '#fff',
        fontSize: 16,
    },
});

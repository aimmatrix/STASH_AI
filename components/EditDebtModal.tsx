import { Check, Flame, Snowflake, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { confirmAction } from '../lib/webConfirm';
import { useCurrency } from '../context/CurrencyContext';
import type { DebtRow } from '../hooks/useDashboardData';

type Strategy = 'avalanche' | 'snowball';

interface EditDebtModalProps {
    visible: boolean;
    debt: DebtRow | null;
    onClose: () => void;
    onSaved: () => void;
    onDeleted: () => void;
}

export function EditDebtModal({ visible, debt, onClose, onSaved, onDeleted }: EditDebtModalProps) {
    const { currencySymbol } = useCurrency();
    const [name, setName] = useState('');
    const [balance, setBalance] = useState('');
    const [rate, setRate] = useState('');
    const [minPayment, setMinPayment] = useState('');
    const [strategy, setStrategy] = useState<Strategy>('avalanche');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (!debt) return;
        setName(debt.name);
        setBalance(String(debt.balance ?? 0));
        setRate(String(debt.interestRate ?? 0));
        setMinPayment(String(debt.minimumPayment ?? 0));
        setStrategy(debt.strategy === 'snowball' ? 'snowball' : 'avalanche');
    }, [debt?.id]);

    const handleSave = async () => {
        if (!debt) return;

        const trimmedName = name.trim();
        if (!trimmedName) {
            Alert.alert('Missing name', 'Give this debt a name.');
            return;
        }
        const balanceValue = parseMoneyInput(balance);
        if (!Number.isFinite(balanceValue) || balanceValue < 0) {
            Alert.alert('Invalid balance', 'Balance must be zero or greater.');
            return;
        }
        const rateValue = parseMoneyInput(rate);
        if (!Number.isFinite(rateValue) || rateValue < 0 || rateValue > 200) {
            Alert.alert('Invalid rate', 'APR must be between 0 and 200.');
            return;
        }
        const minValue = parseMoneyInput(minPayment);
        if (!Number.isFinite(minValue) || minValue < 0) {
            Alert.alert('Invalid minimum payment', 'Minimum payment must be zero or greater.');
            return;
        }

        setSaving(true);
        const { error } = await supabase
            .from('pots')
            .update({
                name: trimmedName,
                amount_locked: balanceValue,
                interest_rate: rateValue,
                minimum_payment: minValue,
                strategy,
            })
            .eq('id', debt.id);
        setSaving(false);

        if (error) {
            Alert.alert('Could not save', error.message);
            return;
        }
        onSaved();
    };

    const handleDelete = () => {
        if (!debt) return;
        confirmAction(
            'Delete this debt?',
            `Remove "${debt.name}" from Stash? This won't change your actual balance with the lender.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setDeleting(true);
                        const { error } = await supabase
                            .from('pots')
                            .delete()
                            .eq('id', debt.id);
                        setDeleting(false);
                        if (error) {
                            Alert.alert('Could not delete', error.message);
                            return;
                        }
                        onDeleted();
                    },
                },
            ],
        );
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle={Platform.OS === 'web' ? undefined : 'fullScreen'}
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <View style={styles.headerRow}>
                    <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close edit screen">
                        <X color="#F9FAFB" size={24} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Edit debt</Text>
                    <View style={{ width: 24 }} />
                </View>

                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardAvoider}
                >
                    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                        <Text style={styles.label}>Name</Text>
                        <TextInput
                            value={name}
                            onChangeText={setName}
                            style={styles.input}
                            placeholder="e.g. Barclaycard"
                            placeholderTextColor="#6B7280"
                        />

                        <Text style={styles.label}>Outstanding balance</Text>
                        <View style={styles.prefixedInput}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                value={balance}
                                onChangeText={setBalance}
                                keyboardType="decimal-pad"
                                style={[styles.input, styles.flexInput]}
                                placeholder="0.00"
                                placeholderTextColor="#6B7280"
                            />
                        </View>

                        <Text style={styles.label}>Annual interest rate</Text>
                        <View style={styles.prefixedInput}>
                            <TextInput
                                value={rate}
                                onChangeText={setRate}
                                keyboardType="decimal-pad"
                                style={[styles.input, styles.flexInput]}
                                placeholder="0.0"
                                placeholderTextColor="#6B7280"
                            />
                            <Text style={[styles.prefix, styles.suffix]}>% APR</Text>
                        </View>

                        <Text style={styles.label}>Minimum monthly payment</Text>
                        <View style={styles.prefixedInput}>
                            <Text style={styles.prefix}>{currencySymbol}</Text>
                            <TextInput
                                value={minPayment}
                                onChangeText={setMinPayment}
                                keyboardType="decimal-pad"
                                style={[styles.input, styles.flexInput]}
                                placeholder="0.00"
                                placeholderTextColor="#6B7280"
                            />
                        </View>

                        <Text style={styles.label}>Payoff strategy</Text>
                        <View style={styles.strategyRow}>
                            {(['avalanche', 'snowball'] as const).map(s => {
                                const active = strategy === s;
                                const Icon = s === 'avalanche' ? Flame : Snowflake;
                                const label = s === 'avalanche' ? 'Avalanche' : 'Snowball';
                                return (
                                    <Pressable
                                        key={s}
                                        onPress={() => setStrategy(s)}
                                        style={[styles.strategyBtn, active && (s === 'avalanche' ? styles.strategyBtnAvalanche : styles.strategyBtnSnowball)]}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                    >
                                        <Icon size={13} color={active ? '#FFFFFF' : '#888888'} />
                                        <Text style={[styles.strategyText, active && styles.strategyTextActive]}>
                                            {label}
                                        </Text>
                                        {active ? <Check size={13} color="#FFFFFF" /> : null}
                                    </Pressable>
                                );
                            })}
                        </View>

                        <Pressable
                            onPress={handleSave}
                            disabled={saving}
                            style={[styles.submit, saving && styles.submitDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel="Save changes"
                        >
                            {saving ? <ActivityIndicator color="#000000" /> : <Text style={styles.submitText}>Save changes</Text>}
                        </Pressable>

                        <Pressable
                            onPress={handleDelete}
                            disabled={deleting}
                            style={[styles.deleteBtn, deleting && styles.submitDisabled]}
                            accessibilityRole="button"
                            accessibilityLabel="Delete debt"
                        >
                            {deleting ? <ActivityIndicator color="#EF4444" /> : (
                                <>
                                    <Trash2 color="#EF4444" size={16} />
                                    <Text style={styles.deleteText}>Delete debt</Text>
                                </>
                            )}
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F1116' },
    keyboardAvoider: { flex: 1 },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    content: { padding: 20, gap: 12, paddingBottom: 48 },
    label: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
        marginTop: 6,
    },
    input: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingHorizontal: 14,
        paddingVertical: 13,
        fontSize: 15,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    prefixedInput: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingHorizontal: 14,
    },
    prefix: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '700',
    },
    suffix: {
        marginLeft: 8,
        color: '#9CA3AF',
        fontWeight: '600',
        fontSize: 13,
    },
    flexInput: {
        flex: 1,
        backgroundColor: 'transparent',
        borderWidth: 0,
        paddingHorizontal: 8,
    },
    strategyRow: {
        flexDirection: 'row',
        gap: 8,
    },
    strategyBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 11,
        paddingHorizontal: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: '#1F2937',
        gap: 6,
    },
    strategyBtnAvalanche: {
        backgroundColor: '#EF4444',
        borderColor: '#EF4444',
    },
    strategyBtnSnowball: {
        backgroundColor: '#3B82F6',
        borderColor: '#3B82F6',
    },
    strategyText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '700',
    },
    strategyTextActive: { color: '#FFFFFF' },
    submit: {
        marginTop: 14,
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
    },
    submitDisabled: { opacity: 0.5 },
    submitText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginTop: 8,
        borderRadius: 14,
        paddingVertical: 14,
        backgroundColor: 'rgba(239, 68, 68, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.4)',
    },
    deleteText: {
        color: '#EF4444',
        fontSize: 14,
        fontWeight: '700',
    },
});

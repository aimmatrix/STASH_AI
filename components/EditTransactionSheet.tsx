// components/EditTransactionSheet.tsx
//
// Edit or delete a logged (even already-verified) transaction from the activity
// feed. Closes the "added an extra zero and couldn't fix it" gap — the review
// queue only covers unverified rows. Both actions keep the wallet correct:
// editing adjusts by the DELTA, deleting reverses the original effect (see
// lib/transactionEdit). Wallet rows only; account-linked balances stay on the
// bank account.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Text } from './Text';
import { DeleteButton } from './ui/ActionButtons';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { translateUiString } from '../lib/i18n/translationStore';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { deleteTransaction, editTransactionAmount, mergeEditedDate } from '../lib/transactionEdit';

export interface EditableTransaction {
    id: string;
    amount: number; // signed (expense negative, income positive)
    description: string;
    category: string | null;
    /** ISO timestamp of the financial event — optional so legacy callers keep compiling. */
    created_at?: string | null;
    /** Keep visible but out of budgets. Optional — absent on pre-migration rows. */
    exclude_from_budget?: boolean | null;
}

function isSameLocalDay(a: Date, b: Date): boolean {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

interface Props {
    visible: boolean;
    transaction: EditableTransaction | null;
    currencySymbol?: string;
    /** ISO code of `currencySymbol`; lets a 3-decimal currency (OMR) parse "1,234" correctly. */
    currencyCode?: string;
    onClose: () => void;
    /** Called after a successful save or delete so the dashboard + feed refetch. */
    onChanged: () => void;
}

export function EditTransactionSheet({ visible, transaction, currencySymbol = '£', currencyCode, onClose, onChanged }: Props) {
    const { user } = useAuth();
    const [amount, setAmount] = useState('');
    const [merchant, setMerchant] = useState('');
    const [category, setCategory] = useState('Other');
    const [txnDate, setTxnDate] = useState<Date | null>(null);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [excluded, setExcluded] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (transaction) {
            setAmount(String(Math.abs(transaction.amount)));
            setMerchant(transaction.description ?? '');
            setCategory(transaction.category ?? 'Other');
            const parsed = transaction.created_at ? new Date(transaction.created_at) : null;
            setTxnDate(parsed && !Number.isNaN(parsed.getTime()) ? parsed : null);
            setShowDatePicker(false);
            setExcluded(transaction.exclude_from_budget === true);
        }
    }, [transaction]);

    const isIncome = (transaction?.amount ?? 0) > 0;

    const handleSave = async () => {
        if (!transaction || !user || busy) return;
        const parsed = parseMoneyInput(amount, currencyCode);
        if (isNaN(parsed) || parsed <= 0) {
            Alert.alert('Enter an amount', 'Please enter a valid amount greater than zero.');
            return;
        }
        // Preserve the original direction — an expense stays an outflow.
        const newSigned = isIncome ? Math.abs(parsed) : -Math.abs(parsed);
        // Only send a date when the user actually moved it to another day.
        const originalDate = transaction.created_at ? new Date(transaction.created_at) : null;
        const dateChanged =
            txnDate && originalDate && !Number.isNaN(originalDate.getTime())
                ? !isSameLocalDay(txnDate, originalDate)
                : false;
        setBusy(true);
        const { error } = await editTransactionAmount({
            userId: user.id,
            id: transaction.id,
            newSignedAmount: newSigned,
            merchant: merchant.trim() || undefined,
            category,
            createdAt: dateChanged && txnDate ? mergeEditedDate(transaction.created_at, txnDate) : undefined,
            excludeFromBudget:
                excluded !== (transaction.exclude_from_budget === true) ? excluded : undefined,
            analytics: { surface: 'activity_sheet' },
        });
        setBusy(false);
        if (error) {
            Alert.alert('Could not save', 'Something went wrong updating this transaction. Please try again.');
            return;
        }
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        onChanged();
        onClose();
    };

    const handleDelete = () => {
        if (!transaction || !user || busy) return;
        Alert.alert(
            'Delete transaction?',
            'This removes it and updates your balance.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        setBusy(true);
                        const { error } = await deleteTransaction({ userId: user.id, id: transaction.id, analytics: { surface: 'activity_sheet' } });
                        setBusy(false);
                        if (error) {
                            Alert.alert('Could not delete', 'Please try again.');
                            return;
                        }
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                        onChanged();
                        onClose();
                    },
                },
            ],
        );
    };

    return (
        <Modal visible={visible && !!transaction} transparent animationType="slide" onRequestClose={onClose}>
            {/* The backdrop is a SELF-CLOSING sibling, never a wrapper around the
                content (the idiom in QuickSubscriptionModal). Wrapping the form in
                Pressables made the whole sheet one accessibility element — VoiceOver
                could not reach any field — and back when the app's Pressable
                still carried unstable_pressDelay, wrapping also swallowed taps
                aimed at the bare RN Switch below. */}
            <View style={styles.root}>
                <Pressable style={() => styles.backdrop} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose} accessibilityLabel="Close edit transaction" />
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav}>
                    <View style={styles.sheet}>
                        <ScrollView
                            contentContainerStyle={styles.sheetContent}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                        >
                        <View style={styles.header}>
                            <Text style={styles.title}>Edit transaction</Text>
                            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
                                <X size={22} color="#9CA3AF" />
                            </Pressable>
                        </View>

                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.amountRow}>
                            <Text style={styles.currency}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.amountInput}
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                                placeholderTextColor="#4B5563"
                                accessibilityLabel="Transaction amount"
                            />
                        </View>

                        <Text style={styles.label}>Merchant</Text>
                        <TextInput
                            style={styles.input}
                            value={merchant}
                            onChangeText={setMerchant}
                            placeholder="e.g. Tesco"
                            placeholderTextColor="#4B5563"
                            accessibilityLabel="Merchant name"
                        />

                        {txnDate && (
                            <>
                                <Text style={styles.label}>Date</Text>
                                {Platform.OS === 'ios' ? (
                                    // Compact = a small pill opening a popover calendar,
                                    // so the sheet never outgrows small screens the way
                                    // an inline 216pt spinner does.
                                    <View style={styles.datePickerRow}>
                                        <DateTimePicker
                                            value={txnDate}
                                            mode="date"
                                            display="compact"
                                            // Card payments clear late — dates only move backwards.
                                            maximumDate={new Date()}
                                            themeVariant="dark"
                                            onChange={(_e: unknown, date?: Date) => {
                                                if (date) setTxnDate(date);
                                            }}
                                        />
                                    </View>
                                ) : (
                                    <>
                                        <Pressable
                                            style={styles.input}
                                            onPress={() => setShowDatePicker(true)}
                                            accessibilityRole="button"
                                            accessibilityLabel="Transaction date"
                                        >
                                            <Text style={styles.dateText}>
                                                {txnDate.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                                            </Text>
                                        </Pressable>
                                        {showDatePicker && (
                                            <DateTimePicker
                                                value={txnDate}
                                                mode="date"
                                                display="default"
                                                maximumDate={new Date()}
                                                onChange={(_e: unknown, date?: Date) => {
                                                    setShowDatePicker(false);
                                                    if (date) setTxnDate(date);
                                                }}
                                            />
                                        )}
                                    </>
                                )}
                                <Text style={styles.dateHint}>
                                    Card payments often clear a day or two after you tap — set this to the day you actually paid.
                                </Text>
                            </>
                        )}

                        <Text style={styles.label}>Category</Text>
                        <View style={styles.chips}>
                            {CATEGORIES.map((cat) => {
                                const active = category === cat.name;
                                return (
                                    <Pressable
                                        key={cat.name}
                                        onPress={() => setCategory(cat.name)}
                                        style={[styles.chip, active && { backgroundColor: cat.color + '33', borderColor: cat.color }]}
                                        accessibilityRole="button"
                                        accessibilityLabel={cat.name}
                                        accessibilityState={{ selected: active }}
                                    >
                                        <Text style={styles.chipText}>{cat.emoji} {cat.name}</Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <View style={styles.excludeRow}>
                            <View style={styles.excludeTextWrap}>
                                <Text style={styles.excludeTitle}>Keep out of budgets</Text>
                                <Text style={styles.excludeHint}>
                                    Stays visible in your activity — just not counted.
                                </Text>
                            </View>
                            <Switch
                                value={excluded}
                                onValueChange={setExcluded}
                                trackColor={{ false: '#1F2937', true: '#10B981' }}
                                thumbColor="#F9FAFB"
                                // RN Switch is a raw native prop — not the auto-
                                // translating Pressable — so wrap explicitly.
                                accessibilityLabel={translateUiString('Keep out of budgets')}
                            />
                        </View>

                        <Pressable
                            style={[styles.saveBtn, busy && styles.btnDisabled]}
                            onPress={handleSave}
                            disabled={busy}
                            accessibilityRole="button"
                            accessibilityLabel="Save changes"
                        >
                            {busy ? <ActivityIndicator color="#0B1220" /> : <Text style={styles.saveText}>Save changes</Text>}
                        </Pressable>

                        <DeleteButton
                            style={styles.deleteBtn}
                            onPress={handleDelete}
                            disabled={busy}
                            label="Delete transaction"
                        />
                        </ScrollView>
                    </View>
                </KeyboardAvoidingView>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    kav: {
        width: '100%',
    },
    sheet: {
        backgroundColor: '#0B1220',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: '#1F2937',
        // Scrolls instead of growing past the top on small screens.
        maxHeight: '90%',
    },
    sheetContent: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 36,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 18,
    },
    title: {
        color: '#F9FAFB',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
    },
    label: {
        color: '#9CA3AF',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        marginTop: 14,
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        paddingHorizontal: 14,
    },
    currency: {
        color: '#10B981',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        color: '#F9FAFB',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        paddingVertical: 14,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        paddingHorizontal: 14,
        paddingVertical: 14,
        color: '#F9FAFB',
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
    },
    dateText: {
        color: '#F9FAFB',
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    datePickerRow: {
        alignItems: 'flex-start',
    },
    dateHint: {
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 6,
        lineHeight: 17,
    },
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#1F2937',
        backgroundColor: '#111827',
    },
    chipText: {
        color: '#F9FAFB',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    excludeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 18,
    },
    excludeTextWrap: {
        flex: 1,
    },
    excludeTitle: {
        color: '#F9FAFB',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },
    excludeHint: {
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    saveBtn: {
        marginTop: 24,
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnDisabled: {
        opacity: 0.6,
    },
    saveText: {
        color: '#0B1220',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    deleteBtn: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
    },
    deleteText: {
        color: '#EF4444',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
});

import * as Haptics from 'expo-haptics';
import { WifiOff, X, Zap } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    InputAccessoryView,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { CATEGORIES } from '../constants/Categories';
import { useAuth } from '../context/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useNetwork } from '../context/NetworkContext';
import { supabase } from '../lib/supabase';
import { cancelDailyCheckInReminder } from '../lib/notificationService';
import { enqueue, OfflineTransaction } from '../lib/offlineQueue';
import { evaluateTransactionForSolon } from '../lib/solonTrigger';
import { invalidate, buildKey } from '../lib/cache/persistentCache';
import { Analytics, markActivatedOnce } from '../lib/analytics';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

const INPUT_ACCESSORY_ID = 'quickExpenseInputs';

interface QuickExpenseModalProps {
    visible: boolean;
    onClose: () => void;
}

export function QuickExpenseModal({ visible, onClose }: QuickExpenseModalProps) {
    const { user } = useAuth();
    const { currencySymbol } = useCurrency();
    const { isOnline, refreshPendingCount } = useNetwork();

    const [merchant, setMerchant] = useState('');
    const [amount, setAmount] = useState('');
    const [category, setCategory] = useState('Food');
    const [loading, setLoading] = useState(false);

    const merchantRef = useRef<TextInput>(null);

    // Reset form and focus merchant input whenever modal opens
    useEffect(() => {
        if (visible) {
            setMerchant('');
            setAmount('');
            setCategory('Food');
            setLoading(false);
            // Give the modal animation time to finish before focusing
            setTimeout(() => merchantRef.current?.focus(), 350);
        }
    }, [visible]);

    const handleClose = () => {
        Keyboard.dismiss();
        onClose();
    };

    const handleSave = async () => {
        const amountValue = parseFloat(amount);
        if (isNaN(amountValue) || amountValue <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            return;
        }
        if (!merchant.trim()) {
            Alert.alert('Missing Name', 'Please enter a name for this expense.');
            return;
        }
        if (!user) return;

        Keyboard.dismiss();

        // ── Offline path: queue locally (keeps current await-then-close flow) ──
        if (!isOnline) {
            setLoading(true);
            try {
                const offlineTxn: OfflineTransaction = {
                    localId: uuidv4(),
                    user_id: user.id,
                    amount: -Math.abs(amountValue),
                    merchant: merchant.trim(),
                    category,
                    type: 'expense',
                    created_at: new Date().toISOString(),
                    queued_at: new Date().toISOString(),
                };
                await enqueue(offlineTxn);
                await refreshPendingCount();
                await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Analytics.transactionLogged({ category, amount: amountValue, currency: currencySymbol });
                markActivatedOnce('transaction_logged').catch(() => {});
                handleClose();
            } catch {
                Alert.alert('Error', 'Something went wrong. Please try again.');
            } finally {
                setLoading(false);
            }
            return;
        }

        // ── Online path: optimistic — close modal instantly, run insert in
        // background, invalidate caches so the next focus refetches with
        // the new expense included. Failure → alert + restore caches.
        const expenseSnapshot = { merchant: merchant.trim(), amount, category };
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        handleClose();

        const expensePrefix = buildKey(user.id, 'cashflow');
        const spendingPrefix = buildKey(user.id, 'spending');
        // Invalidate eagerly so any visible screen that re-mounts refetches.
        void invalidate(expensePrefix);
        void invalidate(spendingPrefix);

        try {
            const { data: inserted, error } = await supabase.from('transactions').insert({
                user_id: user.id,
                amount: -Math.abs(amountValue),
                merchant: expenseSnapshot.merchant,
                category: expenseSnapshot.category,
                created_at: new Date().toISOString(),
            }).select('id').single();

            if (error || !inserted) {
                Alert.alert(
                    "Couldn't save expense",
                    `${expenseSnapshot.merchant} (${currencySymbol}${expenseSnapshot.amount}) failed to save. Tap Quick Expense to retry.`,
                );
                return;
            }

            Analytics.transactionLogged({ category: expenseSnapshot.category, amount: amountValue, currency: currencySymbol });
            markActivatedOnce('transaction_logged').catch(() => {});

            // Solon evaluation is a side effect — fire-and-forget either way.
            evaluateTransactionForSolon(inserted.id).catch((e) => {
                if (__DEV__) console.warn('[solon] post-quick-expense eval failed', e);
            });
            cancelDailyCheckInReminder().catch(() => {});
        } catch {
            Alert.alert(
                "Couldn't save expense",
                `${expenseSnapshot.merchant} (${currencySymbol}${expenseSnapshot.amount}) failed to save. Tap Quick Expense to retry.`,
            );
        }
    };

    const doneBar = Platform.OS === 'ios' ? (
        <InputAccessoryView nativeID={INPUT_ACCESSORY_ID}>
            <View style={styles.doneBar}>
                <Pressable onPress={() => Keyboard.dismiss()} style={styles.doneBarBtn}>
                    <Text style={styles.doneBarText}>Done</Text>
                </Pressable>
            </View>
        </InputAccessoryView>
    ) : null;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent
            statusBarTranslucent
            onRequestClose={handleClose}
        >
            <Pressable style={styles.backdrop} onPress={handleClose} />

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.sheet}
            >
                <View style={styles.handle} />

                <ScrollView
                    contentContainerStyle={styles.content}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Header */}
                    <View style={styles.header}>
                        <View style={styles.headerLeft}>
                            <Zap color="#10B981" size={18} fill="#10B981" />
                            <Text style={styles.title}>Quick Expense</Text>
                        </View>
                        <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8}>
                            <X color="#9CA3AF" size={20} />
                        </Pressable>
                    </View>

                    {/* Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Name</Text>
                        <TextInput
                            ref={merchantRef}
                            style={styles.input}
                            placeholder="e.g. Coffee, Lunch, Gym…"
                            placeholderTextColor="#555555"
                            value={merchant}
                            onChangeText={setMerchant}
                            returnKeyType="next"
                            inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            maxLength={60}
                        />
                    </View>

                    {/* Amount */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Amount</Text>
                        <View style={styles.amountRow}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={[styles.input, styles.amountInput]}
                                placeholder="0.00"
                                placeholderTextColor="#555555"
                                value={amount}
                                onChangeText={setAmount}
                                keyboardType="decimal-pad"
                                returnKeyType="done"
                                onSubmitEditing={handleSave}
                                inputAccessoryViewID={INPUT_ACCESSORY_ID}
                            />
                        </View>
                    </View>

                    {/* Category chips */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>Category</Text>
                        <View style={styles.chipsWrap}>
                            {CATEGORIES.map((cat) => {
                                const active = category === cat.name;
                                return (
                                    <Pressable
                                        key={cat.name}
                                        style={[
                                            styles.chip,
                                            active && { backgroundColor: cat.color + '22', borderColor: cat.color },
                                        ]}
                                        onPress={() => setCategory(cat.name)}
                                    >
                                        <Text style={styles.chipEmoji}>{cat.emoji}</Text>
                                        <Text style={[styles.chipText, active && { color: cat.color }]}>
                                            {cat.name}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    {/* Offline notice */}
                    {!isOnline && (
                        <View style={styles.offlineNotice}>
                            <WifiOff color="#F59E0B" size={14} />
                            <Text style={styles.offlineNoticeText}>
                                You're offline — expense will sync when you reconnect
                            </Text>
                        </View>
                    )}

                    {/* Save button */}
                    <Pressable
                        style={[styles.saveBtn, loading && styles.saveBtnDisabled]}
                        onPress={handleSave}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.saveBtnText}>
                                {isOnline ? 'Save Expense' : 'Save Offline'}
                            </Text>
                        )}
                    </Pressable>
                </ScrollView>
            </KeyboardAvoidingView>

            {doneBar}
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
    },
    sheet: {
        backgroundColor: '#1F2937',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        maxHeight: '85%',
    },
    handle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: '#666666',
        alignSelf: 'center',
        marginTop: 10,
        marginBottom: 4,
    },
    content: {
        padding: 24,
        gap: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: {
        padding: 4,
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginLeft: 4,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    currencyPrefix: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        paddingLeft: 16,
    },
    amountInput: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
    },
    chipEmoji: {
        fontSize: 14,
    },
    chipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
    },
    saveBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 4,
    },
    saveBtnDisabled: {
        opacity: 0.5,
    },
    saveBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    offlineNotice: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: '#F59E0B15',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#F59E0B33',
    },
    offlineNoticeText: {
        flex: 1,
        fontSize: 13,
        color: '#F59E0B',
        fontFamily: 'Inter_400Regular',
    },
    doneBar: {
        backgroundColor: '#1C1C1E',
        borderTopWidth: 1,
        borderTopColor: '#333333',
        paddingHorizontal: 16,
        paddingVertical: 8,
        alignItems: 'flex-end',
    },
    doneBarBtn: {
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    doneBarText: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
});

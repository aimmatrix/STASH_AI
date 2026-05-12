import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { Check, Wallet, X } from 'lucide-react-native';
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import type { CurrencyCode } from '../constants/Currencies';
import { formatMoney } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { payDebt } from '../lib/debtPayments';
import { supabase } from '../lib/supabase';
import { KeyboardDoneBar } from './KeyboardDoneBar';

const INPUT_ACCESSORY_ID = 'debtPaymentSheetInput';

interface DebtPaymentSheetProps {
    debt: {
        potId: string;
        name: string;
        balance: number;
        minimumPayment: number;
    } | null;
    currencyCode: CurrencyCode;
    onClose: () => void;
    onPaid: () => void;
}

interface AccountOption {
    id: string;
    label: string;
    sub: string;
}

export const DebtPaymentSheet = forwardRef<BottomSheet, DebtPaymentSheetProps>(
    function DebtPaymentSheet({ debt, currencyCode, onClose, onPaid }, ref) {
        const { user } = useAuth();
        const [amount, setAmount] = useState('');
        const [source, setSource] = useState<string | 'wallet'>('wallet');
        const [accounts, setAccounts] = useState<AccountOption[]>([]);
        const [submitting, setSubmitting] = useState(false);

        const balanceLabel = formatMoney(debt?.balance ?? 0, currencyCode);
        const minPaymentLabel = formatMoney(debt?.minimumPayment ?? 0, currencyCode);

        useEffect(() => {
            if (!debt) return;
            setAmount(
                debt.minimumPayment > 0
                    ? String(Math.min(debt.minimumPayment, debt.balance))
                    : '',
            );
            setSource('wallet');
        }, [debt?.potId]);

        useEffect(() => {
            if (!user?.id) return;
            let cancelled = false;
            supabase
                .from('bank_accounts')
                .select('id, account_name, account_type, currency, is_manual')
                .eq('user_id', user.id)
                .eq('is_hidden', false)
                .in('account_type', ['TRANSACTION', 'SAVINGS'])
                .order('is_manual', { ascending: true })
                .order('account_name', { ascending: true })
                .then(({ data }) => {
                    if (cancelled) return;
                    const list = (data ?? []).map(a => ({
                        id: a.id,
                        label: a.account_name ?? 'Bank account',
                        sub: a.account_type === 'SAVINGS' ? 'Savings' : 'Current',
                    }));
                    setAccounts(list);
                });
            return () => {
                cancelled = true;
            };
        }, [user?.id]);

        const handleSheetChange = useCallback(
            (index: number) => {
                if (index === -1) onClose();
            },
            [onClose],
        );

        const canSubmit = useMemo(() => {
            const n = parseFloat(amount);
            return (
                !submitting && Number.isFinite(n) && n > 0 && !!debt && (debt.balance ?? 0) > 0
            );
        }, [amount, submitting, debt]);

        const handleSubmit = useCallback(async () => {
            if (!user?.id || !debt) return;
            const n = parseFloat(amount);
            if (!Number.isFinite(n) || n <= 0) return;

            setSubmitting(true);
            const result = await payDebt({
                userId: user.id,
                potId: debt.potId,
                potName: debt.name,
                amount: n,
                sourceAccountId: source === 'wallet' ? null : source,
            });
            setSubmitting(false);

            if (!result.success) {
                Alert.alert('Payment failed', result.error ?? 'Please try again.');
                return;
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            onPaid();
            if (ref && typeof ref !== 'function' && ref.current) {
                ref.current.close();
            }
        }, [user?.id, debt, amount, source, onPaid, ref]);

        return (
            <BottomSheet
                ref={ref}
                index={-1}
                snapPoints={['100%']}
                topInset={0}
                enablePanDownToClose
                onChange={handleSheetChange}
                backgroundStyle={styles.sheetBg}
                handleIndicatorStyle={styles.handle}
                keyboardBehavior="interactive"
                keyboardBlurBehavior="restore"
            >
                <View style={styles.headerRow}>
                    <Pressable
                        onPress={() => {
                            if (ref && typeof ref !== 'function' && ref.current) ref.current.close();
                        }}
                        hitSlop={12}
                        style={styles.closeBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Close payment sheet"
                    >
                        <X color="#9CA3AF" size={22} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Log payment</Text>
                    <View style={{ width: 22 }} />
                </View>
                <BottomSheetScrollView contentContainerStyle={styles.content}>
                    {debt ? (
                        <>
                            <Text style={styles.title}>Pay {debt.name}</Text>
                            <Text style={styles.subtitle}>
                                Owed {balanceLabel}
                                {debt.minimumPayment > 0 ? `  ·  Min ${minPaymentLabel}` : ''}
                            </Text>

                            <Text style={styles.label}>Amount</Text>
                            <View style={styles.amountRow}>
                                <Text style={styles.amountPrefix}>£</Text>
                                <BottomSheetTextInput
                                    value={amount}
                                    onChangeText={setAmount}
                                    keyboardType="decimal-pad"
                                    style={styles.amountInput}
                                    placeholder="0.00"
                                    placeholderTextColor="#666666"
                                    inputAccessoryViewID={INPUT_ACCESSORY_ID}
                                />
                            </View>
                            <View style={styles.quickRow}>
                                {debt.minimumPayment > 0 ? (
                                    <Pressable
                                        onPress={() => setAmount(String(debt.minimumPayment))}
                                        style={styles.quickChip}
                                    >
                                        <Text style={styles.quickChipText}>Min</Text>
                                    </Pressable>
                                ) : null}
                                <Pressable
                                    onPress={() => setAmount(String(debt.balance))}
                                    style={styles.quickChip}
                                >
                                    <Text style={styles.quickChipText}>Pay it off</Text>
                                </Pressable>
                            </View>

                            <Text style={styles.label}>Pay from</Text>
                            <View style={styles.sourceList}>
                                <SourceRow
                                    label="Wallet"
                                    sub="Manual balance"
                                    icon={<Wallet color="#10B981" size={18} />}
                                    active={source === 'wallet'}
                                    onPress={() => setSource('wallet')}
                                />
                                {accounts.map(a => (
                                    <SourceRow
                                        key={a.id}
                                        label={a.label}
                                        sub={a.sub}
                                        active={source === a.id}
                                        onPress={() => setSource(a.id)}
                                    />
                                ))}
                            </View>

                            <Pressable
                                onPress={handleSubmit}
                                disabled={!canSubmit}
                                style={[styles.submit, !canSubmit && styles.submitDisabled]}
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#000000" />
                                ) : (
                                    <Text style={styles.submitText}>Log payment</Text>
                                )}
                            </Pressable>
                        </>
                    ) : (
                        <ActivityIndicator color="#10B981" />
                    )}
                </BottomSheetScrollView>
                <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />
            </BottomSheet>
        );
    },
);

DebtPaymentSheet.displayName = 'DebtPaymentSheet';

interface SourceRowProps {
    label: string;
    sub: string;
    icon?: React.ReactNode;
    active: boolean;
    onPress: () => void;
}

function SourceRow({ label, sub, icon, active, onPress }: SourceRowProps) {
    return (
        <Pressable
            onPress={onPress}
            style={[styles.sourceRow, active && styles.sourceRowActive]}
            accessibilityRole="button"
            accessibilityLabel={`Pay from ${label}`}
            accessibilityState={{ selected: active }}
        >
            <View style={styles.sourceIconWrap}>
                {icon ?? (
                    <View
                        style={[
                            styles.sourceDot,
                            { backgroundColor: active ? '#10B981' : '#374151' },
                        ]}
                    />
                )}
            </View>
            <View style={{ flex: 1 }}>
                <Text style={styles.sourceLabel}>{label}</Text>
                <Text style={styles.sourceSub}>{sub}</Text>
            </View>
            {active ? <Check color="#10B981" size={18} /> : null}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    sheetBg: { backgroundColor: '#1F2937' },
    handle: { backgroundColor: '#666666' },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#374151',
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: {
        width: 22,
        height: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: { padding: 20, gap: 14, paddingBottom: 40 },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        color: '#9CA3AF',
        fontSize: 13,
        marginTop: -6,
    },
    label: {
        color: '#FFFFFF',
        fontSize: 13,
        fontWeight: '700',
        marginTop: 6,
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingHorizontal: 14,
    },
    amountPrefix: {
        color: '#10B981',
        fontSize: 18,
        fontWeight: '700',
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '700',
        paddingVertical: 14,
    },
    quickRow: { flexDirection: 'row', gap: 8 },
    quickChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: '#111827',
    },
    quickChipText: {
        color: '#9CA3AF',
        fontSize: 12,
        fontWeight: '700',
    },
    sourceList: { gap: 8 },
    sourceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: '#111827',
    },
    sourceRowActive: {
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
    },
    sourceIconWrap: {
        width: 28,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sourceDot: { width: 10, height: 10, borderRadius: 5 },
    sourceLabel: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
    },
    sourceSub: {
        color: '#9CA3AF',
        fontSize: 12,
    },
    submit: {
        marginTop: 14,
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
    },
    submitDisabled: { opacity: 0.45 },
    submitText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '800',
    },
});

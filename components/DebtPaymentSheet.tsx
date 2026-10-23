import * as Haptics from 'expo-haptics';
import { Check, Wallet, X } from 'lucide-react-native';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { CurrencyCode } from '../constants/Currencies';
import { formatMoney, SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { useAuth } from '../context/AuthContext';
import { useAccess } from '../context/accessValue';
import { payDebt } from '../lib/debtPayments';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { supabase } from '../lib/supabase';
import { invalidate, buildKey } from '../lib/cache/persistentCache';
import { getWalletDisplayName, useWalletDisplayName } from '../lib/walletName';

interface DebtPaymentSheetProps {
    debt: {
        potId: string;
        name: string;
        balance: number;
        minimumPayment: number;
    } | null;
    currencyCode: CurrencyCode;
    onClose: () => void;
    onPaid: (paidOff?: boolean, debtName?: string) => void;
}

export interface DebtPaymentSheetRef {
    expand: () => void;
    close: () => void;
}

interface AccountOption {
    id: string;
    label: string;
    sub: string;
}

export const DebtPaymentSheet = forwardRef<DebtPaymentSheetRef, DebtPaymentSheetProps>(
    function DebtPaymentSheet({ debt, currencyCode, onClose, onPaid }, ref) {
        const { user } = useAuth();
        const access = useAccess();
        // Custom name for the manual balance ("Wallet" until the user names it).
        const walletLabel = getWalletDisplayName(useWalletDisplayName(user?.id));
        const [visible, setVisible] = useState(false);
        const [amount, setAmount] = useState('');
        const [source, setSource] = useState<string | 'wallet'>('wallet');
        const [accounts, setAccounts] = useState<AccountOption[]>([]);
        const [submitting, setSubmitting] = useState(false);

        useImperativeHandle(
            ref,
            () => ({
                expand: () => setVisible(true),
                close: () => setVisible(false),
            }),
            [],
        );

        // The input prefix has to match the currency the labels above it are
        // formatted in, so take it from the same prop rather than the context.
        const symbol = SUPPORTED_CURRENCIES[currencyCode]?.symbol ?? currencyCode;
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
            // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the id on purpose: a parent re-render hands us a new object for the same debt and must not wipe what the user typed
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
                    setAccounts(
                        (data ?? []).map(a => ({
                            id: a.id,
                            label: a.account_name ?? 'Bank account',
                            sub: a.account_type === 'SAVINGS' ? 'Savings' : 'Current',
                        })),
                    );
                });
            return () => {
                cancelled = true;
            };
        }, [user?.id]);

        const dismiss = useCallback(() => {
            Keyboard.dismiss();
            setVisible(false);
            onClose();
        }, [onClose]);

        const canSubmit = useMemo(() => {
            const n = parseMoneyInput(amount, currencyCode);
            return (
                !submitting && Number.isFinite(n) && n > 0 && !!debt && (debt.balance ?? 0) > 0
            );
        }, [amount, submitting, debt, currencyCode]);

        const handleSubmit = useCallback(async () => {
            if (!user?.id || !debt || submitting) return;
            const n = parseMoneyInput(amount, currencyCode);
            if (!Number.isFinite(n) || n <= 0) return;

            // Money-moving action: await payDebt before closing the sheet or
            // firing the paid celebration. Keep the sheet open + submit button
            // disabled/loading while in flight so the user can't double-submit,
            // and only close + celebrate once the payment is confirmed.
            const projectedRemaining = (debt.balance ?? 0) - n;
            const projectedPaidOff = projectedRemaining <= 0;
            const debtName = debt.name;
            const snapshot = { userId: user.id, potId: debt.potId, potName: debt.name, amount: n, source };

            // Seven-day access pilot: a payment adds a ledger row. Close this
            // full-screen sheet first so the access screen is not opened under it.
            if (access.capabilities.coreWrite !== 'allow') {
                dismiss();
                setTimeout(() => access.requireAccess('coreWrite', 'debt_payment'), 450);
                return;
            }

            setSubmitting(true);
            const result = await payDebt({
                userId: snapshot.userId,
                potId: snapshot.potId,
                potName: snapshot.potName,
                amount: snapshot.amount,
                sourceAccountId: snapshot.source === 'wallet' ? null : snapshot.source,
            });
            setSubmitting(false);

            if (!result.success) {
                Alert.alert(
                    'Payment failed',
                    `Could not log a ${formatMoney(snapshot.amount, currencyCode)} payment to ${debtName}. ${result.error ?? 'Please try again.'}`,
                );
                return;
            }

            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            void invalidate(buildKey(snapshot.userId, 'cashflow'));
            void invalidate(buildKey(snapshot.userId, 'debts'));
            setVisible(false);
            onPaid(result.paidOff ?? projectedPaidOff, debtName);
        }, [user?.id, debt, amount, source, onPaid, currencyCode, submitting, access, dismiss]);

        return (
            <Modal
                visible={visible}
                animationType="slide"
                presentationStyle={Platform.OS === 'web' ? undefined : 'fullScreen'}
                onRequestClose={dismiss}
                statusBarTranslucent
            >
                <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                    <View style={styles.headerRow}>
                        <Pressable onPress={dismiss} hitSlop={12} style={styles.closeBtn} accessibilityLabel="Close payment screen" accessibilityRole="button">
                            <X color="#F9FAFB" size={24} />
                        </Pressable>
                        <Text style={styles.headerTitle}>Log payment</Text>
                        <View style={{ width: 24 }} />
                    </View>

                    <KeyboardAvoidingView
                        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                        style={styles.keyboardAvoider}
                    >
                        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                            {debt ? (
                                <>
                                    <Text style={styles.title}>Pay {debt.name}</Text>
                                    <Text style={styles.subtitle}>
                                        Owed {balanceLabel}
                                        {debt.minimumPayment > 0 ? `  ·  Min ${minPaymentLabel}` : ''}
                                    </Text>

                                    <Text style={styles.label}>Amount</Text>
                                    <View style={styles.amountRow}>
                                        <Text style={styles.amountPrefix}>{symbol}</Text>
                                        <TextInput
                                            value={amount}
                                            onChangeText={setAmount}
                                            keyboardType="decimal-pad"
                                            style={styles.amountInput}
                                            placeholder="0.00"
                                            placeholderTextColor="#666666"
                                        />
                                    </View>
                                    <View style={styles.quickRow}>
                                        {debt.minimumPayment > 0 ? (
                                            <Pressable onPress={() => setAmount(String(debt.minimumPayment))} style={styles.quickChip}>
                                                <Text style={styles.quickChipText}>Min</Text>
                                            </Pressable>
                                        ) : null}
                                        <Pressable onPress={() => setAmount(String(debt.balance))} style={styles.quickChip}>
                                            <Text style={styles.quickChipText}>Pay it off</Text>
                                        </Pressable>
                                    </View>

                                    <Text style={styles.label}>Pay from</Text>
                                    <View style={styles.sourceList}>
                                        <SourceRow
                                            label={walletLabel}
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
                        </ScrollView>
                    </KeyboardAvoidingView>
                </SafeAreaView>
            </Modal>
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
    closeBtn: {
        width: 24,
        height: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: { padding: 20, gap: 14, paddingBottom: 60 },
    title: {
        fontSize: 24,
        fontWeight: '800',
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
        marginTop: 8,
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingHorizontal: 14,
    },
    amountPrefix: {
        color: '#10B981',
        fontSize: 22,
        fontWeight: '700',
        marginRight: 8,
    },
    amountInput: {
        flex: 1,
        color: '#FFFFFF',
        fontSize: 28,
        fontWeight: '700',
        paddingVertical: 16,
    },
    quickRow: { flexDirection: 'row', gap: 8 },
    quickChip: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: '#1F2937',
    },
    quickChipText: {
        color: '#D1D5DB',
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
        backgroundColor: '#1F2937',
    },
    sourceRowActive: {
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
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
        marginTop: 18,
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 17,
        alignItems: 'center',
    },
    submitDisabled: { opacity: 0.45 },
    submitText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '800',
    },
});

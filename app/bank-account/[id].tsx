import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MoreVertical, Receipt } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BankCardArt } from '../../components/BankCardArt';
import { CardColorPicker } from '../../components/CardColorPicker';
import { currencyMinorUnitFactor, type CurrencyCode } from '../../constants/Currencies';
import { formatBalance, humanizeAccountType } from '../../lib/banking/trueLayer';
import { parseMajorToMinor, parseOverdraftEar } from '../../lib/manualBankAccounts';
import { sanitizeCardColor } from '../../lib/manualCreditCards';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { supabase } from '../../lib/supabase';
import { confirmAction } from '../../lib/webConfirm';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#263445',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
};

interface BankAccountRow {
    id: string;
    user_id: string;
    account_name: string | null;
    account_type: string | null;
    currency: string;
    balance_minor: number | null;
    overdraft_minor: number | null;
    apr: number | null;
    card_color: string | null;
    is_manual: boolean | null;
    bank_connections?: { institution_name: string | null } | null;
}

interface RecentTransaction {
    id: string;
    amount: number;
    merchant: string | null;
    category: string | null;
    created_at: string;
    currency_code: string | null;
}

export default function BankAccountDetailScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [account, setAccount] = useState<BankAccountRow | null>(null);
    const [transactions, setTransactions] = useState<RecentTransaction[]>([]);
    const [spend30dMajor, setSpend30dMajor] = useState(0);
    const [editingOverdraft, setEditingOverdraft] = useState(false);
    const [overdraftLimitDraft, setOverdraftLimitDraft] = useState('');
    const [overdraftEarDraft, setOverdraftEarDraft] = useState('');
    const [overdraftError, setOverdraftError] = useState<string | null>(null);

    const load = useCallback(async () => {
        if (!id) return;
        const { data, error } = await supabase
            .from('bank_accounts')
            .select(
                'id, user_id, account_name, account_type, currency, balance_minor, overdraft_minor, apr, card_color, is_manual, bank_connections ( institution_name )',
            )
            .eq('id', id)
            .maybeSingle();
        if (error || !data) {
            safeGoBack('/connected-accounts');
            return;
        }
        setAccount(data as unknown as BankAccountRow);

        const { data: txnData } = await supabase
            .from('transactions')
            .select('id, amount, merchant, category, created_at, currency_code')
            .eq('bank_account_id', id)
            .order('created_at', { ascending: false })
            .limit(20);
        setTransactions((txnData as RecentTransaction[] | null) ?? []);

        // 30-day spend total queried separately — the display list above is
        // capped at 20 rows, which would silently undercount a busy month.
        const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        const { data: spendData } = await supabase
            .from('transactions')
            .select('amount')
            .eq('bank_account_id', id)
            .lt('amount', 0)
            .gte('created_at', since);
        setSpend30dMajor(
            ((spendData as { amount: number }[] | null) ?? [])
                .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0),
        );

        setLoading(false);
    }, [id]);

    useEffect(() => {
        void load();
    }, [load]);

    // Pull-to-refresh re-runs the same load (it only clears `loading`, never
    // sets it, so the screen content stays put during the pull).
    const [refreshing, setRefreshing] = useState(false);
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await load();
        } finally {
            setRefreshing(false);
        }
    }, [load]);

    const updateColor = async (next: string | null) => {
        if (!account || saving) return;
        const sanitized = sanitizeCardColor(next);
        setSaving(true);
        setAccount({ ...account, card_color: sanitized });
        const { error } = await supabase
            .from('bank_accounts')
            .update({ card_color: sanitized })
            .eq('id', account.id);
        if (error) {
            setAccount({ ...account, card_color: account.card_color });
        } else {
            // The home dashboard shows this account; realtime alone is not guaranteed.
            emitDashboardInvalidate('bank-account-color-updated');
        }
        setSaving(false);
    };

    // Writes overdraft_minor + apr on the manual row — same shape as the
    // card_color update above (optimistic set, revert on error).
    const writeOverdraft = useCallback(
        async (nextMinor: number | null, nextApr: number | null) => {
            if (!account) return false;
            const previous = account;
            setSaving(true);
            setAccount({ ...account, overdraft_minor: nextMinor, apr: nextApr });
            try {
                const { error } = await supabase
                    .from('bank_accounts')
                    .update({ overdraft_minor: nextMinor, apr: nextApr })
                    .eq('id', previous.id);
                if (error) {
                    setAccount(previous);
                    Alert.alert(translateUiString('Could not save overdraft'), error.message);
                    return false;
                }
                emitDashboardInvalidate('bank-account-overdraft-updated');
                return true;
            } finally {
                setSaving(false);
            }
        },
        [account],
    );

    const openOverdraftEditor = useCallback(() => {
        if (!account) return;
        const factor = currencyMinorUnitFactor(account.currency);
        setOverdraftLimitDraft(
            account.overdraft_minor != null && account.overdraft_minor > 0
                ? String(account.overdraft_minor / factor)
                : '',
        );
        setOverdraftEarDraft(account.apr != null ? String(account.apr) : '');
        setOverdraftError(null);
        setEditingOverdraft(true);
    }, [account]);

    const saveOverdraft = useCallback(async () => {
        if (!account || saving) return;
        const limitRaw = overdraftLimitDraft.trim();
        const earRaw = overdraftEarDraft.trim();

        const limitMinor = limitRaw ? parseMajorToMinor(limitRaw, account.currency as CurrencyCode) : null;
        if (limitRaw && (limitMinor == null || limitMinor < 0)) {
            setOverdraftError('Enter an overdraft limit of 0 or more.');
            return;
        }
        const ear = earRaw ? parseOverdraftEar(earRaw) : null;
        if (earRaw && ear == null) {
            setOverdraftError('Enter a rate between 0 and 100.');
            return;
        }

        setOverdraftError(null);
        // Linked accounts: the limit belongs to the bank sync — write only the rate.
        const nextLimit = account.is_manual
            ? (limitMinor != null && limitMinor > 0 ? limitMinor : null)
            : (account.overdraft_minor ?? null);
        const ok = await writeOverdraft(nextLimit, ear);
        if (ok) setEditingOverdraft(false);
    }, [account, overdraftEarDraft, overdraftLimitDraft, saving, writeOverdraft]);

    const clearOverdraft = useCallback(async () => {
        setOverdraftError(null);
        setOverdraftLimitDraft('');
        setOverdraftEarDraft('');
        const ok = await writeOverdraft(account?.is_manual ? null : (account?.overdraft_minor ?? null), null);
        if (ok) setEditingOverdraft(false);
    }, [account, writeOverdraft]);

    const deleteAccount = useCallback(() => {
        if (!account) return;
        const acct = account;
        confirmAction(
            'Delete manual account',
            'Delete this manually tracked bank account? This removes the account row from Stash.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        const { error: deleteErr } = await supabase
                            .from('bank_accounts')
                            .delete()
                            .eq('id', acct.id)
                            .eq('is_manual', true);
                        if (deleteErr) Alert.alert('Delete failed', deleteErr.message);
                        else {
                            emitDashboardInvalidate('bank-account-deleted');
                            router.back();
                        }
                    },
                },
            ],
        );
    }, [account, router]);

    const openHeaderMenu = useCallback(() => {
        if (!account || !account.is_manual) return;
        Alert.alert('Account', undefined, [
            {
                text: 'Delete manual account',
                style: 'destructive',
                onPress: deleteAccount,
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }, [account, deleteAccount]);

    if (loading || !account) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    const institution = account.bank_connections?.institution_name ?? null;
    const balance = formatBalance(account.balance_minor, account.currency);
    const accountTypeLabel = humanizeAccountType(account.account_type);

    const formatTxnAmount = (amountMajor: number, rowCurrency: string | null) => {
        const currency = rowCurrency || account.currency;
        const minor = Math.round(amountMajor * currencyMinorUnitFactor(currency));
        const formatted = formatBalance(minor, currency);
        return amountMajor >= 0 ? `+${formatted}` : formatted;
    };

    // Any current account can have an overdraft. The LIMIT is editable only on
    // manual accounts (TrueLayer sync overwrites overdraft_minor every run, so a
    // hand-set limit on a linked account would silently vanish); the RATE (apr)
    // is user-owned on both — no sync path ever writes apr for current accounts.
    const showOverdraft = account.account_type === 'TRANSACTION';
    const canEditOverdraftLimit = Boolean(account.is_manual);
    const overdraftLimitLabel =
        account.overdraft_minor != null && account.overdraft_minor > 0
            ? formatBalance(account.overdraft_minor, account.currency)
            : null;
    const overdraftRateLabel = account.apr != null ? `${account.apr}% EAR` : null;

    const last30DaysSpendLabel = `−${formatBalance(
        Math.round(spend30dMajor * currencyMinorUnitFactor(account.currency)),
        account.currency,
    )}`;

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack('/connected-accounts')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Account</Text>
                {account.is_manual ? (
                    <Pressable onPress={openHeaderMenu} hitSlop={12} accessibilityRole="button" accessibilityLabel="Account options">
                        <MoreVertical size={22} color={COLORS.text} />
                    </Pressable>
                ) : (
                    <View style={{ width: 24 }} />
                )}
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={COLORS.emerald} colors={[COLORS.emerald]} />
                }
            >
                <BankCardArt
                    variant="debit"
                    customColor={account.card_color}
                    name={account.account_name ?? 'Bank account'}
                    subtitle={institution ?? undefined}
                    footer={accountTypeLabel.toUpperCase()}
                    badge={account.is_manual ? 'MANUAL' : undefined}
                />

                <View style={styles.row}>
                    <Text style={styles.rowLabel}>Balance</Text>
                    <Text style={styles.rowValue}>{balance}</Text>
                </View>
                <View style={styles.row}>
                    <Text style={styles.rowLabel}>Type</Text>
                    <Text style={styles.rowValue}>{accountTypeLabel}</Text>
                </View>

                {showOverdraft ? (
                    <View style={styles.sectionCard}>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Overdraft</Text>
                            {!editingOverdraft ? (
                                <Pressable
                                    onPress={openOverdraftEditor}
                                    hitSlop={10}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Edit overdraft')}
                                >
                                    <Text style={styles.sectionAction}>Edit</Text>
                                </Pressable>
                            ) : null}
                        </View>

                        {editingOverdraft ? (
                            <View style={styles.overdraftForm}>
                                {canEditOverdraftLimit ? (
                                    <>
                                        <Text style={styles.fieldLabel}>Overdraft limit</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={overdraftLimitDraft}
                                            onChangeText={setOverdraftLimitDraft}
                                            placeholder="0.00"
                                            placeholderTextColor="#6B7280"
                                            keyboardType="decimal-pad"
                                        />
                                    </>
                                ) : null}
                                <Text style={styles.fieldLabel}>Overdraft interest rate % EAR</Text>
                                <TextInput
                                    style={styles.input}
                                    value={overdraftEarDraft}
                                    onChangeText={setOverdraftEarDraft}
                                    placeholder="e.g. 39.9"
                                    placeholderTextColor="#6B7280"
                                    keyboardType="decimal-pad"
                                />
                                {overdraftError ? <Text style={styles.fieldHint}>{overdraftError}</Text> : null}
                                <View style={styles.overdraftButtons}>
                                    <Pressable
                                        style={[styles.overdraftBtn, styles.overdraftBtnPrimary, saving && styles.overdraftBtnDisabled]}
                                        onPress={() => void saveOverdraft()}
                                        disabled={saving}
                                    >
                                        <Text style={styles.overdraftBtnPrimaryText}>Save</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.overdraftBtn, saving && styles.overdraftBtnDisabled]}
                                        onPress={() => void clearOverdraft()}
                                        disabled={saving}
                                    >
                                        <Text style={styles.overdraftBtnText}>Clear</Text>
                                    </Pressable>
                                    <Pressable
                                        style={styles.overdraftBtn}
                                        onPress={() => {
                                            setEditingOverdraft(false);
                                            setOverdraftError(null);
                                        }}
                                    >
                                        <Text style={styles.overdraftBtnText}>Cancel</Text>
                                    </Pressable>
                                </View>
                            </View>
                        ) : (
                            <View style={styles.overdraftForm}>
                                <View style={styles.overdraftRow}>
                                    <Text style={styles.rowLabel}>Overdraft limit</Text>
                                    <Text style={overdraftLimitLabel ? styles.rowValue : styles.rowValueMuted}>
                                        {overdraftLimitLabel ?? 'Not set'}
                                    </Text>
                                </View>
                                <View style={styles.overdraftRow}>
                                    <Text style={styles.rowLabel}>Interest rate</Text>
                                    <Text style={overdraftRateLabel ? styles.rowValue : styles.rowValueMuted}>
                                        {overdraftRateLabel ?? 'Not set'}
                                    </Text>
                                </View>
                            </View>
                        )}
                    </View>
                ) : null}

                <CardColorPicker value={account.card_color} onChange={updateColor} />

                <View style={styles.sectionCard}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionTitle}>Recent activity</Text>
                        {transactions.length > 0 ? (
                            <Text style={styles.sectionSubtotal}>
                                Last 30 days: {last30DaysSpendLabel}
                            </Text>
                        ) : null}
                    </View>
                    {transactions.length === 0 ? (
                        <View style={styles.emptyState}>
                            <Receipt size={40} color={COLORS.textMuted} />
                            <Text style={styles.emptyTitle}>
                                {account.is_manual ? 'No transactions yet' : 'No transactions synced yet'}
                            </Text>
                            <Text style={styles.emptyBody}>
                                Transactions will appear here once there's activity
                            </Text>
                        </View>
                    ) : (
                        transactions.map((t, index) => {
                            const isNegative = t.amount < 0;
                            const date = new Date(t.created_at).toLocaleDateString('en-GB', {
                                day: 'numeric',
                                month: 'short',
                            });
                            return (
                                <View
                                    key={t.id}
                                    style={[styles.txnRow, index > 0 ? styles.txnRowDivider : null]}
                                >
                                    <View style={styles.txnLeft}>
                                        <Text style={styles.txnMerchant} numberOfLines={1}>
                                            {t.merchant ?? 'Transaction'}
                                        </Text>
                                        <Text style={styles.txnMeta} numberOfLines={1}>
                                            {(t.category ?? 'Uncategorized')} · {date}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.txnAmount,
                                            { color: isNegative ? COLORS.text : COLORS.emerald },
                                        ]}
                                    >
                                        {formatTxnAmount(t.amount, t.currency_code)}
                                    </Text>
                                </View>
                            );
                        })
                    )}
                </View>

                {account.is_manual ? (
                    <View style={styles.actionsBlock}>
                        <Pressable style={styles.actionRow} onPress={deleteAccount}>
                            <Text style={[styles.actionText, { color: COLORS.rose }]}>Delete manual account</Text>
                        </Pressable>
                    </View>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: COLORS.text,
        fontFamily: 'Inter_700Bold',
    },
    content: { padding: 20, gap: 18, paddingBottom: 48 },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    rowLabel: { color: COLORS.textMuted, fontSize: 13, fontFamily: 'Inter_500Medium' },
    rowValue: { color: COLORS.text, fontSize: 15, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    rowValueMuted: { color: COLORS.textMuted, fontSize: 15, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    sectionCard: {
        backgroundColor: COLORS.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    sectionTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    sectionSubtotal: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    sectionAction: { color: COLORS.emerald, fontSize: 13, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    overdraftForm: { gap: 10, paddingTop: 8 },
    overdraftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    fieldLabel: { color: COLORS.textMuted, fontSize: 13, fontFamily: 'Inter_500Medium' },
    fieldHint: { color: COLORS.rose, fontSize: 12, fontFamily: 'Inter_500Medium' },
    input: {
        backgroundColor: COLORS.bg,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_500Medium',
    },
    overdraftButtons: { flexDirection: 'row', gap: 8, marginTop: 2 },
    overdraftBtn: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: COLORS.border,
        alignItems: 'center',
    },
    overdraftBtnPrimary: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
    overdraftBtnPrimaryText: { color: '#00130C', fontSize: 14, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    overdraftBtnText: { color: COLORS.text, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    overdraftBtnDisabled: { opacity: 0.5 },
    emptyState: { alignItems: 'center', paddingVertical: 28, gap: 10, paddingHorizontal: 16 },
    emptyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18, fontFamily: 'Inter_500Medium' },
    txnRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 12,
    },
    txnRowDivider: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    txnLeft: { flex: 1, gap: 2 },
    txnMerchant: { color: COLORS.text, fontSize: 14, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
    txnMeta: { color: COLORS.textMuted, fontSize: 12, fontFamily: 'Inter_500Medium' },
    txnAmount: { fontSize: 14, fontWeight: '700', fontFamily: 'Inter_600SemiBold' },
    actionsBlock: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
        overflow: 'hidden',
    },
    actionRow: {
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    actionText: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
});

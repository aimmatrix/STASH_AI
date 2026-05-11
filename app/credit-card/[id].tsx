// app/credit-card/[id].tsx — single linked credit-card detail (TrueLayer bank_accounts row)

import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MoreVertical } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import {
    creditUtilization,
    disconnectBankConnection,
    formatBalance,
    isCreditCard,
} from '../../lib/banking/trueLayer';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    rose: '#EF4444',
    amber: '#F59E0B',
};

type BankConnectionSnippet = {
    institution_name: string | null;
    institution_logo_url: string | null;
};

/** Mirrors bank_accounts.* + nested bank_connections(...) from Supabase. */
type CardRow = {
    id: string;
    connection_id: string;
    user_id: string;
    external_account_id: string;
    account_name: string | null;
    account_type: string | null;
    currency: string;
    balance_minor: number | null;
    available_balance_minor: number | null;
    overdraft_minor: number | null;
    account_number_last4: string | null;
    sort_code_last2: string | null;
    last_balance_at: string | null;
    last_transaction_at: string | null;
    is_hidden: boolean;
    created_at?: string | null;
    updated_at?: string | null;
    card_name?: string | null;
    credit_limit_minor?: number | null;
    payment_due_date?: string | null;
    minimum_payment_minor?: number | null;
    last_statement_balance_minor?: number | null;
    last_statement_date?: string | null;
    available_credit_minor?: number | null;
    card_network?: 'visa' | 'mastercard' | 'amex' | 'other' | string | null;
    bank_connections: BankConnectionSnippet | null;
};

type TransactionRow = {
    id: string;
    amount: number;
    description: string | null;
    merchant_name: string | null;
    category: string | null;
    transaction_date: string | null;
    currency: string | null;
};

type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'other';

function detectCardNetwork(cardName: string | null | undefined, accountName: string | null): CardNetwork {
    const s = `${cardName ?? ''} ${accountName ?? ''}`.toLowerCase();
    if (s.includes('visa')) return 'visa';
    if (s.includes('mastercard') || s.includes('master card')) return 'mastercard';
    if (s.includes('amex') || s.includes('american express')) return 'amex';
    return 'other';
}

function cardNetworkFromRow(account: CardRow): CardNetwork {
    const n = account.card_network;
    if (n === 'visa' || n === 'mastercard' || n === 'amex' || n === 'other') return n;
    return detectCardNetwork(account.card_name, account.account_name);
}

function networkLabel(net: CardNetwork): string {
    switch (net) {
        case 'visa':
            return 'VISA';
        case 'mastercard':
            return 'MASTERCARD';
        case 'amex':
            return 'AMEX';
        default:
            return 'CARD';
    }
}

function gradientForNetwork(net: CardNetwork): [string, string] {
    switch (net) {
        case 'visa':
            return ['#0F172A', '#1A1F71'];
        case 'mastercard':
            return ['#1A0A0A', '#EB001B'];
        case 'amex':
            return ['#0B1B2C', '#2E77BC'];
        default:
            return ['#064E3B', '#10B981'];
    }
}

function startOfDay(d: Date): Date {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
}

function daysUntil(targetIso: string | null | undefined): number | null {
    if (!targetIso) return null;
    const t = startOfDay(new Date(targetIso));
    const now = startOfDay(new Date());
    return Math.round((t.getTime() - now.getTime()) / 86400000);
}

function formatTxnDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
}

function formatStmtDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatTxnAmountMajor(amount: number, currency: string): string {
    return formatBalance(Math.round(amount * 100), currency || 'GBP');
}

export default function CreditCardDetailScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const accountId = typeof id === 'string' ? id : id?.[0] ?? '';

    const [account, setAccount] = useState<CardRow | null>(null);
    const [transactions, setTransactions] = useState<TransactionRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [renameOpen, setRenameOpen] = useState(false);
    const [renameDraft, setRenameDraft] = useState('');

    const loadAll = useCallback(async (isPull: boolean) => {
        if (!accountId) {
            setError('Missing account id');
            setLoading(false);
            setRefreshing(false);
            return;
        }

        if (isPull) setRefreshing(true);
        else setLoading(true);
        setError(null);

        const { data: accData, error: accErr } = await supabase
            .from('bank_accounts')
            .select('*, bank_connections(institution_name, institution_logo_url)')
            .eq('id', accountId)
            .single();

        if (accErr) {
            console.error('[credit-card]', accErr);
            setError(accErr.message);
            setAccount(null);
            setTransactions([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }

        const row = accData as unknown as CardRow;

        const { data: txnData, error: txnErr } = await supabase
            .from('transactions')
            .select('*')
            .eq('bank_account_id', accountId)
            .order('transaction_date', { ascending: false })
            .limit(100);

        if (txnErr) {
            console.error('[credit-card] txns', txnErr);
        }

        setAccount(row);
        setTransactions((txnData ?? []) as TransactionRow[]);
        setLoading(false);
        setRefreshing(false);
    }, [accountId]);

    useEffect(() => {
        loadAll(false);
    }, [loadAll]);

    useEffect(() => {
        if (!accountId) return;

        const channel = supabase
            .channel(`bank_account_${accountId}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'bank_accounts',
                    filter: `id=eq.${accountId}`,
                },
                () => {
                    loadAll(true);
                },
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [accountId, loadAll]);

    const refresh = useCallback(() => loadAll(true), [loadAll]);

    const openHeaderMenu = useCallback(() => {
        if (!account) return;
        const hidden = account.is_hidden;
        const acct = account;
        Alert.alert('Card', undefined, [
            {
                text: 'Rename',
                onPress: () => {
                    setRenameDraft(acct.account_name ?? '');
                    setRenameOpen(true);
                },
            },
            {
                text: hidden ? 'Show' : 'Hide',
                onPress: async () => {
                    const next = !acct.is_hidden;
                    const { error: upErr } = await supabase
                        .from('bank_accounts')
                        .update({ is_hidden: next })
                        .eq('id', acct.id);
                    if (upErr) Alert.alert('Update failed', upErr.message);
                    else await refresh();
                },
            },
            {
                text: 'Disconnect Connection',
                style: 'destructive',
                onPress: () => {
                    Alert.alert(
                        'Disconnect bank',
                        'Disconnect this bank? Past transactions stay in Stash, but new ones will stop syncing.',
                        [
                            { text: 'Cancel', style: 'cancel' },
                            {
                                text: 'Disconnect',
                                style: 'destructive',
                                onPress: async () => {
                                    try {
                                        await disconnectBankConnection(acct.connection_id);
                                        router.back();
                                    } catch (e) {
                                        const msg = e instanceof Error ? e.message : 'Disconnect failed.';
                                        Alert.alert('Disconnect failed', msg);
                                    }
                                },
                            },
                        ],
                    );
                },
            },
            { text: 'Cancel', style: 'cancel' },
        ]);
    }, [account, refresh, router]);

    const saveRename = useCallback(async () => {
        if (!accountId) return;
        const name = renameDraft.trim();
        if (!name) {
            Alert.alert('Rename', 'Please enter a name.');
            return;
        }
        const { error: upErr } = await supabase
            .from('bank_accounts')
            .update({ account_name: name })
            .eq('id', accountId);
        if (upErr) {
            Alert.alert('Rename failed', upErr.message);
            return;
        }
        setRenameOpen(false);
        await refresh();
    }, [accountId, renameDraft, refresh]);

    const toggleHidden = useCallback(async () => {
        if (!account) return;
        const next = !account.is_hidden;
        const { error: upErr } = await supabase
            .from('bank_accounts')
            .update({ is_hidden: next })
            .eq('id', account.id);
        if (upErr) {
            Alert.alert('Update failed', upErr.message);
            return;
        }
        await refresh();
    }, [account, refresh]);

    const confirmDisconnect = useCallback(() => {
        if (!account) return;
        Alert.alert(
            'Disconnect bank',
            'Disconnect this bank? Past transactions stay in Stash, but new ones will stop syncing.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Disconnect',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await disconnectBankConnection(account.connection_id);
                            router.back();
                        } catch (e) {
                            const msg = e instanceof Error ? e.message : 'Disconnect failed.';
                            Alert.alert('Disconnect failed', msg);
                        }
                    },
                },
            ],
        );
    }, [account, router]);

    const util = useMemo(() => {
        if (!account) return { ratio: 0, percent: 0, barColor: COLORS.emerald };
        return creditUtilization(account.balance_minor, account.credit_limit_minor ?? null);
    }, [account]);

    const network = useMemo(() => {
        if (!account) return 'other' as CardNetwork;
        return cardNetworkFromRow(account);
    }, [account]);

    const availableMinor = useMemo(() => {
        if (!account) return null;
        if (account.available_credit_minor != null) return account.available_credit_minor;
        if (account.available_balance_minor != null) return account.available_balance_minor;
        const lim = account.credit_limit_minor;
        const bal = account.balance_minor;
        if (lim != null && bal != null) return Math.max(0, lim - bal);
        return null;
    }, [account]);

    const showPaymentCard = useMemo(() => {
        if (!account) return false;
        return account.last_statement_balance_minor != null || account.minimum_payment_minor != null;
    }, [account]);

    const paymentDueDays = daysUntil(account?.payment_due_date ?? null);
    const isPastDue =
        account?.payment_due_date != null &&
        startOfDay(new Date(account.payment_due_date)) < startOfDay(new Date());

    if (!accountId) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <Text style={styles.errorText}>Invalid link.</Text>
            </SafeAreaView>
        );
    }

    if (loading && !account) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.centerFill}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    if (error && !account) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.centerFill}>
                    <Text style={styles.errorText}>{error}</Text>
                    <Pressable style={styles.retryBtn} onPress={() => loadAll(false)}>
                        <Text style={styles.retryBtnText}>Retry</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    if (account && !isCreditCard(account)) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.fallback}>
                    <Text style={styles.fallbackText}>This isn’t a credit card.</Text>
                    <Pressable style={styles.retryBtn} onPress={() => router.back()}>
                        <Text style={styles.retryBtnText}>Go back</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    if (!account) return null;

    const grad = gradientForNetwork(network);
    const institution = account.bank_connections;
    const last4 = account.account_number_last4 ?? '••••';

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />
            <Modal visible={renameOpen} transparent animationType="fade">
                <View style={styles.modalBackdrop}>
                    <View style={styles.renameCard}>
                        <Text style={styles.renameTitle}>Rename card</Text>
                        <TextInput
                            value={renameDraft}
                            onChangeText={setRenameDraft}
                            placeholder="Account name"
                            placeholderTextColor={COLORS.textMuted}
                            style={styles.renameInput}
                            autoFocus
                        />
                        <View style={styles.renameActions}>
                            <Pressable onPress={() => setRenameOpen(false)} style={styles.renameCancel}>
                                <Text style={styles.renameCancelText}>Cancel</Text>
                            </Pressable>
                            <Pressable onPress={saveRename} style={styles.renameSave}>
                                <Text style={styles.renameSaveText}>Save</Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            <ScrollView
                stickyHeaderIndices={[0]}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.emerald} />
                }
                keyboardShouldPersistTaps="handled"
            >
                <View style={styles.stickyHeader}>
                    <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerIcon}>
                        <ArrowLeft size={24} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Card Details</Text>
                    <Pressable onPress={openHeaderMenu} hitSlop={12} style={styles.headerIcon}>
                        <MoreVertical size={22} color={COLORS.text} />
                    </Pressable>
                </View>

                <View style={styles.heroWrap}>
                    <LinearGradient colors={grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroCard}>
                        <View style={styles.heroTop}>
                            <Text style={styles.networkBadge}>{networkLabel(network)}</Text>
                            {institution?.institution_logo_url ? (
                                <Image source={{ uri: institution.institution_logo_url }} style={styles.instLogo} />
                            ) : (
                                <View style={styles.instLogoPlaceholder} />
                            )}
                        </View>
                        <View style={styles.heroCenter}>
                            <Text style={styles.cardNameText} numberOfLines={2}>
                                {account.card_name ?? account.account_name ?? 'Credit card'}
                            </Text>
                            {account.card_name && account.account_name ? (
                                <Text style={styles.cardSubName} numberOfLines={1}>
                                    {account.account_name}
                                </Text>
                            ) : null}
                        </View>
                        <View style={styles.heroBottom}>
                            <Text style={styles.panText}>
                                •••• •••• •••• {last4}
                            </Text>
                        </View>
                    </LinearGradient>
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.utilRow}>
                        <Text style={styles.utilLabel}>Current balance</Text>
                        <Text style={styles.utilValueLarge}>
                            {formatBalance(account.balance_minor, account.currency)}
                        </Text>
                    </View>
                    <View style={styles.utilRow}>
                        <Text style={styles.utilLabel}>Available credit</Text>
                        <Text style={styles.utilValue}>
                            {availableMinor != null
                                ? formatBalance(availableMinor, account.currency)
                                : '—'}
                        </Text>
                    </View>
                    <View style={[styles.utilRow, { marginBottom: 12 }]}>
                        <Text style={styles.utilLabel}>Credit limit</Text>
                        <Text style={styles.utilValue}>
                            {formatBalance(account.credit_limit_minor ?? null, account.currency)}
                        </Text>
                    </View>
                    <View style={styles.utilTrack}>
                        <View
                            style={[
                                styles.utilFill,
                                { width: `${Math.round(util.ratio * 100)}%`, backgroundColor: util.barColor },
                            ]}
                        />
                    </View>
                </View>

                {showPaymentCard ? (
                    <View style={styles.sectionCard}>
                        {isPastDue ? (
                            <View style={styles.overdueBanner}>
                                <Text style={styles.overdueBannerText}>Payment overdue</Text>
                            </View>
                        ) : null}
                        <View style={styles.utilRow}>
                            <Text style={styles.utilLabel}>Statement balance</Text>
                            <Text style={styles.utilValue}>
                                {formatBalance(account.last_statement_balance_minor ?? null, account.currency)}
                            </Text>
                        </View>
                        <View style={styles.utilRow}>
                            <Text style={styles.utilLabel}>Statement date</Text>
                            <Text style={styles.utilValue}>{formatStmtDate(account.last_statement_date)}</Text>
                        </View>
                        <View style={styles.utilRow}>
                            <Text style={styles.utilLabel}>Minimum payment</Text>
                            <Text style={styles.utilValue}>
                                {formatBalance(account.minimum_payment_minor ?? null, account.currency)}
                            </Text>
                        </View>
                        <View style={[styles.utilRow, styles.paymentDueRow]}>
                            <Text style={styles.utilLabel}>Payment due</Text>
                            <View style={styles.paymentDueRight}>
                                <Text style={styles.utilValue}>{formatStmtDate(account.payment_due_date)}</Text>
                                {paymentDueDays != null ? (
                                    <View
                                        style={[
                                            styles.duePill,
                                            paymentDueDays < 0
                                                ? { backgroundColor: `${COLORS.rose}22` }
                                                : paymentDueDays <= 7
                                                    ? { backgroundColor: `${COLORS.amber}22` }
                                                    : { backgroundColor: `${COLORS.textMuted}22` },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.duePillText,
                                                paymentDueDays < 0
                                                    ? { color: COLORS.rose }
                                                    : paymentDueDays <= 7
                                                        ? { color: COLORS.amber }
                                                        : { color: COLORS.textMuted },
                                            ]}
                                        >
                                            {paymentDueDays < 0
                                                ? `${Math.abs(paymentDueDays)}d overdue`
                                                : paymentDueDays === 0
                                                    ? 'Due today'
                                                    : `in ${paymentDueDays} day${paymentDueDays === 1 ? '' : 's'}`}
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    </View>
                ) : null}

                <Text style={styles.activityHeader}>Recent Activity</Text>
                {transactions.length === 0 ? (
                    <Text style={styles.emptyTx}>No transactions yet.</Text>
                ) : (
                    transactions.map(txn => {
                        const title = txn.merchant_name?.trim() || txn.description?.trim() || 'Transaction';
                        const cat = txn.category?.trim() || 'Uncategorised';
                        const cur = txn.currency || account.currency;
                        const signed = txn.amount;
                        const isOut = signed < 0;
                        const colour = isOut ? COLORS.rose : COLORS.emerald;
                        const prefix = signed > 0 ? '+' : '';
                        return (
                            <View key={txn.id} style={styles.txnRow}>
                                <View style={styles.txnLeft}>
                                    <Text style={styles.txnTitle} numberOfLines={1}>
                                        {title}
                                    </Text>
                                    <Text style={styles.txnSub} numberOfLines={1}>
                                        {cat} · {formatTxnDate(txn.transaction_date)}
                                    </Text>
                                </View>
                                <Text style={[styles.txnAmount, { color: colour }]}>
                                    {prefix}
                                    {formatTxnAmountMajor(signed, cur)}
                                </Text>
                            </View>
                        );
                    })
                )}

                <View style={styles.actionsBlock}>
                    <Pressable
                        style={styles.actionRow}
                        onPress={() => {
                            setRenameDraft(account.account_name ?? '');
                            setRenameOpen(true);
                        }}
                    >
                        <Text style={styles.actionText}>Rename</Text>
                    </Pressable>
                    <Pressable style={styles.actionRow} onPress={toggleHidden}>
                        <Text style={styles.actionText}>
                            {account.is_hidden ? 'Show in totals' : 'Hide from totals'}
                        </Text>
                    </Pressable>
                    <Pressable style={styles.actionRow} onPress={confirmDisconnect}>
                        <Text style={[styles.actionText, { color: COLORS.rose }]}>Disconnect bank</Text>
                    </Pressable>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    scrollContent: { paddingBottom: 32 },
    stickyHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: COLORS.bg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    headerIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    heroWrap: {
        paddingHorizontal: 16,
        paddingTop: 16,
        alignItems: 'center',
    },
    heroCard: {
        width: '100%',
        maxWidth: 360,
        aspectRatio: 1.586,
        borderRadius: 16,
        padding: 16,
        justifyContent: 'space-between',
    },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    networkBadge: {
        color: 'rgba(249,250,251,0.85)',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    instLogo: { width: 36, height: 36, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
    instLogoPlaceholder: { width: 36, height: 36 },
    heroCenter: { flex: 1, justifyContent: 'center', gap: 4 },
    cardNameText: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
    cardSubName: { color: 'rgba(156,163,175,0.95)', fontSize: 14 },
    heroBottom: { flexDirection: 'row', justifyContent: 'flex-start' },
    panText: { color: 'rgba(249,250,251,0.9)', fontSize: 15, letterSpacing: 1 },
    sectionCard: {
        marginHorizontal: 16,
        marginTop: 16,
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    utilRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    utilLabel: { color: COLORS.textMuted, fontSize: 14 },
    utilValue: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    utilValueLarge: { color: COLORS.text, fontSize: 22, fontWeight: '700' },
    utilTrack: {
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.surfaceAlt,
        overflow: 'hidden',
    },
    utilFill: { height: '100%', borderRadius: 4 },
    overdueBanner: {
        backgroundColor: `${COLORS.rose}18`,
        padding: 10,
        borderRadius: 8,
        marginBottom: 12,
    },
    overdueBannerText: { color: COLORS.rose, fontSize: 13, fontWeight: '600', textAlign: 'center' },
    paymentDueRow: { alignItems: 'flex-start' },
    paymentDueRight: { alignItems: 'flex-end', gap: 6 },
    duePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    duePillText: { fontSize: 12, fontWeight: '600' },
    activityHeader: {
        marginTop: 24,
        marginHorizontal: 16,
        marginBottom: 8,
        color: COLORS.text,
        fontSize: 16,
        fontWeight: '600',
    },
    emptyTx: { marginHorizontal: 16, color: COLORS.textMuted, fontSize: 14 },
    txnRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    txnLeft: { flex: 1, marginRight: 12 },
    txnTitle: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
    txnSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    txnAmount: { fontSize: 15, fontWeight: '600' },
    actionsBlock: {
        marginTop: 24,
        marginHorizontal: 16,
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
        overflow: 'hidden',
    },
    actionRow: {
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: COLORS.border,
    },
    actionText: { color: COLORS.text, fontSize: 15, fontWeight: '500' },
    errorText: { color: COLORS.rose, fontSize: 15, textAlign: 'center' },
    retryBtn: {
        marginTop: 16,
        backgroundColor: COLORS.emerald,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 10,
    },
    retryBtnText: { color: COLORS.bg, fontWeight: '600', fontSize: 15 },
    fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
    fallbackText: { color: COLORS.textMuted, fontSize: 16, textAlign: 'center' },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.55)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
    },
    renameCard: {
        width: '100%',
        maxWidth: 400,
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: COLORS.border,
    },
    renameTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600', marginBottom: 12 },
    renameInput: {
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 12 : 8,
        color: COLORS.text,
        fontSize: 16,
        marginBottom: 8,
        backgroundColor: COLORS.surfaceAlt,
    },
    renameActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
    renameCancel: { paddingVertical: 10, paddingHorizontal: 14 },
    renameCancelText: { color: COLORS.textMuted, fontSize: 16, fontWeight: '500' },
    renameSave: {
        paddingVertical: 10,
        paddingHorizontal: 18,
        backgroundColor: COLORS.emerald,
        borderRadius: 10,
    },
    renameSaveText: { color: COLORS.bg, fontSize: 16, fontWeight: '600' },
});

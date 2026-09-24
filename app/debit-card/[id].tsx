// app/debit-card/[id].tsx — manually tracked debit card detail screen.
//
// Mirrors `credit-card/[id].tsx` but trims credit-only sections (no
// utilization bar, no statement card, no insights edge-function call). A
// debit card is just cash on a card — show balance, recent activity, and the
// standard rename/hide/delete actions.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MoreVertical, Receipt } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BankCardArt } from '../../components/BankCardArt';
import { currencyMinorUnitFactor } from '../../constants/Currencies';
import { supabase } from '../../lib/supabase';
import { formatBalance, isDebitCard } from '../../lib/banking/trueLayer';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { confirmAction } from '../../lib/webConfirm';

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
    provider?: string | null;
    institution_name: string | null;
    institution_logo_url: string | null;
};

type DebitCardRow = {
    id: string;
    connection_id: string;
    user_id: string;
    account_name: string | null;
    account_type: string | null;
    currency: string;
    balance_minor: number | null;
    available_balance_minor: number | null;
    account_number_last4: string | null;
    last_balance_at: string | null;
    last_transaction_at: string | null;
    is_hidden: boolean;
    card_name?: string | null;
    card_network?: 'visa' | 'mastercard' | 'amex' | 'other' | string | null;
    is_manual?: boolean | null;
    card_color?: string | null;
    bank_connections: BankConnectionSnippet | null;
};

type TransactionRow = {
    id: string;
    amount: number;
    description: string | null;
    merchant: string | null;
    category: string | null;
    created_at: string | null;
    currency_code: string | null;
};

function formatTxnDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
}

function formatTxnAmountMajor(amount: number, currency: string): string {
    const code = currency || 'GBP';
    return formatBalance(Math.round(amount * currencyMinorUnitFactor(code)), code);
}

export default function DebitCardDetailScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const accountId = typeof id === 'string' ? id : id?.[0] ?? '';

    const [account, setAccount] = useState<DebitCardRow | null>(null);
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
            .select('*, bank_connections(provider, institution_name, institution_logo_url)')
            .eq('id', accountId)
            .single();

        if (accErr) {
            console.error('[debit-card]', accErr);
            setError(accErr.message);
            setAccount(null);
            setTransactions([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }

        const row = accData as unknown as DebitCardRow;

        const { data: txnData, error: txnErr } = await supabase
            .from('transactions')
            .select('*')
            .eq('bank_account_id', accountId)
            .order('created_at', { ascending: false })
            .limit(100);

        if (txnErr) {
            console.error('[debit-card] txns', txnErr);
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
        const isManual = acct.is_manual === true;
        Alert.alert('Card', undefined, [
            ...(isManual ? [{
                text: 'Edit details',
                onPress: () => router.push(`/debit-card/manual/${acct.id}` as any),
            }] : [{
                text: 'Rename',
                onPress: () => {
                    setRenameDraft(acct.account_name ?? '');
                    setRenameOpen(true);
                },
            }]),
            {
                text: hidden ? 'Show' : 'Hide',
                onPress: async () => {
                    const next = !acct.is_hidden;
                    const { error: upErr } = await supabase
                        .from('bank_accounts')
                        .update({ is_hidden: next })
                        .eq('id', acct.id);
                    if (upErr) Alert.alert('Update failed', upErr.message);
                    else {
                        // The home dashboard shows this account; realtime alone is not guaranteed.
                        emitDashboardInvalidate('debit-card-hidden-toggled');
                        await refresh();
                    }
                },
            },
            ...(isManual ? [{
                text: 'Delete manual card',
                style: 'destructive' as const,
                onPress: () => {
                    confirmAction(
                        'Delete manual card',
                        'Delete this manually tracked debit card? This removes the card row from Stash.',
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
                                        emitDashboardInvalidate('debit-card-deleted');
                                        router.back();
                                    }
                                },
                            },
                        ],
                    );
                },
            }] : []),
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
        emitDashboardInvalidate('debit-card-renamed');
        setRenameOpen(false);
        await refresh();
    }, [accountId, renameDraft, refresh]);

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

    if (account && !isDebitCard(account)) {
        return (
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.fallback}>
                    <Text style={styles.fallbackText}>This isn't a debit card.</Text>
                    <Pressable style={styles.retryBtn} onPress={() => router.back()}>
                        <Text style={styles.retryBtnText}>Go back</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    if (!account) return null;

    const institution = account.bank_connections;
    const isManualCard = account.is_manual === true;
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
                    <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Go back">
                        <ArrowLeft size={24} color={COLORS.text} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Card Details</Text>
                    <Pressable onPress={openHeaderMenu} hitSlop={12} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Card options">
                        <MoreVertical size={22} color={COLORS.text} />
                    </Pressable>
                </View>

                <View style={styles.heroWrap}>
                    <BankCardArt
                        variant="debit"
                        network={typeof account.card_network === 'string' ? (account.card_network as any) : 'other'}
                        customColor={account.card_color ?? null}
                        name={account.card_name ?? account.account_name ?? 'Debit card'}
                        subtitle={institution?.institution_name ?? undefined}
                        footer={`•••• •••• •••• ${last4}`}
                        badge={isManualCard ? 'MANUAL' : undefined}
                    />
                </View>

                <View style={styles.sectionCard}>
                    <View style={styles.utilRow}>
                        <Text style={styles.utilLabel}>Current balance</Text>
                        <Text style={styles.utilValueLarge}>
                            {formatBalance(account.balance_minor, account.currency)}
                        </Text>
                    </View>
                    {account.available_balance_minor != null && account.available_balance_minor !== account.balance_minor ? (
                        <View style={styles.utilRow}>
                            <Text style={styles.utilLabel}>Available</Text>
                            <Text style={styles.utilValue}>
                                {formatBalance(account.available_balance_minor, account.currency)}
                            </Text>
                        </View>
                    ) : null}
                </View>

                <Text style={styles.activityHeader}>Recent Activity</Text>
                {transactions.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Receipt size={40} color={COLORS.textMuted} />
                        <Text style={styles.emptyTitle}>No transactions yet.</Text>
                        <Text style={styles.emptyBody}>
                            Transactions will appear here once there's activity
                        </Text>
                    </View>
                ) : (
                    transactions.map(txn => {
                        const title = txn.merchant?.trim() || txn.description?.trim() || 'Transaction';
                        const cat = txn.category?.trim() || 'Uncategorised';
                        const cur = txn.currency_code || account.currency;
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
                                        {cat} · {formatTxnDate(txn.created_at)}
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
                    {isManualCard ? (
                        <Pressable
                            style={styles.actionRow}
                            onPress={() => router.push(`/debit-card/manual/${account.id}` as any)}
                        >
                            <Text style={styles.actionText}>Edit details</Text>
                        </Pressable>
                    ) : null}
                    <Pressable
                        style={styles.actionRow}
                        onPress={() => {
                            setRenameDraft(account.account_name ?? '');
                            setRenameOpen(true);
                        }}
                    >
                        <Text style={styles.actionText}>Rename</Text>
                    </Pressable>
                    <Pressable
                        style={styles.actionRow}
                        onPress={async () => {
                            const next = !account.is_hidden;
                            const { error: upErr } = await supabase
                                .from('bank_accounts')
                                .update({ is_hidden: next })
                                .eq('id', account.id);
                            if (upErr) Alert.alert('Update failed', upErr.message);
                            else {
                                emitDashboardInvalidate('debit-card-hidden-toggled');
                                await refresh();
                            }
                        }}
                    >
                        <Text style={styles.actionText}>
                            {account.is_hidden ? 'Show in totals' : 'Hide from totals'}
                        </Text>
                    </Pressable>
                    {isManualCard ? (
                        <Pressable
                            style={styles.actionRow}
                            onPress={() => {
                                confirmAction(
                                    'Delete manual card',
                                    'Delete this manually tracked debit card?',
                                    [
                                        { text: 'Cancel', style: 'cancel' },
                                        {
                                            text: 'Delete',
                                            style: 'destructive',
                                            onPress: async () => {
                                                const { error: deleteErr } = await supabase
                                                    .from('bank_accounts')
                                                    .delete()
                                                    .eq('id', account.id)
                                                    .eq('is_manual', true);
                                                if (deleteErr) Alert.alert('Delete failed', deleteErr.message);
                                                else {
                                                    emitDashboardInvalidate('debit-card-deleted');
                                                    router.back();
                                                }
                                            },
                                        },
                                    ],
                                );
                            }}
                        >
                            <Text style={[styles.actionText, { color: COLORS.rose }]}>Delete manual card</Text>
                        </Pressable>
                    ) : null}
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
    heroWrap: { paddingHorizontal: 16, paddingTop: 16, alignItems: 'center' },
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
    activityHeader: {
        marginTop: 24,
        marginHorizontal: 16,
        marginBottom: 8,
        color: COLORS.text,
        fontSize: 16,
        fontWeight: '600',
    },
    emptyState: { alignItems: 'center', paddingVertical: 28, gap: 10, marginHorizontal: 16 },
    emptyTitle: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18 },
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

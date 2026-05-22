// app/connected-accounts.tsx
//
// Connected Accounts settings screen. Lists active TrueLayer (and future
// provider) connections, lets users add a new bank, manually re-sync, or
// disconnect.

import { Stack, useRouter, type Href } from 'expo-router';
import { safeGoBack } from '../lib/navigation';
import {
    AlertCircle,
    ArrowLeft,
    Building2,
    CreditCard,
    Info,
    Link as LinkIcon,
    Loader,
    RefreshCw,
    Trash2,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CATEGORY_COLORS, CATEGORY_EMOJIS } from '../constants/Categories';
import { useBankConnections } from '../hooks/useBankConnections';
import {
    BankAccount,
    BankConnection,
    BankConnectError,
    connectTrueLayer,
    creditUtilization,
    disconnectBankConnection,
    formatBalance,
    isCreditCard,
    syncBankConnections,
} from '../lib/banking/trueLayer';
import { supabase } from '../lib/supabase';
import { confirmAction } from '../lib/webConfirm';
import { isBankLinkingEnabled } from '../lib/featureFlags';

const CARD_SURFACE = '#23303F';

function utilBarColor(util: number): string {
    if (util < 0.3) return '#10B981';
    if (util < 0.7) return '#F59E0B';
    if (util < 0.9) return '#F97316';
    return '#EF4444';
}

function networkBadge(
    network: string | null | undefined,
): { label: string; color: string } | null {
    const n = (network ?? '').toLowerCase();
    if (n.includes('visa')) return { label: 'VISA', color: '#1A1F71' };
    if (n.includes('master') || n === 'mc') return { label: 'MC', color: '#EB001B' };
    if (n.includes('amex') || n.includes('american')) return { label: 'AMEX', color: '#2E77BC' };
    return null;
}

function daysFromTodayMidnight(iso: string): number {
    const due = new Date(iso);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    return Math.round((due.getTime() - today.getTime()) / 86400000);
}

function dueTone(days: number): 'gray' | 'amber' | 'rose' {
    if (days < 0 || days <= 3) return 'rose';
    if (days <= 14) return 'amber';
    return 'gray';
}

function formatDuePhrase(iso: string | null | undefined): { dateLabel: string; relative: string; tone: 'gray' | 'amber' | 'rose' } | null {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const days = daysFromTodayMidnight(iso);
    const dateLabel = d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' });
    let relative: string;
    if (days < 0) {
        relative = `${Math.abs(days)}d overdue`;
    } else if (days === 0) {
        relative = 'today';
    } else {
        relative = `in ${days}d`;
    }
    return { dateLabel, relative, tone: dueTone(days) };
}

interface CardSpendRow {
    amount: number | string | null;
    merchant: string | null;
    category: string | null;
    bank_account_id: string;
}

interface SpendLeader {
    name: string;
    amountMinor: number;
}

interface CardsAtGlanceStats {
    totalSpendMinor: number;
    txCount: number;
    topCategory: SpendLeader | null;
    topMerchant: SpendLeader | null;
}

function amountToSpendMinor(amount: CardSpendRow['amount']): number {
    const major = typeof amount === 'number' ? amount : Number(amount);
    if (!Number.isFinite(major)) return 0;
    return Math.round(Math.abs(major * 100));
}

function addSpend(bucket: Map<string, number>, key: string, amountMinor: number): void {
    bucket.set(key, (bucket.get(key) ?? 0) + amountMinor);
}

function topSpend(bucket: Map<string, number>): SpendLeader | null {
    let leader: SpendLeader | null = null;
    bucket.forEach((amountMinor, name) => {
        if (!leader || amountMinor > leader.amountMinor) {
            leader = { name, amountMinor };
        }
    });
    return leader;
}

function aggregateCardSpend(rows: CardSpendRow[]): CardsAtGlanceStats {
    const byCategory = new Map<string, number>();
    const byMerchant = new Map<string, number>();
    let totalSpendMinor = 0;

    rows.forEach(row => {
        const spendMinor = amountToSpendMinor(row.amount);
        totalSpendMinor += spendMinor;
        addSpend(byCategory, row.category?.trim() || 'Other', spendMinor);
        addSpend(byMerchant, row.merchant?.trim() || 'Unknown merchant', spendMinor);
    });

    return {
        totalSpendMinor,
        txCount: rows.length,
        topCategory: topSpend(byCategory),
        topMerchant: topSpend(byMerchant),
    };
}

function formatWholeCurrency(minor: number, currency: string): string {
    return new Intl.NumberFormat('en-GB', {
        style: 'currency',
        currency: currency || 'GBP',
        maximumFractionDigits: 0,
        minimumFractionDigits: 0,
    }).format(minor / 100);
}

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    surfaceAlt: '#111111',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    emeraldDim: '#10B9811A',
    rose: '#EF4444',
    roseDim: '#EF44441A',
    amber: '#F59E0B',
};

export default function ConnectedAccountsScreen() {
    const router = useRouter();
    const { connections, accounts, loading, refreshing, refresh } = useBankConnections();
    const [connecting, setConnecting] = useState(false);
    const [syncingId, setSyncingId] = useState<string | null>(null);
    const [cardsAtGlance, setCardsAtGlance] = useState<CardsAtGlanceStats | null>(null);

    const cardAccounts = useMemo(() => accounts.filter(isCreditCard), [accounts]);
    const cardIdsKey = useMemo(() => cardAccounts.map(a => a.id).sort().join('|'), [cardAccounts]);
    const cardCurrency = cardAccounts[0]?.currency ?? 'GBP';

    useEffect(() => {
        const cardIds = cardIdsKey ? cardIdsKey.split('|') : [];
        if (cardIds.length === 0) {
            setCardsAtGlance(null);
            return;
        }

        let cancelled = false;
        const from = new Date();
        from.setDate(from.getDate() - 30);

        async function loadCardsAtGlance() {
            const { data, error } = await supabase
                .from('transactions')
                .select('amount, merchant, category, bank_account_id')
                .in('bank_account_id', cardIds)
                .lt('amount', 0)
                .gte('created_at', from.toISOString())
                .returns<CardSpendRow[]>();

            if (cancelled) return;
            if (error) {
                console.error('[connected-accounts] cards at a glance failed', error);
                setCardsAtGlance(null);
                return;
            }

            setCardsAtGlance(aggregateCardSpend(data ?? []));
        }

        void loadCardsAtGlance();

        return () => {
            cancelled = true;
        };
    }, [cardIdsKey]);

    const handleConnect = async () => {
        if (connecting) return;
        setConnecting(true);
        try {
            const result = await connectTrueLayer();
            // After connect, kick off a sync to pull balances + transactions
            await syncBankConnections(result.connectionId).catch(err => {
                console.error('[connected-accounts] post-connect sync failed', err);
            });
            await refresh();
            // Drop the raw account count — Monzo-style providers report each
            // pot as a separate "account" which made copy like "linked with 4
            // accounts" read wrong when the user only has 1 main account + 3
            // pots. The detailed account/pot breakdown shows on the card below.
            Alert.alert(
                'Bank Connected',
                `${result.institutionName} successfully linked. Your balances and recent transactions are syncing now.\n\nWant Atlas to break down where your money's been going?`,
                [
                    { text: 'Not now', style: 'cancel' },
                    {
                        text: 'See spending audit',
                        style: 'default',
                        onPress: () => router.push('/(tabs)/audit' as Href),
                    },
                ],
            );
        } catch (err) {
            // Always log the raw error first so dev-tool inspection (Sentry,
            // device console) gets the full picture even if the Alert message
            // is truncated.
            console.error('[connected-accounts] connect failed', err);

            if (err instanceof BankConnectError) {
                if (err.code === 'cancelled') {
                    // Cancelled IS a quiet outcome (user backed out of the
                    // hosted page) but we now surface the diagnostic hint so
                    // a true config issue isn't silently masked as a cancel.
                    if (/TRUELAYER_REDIRECT_URI|whitelist/i.test(err.message)) {
                        Alert.alert('Connection Cancelled', err.message);
                    }
                } else if (err.code === 'pro_required') {
                    Alert.alert(
                        'Pro Required',
                        'Bank linking is a Pro feature. Upgrade to connect your accounts.',
                        [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Upgrade', onPress: () => router.push('/upgrade') },
                        ],
                    );
                } else {
                    Alert.alert('Connection Failed', err.message);
                }
            } else {
                const msg = err instanceof Error ? err.message : String(err);
                Alert.alert(
                    'Connection Failed',
                    msg && msg.length < 400 ? msg : 'An unexpected error occurred.',
                );
            }
        } finally {
            setConnecting(false);
        }
    };

    const handleSync = async (connectionId: string) => {
        if (syncingId) return;
        setSyncingId(connectionId);
        try {
            const result = await syncBankConnections(connectionId);
            if (result.failed > 0) {
                Alert.alert('Sync Issue', result.errors[0]?.message ?? 'Sync failed.');
            }
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Sync failed.';
            Alert.alert('Sync Failed', msg);
        } finally {
            setSyncingId(null);
            await refresh();
        }
    };

    const handleDisconnect = (conn: BankConnection) => {
        if (conn.provider === 'manual') {
            confirmAction(
                'Remove manual cards',
                'Remove this manual card tracker and its cards? This only deletes the manually entered card rows.',
                [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Remove',
                        style: 'destructive',
                        onPress: async () => {
                            const { error } = await supabase
                                .from('bank_connections')
                                .delete()
                                .eq('id', conn.id);
                            if (error) {
                                Alert.alert('Remove failed', error.message);
                                return;
                            }
                            await refresh();
                        },
                    },
                ],
            );
            return;
        }

        confirmAction(
            'Disconnect Bank',
            `Disconnect ${conn.institution_name ?? 'this connection'}?\n\nYour past transactions stay in Stash, but new ones will stop syncing.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Disconnect',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await disconnectBankConnection(conn.id);
                            await refresh();
                        } catch (err) {
                            const msg = err instanceof Error ? err.message : 'Disconnect failed.';
                            Alert.alert('Disconnect Failed', msg);
                        }
                    },
                },
            ],
        );
    };

    const renderConnection = ({ item: conn }: { item: BankConnection }) => {
        const connAccounts = accounts.filter(a => a.connection_id === conn.id);
        const currency = connAccounts[0]?.currency ?? 'GBP';
        const isManualConnection = conn.provider === 'manual';

        const cashAccounts = connAccounts.filter(a => !isCreditCard(a));
        const cardAccounts = connAccounts.filter(a => isCreditCard(a));
        // Monzo (and similar Open Banking providers) expose savings "pots" as
        // separate SAVINGS-type accounts. Splitting the count makes the
        // subtitle read "1 account · 3 pots" instead of the confusing
        // "4 accounts" — see M4 of the 2026-05-19 audit.
        const mainAccounts = cashAccounts.filter(a => a.account_type === 'TRANSACTION');
        const potAccounts = cashAccounts.filter(a => a.account_type === 'SAVINGS');
        const accountLabel = (() => {
            const main = mainAccounts.length;
            const pots = potAccounts.length;
            if (main === 0 && pots === 0) return `${cashAccounts.length} account${cashAccounts.length === 1 ? '' : 's'}`;
            if (pots === 0) return `${main} account${main === 1 ? '' : 's'}`;
            if (main === 0) return `${pots} pot${pots === 1 ? '' : 's'}`;
            return `${main} account${main === 1 ? '' : 's'} · ${pots} pot${pots === 1 ? '' : 's'}`;
        })();
        const cashSumMinor = cashAccounts.reduce((sum, a) => sum + (a.balance_minor ?? 0), 0);
        const debtSumMinor = cardAccounts.reduce((sum, a) => sum + (a.balance_minor ?? 0), 0);

        const isSyncing = syncingId === conn.id || conn.sync_in_progress;

        const consentExpiry = conn.consent_expires_at ? new Date(conn.consent_expires_at) : null;
        const consentExpiringSoon = consentExpiry &&
            (consentExpiry.getTime() - Date.now() < 7 * 86400 * 1000);

        return (
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    {conn.institution_logo_url ? (
                        <Image source={{ uri: conn.institution_logo_url }} style={styles.logo} />
                    ) : isManualConnection ? (
                        <View style={[styles.logo, styles.logoFallback]}>
                            <CreditCard size={20} color={COLORS.emerald} />
                        </View>
                    ) : (
                        <View style={[styles.logo, styles.logoFallback]}>
                            <Building2 size={20} color={COLORS.emerald} />
                        </View>
                    )}
                    <View style={{ flex: 1 }}>
                        <Text style={styles.bankName}>
                            {isManualConnection ? 'Manual cards' : conn.institution_name ?? 'Connected Bank'}
                        </Text>
                        {cashAccounts.length > 0 && cardAccounts.length > 0 ? (
                            <View style={styles.summaryChipRow}>
                                <Text style={styles.cashChip}>
                                    Cash {formatBalance(cashSumMinor, currency)}
                                    {' · '}
                                    {accountLabel}
                                </Text>
                                <Text style={styles.debtChip}>
                                    Debt {formatBalance(debtSumMinor, currency)}
                                    {' · '}
                                    {cardAccounts.length} card{cardAccounts.length === 1 ? '' : 's'}
                                </Text>
                            </View>
                        ) : cashAccounts.length > 0 ? (
                            <View style={styles.summaryChipRow}>
                                <Text style={styles.cashChip}>
                                    Cash {formatBalance(cashSumMinor, currency)}
                                    {' · '}
                                    {accountLabel}
                                </Text>
                            </View>
                        ) : cardAccounts.length > 0 ? (
                            <View style={styles.summaryChipRow}>
                                <Text style={styles.debtChip}>
                                    Debt {formatBalance(debtSumMinor, currency)}
                                    {' · '}
                                    {cardAccounts.length} card{cardAccounts.length === 1 ? '' : 's'}
                                </Text>
                            </View>
                        ) : (
                            <Text style={styles.bankSub}>
                                0 accounts
                            </Text>
                        )}
                    </View>
                    {isManualConnection ? null : isSyncing ? (
                        <ActivityIndicator color={COLORS.emerald} size="small" />
                    ) : (
                        <Pressable onPress={() => handleSync(conn.id)} hitSlop={10} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Sync bank connection">
                            <RefreshCw size={18} color={COLORS.textMuted} />
                        </Pressable>
                    )}
                </View>

                {!isManualConnection && conn.status === 'expired' && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.amber} />
                        <Text style={styles.warningText}>Consent expired — reconnect to keep syncing.</Text>
                    </View>
                )}
                {!isManualConnection && conn.status === 'error' && conn.last_error && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.rose} />
                        <Text style={styles.warningText} numberOfLines={2}>
                            Last sync failed: {conn.last_error}
                        </Text>
                    </View>
                )}
                {!isManualConnection && consentExpiringSoon && conn.status === 'active' && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.amber} />
                        <Text style={styles.warningText}>
                            Bank consent expires {consentExpiry!.toLocaleDateString('en-GB')}. Reconnect to renew.
                        </Text>
                    </View>
                )}

                {connAccounts.map(a =>
                    isCreditCard(a) ? (
                        <CreditCardRow
                            key={a.id}
                            account={a}
                            onPress={() => router.push(`/credit-card/${a.id}` as Href)}
                        />
                    ) : (
                        <View key={a.id} style={styles.accountRow}>
                            <View>
                                <Text style={styles.accountName}>{a.account_name ?? 'Account'}</Text>
                                <Text style={styles.accountSub}>
                                    {a.account_type ?? '—'}
                                    {a.account_number_last4 ? ` · ••${a.account_number_last4}` : ''}
                                </Text>
                            </View>
                            <Text style={styles.accountBalance}>
                                {formatBalance(a.balance_minor, a.currency)}
                            </Text>
                        </View>
                    ),
                )}

                <Pressable onPress={() => handleDisconnect(conn)} style={styles.disconnectBtn} hitSlop={6}>
                    <Trash2 size={14} color={COLORS.rose} />
                    <Text style={styles.disconnectText}>{isManualConnection ? 'Remove manual cards' : 'Disconnect'}</Text>
                </Pressable>

                {!isManualConnection && conn.last_synced_at && (
                    <Text style={styles.metaText}>
                        Last synced {timeAgo(new Date(conn.last_synced_at))}
                    </Text>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack('/' as Href)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Connected Accounts</Text>
                <View style={{ width: 24 }} />
            </View>

            {cardAccounts.length > 0 && cardsAtGlance ? (
                <CardsAtGlance
                    cardCount={cardAccounts.length}
                    currency={cardCurrency}
                    stats={cardsAtGlance}
                />
            ) : null}

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            ) : (
                <FlatList
                    data={connections}
                    keyExtractor={c => c.id}
                    renderItem={renderConnection}
                    contentContainerStyle={[
                        styles.listContent,
                        cardAccounts.length > 0 && cardsAtGlance ? styles.listContentAfterGlance : null,
                    ]}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={refresh}
                            tintColor={COLORS.emerald}
                        />
                    }
                    ListHeaderComponent={
                        connections.some(c => c.provider === 'truelayer' && c.status === 'active') ? (
                            <View style={styles.syncCadenceBanner}>
                                <Info size={14} color={COLORS.textMuted} />
                                <Text style={styles.syncCadenceText}>
                                    New transactions from your bank usually appear within 10–60 min. Open Banking refreshes on a polling cadence — pulling to refresh here doesn't force your bank to push fresh data.
                                </Text>
                            </View>
                        ) : null
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Building2 size={48} color={COLORS.textMuted} />
                            <Text style={styles.emptyTitle}>No banks connected</Text>
                            <Text style={styles.emptyBody}>
                                Link your bank to auto-import balances and transactions in real time.
                            </Text>
                        </View>
                    }
                    ListFooterComponent={
                        <View style={styles.footerActions}>
                            {isBankLinkingEnabled() ? (
                                <Pressable
                                    onPress={handleConnect}
                                    disabled={connecting}
                                    style={[styles.connectBtn, connecting && { opacity: 0.6 }]}
                                >
                                    {connecting ? (
                                        <Loader size={18} color={COLORS.bg} />
                                    ) : (
                                        <LinkIcon size={18} color={COLORS.bg} />
                                    )}
                                    <Text style={styles.connectBtnText}>
                                        {connecting ? 'Opening secure browser…' : 'Connect a bank'}
                                    </Text>
                                </Pressable>
                            ) : (
                                <View style={styles.connectBtnDisabled} accessibilityRole="text">
                                    <LinkIcon size={18} color={COLORS.textMuted} />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.connectBtnDisabledTitle}>
                                            Bank linking — coming soon
                                        </Text>
                                        <Text style={styles.connectBtnDisabledBody}>
                                            We're finalising our Open Banking approval with TrueLayer. In the meantime, you can track cards + accounts manually below.
                                        </Text>
                                    </View>
                                </View>
                            )}
                            <Pressable
                                onPress={() => router.push('/credit-card/manual/new' as Href)}
                                style={styles.manualCardBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Track a card manually"
                            >
                                <CreditCard size={18} color={COLORS.emerald} />
                                <Text style={styles.manualCardBtnText}>Track a card manually</Text>
                            </Pressable>
                            <Pressable
                                onPress={() => router.push('/manual-bank/new' as Href)}
                                style={styles.manualCardBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Add a bank account manually"
                            >
                                <Building2 size={18} color={COLORS.emerald} />
                                <Text style={styles.manualCardBtnText}>Add bank account manually</Text>
                            </Pressable>
                            <View style={styles.securityFooter}>
                                <Text style={styles.securityFooterText}>
                                    🔒 Bank linking goes through TrueLayer (FCA-authorised). Tokens are AES-256 encrypted at rest. We never see your bank password.
                                </Text>
                            </View>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}

function CardsAtGlance(props: {
    cardCount: number;
    currency: string;
    stats: CardsAtGlanceStats;
}) {
    const { cardCount, currency, stats } = props;
    const topCategory = stats.topCategory;
    const topMerchant = stats.topMerchant;
    const categoryColor = topCategory ? CATEGORY_COLORS[topCategory.name] ?? COLORS.emerald : COLORS.emerald;
    const categoryEmoji = topCategory ? CATEGORY_EMOJIS[topCategory.name] ?? CATEGORY_EMOJIS.Other : CATEGORY_EMOJIS.Other;

    return (
        <View style={styles.cardsGlance}>
            <View style={styles.cardsGlanceHeader}>
                <Text style={styles.cardsGlanceTitle}>CARDS AT A GLANCE</Text>
                <Text style={styles.cardsGlancePill}>30 days</Text>
            </View>

            {stats.totalSpendMinor === 0 ? (
                <Text style={styles.cardsGlanceEmpty}>No card spend yet in the last 30 days.</Text>
            ) : (
                <>
                    <Text style={styles.cardsGlanceSpend}>
                        {formatWholeCurrency(stats.totalSpendMinor, currency)} spent across {cardCount} card{cardCount === 1 ? '' : 's'}
                    </Text>

                    <View style={styles.cardsGlanceBreakdown}>
                        {topCategory ? (
                            <View style={styles.cardsGlanceRow}>
                                <Text style={styles.cardsGlanceLabel}>Top category</Text>
                                <Text style={[styles.cardsGlanceValue, { color: categoryColor }]}>
                                    {categoryEmoji} {topCategory.name} {formatWholeCurrency(topCategory.amountMinor, currency)}
                                </Text>
                            </View>
                        ) : null}
                        {topMerchant ? (
                            <View style={styles.cardsGlanceRow}>
                                <Text style={styles.cardsGlanceLabel}>Top merchant</Text>
                                <Text style={styles.cardsGlanceValue}>
                                    {topMerchant.name} {formatWholeCurrency(topMerchant.amountMinor, currency)}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    <Text style={styles.cardsGlanceHint}>
                        Manage cards / scroll down
                        {stats.txCount > 0 ? ` · ${stats.txCount} transaction${stats.txCount === 1 ? '' : 's'}` : ''}
                    </Text>
                </>
            )}
        </View>
    );
}

function CreditCardRow(props: { account: BankAccount; onPress: () => void }) {
    const { account: a, onPress } = props;
    const util = creditUtilization(a);
    const pct = util != null ? Math.round(util * 100) : null;
    const brand = networkBadge(a.card_network);
    const displayName = a.card_name
        ? a.card_name.toUpperCase()
        : (a.account_name ?? 'Credit card');

    const dueInfo = formatDuePhrase(a.payment_due_date);
    let pillTone: 'gray' | 'amber' | 'rose' = 'gray';
    if (dueInfo) {
        pillTone = dueInfo.tone;
    }

    const pillBg =
        pillTone === 'rose' ? '#EF444433' : pillTone === 'amber' ? '#F59E0B33' : '#37415166';
    const pillTextColor =
        pillTone === 'rose' ? COLORS.rose : pillTone === 'amber' ? COLORS.amber : COLORS.textMuted;

    const stmtParts: string[] = [];
    stmtParts.push('Statement');
    if (a.last_statement_balance_minor != null) {
        stmtParts.push(formatBalance(a.last_statement_balance_minor, a.currency));
    }
    if (dueInfo) {
        stmtParts.push(`due ${dueInfo.dateLabel} (${dueInfo.relative})`);
    }
    const statementLabel = stmtParts.length > 1 ? stmtParts.join(' · ') : '';

    const showStatementPill = statementLabel !== '' || dueInfo != null;

    return (
        <Pressable onPress={onPress} style={styles.creditCardSurface}>
            <View style={styles.cardBrandRow}>
                {brand ? (
                    <View style={[styles.cardBrand, { backgroundColor: `${brand.color}22` }]}>
                        <Text style={[styles.cardBrandText, { color: brand.color }]}>{brand.label}</Text>
                    </View>
                ) : (
                    <View style={[styles.cardBrand, { backgroundColor: COLORS.border }]}>
                        <CreditCard size={16} color={COLORS.textMuted} />
                    </View>
                )}
                <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                        {displayName}
                    </Text>
                    <Text style={styles.cardLast4}>
                        {a.account_number_last4 ? `•••• ${a.account_number_last4}` : ''}
                    </Text>
                </View>
            </View>

            <View style={styles.cardKV}>
                <Text style={styles.cardLabel}>Balance</Text>
                <Text style={styles.cardValue}>{formatBalance(a.balance_minor, a.currency)}</Text>
            </View>

            <View style={styles.utilRow}>
                <View style={styles.utilBarTrack}>
                    <View
                        style={[
                            styles.utilBarFill,
                            util != null
                                ? {
                                    width: `${Math.min(100, util * 100)}%`,
                                    backgroundColor: utilBarColor(util),
                                }
                                : { width: 0 },
                        ]}
                    />
                </View>
                <Text style={styles.utilPctText}>{pct != null ? `${pct}%` : '—'}</Text>
            </View>

            <View style={styles.cardKV}>
                <Text style={styles.cardLabel}>Available</Text>
                <Text style={styles.cardValue}>
                    {a.available_credit_minor != null && a.credit_limit_minor != null
                        ? `${formatBalance(a.available_credit_minor, a.currency)} of ${formatBalance(
                            a.credit_limit_minor,
                            a.currency,
                        )}`
                        : a.credit_limit_minor != null
                            ? formatBalance(a.credit_limit_minor, a.currency)
                            : '—'}
                </Text>
            </View>

            {showStatementPill ? (
                <View style={[styles.statementPill, { backgroundColor: pillBg }]}>
                    <Text style={[styles.statementPillText, { color: pillTextColor }]} numberOfLines={2}>
                        {statementLabel ||
                            (dueInfo ? `Due ${dueInfo.dateLabel} (${dueInfo.relative})` : '')}
                    </Text>
                </View>
            ) : null}
        </Pressable>
    );
}

function timeAgo(d: Date): string {
    const diff = Date.now() - d.getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    return d.toLocaleDateString('en-GB');
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border,
    },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    listContent: { padding: 16, paddingBottom: 32 },
    listContentAfterGlance: { paddingTop: 0 },
    emptyState: { alignItems: 'center', paddingVertical: 64, gap: 12 },
    emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    emptyBody: { color: COLORS.textMuted, fontSize: 14, textAlign: 'center', maxWidth: 280, lineHeight: 20 },
    card: {
        backgroundColor: COLORS.surface, borderRadius: 16, padding: 16, marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
    logo: { width: 36, height: 36, borderRadius: 8, backgroundColor: COLORS.surfaceAlt },
    logoFallback: { alignItems: 'center', justifyContent: 'center' },
    bankName: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
    bankSub: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    iconBtn: { padding: 4 },
    warning: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: COLORS.surfaceAlt, padding: 10, borderRadius: 8, marginBottom: 8,
    },
    warningText: { color: COLORS.textMuted, fontSize: 12, flex: 1 },
    accountRow: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border,
    },
    accountName: { color: COLORS.text, fontSize: 14 },
    accountSub: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
    accountBalance: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    disconnectBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 6,
        marginTop: 12, alignSelf: 'flex-start',
    },
    disconnectText: { color: COLORS.rose, fontSize: 12, fontWeight: '500' },
    metaText: { color: COLORS.textMuted, fontSize: 11, marginTop: 8 },
    connectBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: COLORS.emerald, padding: 16, borderRadius: 12, marginTop: 8,
    },
    connectBtnText: { color: COLORS.bg, fontSize: 15, fontWeight: '600' },
    connectBtnDisabled: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 12,
        backgroundColor: '#1E293B', padding: 16, borderRadius: 12, marginTop: 8,
        borderWidth: 1, borderColor: '#334155',
    },
    connectBtnDisabledTitle: {
        color: COLORS.text, fontSize: 14, fontWeight: '600', marginBottom: 4,
    },
    connectBtnDisabledBody: {
        color: COLORS.textMuted, fontSize: 12, lineHeight: 16,
    },
    footerActions: {
        gap: 10,
    },
    manualCardBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: '#10B98166',
        backgroundColor: '#10B98114',
        padding: 16,
        borderRadius: 12,
    },
    manualCardBtnText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontWeight: '600',
    },
    securityFooter: {
        marginTop: 12,
        paddingHorizontal: 8,
    },
    securityFooterText: {
        color: COLORS.textMuted,
        fontSize: 11,
        lineHeight: 16,
        textAlign: 'center',
    },
    syncCadenceBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: 'rgba(148, 163, 184, 0.08)',
        borderColor: 'rgba(148, 163, 184, 0.2)',
        borderWidth: 1,
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 14,
    },
    syncCadenceText: {
        flex: 1,
        color: COLORS.textMuted,
        fontSize: 12,
        lineHeight: 17,
    },

    summaryChipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 2,
        alignItems: 'center',
    },
    cashChip: { color: COLORS.textMuted, fontSize: 12 },
    debtChip: { color: COLORS.rose, fontSize: 12 },

    cardsGlance: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        padding: 16,
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 12,
    },
    cardsGlanceHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    cardsGlanceTitle: {
        color: COLORS.textMuted,
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.8,
    },
    cardsGlancePill: {
        color: COLORS.textMuted,
        fontSize: 11,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: COLORS.border,
        overflow: 'hidden',
    },
    cardsGlanceSpend: {
        color: COLORS.text,
        fontSize: 24,
        fontWeight: '700',
        marginBottom: 18,
    },
    cardsGlanceEmpty: {
        color: COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
    },
    cardsGlanceBreakdown: { gap: 8, marginBottom: 16 },
    cardsGlanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    cardsGlanceLabel: { color: COLORS.textMuted, fontSize: 13 },
    cardsGlanceValue: {
        color: COLORS.text,
        fontSize: 13,
        fontWeight: '600',
        flexShrink: 1,
        textAlign: 'right',
    },
    cardsGlanceHint: { color: COLORS.textMuted, fontSize: 12 },

    creditCardSurface: {
        backgroundColor: CARD_SURFACE,
        borderRadius: 12,
        padding: 12,
        marginTop: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: COLORS.border,
    },
    cardBrandRow: { flexDirection: 'row', alignItems: 'flex-start' },
    cardBrand: {
        minWidth: 44,
        height: 28,
        borderRadius: 6,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
    },
    cardBrandText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
    cardTitle: { color: COLORS.text, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
    cardLast4: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
    cardKV: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 10,
    },
    cardLabel: { color: COLORS.textMuted, fontSize: 12 },
    cardValue: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
    utilRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
    utilBarTrack: {
        flex: 1,
        height: 6,
        borderRadius: 3,
        backgroundColor: COLORS.border,
        overflow: 'hidden',
    },
    utilBarFill: { height: 6, borderRadius: 3 },
    utilPctText: { color: COLORS.textMuted, fontSize: 12, minWidth: 36, textAlign: 'right' },
    statementPill: {
        alignSelf: 'flex-start',
        marginTop: 12,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
    },
    statementPillText: { fontSize: 11, lineHeight: 15 },
});
// app/connected-accounts.tsx
//
// Connected Accounts settings screen. Lists active TrueLayer (and future
// provider) connections, lets users add a new bank, manually re-sync, or
// disconnect.

import { Stack, useRouter } from 'expo-router';
import {
    AlertCircle,
    ArrowLeft,
    Building2,
    Link as LinkIcon,
    Loader,
    RefreshCw,
    Trash2,
} from 'lucide-react-native';
import { useState } from 'react';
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
import { useBankConnections } from '../hooks/useBankConnections';
import {
    BankConnection,
    BankConnectError,
    connectTrueLayer,
    disconnectBankConnection,
    formatBalance,
    syncBankConnections,
} from '../lib/banking/trueLayer';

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
            Alert.alert(
                'Bank Connected',
                `${result.institutionName} linked with ${result.accountCount} account${result.accountCount === 1 ? '' : 's'}.`,
            );
        } catch (err) {
            if (err instanceof BankConnectError) {
                if (err.code === 'cancelled') {
                    // User cancelled — silent.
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
                Alert.alert('Connection Failed', 'An unexpected error occurred.');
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
        Alert.alert(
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
        const totalBalanceMinor = connAccounts.reduce(
            (sum, a) => sum + (a.balance_minor ?? 0), 0,
        );
        const currency = connAccounts[0]?.currency ?? 'GBP';
        const isSyncing = syncingId === conn.id || conn.sync_in_progress;

        const consentExpiry = conn.consent_expires_at ? new Date(conn.consent_expires_at) : null;
        const consentExpiringSoon = consentExpiry &&
            (consentExpiry.getTime() - Date.now() < 7 * 86400 * 1000);

        return (
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    {conn.institution_logo_url ? (
                        <Image source={{ uri: conn.institution_logo_url }} style={styles.logo} />
                    ) : (
                        <View style={[styles.logo, styles.logoFallback]}>
                            <Building2 size={20} color={COLORS.emerald} />
                        </View>
                    )}
                    <View style={{ flex: 1 }}>
                        <Text style={styles.bankName}>{conn.institution_name ?? 'Connected Bank'}</Text>
                        <Text style={styles.bankSub}>
                            {connAccounts.length} account{connAccounts.length === 1 ? '' : 's'} · {formatBalance(totalBalanceMinor, currency)}
                        </Text>
                    </View>
                    {isSyncing ? (
                        <ActivityIndicator color={COLORS.emerald} size="small" />
                    ) : (
                        <Pressable onPress={() => handleSync(conn.id)} hitSlop={10} style={styles.iconBtn}>
                            <RefreshCw size={18} color={COLORS.textMuted} />
                        </Pressable>
                    )}
                </View>

                {conn.status === 'expired' && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.amber} />
                        <Text style={styles.warningText}>Consent expired — reconnect to keep syncing.</Text>
                    </View>
                )}
                {conn.status === 'error' && conn.last_error && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.rose} />
                        <Text style={styles.warningText} numberOfLines={2}>
                            Last sync failed: {conn.last_error}
                        </Text>
                    </View>
                )}
                {consentExpiringSoon && conn.status === 'active' && (
                    <View style={styles.warning}>
                        <AlertCircle size={14} color={COLORS.amber} />
                        <Text style={styles.warningText}>
                            Bank consent expires {consentExpiry!.toLocaleDateString('en-GB')}. Reconnect to renew.
                        </Text>
                    </View>
                )}

                {connAccounts.map(a => (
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
                ))}

                <Pressable onPress={() => handleDisconnect(conn)} style={styles.disconnectBtn} hitSlop={6}>
                    <Trash2 size={14} color={COLORS.rose} />
                    <Text style={styles.disconnectText}>Disconnect</Text>
                </Pressable>

                {conn.last_synced_at && (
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
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Connected Accounts</Text>
                <View style={{ width: 24 }} />
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator color={COLORS.emerald} size="large" />
                </View>
            ) : (
                <FlatList
                    data={connections}
                    keyExtractor={c => c.id}
                    renderItem={renderConnection}
                    contentContainerStyle={styles.listContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={refresh}
                            tintColor={COLORS.emerald}
                        />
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
                    }
                />
            )}
        </SafeAreaView>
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
});

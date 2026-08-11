// app/split-bill/index.tsx
//
// List view of split bills the user is creator of OR participant in.

import { Stack, useFocusEffect, useRouter } from 'expo-router';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Clock,
    Crown,
    HandCoins,
    Plus,
    Receipt,
    ScanLine,
    Users,
} from 'lucide-react-native';
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useProStatus } from '../../context/ProStatusContext';
import { useSplitBills } from '../../hooks/useSplitBills';
import { formatSplitAmount, SplitBill } from '../../lib/splitBill';
import { safeGoBack } from '../../lib/navigation';
import { supabase } from '../../lib/supabase';
import { useCallback, useEffect, useState } from 'react';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B',
};

export default function SplitBillsListScreen() {
    const router = useRouter();
    const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
    const { bills, participantsByBill, loading, refreshing, refresh } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [joinCode, setJoinCode] = useState('');

    // Creating and settling a split bill is FREE. Only the AI receipt-scan is Pro.
    const handleCreatePress = () => {
        router.push('/split-bill/create');
    };

    // An IOU is just a one-person split bill — same table, same settle sheet,
    // same payment history. This is only a shorter road to it.
    const handleIouPress = () => {
        router.push('/split-bill/iou' as any);
    };

    // viewerIsPro reads `false` while entitlement is still loading — only a
    // resolved false may show the Pro markers or open the paywall.
    const scanLockedForViewer = !viewerIsPro && !proStatusLoading;

    const handleScanPress = () => {
        // While entitlement is loading, do nothing — the next tap (or this
        // one, once resolved) goes through.
        if (proStatusLoading) return;
        if (!viewerIsPro) {
            openPaywall('scanReceipt');
            return;
        }
        router.push('/split-bill/scan' as any);
    };

    useEffect(() => {
        supabase.auth.getUser().then(({ data: { user } }) => setViewerId(user?.id ?? null));
    }, []);

    // Refetch whenever the list screen regains focus so a bill deleted from
    // the detail screen doesn't linger after back-navigation.
    useFocusEffect(
        useCallback(() => {
            refresh();
        }, [refresh]),
    );

    const handleJoin = () => {
        const code = joinCode.trim().toUpperCase();
        if (code.length < 4) {
            Alert.alert('Enter a code', 'Paste the invite code your friend sent.');
            return;
        }
        router.push(`/join-split/${code}` as any);
    };

    const renderBill = ({ item: bill }: { item: SplitBill }) => {
        const parts = participantsByBill[bill.id] ?? [];
        const paidCount = parts.filter((p) => p.status === 'paid').length;
        const isCreator = viewerId === bill.creator_id;
        const myRow = parts.find((p) => p.user_id === viewerId);

        return (
            <Pressable
                style={styles.card}
                onPress={() => router.push(`/split-bill/${bill.id}`)}
            >
                <View style={styles.cardHeader}>
                    <Receipt size={18} color={C.emerald} />
                    <Text style={styles.cardTitle} numberOfLines={1}>{bill.title}</Text>
                    {bill.status === 'completed' ? (
                        <CheckCircle2 size={16} color={C.emerald} />
                    ) : (
                        <Clock size={16} color={C.amber} />
                    )}
                </View>
                <Text style={styles.cardTotal}>{formatSplitAmount(bill.total_amount, bill.currency)}</Text>
                <View style={styles.cardMeta}>
                    <View style={styles.metaRow}>
                        <Users size={12} color={C.muted} />
                        <Text style={styles.metaText}>{paidCount} of {parts.length} paid</Text>
                    </View>
                    {!isCreator && myRow && (
                        <Text style={styles.youOwe}>
                            You owe {formatSplitAmount(myRow.amount_owed, bill.currency)} · {myRow.status}
                        </Text>
                    )}
                </View>
            </Pressable>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack('/')}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Split Bills</Text>
                <View style={styles.headerActions}>
                    <Pressable
                        onPress={handleScanPress}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={scanLockedForViewer ? 'Scan a receipt (Stash Pro)' : 'Scan a receipt'}
                        style={styles.headerCreate}
                    >
                        <ScanLine size={22} color={C.emerald} />
                        {scanLockedForViewer && <Crown size={13} color="#FBBF24" fill="#FBBF24" />}
                    </Pressable>
                    <Pressable
                        onPress={handleCreatePress}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Create split bill"
                        style={styles.headerCreate}
                    >
                        <Plus size={24} color={C.emerald} />
                    </Pressable>
                </View>
            </View>

            {loading ? (
                <View style={styles.center}><ActivityIndicator color={C.emerald} size="large" /></View>
            ) : (
                <FlatList
                    data={bills}
                    keyExtractor={(b) => b.id}
                    renderItem={renderBill}
                    contentContainerStyle={styles.list}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.emerald} />}
                    ListHeaderComponent={
                        <View>
                        {/* People-first cut of the same data — "who owes who"
                            rather than "what did we split". */}
                        <Pressable
                            onPress={() => router.push('/split-bill/debts' as any)}
                            style={styles.iouCard}
                            accessibilityRole="button"
                            accessibilityLabel="See who owes who"
                        >
                            <Users size={18} color={C.emerald} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.iouTitle}>Who owes who</Text>
                                <Text style={styles.iouSub}>
                                    Net balance per friend, across every bill and IOU.
                                </Text>
                            </View>
                            <ArrowRight size={16} color={C.muted} />
                        </Pressable>
                        <Pressable
                            onPress={handleIouPress}
                            style={styles.iouCard}
                            accessibilityRole="button"
                            accessibilityLabel="Add a quick IOU"
                        >
                            <HandCoins size={18} color={C.emerald} />
                            <View style={{ flex: 1 }}>
                                <Text style={styles.iouTitle}>Quick IOU</Text>
                                {/* No hardcoded currency in copy — this screen
                                    serves every storefront. */}
                                <Text style={styles.iouSub}>
                                    One friend, one amount. Settle it in parts later.
                                </Text>
                            </View>
                            <ArrowRight size={16} color={C.muted} />
                        </Pressable>
                        <View style={styles.joinCard}>
                            <Text style={styles.joinLabel}>Have an invite code?</Text>
                            <View style={styles.joinRow}>
                                <TextInput
                                    style={styles.joinInput}
                                    value={joinCode}
                                    onChangeText={(v) => setJoinCode(v.toUpperCase())}
                                    placeholder="e.g. 8X57U7"
                                    placeholderTextColor={C.muted}
                                    autoCapitalize="characters"
                                    autoCorrect={false}
                                    maxLength={10}
                                    returnKeyType="go"
                                    onSubmitEditing={handleJoin}
                                />
                                <Pressable
                                    style={[styles.joinBtn, joinCode.trim().length < 4 && { opacity: 0.5 }]}
                                    onPress={handleJoin}
                                    disabled={joinCode.trim().length < 4}
                                    accessibilityRole="button"
                                    accessibilityLabel="Join split bill with this code"
                                >
                                    <Text style={styles.joinBtnText}>Join</Text>
                                    <ArrowRight size={14} color={C.bg} />
                                </Pressable>
                            </View>
                        </View>
                        </View>
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Receipt size={48} color={C.muted} />
                            <Text style={styles.emptyTitle}>No split bills yet</Text>
                            <Text style={styles.emptyBody}>
                                Split a dinner, rent, or trip cost across friends. Each person pays their share via bank transfer or marks paid in cash.
                            </Text>
                            <Pressable
                                onPress={handleCreatePress}
                                style={styles.emptyBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Create your first split bill"
                            >
                                <Text style={styles.emptyBtnText}>Create your first split bill</Text>
                            </Pressable>
                            <Pressable
                                onPress={handleScanPress}
                                style={[styles.emptyBtn, styles.emptyBtnOutline]}
                                accessibilityRole="button"
                                accessibilityLabel={scanLockedForViewer ? 'Scan a receipt (Stash Pro)' : 'Scan a receipt'}
                            >
                                <ScanLine size={15} color={C.emerald} />
                                <Text style={[styles.emptyBtnText, { color: C.emerald }]}>Scan a receipt</Text>
                                {scanLockedForViewer && <Text style={[styles.emptyBtnPro, { color: C.emerald, backgroundColor: 'rgba(16,185,129,0.15)' }]}>Pro</Text>}
                            </Pressable>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    list: { padding: 16, paddingBottom: 32 },
    card: {
        backgroundColor: C.surface, borderRadius: 14, padding: 16, marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    cardTitle: { color: C.text, fontSize: 15, fontWeight: '600', flex: 1 },
    cardTotal: { color: C.text, fontSize: 22, fontWeight: '700' },
    cardMeta: { marginTop: 8, gap: 4 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    metaText: { color: C.muted, fontSize: 12 },
    youOwe: { color: C.amber, fontSize: 12, fontWeight: '500' },
    emptyState: { alignItems: 'center', paddingVertical: 64, gap: 12, paddingHorizontal: 32 },
    emptyTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    emptyBody: { color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 20 },
    emptyBtn: {
        flexDirection: 'row', alignItems: 'center', gap: 8,
        backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8,
    },
    emptyBtnText: { color: C.bg, fontSize: 14, fontWeight: '600' },
    emptyBtnPro: {
        color: C.bg, fontSize: 11, fontWeight: '800', letterSpacing: 0.5,
        backgroundColor: 'rgba(0,0,0,0.12)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden',
    },
    emptyBtnOutline: {
        backgroundColor: 'transparent', borderWidth: 1.5, borderColor: C.emerald,
    },
    headerCreate: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    joinCard: {
        backgroundColor: 'rgba(16, 185, 129, 0.07)',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.22)',
        padding: 14,
        marginBottom: 16,
    },
    iouCard: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: C.surface,
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: C.border,
        padding: 14,
        marginBottom: 12,
    },
    iouTitle: { color: C.text, fontSize: 15, fontWeight: '600' },
    iouSub: { color: C.muted, fontSize: 12, marginTop: 2 },
    joinLabel: { color: C.muted, fontSize: 12, marginBottom: 8 },
    joinRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    joinInput: {
        flex: 1,
        backgroundColor: C.bg,
        color: C.text,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 16,
        letterSpacing: 3,
        fontWeight: '700',
        borderWidth: 1,
        borderColor: C.border,
    },
    joinBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: C.emerald,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 10,
    },
    joinBtnText: { color: C.bg, fontSize: 14, fontWeight: '700' },
});

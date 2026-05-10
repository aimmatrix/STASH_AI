// app/split-bill/index.tsx
//
// List view of split bills the user is creator of OR participant in.

import { Stack, useRouter } from 'expo-router';
import {
    ArrowLeft,
    CheckCircle2,
    Clock,
    Plus,
    Receipt,
    Users,
} from 'lucide-react-native';
import {
    ActivityIndicator,
    FlatList,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSplitBills } from '../../hooks/useSplitBills';
import { formatSplitAmount, SplitBill } from '../../lib/splitBill';
import { supabase } from '../../lib/supabase';
import { useEffect, useState } from 'react';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B',
};

export default function SplitBillsListScreen() {
    const router = useRouter();
    const { bills, participantsByBill, loading, refreshing, refresh } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);

    useEffect(() => {
        supabase.auth.getUser().then(({ data: { user } }) => setViewerId(user?.id ?? null));
    }, []);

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
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Split Bills</Text>
                <Pressable onPress={() => router.push('/split-bill/create')} hitSlop={12}>
                    <Plus size={24} color={C.emerald} />
                </Pressable>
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
                    ListEmptyComponent={
                        <View style={styles.emptyState}>
                            <Receipt size={48} color={C.muted} />
                            <Text style={styles.emptyTitle}>No split bills yet</Text>
                            <Text style={styles.emptyBody}>
                                Split a dinner, rent, or trip cost across friends. Each person pays their share via bank transfer or marks paid in cash.
                            </Text>
                            <Pressable
                                onPress={() => router.push('/split-bill/create')}
                                style={styles.emptyBtn}
                            >
                                <Text style={styles.emptyBtnText}>Create your first split bill</Text>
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
    emptyBtn: { backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 8 },
    emptyBtnText: { color: C.bg, fontSize: 14, fontWeight: '600' },
});

// app/split-bill/[id].tsx
//
// Split bill detail: header + per-participant rows with status + actions.
// Creator sees Mark Paid / Cancel; participants see Pay via bank / Mark cash.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowLeft,
    Building2,
    CheckCircle2,
    Copy,
    Share2,
    XCircle,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSplitBills } from '../../hooks/useSplitBills';
import {
    formatSplitAmount,
    markParticipantPaid,
    payParticipantViaBank,
    SplitBill,
    SplitBillParticipant,
} from '../../lib/splitBill';
import { supabase } from '../../lib/supabase';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B', rose: '#EF4444',
};

export default function SplitBillDetailScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const { bills, participantsByBill, refreshing, refresh } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [actingId, setActingId] = useState<string | null>(null);

    useEffect(() => {
        supabase.auth.getUser().then(({ data: { user } }) => setViewerId(user?.id ?? null));
    }, []);

    const bill: SplitBill | undefined = bills.find((b) => b.id === id);
    const participants = id ? (participantsByBill[id] ?? []) : [];
    const isCreator = !!viewerId && bill?.creator_id === viewerId;

    const sharingPayload = bill
        ? `Join my split bill "${bill.title}" on Stash AI:\nstashai://join-split/${bill.invite_code}\n\nOr enter code ${bill.invite_code}`
        : '';

    const handleShare = () => {
        if (!bill) return;
        Share.share({ message: sharingPayload }).catch(() => {});
    };

    const handleCopy = async () => {
        if (!bill) return;
        await Clipboard.setStringAsync(bill.invite_code);
        Alert.alert('Copied', `Invite code ${bill.invite_code} copied to clipboard.`);
    };

    const handleMarkPaid = (p: SplitBillParticipant, method: 'cash' | 'pis') => {
        Alert.alert(
            'Mark paid?',
            `Mark ${p.contact_name}'s share as paid (${method === 'cash' ? 'cash / outside the app' : 'via bank'})?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Mark paid',
                    onPress: async () => {
                        setActingId(p.id);
                        try {
                            await markParticipantPaid({ participantId: p.id, method });
                            await refresh();
                        } catch (err) {
                            Alert.alert('Failed', err instanceof Error ? err.message : 'Try again.');
                        } finally {
                            setActingId(null);
                        }
                    },
                },
            ],
        );
    };

    const handlePayViaBank = async (p: SplitBillParticipant) => {
        setActingId(p.id);
        try {
            const r = await payParticipantViaBank(p.id);
            if (r.state === 'executed' || r.state === 'authorising') {
                Alert.alert('Payment initiated', 'Your bank is processing the transfer. Status will update shortly.');
            } else {
                Alert.alert('Payment status', `Current state: ${r.state}`);
            }
            await refresh();
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'Payment failed.';
            if (msg !== 'Payment cancelled') Alert.alert('Payment Failed', msg);
        } finally {
            setActingId(null);
        }
    };

    if (!bill) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}><ActivityIndicator color={C.emerald} size="large" /></View>
            </SafeAreaView>
        );
    }

    const paidSum = participants
        .filter((p) => p.status === 'paid')
        .reduce((s, p) => s + p.amount_paid, 0);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12}>
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>{bill.title}</Text>
                <Pressable onPress={handleShare} hitSlop={12}>
                    <Share2 size={22} color={C.emerald} />
                </Pressable>
            </View>

            <ScrollView
                contentContainerStyle={styles.body}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.emerald} />}
            >
                <View style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Total</Text>
                    <Text style={styles.summaryAmount}>
                        {formatSplitAmount(bill.total_amount, bill.currency)}
                    </Text>
                    <Text style={styles.summaryProgress}>
                        {formatSplitAmount(paidSum, bill.currency)} collected ·
                        {' '}{participants.filter((p) => p.status === 'paid').length} of {participants.length} paid
                    </Text>
                    <Pressable onPress={handleCopy} style={styles.codeRow} hitSlop={6}>
                        <Text style={styles.codeLabel}>Invite code</Text>
                        <Text style={styles.codeValue}>{bill.invite_code}</Text>
                        <Copy size={14} color={C.muted} />
                    </Pressable>
                </View>

                {participants.map((p) => {
                    const isMine = p.user_id === viewerId;
                    const isLoading = actingId === p.id;

                    return (
                        <View key={p.id} style={styles.partCard}>
                            <View style={styles.partHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.partName}>{p.contact_name}</Text>
                                    <Text style={styles.partMeta}>
                                        {formatSplitAmount(p.amount_owed, bill.currency)} ·
                                        {' '}<Text style={statusColor(p.status)}>{p.status}</Text>
                                    </Text>
                                </View>
                                {p.status === 'paid' && <CheckCircle2 size={20} color={C.emerald} />}
                                {p.status === 'declined' && <XCircle size={20} color={C.rose} />}
                            </View>

                            {p.status !== 'paid' && p.status !== 'declined' && (
                                <View style={styles.actions}>
                                    {(isMine || isCreator) && bill.payee_bank_account_id && isMine && (
                                        <Pressable
                                            style={[styles.actionBtn, styles.actionBtnPrimary, isLoading && { opacity: 0.6 }]}
                                            onPress={() => handlePayViaBank(p)}
                                            disabled={isLoading}
                                        >
                                            {isLoading ? (
                                                <ActivityIndicator size="small" color={C.bg} />
                                            ) : (
                                                <>
                                                    <Building2 size={14} color={C.bg} />
                                                    <Text style={styles.actionBtnPrimaryText}>Pay via bank</Text>
                                                </>
                                            )}
                                        </Pressable>
                                    )}
                                    {(isMine || isCreator) && (
                                        <Pressable
                                            style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                            onPress={() => handleMarkPaid(p, 'cash')}
                                            disabled={isLoading}
                                        >
                                            <Text style={styles.actionBtnText}>Mark paid in cash</Text>
                                        </Pressable>
                                    )}
                                </View>
                            )}
                        </View>
                    );
                })}
            </ScrollView>
        </SafeAreaView>
    );
}

function statusColor(s: SplitBillParticipant['status']) {
    switch (s) {
        case 'paid':     return { color: C.emerald };
        case 'declined': return { color: C.rose };
        case 'accepted': return { color: C.amber };
        default:         return { color: C.muted };
    }
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12, gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600', flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    body: { padding: 16, gap: 12, paddingBottom: 32 },
    summaryCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 18,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    summaryLabel: { color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
    summaryAmount: { color: C.text, fontSize: 32, fontWeight: '700', marginVertical: 4 },
    summaryProgress: { color: C.muted, fontSize: 13 },
    codeRow: {
        flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12,
        paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
    },
    codeLabel: { color: C.muted, fontSize: 12 },
    codeValue: { color: C.emerald, fontSize: 14, fontWeight: '700', letterSpacing: 1 },
    partCard: {
        backgroundColor: C.surface, borderRadius: 12, padding: 14,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    partHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    partName: { color: C.text, fontSize: 15, fontWeight: '600' },
    partMeta: { color: C.muted, fontSize: 12, marginTop: 2 },
    actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    actionBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8,
        borderWidth: 1, borderColor: C.border, flex: 1,
    },
    actionBtnPrimary: { backgroundColor: C.emerald, borderColor: C.emerald },
    actionBtnPrimaryText: { color: C.bg, fontSize: 13, fontWeight: '600' },
    actionBtnText: { color: C.text, fontSize: 13, fontWeight: '500' },
});

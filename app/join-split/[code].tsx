// app/join-split/[code].tsx
//
// Invite landing route — shows a preview of the bill + your share, then
// accept/decline. Reached via stashai://join-split/<CODE> deep link or
// pasting the code into "Join a split bill".

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    formatSplitAmount,
    respondToSplitBill,
    SplitBill,
    SplitBillParticipant,
} from '../../lib/splitBill';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useCurrency } from '../../context/CurrencyContext';
import { convertMajorDebt } from '../../lib/splitBillConversion';
import { supabase } from '../../lib/supabase';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444',
};

export default function JoinSplitScreen() {
    const router = useRouter();
    const { currencyCode } = useCurrency();
    const { code } = useLocalSearchParams<{ code: string }>();
    const [bill, setBill] = useState<SplitBill | null>(null);
    const [openSlots, setOpenSlots] = useState<SplitBillParticipant[]>([]);
    const [pickedSlotId, setPickedSlotId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [acting, setActing] = useState(false);
    const [equivTotal, setEquivTotal] = useState<string | null>(null);
    const [equivSlots, setEquivSlots] = useState<Record<string, string>>({});

    useEffect(() => {
        if (!code) { setLoading(false); return; }
        (async () => {
            const upper = String(code).toUpperCase();
            // RLS on split_bills only lets the creator or already-joined
            // participants SELECT — a brand-new invitee can't see the row.
            // We route through SECURITY DEFINER RPCs (defined in
            // supabase/migrations/20260518040000_split_bill_join_preview.sql)
            // that gate on the invite code rather than auth.uid().
            const { data: previewRows, error: previewErr } = await supabase
                .rpc('get_split_bill_preview', { p_code: upper });
            if (previewErr) {
                console.error('[join-split] preview error', previewErr);
            }
            const billRow = Array.isArray(previewRows) ? previewRows[0] : null;

            if (billRow) {
                setBill(billRow as SplitBill);
                const { data: slotRows, error: slotsErr } = await supabase
                    .rpc('get_split_bill_open_slots', { p_code: upper });
                if (slotsErr) {
                    console.error('[join-split] slots error', slotsErr);
                }
                const pRows = (slotRows ?? []) as SplitBillParticipant[];
                setOpenSlots(pRows);
                if (pRows.length > 0) setPickedSlotId(pRows[0].id);
            }
            setLoading(false);
        })();
    }, [code]);

    /* Convert bill amounts into the viewer’s profile currency when it differs from the bill. */
    useEffect(() => {
        if (!bill) {
            setEquivTotal(null);
            setEquivSlots({});
            return;
        }
        const billCur = (bill.currency || 'GBP').toUpperCase();
        const viewerCur = currencyCode.toUpperCase();
        let cancelled = false;
        setEquivSlots({});

        if (billCur === viewerCur) {
            setEquivTotal(null);
            return;
        }

        (async () => {
            const t = await convertMajorDebt(Number(bill.total_amount), billCur, viewerCur);
            if (!cancelled && t)
                setEquivTotal(`≈ ${formatMoney(t.converted, currencyCode as CurrencyCode)}`);

            const next: Record<string, string> = {};
            for (const p of openSlots) {
                const conv = await convertMajorDebt(Number(p.amount_owed), billCur, viewerCur);
                if (conv && !cancelled)
                    next[p.id] = `≈ ${formatMoney(conv.converted, currencyCode as CurrencyCode)}`;
            }
            if (!cancelled) setEquivSlots(next);
        })();

        return () => {
            cancelled = true;
        };
    }, [bill, openSlots, currencyCode]);

    const respond = async (response: 'accept' | 'decline') => {
        if (!code || !pickedSlotId) {
            Alert.alert('Pick your slot', 'Tap the row that\'s yours first.');
            return;
        }
        setActing(true);
        try {
            const r = await respondToSplitBill({
                inviteCode: String(code).toUpperCase(),
                response,
                participantId: pickedSlotId,
            });
            if (r.status === 'accepted') {
                router.replace(`/split-bill/${r.billId}`);
            } else {
                Alert.alert('Declined', 'You\'re marked as declined on this bill.');
                router.back();
            }
        } catch (err) {
            Alert.alert('Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setActing(false);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Join split bill</Text>
                <View style={{ width: 24 }} />
            </View>

            <View style={styles.body}>
                {loading ? (
                    <ActivityIndicator color={C.emerald} size="large" />
                ) : !bill ? (
                    <View style={styles.center}>
                        <Text style={styles.title}>Bill not found</Text>
                        <Text style={styles.subtitle}>
                            The code <Text style={styles.code}>{String(code).toUpperCase()}</Text> doesn't match an open bill. Double-check the link or ask the creator.
                        </Text>
                    </View>
                ) : (
                    <>
                        <View style={styles.summary}>
                            <Text style={styles.title}>{bill.title}</Text>
                            <Text style={styles.amount}>{formatSplitAmount(bill.total_amount, bill.currency)}</Text>
                            {equivTotal ? (
                                <>
                                    <Text style={styles.equiv}>{equivTotal} in your currency</Text>
                                    <Text style={styles.equivSmall}>
                                        Rate locks in {currencyCode} when you accept.
                                    </Text>
                                </>
                            ) : null}
                        </View>

                        <Text style={styles.label}>Pick your slot</Text>
                        {openSlots.length === 0 ? (
                            <Text style={styles.subtitle}>No open slots remain. Ask the creator to add you.</Text>
                        ) : (
                            openSlots.map((p) => (
                                <Pressable
                                    key={p.id}
                                    style={[styles.slot, pickedSlotId === p.id && styles.slotSelected]}
                                    onPress={() => setPickedSlotId(p.id)}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.slotName}>{p.contact_name}</Text>
                                        {equivSlots[p.id] ? (
                                            <Text style={styles.equivSmall}>{equivSlots[p.id]} for you</Text>
                                        ) : null}
                                    </View>
                                    <Text style={styles.slotAmount}>{formatSplitAmount(p.amount_owed, bill.currency)}</Text>
                                </Pressable>
                            ))
                        )}

                        {openSlots.length > 0 && (
                            <View style={styles.actions}>
                                <Pressable
                                    style={[styles.btnDecline, acting && { opacity: 0.6 }]}
                                    onPress={() => respond('decline')}
                                    disabled={acting}
                                >
                                    <XCircle size={16} color={C.rose} />
                                    <Text style={styles.btnDeclineText}>Decline</Text>
                                </Pressable>
                                <Pressable
                                    style={[styles.btnAccept, acting && { opacity: 0.6 }]}
                                    onPress={() => respond('accept')}
                                    disabled={acting}
                                >
                                    <CheckCircle2 size={16} color={C.bg} />
                                    <Text style={styles.btnAcceptText}>Accept</Text>
                                </Pressable>
                            </View>
                        )}
                    </>
                )}
            </View>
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
    body: { padding: 16, flex: 1, gap: 12 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
    summary: {
        backgroundColor: C.surface, borderRadius: 14, padding: 18,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
        alignItems: 'center', gap: 4,
    },
    title: { color: C.text, fontSize: 17, fontWeight: '600' },
    amount: { color: C.text, fontSize: 28, fontWeight: '700' },
    code: { color: C.emerald, fontFamily: 'Courier', fontWeight: '700' },
    label: { color: C.text, fontSize: 13, fontWeight: '500', marginTop: 8 },
    subtitle: { color: C.muted, fontSize: 13, lineHeight: 18, textAlign: 'center' },
    equiv: { color: C.muted, fontSize: 13, marginTop: 6, textAlign: 'center' },
    equivSmall: { color: C.muted, fontSize: 11, marginTop: 4 },
    slot: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        backgroundColor: C.surface, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: C.border,
    },
    slotSelected: { borderColor: C.emerald, backgroundColor: '#10B98115' },
    slotName: { color: C.text, fontSize: 15 },
    slotAmount: { color: C.text, fontSize: 15, fontWeight: '600' },
    actions: { flexDirection: 'row', gap: 12, marginTop: 12 },
    btnDecline: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.rose,
    },
    btnDeclineText: { color: C.rose, fontSize: 14, fontWeight: '600' },
    btnAccept: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, backgroundColor: C.emerald,
    },
    btnAcceptText: { color: C.bg, fontSize: 14, fontWeight: '700' },
});

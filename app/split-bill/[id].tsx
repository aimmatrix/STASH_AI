// app/split-bill/[id].tsx
//
// Split bill detail: header + per-participant rows with status + actions.
// Creator sees Mark Paid / Cancel; participants see Pay via bank / Mark cash.

import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowLeft,
    Building2,
    CheckCircle2,
    Copy,
    Pencil,
    Share2,
    Trash2,
    XCircle,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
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
import { confirmAction } from '../../lib/webConfirm';
import { useSplitBills } from '../../hooks/useSplitBills';
import {
    formatSplitAmount,
    markParticipantPaid,
    payParticipantViaBank,
    SplitBill,
    SplitBillParticipant,
} from '../../lib/splitBill';
import { supabase } from '../../lib/supabase';
import { resolveDisplayName } from '../../lib/userDisplay';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B', rose: '#EF4444',
};

export default function SplitBillDetailScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();
    const { bills, participantsByBill, loading, refreshing, refresh } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [actingId, setActingId] = useState<string | null>(null);

    useEffect(() => {
        supabase.auth.getUser().then(({ data: { user } }) => setViewerId(user?.id ?? null));
    }, []);

    // Re-fetch every time the screen gains focus so back-navigation after a
    // delete (or any other mutation elsewhere) reflects the current state and
    // doesn't show a deleted bill from stale state.
    useFocusEffect(
        useCallback(() => {
            refresh();
        }, [refresh]),
    );

    const bill: SplitBill | undefined = bills.find((b) => b.id === id);
    const participants = id ? (participantsByBill[id] ?? []) : [];
    const isCreator = !!viewerId && bill?.creator_id === viewerId;

    // Pull nickname/full_name for any linked participants so the latest
    // chosen nickname takes precedence over the denormalized contact_name
    // that was captured at split-bill creation time.
    type ParticipantProfile = { id: string; nickname: string | null; full_name: string | null; username: string | null };
    const [participantProfiles, setParticipantProfiles] = useState<Record<string, ParticipantProfile>>({});
    const participantUserIds = useMemo(
        () => Array.from(new Set(participants.map((p) => p.user_id).filter((uid): uid is string => !!uid))),
        [participants],
    );
    useEffect(() => {
        const missing = participantUserIds.filter((uid) => !participantProfiles[uid]);
        if (missing.length === 0) return;
        let alive = true;
        supabase
            .from('profiles')
            .select('id, nickname, full_name, username')
            .in('id', missing)
            .then(({ data }) => {
                if (!alive || !data) return;
                setParticipantProfiles((prev) => {
                    const next = { ...prev };
                    (data as ParticipantProfile[]).forEach((row) => {
                        next[row.id] = row;
                    });
                    return next;
                });
            });
        return () => {
            alive = false;
        };
    }, [participantUserIds, participantProfiles]);

    const resolveParticipantName = useCallback(
        (p: SplitBillParticipant): string => {
            const profile = p.user_id ? participantProfiles[p.user_id] : undefined;
            // Profile (with nickname) wins over the denormalized contact_name
            // so a nickname change is reflected here without a backfill.
            const fromProfile = resolveDisplayName(profile ?? null, '').trim();
            return fromProfile || p.contact_name;
        },
        [participantProfiles],
    );

    const sharingPayload = bill
        ? `Join my split bill "${bill.title}" on Stash AI:\nstashai://join-split/${bill.invite_code}\n\nOr enter code ${bill.invite_code}`
        : '';

    const handleShare = async () => {
        if (!bill) return;
        // Web's Share is unreliable — fall back to clipboard so the user
        // always gets the invite text without a wedged sheet.
        if (Platform.OS === 'web') {
            try {
                await Clipboard.setStringAsync(sharingPayload);
                Alert.alert('Invite copied', 'Paste it into your group chat.');
            } catch (e) {
                Alert.alert('Could not copy', 'Try the Copy button on the code below.');
            }
            return;
        }
        try { await Share.share({ message: sharingPayload }); } catch {}
    };

    const handleCopy = async () => {
        if (!bill) return;
        await Clipboard.setStringAsync(bill.invite_code);
        Alert.alert('Copied', `Invite code ${bill.invite_code} copied to clipboard.`);
    };

    const handleDelete = () => {
        if (!bill) return;
        const paidCount = participants.filter((p) => p.status === 'paid').length;
        const warning = paidCount > 0
            ? `${paidCount} participant${paidCount === 1 ? ' has' : 's have'} already been marked paid. Deleting will remove that history. Continue?`
            : 'This will remove the bill and all participant rows. This can\'t be undone.';
        confirmAction('Delete this bill?', warning, [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    setActingId('__delete__');
                    // Roll back the wallet bumps that splitbill-create and
                    // splitbill-mark-paid wrote for this bill before we drop
                    // the underlying transactions. Each affected user gets
                    // the negative of every amount we touched.
                    const externalIdsToKill = [
                        `split:${bill.id}:self`,
                        ...participants.map((p) => `split:${p.id}:creator`),
                        ...participants.map((p) => `split:${p.id}:payer`),
                    ];
                    const { data: { user: viewer } } = await supabase.auth.getUser();
                    if (viewer) {
                        const { data: txnsToRollback } = await supabase
                            .from('transactions')
                            .select('user_id, amount')
                            .in('external_id', externalIdsToKill)
                            .eq('user_id', viewer.id);
                        const myDelta = (txnsToRollback ?? []).reduce(
                            (s, t: any) => s + Number(t.amount),
                            0,
                        );
                        if (myDelta !== 0) {
                            const { data: profile } = await supabase
                                .from('profiles')
                                .select('manual_wallet_balance, wallet_balance')
                                .eq('id', viewer.id)
                                .maybeSingle();
                            const cur = Number(profile?.manual_wallet_balance ?? profile?.wallet_balance ?? 0);
                            const next = cur - myDelta;
                            await supabase
                                .from('profiles')
                                .update({ manual_wallet_balance: next, wallet_balance: next })
                                .eq('id', viewer.id);
                        }
                    }
                    await supabase
                        .from('transactions')
                        .delete()
                        .in('external_id', externalIdsToKill);
                    const { error } = await supabase.from('split_bills').delete().eq('id', bill.id);
                    setActingId(null);
                    if (error) {
                        Alert.alert('Could not delete', error.message);
                        return;
                    }
                    router.replace('/split-bill');
                },
            },
        ]);
    };

    const handleEdit = () => {
        if (!bill) return;
        router.push(`/split-bill/edit/${bill.id}` as any);
    };

    const handleMarkPaid = (p: SplitBillParticipant, method: 'cash' | 'pis') => {
        confirmAction(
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

    const handleMarkUnpaid = (p: SplitBillParticipant) => {
        confirmAction(
            'Mark as unpaid?',
            `Move ${p.contact_name}'s share back to pending. Use this if you tapped Mark paid by mistake — it won't reverse any real bank transfer.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Mark unpaid',
                    style: 'destructive',
                    onPress: async () => {
                        setActingId(p.id);
                        const { error } = await supabase
                            .from('split_bill_participants')
                            .update({
                                status: 'pending',
                                amount_paid: 0,
                                paid_at: null,
                                payment_method: null,
                                payment_reference: null,
                            })
                            .eq('id', p.id);
                        // If the bill auto-completed when this row was marked
                        // paid, reopen it so subsequent Mark-paid attempts
                        // aren't blocked by the "bill is completed" guard in
                        // splitbill-mark-paid.
                        if (!error && bill?.status === 'completed') {
                            await supabase
                                .from('split_bills')
                                .update({ status: 'open', completed_at: null })
                                .eq('id', bill.id);
                        }
                        // Best-effort clean up activity rows the edge function
                        // wrote when the participant was first marked paid,
                        // AND roll back the matching wallet bump for the
                        // viewer (the only user whose wallet we can update
                        // from the client without service-role privileges).
                        if (!error) {
                            const exts = [
                                `split:${p.id}:creator`,
                                `split:${p.id}:payer`,
                            ];
                            const { data: { user: viewer } } = await supabase.auth.getUser();
                            if (viewer) {
                                const { data: mine } = await supabase
                                    .from('transactions')
                                    .select('amount')
                                    .in('external_id', exts)
                                    .eq('user_id', viewer.id);
                                const myDelta = (mine ?? []).reduce(
                                    (s, t: any) => s + Number(t.amount),
                                    0,
                                );
                                if (myDelta !== 0) {
                                    const { data: profile } = await supabase
                                        .from('profiles')
                                        .select('manual_wallet_balance, wallet_balance')
                                        .eq('id', viewer.id)
                                        .maybeSingle();
                                    const cur = Number(profile?.manual_wallet_balance ?? profile?.wallet_balance ?? 0);
                                    const next = cur - myDelta;
                                    await supabase
                                        .from('profiles')
                                        .update({ manual_wallet_balance: next, wallet_balance: next })
                                        .eq('id', viewer.id);
                                }
                            }
                            await supabase
                                .from('transactions')
                                .delete()
                                .in('external_id', exts);
                        }
                        setActingId(null);
                        if (error) {
                            Alert.alert('Could not undo', error.message);
                            return;
                        }
                        await refresh();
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
        // Three cases:
        //   * still fetching the first time -> show spinner
        //   * fetched but bill doesn't exist for this user (deleted, wrong id,
        //     RLS gate) -> show a real empty state with a way back, not an
        //     infinite spinner the user can never escape.
        const stillFetching = loading || refreshing;
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                {stillFetching ? (
                    <View style={styles.center}>
                        <ActivityIndicator color={C.emerald} size="large" />
                    </View>
                ) : (
                    <>
                        <View style={styles.header}>
                            <Pressable
                                onPress={() => {
                                    if (router.canGoBack()) router.back();
                                    else router.replace('/split-bill');
                                }}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Back"
                            >
                                <ArrowLeft size={24} color={C.text} />
                            </Pressable>
                            <Text style={styles.headerTitle}>Split bill</Text>
                            <View style={{ width: 24 }} />
                        </View>
                        <View style={styles.center}>
                            <Text style={[styles.partName, { textAlign: 'center', paddingHorizontal: 24 }]}>
                                This bill is no longer available.
                            </Text>
                            <Pressable
                                onPress={() => router.replace('/split-bill')}
                                style={styles.notFoundBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Back to bills"
                            >
                                <Text style={styles.notFoundBtnText}>Back to bills</Text>
                            </Pressable>
                        </View>
                    </>
                )}
            </SafeAreaView>
        );
    }

    // The creator's own (is_self) share doesn't count toward "paid" math:
    //   * For owed_to_me, the creator covered it upfront — there's nothing
    //     for them to pay themselves back.
    //   * For i_owe_them, the self row IS a real debt to the off-app payee,
    //     so we include it like any other debtor row.
    const countableParticipants = bill.direction === 'owed_to_me'
        ? participants.filter((p) => !p.is_self)
        : participants;
    const paidCountable = countableParticipants.filter((p) => p.status === 'paid');
    const paidSum = paidCountable.reduce((s, p) => s + p.amount_paid, 0);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => {
                        if (router.canGoBack()) router.back();
                        else router.replace('/split-bill');
                    }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel="Back"
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>{bill.title}</Text>
                <View style={styles.headerActions}>
                    {isCreator && (
                        <>
                            <Pressable
                                onPress={handleEdit}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Edit this bill"
                            >
                                <Pencil size={20} color={C.text} />
                            </Pressable>
                            <Pressable
                                onPress={handleDelete}
                                hitSlop={12}
                                accessibilityRole="button"
                                accessibilityLabel="Delete this bill"
                            >
                                {actingId === '__delete__'
                                    ? <ActivityIndicator size="small" color={C.rose} />
                                    : <Trash2 size={20} color={C.rose} />}
                            </Pressable>
                        </>
                    )}
                    <Pressable
                        onPress={handleShare}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel="Share invite"
                    >
                        <Share2 size={22} color={C.emerald} />
                    </Pressable>
                </View>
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
                    {bill.direction === 'i_owe_them' && bill.payee_contact_name && (
                        <Text style={styles.summaryPayee}>
                            Paid by <Text style={styles.summaryPayeeName}>{bill.payee_contact_name}</Text>
                        </Text>
                    )}
                    <Text style={styles.summaryProgress}>
                        {formatSplitAmount(paidSum, bill.currency)} collected ·
                        {' '}{paidCountable.length} of {countableParticipants.length} paid
                    </Text>
                </View>

                <View style={styles.inviteCard}>
                    <Text style={styles.inviteLabel}>Invite code · share to let people join</Text>
                    <View style={styles.inviteCodeRow}>
                        <Text style={styles.inviteCodeBig}>{bill.invite_code}</Text>
                    </View>
                    <View style={styles.inviteBtnRow}>
                        <Pressable onPress={handleCopy} style={styles.inviteBtn} accessibilityRole="button" accessibilityLabel="Copy invite code">
                            <Copy size={14} color={C.text} />
                            <Text style={styles.inviteBtnText}>Copy code</Text>
                        </Pressable>
                        <Pressable onPress={handleShare} style={[styles.inviteBtn, styles.inviteBtnPrimary]} accessibilityRole="button" accessibilityLabel="Share invite link">
                            <Share2 size={14} color={C.bg} />
                            <Text style={[styles.inviteBtnText, styles.inviteBtnPrimaryText]}>Share invite</Text>
                        </Pressable>
                    </View>
                </View>

                {participants.map((p) => {
                    const isMine = p.user_id === viewerId;
                    const isLoading = actingId === p.id;
                    // For owed_to_me bills, the user's own (is_self) row is
                    // just their share they covered themselves — never a
                    // debt to settle. Hide the Mark-paid actions entirely.
                    const hideActions = bill.direction === 'owed_to_me' && p.is_self === true;
                    const displayName = resolveParticipantName(p);

                    return (
                        <View key={p.id} style={styles.partCard}>
                            <View style={styles.partHeader}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.partName}>{displayName}</Text>
                                    <Text style={styles.partMeta}>
                                        {formatSplitAmount(p.amount_owed, bill.currency)} ·
                                        {' '}<Text style={statusColor(p.status)}>{p.status}</Text>
                                    </Text>
                                </View>
                                {p.status === 'paid' && <CheckCircle2 size={20} color={C.emerald} />}
                                {p.status === 'declined' && <XCircle size={20} color={C.rose} />}
                            </View>

                            {p.status !== 'paid' && p.status !== 'declined' && !hideActions && (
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

                            {p.status === 'paid' && isCreator && !hideActions && (
                                <View style={styles.actions}>
                                    <Pressable
                                        style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                        onPress={() => handleMarkUnpaid(p)}
                                        disabled={isLoading}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Mark ${displayName} as unpaid`}
                                    >
                                        {isLoading
                                            ? <ActivityIndicator size="small" color={C.text} />
                                            : <Text style={styles.actionBtnUndoText}>Mark as unpaid</Text>}
                                    </Pressable>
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
    headerActions: { flexDirection: 'row', alignItems: 'center', gap: 18 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    notFoundBtn: {
        backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12,
        borderRadius: 10, marginTop: 16,
    },
    notFoundBtnText: { color: C.bg, fontWeight: '700', fontSize: 14 },
    body: { padding: 16, gap: 12, paddingBottom: 32 },
    summaryCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 18,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    summaryLabel: { color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
    summaryAmount: { color: C.text, fontSize: 32, fontWeight: '700', marginVertical: 4 },
    summaryProgress: { color: C.muted, fontSize: 13 },
    summaryPayee: { color: C.muted, fontSize: 13, marginTop: 2, marginBottom: 4 },
    summaryPayeeName: { color: C.text, fontWeight: '600' },
    inviteCard: {
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
    },
    inviteLabel: { color: C.muted, fontSize: 12 },
    inviteCodeRow: {
        marginVertical: 8,
        alignItems: 'center',
    },
    inviteCodeBig: {
        color: C.emerald,
        fontSize: 28,
        fontWeight: '800',
        letterSpacing: 6,
        fontVariant: ['tabular-nums'],
    },
    inviteBtnRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    inviteBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: C.border,
        backgroundColor: C.surface,
    },
    inviteBtnPrimary: { backgroundColor: C.emerald, borderColor: C.emerald },
    inviteBtnText: { color: C.text, fontSize: 13, fontWeight: '600' },
    inviteBtnPrimaryText: { color: C.bg },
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
    actionBtnUndoText: { color: C.amber, fontSize: 13, fontWeight: '500' },
});

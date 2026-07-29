// app/join-split/[code].tsx
//
// Invite landing route — shows a preview of the bill + your share, then
// accept/decline. Reached via stashai://join-split/<CODE> deep link or
// pasting the code into "Join a split bill".
//
// Two flows, keyed on bill.claim_mode:
//  * 'creator' (default) — the organizer already assigned everyone's share;
//    you pick your pre-added slot and Accept / Decline (unchanged).
//  * 'self' — the organizer scanned the receipt and let everyone pick their
//    own items. You either claim a pre-added slot (Accept) or self-add, then
//    tap exactly what you ordered. Your share is the items subtotal; tax and
//    service are added pro-rata when the organizer finalizes.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, Minus, Plus, UserPlus, XCircle } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    fetchSplitBillItemsByCode,
    formatSplitAmount,
    respondToSplitBill,
    SplitBill,
    SplitBillItem,
    SplitBillParticipant,
    submitSelfClaim,
} from '../../lib/splitBill';
import { formatMoney, type CurrencyCode } from '../../constants/Currencies';
import { useCurrency } from '../../context/CurrencyContext';
import { convertMajorDebt } from '../../lib/splitBillConversion';
import { translateUiString } from '../../lib/i18n/translationStore';
import { track } from '../../lib/analytics';
import { supabase } from '../../lib/supabase';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444',
};

/** The preview RPC returns claim_mode; the base SplitBill type doesn't carry it. */
type PreviewBill = SplitBill & { claim_mode?: 'creator' | 'self' };

/** UI phases for a self-claim bill. */
type SelfPhase = 'pick' | 'claim' | 'done';

export default function JoinSplitScreen() {
    const router = useRouter();
    const { currencyCode } = useCurrency();
    const { code } = useLocalSearchParams<{ code: string }>();
    const [bill, setBill] = useState<PreviewBill | null>(null);
    const [openSlots, setOpenSlots] = useState<SplitBillParticipant[]>([]);
    const [pickedSlotId, setPickedSlotId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [acting, setActing] = useState(false);
    const [equivTotal, setEquivTotal] = useState<string | null>(null);
    const [equivSlots, setEquivSlots] = useState<Record<string, string>>({});

    // ── Self-claim state ──────────────────────────────────────────────────────
    const [selfPhase, setSelfPhase] = useState<SelfPhase>('pick');
    // The participant we resolved to claim for: an accepted pre-added slot the
    // user owns, OR null when self-adding (then `selfName` is used).
    const [claimParticipantId, setClaimParticipantId] = useState<string | null>(null);
    const [selfName, setSelfName] = useState('');
    const [items, setItems] = useState<SplitBillItem[]>([]);
    const [itemsLoading, setItemsLoading] = useState(false);
    // lineItemId → qty I'm claiming.
    const [qtyById, setQtyById] = useState<Record<string, number>>({});
    const [doneTotal, setDoneTotal] = useState(0);

    const isSelfClaim = bill?.claim_mode === 'self';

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
                setBill(billRow as PreviewBill);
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

    // ── Creator flow: accept a pre-added slot (unchanged) ─────────────────────
    const respond = async (response: 'accept' | 'decline') => {
        if (!code || !pickedSlotId) {
            Alert.alert(translateUiString('Pick your slot'), translateUiString('Tap the row that\'s yours first.'));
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
                Alert.alert(translateUiString('Declined'), translateUiString('You\'re marked as declined on this bill.'));
                router.back();
            }
        } catch (err) {
            Alert.alert(translateUiString('Failed'), err instanceof Error ? err.message : translateUiString('Try again.'));
        } finally {
            setActing(false);
        }
    };

    // ── Self-claim: load the receipt items to tap ─────────────────────────────
    const loadItems = async () => {
        if (!code) return;
        setItemsLoading(true);
        try {
            const rows = await fetchSplitBillItemsByCode(String(code));
            // Only 'item' rows are claimable; tax/service/discount are added at finalize.
            setItems(rows.filter((r) => r.kind === 'item'));
        } catch (err) {
            Alert.alert(
                translateUiString('Failed'),
                err instanceof Error ? err.message : translateUiString('Could not load the receipt. Try again.'),
            );
        } finally {
            setItemsLoading(false);
        }
    };

    // ── Self-claim: accept a pre-added slot, then move to the item picker ──────
    const claimExistingSlot = async () => {
        if (!code || !pickedSlotId) {
            Alert.alert(translateUiString('Pick your slot'), translateUiString('Tap the row that\'s yours first.'));
            return;
        }
        setActing(true);
        try {
            const r = await respondToSplitBill({
                inviteCode: String(code).toUpperCase(),
                response: 'accept',
                participantId: pickedSlotId,
            });
            if (r.status !== 'accepted') {
                Alert.alert(translateUiString('Declined'), translateUiString('You\'re marked as declined on this bill.'));
                router.back();
                return;
            }
            setClaimParticipantId(r.participantId);
            setSelfPhase('claim');
            await loadItems();
        } catch (err) {
            Alert.alert(translateUiString('Failed'), err instanceof Error ? err.message : translateUiString('Try again.'));
        } finally {
            setActing(false);
        }
    };

    // ── Self-claim: "I'm not listed — add me" ─────────────────────────────────
    const startSelfAdd = async () => {
        const name = selfName.trim();
        if (!name) {
            Alert.alert(translateUiString('Add your name'), translateUiString('Enter the name to show on the bill.'));
            return;
        }
        track('selfclaim_self_added', {});
        setClaimParticipantId(null);
        setSelfPhase('claim');
        await loadItems();
    };

    // ── Self-claim: qty stepper (capped at remaining = quantity − others) ──────
    const remainingForItem = (it: SplitBillItem) => {
        const mine = qtyById[it.id] ?? 0;
        // claimed_qty already includes this user's own previously-saved claims as
        // well as everyone else's; before the first submit it is everyone else's.
        const others = Math.max(0, it.claimed_qty - 0);
        return Math.max(0, it.quantity - others - mine);
    };

    const incItem = (it: SplitBillItem) => {
        setQtyById((prev) => {
            const mine = prev[it.id] ?? 0;
            const claimedByOthers = Math.max(0, it.claimed_qty);
            const cap = Math.max(0, it.quantity - claimedByOthers);
            if (mine >= cap) return prev;
            return { ...prev, [it.id]: mine + 1 };
        });
    };
    const decItem = (it: SplitBillItem) => {
        setQtyById((prev) => {
            const mine = prev[it.id] ?? 0;
            if (mine <= 0) return prev;
            return { ...prev, [it.id]: mine - 1 };
        });
    };

    const itemsSubtotal = useMemo(
        () => items.reduce((s, it) => s + (qtyById[it.id] ?? 0) * Number(it.unit_price), 0),
        [items, qtyById],
    );
    const claimedCount = useMemo(
        () => items.reduce((n, it) => n + ((qtyById[it.id] ?? 0) > 0 ? 1 : 0), 0),
        [items, qtyById],
    );

    // ── Self-claim: submit picks ──────────────────────────────────────────────
    const submitClaims = async () => {
        if (!code) return;
        const claims = items
            .map((it) => ({ lineItemId: it.id, claimedQty: qtyById[it.id] ?? 0 }))
            .filter((c) => c.claimedQty > 0);
        if (claims.length === 0) {
            Alert.alert(
                translateUiString('Tap what you ordered'),
                translateUiString('Add at least one item before you submit.'),
            );
            return;
        }
        setActing(true);
        try {
            await submitSelfClaim({
                inviteCode: String(code).toUpperCase(),
                ...(claimParticipantId
                    ? { participantId: claimParticipantId }
                    : { addMeAsNew: { contactName: selfName.trim() } }),
                claims,
            });
            track('selfclaim_item_claimed', { count: claims.length });
            setDoneTotal(itemsSubtotal);
            setSelfPhase('done');
        } catch (err) {
            Alert.alert(translateUiString('Failed'), err instanceof Error ? err.message : translateUiString('Try again.'));
        } finally {
            setActing(false);
        }
    };

    const billCurrency = bill?.currency ?? 'GBP';

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => {
                        // Within a self-claim flow, Back steps the wizard rather than leaving.
                        if (isSelfClaim && selfPhase === 'claim') { setSelfPhase('pick'); return; }
                        router.back();
                    }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Join split bill')}</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardAvoider}
            >
                <View style={styles.body}>
                    {loading ? (
                        <ActivityIndicator color={C.emerald} size="large" />
                    ) : !bill ? (
                        <View style={styles.center}>
                            <Text style={styles.title}>{translateUiString('Bill not found')}</Text>
                            <Text style={styles.subtitle}>
                                {translateUiString('The code')}{' '}
                                <Text style={styles.code}>{String(code).toUpperCase()}</Text>{' '}
                                {translateUiString('doesn\'t match an open bill. Double-check the link or ask the creator.')}
                            </Text>
                        </View>
                    ) : (
                        <>
                            <View style={styles.summary}>
                                <Text style={styles.title}>{bill.title}</Text>
                                <Text style={styles.amount}>{formatSplitAmount(bill.total_amount, bill.currency)}</Text>
                                {equivTotal ? (
                                    <>
                                        <Text style={styles.equiv}>{equivTotal} {translateUiString('in your currency')}</Text>
                                        <Text style={styles.equivSmall}>
                                            {translateUiString('Rate locks in')} {currencyCode} {translateUiString('when you accept.')}
                                        </Text>
                                    </>
                                ) : null}
                            </View>

                            {/* ── SELF-CLAIM FLOW ─────────────────────────────────── */}
                            {isSelfClaim ? (
                                selfPhase === 'done' ? (
                                    <View style={styles.doneBox}>
                                        <CheckCircle2 size={40} color={C.emerald} />
                                        <Text style={styles.doneTitle}>
                                            {translateUiString('You\'re in for')} {formatSplitAmount(doneTotal, billCurrency)}
                                        </Text>
                                        <Text style={styles.subtitle}>
                                            {translateUiString('You can change your picks until the organizer finalizes.')}
                                        </Text>
                                        <Pressable
                                            style={styles.btnAccept}
                                            onPress={() => { setSelfPhase('claim'); }}
                                        >
                                            <Text style={styles.btnAcceptText}>{translateUiString('Edit my picks')}</Text>
                                        </Pressable>
                                    </View>
                                ) : selfPhase === 'claim' ? (
                                    <>
                                        <Text style={styles.label}>{translateUiString('Tap what you ordered')}</Text>
                                        <Text style={styles.subtitle}>
                                            {translateUiString('Tax and service are added at finalize.')}
                                        </Text>
                                        {itemsLoading ? (
                                            <ActivityIndicator color={C.emerald} style={{ marginTop: 16 }} />
                                        ) : items.length === 0 ? (
                                            <Text style={styles.subtitle}>
                                                {translateUiString('No items to claim on this bill yet.')}
                                            </Text>
                                        ) : (
                                            items.map((it) => {
                                                const mine = qtyById[it.id] ?? 0;
                                                const remaining = remainingForItem(it);
                                                return (
                                                    <View key={it.id} style={styles.itemRow}>
                                                        <View style={{ flex: 1 }}>
                                                            <Text style={styles.itemName}>{it.name}</Text>
                                                            <Text style={styles.itemMeta}>
                                                                {formatSplitAmount(Number(it.unit_price), billCurrency)}
                                                                {'  ·  '}
                                                                {remaining} {translateUiString('left')}
                                                            </Text>
                                                        </View>
                                                        <View style={styles.stepper}>
                                                            <Pressable
                                                                style={[styles.stepBtn, mine <= 0 && styles.stepBtnDisabled]}
                                                                onPress={() => decItem(it)}
                                                                disabled={mine <= 0}
                                                                accessibilityRole="button"
                                                                accessibilityLabel={translateUiString('Remove one')}
                                                            >
                                                                <Minus size={16} color={mine <= 0 ? C.muted : C.text} />
                                                            </Pressable>
                                                            <Text style={styles.stepQty}>{mine}</Text>
                                                            <Pressable
                                                                style={[styles.stepBtn, remaining <= 0 && styles.stepBtnDisabled]}
                                                                onPress={() => incItem(it)}
                                                                disabled={remaining <= 0}
                                                                accessibilityRole="button"
                                                                accessibilityLabel={translateUiString('Add one')}
                                                            >
                                                                <Plus size={16} color={remaining <= 0 ? C.muted : C.text} />
                                                            </Pressable>
                                                        </View>
                                                    </View>
                                                );
                                            })
                                        )}

                                        <View style={styles.runningTotal}>
                                            <Text style={styles.runningLabel}>{translateUiString('Your total so far')}</Text>
                                            <Text style={styles.runningAmount}>
                                                {formatSplitAmount(itemsSubtotal, billCurrency)}
                                            </Text>
                                        </View>

                                        <Pressable
                                            style={[styles.btnAccept, (acting || claimedCount === 0) && { opacity: 0.6 }]}
                                            onPress={submitClaims}
                                            disabled={acting || claimedCount === 0}
                                        >
                                            <Text style={styles.btnAcceptText}>{translateUiString('Submit my picks')}</Text>
                                        </Pressable>
                                    </>
                                ) : (
                                    // selfPhase === 'pick'
                                    <>
                                        <Text style={styles.label}>{translateUiString('Pick your slot')}</Text>
                                        {openSlots.length === 0 ? (
                                            <Text style={styles.subtitle}>
                                                {translateUiString('No pre-added slots — add yourself below.')}
                                            </Text>
                                        ) : (
                                            openSlots.map((p) => (
                                                <Pressable
                                                    key={p.id}
                                                    style={[styles.slot, pickedSlotId === p.id && styles.slotSelected]}
                                                    onPress={() => setPickedSlotId(p.id)}
                                                >
                                                    <View style={{ flex: 1 }}>
                                                        <Text style={styles.slotName}>{p.contact_name}</Text>
                                                    </View>
                                                </Pressable>
                                            ))
                                        )}

                                        {openSlots.length > 0 && (
                                            <Pressable
                                                style={[styles.btnAccept, acting && { opacity: 0.6 }]}
                                                onPress={claimExistingSlot}
                                                disabled={acting}
                                            >
                                                <CheckCircle2 size={16} color={C.bg} />
                                                <Text style={styles.btnAcceptText}>{translateUiString('That\'s me — pick my items')}</Text>
                                            </Pressable>
                                        )}

                                        <View style={styles.divider} />

                                        <Text style={styles.label}>{translateUiString('I\'m not listed — add me')}</Text>
                                        <TextInput
                                            style={styles.input}
                                            placeholder={translateUiString('Your name')}
                                            placeholderTextColor={C.muted}
                                            value={selfName}
                                            onChangeText={setSelfName}
                                            autoCapitalize="words"
                                        />
                                        <Pressable
                                            style={[styles.btnOutline, acting && { opacity: 0.6 }]}
                                            onPress={startSelfAdd}
                                            disabled={acting}
                                        >
                                            <UserPlus size={16} color={C.emerald} />
                                            <Text style={styles.btnOutlineText}>{translateUiString('Add me & pick items')}</Text>
                                        </Pressable>
                                    </>
                                )
                            ) : (
                                /* ── CREATOR FLOW (unchanged) ───────────────────── */
                                <>
                                    <Text style={styles.label}>{translateUiString('Pick your slot')}</Text>
                                    {openSlots.length === 0 ? (
                                        <Text style={styles.subtitle}>{translateUiString('No open slots remain. Ask the creator to add you.')}</Text>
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
                                                        <Text style={styles.equivSmall}>{equivSlots[p.id]} {translateUiString('for you')}</Text>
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
                                                <Text style={styles.btnDeclineText}>{translateUiString('Decline')}</Text>
                                            </Pressable>
                                            <Pressable
                                                style={[styles.btnAccept, acting && { opacity: 0.6 }]}
                                                onPress={() => respond('accept')}
                                                disabled={acting}
                                            >
                                                <CheckCircle2 size={16} color={C.bg} />
                                                <Text style={styles.btnAcceptText}>{translateUiString('Accept')}</Text>
                                            </Pressable>
                                        </View>
                                    )}
                                </>
                            )}
                        </>
                    )}
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    keyboardAvoider: { flex: 1 },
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
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, backgroundColor: C.emerald,
    },
    btnAcceptText: { color: C.bg, fontSize: 14, fontWeight: '700' },
    // ── Self-claim additions ──────────────────────────────────────────────────
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginVertical: 12 },
    input: {
        backgroundColor: C.surface, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: C.border, color: C.text, fontSize: 15,
    },
    btnOutline: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.emerald,
    },
    btnOutlineText: { color: C.emerald, fontSize: 14, fontWeight: '700' },
    itemRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        backgroundColor: C.surface, borderRadius: 10, padding: 14,
        borderWidth: 1, borderColor: C.border,
    },
    itemName: { color: C.text, fontSize: 15 },
    itemMeta: { color: C.muted, fontSize: 12, marginTop: 3 },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepBtn: {
        width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: C.border, backgroundColor: C.bg,
    },
    stepBtnDisabled: { opacity: 0.4 },
    stepQty: { color: C.text, fontSize: 15, fontWeight: '600', minWidth: 18, textAlign: 'center' },
    runningTotal: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        marginTop: 12, paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
    },
    runningLabel: { color: C.muted, fontSize: 14 },
    runningAmount: { color: C.emerald, fontSize: 18, fontWeight: '700' },
    doneBox: { alignItems: 'center', gap: 10, marginTop: 24 },
    doneTitle: { color: C.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
});

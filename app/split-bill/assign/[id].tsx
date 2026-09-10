// app/split-bill/assign/[id].tsx
//
// Re-assign receipt items to participants on an EXISTING split bill.
//
// This is the creator-only editing twin of the scan flow's 'claim' step
// (app/split-bill/scan.tsx): same per-item card, same "Split evenly" switch,
// same +/− qty steppers, same live per-person totals — except the items and
// claims come from the server instead of local scan state, and saving goes
// through `assignSplitBillItems` rather than splitbill-create.
//
// Constraints:
//   * Creator only. Non-creator or a missing bill lands on the same not-found
//     state as app/split-bill/edit/[id].tsx.
//   * status !== 'open', or a finalized bill → read-only. We still render the
//     assignment so the organiser can see who had what, but every control is
//     inert and the save button is gone.
//   * Participants with MONEY IN FLIGHT are IMMUTABLE — marked paid, part-paid,
//     or waiting on the organiser to confirm the proof they filed. Their claims
//     are shown but not editable, they are excluded from even-splits, and they
//     are left out of the save payload — the server preserves their rows
//     regardless (and freezes exactly the same set).

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Minus, Plus, SplitSquareHorizontal } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
import { roundMoney } from '../../../constants/Currencies';
import { useSplitBillClaims } from '../../../hooks/useSplitBills';
import { track } from '../../../lib/analytics';
import { avatarColor, avatarInitial } from '../../../lib/avatarColor';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { safeGoBack } from '../../../lib/navigation';
import { evenShares } from '../../../lib/splitBreakdown';
import { assignSplitBillItems, EdgeFunctionError, formatSplitAmount, type SplitBillParticipant } from '../../../lib/splitBill';
import { computeSplit, remainingQtyForItem, type SplitClaim, type SplitLineItem } from '../../../lib/splitMath';
import { supabase } from '../../../lib/supabase';

/**
 * "Alex (You)" for the organizer's own row — but the self row is usually
 * already named "You" (splitbill-create seeds it that way), and "You (You)"
 * is what the screen showed on the demo bill. Avatar initials still use the
 * raw contact name.
 */
function participantLabel(p: { contactName: string; isSelf: boolean }): string {
    const you = translateUiString('You');
    if (!p.isSelf) return p.contactName;
    const name = p.contactName.trim();
    if (!name || name.toLowerCase() === 'you' || name === you) return you;
    return `${name} (${you})`;
}

const C = {
    bg: '#111827', surface: '#1F2937', surfaceAlt: '#0B1220', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444', amber: '#F59E0B',
};

interface BillRow {
    id: string;
    creator_id: string;
    title: string;
    total_amount: number;
    currency: string;
    status: string;
    claim_mode: string | null;
    finalized_at: string | null;
}

interface ParticipantRow {
    id: string;
    contactName: string;
    status: SplitBillParticipant['status'];
    isSelf: boolean;
    userId: string | null;
    /**
     * Money is already in flight for this person — paid, part-paid, or proof
     * filed and awaiting confirmation. Same predicate the edge function freezes
     * on, so what the screen greys out is exactly what the server refuses.
     */
    locked: boolean;
}

/** Claim quantities are fractional for even splits — keep them at 2dp. */
function roundQty(n: number): number {
    return Math.round(n * 100) / 100;
}

/** Tolerance for "these fractional claims add up to the whole line". */
const QTY_EPSILON = 0.011;

/**
 * Reconstruct which items were saved as an even split so the switch renders
 * in the right position on load: every UNLOCKED participant holds a non-zero
 * qty and their shares add up to what was available on that line.
 *
 * The shares are no longer all identical — `evenShares` hands the rounding
 * remainder to the last person, so a 6-way split of one unit is 0.17 ×5 plus
 * 0.15. A row therefore counts as even when it either matches that canonical
 * vector or is flat to within a cent (bills written before the remainder fix,
 * and every split that divides exactly).
 */
function detectEvenSplitItems(
    items: SplitLineItem[],
    claims: SplitClaim[],
    participants: ParticipantRow[],
): Set<string> {
    const unlocked = participants.filter((p) => !p.locked);
    const lockedIds = new Set(participants.filter((p) => p.locked).map((p) => p.id));
    const even = new Set<string>();
    if (unlocked.length === 0) return even;

    for (const item of items) {
        const forItem = claims.filter((c) => c.lineItemId === item.id);
        if (forItem.length === 0) continue;

        const qtys = unlocked.map(
            (p) => forItem.find((c) => c.participantId === p.id)?.claimedQty ?? 0,
        );
        if (qtys.some((q) => q <= 0)) continue;

        // What the switch would have split: the line minus whatever the locked
        // participants already hold.
        const lockedQty = forItem
            .filter((c) => lockedIds.has(c.participantId))
            .reduce((s, c) => s + c.claimedQty, 0);
        const available = Math.max(0, item.quantity - lockedQty);
        const sum = qtys.reduce((s, q) => s + q, 0);
        if (Math.abs(sum - available) > QTY_EPSILON) continue;

        const expected = [...evenShares(available, unlocked.length)].sort((a, b) => a - b);
        const actual = [...qtys].sort((a, b) => a - b);
        const matchesShares = expected.length === actual.length
            && actual.every((q, i) => Math.abs(q - expected[i]) <= 0.005);
        const isFlat = Math.abs(Math.max(...qtys) - Math.min(...qtys)) <= QTY_EPSILON;
        if (!matchesShares && !isFlat) continue;

        even.add(item.id);
    }
    return even;
}

export default function AssignSplitBillItemsScreen() {
    const router = useRouter();
    const { id } = useLocalSearchParams<{ id: string }>();

    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [saving, setSaving] = useState(false);
    const [bill, setBill] = useState<BillRow | null>(null);
    const [participants, setParticipants] = useState<ParticipantRow[]>([]);

    /** Local, editable copy of the claims. `null` until seeded from the server. */
    const [claims, setClaims] = useState<SplitClaim[] | null>(null);
    const [evenSplitItems, setEvenSplitItems] = useState<Set<string>>(new Set());

    /** Guards the seed so realtime ticks can't stomp on in-progress edits. */
    const seededRef = useRef(false);
    /** Double-tap guard for save — state alone lags a fast second tap. */
    const savingRef = useRef(false);
    /**
     * The non-locked claims this screen was seeded with. Sent back to the server
     * as `expected`, so a save that would overwrite someone else's newer pick is
     * refused instead of landing silently.
     */
    const expectedRef = useRef<SplitClaim[]>([]);

    const { items: allItems, claims: serverClaims, loading: claimsLoading } = useSplitBillClaims(id, !!id);

    // ─── Load bill + participants ─────────────────────────────────────────────

    useEffect(() => {
        (async () => {
            if (!id) { setNotFound(true); setLoading(false); return; }
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) { setNotFound(true); setLoading(false); return; }

            const { data: billRow } = await supabase
                .from('split_bills')
                .select('id, creator_id, title, total_amount, currency, status, claim_mode, finalized_at')
                .eq('id', id)
                .maybeSingle();
            if (!billRow || billRow.creator_id !== user.id) {
                setNotFound(true); setLoading(false); return;
            }

            const { data: parts } = await supabase
                .from('split_bill_participants')
                .select('id, contact_name, status, is_self, user_id, amount_paid, proof_status')
                .eq('split_bill_id', id)
                .order('created_at', { ascending: true });

            setBill({
                id: billRow.id as string,
                creator_id: billRow.creator_id as string,
                title: (billRow.title as string) ?? '',
                total_amount: Number(billRow.total_amount) || 0,
                currency: (billRow.currency as string) || 'GBP',
                status: (billRow.status as string) ?? 'open',
                claim_mode: (billRow.claim_mode as string | null) ?? null,
                finalized_at: (billRow.finalized_at as string | null) ?? null,
            });
            setParticipants((parts ?? []).map((p: any) => ({
                id: p.id as string,
                contactName: (p.contact_name as string) ?? '',
                status: p.status as SplitBillParticipant['status'],
                isSelf: p.is_self === true,
                userId: (p.user_id as string | null) ?? null,
                // Mirrors splitbill-assign's own freeze test.
                locked: p.status === 'paid'
                    || Number(p.amount_paid ?? 0) > 0
                    || p.proof_status === 'submitted',
            })));
            setLoading(false);
        })();
    }, [id]);

    // ─── Seed local claims ONCE ───────────────────────────────────────────────
    // useSplitBillClaims is realtime; re-seeding on every tick would throw away
    // whatever the organiser is halfway through changing.

    const seedFrom = useCallback((
        rows: SplitClaim[],
        parts: ParticipantRow[],
        items: SplitLineItem[],
    ) => {
        const lockedIds = new Set(parts.filter((p) => p.locked).map((p) => p.id));
        expectedRef.current = rows.filter((c) => !lockedIds.has(c.participantId));
        setClaims(rows);
        setEvenSplitItems(detectEvenSplitItems(
            items.filter((it) => it.kind === 'item'),
            rows,
            parts,
        ));
    }, []);

    useEffect(() => {
        if (seededRef.current) return;
        if (loading || claimsLoading || notFound) return;
        seededRef.current = true;
        seedFrom(serverClaims, participants, allItems);
    }, [loading, claimsLoading, notFound, serverClaims, allItems, participants, seedFrom]);

    // ─── Derived ──────────────────────────────────────────────────────────────

    const currency = bill?.currency ?? 'GBP';
    // A finalized bill is closed to re-assignment too — the shares are what
    // everyone has already been asked to pay (splitbill-assign 409s on it).
    const readOnly = !!bill && (bill.status !== 'open' || !!bill.finalized_at);
    const claimItems = useMemo(() => allItems.filter((it) => it.kind === 'item'), [allItems]);
    const localClaims = useMemo(() => claims ?? [], [claims]);

    const organizerId = useMemo(
        () => participants.find((p) => p.isSelf)?.id ?? participants[0]?.id ?? '',
        [participants],
    );

    const splitResult = useMemo(() => computeSplit(
        allItems,
        localClaims,
        participants.map((p) => ({ id: p.id, name: p.contactName })),
        organizerId,
        bill ? bill.total_amount : undefined,
        currency,
    ), [allItems, localClaims, participants, organizerId, bill, currency]);

    // ─── Claim editing ────────────────────────────────────────────────────────

    const setClaimQty = useCallback((lineItemId: string, participantId: string, qty: number) => {
        setClaims((prev) => {
            const without = (prev ?? []).filter(
                (c) => !(c.lineItemId === lineItemId && c.participantId === participantId),
            );
            if (qty <= 0) return without;
            return [...without, { lineItemId, participantId, claimedQty: qty }];
        });
    }, []);

    const toggleEvenSplit = useCallback((itemId: string) => {
        const item = claimItems.find((it) => it.id === itemId);
        if (!item) return;
        const lockedIds = new Set(participants.filter((p) => p.locked).map((p) => p.id));

        if (evenSplitItems.has(itemId)) {
            setEvenSplitItems((prev) => {
                const next = new Set(prev);
                next.delete(itemId);
                return next;
            });
            // Clear this item's claims — but never a locked person's row.
            setClaims((prevClaims) => (prevClaims ?? []).filter(
                (c) => c.lineItemId !== itemId || lockedIds.has(c.participantId),
            ));
            return;
        }

        const unlocked = participants.filter((p) => !p.locked);
        // Split what is actually still available, not the raw line qty: a locked
        // participant's units are already spoken for, and handing them out again
        // would only earn an over-claim 409 on save.
        const lockedQty = localClaims
            .filter((c) => c.lineItemId === itemId && lockedIds.has(c.participantId))
            .reduce((s, c) => s + c.claimedQty, 0);
        const available = Math.max(0, roundQty(item.quantity - lockedQty));
        // Shares sum to EXACTLY `available` — the naive qty/n per head rounds up
        // and the server rejects the overshoot (1 ÷ 6 × 6 = 1.02).
        const shares = evenShares(available, unlocked.length);
        // Nothing left to hand out (or nobody to hand it to): leave the switch
        // where it is rather than flipping it on over an empty split.
        if (shares.length !== unlocked.length) return;

        setEvenSplitItems((prev) => {
            const next = new Set(prev);
            next.add(itemId);
            return next;
        });
        setClaims((prevClaims) => {
            const all = prevClaims ?? [];
            const kept = all.filter((c) => c.lineItemId !== itemId || lockedIds.has(c.participantId));
            return [
                ...kept,
                ...unlocked.map((p, i) => ({
                    lineItemId: itemId,
                    participantId: p.id,
                    claimedQty: shares[i],
                })),
            ];
        });
    }, [claimItems, participants, evenSplitItems, localClaims]);

    // ─── Save ─────────────────────────────────────────────────────────────────

    const handleSave = useCallback(async () => {
        if (savingRef.current || !id || !bill) return;
        savingRef.current = true;
        setSaving(true);
        try {
            const lockedIds = new Set(
                participants.filter((p) => p.locked).map((p) => p.id),
            );
            const payload = localClaims.filter(
                (c) => c.claimedQty > 0 && !lockedIds.has(c.participantId),
            );

            await assignSplitBillItems({
                billId: id,
                claims: payload,
                // What this screen was seeded with — the server refuses the save
                // if the bill has moved on since.
                expected: expectedRef.current,
            });

            track('splitbill_assignments_edited', {
                items: new Set(payload.map((c) => c.lineItemId)).size,
                participants: new Set(payload.map((c) => c.participantId)).size,
            });
            router.replace(`/split-bill/${id}`);
        } catch (err) {
            // A 400/409 body is written for the user — it names the over-claimed
            // item, or says someone else moved first — so it is shown as-is,
            // minus the `splitbill-assign: ` prefix EdgeFunctionError puts in
            // front of the server's own message. Anything else is a failure the
            // user can't act on, so it keeps the generic alert.
            const e = err as { message?: string };
            const showable = err instanceof EdgeFunctionError
                && (err.status === 409 || err.status === 400);
            const serverMsg = (e?.message ?? '').replace(/^splitbill-assign:\s*/, '');
            if (showable && serverMsg) {
                Alert.alert(translateUiString('Could not save'), serverMsg);
                if (serverMsg.includes('changed their picks')) {
                    // Stale snapshot: show what the bill actually holds now
                    // instead of leaving the organiser editing a rejected one.
                    seededRef.current = false;
                    seedFrom(serverClaims, participants, allItems);
                }
            } else {
                Alert.alert(translateUiString('Could not save'), e?.message ?? '');
            }
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    }, [id, bill, participants, localClaims, router, seedFrom, serverClaims, allItems]);

    // ─── Render ───────────────────────────────────────────────────────────────

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}><ActivityIndicator color={C.emerald} size="large" /></View>
            </SafeAreaView>
        );
    }

    if (notFound || !bill) {
        return (
            <SafeAreaView style={styles.container} edges={['top']}>
                <Stack.Screen options={{ headerShown: false }} />
                <View style={styles.center}>
                    <Text style={styles.notFound}>{translateUiString("This bill can't be edited.")}</Text>
                    <Pressable onPress={() => router.replace('/split-bill')} style={styles.notFoundBtn}>
                        <Text style={styles.notFoundBtnText}>{translateUiString('Back to bills')}</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(`/split-bill/${id}`)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Who had what?')}</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                <Text style={styles.stepSubheading}>
                    {translateUiString('Tap + and − to change who pays for each item.')}
                </Text>

                {readOnly && (
                    <View style={styles.notice}>
                        <Text style={styles.noticeText}>
                            {translateUiString('This bill is closed, so assignments can no longer be changed.')}
                        </Text>
                    </View>
                )}

                {claimsLoading && claimItems.length === 0 ? (
                    <View style={styles.center}><ActivityIndicator color={C.emerald} /></View>
                ) : claimItems.length === 0 ? (
                    <Text style={styles.emptyText}>{translateUiString('No receipt items on this bill.')}</Text>
                ) : (
                    <>
                        {splitResult.unclaimedTotal > 0 && (
                            <View style={styles.unassignedChip}>
                                <SplitSquareHorizontal size={16} color={C.amber} />
                                <Text style={styles.unassignedText}>
                                    {translateUiString('Unassigned')}{' '}
                                    {formatSplitAmount(splitResult.unclaimedTotal, currency)}
                                </Text>
                            </View>
                        )}

                        {claimItems.map((item) => {
                            const remaining = remainingQtyForItem(item, localClaims);
                            const isEven = evenSplitItems.has(item.id);
                            return (
                                <View key={item.id} style={styles.claimItemCard}>
                                    <View style={styles.claimItemHeader}>
                                        <Text style={styles.claimItemName} numberOfLines={1} translate={false}>
                                            {item.name}
                                        </Text>
                                        <Text style={styles.claimItemPrice}>
                                            {formatSplitAmount(item.lineTotal, currency)}
                                            {item.quantity > 1 ? ` (×${item.quantity})` : ''}
                                        </Text>
                                    </View>

                                    <View style={styles.evenSplitRow}>
                                        <Text style={styles.evenSplitLabel}>{translateUiString('Split evenly')}</Text>
                                        <Switch
                                            value={isEven}
                                            onValueChange={() => toggleEvenSplit(item.id)}
                                            disabled={readOnly}
                                            trackColor={{ true: C.emerald, false: C.border }}
                                            thumbColor={C.text}
                                        />
                                    </View>

                                    {participants.map((p) => {
                                        const myQty = localClaims.find(
                                            (c) => c.lineItemId === item.id && c.participantId === p.id,
                                        )?.claimedQty ?? 0;
                                        // Even-split rows still show each person's share; only the
                                        // stepper hides, exactly as the scan flow does.
                                        if (isEven && myQty <= 0) return null;
                                        const isPaid = p.status === 'paid';
                                        const locked = p.locked || readOnly || isEven;
                                        const max = myQty + remaining;
                                        // 1e-9 absorbs the float noise fractional
                                        // even-split shares carry, so a row that is
                                        // already at the cap can't creep past it.
                                        const canAdd = !locked && myQty < max - 1e-9;
                                        const canRemove = !locked && myQty > 1e-9;
                                        return (
                                            <View key={p.id} style={styles.claimParticipantRow}>
                                                <View style={styles.claimAvatarWrap}>
                                                    <View style={[styles.claimAvatar, { backgroundColor: avatarColor(p.id) }]}>
                                                        <Text style={styles.claimAvatarInitial}>
                                                            {avatarInitial(p.contactName || '?')}
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.claimParticipantName} numberOfLines={1} translate={false}>
                                                        {participantLabel(p)}
                                                    </Text>
                                                    {p.locked && (
                                                        <View style={styles.paidTag}>
                                                            <Text style={styles.paidTagText}>
                                                                {isPaid
                                                                    ? translateUiString('Paid')
                                                                    : translateUiString('Locked')}
                                                            </Text>
                                                        </View>
                                                    )}
                                                </View>

                                                {isEven ? (
                                                    <Text style={styles.qtyText}>{myQty}</Text>
                                                ) : (
                                                    <View style={styles.qtyControl}>
                                                        <Pressable
                                                            onPress={() => setClaimQty(item.id, p.id, Math.max(0, roundQty(myQty - 1)))}
                                                            style={styles.qtyBtn}
                                                            disabled={!canRemove}
                                                            accessibilityRole="button"
                                                            accessibilityLabel={translateUiString('Decrease')}
                                                        >
                                                            <Minus size={14} color={canRemove ? C.text : C.border} />
                                                        </Pressable>
                                                        <Text style={styles.qtyText}>{myQty}</Text>
                                                        <Pressable
                                                            onPress={() => {
                                                                // Clamp, don't skip: a fractional share (0.33 of 1)
                                                                // must land ON the cap rather than jump past it.
                                                                const nextQty = roundQty(Math.min(max, myQty + 1));
                                                                if (nextQty > myQty) setClaimQty(item.id, p.id, nextQty);
                                                            }}
                                                            style={styles.qtyBtn}
                                                            disabled={!canAdd}
                                                            accessibilityRole="button"
                                                            accessibilityLabel={translateUiString('Increase')}
                                                        >
                                                            <Plus size={14} color={canAdd ? C.text : C.border} />
                                                        </Pressable>
                                                    </View>
                                                )}

                                                <Text style={styles.claimAmount}>
                                                    {formatSplitAmount(roundMoney(myQty * item.unitPrice, currency), currency)}
                                                </Text>
                                            </View>
                                        );
                                    })}

                                    {remaining > 0 && !isEven && (
                                        <Text style={styles.remainingHint}>
                                            {remaining} {translateUiString('unclaimed')}
                                        </Text>
                                    )}
                                </View>
                            );
                        })}

                        <View style={styles.totalsCard}>
                            <Text style={styles.totalsTitle}>{translateUiString('Running totals')}</Text>
                            {participants.map((p) => {
                                const pt = splitResult.participantTotals.find((x) => x.participantId === p.id);
                                return (
                                    <View key={p.id} style={styles.totalRow}>
                                        <Text style={styles.totalName} numberOfLines={1} translate={false}>
                                            {participantLabel(p)}
                                        </Text>
                                        <Text style={styles.totalAmount}>
                                            {formatSplitAmount(pt ? pt.total : 0, currency)}
                                        </Text>
                                    </View>
                                );
                            })}
                        </View>

                        {!readOnly && (
                            <Pressable
                                style={[styles.nextBtn, saving && styles.nextBtnDisabled]}
                                onPress={handleSave}
                                disabled={saving}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Save changes')}
                            >
                                {saving ? (
                                    <ActivityIndicator color={C.bg} />
                                ) : (
                                    <Text style={styles.nextBtnText}>{translateUiString('Save changes')}</Text>
                                )}
                            </Pressable>
                        )}
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.border,
    },
    headerTitle: { color: C.text, fontSize: 17, fontWeight: '600' },
    body: { padding: 16, gap: 12, paddingBottom: 80 },
    stepSubheading: { color: C.muted, fontSize: 14, lineHeight: 20, marginBottom: 4 },
    emptyText: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 32 },
    notice: {
        backgroundColor: 'rgba(245, 158, 11, 0.10)',
        borderColor: 'rgba(245, 158, 11, 0.35)',
        borderWidth: 1, borderRadius: 12, padding: 12,
    },
    noticeText: { color: '#FDE68A', fontSize: 13, lineHeight: 18 },
    unassignedChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(245,158,11,0.08)',
        borderRadius: 10,
        padding: 10,
        borderWidth: 1,
        borderColor: C.amber,
    },
    unassignedText: { color: C.amber, fontSize: 13, fontWeight: '500', flex: 1 },
    claimItemCard: {
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: C.border,
        gap: 8,
    },
    claimItemHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    claimItemName: { color: C.text, fontSize: 15, fontWeight: '600', flex: 1 },
    claimItemPrice: { color: C.emerald, fontSize: 14, fontWeight: '700' },
    evenSplitRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 4,
    },
    evenSplitLabel: { color: C.muted, fontSize: 13 },
    claimParticipantRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 4,
    },
    claimAvatarWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
    claimAvatar: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
    claimAvatarInitial: { color: '#fff', fontSize: 13, fontWeight: '700' },
    claimParticipantName: { color: C.text, fontSize: 13, flexShrink: 1 },
    paidTag: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderRadius: 6,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    paidTagText: { color: C.emerald, fontSize: 10, fontWeight: '700' },
    qtyControl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    qtyBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: C.surfaceAlt,
        borderWidth: 1,
        borderColor: C.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    qtyText: { color: C.text, fontSize: 14, fontWeight: '600', minWidth: 20, textAlign: 'center' },
    claimAmount: { color: C.emerald, fontSize: 13, fontWeight: '600', minWidth: 60, textAlign: 'right' },
    remainingHint: { color: C.muted, fontSize: 12, fontStyle: 'italic' },
    totalsCard: {
        backgroundColor: C.surface,
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: C.border,
        gap: 8,
    },
    totalsTitle: { color: C.muted, fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
    totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    totalName: { color: C.text, fontSize: 14, flex: 1 },
    totalAmount: { color: C.emerald, fontSize: 15, fontWeight: '700' },
    nextBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: C.emerald,
        padding: 16,
        borderRadius: 12,
        marginTop: 24,
    },
    nextBtnDisabled: { opacity: 0.6 },
    nextBtnText: { color: C.bg, fontSize: 15, fontWeight: '700' },
    notFound: { color: C.text, fontSize: 16, fontWeight: '500' },
    notFoundBtn: { backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
    notFoundBtnText: { color: C.bg, fontWeight: '700', fontSize: 14 },
});

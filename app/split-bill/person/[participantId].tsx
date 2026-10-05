// app/split-bill/person/[participantId].tsx
//
// One person, one bill: exactly what THIS participant is paying for.
//
// The detail screen (app/split-bill/[id].tsx) stacks every participant as a
// card, which stops answering "what am I actually paying for?" the moment a
// bill has more than three people on it. Tapping a name lands here instead —
// the same figures, the same guards, nothing else on screen.
//
// Deliberately NOT a second source of truth: every number comes from the same
// hooks (`useSplitBills` / `useSplitBillClaims`) and the same pure helpers
// (`computeSplit`, `buildParticipantLines`) the bill screen uses, and every
// mutation goes through the same lib calls. If the two screens ever disagree
// it is a bug here, not a different rule.
//
// Editing is intentionally delegated rather than rebuilt:
//   * my own picks   → the join/claim flow (/join-split/<code>), which already
//                      supports re-submitting.
//   * who had what   → the organiser's assign screen.
//   * paying         → the bill screen's settle sheet via ?settle=1, so proof
//                      upload / part-payments live in exactly one place.

import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Bell, CheckCircle2, ChevronRight, XCircle } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/Pressable';
import SplitParticipantItems from '../../../components/SplitParticipantItems';
import { Text } from '../../../components/Text';
import { roundMoney } from '../../../constants/Currencies';
import { useProofImageUrl } from '../../../hooks/useProofImageUrl';
import { useSplitBillClaims, useSplitBills } from '../../../hooks/useSplitBills';
import { Analytics } from '../../../lib/analytics';
import { fillTokens, translateUiString } from '../../../lib/i18n/translationStore';
import { safeGoBack } from '../../../lib/navigation';
import { railDisplayName } from '../../../lib/settleRails';
import {
    claimAmountBill,
    formatSplitAmountIsolated,
    markParticipantPaid,
    recordReminderSent,
    rejectParticipantProof,
    remainingOwedLocal,
    visibleProofPath,
    type SplitBillParticipant,
} from '../../../lib/splitBill';
import { buildReminderMessage, canSendReminder, isChaseDue } from '../../../lib/splitReminders';
import { buildParticipantLines } from '../../../lib/splitBreakdown';
import { computeSplit } from '../../../lib/splitMath';
import { supabase } from '../../../lib/supabase';
import { resolveDisplayName } from '../../../lib/userDisplay';
import { noteSplitPaidBackForReview } from '../../../lib/reviewMoments';
import { confirmAction } from '../../../lib/webConfirm';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B', rose: '#EF4444',
};

function statusColor(s: SplitBillParticipant['status']) {
    switch (s) {
        case 'paid':     return { color: C.emerald };
        case 'declined': return { color: C.rose };
        case 'accepted': return { color: C.amber };
        default:         return { color: C.muted };
    }
}

type ParticipantProfile = { id: string; nickname: string | null; full_name: string | null; username: string | null };

export default function SplitBillPersonScreen() {
    const router = useRouter();
    const { participantId, bill: billParam } = useLocalSearchParams<{ participantId: string; bill?: string }>();
    const billId = billParam ? String(billParam) : '';

    const { bills, participantsByBill, loading, refreshing, refresh } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [acting, setActing] = useState(false);

    useEffect(() => {
        // getSession reads the stored session; getUser is a network call that
        // resolves to no user on any fetch failure, hiding every action here.
        supabase.auth.getSession().then(({ data: { session } }) => setViewerId(session?.user?.id ?? null));
    }, []);

    // Coming back from the assign / claim / settle flows must show the result,
    // not the state we left with — same focus refetch the bill screen runs.
    useFocusEffect(
        useCallback(() => {
            refresh();
        }, [refresh]),
    );

    const bill = bills.find((b) => b.id === billId);
    const participants = useMemo(
        () => (billId ? (participantsByBill[billId] ?? []) : []),
        [billId, participantsByBill],
    );
    const participant = participants.find((p) => p.id === participantId) ?? null;

    const { items: lineItems, claims: itemClaims } = useSplitBillClaims(billId || undefined, !!bill);

    // Rounding residue from computeSplit lands on the organizer's row, so the
    // organizer has to be identified the same way the bill screen does or one
    // person's share drifts by a penny between the two screens.
    const organizerParticipantId = useMemo(
        () => participants.find((p) => p.is_self)?.id ?? participants[0]?.id ?? '',
        [participants],
    );

    // The split is computed across EVERY participant even though we render one:
    // shares are relative (pro-rata tax/service), so a subset would be wrong.
    const split = useMemo(() => {
        if (!bill || participants.length === 0 || lineItems.length === 0) return null;
        return computeSplit(
            lineItems,
            itemClaims,
            participants.map((p) => ({ id: p.id, name: p.contact_name })),
            organizerParticipantId,
            Number(bill.total_amount),
            bill.currency,
        );
    }, [bill, participants, lineItems, itemClaims, organizerParticipantId]);

    const shareByParticipant = useMemo(() => {
        const m: Record<string, number> = {};
        for (const pt of split?.participantTotals ?? []) m[pt.participantId] = pt.total;
        return m;
    }, [split]);

    const extrasShareByParticipant = useMemo(() => {
        const m: Record<string, number> = {};
        if (!bill) return m;
        for (const pt of split?.participantTotals ?? []) {
            m[pt.participantId] = roundMoney(
                pt.taxShare + pt.serviceShare - pt.discountShare,
                bill.currency,
            );
        }
        return m;
    }, [split, bill]);

    const hasReceiptItems = useMemo(() => lineItems.some((i) => i.kind === 'item'), [lineItems]);

    // Nickname beats the denormalized contact_name captured at bill creation,
    // so a rename shows up here without a backfill. One row, one query.
    const [profile, setProfile] = useState<ParticipantProfile | null>(null);
    const participantUserId = participant?.user_id ?? null;
    useEffect(() => {
        if (!participantUserId) return;
        let alive = true;
        supabase
            .from('profiles')
            .select('id, nickname, full_name, username')
            .eq('id', participantUserId)
            .maybeSingle()
            .then(({ data }) => {
                if (alive && data) setProfile(data as ParticipantProfile);
            });
        return () => { alive = false; };
    }, [participantUserId]);

    const displayName = participant
        ? (resolveDisplayName(profile, '').trim() || participant.contact_name)
        : '';

    const handleConfirmProof = useCallback(async () => {
        if (!participant) return;
        setActing(true);
        try {
            const method =
                participant.settle_rail && participant.settle_rail !== 'bank' && participant.settle_rail !== 'cash'
                    ? 'pis'
                    : 'cash';
            await markParticipantPaid({
                participantId: participant.id,
                method,
                paymentReference: participant.payment_reference ?? undefined,
                idempotencyKey: `proof-confirm:${participant.id}:${participant.amount_paid ?? 0}:${participant.pending_amount ?? 'remaining'}`,
            });
            Analytics.settleConfirmed();
            if (bill?.direction === 'owed_to_me') noteSplitPaidBackForReview(viewerId);
            await refresh();
        } catch (err) {
            Alert.alert(
                translateUiString('Failed'),
                err instanceof Error ? err.message : translateUiString('Try again.'),
            );
        } finally {
            setActing(false);
        }
    }, [participant, bill?.direction, viewerId, refresh]);

    // Saying no sends the payer a push, so it takes one extra, deliberate tap.
    const handleRejectProof = useCallback(() => {
        if (!participant) return;
        confirmAction(
            translateUiString("Didn't get it?"),
            translateUiString("We'll let them know it hasn't arrived."),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                {
                    text: translateUiString('Tell them'),
                    style: 'destructive',
                    onPress: async () => {
                        setActing(true);
                        try {
                            await rejectParticipantProof(participant.id);
                            Analytics.settleRejected();
                            await refresh();
                        } catch (err) {
                            Alert.alert(
                                translateUiString('Failed'),
                                err instanceof Error ? err.message : translateUiString('Try again.'),
                            );
                        } finally {
                            setActing(false);
                        }
                    },
                },
            ],
        );
    }, [participant, refresh]);

    // The screenshot opens in the app's own viewer, never the browser.
    const handleViewProof = useCallback(() => {
        if (!participant) return;
        const path = encodeURIComponent(visibleProofPath(participant) ?? '');
        router.push(`/split-bill/proof/${participant.id}?bill=${billId}&path=${path}` as never);
    }, [participant, billId, router]);

    // Chasing is a share sheet, not a push: the person who owes money usually
    // isn't an app user at all (user_id is NULL until they claim), so WhatsApp
    // or SMS from the creator's own phone is the only thing that reaches them.
    // The counter write is best-effort and must never block or fail the share.
    const handleSendReminder = useCallback(async () => {
        if (!bill || !participant) return;
        const message = buildReminderMessage({ bill, participant, displayName });
        try {
            const result = await Share.share({ message });
            if (result.action === Share.dismissedAction) return;
        } catch {
            return;
        }
        await recordReminderSent(participant.id);
        refresh();
    }, [bill, participant, displayName, refresh]);

    const header = (title: string) => (
        <View style={styles.header}>
            <Pressable
                onPress={() => safeGoBack('/split-bill')}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Back')}
            >
                <ArrowLeft size={24} color={C.text} />
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1} translate={false}>{title}</Text>
            <View style={{ width: 24 }} />
        </View>
    );

    if (!bill || !participant) {
        // Same three cases the bill screen handles: first fetch, then a real
        // empty state rather than a spinner the user can never escape.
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
                        {header(translateUiString('Split bill'))}
                        <View style={styles.center}>
                            <Text style={styles.notFoundText}>
                                {translateUiString('This person is no longer on this bill.')}
                            </Text>
                            <Pressable
                                onPress={() => router.replace('/split-bill')}
                                style={styles.notFoundBtn}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Back to bills')}
                            >
                                <Text style={styles.notFoundBtnText}>{translateUiString('Back to bills')}</Text>
                            </Pressable>
                        </View>
                    </>
                )}
            </SafeAreaView>
        );
    }

    const p = participant;
    const isMine = p.user_id === viewerId;
    const isCreator = !!viewerId && bill.creator_id === viewerId;
    const isSelfClaim = bill.claim_mode === 'self';
    const billOpen = bill.status === 'open' && !bill.finalized_at;

    // Every guard below is lifted verbatim from app/split-bill/[id].tsx — see
    // the comments there for why each branch exists.
    const hideSettleBeforeFinalize = isSelfClaim && !bill.finalized_at;
    const canSettleOwnRowEarly = isMine && remainingOwedLocal(p) > 0;
    const hideActions =
        (bill.direction === 'owed_to_me' && p.is_self === true)
        || (hideSettleBeforeFinalize && !canSettleOwnRowEarly);
    const preFinalize = isSelfClaim && !bill.finalized_at;
    const useOwnProvisional = preFinalize && isMine && Number(p.amount_owed) > 0;
    const showLiveFigure = preFinalize && !useOwnProvisional;
    const pendingProof = p.proof_status === 'submitted' && p.status !== 'paid';
    const rejectedProof = p.proof_status === 'rejected' && p.status !== 'paid';
    const myLines = hasReceiptItems
        ? buildParticipantLines(lineItems, itemClaims, p.id, bill.currency)
        : [];

    // Money already in flight freezes the picks: re-submitting claims after a
    // payment (or a proof awaiting confirmation) would move an amount somebody
    // has already paid against. Same predicate the assign screen locks on.
    const rowLocked = p.status === 'paid' || Number(p.amount_paid || 0) > 0 || p.proof_status === 'submitted';
    const canEditOwnPicks = isMine && isSelfClaim && billOpen && !rowLocked;
    const canEditAssignments = isCreator && hasReceiptItems && billOpen;
    const remaining = remainingOwedLocal(p);
    // Same gate as the bill screen's action row: a settled or declined row
    // never shows Pay, and while a proof is awaiting the creditor the primary
    // CTA gives way to "Add screenshot / change" — a second declaration would
    // overwrite the pending_amount the creditor may be mid-confirm on.
    const canPay = isMine && remaining > 0 && !hideActions
        && p.status !== 'paid' && p.status !== 'declined' && !pendingProof;
    const canAmendProof = isMine && pendingProof && !hideActions;
    // The button is never capped — only the "overdue" badge is. See
    // lib/splitReminders.ts for why those are two different questions.
    const showReminder = canSendReminder({ participant: p, bill, isCreator });
    const chaseDue = isChaseDue({ participant: p, bill, now: Date.now() });

    const amountOwed = showLiveFigure ? (shareByParticipant[p.id] ?? 0) : Number(p.amount_owed);
    const proofPath = visibleProofPath(p);
    const confirmLabel = fillTokens(
        translateUiString('Confirm {amount} received'),
        { '{amount}': formatSplitAmountIsolated(claimAmountBill(p), bill.currency) },
    );

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            {header(displayName)}

            <ScrollView
                contentContainerStyle={styles.body}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.emerald} />}
            >
                <Text style={styles.billTitle} numberOfLines={2} translate={false}>{bill.title}</Text>

                <View style={styles.amountCard}>
                    <Text style={styles.amountLabel}>
                        {translateUiString(isMine ? 'Your share' : 'Their share')}
                    </Text>
                    <Text style={styles.amountValue} translate={false}>
                        {formatSplitAmountIsolated(amountOwed, bill.currency)}
                    </Text>
                    <Text style={styles.amountMeta}>
                        <Text style={statusColor(p.status)}>{p.status}</Text>
                        {showLiveFigure && (
                            <Text style={styles.amountMetaLive}>{' '}{translateUiString('· live')}</Text>
                        )}
                    </Text>

                    {Number(p.amount_paid || 0) > 0 && p.status !== 'paid' && (
                        <Text style={styles.progress} translate={false}>
                            {fillTokens(
                                translateUiString('{paid} of {total} paid · {left} left'),
                                {
                                    '{paid}': formatSplitAmountIsolated(Number(p.amount_paid), bill.currency),
                                    '{total}': formatSplitAmountIsolated(Number(p.amount_owed), bill.currency),
                                    '{left}': formatSplitAmountIsolated(
                                        Math.max(0, Number(p.amount_owed) - Number(p.amount_paid)),
                                        bill.currency,
                                    ),
                                },
                            )}
                        </Text>
                    )}

                    {/* The claimed amount lives on the Confirm button below,
                        which names exactly what it will record. */}
                    {pendingProof && isCreator && (
                        <Text style={styles.pendingNote}>
                            {translateUiString("Says they've paid via")}{' '}
                            {railDisplayName(p.settle_rail)}
                            {p.payment_reference ? ` · ref ${p.payment_reference}` : ''}
                        </Text>
                    )}
                    {pendingProof && isMine && (
                        <Text style={styles.pendingNote}>{translateUiString('Awaiting confirmation')}</Text>
                    )}
                    {rejectedProof && isMine && (
                        <Text style={styles.rejectedNote}>
                            {translateUiString("Creditor didn't receive this — try again")}
                        </Text>
                    )}

                    {p.status === 'paid' && (
                        <View style={styles.statusIconRow}>
                            <CheckCircle2 size={18} color={C.emerald} />
                            <Text style={styles.statusIconText}>{translateUiString('Settled')}</Text>
                        </View>
                    )}
                    {p.status === 'declined' && (
                        <View style={styles.statusIconRow}>
                            <XCircle size={18} color={C.rose} />
                            <Text style={styles.statusIconTextRose}>{translateUiString('Declined this bill')}</Text>
                        </View>
                    )}

                    {showReminder && chaseDue && (
                        <Text style={styles.chaseNote}>
                            {translateUiString('Still unsettled — worth a nudge')}
                        </Text>
                    )}
                </View>

                {/* The screenshot is the evidence the decision below rests on,
                    so it sits right under the amount, big enough to read at a
                    glance. Only the organiser and the payer ever see it. */}
                {!!proofPath && (isCreator || isMine) && (
                    // Keyed by path: a new upload starts a fresh preview.
                    <ProofPreview key={proofPath} proofPath={proofPath} onPress={handleViewProof} />
                )}

                {/* An IOU or hand-typed bill carries no receipt lines — the
                    amount above IS the whole story, so no empty items card. */}
                {hasReceiptItems && (
                    <View style={styles.itemsCard}>
                        <Text style={styles.sectionTitle}>
                            {translateUiString(isMine ? "What you're paying for" : "What they're paying for")}
                        </Text>
                        <SplitParticipantItems
                            lines={myLines}
                            extrasShare={extrasShareByParticipant[p.id] ?? 0}
                            currency={bill.currency}
                            emptyState={
                                myLines.length > 0
                                    ? null
                                    : isSelfClaim && !bill.finalized_at
                                      ? 'not_picked'
                                      : 'no_items'
                            }
                        />
                    </View>
                )}

                {canEditOwnPicks && (
                    <Pressable
                        style={styles.actionBtn}
                        onPress={() => router.push(`/join-split/${bill.invite_code}` as never)}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Edit my items')}
                    >
                        <Text style={styles.actionBtnText}>{translateUiString('Edit my items')}</Text>
                    </Pressable>
                )}

                {canEditAssignments && (
                    <Pressable
                        style={styles.actionBtn}
                        onPress={() => router.push(`/split-bill/assign/${bill.id}` as never)}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Edit who had what')}
                    >
                        <Text style={styles.actionBtnText}>{translateUiString('Edit who had what')}</Text>
                    </Pressable>
                )}

                {canPay && (
                    <Pressable
                        // The settle sheet (proof upload, part-payments, rails)
                        // stays on the bill screen — ?settle=1 auto-opens it on
                        // the viewer's own row rather than cloning it here.
                        style={[styles.actionBtn, styles.actionBtnPrimary]}
                        onPress={() => router.push(`/split-bill/${bill.id}?settle=1` as never)}
                        accessibilityRole="button"
                        accessibilityLabel={fillTokens(
                            translateUiString('Pay {amount}'),
                            { '{amount}': formatSplitAmountIsolated(remaining, p.currency_code ?? bill.currency) },
                        )}
                    >
                        <Text style={styles.actionBtnPrimaryText} translate={false}>
                            {fillTokens(
                                translateUiString('Pay {amount}'),
                                { '{amount}': formatSplitAmountIsolated(remaining, p.currency_code ?? bill.currency) },
                            )}
                        </Text>
                    </Pressable>
                )}

                {canAmendProof && (
                    <Pressable
                        style={styles.actionBtn}
                        onPress={() => router.push(`/split-bill/${bill.id}?settle=1` as never)}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Add screenshot / change')}
                    >
                        <Text style={styles.actionBtnText}>{translateUiString('Add screenshot / change')}</Text>
                    </Pressable>
                )}

                {/* One decision: the button names the exact amount it records,
                    and "didn't get it" is a quiet link that steps aside while
                    Confirm is working. The screenshot is the preview above. */}
                {pendingProof && isCreator && !hideActions && (
                    <View>
                        <Pressable
                            style={[styles.actionBtn, styles.actionBtnPrimary, acting && { opacity: 0.6 }]}
                            onPress={handleConfirmProof}
                            disabled={acting}
                            accessibilityRole="button"
                            accessibilityLabel={confirmLabel}
                        >
                            {acting
                                ? <ActivityIndicator color={C.bg} />
                                : <Text style={styles.actionBtnPrimaryText} translate={false}>{confirmLabel}</Text>}
                        </Pressable>
                        {!acting && (
                            <Pressable
                                style={styles.linkBtn}
                                onPress={handleRejectProof}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString("I didn't get it")}
                            >
                                <Text style={styles.linkBtnText}>{translateUiString("I didn't get it")}</Text>
                            </Pressable>
                        )}
                    </View>
                )}

                {showReminder && (
                    <Pressable
                        style={[styles.actionBtn, chaseDue && styles.actionBtnChase]}
                        onPress={handleSendReminder}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Send reminder')}
                    >
                        <Bell size={14} color={chaseDue ? C.amber : C.text} />
                        <Text style={chaseDue ? styles.actionBtnChaseText : styles.actionBtnText}>
                            {translateUiString('Send reminder')}
                        </Text>
                    </Pressable>
                )}

                <Pressable
                    // The viewer came FROM the bill — return to it rather than
                    // stacking a second copy (bill → person → bill → person…).
                    onPress={() => safeGoBack(`/split-bill/${bill.id}` as never)}
                    style={styles.linkBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('See the whole bill')}
                >
                    <Text style={styles.linkBtnText}>{translateUiString('See the whole bill')}</Text>
                </Pressable>
            </ScrollView>
        </SafeAreaView>
    );
}

// Payment screenshots are nearly always tall phone captures. Starting from that
// shape keeps the frame from jumping when the real proportions arrive.
const PREVIEW_HEIGHT = 240;
const PHONE_SCREENSHOT_ASPECT = 0.46;

/**
 * The payment screenshot, shown as itself rather than behind a button. The
 * whole card opens the full-screen viewer, which owns zoom and retry, so a
 * failed load here still leads somewhere useful.
 */
function ProofPreview({ proofPath, onPress }: { proofPath: string; onPress: () => void }) {
    const { state } = useProofImageUrl(proofPath);
    const [aspect, setAspect] = useState(PHONE_SCREENSHOT_ASPECT);
    const [failed, setFailed] = useState(false);

    return (
        <Pressable
            style={styles.proofCard}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('View payment screenshot')}
        >
            <View style={styles.proofFrame}>
                {state.status === 'ready' && !failed ? (
                    <Image
                        source={{ uri: state.url }}
                        style={[styles.proofImage, { aspectRatio: aspect }]}
                        resizeMode="cover"
                        onLoad={(e) => {
                            const { width, height } = e.nativeEvent.source ?? {};
                            if (width && height) setAspect(width / height);
                        }}
                        onError={() => setFailed(true)}
                        accessible={false}
                    />
                ) : state.status === 'error' || failed ? (
                    <Text style={styles.proofError}>{translateUiString("Couldn't load the screenshot.")}</Text>
                ) : (
                    <ActivityIndicator color={C.muted} />
                )}
            </View>
            <View style={styles.proofFooter}>
                <Text style={styles.proofLabel}>{translateUiString('Payment screenshot')}</Text>
                <ChevronRight size={16} color={C.muted} />
            </View>
        </Pressable>
    );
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
    notFoundText: { color: C.text, fontSize: 15, fontWeight: '600', textAlign: 'center', paddingHorizontal: 24 },
    notFoundBtn: {
        backgroundColor: C.emerald, paddingHorizontal: 20, paddingVertical: 12,
        borderRadius: 10, marginTop: 16,
    },
    notFoundBtnText: { color: C.bg, fontWeight: '700', fontSize: 14 },
    // No flex:1 here — it collapses the content and kills scrolling.
    body: { padding: 16, gap: 12, paddingBottom: 32 },
    billTitle: { color: C.muted, fontSize: 13 },
    amountCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 18,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    amountLabel: { color: C.muted, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
    amountValue: { color: C.text, fontSize: 32, fontWeight: '700', marginVertical: 4 },
    amountMeta: { color: C.muted, fontSize: 12 },
    amountMetaLive: { color: C.emerald, fontSize: 11, fontWeight: '600' },
    progress: { color: C.amber, fontSize: 12, marginTop: 8, fontWeight: '600' },
    pendingNote: { color: C.amber, fontSize: 12, marginTop: 6, fontWeight: '500' },
    rejectedNote: { color: C.rose, fontSize: 12, marginTop: 6, fontStyle: 'italic' },
    chaseNote: { color: C.amber, fontSize: 12, marginTop: 10, fontWeight: '600' },
    statusIconRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 },
    statusIconText: { color: C.emerald, fontSize: 13, fontWeight: '600' },
    statusIconTextRose: { color: C.rose, fontSize: 13, fontWeight: '600' },
    itemsCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 16,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    sectionTitle: {
        color: C.muted, fontSize: 12, fontWeight: '700',
        textTransform: 'uppercase', letterSpacing: 0.5,
    },
    actionBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        paddingHorizontal: 12, paddingVertical: 12, borderRadius: 10,
        borderWidth: 1, borderColor: C.border, backgroundColor: C.surface,
    },
    actionBtnPrimary: { backgroundColor: C.emerald, borderColor: C.emerald, minHeight: 48 },
    actionBtnPrimaryText: { color: C.bg, fontSize: 15, fontWeight: '700' },
    actionBtnText: { color: C.text, fontSize: 14, fontWeight: '500' },
    actionBtnChase: { borderColor: C.amber },
    actionBtnChaseText: { color: C.amber, fontSize: 14, fontWeight: '600' },
    linkBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
    linkBtnText: { color: C.muted, fontSize: 13, fontWeight: '500' },
    proofCard: {
        backgroundColor: C.surface, borderRadius: 14, overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    // A darker well than the card, so the screenshot reads as a picture.
    proofFrame: {
        height: PREVIEW_HEIGHT + 32, paddingVertical: 16,
        alignItems: 'center', justifyContent: 'center', backgroundColor: '#0B1220',
    },
    proofImage: { height: PREVIEW_HEIGHT, maxWidth: '100%', borderRadius: 10 },
    proofError: { color: C.muted, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
    proofFooter: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingVertical: 14,
    },
    proofLabel: { color: C.text, fontSize: 14, fontWeight: '600' },
});

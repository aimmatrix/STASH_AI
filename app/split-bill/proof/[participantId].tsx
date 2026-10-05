// app/split-bill/proof/[participantId].tsx  (?bill=<billId>&path=<storage path>)
//
// A payment screenshot, full screen, inside the app. It used to open as a
// signed storage link in Safari: a browser tab, a long URL, and no way back to
// the Confirm button. Here the picture is the whole screen and the one decision
// it exists for sits directly under it.
//
// Reached from the person screen's preview and the bill screen's "View
// screenshot" / "View proof". Callers pass the screenshot's storage path so the
// picture is on screen the moment the viewer opens (its signed URL is usually
// cached already); the words under it follow once the bill has loaded. From
// then on the row decides: the organiser and the payer see the screenshot,
// nobody else does, even with a hand-made link.
//
// Same rows (useSplitBills) and the same two calls
// (markParticipantPaid / rejectParticipantProof) as those screens. The Confirm
// guard is theirs plus "the bill is still open" (the server refuses a closed
// one), so the viewer never offers a decision they deliberately hide.

import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { CheckCircle2, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
import { ZoomableImage } from '../../../components/ZoomableImage';
import { useProofImageUrl } from '../../../hooks/useProofImageUrl';
import { useSplitBills, type SplitBillWithMode } from '../../../hooks/useSplitBills';
import { Analytics } from '../../../lib/analytics';
import { fillTokens, translateUiString } from '../../../lib/i18n/translationStore';
import { dismissModal } from '../../../lib/navigation';
import { railDisplayName } from '../../../lib/settleRails';
import {
    claimAmountBill,
    formatSplitAmountIsolated,
    markParticipantPaid,
    rejectParticipantProof,
    remainingOwedLocal,
    visibleProofPath,
    type SplitBillParticipant,
} from '../../../lib/splitBill';
import { supabase } from '../../../lib/supabase';
import { noteSplitPaidBackForReview } from '../../../lib/reviewMoments';
import { confirmAction } from '../../../lib/webConfirm';

const C = {
    bg: '#000000', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
    rose: '#F87171', ink: '#111827', chrome: 'rgba(255,255,255,0.14)',
};

export default function SplitProofScreen() {
    const { participantId, bill: billParam, path: pathParam } =
        useLocalSearchParams<{ participantId: string; bill?: string; path?: string }>();
    const billId = billParam ? String(billParam) : '';

    const { bills, participantsByBill, loading, refreshing } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [acting, setActing] = useState(false);
    // Per URL, so a retry or a new upload starts from a clean slate.
    const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    // Insets from the provider, not a native SafeAreaView: inside a
    // fullScreenModal the native view reported no top inset and the close
    // button sat on the status bar.
    const insets = useSafeAreaInsets();
    const topBarStyle = [styles.topBar, { paddingTop: insets.top }];

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => setViewerId(session?.user?.id ?? null));
    }, []);

    const bill = bills.find((b) => b.id === billId);
    const participant = (billId ? (participantsByBill[billId] ?? []) : [])
        .find((p) => p.id === participantId) ?? null;
    const loaded = !!bill && !!participant;
    // Once the row is in it decides, never the link: a proof cleared since the
    // link was made must not be signed again, and only the organiser and the
    // payer may see it.
    const mayView = !loaded
        || (!!viewerId && (bill.creator_id === viewerId || participant.user_id === viewerId));
    const imagePath = !mayView
        ? null
        : participant
            ? visibleProofPath(participant)
            : (pathParam ? String(pathParam) : null);
    const { state: image, retry } = useProofImageUrl(imagePath);

    // A deep link has nothing under it to pop back to, so fall back to the
    // person screen this viewer belongs to.
    const close = useCallback(() => {
        dismissModal(
            (billId && participantId
                ? `/split-bill/person/${participantId}?bill=${billId}`
                : '/split-bill') as never,
        );
    }, [billId, participantId]);

    const handleConfirm = useCallback(async () => {
        if (!participant) return;
        setActing(true);
        try {
            const method =
                participant.settle_rail && participant.settle_rail !== 'bank' && participant.settle_rail !== 'cash'
                    ? 'pis'
                    : 'cash';
            // Same idempotency key as the person and bill screens, so a Confirm
            // tapped here and there for the same claim applies once.
            await markParticipantPaid({
                participantId: participant.id,
                method,
                paymentReference: participant.payment_reference ?? undefined,
                idempotencyKey: `proof-confirm:${participant.id}:${participant.amount_paid ?? 0}:${participant.pending_amount ?? 'remaining'}`,
            });
            Analytics.settleConfirmed();
            if (bill?.direction === 'owed_to_me') noteSplitPaidBackForReview(viewerId);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            close();
        } catch (err) {
            setActing(false);
            Alert.alert(
                translateUiString('Failed'),
                err instanceof Error ? err.message : translateUiString('Try again.'),
            );
        }
    }, [participant, bill?.direction, viewerId, close]);

    // Saying no sends the payer a push, so it takes one extra, deliberate tap.
    const handleReject = useCallback(() => {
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
                            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
                            close();
                        } catch (err) {
                            setActing(false);
                            Alert.alert(
                                translateUiString('Failed'),
                                err instanceof Error ? err.message : translateUiString('Try again.'),
                            );
                        }
                    },
                },
            ],
        );
    }, [participant, close]);

    const closeButton = (
        <Pressable
            onPress={close}
            style={styles.closeBtn}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('Close')}
        >
            <X size={22} color={C.text} />
        </Pressable>
    );

    const stillFetching = (loading || refreshing) && !loaded;
    if (!imagePath || (!stillFetching && !loaded)) {
        return (
            <View style={styles.screen}>
                <StatusBar style="light" />
                <View style={topBarStyle}>{closeButton}</View>
                <View style={styles.center}>
                    {stillFetching
                        ? <ActivityIndicator color={C.text} />
                        : <Text style={styles.message}>{translateUiString('No screenshot to show.')}</Text>}
                </View>
            </View>
        );
    }

    const imageUrl = image.status === 'ready' ? image.url : null;
    const imageFailed = image.status === 'error' || (!!imageUrl && failedUrl === imageUrl);
    const showSpinner = !imageFailed && (!imageUrl || loadedUrl !== imageUrl);
    const name = participant?.contact_name ?? '';

    return (
        <View style={styles.screen}>
            <StatusBar style="light" />
            <View style={topBarStyle}>{closeButton}</View>

            <View style={styles.imageArea}>
                {imageUrl && !imageFailed && (
                    <ZoomableImage
                        key={imageUrl}
                        uri={imageUrl}
                        onLoad={() => setLoadedUrl(imageUrl)}
                        onError={() => setFailedUrl(imageUrl)}
                        accessibilityLabel={name
                            ? fillTokens(translateUiString('Payment screenshot from {name}'), { '{name}': name })
                            : translateUiString('Payment screenshot')}
                        style={styles.image}
                    />
                )}
                {showSpinner && (
                    <View style={styles.overlay} pointerEvents="none">
                        <ActivityIndicator color={C.text} />
                    </View>
                )}
                {imageFailed && (
                    <View style={styles.overlay}>
                        <Text style={styles.message}>{translateUiString("Couldn't load the screenshot.")}</Text>
                        <Pressable
                            onPress={retry}
                            style={styles.linkBtn}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Try again')}
                        >
                            <Text style={styles.linkText}>{translateUiString('Try again')}</Text>
                        </Pressable>
                    </View>
                )}
            </View>

            <View style={[styles.panel, { paddingBottom: Math.max(insets.bottom, 16) }]}>
                {bill && participant ? (
                    <ProofDecision
                        bill={bill}
                        p={participant}
                        viewerId={viewerId}
                        acting={acting}
                        onConfirm={handleConfirm}
                        onReject={handleReject}
                    />
                ) : (
                    // The picture can arrive before the bill does; hold the
                    // panel's usual space so the image doesn't jump.
                    <View style={styles.panelLoading}>
                        <ActivityIndicator color={C.muted} />
                    </View>
                )}
            </View>
        </View>
    );
}

/**
 * Who says what, and the one decision on it. Rendered only once the bill and
 * the row are in, so every figure is the real one.
 */
function ProofDecision({ bill, p, viewerId, acting, onConfirm, onReject }: {
    bill: SplitBillWithMode;
    p: SplitBillParticipant;
    viewerId: string | null;
    acting: boolean;
    onConfirm: () => void;
    onReject: () => void;
}) {
    const isMine = !!viewerId && p.user_id === viewerId;
    const isCreator = !!viewerId && bill.creator_id === viewerId;

    // The person screen's guard (itself lifted from the bill screen): the
    // organiser's own share is never a debt, and on a self-claim bill the
    // other rows' actions wait for finalize.
    const hideSettleBeforeFinalize = bill.claim_mode === 'self' && !bill.finalized_at;
    const canSettleOwnRowEarly = isMine && remainingOwedLocal(p) > 0;
    const hideActions =
        (bill.direction === 'owed_to_me' && p.is_self === true)
        || (hideSettleBeforeFinalize && !canSettleOwnRowEarly);
    const pendingProof = p.proof_status === 'submitted' && p.status !== 'paid';
    const rejectedProof = p.proof_status === 'rejected' && p.status !== 'paid';
    const confirmed = p.status === 'paid' || p.proof_status === 'verified';
    const canDecide = pendingProof && isCreator && !hideActions && bill.status === 'open';

    // An amount is only named while a claim is live: that is the one figure
    // the screenshot stands for. A confirmed instalment or a rejected claim
    // gets no number rather than a wrong one. The organiser reads the bill's
    // currency (what Confirm records); the payer reads their own.
    const claimForOrganiser = formatSplitAmountIsolated(claimAmountBill(p), bill.currency);
    const payerRemaining = remainingOwedLocal(p);
    const payerDeclared = Number(p.pending_amount_local || 0);
    const claimForPayer = formatSplitAmountIsolated(
        payerDeclared > 0 ? Math.min(payerDeclared, payerRemaining) : payerRemaining,
        p.currency_code || bill.currency,
    );

    const headline = pendingProof
        ? (isMine
            ? fillTokens(translateUiString('Your payment of {amount}'), { '{amount}': claimForPayer })
            : fillTokens(translateUiString('{name} says they paid {amount}'), {
                '{name}': p.contact_name,
                '{amount}': claimForOrganiser,
            }))
        : (isMine
            ? translateUiString('Payment screenshot')
            : fillTokens(translateUiString('Payment screenshot from {name}'), { '{name}': p.contact_name }));

    // Which app to check, and the reference to look for in it.
    const method = p.settle_rail === 'cash'
        ? translateUiString('In cash')
        : p.settle_rail
            ? fillTokens(translateUiString('Via {method}'), { '{method}': translateUiString(railDisplayName(p.settle_rail)) })
            : '';
    const reference = p.payment_reference
        ? fillTokens(translateUiString('Ref {ref}'), { '{ref}': p.payment_reference })
        : '';
    const detail = [method, reference].filter(Boolean).join(' · ');
    const confirmLabel = fillTokens(translateUiString('Confirm {amount} received'), { '{amount}': claimForOrganiser });

    return (
        <>
            <Text style={styles.headline} translate={false}>{headline}</Text>
            {!!detail && <Text style={styles.detail} translate={false}>{detail}</Text>}

            {canDecide ? (
                <>
                    <Pressable
                        style={[styles.primaryBtn, acting && styles.primaryBtnBusy]}
                        onPress={onConfirm}
                        disabled={acting}
                        accessibilityRole="button"
                        accessibilityLabel={confirmLabel}
                    >
                        {acting
                            ? <ActivityIndicator color={C.ink} />
                            : <Text style={styles.primaryBtnText} translate={false}>{confirmLabel}</Text>}
                    </Pressable>
                    {/* Secondary is a quiet link, and it steps aside while
                        the primary is working. */}
                    {!acting && (
                        <Pressable
                            style={styles.linkBtn}
                            onPress={onReject}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString("I didn't get it")}
                        >
                            <Text style={styles.linkText}>{translateUiString("I didn't get it")}</Text>
                        </Pressable>
                    )}
                </>
            ) : confirmed ? (
                <View style={styles.statusRow}>
                    <CheckCircle2 size={18} color={C.emerald} />
                    <Text style={styles.statusPaid}>{translateUiString('Confirmed')}</Text>
                </View>
            ) : rejectedProof ? (
                <Text style={styles.statusRejected}>
                    {translateUiString(isMine ? "Creditor didn't receive this — try again" : 'Marked as not received')}
                </Text>
            ) : pendingProof ? (
                <Text style={styles.statusWaiting}>{translateUiString('Awaiting confirmation')}</Text>
            ) : null}
        </>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: C.bg },
    topBar: { paddingHorizontal: 16, paddingBottom: 8 },
    closeBtn: {
        width: 40, height: 40, borderRadius: 20, marginTop: 8,
        alignItems: 'center', justifyContent: 'center', backgroundColor: C.chrome,
    },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    imageArea: { flex: 1 },
    image: { flex: 1 },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32,
    },
    message: { color: C.muted, fontSize: 15, textAlign: 'center' },
    panel: { paddingHorizontal: 20, paddingTop: 16 },
    panelLoading: { minHeight: 150, alignItems: 'center', justifyContent: 'center' },
    headline: { color: C.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
    detail: { color: C.muted, fontSize: 13, marginTop: 6, textAlign: 'center' },
    primaryBtn: {
        marginTop: 20, minHeight: 52, borderRadius: 14, backgroundColor: C.emerald,
        alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16,
    },
    primaryBtnBusy: { opacity: 0.7 },
    primaryBtnText: { color: C.ink, fontSize: 16, fontWeight: '700' },
    linkBtn: { alignItems: 'center', paddingVertical: 14 },
    linkText: { color: C.muted, fontSize: 15, fontWeight: '600' },
    statusRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: 6, marginTop: 16, marginBottom: 12,
    },
    statusPaid: { color: C.emerald, fontSize: 15, fontWeight: '600' },
    statusRejected: { color: C.rose, fontSize: 14, textAlign: 'center', marginTop: 16, marginBottom: 12 },
    statusWaiting: { color: C.muted, fontSize: 14, textAlign: 'center', marginTop: 16, marginBottom: 12 },
});

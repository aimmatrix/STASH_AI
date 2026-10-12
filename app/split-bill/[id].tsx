// app/split-bill/[id].tsx
//
// Split bill detail: header + per-participant rows with status + actions.
// Creator sees Mark Paid / Cancel; participants see Pay via bank / Mark cash.

import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
    ArrowLeft,
    Bell,
    Building2,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Pencil,
    XCircle,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { CopyButton, DeleteButton, ShareButton } from '../../components/ui/ActionButtons';
import * as Clipboard from 'expo-clipboard';
import { SafeAreaView } from 'react-native-safe-area-context';
import { safeGoBack } from '../../lib/navigation';
import { noteSplitPaidBackForReview } from '../../lib/reviewMoments';
import { confirmAction } from '../../lib/webConfirm';
import { useSplitBills, useSplitBillClaims } from '../../hooks/useSplitBills';
import {
    fetchSplitPayments,
    finalizeSplitBill,
    formatSplitAmount,
    formatSplitAmountIsolated,
    markParticipantPaid,
    pickProofScreenshot,
    recordReminderSent,
    rejectParticipantProof,
    remainingOwedLocal,
    settleParticipant,
    SplitBillParticipant,
    visibleProofPath,
    type SplitPayment,
} from '../../lib/splitBill';
import { computeSplit } from '../../lib/splitMath';
import { buildItemClaimants, buildParticipantLines } from '../../lib/splitBreakdown';
import { cardStartsExpanded } from '../../lib/splitCardCollapse';
import { roundMoney } from '../../constants/Currencies';
import SplitReceiptCard from '../../components/SplitReceiptCard';
import SplitParticipantItems from '../../components/SplitParticipantItems';
import { Analytics, track } from '../../lib/analytics';
import { amountBand, currencyIso, safeEmit } from '../../lib/analyticsPolicy';
import { translateUiString, fillTokens } from '../../lib/i18n/translationStore';
import { buildShareMessage } from '../../lib/inviteLinks';
import { buildReminderMessage, canSendReminder, isChaseDue } from '../../lib/splitReminders';
import { supabase } from '../../lib/supabase';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { resolveDisplayName } from '../../lib/userDisplay';
import { SettleUpSheet, type SettleUpSheetRef, type SettleMethod } from '../../components/SettleUpSheet';
import { paymentReference, railDisplayName } from '../../lib/settleRails';
import { fetchCreditorMethods, type RevealedMethod } from '../../lib/paymentHandles';
import PayMeCard from '../../components/PayMeCard';
import { SplitNotifyRow } from '../../components/SplitNotifyRow';

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', amber: '#F59E0B', rose: '#EF4444',
};

export default function SplitBillDetailScreen() {
    const router = useRouter();
    // `settle=1` is the hand-off from the claim flow: land here with the
    // settle sheet already open on the viewer's own row.
    const { id, settle } = useLocalSearchParams<{ id: string; settle?: string }>();
    const { bills, participantsByBill, namesByUserId, loading, refreshing, refresh } = useSplitBills();
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [actingId, setActingId] = useState<string | null>(null);
    const settleSheetRef = useRef<SettleUpSheetRef>(null);
    // One-shot latch for the ?settle=1 auto-open. Without it every refresh
    // (and the focus refetch) would re-open a sheet the user just dismissed.
    const autoSettleOpenedRef = useRef(false);
    const [settleTarget, setSettleTarget] = useState<SplitBillParticipant | null>(null);
    const [creditorMethods, setCreditorMethods] = useState<RevealedMethod[]>([]);
    const [settleSubmitting, setSettleSubmitting] = useState(false);
    // Partial-payment history. RLS scopes it: the creator gets every
    // participant's payments, a debtor only their own rows.
    const [payments, setPayments] = useState<SplitPayment[]>([]);

    const loadPayments = useCallback(async () => {
        if (!id) return;
        try {
            setPayments(await fetchSplitPayments(String(id)));
        } catch {
            // History is additive detail — never block the screen on it.
            setPayments([]);
        }
    }, [id]);

    useEffect(() => {
        supabase.auth.getSession().then(({ data: { session } }) => setViewerId(session?.user?.id ?? null));
    }, []);

    // Re-fetch every time the screen gains focus so back-navigation after a
    // delete (or any other mutation elsewhere) reflects the current state and
    // doesn't show a deleted bill from stale state.
    useFocusEffect(
        useCallback(() => {
            refresh();
            // A Confirm made in the proof viewer lands back here: its payment
            // belongs in the history too, not only in the row.
            void loadPayments();
        }, [refresh, loadPayments]),
    );

    const bill = bills.find((b) => b.id === id);
    const participants = useMemo(
        () => (id ? (participantsByBill[id] ?? []) : []),
        [id, participantsByBill],
    );
    const isCreator = !!viewerId && bill?.creator_id === viewerId;
    const isSelfClaim = bill?.claim_mode === 'self';
    const isSelfClaimFinalized = isSelfClaim && !!bill?.finalized_at;
    // Self-claim bills used to hide EVERY settle action until the organizer
    // finalized. The server now writes a provisional amount_owed the moment a
    // participant submits their picks, so a debtor can pay their own row right
    // away; only the creator-side actions on OTHER people's rows still wait,
    // because those figures are live and can still move.
    const hideSettleBeforeFinalize = isSelfClaim && !bill?.finalized_at;

    // Live receipt items + claims (realtime-subscribed). Enabled for EVERY
    // bill, not just self-claim ones: `splitbill-create` also writes line items
    // and claims for a creator-assigned scanned receipt, and the organizer
    // needs to see who has what there too. The hook returns [] for a manual
    // bill that has no line items, so this costs one empty query at worst.
    const {
        items: lineItems,
        claims: itemClaims,
        loading: claimsLoading,
    } = useSplitBillClaims(id, !!bill);
    const [finalizing, setFinalizing] = useState(false);
    // Per-card fold. Absent = use the default from cardStartsExpanded(); once
    // the user folds or unfolds a row by hand, their choice wins for the rest
    // of the visit.
    const [cardFolds, setCardFolds] = useState<Record<string, boolean>>({});
    const setCardExpanded = useCallback((participantId: string, next: boolean) => {
        setCardFolds((prev) => ({ ...prev, [participantId]: next }));
    }, []);

    // The organizer is the bill's is_self participant (the creator). Rounding
    // residue from computeSplit is absorbed onto this participant.
    const organizerParticipantId = useMemo(
        () => participants.find((p) => p.is_self)?.id ?? participants[0]?.id ?? '',
        [participants],
    );

    // Per-person live shares (itemsSubtotal + pro-rata tax/service) + the value
    // of any items nobody has claimed yet.
    const split = useMemo(() => {
        // Gated on line items existing, NOT on claim mode: a creator-assigned
        // scanned bill has the same items + claims and the same per-person math.
        if (!bill || participants.length === 0 || lineItems.length === 0) {
            return null;
        }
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

    // Each participant's tax + service − discount slice, for the breakdown row
    // under their name. Straight from computeSplit — never re-derived here.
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

    const hasReceiptItems = useMemo(
        () => lineItems.some((i) => i.kind === 'item'),
        [lineItems],
    );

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

    // Per receipt item: who has it and how much is still going spare. Names are
    // resolved here (not in the pure helper) so nicknames stay live.
    const claimants = useMemo(
        () =>
            buildItemClaimants(
                lineItems,
                itemClaims,
                participants.map((p) => ({ id: p.id, name: resolveParticipantName(p) })),
            ),
        [lineItems, itemClaims, participants, resolveParticipantName],
    );

    // Who the money actually goes to, for the settle sheet's heading:
    // the off-app payee on an `i_owe_them` bill, otherwise the organizer
    // (the bill's is_self participant). A mirror IOU ("I owe Dan") has NO
    // is_self row — the creditor is only `creator_id` — so fall back to the
    // friend-name map the hook loads for exactly this case. Empty string =
    // no name to show.
    const creditorName = useMemo(() => {
        if (bill?.direction === 'i_owe_them' && bill.payee_contact_name) {
            return bill.payee_contact_name;
        }
        const organizer = participants.find((p) => p.is_self);
        if (organizer) return resolveParticipantName(organizer);
        if (bill && bill.creator_id !== viewerId) {
            return namesByUserId[bill.creator_id] ?? '';
        }
        return '';
    }, [bill, participants, resolveParticipantName, namesByUserId, viewerId]);

    const sharingPayload = bill
        ? buildShareMessage({ kind: 'split', code: bill.invite_code, title: bill.title })
        : '';

    const handleShare = async () => {
        if (!bill) return;
        // Web's Share is unreliable — fall back to clipboard so the user
        // always gets the invite text without a wedged sheet.
        if (Platform.OS === 'web') {
            try {
                await Clipboard.setStringAsync(sharingPayload);
                Alert.alert('Invite copied', 'Paste it into your group chat.');
            } catch {
                Alert.alert('Could not copy', 'Try the Copy button on the code below.');
            }
            return;
        }
        try { await Share.share({ message: sharingPayload }); } catch {}
    };

    // Chasing somebody who owes money is a share sheet, not a push: a
    // participant usually isn't an app user (user_id is NULL until they claim
    // the row), so there is no device to notify. WhatsApp/SMS from the
    // creator's own phone is the only channel that reaches them.
    //
    // The counter write is best-effort — see recordReminderSent. A missing
    // column must never cost the creator the message they just sent.
    const handleSendReminder = async (p: SplitBillParticipant, displayName: string) => {
        if (!bill) return;
        const message = buildReminderMessage({ bill, participant: p, displayName });
        try {
            const result = await Share.share({ message });
            if (result.action === Share.dismissedAction) return;
        } catch {
            return;
        }
        await recordReminderSent(p.id);
        refresh();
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
                    // PREFIX match per participant, not an exact-id list. Under
                    // partial payments each instalment writes its own ledger
                    // pair keyed `split:<participant>:<side>:<paymentId>`, so an
                    // `.in()` on the two bare keys orphans every instalment row
                    // and under-reverses the wallet. Same pattern handleMarkUnpaid
                    // uses; it covers the legacy unsuffixed ids too. The bill-level
                    // `split:<billId>:self` key stays an exact match.
                    const selfExternalId = `split:${bill.id}:self`;
                    const participantPatterns = participants.map((p) => `split:${p.id}:%`);
                    // getSession reads the stored session (it only goes to the network
                    // to refresh an expired token). getUser always does, and resolves
                    // to no user on any failure, and then this skipped the reversal
                    // below but still deleted the bill: its split rows and wallet
                    // credit were orphaned with nothing left to retry from.
                    const { data: { session } } = await supabase.auth.getSession();
                    const viewer = session?.user;
                    if (!viewer) {
                        setActingId(null);
                        Alert.alert('Could not delete', 'Please check your connection and try again.');
                        return;
                    }
                    if (viewer) {
                        // Delete each group FIRST and only count the ones that
                        // actually went, then reverse the viewer's wallet once.
                        // This ordering + the delete-error check close the old
                        // repeatable-inflation bug: previously the wallet was
                        // credited via a stale read-then-write BEFORE an unchecked
                        // delete, so a failed delete left the rows in place while
                        // the wallet kept the credit, and re-running recomputed
                        // myDelta from the surviving rows and credited again.
                        let myDelta = 0;
                        let delErr: { message: string } | null = null;
                        for (const key of [selfExternalId, ...participantPatterns]) {
                            const isPattern = key.endsWith('%');
                            const rowsQuery = supabase
                                .from('transactions')
                                .select('amount')
                                .eq('user_id', viewer.id);
                            const { data: groupRows, error: readErr } = await (isPattern
                                ? rowsQuery.like('external_id', key)
                                : rowsQuery.eq('external_id', key));
                            // An unread group would count as 0: its rows would go
                            // and the wallet would keep their credit. Stop here and
                            // reverse only what already went (below).
                            if (readErr) {
                                delErr = readErr;
                                break;
                            }
                            const groupDelta = (groupRows ?? []).reduce(
                                (s, t: any) => s + Number(t.amount),
                                0,
                            );
                            const delQuery = supabase.from('transactions').delete();
                            const { error: groupErr } = await (isPattern
                                ? delQuery.like('external_id', key)
                                : delQuery.eq('external_id', key));
                            if (groupErr) {
                                delErr = groupErr;
                                break;
                            }
                            myDelta += groupDelta;
                        }
                        if (delErr) {
                            // Reverse whatever DID get deleted so the wallet
                            // matches the rows that are actually gone, then stop.
                            if (myDelta !== 0) {
                                await supabase.rpc('adjust_wallet_balance', {
                                    p_user_id: viewer.id,
                                    p_delta: -myDelta,
                                });
                                emitDashboardInvalidate('split-bill-delete-partial');
                            }
                            setActingId(null);
                            Alert.alert('Could not delete', delErr.message);
                            return;
                        }
                        if (myDelta !== 0) {
                            const { error: walletErr } = await supabase.rpc('adjust_wallet_balance', {
                                p_user_id: viewer.id,
                                p_delta: -myDelta,
                            });
                            // The transactions are already deleted, so this can't be
                            // rolled back — surface it so the user knows their wallet
                            // may be over-credited rather than leaving a silent drift.
                            if (walletErr) {
                                console.warn('[split-bill] wallet reversal failed:', walletErr.message);
                                Alert.alert(
                                    'Balance may need a check',
                                    'The bill was removed but your wallet balance could not be updated automatically. Please review your wallet and adjust it if needed.',
                                );
                            }
                        }
                    }
                    // The bill's transactions and wallet reversal are done.
                    emitDashboardInvalidate('split-bill-delete');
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
        // Only the organiser records money as received. A payer marking their
        // OWN share paid in cash is a claim, so it goes where "I've paid" goes:
        // the organiser gets a push and a Confirm. Sent to splitbill-mark-paid
        // it was refused ("only the bill owner can confirm") and nobody heard.
        if (!isCreator && bill && !!viewerId && p.user_id === viewerId) {
            confirmAction(
                translateUiString('Paid in cash?'),
                translateUiString("We'll ask the organiser to confirm they got it."),
                [
                    { text: translateUiString('Cancel'), style: 'cancel' },
                    {
                        text: translateUiString('I paid in cash'),
                        onPress: async () => {
                            setActingId(p.id);
                            try {
                                await settleParticipant({
                                    billId: bill.id,
                                    participantId: p.id,
                                    reference: p.payment_reference ?? paymentReference(bill.id, p.id),
                                    settleRail: 'cash',
                                });
                                Analytics.settleSubmitted({ has_proof: false });
                                await refresh();
                            } catch (err) {
                                Alert.alert(
                                    translateUiString('Could not update'),
                                    err instanceof Error ? err.message : translateUiString('Try again.'),
                                );
                            } finally {
                                setActingId(null);
                            }
                        },
                    },
                ],
            );
            return;
        }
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
                            if (bill?.direction === 'owed_to_me') noteSplitPaidBackForReview(viewerId);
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
                        // Who we are, before anything is undone: without it the
                        // wallet bump below can't be reversed (see handleDelete).
                        const { data: { session } } = await supabase.auth.getSession();
                        const viewer = session?.user;
                        if (!viewer) {
                            setActingId(null);
                            Alert.alert('Could not undo', 'Please check your connection and try again.');
                            return;
                        }
                        // Drop the split_payments rows FIRST so the ledger and
                        // amount_paid can't disagree. SECURITY DEFINER, gated
                        // on the caller being the bill creator.
                        const { error: revErr } = await supabase.rpc('reverse_split_payments', {
                            p_participant_id: p.id,
                        });
                        if (revErr) console.warn('[split-bill] reverse_split_payments failed:', revErr.message);
                        const { error } = await supabase
                            .from('split_bill_participants')
                            .update({
                                status: 'pending',
                                amount_paid: 0,
                                amount_paid_local: 0,
                                pending_amount: null,
                                pending_amount_local: null,
                                paid_at: null,
                                payment_method: null,
                                payment_reference: null,
                                proof_status: 'none',
                                proof_url: null,
                                settle_rail: null,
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
                            // PREFIX match, not an exact-id list. Under partial
                            // payments each instalment writes its own ledger
                            // pair keyed `split:<participant>:<side>:<paymentId>`,
                            // so an `.in()` on the two bare keys would leave
                            // every instalment's rows (and wallet bump) behind.
                            // The pattern covers both the legacy unsuffixed
                            // ids and the new per-payment ones.
                            const extPrefix = `split:${p.id}:%`;
                            if (viewer) {
                                const { data: mine, error: readErr } = await supabase
                                    .from('transactions')
                                    .select('amount')
                                    .like('external_id', extPrefix)
                                    .eq('user_id', viewer.id);
                                const myDelta = (mine ?? []).reduce(
                                    (s, t: any) => s + Number(t.amount),
                                    0,
                                );
                                // Delete the split activity rows FIRST, then reverse
                                // the viewer's wallet atomically — same ordering fix
                                // as handleDelete so a repeated undo can't re-credit
                                // from surviving rows, and a lost update from a
                                // concurrent wallet write can't clobber the reversal.
                                // If the amounts couldn't be read, keep the rows:
                                // deleting them now would leave their credit behind
                                // with nothing to reverse it from.
                                const { error: delErr } = readErr
                                    ? { error: readErr }
                                    : await supabase
                                        .from('transactions')
                                        .delete()
                                        .like('external_id', extPrefix);
                                if (readErr) {
                                    console.warn('[split-bill] unpaid cleanup skipped, amounts unreadable:', readErr.message);
                                    Alert.alert(
                                        'Balance may need a check',
                                        'This was marked unpaid but your wallet balance could not be updated automatically. Please review your wallet and adjust it if needed.',
                                    );
                                }
                                if (!delErr && myDelta !== 0) {
                                    const { error: walletErr } = await supabase.rpc('adjust_wallet_balance', {
                                        p_user_id: viewer.id,
                                        p_delta: -myDelta,
                                    });
                                    // Rows already deleted — can't roll back, so surface
                                    // it rather than leaving a silent wallet drift.
                                    if (walletErr) {
                                        console.warn('[split-bill] wallet reversal failed:', walletErr.message);
                                        Alert.alert(
                                            'Balance may need a check',
                                            'This was marked unpaid but your wallet balance could not be updated automatically. Please review your wallet and adjust it if needed.',
                                        );
                                    }
                                }
                            }
                        }
                        if (!error) emitDashboardInvalidate('split-bill-unpaid');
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

    // Saying no sends the payer a push, so it takes one extra, deliberate tap.
    const handleRejectProof = useCallback((p: SplitBillParticipant) => {
        confirmAction(
            translateUiString("Didn't get it?"),
            translateUiString("We'll let them know it hasn't arrived."),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                {
                    text: translateUiString('Tell them'),
                    style: 'destructive',
                    onPress: async () => {
                        setActingId(p.id);
                        try {
                            await rejectParticipantProof(p.id);
                            Analytics.settleRejected();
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
    }, [refresh]);

    const handleConfirmProof = useCallback(async (p: SplitBillParticipant) => {
        setActingId(p.id);
        try {
            const method =
                p.settle_rail && p.settle_rail !== 'bank' && p.settle_rail !== 'cash' ? 'pis' : 'cash';
            await markParticipantPaid({
                participantId: p.id,
                method,
                paymentReference: p.payment_reference ?? undefined,
                idempotencyKey: `proof-confirm:${p.id}:${p.amount_paid ?? 0}:${p.pending_amount ?? 'remaining'}`,
            });
            Analytics.settleConfirmed();
            if (bill?.direction === 'owed_to_me') noteSplitPaidBackForReview(viewerId);
            await refresh();
            await loadPayments();
        } catch (err) {
            Alert.alert('Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setActingId(null);
        }
    }, [bill?.direction, viewerId, refresh, loadPayments]);

    // The screenshot opens in the app's own viewer, never the browser.
    const handleViewProof = useCallback((p: SplitBillParticipant) => {
        if (!bill) return;
        const path = encodeURIComponent(visibleProofPath(p) ?? '');
        router.push(`/split-bill/proof/${p.id}?bill=${bill.id}&path=${path}` as never);
    }, [bill, router]);

    const handleOpenSettle = useCallback(async (p: SplitBillParticipant) => {
        if (!bill) return;
        setSettleTarget(p);
        try {
            const methods = await fetchCreditorMethods(bill.creator_id, bill.invite_code, p.id);
            setCreditorMethods(methods);
        } catch { setCreditorMethods([]); }
        settleSheetRef.current?.open();
    }, [bill]);

    // Deep link `/split-bill/<id>?settle=1` — open the sheet on the viewer's
    // own row as soon as the bill and participants are in. If there's nothing
    // outstanding on that row we do nothing: no sheet, no error.
    useEffect(() => {
        if (settle !== '1' || autoSettleOpenedRef.current) return;
        if (!bill || !viewerId || participants.length === 0) return;
        const ownRow = participants.find((p) => p.user_id === viewerId);
        if (!ownRow || remainingOwedLocal(ownRow) <= 0) return;
        // Same exclusion every other settle entry point applies: the organizer's
        // own share on an owed_to_me bill is never a debt to settle.
        if (bill.direction === 'owed_to_me' && ownRow.is_self === true) return;
        autoSettleOpenedRef.current = true;
        void handleOpenSettle(ownRow);
    }, [settle, bill, viewerId, participants, handleOpenSettle]);

    const handleSettlePaid = useCallback(async (
        rail: SettleMethod['kind'],
        proof?: { uri: string; mime: string },
        amountLocal?: number,
    ) => {
        const p = settleTarget;
        if (!p || !bill) return;
        setSettleSubmitting(true);
        try {
            // Always go through the service-role edge fn — a direct client
            // update on split_bill_participants is creator-only via RLS, so a
            // debtor settling their own row would silently no-op.
            //
            // amountLocal is undefined for a full settle (unchanged behaviour)
            // and set for a part-payment. The FX conversion to the bill
            // currency and the clamp to the outstanding balance both happen
            // server-side — the client never does money math.
            const ref = p.payment_reference ?? paymentReference(bill.id, p.id);
            await settleParticipant({
                billId: bill.id, participantId: p.id, reference: ref,
                settleRail: rail, image: proof, amountLocal,
            });
            settleSheetRef.current?.close();
            setSettleTarget(null);
            setCreditorMethods([]);
            await refresh();
            await loadPayments();
        } catch (err) { Alert.alert('Could not update', err instanceof Error ? err.message : 'Try again.'); }
        finally { setSettleSubmitting(false); }
    }, [settleTarget, bill, refresh, loadPayments]);

    const runFinalize = useCallback(async () => {
        if (!bill) return;
        setFinalizing(true);
        try {
            const r = await finalizeSplitBill(bill.id);
            // Bands with their currency: the exact unclaimed amounts never leave the device.
            safeEmit(() => track('selfclaim_finalized', {
                unclaimed_band: typeof r.unclaimedAmount === 'number' ? amountBand(r.unclaimedAmount) : undefined,
                unclaimed_total_band: typeof r.unclaimedTotal === 'number' ? amountBand(r.unclaimedTotal) : undefined,
                currency_iso: currencyIso(bill.currency),
            }));
            await refresh();
            Alert.alert(
                translateUiString('Split finalized'),
                translateUiString("Everyone's share is locked in. You can now collect payments."),
            );
        } catch (err) {
            Alert.alert(
                translateUiString('Could not finalize'),
                err instanceof Error ? err.message : translateUiString('Try again.'),
            );
        } finally {
            setFinalizing(false);
        }
    }, [bill, refresh]);

    const handleFinalize = useCallback(() => {
        if (!bill) return;
        // Items nobody claimed PLUS their share of tax/service — the full
        // amount that stays on the organizer, not just the item value.
        const unclaimed = split?.unclaimedTotal ?? split?.unclaimedAmount ?? 0;
        if (unclaimed > 0) {
            const amount = formatSplitAmount(unclaimed, bill.currency);
            confirmAction(
                translateUiString('Finalize split?'),
                // English literal with the amount interpolated; falls back gracefully.
                `${amount} ${translateUiString('of items are unclaimed — they stay on you. Finalize anyway?')}`,
                [
                    { text: translateUiString('Cancel'), style: 'cancel' },
                    { text: translateUiString('Finalize'), onPress: runFinalize },
                ],
            );
            return;
        }
        confirmAction(
            translateUiString('Finalize split?'),
            translateUiString("Lock in everyone's share from what they've claimed. You can still collect payments afterwards."),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                { text: translateUiString('Finalize'), onPress: runFinalize },
            ],
        );
    }, [bill, split, runFinalize]);

    const handleEditMyPicks = useCallback(() => {
        if (!bill) return;
        // Re-open the join/claim flow for the viewer's slot to change picks.
        router.push(`/join-split/${bill.invite_code}` as any);
    }, [bill, router]);

    const handleEditAssignments = useCallback(() => {
        if (!bill) return;
        // The organizer's own assignment screen — the one place who-had-what is
        // changed on a creator-assigned (scanned) bill.
        router.push(`/split-bill/assign/${bill.id}` as any);
    }, [bill, router]);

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
                                onPress={() => safeGoBack('/split-bill')}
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
    // Sum EVERY row's amount_paid, not just fully-settled ones — a part-payment
    // is real money collected and belongs in the header figure. (Fully-paid
    // rows are still what "N of M paid" counts.)
    const paidSum = countableParticipants.reduce((s, p) => s + Number(p.amount_paid || 0), 0);

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack('/split-bill')}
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
                            <DeleteButton
                                onPress={handleDelete}
                                iconOnly
                                busy={actingId === '__delete__'}
                                accessibilityLabel="Delete this bill"
                            />
                        </>
                    )}
                    <ShareButton
                        onPress={handleShare}
                        iconOnly
                        accessibilityLabel="Share invite"
                    />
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

                {/* Nobody can pay an organizer who hasn't said how. This sits
                    directly under the total so it's the first thing the
                    creator sees while the bill is still collecting. */}
                {isCreator && bill.status === 'open' && <PayMeCard />}

                {/* Someone is waiting on money here, and the push that says it
                    moved only shows if iOS has been asked. Hidden once it has. */}
                {bill.status === 'open' && !!viewerId && (
                    isCreator
                        ? participants.some((p) => !p.is_self && p.user_id !== viewerId
                            && p.status !== 'paid' && p.status !== 'declined')
                        : participants.some((p) => p.user_id === viewerId
                            && p.status !== 'paid' && p.status !== 'declined')
                ) && (
                    <SplitNotifyRow userId={viewerId} role={isCreator ? 'owed' : 'owing'} />
                )}

                <View style={styles.inviteCard}>
                    <Text style={styles.inviteLabel}>Invite code · share to let people join</Text>
                    <View style={styles.inviteCodeRow}>
                        <Text style={styles.inviteCodeBig}>{bill.invite_code}</Text>
                    </View>
                    <View style={styles.inviteBtnRow}>
                        <CopyButton
                            value={bill.invite_code}
                            label="Copy code"
                            accessibilityLabel="Copy invite code"
                        />
                        <ShareButton
                            onPress={handleShare}
                            label="Share invite"
                            accessibilityLabel="Share invite link"
                        />
                    </View>
                </View>

                {hasReceiptItems && (
                    <SplitReceiptCard
                        bill={bill}
                        lineItems={lineItems}
                        claimants={claimants}
                        // What the organizer actually absorbs: unclaimed items PLUS
                        // their slice of tax/service — the same figure the assign
                        // screen and the finalize confirm show, so the page reconciles
                        // (Σ participant totals + Unassigned = bill total).
                        unclaimedAmount={split?.unclaimedTotal ?? split?.unclaimedAmount ?? 0}
                        loading={claimsLoading}
                        isCreator={isCreator}
                        mode={isSelfClaim ? 'self' : 'creator'}
                        finalizing={finalizing}
                        // A closed creator-mode bill is just as locked as a
                        // finalized self-claim one — without this the Unassigned
                        // chip lingers on a bill nobody can change.
                        finalized={isSelfClaimFinalized || bill.status !== 'open'}
                        onFinalize={handleFinalize}
                        onEditMyPicks={handleEditMyPicks}
                        onEditAssignments={handleEditAssignments}
                    />
                )}

                {isCreator && participants.some((p) => p.proof_status === 'submitted' && p.status !== 'paid') && (
                    <View style={styles.pendingBanner}>
                        <Text style={styles.pendingBannerText}>
                            {(() => {
                                const n = participants.filter((p) => p.proof_status === 'submitted' && p.status !== 'paid').length;
                                return n === 1
                                    ? translateUiString('1 pending confirmation')
                                    : `${n} ${translateUiString('pending confirmations')}`;
                            })()}
                        </Text>
                    </View>
                )}

                {participants.map((p) => {
                    const isMine = p.user_id === viewerId;
                    const isLoading = actingId === p.id;
                    // Pre-finalize escape hatch: the viewer's OWN row has a
                    // provisional amount_owed written server-side the moment
                    // they submitted picks, so they can pay it now instead of
                    // waiting on the organizer to finalize.
                    const canSettleOwnRowEarly = isMine && remainingOwedLocal(p) > 0;
                    // For owed_to_me bills, the user's own (is_self) row is
                    // just their share they covered themselves — never a
                    // debt to settle. Hide the Mark-paid actions entirely.
                    const hideActions =
                        (bill.direction === 'owed_to_me' && p.is_self === true)
                        || (hideSettleBeforeFinalize && !canSettleOwnRowEarly);
                    // Before finalize the row figure is the LIVE computed share
                    // — except on the viewer's own row once the server has
                    // written a provisional amount_owed, which is the
                    // authoritative figure they're about to pay.
                    const preFinalize = isSelfClaim && !bill.finalized_at;
                    const useOwnProvisional = preFinalize && isMine && Number(p.amount_owed) > 0;
                    const showLiveFigure = preFinalize && !useOwnProvisional;
                    const displayName = resolveParticipantName(p);
                    const pendingProof = p.proof_status === 'submitted' && p.status !== 'paid';
                    const rejectedProof = p.proof_status === 'rejected' && p.status !== 'paid';
                    // What this person actually picked. Empty on a self-claim
                    // bill means "hasn't picked yet"; on a creator-assigned one
                    // it means the organizer gave them nothing.
                    const myLines = hasReceiptItems
                        ? buildParticipantLines(lineItems, itemClaims, p.id, bill.currency)
                        : [];
                    // Two different questions: the badge is capped and timed,
                    // the button is neither. See lib/splitReminders.ts.
                    const showReminder = canSendReminder({ participant: p, bill, isCreator });
                    const chaseDue = isChaseDue({ participant: p, bill, now: Date.now() });
                    // Which of the three action blocks this row would render.
                    // Named once here so the fold and the blocks themselves
                    // can never drift apart.
                    const showsProofActions = pendingProof && isCreator && !hideActions;
                    const showsSettleActions = p.status !== 'paid' && p.status !== 'declined'
                        && !hideActions && !showsProofActions;
                    const showsPaidActions = p.status === 'paid' && isCreator && !hideActions;
                    // Nothing to fold means no chevron — a control that does
                    // nothing is worse than no control.
                    const hasFoldableDetail = hasReceiptItems
                        || showsProofActions || showsSettleActions || showsPaidActions;
                    const expanded = cardFolds[p.id] ?? cardStartsExpanded({
                        participantCount: participants.length,
                        isMine,
                        isCreator,
                        status: p.status,
                        hideActions,
                        pendingProof,
                    });
                    const showDetail = expanded || !hasFoldableDetail;
                    // Where the row stands: always on screen, folded or not.
                    // Only the detail and the buttons go away.
                    const statusBlock = (
                        <>
                            <Text style={styles.partMeta}>
                                {formatSplitAmount(
                                    showLiveFigure
                                        ? (shareByParticipant[p.id] ?? 0)
                                        : p.amount_owed,
                                    bill.currency,
                                )}
                                {showLiveFigure && (
                                    <Text style={styles.partMetaLive}> {translateUiString('· live')}</Text>
                                )}
                                {' '}·{' '}<Text style={statusColor(p.status)}>{p.status}</Text>
                            </Text>
                            {/* Part-paid progress. Only shown mid-way —
                                a fully settled or untouched share reads
                                fine from the status alone. */}
                            {Number(p.amount_paid || 0) > 0 && p.status !== 'paid' && (
                                <Text style={styles.partProgress} translate={false}>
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
                            {pendingProof && isCreator && Number(p.pending_amount || 0) > 0 && (
                                <Text style={styles.pendingClaimBadge} translate={false}>
                                    {fillTokens(
                                        translateUiString('Says they paid {amount} — confirm to record it'),
                                        { '{amount}': formatSplitAmountIsolated(Number(p.pending_amount), bill.currency) },
                                    )}
                                </Text>
                            )}
                            {pendingProof && isCreator && (
                                <Text style={styles.pendingClaimBadge}>
                                    {translateUiString("Says they've paid via")}{' '}
                                    {railDisplayName(p.settle_rail)}
                                    {p.payment_reference ? ` · ref ${p.payment_reference}` : ''}
                                </Text>
                            )}
                            {pendingProof && isMine && (
                                <Text style={styles.pendingClaimBadge}>
                                    {translateUiString('Awaiting confirmation')}
                                </Text>
                            )}
                            {rejectedProof && isMine && (
                                <Text style={styles.rejectedNote}>
                                    {translateUiString("Creditor didn't receive this — try again")}
                                </Text>
                            )}
                            {showReminder && chaseDue && (
                                <Text style={styles.chaseBadge}>
                                    {translateUiString('Still unsettled — worth a nudge')}
                                </Text>
                            )}
                        </>
                    );

                    return (
                        <View key={p.id} style={styles.partCard}>
                            <View style={styles.partHeader}>
                                <View style={{ flex: 1 }}>
                                    {/* The name is the way in to the focused
                                        per-person screen — a card can carry a
                                        dozen item lines, and "what exactly am I
                                        paying for?" deserves its own page. The
                                        chevron is what makes it read tappable. */}
                                    <Pressable
                                        style={styles.partNameRow}
                                        onPress={() => router.push(`/split-bill/person/${p.id}?bill=${bill.id}` as never)}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel={fillTokens(
                                            translateUiString('See what {name} is paying'),
                                            { '{name}': displayName },
                                        )}
                                    >
                                        <Text style={styles.partName} translate={false}>{displayName}</Text>
                                        <ChevronRight size={16} color={C.muted} />
                                    </Pressable>
                                    {/* The status line doubles as the fold
                                        control: tapping it opens or shuts the
                                        detail below. A separate target from the
                                        name above, and a separate chevron —
                                        "›" goes somewhere, "⌄" opens here. */}
                                    {hasFoldableDetail ? (
                                        <Pressable
                                            style={styles.partFoldRow}
                                            onPress={() => setCardExpanded(p.id, !expanded)}
                                            accessibilityRole="button"
                                            accessibilityState={{ expanded }}
                                        >
                                            <View style={styles.partFoldText}>{statusBlock}</View>
                                            {expanded
                                                ? <ChevronUp size={16} color={C.muted} />
                                                : <ChevronDown size={16} color={C.muted} />}
                                        </Pressable>
                                    ) : statusBlock}
                                    {showDetail && hasReceiptItems && (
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
                                    )}
                                </View>
                                {p.status === 'paid' && <CheckCircle2 size={20} color={C.emerald} />}
                                {p.status === 'declined' && <XCircle size={20} color={C.rose} />}
                            </View>

                            {showDetail && showsProofActions && (
                                <View style={styles.actions}>
                                    <Pressable
                                        style={[styles.actionBtn, styles.actionBtnPrimary, isLoading && { opacity: 0.6 }]}
                                        onPress={() => handleConfirmProof(p)}
                                        disabled={isLoading}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Confirm payment')}
                                    >
                                        <Text style={styles.actionBtnPrimaryText}>{translateUiString('Confirm')}</Text>
                                    </Pressable>
                                    {!!visibleProofPath(p) && (
                                        <Pressable
                                            style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                            onPress={() => handleViewProof(p)}
                                            disabled={isLoading}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('View screenshot')}
                                        >
                                            <Text style={styles.actionBtnText}>{translateUiString('View screenshot')}</Text>
                                        </Pressable>
                                    )}
                                    <Pressable
                                        style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                        onPress={() => handleRejectProof(p)}
                                        disabled={isLoading}
                                        accessibilityRole="button"
                                        accessibilityLabel={translateUiString('Not received')}
                                    >
                                        <Text style={styles.actionBtnUndoText}>{translateUiString('Not received')}</Text>
                                    </Pressable>
                                </View>
                            )}

                            {showDetail && showsSettleActions && (
                                <View style={styles.actions}>
                                    {isMine && (
                                        pendingProof
                                            ? (
                                                <>
                                                    <View style={styles.actionBtn} accessibilityRole="text">
                                                        <Text style={styles.actionBtnPendingText}>{translateUiString('Awaiting confirmation')}</Text>
                                                    </View>
                                                    <Pressable
                                                        style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                                        onPress={() => handleOpenSettle(p)}
                                                        disabled={isLoading}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={translateUiString('Add screenshot / change')}
                                                    >
                                                        <Text style={styles.actionBtnText}>{translateUiString('Add screenshot / change')}</Text>
                                                    </Pressable>
                                                </>
                                            )
                                            : (
                                                <Pressable
                                                    style={[styles.actionBtn, styles.actionBtnPrimary, isLoading && { opacity: 0.6 }]}
                                                    onPress={() => handleOpenSettle(p)}
                                                    disabled={isLoading}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`${translateUiString('Settle up')} ${formatSplitAmount(remainingOwedLocal(p), p.currency_code)}`}
                                                >
                                                    <Building2 size={14} color={C.bg} />
                                                    <Text style={styles.actionBtnPrimaryText}>
                                                        {translateUiString('Settle up')}{' '}
                                                        {formatSplitAmount(remainingOwedLocal(p), p.currency_code)}
                                                    </Text>
                                                </Pressable>
                                            )
                                    )}
                                    {(isMine || isCreator) && !pendingProof && (
                                        <Pressable
                                            style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                            onPress={() => handleMarkPaid(p, 'cash')}
                                            disabled={isLoading}
                                        >
                                            <Text style={styles.actionBtnText}>{translateUiString('Mark paid in cash')}</Text>
                                        </Pressable>
                                    )}
                                    {showReminder && (
                                        <Pressable
                                            style={[styles.actionBtn, chaseDue && styles.actionBtnChase]}
                                            onPress={() => handleSendReminder(p, displayName)}
                                            accessibilityRole="button"
                                            accessibilityLabel={fillTokens(
                                                translateUiString('Send {name} a reminder'),
                                                { '{name}': displayName },
                                            )}
                                        >
                                            <Bell size={14} color={chaseDue ? C.amber : C.text} />
                                            <Text style={chaseDue ? styles.actionBtnChaseText : styles.actionBtnText}>
                                                {translateUiString('Send reminder')}
                                            </Text>
                                        </Pressable>
                                    )}
                                </View>
                            )}

                            {showDetail && showsPaidActions && (
                                <View style={styles.actions}>
                                    <Pressable
                                        style={[styles.actionBtn, isLoading && { opacity: 0.6 }]}
                                        onPress={() => handleMarkUnpaid(p)}
                                        disabled={isLoading}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${translateUiString('Mark')} ${displayName} ${translateUiString('as unpaid')}`}
                                    >
                                        {isLoading
                                            ? <ActivityIndicator size="small" color={C.text} />
                                            : <Text style={styles.actionBtnUndoText}>Mark as unpaid</Text>}
                                    </Pressable>
                                    {!!visibleProofPath(p) && (
                                        <Pressable
                                            style={styles.actionBtn}
                                            onPress={() => handleViewProof(p)}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${translateUiString('View payment proof from')} ${displayName}`}
                                        >
                                            <Text style={styles.actionBtnText}>View proof</Text>
                                        </Pressable>
                                    )}
                                </View>
                            )}
                        </View>
                    );
                })}

                {payments.length > 0 && (
                    <View style={styles.historyCard}>
                        <Text style={styles.historyTitle}>{translateUiString('Payment history')}</Text>
                        {payments.map((pay) => {
                            const who = participants.find((pp) => pp.id === pay.participant_id);
                            const whoName = who ? resolveParticipantName(who) : translateUiString('Someone');
                            // Show the payer's own currency when it differs
                            // from the bill's — the two legs of the same
                            // payment, never re-derived on the client.
                            const crossCurrency =
                                !!pay.currency_local &&
                                pay.currency_local !== pay.currency &&
                                Number(pay.amount_local) > 0;
                            return (
                                <View key={pay.id} style={styles.historyRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.historyWho} translate={false}>{whoName}</Text>
                                        <Text style={styles.historyMeta} translate={false}>
                                            {new Date(pay.created_at).toLocaleDateString()}
                                            {pay.settle_rail ? ` · ${railDisplayName(pay.settle_rail)}` : ''}
                                        </Text>
                                        {!!pay.note && (
                                            <Text style={styles.historyNote} translate={false}>{pay.note}</Text>
                                        )}
                                    </View>
                                    <View style={styles.historyAmountWrap}>
                                        <Text style={styles.historyAmount} translate={false}>
                                            {formatSplitAmountIsolated(Number(pay.amount), pay.currency)}
                                        </Text>
                                        {crossCurrency && (
                                            <Text style={styles.historyMeta} translate={false}>
                                                {formatSplitAmountIsolated(Number(pay.amount_local), pay.currency_local)}
                                            </Text>
                                        )}
                                    </View>
                                </View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>
            <SettleUpSheet
                ref={settleSheetRef}
                methods={creditorMethods}
                amount={settleTarget ? remainingOwedLocal(settleTarget) : 0}
                totalOwed={settleTarget?.amount_owed_local ?? settleTarget?.amount_owed ?? 0}
                alreadyPaid={settleTarget?.amount_paid_local ?? 0}
                currency={settleTarget?.currency_code ?? bill.currency}
                billCurrency={bill.currency}
                fxRateLocked={settleTarget?.fx_rate_locked ?? 1}
                reference={settleTarget ? (settleTarget.payment_reference ?? paymentReference(bill.id, settleTarget.id)) : ''}
                creditorName={creditorName || undefined}
                onPaid={handleSettlePaid}
                onPickProof={pickProofScreenshot}
                submitting={settleSubmitting}
            />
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
    partCard: {
        backgroundColor: C.surface, borderRadius: 12, padding: 14,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    partHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    partName: { color: C.text, fontSize: 15, fontWeight: '600' },
    partNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
    partMeta: { color: C.muted, fontSize: 12, marginTop: 2 },
    partFoldRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
    partFoldText: { flex: 1, minWidth: 0 },
    partProgress: { color: C.amber, fontSize: 12, marginTop: 4, fontWeight: '600' },
    historyCard: {
        backgroundColor: C.surface, borderRadius: 14, padding: 16, marginTop: 4, marginBottom: 12,
        borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    },
    historyTitle: {
        color: C.muted, fontSize: 12, fontWeight: '700',
        textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10,
    },
    historyRow: {
        flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.border,
    },
    historyWho: { color: C.text, fontSize: 14, fontWeight: '600' },
    historyMeta: { color: C.muted, fontSize: 11, marginTop: 2 },
    historyNote: { color: C.muted, fontSize: 12, marginTop: 4, fontStyle: 'italic' },
    historyAmountWrap: { alignItems: 'flex-end' },
    historyAmount: { color: C.emerald, fontSize: 15, fontWeight: '700' },
    partMetaLive: { color: C.emerald, fontSize: 11, fontWeight: '600' },
    actions: { flexDirection: 'row', gap: 8, marginTop: 12 },
    actionBtn: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
        paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8,
        borderWidth: 1, borderColor: C.border, flex: 1,
    },
    actionBtnPrimary: { backgroundColor: C.emerald, borderColor: C.emerald },
    actionBtnPrimaryText: { color: C.bg, fontSize: 13, fontWeight: '600' },
    actionBtnText: { color: C.text, fontSize: 13, fontWeight: '500' },
    actionBtnPendingText: { color: C.muted, fontSize: 13, fontWeight: '500' },
    actionBtnUndoText: { color: C.amber, fontSize: 13, fontWeight: '500' },
    pendingBanner: {
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.35)',
    },
    pendingBannerText: { color: C.amber, fontSize: 13, fontWeight: '600' },
    pendingClaimBadge: { color: C.amber, fontSize: 12, marginTop: 4, fontWeight: '500' },
    rejectedNote: { color: C.rose, fontSize: 12, marginTop: 4, fontStyle: 'italic' },
    chaseBadge: { color: C.amber, fontSize: 12, marginTop: 4, fontWeight: '600' },
    actionBtnChase: { borderColor: C.amber },
    actionBtnChaseText: { color: C.amber, fontSize: 13, fontWeight: '600' },
});

// components/SplitBillActivityCard.tsx
//
// Dashboard "Recent Activity" card that summarises outstanding split bills:
// what the signed-in user OWES other people, and what other people OWE THEM.
// Tap → modal with bill details. Inside, the user can mark a bill as paid;
// we then sanity-check the creator's recent transactions for a matching
// amount and surface a notification if nothing is found yet (the "vice
// versa" verification flow the user asked for).

import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import * as Haptics from 'expo-haptics';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, X } from 'lucide-react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import {
    formatSplitAmount,
    SplitBill,
    SplitBillParticipant,
    markParticipantPaid,
    rejectParticipantProof,
    getProofSignedUrl,
} from '../lib/splitBill';
import { supabase } from '../lib/supabase';
import {
    convertMinorAcrossCurrencies,
    fetchRatesBillToUser,
} from '../lib/splitBillConversion';
import { useSplitBills } from '../hooks/useSplitBills';
import { Analytics } from '../lib/analytics';
import { translateUiString } from '../lib/i18n/translationStore';
import { railDisplayName } from '../lib/settleRails';
import * as Linking from 'expo-linking';

interface Props {
    userId: string | undefined;
    currencyCode: string;
}

interface BillSummary {
    bill: SplitBill;
    role: 'creator' | 'participant';
    youOweMinor: number;     // > 0 when the signed-in user owes the creator
    owesYouMinor: number;    // > 0 when other participants owe the signed-in user
    participants: SplitBillParticipant[];
    /** The signed-in user's participant row, when role==='participant'. */
    myParticipant: SplitBillParticipant | null;
    /** Creator-only: participants awaiting proof confirmation. */
    pendingConfirmations: number;
}

function toMinor(n: number): number {
    return Math.round(Number(n || 0) * 100);
}

/**
 * The participant row carries its OWN currency snapshot (`currency_code`)
 * and its OWN local-currency amounts (`amount_owed_local`, `amount_paid_local`),
 * frozen at accept time by splitbill-respond. These accessors prefer the
 * locked values and fall back to the bill currency for any legacy / pre-accept
 * row whose locked columns are not yet populated.
 */
function rowCurrency(p: SplitBillParticipant, bill: SplitBill): string {
    const code = (p.currency_code || bill.currency || 'GBP').trim().toUpperCase();
    return code || 'GBP';
}
function rowOwedMinor(p: SplitBillParticipant): number {
    const local = Number(p.amount_owed_local);
    if (Number.isFinite(local) && local > 0) return Math.round(local * 100);
    return toMinor(p.amount_owed);
}
function rowPaidMinor(p: SplitBillParticipant): number {
    const localPaid = Number(p.amount_paid_local);
    if (Number.isFinite(localPaid) && localPaid > 0) return Math.round(localPaid * 100);
    return toMinor(p.amount_paid);
}

function statusLabel(p: SplitBillParticipant): string {
    if (p.status === 'paid') return 'Paid';
    if (p.status === 'accepted') return 'Accepted';
    if (p.status === 'declined') return 'Declined';
    return 'Awaiting';
}

function formatDualMinor(
    minorBill: number,
    billCurrency: string,
    userCurrency: string,
    rates: Record<string, number>,
): { settlement: string; viewerHint?: string } {
    const bc = (billCurrency || 'GBP').toUpperCase();
    const uc = userCurrency.toUpperCase();
    const settle = formatSplitAmount(minorBill / 100, billCurrency || 'GBP');
    if (bc === uc) return { settlement: settle };
    const r = rates[bc];
    if (r === undefined) return { settlement: settle };
    const mu = convertMinorAcrossCurrencies(minorBill, r);
    return {
        settlement: settle,
        viewerHint: `≈ ${formatMoney(mu / 100, userCurrency as CurrencyCode)} for you`,
    };
}

export function SplitBillActivityCard({ userId, currencyCode }: Props) {
    const { bills, participantsByBill, loading, refresh } = useSplitBills();
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
    const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
    const [paidVerificationMsg, setPaidVerificationMsg] = useState<string | null>(null);

    const summaries: BillSummary[] = useMemo(() => {
        if (!userId) return [];
        const out: BillSummary[] = [];
        for (const bill of bills) {
            if (bill.status === 'cancelled') continue;
            const parts = participantsByBill[bill.id] ?? [];
            const isCreator = bill.creator_id === userId;
            const myPart = parts.find((p) => p.user_id === userId) ?? null;
            let youOweMinor = 0;
            let owesYouMinor = 0;
            let pendingConfirmations = 0;
            if (isCreator) {
                for (const p of parts) {
                    if (p.user_id === userId) continue;
                    if (p.proof_status === 'submitted' && p.status !== 'paid') pendingConfirmations++;
                    if (p.status !== 'paid' && p.status !== 'declined') {
                        owesYouMinor += Math.max(0, toMinor(p.amount_owed) - toMinor(p.amount_paid));
                    }
                }
            } else if (myPart) {
                // I'm a participant. Use my LOCKED local-currency amounts —
                // that's what I'm actually charged in. youOweMinor is in
                // myPart.currency_code, not bill.currency.
                if (myPart.status !== 'paid' && myPart.status !== 'declined') {
                    youOweMinor = Math.max(0, rowOwedMinor(myPart) - rowPaidMinor(myPart));
                }
            }
            if (youOweMinor === 0 && owesYouMinor === 0) continue;
            out.push({
                bill,
                role: isCreator ? 'creator' : 'participant',
                youOweMinor,
                owesYouMinor,
                participants: parts,
                myParticipant: myPart,
                pendingConfirmations,
            });
        }
        return out;
    }, [bills, participantsByBill, userId]);

    const userCurUpper = currencyCode.toUpperCase();

    /**
     * Currencies we need a live rate for. For participant rows the source
     * currency is the participant's locked currency; for creator rows the
     * "they owe you" total is in the bill currency.
     */
    const currenciesNeeded = useMemo(() => {
        const set = new Set<string>();
        for (const s of summaries) {
            if (s.role === 'participant' && s.myParticipant) {
                set.add(rowCurrency(s.myParticipant, s.bill));
            } else {
                set.add((s.bill.currency || 'GBP').toUpperCase());
            }
        }
        return [...set];
    }, [summaries]);

    const needsFx = useMemo(
        () => currenciesNeeded.some((c) => c !== userCurUpper),
        [currenciesNeeded, userCurUpper],
    );

    const [rates, setRates] = useState<Record<string, number>>({});
    const [ratesLoading, setRatesLoading] = useState(false);

    useEffect(() => {
        if (currenciesNeeded.length === 0 || !needsFx) {
            setRates({});
            setRatesLoading(false);
            return;
        }
        let cancelled = false;
        setRatesLoading(true);
        fetchRatesBillToUser(currenciesNeeded, currencyCode)
            .then((r) => {
                if (!cancelled) setRates(r);
            })
            .finally(() => {
                if (!cancelled) setRatesLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [currenciesNeeded, currencyCode, needsFx]);

    const fxTotalsUsable =
        !needsFx ||
        currenciesNeeded.every((c) => c === userCurUpper || rates[c] !== undefined);

    const totals = useMemo(() => {
        let owe = 0;
        let owed = 0;
        for (const s of summaries) {
            // For participant rows, the "you owe" sum is in MY locked currency
            // (which may differ from the bill currency if I joined in a different
            // region). For creator rows, "owes you" sums bill-currency amounts.
            const sourceCur =
                s.role === 'participant' && s.myParticipant
                    ? rowCurrency(s.myParticipant, s.bill)
                    : (s.bill.currency || 'GBP').toUpperCase();
            const r = sourceCur === userCurUpper ? 1 : rates[sourceCur];
            if (r === undefined) continue;
            owe += convertMinorAcrossCurrencies(s.youOweMinor, r);
            owed += convertMinorAcrossCurrencies(s.owesYouMinor, r);
        }
        return { youOweMinor: owe, owesYouMinor: owed };
    }, [summaries, rates, userCurUpper]);

    const fxPending = summaries.length > 0 && needsFx && !fxTotalsUsable && ratesLoading;
    const fxFailed = summaries.length > 0 && needsFx && !fxTotalsUsable && !ratesLoading;

    const totalPendingConfirmations = useMemo(
        () => summaries.reduce((s, x) => s + x.pendingConfirmations, 0),
        [summaries],
    );

    if (loading && bills.length === 0) return null;
    if (summaries.length === 0) return null;

    const selectedSummary = selectedBillId
        ? summaries.find((s) => s.bill.id === selectedBillId) ?? null
        : null;

    const formatMinor = (m: number) => formatMoney(m / 100, currencyCode as CurrencyCode);

    const openModal = async () => {
        await Haptics.selectionAsync().catch(() => {});
        setSelectedBillId(null);
        setPaidVerificationMsg(null);
        setModalOpen(true);
    };

    const handleMarkPaid = async (summary: BillSummary) => {
        if (!summary.myParticipant) return;
        setMarkingPaidId(summary.myParticipant.id);
        setPaidVerificationMsg(null);
        try {
            await markParticipantPaid({
                participantId: summary.myParticipant.id,
                method: 'cash',
            });
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // Verification: poke MY recent transactions for a matching
            // debit. The amount we expect to see is the LOCKED local-currency
            // amount on my participant row — that's what I should have paid
            // out in my own currency. Live-FX-converting from the bill
            // currency was wrong, the rate could have drifted since accept.
            const myCur = rowCurrency(summary.myParticipant, summary.bill);
            const minorForMsg = rowOwedMinor(summary.myParticipant);
            const rMatch = myCur === userCurUpper ? 1 : rates[myCur];
            const minorInUserCur =
                rMatch !== undefined
                    ? convertMinorAcrossCurrencies(minorForMsg, rMatch)
                    : minorForMsg;
            try {
                // Best-effort: check our OWN transactions for a recent outbound
                // matching the amount, so we can at least tell the user
                // "we couldn't see a matching payment in your activity yet".
                const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
                const { data } = await supabase
                    .from('transactions')
                    .select('id, amount, created_at')
                    .gte('created_at', since)
                    .lt('amount', 0)
                    .order('created_at', { ascending: false })
                    .limit(50);
                const matched = (data ?? []).some((t: any) => {
                    // The user's wallet transactions live in their profile
                    // currency, so we match against the converted amount.
                    return Math.round(Math.abs(Number(t.amount)) * 100) === minorInUserCur;
                });
                if (matched) {
                    setPaidVerificationMsg(
                        `Marked paid · we matched a ${formatMinor(minorInUserCur)} debit in your recent activity.`,
                    );
                } else {
                    setPaidVerificationMsg(
                        `Marked paid · couldn’t see a ${formatMinor(minorInUserCur)} debit in your last 7 days. Double-check the payment went through before the bill closes.`,
                    );
                }
            } catch {
                setPaidVerificationMsg('Marked paid. The other person will be notified.');
            }
            refresh();
        } catch (err: any) {
            Alert.alert('Could not mark paid', err?.message || 'Try again in a moment.');
        } finally {
            setMarkingPaidId(null);
        }
    };

    const handleConfirmProof = async (p: SplitBillParticipant) => {
        setMarkingPaidId(p.id);
        try {
            const method =
                p.settle_rail && p.settle_rail !== 'bank' && p.settle_rail !== 'cash' ? 'pis' : 'cash';
            await markParticipantPaid({
                participantId: p.id,
                method,
                paymentReference: p.payment_reference ?? undefined,
            });
            Analytics.settleConfirmed();
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            refresh();
        } catch (err: any) {
            Alert.alert('Could not confirm', err?.message || 'Try again in a moment.');
        } finally {
            setMarkingPaidId(null);
        }
    };

    const handleRejectProof = async (p: SplitBillParticipant) => {
        setMarkingPaidId(p.id);
        try {
            await rejectParticipantProof(p.id);
            Analytics.settleRejected();
            refresh();
        } catch (err: any) {
            Alert.alert('Could not reject', err?.message || 'Try again in a moment.');
        } finally {
            setMarkingPaidId(null);
        }
    };

    return (
        <>
            <Pressable
                style={styles.card}
                onPress={openModal}
                accessibilityRole="button"
                accessibilityLabel="View split-bill activity"
            >
                <View style={styles.row}>
                    <View style={[styles.iconBubble, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
                        <ArrowUpRight size={18} color="#EF4444" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.smallLabel}>You owe</Text>
                        {fxPending ? (
                            <ActivityIndicator color="#EF4444" style={{ marginTop: 4 }} />
                        ) : fxFailed ? (
                            <Text style={[styles.bigAmount, { color: '#888' }]}>—</Text>
                        ) : (
                            <Text style={[styles.bigAmount, { color: totals.youOweMinor > 0 ? '#EF4444' : '#888' }]}>
                                {formatMinor(totals.youOweMinor)}
                            </Text>
                        )}
                    </View>
                    <View style={[styles.iconBubble, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                        <ArrowDownLeft size={18} color="#10B981" />
                    </View>
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                        <Text style={styles.smallLabel}>Owes you</Text>
                        {fxPending ? (
                            <ActivityIndicator color="#10B981" style={{ marginTop: 4 }} />
                        ) : fxFailed ? (
                            <Text style={[styles.bigAmount, { color: '#888' }]}>—</Text>
                        ) : (
                            <Text style={[styles.bigAmount, { color: totals.owesYouMinor > 0 ? '#10B981' : '#888' }]}>
                                {formatMinor(totals.owesYouMinor)}
                            </Text>
                        )}
                    </View>
                    <ChevronRight size={20} color="#666" />
                </View>
                <Text style={styles.cardFooter}>
                    {summaries.length} active split bill{summaries.length === 1 ? '' : 's'}
                    {totalPendingConfirmations > 0
                        ? ` · ${totalPendingConfirmations === 1 ? translateUiString('1 pending confirmation') : `${totalPendingConfirmations} ${translateUiString('pending confirmations')}`}`
                        : ''}
                    {needsFx && fxTotalsUsable ? ` · ≈ ${currencyCode}` : ''}
                    {fxPending ? ' · rates…' : ''}
                    {fxFailed ? ` · tap for settlement currency` : ''}
                    {' · tap for details'}
                </Text>
            </Pressable>

            <Modal
                visible={modalOpen}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setModalOpen(false)}
            >
                <View style={styles.sheetContainer}>
                    <View style={styles.sheetHeader}>
                        <Text style={styles.sheetTitle}>Split-Bill Activity</Text>
                        <Pressable
                            onPress={() => setModalOpen(false)}
                            hitSlop={12}
                            accessibilityRole="button"
                            accessibilityLabel="Close"
                        >
                            <X size={22} color="#FFFFFF" />
                        </Pressable>
                    </View>

                    {paidVerificationMsg ? (
                        <View style={styles.verificationBanner}>
                            <Text style={styles.verificationText}>{paidVerificationMsg}</Text>
                        </View>
                    ) : null}

                    <ScrollView contentContainerStyle={styles.sheetScroll}>
                        {selectedSummary ? (
                            <>
                                <Pressable
                                    onPress={() => setSelectedBillId(null)}
                                    style={styles.backLink}
                                >
                                    <Text style={styles.backLinkText}>← All bills</Text>
                                </Pressable>
                                <Text style={styles.billTitle}>{selectedSummary.bill.title}</Text>
                                {(() => {
                                    const bcCur = selectedSummary.bill.currency || 'GBP';
                                    const bcm = Number(selectedSummary.bill.total_amount);
                                    const rTot =
                                        bcCur.toUpperCase() === userCurUpper
                                            ? 1
                                            : rates[bcCur.toUpperCase()];
                                    const totalViewer =
                                        rTot !== undefined
                                            ? formatMoney(bcm * rTot, currencyCode as CurrencyCode)
                                            : null;
                                    return (
                                        <>
                                            <Text style={styles.billSubtitle}>
                                                Total{' '}
                                                {formatSplitAmount(bcm, bcCur)}{' '}
                                                (settlement){' · '}
                                                {selectedSummary.bill.status}
                                            </Text>
                                            {totalViewer &&
                                            bcCur.toUpperCase() !== userCurUpper ? (
                                                <Text style={styles.billSubtitleHint}>
                                                    ≈ {totalViewer} in your currency ({currencyCode})
                                                </Text>
                                            ) : null}
                                        </>
                                    );
                                })()}

                                {selectedSummary.role === 'creator'
                                    ? (() => {
                                          const ow = formatDualMinor(
                                              selectedSummary.owesYouMinor,
                                              selectedSummary.bill.currency,
                                              currencyCode,
                                              rates,
                                          );
                                          return (
                                              <View style={styles.summaryPill}>
                                                  <Text style={styles.summaryPillText}>
                                                      They owe {ow.settlement}
                                                      {ow.viewerHint ? ` · ${ow.viewerHint}` : ''}
                                                  </Text>
                                              </View>
                                          );
                                      })()
                                    : (() => {
                                          // For "you owe" we display in MY locked currency
                                          // — that's what I was charged at accept time.
                                          const myPart = selectedSummary.myParticipant;
                                          const myCur = myPart
                                              ? rowCurrency(myPart, selectedSummary.bill)
                                              : (selectedSummary.bill.currency || 'GBP').toUpperCase();
                                          const yw = formatDualMinor(
                                              selectedSummary.youOweMinor,
                                              myCur,
                                              currencyCode,
                                              rates,
                                          );
                                          return (
                                              <View
                                                  style={[styles.summaryPill, { backgroundColor: 'rgba(239,68,68,0.12)' }]}
                                              >
                                                  <Text style={[styles.summaryPillText, { color: '#FCA5A5' }]}>
                                                      You owe {yw.settlement}
                                                      {yw.viewerHint ? ` · ${yw.viewerHint}` : ''}
                                                  </Text>
                                              </View>
                                          );
                                      })()}

                                {selectedSummary.role === 'creator' && selectedSummary.pendingConfirmations > 0 && (
                                    <View style={styles.pendingPill}>
                                        <Text style={styles.pendingPillText}>
                                            {selectedSummary.pendingConfirmations === 1
                                                ? translateUiString('1 pending confirmation')
                                                : `${selectedSummary.pendingConfirmations} ${translateUiString('pending confirmations')}`}
                                        </Text>
                                    </View>
                                )}

                                <Text style={styles.sectionLabel}>Participants</Text>
                                {selectedSummary.participants.map((p) => {
                                    const isMe = p.user_id === userId;
                                    const pendingProof = p.proof_status === 'submitted' && p.status !== 'paid';
                                    // Each row is shown in ITS OWN locked currency.
                                    // For pre-accept rows currency_code defaults to
                                    // bill currency and amount_owed_local === amount_owed,
                                    // so the display stays identical.
                                    const pCur = rowCurrency(p, selectedSummary.bill);
                                    const owedMinor = rowOwedMinor(p);
                                    const paidMinor = rowPaidMinor(p);
                                    const unpaidMinor = Math.max(0, owedMinor - paidMinor);
                                    const share = formatDualMinor(
                                        owedMinor,
                                        pCur,
                                        currencyCode,
                                        rates,
                                    );
                                    const unpaid =
                                        unpaidMinor > 0
                                            ? formatDualMinor(
                                                  unpaidMinor,
                                                  pCur,
                                                  currencyCode,
                                                  rates,
                                              )
                                            : null;
                                    return (
                                        <View key={p.id} style={styles.participantRow}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.participantName}>
                                                    {isMe ? 'You' : p.contact_name}
                                                </Text>
                                                <Text style={styles.participantMeta}>
                                                    {statusLabel(p)} · Share {share.settlement}
                                                    {share.viewerHint ? ` · ${share.viewerHint}` : ''}
                                                </Text>
                                                {pendingProof && selectedSummary.role === 'creator' && (
                                                    <Text style={styles.pendingClaimMeta}>
                                                        {translateUiString("Says they've paid via")}{' '}
                                                        {railDisplayName(p.settle_rail)}
                                                        {p.payment_reference ? ` · ref ${p.payment_reference}` : ''}
                                                    </Text>
                                                )}
                                            </View>
                                            {pendingProof && selectedSummary.role === 'creator' ? (
                                                <View style={styles.pendingActions}>
                                                    <Pressable
                                                        style={styles.confirmBtn}
                                                        disabled={markingPaidId === p.id}
                                                        onPress={() => handleConfirmProof(p)}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={translateUiString('Confirm')}
                                                    >
                                                        {markingPaidId === p.id ? (
                                                            <ActivityIndicator color="#000" size="small" />
                                                        ) : (
                                                            <Text style={styles.confirmBtnText}>{translateUiString('Confirm')}</Text>
                                                        )}
                                                    </Pressable>
                                                    {!!p.proof_url && (
                                                        <Pressable
                                                            style={styles.linkBtn}
                                                            onPress={async () => {
                                                                const u = await getProofSignedUrl(p.proof_url!);
                                                                if (u) Linking.openURL(u);
                                                            }}
                                                            accessibilityRole="button"
                                                            accessibilityLabel={translateUiString('View screenshot')}
                                                        >
                                                            <Text style={styles.linkBtnText}>{translateUiString('View screenshot')}</Text>
                                                        </Pressable>
                                                    )}
                                                    <Pressable
                                                        style={styles.linkBtn}
                                                        disabled={markingPaidId === p.id}
                                                        onPress={() => handleRejectProof(p)}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={translateUiString('Not received')}
                                                    >
                                                        <Text style={styles.linkBtnText}>{translateUiString('Not received')}</Text>
                                                    </Pressable>
                                                </View>
                                            ) : p.status !== 'paid' && unpaid ? (
                                                <View style={{ alignItems: 'flex-end', maxWidth: '42%' }}>
                                                    <Text style={styles.participantOwes}>
                                                        {unpaid.settlement} unpaid
                                                    </Text>
                                                    {unpaid.viewerHint ? (
                                                        <Text style={styles.participantOwesHint}>
                                                            {unpaid.viewerHint}
                                                        </Text>
                                                    ) : null}
                                                </View>
                                            ) : p.status !== 'paid' ? (
                                                <Text style={styles.participantOwes}>
                                                    {formatSplitAmount(
                                                        unpaidMinor / 100,
                                                        pCur,
                                                    )}{' '}
                                                    unpaid
                                                </Text>
                                            ) : (
                                                <View style={styles.paidPill}>
                                                    <Check size={12} color="#10B981" />
                                                    <Text style={styles.paidPillText}>Paid</Text>
                                                </View>
                                            )}
                                        </View>
                                    );
                                })}

                                {selectedSummary.role === 'participant' &&
                                 selectedSummary.myParticipant &&
                                 selectedSummary.myParticipant.status !== 'paid' ? (
                                    <Pressable
                                        style={[
                                            styles.payBtn,
                                            markingPaidId === selectedSummary.myParticipant.id && styles.payBtnDisabled,
                                        ]}
                                        disabled={!!markingPaidId}
                                        onPress={() => handleMarkPaid(selectedSummary)}
                                        accessibilityRole="button"
                                        accessibilityLabel="Mark as paid"
                                    >
                                        {markingPaidId === selectedSummary.myParticipant.id ? (
                                            <ActivityIndicator color="#000000" />
                                        ) : (
                                            <Text style={styles.payBtnText}>Mark as paid</Text>
                                        )}
                                    </Pressable>
                                ) : null}
                            </>
                        ) : (
                            summaries.map((s) => {
                                const minor = s.youOweMinor > 0 ? s.youOweMinor : s.owesYouMinor;
                                // youOweMinor lives in MY locked currency; owesYouMinor lives in bill currency.
                                const sourceCur =
                                    s.youOweMinor > 0 && s.myParticipant
                                        ? rowCurrency(s.myParticipant, s.bill)
                                        : (s.bill.currency || 'GBP').toUpperCase();
                                const dual = formatDualMinor(minor, sourceCur, currencyCode, rates);
                                const prefix = s.youOweMinor > 0 ? '-' : '+';
                                return (
                                <Pressable
                                    key={s.bill.id}
                                    style={styles.billRow}
                                    onPress={() => {
                                        setSelectedBillId(s.bill.id);
                                        setPaidVerificationMsg(null);
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Open ${s.bill.title}`}
                                >
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.billRowTitle}>{s.bill.title}</Text>
                                        <Text style={styles.billRowSubtitle}>
                                            {s.role === 'creator' ? 'You created' : 'Owed to ' + (s.participants.find((p) => p.user_id === s.bill.creator_id)?.contact_name ?? 'someone')}
                                            {s.pendingConfirmations > 0
                                                ? ` · ${s.pendingConfirmations === 1 ? translateUiString('1 pending confirmation') : `${s.pendingConfirmations} ${translateUiString('pending confirmations')}`}`
                                                : ''}
                                        </Text>
                                    </View>
                                    <View style={{ alignItems: 'flex-end', maxWidth: '44%' }}>
                                        <Text
                                            style={[
                                                styles.billRowAmount,
                                                { color: s.youOweMinor > 0 ? '#EF4444' : '#10B981' },
                                            ]}
                                            numberOfLines={1}
                                        >
                                            {prefix}
                                            {dual.settlement}
                                        </Text>
                                        {dual.viewerHint ? (
                                            <Text style={styles.billRowMeta} numberOfLines={2}>
                                                {dual.viewerHint}
                                            </Text>
                                        ) : null}
                                        <Text style={styles.billRowMeta}>
                                            {s.role === 'creator' ? 'owes you' : 'you owe'}
                                        </Text>
                                    </View>
                                    <ChevronRight size={18} color="#666666" />
                                </Pressable>
                            );
                            })
                        )}
                    </ScrollView>
                </View>
            </Modal>
        </>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#111111',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        padding: 14,
        marginHorizontal: 16,
        marginBottom: 12,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    iconBubble: {
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    smallLabel: {
        color: '#9CA3AF',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
    },
    bigAmount: {
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        marginTop: 2,
    },
    cardFooter: {
        marginTop: 8,
        color: '#6B7280',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
    },
    sheetContainer: {
        flex: 1,
        backgroundColor: '#0B0B0F',
        paddingTop: 8,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    sheetTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
    },
    sheetScroll: {
        padding: 16,
        paddingBottom: 48,
    },
    backLink: {
        marginBottom: 12,
    },
    backLinkText: {
        color: '#10B981',
        fontSize: 14,
        fontFamily: 'Inter_500Medium',
    },
    verificationBanner: {
        backgroundColor: 'rgba(251, 191, 36, 0.10)',
        marginHorizontal: 16,
        marginTop: 12,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.25)',
    },
    verificationText: {
        color: '#FDE68A',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },
    billRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: '#111111',
        borderRadius: 14,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    billRowTitle: {
        color: '#FFFFFF',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    billRowSubtitle: {
        color: '#9CA3AF',
        fontSize: 12,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    billRowAmount: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    billRowMeta: {
        color: '#6B7280',
        fontSize: 11,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    billTitle: {
        color: '#FFFFFF',
        fontSize: 22,
        fontFamily: 'Inter_700Bold',
    },
    billSubtitle: {
        color: '#9CA3AF',
        fontSize: 13,
        marginTop: 4,
        marginBottom: 6,
        fontFamily: 'Inter_400Regular',
    },
    billSubtitleHint: {
        color: '#6B7280',
        fontSize: 12,
        marginTop: 2,
        marginBottom: 12,
        fontFamily: 'Inter_400Regular',
    },
    summaryPill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        marginBottom: 16,
    },
    summaryPillText: {
        color: '#6EE7B7',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    sectionLabel: {
        color: '#9CA3AF',
        fontSize: 12,
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginBottom: 8,
        fontFamily: 'Inter_500Medium',
    },
    participantRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    participantName: {
        color: '#FFFFFF',
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    participantMeta: {
        color: '#9CA3AF',
        fontSize: 12,
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    participantOwes: {
        color: '#FCA5A5',
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        textAlign: 'right',
    },
    participantOwesHint: {
        color: '#9CA3AF',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
        textAlign: 'right',
    },
    paidPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 10,
    },
    paidPillText: {
        color: '#6EE7B7',
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
    },
    payBtn: {
        marginTop: 20,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    payBtnDisabled: {
        opacity: 0.6,
    },
    payBtnText: {
        color: '#000000',
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
    },
    pendingPill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        backgroundColor: 'rgba(245, 158, 11, 0.12)',
        marginBottom: 12,
        borderWidth: 1,
        borderColor: 'rgba(245, 158, 11, 0.35)',
    },
    pendingPillText: {
        color: '#FDE68A',
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    pendingClaimMeta: {
        color: '#FDE68A',
        fontSize: 11,
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },
    pendingActions: {
        alignItems: 'flex-end',
        gap: 6,
        maxWidth: '48%',
    },
    confirmBtn: {
        backgroundColor: '#10B981',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 6,
        minWidth: 72,
        alignItems: 'center',
    },
    confirmBtnText: {
        color: '#000000',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
    },
    linkBtn: {
        paddingVertical: 2,
    },
    linkBtnText: {
        color: '#10B981',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
    },
});

// components/DebtsList.tsx
//
// The debt list itself — summary, ordered rows, per-row pay/edit/strategy, and
// the payoff plan underneath. Extracted from DebtsAllModal so the exact same
// surface can live inside the dashboard's full-screen modal AND inside the
// pushed /debts screen reached from Profile → Money tools. The modal is now a
// shell; everything a user actually reads or touches is here.

import { useRouter, type Href } from 'expo-router';
import { ChevronRight, Coins, Flame, Pencil, Snowflake } from 'lucide-react-native';
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { currencyMinorUnitFactor, formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { DebtRow, DebtSummary } from '../hooks/useDashboardData';
import { supabase } from '../lib/supabase';
import { translateUiString } from '../lib/i18n/translationStore';
import { Analytics } from '../lib/analytics';
import { overdraftTarget } from '../lib/overdraftCost';
import { DebtPaidCelebration } from './DebtPaidCelebration';
import { DebtPaymentSheet, type DebtPaymentSheetRef } from './DebtPaymentSheet';
import { DebtPayoffPlan } from './DebtPayoffPlan';
import { EditDebtModal } from './EditDebtModal';

interface DebtsListProps {
    summary: DebtSummary | null;
    currencyCode: string;
    /** Refetch after a payment, edit or strategy change. */
    onUpdate: () => void;
    /**
     * If provided, the celebration is hoisted to the host (the dashboard),
     * which also owns the timing of the refetch. This avoids the celebration
     * unmounting alongside us when the paid-off debt is auto-deleted.
     */
    onDebtPaidOff?: (debtName: string) => void;
    /** True while this list is actually on screen — gates the payoff plan's fetch. */
    active: boolean;
    /** Optional content rendered above the summary card (screen intros etc). */
    ListHeader?: React.ReactNode;
    /**
     * Called with the route to open when the overdraft line is tapped. Defaults
     * to pushing it. A host that is itself a native Modal (DebtsAllModal) passes
     * a handler that closes first and navigates once the modal has gone: a push
     * under a visible Modal is lost on iOS.
     */
    onOpenOverdraft?: (href: string) => void;
}

/**
 * What this debt costs to carry for one more month, at today's balance.
 *
 * Nominal annual rate / 12, matching lib/debtProjection.ts and the
 * calculate-debt-payoff edge function — the row must never quote a cost the
 * payoff plan underneath it contradicts. (lib/overdraftCost.ts uses EAR
 * compounding for bank-account overdrafts; that is a separate, documented
 * convention for a separate record.)
 */
export function monthlyInterestOf(balance: number, annualRatePct: number): number {
    if (!Number.isFinite(balance) || !Number.isFinite(annualRatePct)) return 0;
    if (balance <= 0 || annualRatePct <= 0) return 0;
    return balance * (annualRatePct / 100 / 12);
}

export function DebtsList({
    summary,
    currencyCode,
    onUpdate,
    onDebtPaidOff,
    active,
    ListHeader,
    onOpenOverdraft,
}: DebtsListProps) {
    const router = useRouter();
    const [activePay, setActivePay] = useState<DebtRow | null>(null);
    const [editing, setEditing] = useState<DebtRow | null>(null);
    const [celebratingName, setCelebratingName] = useState<string | null>(null);
    const [savingId, setSavingId] = useState<string | null>(null);
    const paySheetRef = useRef<DebtPaymentSheetRef>(null);

    const openPay = useCallback((debt: DebtRow) => {
        setActivePay(debt);
        paySheetRef.current?.expand();
    }, []);

    const handlePaid = useCallback((paidOff?: boolean, debtName?: string) => {
        paySheetRef.current?.close();
        setActivePay(null);
        if (paidOff && debtName) {
            if (onDebtPaidOff) {
                // The host owns both the celebration and the refetch timing —
                // it has to close itself first so the celebration lands on top
                // of the dashboard, and delay onUpdate() so the dashboard
                // doesn't re-render and unmount us mid-transition.
                onDebtPaidOff(debtName);
                return;
            }
            // Fallback: own the celebration locally (pushed screen, legacy callers).
            onUpdate();
            setTimeout(() => setCelebratingName(debtName), 250);
            return;
        }
        onUpdate();
    }, [onUpdate, onDebtPaidOff]);

    const handleStrategyChange = useCallback(
        async (debtId: string, next: 'avalanche' | 'snowball') => {
            setSavingId(debtId);
            const { error } = await supabase
                .from('pots')
                .update({ strategy: next })
                .eq('id', debtId);
            setSavingId(null);
            if (!error) Analytics.debtStrategyChanged({ strategy: next });
            if (error) {
                console.warn('[DebtsList] strategy update failed:', error.message);
                return;
            }
            onUpdate();
        },
        [onUpdate],
    );

    const debts = summary?.debts ?? [];
    const sorted = sortByStrategy(debts);

    // Overdrafts are money owed too, but they are NOT debt pots — they never
    // fold into totalDebt. Surfaced as their own line, which opens the account
    // that owns the overdraft (where its limit and rate are edited).
    // Minor units in (bank_accounts), major units out for formatMoney.
    const overdraftCost = summary?.overdraftCost ?? null;
    const showOverdraft = !!overdraftCost && overdraftCost.totalOverdrawnMinor > 0;
    const overdrawnMajor = showOverdraft
        ? overdraftCost!.totalOverdrawnMinor / currencyMinorUnitFactor(overdraftCost!.currency)
        : 0;
    const overdraftMonthlyMajor =
        showOverdraft && overdraftCost!.totalMonthlyCostMinor > 0
            ? overdraftCost!.totalMonthlyCostMinor / currencyMinorUnitFactor(overdraftCost!.currency)
            : null;
    // Rate ABSENT, not just "no cost to show": a known 0% EAR is a set rate, so
    // it must never send the user to "Add your rate".
    const overdraftRateMissing =
        showOverdraft && overdraftMonthlyMajor == null && overdraftCost!.hasUnknownRate;
    const { href: overdraftHref, kind: overdraftTargetKind } = overdraftTarget(overdraftCost);
    const openOverdraft = useCallback(() => {
        if (onOpenOverdraft) onOpenOverdraft(overdraftHref);
        else router.push(overdraftHref as Href);
    }, [onOpenOverdraft, overdraftHref, router]);
    const overdraftTapSentence =
        overdraftTargetKind === 'rate'
            ? translateUiString('Tap to add your overdraft rate.')
            : overdraftTargetKind === 'accounts'
                ? translateUiString('Tap to view your accounts.')
                : translateUiString('Tap to view your account.');
    const overdraftLabel = showOverdraft
        ? [
            `${translateUiString('Overdraft')}. ${formatMoney(overdrawnMajor, currencyCode as CurrencyCode)}.`,
            overdraftMonthlyMajor != null
                ? `${formatMoney(overdraftMonthlyMajor, currencyCode as CurrencyCode)} ${translateUiString('a month')}.`
                : overdraftRateMissing
                    ? `${translateUiString('Overdraft rate not set')}.`
                    : '',
            overdraftTapSentence,
        ].filter(Boolean).join(' ')
        : undefined;

    return (
        <>
            <ScrollView contentContainerStyle={styles.content}>
                {ListHeader}

                {summary && sorted.length > 0 && (
                    <View style={styles.summaryCard}>
                        <View>
                            <Text style={styles.eyebrow}>Total owed</Text>
                            <Text style={styles.totalAmount}>
                                {formatMoney(summary.totalDebt, currencyCode as CurrencyCode)}
                            </Text>
                        </View>
                        <View style={styles.summaryMeta}>
                            <Text style={styles.eyebrow}>Monthly minimums</Text>
                            <Text style={styles.metaValue}>
                                {formatMoney(summary.totalMinimums, currencyCode as CurrencyCode)}
                            </Text>
                            {summary.weightedAvgApr != null && (
                                <Text style={styles.metaSubtle}>
                                    Avg APR {summary.weightedAvgApr.toFixed(1)}%
                                </Text>
                            )}
                        </View>
                    </View>
                )}

                {showOverdraft && (
                    <Pressable
                        onPress={openOverdraft}
                        style={({ pressed }) => [styles.overdraftLine, pressed && styles.overdraftLinePressed]}
                        hitSlop={{ top: 8, bottom: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={overdraftLabel}
                    >
                        <Text style={styles.overdraftLabel}>Overdraft</Text>
                        <View style={styles.overdraftRight}>
                            <View style={styles.overdraftValues}>
                                <Text style={styles.overdraftAmount}>
                                    {formatMoney(overdrawnMajor, currencyCode as CurrencyCode)}
                                </Text>
                                {overdraftMonthlyMajor != null ? (
                                    <Text style={styles.overdraftCost}>
                                        {formatMoney(overdraftMonthlyMajor, currencyCode as CurrencyCode)}
                                        <Text style={styles.overdraftCost}> a month</Text>
                                    </Text>
                                ) : overdraftRateMissing ? (
                                    <Text style={styles.overdraftAddRate}>Add your rate</Text>
                                ) : null}
                            </View>
                            <ChevronRight color="#6B7280" size={16} strokeWidth={2.4} />
                        </View>
                    </Pressable>
                )}

                {sorted.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>
                            {showOverdraft ? translateUiString('Only your overdraft so far') : translateUiString('Nothing tracked yet')}
                        </Text>
                        <Text style={styles.emptyBody}>
                            {showOverdraft
                                ? translateUiString('Add a credit card, loan or another overdraft and Stash puts them in payoff order.')
                                : translateUiString('Add a credit card, loan or overdraft and Stash puts it in payoff order and shows what it costs each month.')}
                        </Text>
                    </View>
                ) : (
                    sorted.map((debt, idx) => (
                        <View key={debt.id} style={styles.row}>
                            <View style={styles.rowTop}>
                                <View style={styles.rankBadge}>
                                    <Text style={styles.rankText}>#{idx + 1}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.debtName} numberOfLines={1}>
                                        {debt.name}
                                    </Text>
                                    <Text style={styles.debtDetails}>
                                        {formatMoney(debt.balance, currencyCode as CurrencyCode)}  ·  {debt.interestRate.toFixed(2)}% APR  ·  Min {formatMoney(debt.minimumPayment, currencyCode as CurrencyCode)}
                                    </Text>
                                    <Text style={styles.debtCost}>
                                        {debt.interestRate > 0
                                            ? translateUiString('Interest {amount} a month').replace(
                                                '{amount}',
                                                formatMoney(monthlyInterestOf(debt.balance, debt.interestRate), currencyCode as CurrencyCode),
                                            )
                                            : translateUiString('No interest while the rate stays 0%')}
                                    </Text>
                                </View>
                                <Pressable
                                    onPress={() => setEditing(debt)}
                                    style={styles.editBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Edit ${debt.name}`}
                                    hitSlop={6}
                                >
                                    <Pencil size={14} color="#9CA3AF" />
                                </Pressable>
                                <Pressable
                                    onPress={() => openPay(debt)}
                                    style={styles.payBtn}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Pay ${debt.name}`}
                                >
                                    <Coins size={12} color="#00130C" />
                                    <Text style={styles.payBtnText}>Pay</Text>
                                </Pressable>
                            </View>

                            <View style={styles.strategyToggleWrap}>
                                <Pressable
                                    onPress={() => debt.strategy !== 'avalanche' && handleStrategyChange(debt.id, 'avalanche')}
                                    disabled={savingId === debt.id}
                                    style={[styles.strategyBtn, debt.strategy === 'avalanche' && styles.strategyBtnAvalanche]}
                                    accessibilityLabel="Set avalanche strategy"
                                    accessibilityRole="button"
                                >
                                    <Flame size={12} color={debt.strategy === 'avalanche' ? '#FFFFFF' : '#888888'} />
                                    <Text style={[styles.strategyText, debt.strategy === 'avalanche' && styles.strategyTextActive]}>
                                        Avalanche
                                    </Text>
                                </Pressable>
                                <Pressable
                                    onPress={() => debt.strategy !== 'snowball' && handleStrategyChange(debt.id, 'snowball')}
                                    disabled={savingId === debt.id}
                                    style={[styles.strategyBtn, debt.strategy === 'snowball' && styles.strategyBtnSnowball]}
                                    accessibilityLabel="Set snowball strategy"
                                    accessibilityRole="button"
                                >
                                    <Snowflake size={12} color={debt.strategy === 'snowball' ? '#FFFFFF' : '#888888'} />
                                    <Text style={[styles.strategyText, debt.strategy === 'snowball' && styles.strategyTextActive]}>
                                        Snowball
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    ))
                )}

                {/*
                  The simulated snowball/avalanche plan. Lives below the
                  list because it reads as the conclusion of it: here is
                  what you owe, and here is the order it disappears in.
                  Pro-gated and self-fetching — it only calls the server
                  while this list is actually on screen (`active`).
                */}
                <DebtPayoffPlan active={active} debts={sorted} currencyCode={currencyCode} />
            </ScrollView>

            <DebtPaymentSheet
                ref={paySheetRef}
                debt={
                    activePay
                        ? {
                            potId: activePay.id,
                            name: activePay.name,
                            balance: activePay.balance,
                            minimumPayment: activePay.minimumPayment,
                        }
                        : null
                }
                currencyCode={currencyCode as CurrencyCode}
                onClose={() => setActivePay(null)}
                onPaid={handlePaid}
            />

            <EditDebtModal
                visible={editing != null}
                debt={editing}
                onClose={() => setEditing(null)}
                onSaved={() => {
                    setEditing(null);
                    onUpdate();
                }}
                onDeleted={() => {
                    setEditing(null);
                    onUpdate();
                }}
            />

            <DebtPaidCelebration
                visible={celebratingName != null}
                debtName={celebratingName ?? ''}
                onClose={() => setCelebratingName(null)}
            />
        </>
    );
}

export function sortByStrategy(debts: DebtRow[]): DebtRow[] {
    const avalanche = debts.filter(d => d.strategy === 'avalanche').sort((a, b) => b.interestRate - a.interestRate);
    const snowball = debts.filter(d => d.strategy === 'snowball').sort((a, b) => a.balance - b.balance);
    return [...avalanche, ...snowball];
}

const styles = StyleSheet.create({
    content: { padding: 16, gap: 12, paddingBottom: 60 },
    summaryCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        backgroundColor: '#111827',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        padding: 16,
        marginBottom: 4,
    },
    eyebrow: {
        color: '#666666',
        fontSize: 11,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    totalAmount: {
        color: '#EF4444',
        fontSize: 28,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    summaryMeta: { alignItems: 'flex-end' },
    metaValue: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        marginTop: 2,
    },
    metaSubtle: { color: '#888888', fontSize: 11, marginTop: 2 },
    emptyCard: {
        backgroundColor: '#111827',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        padding: 20,
        gap: 8,
    },
    emptyTitle: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    emptyBody: {
        color: '#9CA3AF',
        fontSize: 13,
        lineHeight: 19,
    },
    overdraftLine: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 4,
        marginBottom: 4,
    },
    overdraftLabel: {
        color: '#9CA3AF',
        fontSize: 12,
        flexShrink: 1,
    },
    overdraftLinePressed: { opacity: 0.7 },
    overdraftRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    overdraftValues: { alignItems: 'flex-end' },
    overdraftAmount: {
        color: '#F59E0B',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
    overdraftCost: {
        color: '#6B7280',
        fontSize: 11,
    },
    // Rate unknown: green, because it is the next tap, not a status.
    overdraftAddRate: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    row: {
        backgroundColor: '#111827',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#1F2937',
        gap: 10,
    },
    rowTop: { flexDirection: 'row', alignItems: 'center' },
    rankBadge: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    rankText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
    debtName: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    debtCost: { color: '#6B7280', fontSize: 11, marginTop: 3 },
    debtDetails: { color: '#888888', fontSize: 12, marginTop: 2 },
    editBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        marginLeft: 6,
    },
    payBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#10B981',
        marginLeft: 8,
    },
    payBtnText: { color: '#00130C', fontSize: 12, fontWeight: '800' },
    strategyToggleWrap: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'center',
    },
    strategyBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#1F2937',
        gap: 6,
    },
    strategyBtnAvalanche: { backgroundColor: '#EF4444' },
    strategyBtnSnowball: { backgroundColor: '#3B82F6' },
    strategyText: {
        color: '#888888',
        fontSize: 12,
        fontWeight: '600',
    },
    strategyTextActive: { color: '#FFFFFF' },
});

import { Coins, Flame, Pencil, Snowflake, X } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import type { DebtRow, DebtSummary } from '../hooks/useDashboardData';
import { supabase } from '../lib/supabase';
import { DebtPaidCelebration } from './DebtPaidCelebration';
import { DebtPaymentSheet, type DebtPaymentSheetRef } from './DebtPaymentSheet';
import { DebtPayoffPlan } from './DebtPayoffPlan';
import { EditDebtModal } from './EditDebtModal';

interface DebtsAllModalProps {
    visible: boolean;
    summary: DebtSummary | null;
    currencyCode: string;
    onClose: () => void;
    /** Refetch dashboard data after a payment or strategy change. */
    onUpdate: () => void;
    /**
     * If provided, the celebration is hoisted to the dashboard and we just
     * notify upward. This avoids the celebration unmounting alongside us
     * when the paid-off debt is auto-deleted and DebtSummaryCard hides.
     */
    onDebtPaidOff?: (debtName: string) => void;
}

/**
 * Full-screen list of every debt the user is tracking. Reached by tapping
 * the DebtSummaryCard tile on the dashboard.
 */
export function DebtsAllModal({
    visible,
    summary,
    currencyCode,
    onClose,
    onUpdate,
    onDebtPaidOff,
}: DebtsAllModalProps) {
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
                // Close ourselves first so the celebration shows on top of the
                // dashboard cleanly, then escalate to the parent which owns
                // the celebration. We delay onUpdate() so the dashboard
                // doesn't re-render and unmount us mid-transition.
                onClose();
                setTimeout(() => {
                    onDebtPaidOff(debtName);
                    onUpdate();
                }, 250);
                return;
            }
            // Fallback: own the celebration locally (legacy callers).
            onUpdate();
            setTimeout(() => setCelebratingName(debtName), 250);
            return;
        }
        onUpdate();
    }, [onUpdate, onDebtPaidOff, onClose]);

    const handleStrategyChange = useCallback(
        async (debtId: string, next: 'avalanche' | 'snowball') => {
            setSavingId(debtId);
            const { error } = await supabase
                .from('pots')
                .update({ strategy: next })
                .eq('id', debtId);
            setSavingId(null);
            if (error) {
                console.warn('[DebtsAllModal] strategy update failed:', error.message);
                return;
            }
            onUpdate();
        },
        [onUpdate],
    );

    const debts = summary?.debts ?? [];
    const sorted = sortByStrategy(debts);

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle={Platform.OS === 'web' ? undefined : 'fullScreen'}
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
                <View style={styles.headerRow}>
                    <Pressable
                        onPress={onClose}
                        hitSlop={12}
                        style={styles.closeBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Close debts list"
                    >
                        <X color="#F9FAFB" size={24} />
                    </Pressable>
                    <Text style={styles.headerTitle}>Your debts</Text>
                    <View style={{ width: 24 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content}>
                    {summary && (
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

                    {sorted.length === 0 ? (
                        <Text style={styles.empty}>You have no debts tracked. Nice.</Text>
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
                      while this modal is actually open (`active`).
                    */}
                    <DebtPayoffPlan active={visible} debts={sorted} currencyCode={currencyCode} />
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
            </SafeAreaView>
        </Modal>
    );
}

function sortByStrategy(debts: DebtRow[]): DebtRow[] {
    const avalanche = debts.filter(d => d.strategy === 'avalanche').sort((a, b) => b.interestRate - a.interestRate);
    const snowball = debts.filter(d => d.strategy === 'snowball').sort((a, b) => a.balance - b.balance);
    return [...avalanche, ...snowball];
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#0F1116' },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 17,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    closeBtn: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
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
    empty: { color: '#9CA3AF', fontSize: 14, textAlign: 'center', marginTop: 40 },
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

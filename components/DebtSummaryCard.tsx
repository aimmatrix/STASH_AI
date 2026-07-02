// components/DebtSummaryCard.tsx
//
// Dashboard tile for debts. Tapping the card opens DebtsAllModal, a
// full-screen list of every debt where the user can change strategy or
// log a payment. Debt rows live in `pots` with goal_type='debt_payoff'.

import { ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import type { DebtSummary } from '../hooks/useDashboardData';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { DebtsAllModal } from './DebtsAllModal';

interface DebtSummaryCardProps {
    debtSummary: DebtSummary;
    currencyCode: string;
    onUpdate: () => void; // refetch dashboard after a payment / strategy change
    /**
     * Called when a debt is paid off in full. The dashboard owns the
     * celebration overlay so it survives this card unmounting after the
     * paid-off debt is auto-deleted (debts.length becomes 0).
     */
    onDebtPaidOff?: (debtName: string) => void;
}

export const DebtSummaryCard = React.memo(function DebtSummaryCard({
    debtSummary,
    currencyCode,
    onUpdate,
    onDebtPaidOff,
}: DebtSummaryCardProps) {
    const { totalDebt, totalMinimums, debts, weightedAvgApr } = debtSummary;
    const [modalOpen, setModalOpen] = useState(false);

    if (debts.length === 0) {
        // Tile is rendered conditionally on the dashboard — but if it ever
        // renders with no debts, fall back to a quiet empty state.
        return (
            <View style={styles.card}>
                <Text style={styles.headerTitle}>Debts</Text>
                <Text style={styles.empty}>No debts tracked yet.</Text>
            </View>
        );
    }

    return (
        <>
            <Pressable
                onPress={() => setModalOpen(true)}
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                accessibilityRole="button"
                accessibilityLabel={`Debts. Total owed ${formatMoney(totalDebt, currencyCode as CurrencyCode)}. Tap to view all.`}
            >
                <View style={styles.header}>
                    <View>
                        <Text style={styles.headerEyebrow}>Total owed</Text>
                        <Text style={styles.headerAmount}>{formatMoney(totalDebt, currencyCode as CurrencyCode)}</Text>
                    </View>
                    <View style={styles.headerMeta}>
                        <Text style={styles.headerMetaLabel}>Monthly minimums</Text>
                        <Text style={styles.headerMetaValue}>{formatMoney(totalMinimums, currencyCode as CurrencyCode)}</Text>
                        {weightedAvgApr != null && (
                            <Text style={styles.headerMetaSubtle}>
                                Avg APR {weightedAvgApr.toFixed(1)}%
                            </Text>
                        )}
                    </View>
                </View>

                <View style={styles.footer}>
                    <Text style={styles.footerCount}>
                        {debts.length === 1 ? '1 debt tracked' : `${debts.length} debts tracked`}
                    </Text>
                    <View style={styles.viewAllRow}>
                        <Text style={styles.viewAllText}>View all</Text>
                        <ChevronRight color="#10B981" size={16} strokeWidth={2.4} />
                    </View>
                </View>
            </Pressable>

            <DebtsAllModal
                visible={modalOpen}
                summary={debtSummary}
                currencyCode={currencyCode}
                onClose={() => setModalOpen(false)}
                onUpdate={onUpdate}
                onDebtPaidOff={onDebtPaidOff}
            />
        </>
    );
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#0F1116',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#1F2937',
        marginBottom: 16,
        gap: 12,
    },
    cardPressed: { opacity: 0.85 },
    headerTitle: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    empty: {
        color: '#666666',
        fontSize: 13,
        marginTop: 8,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
    },
    headerEyebrow: {
        color: '#666666',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginBottom: 4,
    },
    headerAmount: {
        color: '#EF4444',
        fontSize: 28,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    headerMeta: {
        alignItems: 'flex-end',
    },
    headerMetaLabel: {
        color: '#666666',
        fontSize: 11,
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    headerMetaValue: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        marginTop: 2,
        fontFamily: 'Inter_700Bold',
    },
    headerMetaSubtle: {
        color: '#888888',
        fontSize: 11,
        marginTop: 2,
    },
    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#1F2937',
    },
    footerCount: {
        color: '#9CA3AF',
        fontSize: 12,
        fontWeight: '500',
    },
    viewAllRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    viewAllText: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_600SemiBold',
    },
});

import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { isCountableSpend, isCountableIncome } from '../lib/transactionFilters';

interface Transaction {
    id: string;
    amount: number;
    description: string;
    created_at: string;
    is_one_off?: boolean;
    category?: string;
    merchant?: string | null;
}

interface WealthGrowthChartProps {
    transactions: Transaction[];
    currencySymbol: string;
}

export function WealthGrowthChart({ transactions, currencySymbol }: WealthGrowthChartProps) {
    const summary = useMemo(() => {
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        const monthStart = new Date(currentYear, currentMonth, 1);
        const nextMonthStart = new Date(currentYear, currentMonth + 1, 1);

        let totalIn = 0;
        let totalOut = 0;

        transactions.forEach(t => {
            // Exclude setup entries and auto-inserted payday income that hasn't actually landed yet
            if (
                t.category === 'Initial Setup' ||
                t.merchant === 'Starting Balance' ||
                t.description === 'Starting Balance'
            ) return;

            const txDate = new Date(t.created_at);
            if (txDate >= monthStart && txDate < nextMonthStart) {
                // Only count REAL inflow/outflow. isCountableSpend/Income exclude
                // internal transfers (pot/goal moves → 'Manual Stash'/'Goal') and
                // manual balance 'Adjustment' rows — otherwise stashing £500 into a
                // pot reads as "You spent £500 more than you made", the inverse of
                // reality, on the first card of the audit tab.
                if (isCountableSpend(t)) {
                    totalOut += Math.abs(Number(t.amount));
                } else if (isCountableIncome(t)) {
                    totalIn += Number(t.amount);
                }
            }
        });

        const monthName = monthStart.toLocaleString('default', { month: 'long' });

        return { monthName, totalIn, totalOut };
    }, [transactions]);

    const formatMoney = (amount: number) => {
        return `${currencySymbol}${amount.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
    };

    if (summary.totalIn === 0 && summary.totalOut === 0) {
        return (
            <View style={styles.emptyContainer}>
                <Text style={styles.emptyText}>No data yet this month</Text>
                <Text style={styles.emptySubtext}>Your spending and savings will appear here</Text>
            </View>
        );
    }

    // calculate a simple health text
    const difference = summary.totalIn - summary.totalOut;
    let message = "You broke even this month ⚖️";
    let messageColor = "#FBBF24"; // yellow

    if (difference > 0) {
        message = `You saved ${formatMoney(difference)} this month! 🎉`;
        messageColor = "#10B981"; // green
    } else if (difference < 0) {
        message = `You spent ${formatMoney(Math.abs(difference))} more than you made 📉`;
        messageColor = "#EF4444"; // red
    }

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.title}>{summary.monthName} Overview</Text>
                <Text style={styles.subtitle}>A simple look at your money</Text>
            </View>

            <View style={styles.cardsContainer}>
                <View style={[styles.card, { backgroundColor: 'rgba(16, 185, 129, 0.15)', borderColor: 'rgba(16, 185, 129, 0.3)' }]}>
                    <Text style={styles.cardIcon}>💰</Text>
                    <Text style={styles.cardLabel}>Money In</Text>
                    <Text style={[styles.cardValue, { color: '#10B981' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{formatMoney(summary.totalIn)}</Text>
                </View>

                <View style={[styles.card, { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: 'rgba(239, 68, 68, 0.3)' }]}>
                    <Text style={styles.cardIcon}>💸</Text>
                    <Text style={styles.cardLabel}>Money Out</Text>
                    <Text style={[styles.cardValue, { color: '#EF4444' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{formatMoney(summary.totalOut)}</Text>
                </View>
            </View>

            <View style={[styles.messageBox, { backgroundColor: `${messageColor}15`, borderColor: `${messageColor}30` }]}>
                <Text style={[styles.messageText, { color: messageColor }]}>{message}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 24,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#374151',
    },
    header: {
        marginBottom: 24,
        alignItems: 'center',
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    cardsContainer: {
        flexDirection: 'row',
        gap: 16,
        marginBottom: 24,
    },
    card: {
        flex: 1,
        borderRadius: 20,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
    },
    cardIcon: {
        fontSize: 32,
        marginBottom: 12,
    },
    cardLabel: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_500Medium',
        marginBottom: 6,
    },
    cardValue: {
        fontSize: 26,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    messageBox: {
        padding: 16,
        borderRadius: 16,
        alignItems: 'center',
        borderWidth: 1,
    },
    messageText: {
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        textAlign: 'center',
    },
    emptyContainer: {
        backgroundColor: '#1F2937',
        borderRadius: 24,
        padding: 40,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#374151',
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 16,
        color: '#D1D5DB',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
    },
    emptySubtext: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CategoryBudgetStatus } from '../hooks/useDashboardData';

interface CategoryBudgetProgressProps {
    budgets: CategoryBudgetStatus[];
    currencySymbol: string;
    currencyCode: string;
}

export function CategoryBudgetProgress({ budgets, currencySymbol, currencyCode }: CategoryBudgetProgressProps) {
    if (!budgets || budgets.length === 0) return null;

    const getProgressColor = (percent: number) => {
        if (percent >= 90) return '#EF4444'; // Red
        if (percent >= 70) return '#F59E0B'; // Orange
        return '#10B981'; // Emerald Green
    };

    return (
        <View style={styles.container}>
            <Text style={styles.headerTitle}>Weekly Budgets</Text>
            <View style={styles.list}>
                {budgets.map((budget) => {
                    const progress = Math.min(Math.max((budget.spent / budget.limit) * 100, 0), 100);
                    const color = getProgressColor(progress);
                    const isOverspent = budget.spent > budget.limit;

                    return (
                        <View key={budget.category} style={styles.row}>
                            <View style={styles.labelRow}>
                                <View style={styles.left}>
                                    <Text style={styles.emoji}>{budget.emoji}</Text>
                                    <Text style={styles.categoryName}>{budget.category}</Text>
                                </View>
                                <Text style={[styles.amountText, isOverspent && { color: '#EF4444' }]}>
                                    {formatMoney(budget.spent, currencyCode as CurrencyCode)} <Text style={styles.dimmed}>/ {formatMoney(budget.limit, currencyCode as CurrencyCode)}</Text>
                                </Text>
                            </View>

                            <View style={styles.track}>
                                <View
                                    style={[
                                        styles.fill,
                                        { width: `${progress}%`, backgroundColor: color }
                                    ]}
                                />
                            </View>
                        </View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 24,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    list: {
        gap: 16,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
    },
    row: {
        gap: 8,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    left: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    emoji: {
        fontSize: 16,
    },
    categoryName: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_500Medium',
    },
    amountText: {
        fontSize: 13,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    dimmed: {
        color: '#666666',
        fontWeight: '400',
        fontFamily: 'Inter_400Regular',
    },
    track: {
        height: 8,
        backgroundColor: '#222222',
        borderRadius: 4,
        overflow: 'hidden',
    },
    fill: {
        height: '100%',
        borderRadius: 4,
    },
});

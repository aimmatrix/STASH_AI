import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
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
        if (percent >= 90) return '#EF4444';
        if (percent >= 70) return '#F59E0B';
        return '#10B981';
    };

    return (
        <View style={styles.container}>
            <Text style={styles.headerTitle}>Weekly Budgets</Text>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {budgets.map((budget) => {
                    const progress = Math.min(Math.max((budget.spent / budget.limit) * 100, 0), 100);
                    const color = getProgressColor(progress);
                    const isOverspent = budget.spent > budget.limit;

                    return (
                        <View key={budget.category} style={styles.chip}>
                            <View style={styles.chipHeader}>
                                <Text style={styles.emoji}>{budget.emoji}</Text>
                                <Text style={styles.categoryName} numberOfLines={1} ellipsizeMode="tail">
                                    {budget.category}
                                </Text>
                            </View>
                            <View style={styles.track}>
                                <View style={[styles.fill, { width: `${progress}%`, backgroundColor: color }]} />
                            </View>
                            <Text style={[styles.amountText, isOverspent && { color: '#EF4444' }]} numberOfLines={1}>
                                {formatMoney(budget.spent, currencyCode as CurrencyCode)}
                                <Text style={styles.dimmed}> / {formatMoney(budget.limit, currencyCode as CurrencyCode)}</Text>
                            </Text>
                        </View>
                    );
                })}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 20,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 10,
        paddingHorizontal: 20,
        fontFamily: 'Inter_600SemiBold',
    },
    scrollContent: {
        paddingHorizontal: 20,
        gap: 10,
    },
    chip: {
        width: 140,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        padding: 12,
        gap: 6,
        borderWidth: 1,
        borderColor: '#374151',
    },
    chipHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    emoji: {
        fontSize: 14,
    },
    categoryName: {
        flex: 1,
        fontSize: 12,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
    },
    track: {
        height: 4,
        backgroundColor: '#374151',
        borderRadius: 2,
        overflow: 'hidden',
    },
    fill: {
        height: '100%',
        borderRadius: 2,
    },
    amountText: {
        fontSize: 11,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    dimmed: {
        color: '#6B7280',
        fontWeight: '400',
        fontFamily: 'Inter_400Regular',
    },
});

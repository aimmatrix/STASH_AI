import { Pencil } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CategoryBudgetStatus } from '../hooks/useDashboardData';

interface CategoryBudgetProgressProps {
    budgets: CategoryBudgetStatus[];
    currencySymbol: string;
    currencyCode: string;
    onEditPress?: () => void;
}

export function CategoryBudgetProgress({ budgets, currencySymbol, currencyCode, onEditPress }: CategoryBudgetProgressProps) {
    if (!budgets || budgets.length === 0) return null;

    const getProgressColor = (percent: number) => {
        if (percent >= 90) return '#EF4444';
        if (percent >= 70) return '#F59E0B';
        return '#10B981';
    };

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <Text style={styles.headerTitle}>Weekly Budgets</Text>
                {onEditPress && (
                    <Pressable onPress={onEditPress} style={styles.editBtn} hitSlop={8}>
                        <Pencil size={14} color="#10B981" />
                        <Text style={styles.editBtnText}>Edit</Text>
                    </Pressable>
                )}
            </View>
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {budgets.map((budget) => {
                    const progress = Math.min(Math.max((budget.spent / budget.limit) * 100, 0), 100);
                    const color = getProgressColor(progress);
                    const isOverspent = budget.spent > budget.limit;
                    const overage = budget.spent - budget.limit;

                    return (
                        <Pressable
                            key={budget.category}
                            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                            onPress={onEditPress}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${budget.category} budget. Tap to edit`}
                        >
                            <View style={styles.chipHeader}>
                                <Text style={styles.emoji}>{budget.emoji}</Text>
                                <Text style={styles.categoryName} numberOfLines={1} ellipsizeMode="tail">
                                    {budget.category}
                                </Text>
                            </View>
                            <View style={styles.track}>
                                <View style={[styles.fill, { width: `${progress}%`, backgroundColor: color }]} />
                            </View>
                            <Text style={[styles.amountText, isOverspent && { color: '#F59E0B' }]} numberOfLines={1}>
                                {formatMoney(budget.spent, currencyCode as CurrencyCode)}
                                <Text style={styles.dimmed}> / {formatMoney(budget.limit, currencyCode as CurrencyCode)}</Text>
                            </Text>
                            {isOverspent && (
                                <Text style={styles.overageText}>
                                    +{formatMoney(overage, currencyCode as CurrencyCode)} over weekly limit
                                </Text>
                            )}
                        </Pressable>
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
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        marginBottom: 10,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    editBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    editBtnText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_500Medium',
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
    chipPressed: {
        opacity: 0.7,
        borderColor: '#10B981',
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
    overageText: {
        fontSize: 10,
        color: '#F59E0B',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
});

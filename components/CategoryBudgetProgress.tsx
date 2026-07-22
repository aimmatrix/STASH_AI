import { ChevronRight, Pencil, Sparkles } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CategoryBudgetStatus, WeeklyBudgetSummary } from '../hooks/useDashboardData';
import { translateUiString } from '../lib/i18n/translationStore';
import {
    computeBudgetBarGeometry,
    computeUnbudgetedSpend,
    PACE_HINT_LABEL,
    PACE_STATUS_LABEL,
    sortCategoryBudgets,
} from '../lib/weeklyBudgetPresentation';

interface CategoryBudgetProgressProps {
    budgets: CategoryBudgetStatus[];
    currencySymbol: string;
    currencyCode: string;
    /** Whole-week context for the header + pace bar. */
    summary?: WeeklyBudgetSummary;
    onEditPress?: () => void;
}

const COLORS = {
    over: '#EF4444',
    trackBg: '#111827',
    overflow: '#DC2626',
};

function tr(text: string): string {
    return translateUiString(text);
}

/** "Mon 9 – Sun 15 Jun" range label for the active week. */
function weekRangeLabel(startISO?: string, endISO?: string): string | null {
    if (!startISO || !endISO) return null;
    try {
        const start = new Date(startISO);
        const end = new Date(endISO);
        end.setDate(end.getDate() - 1);
        const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric' };
        const startStr = start.toLocaleDateString('en-GB', opts);
        const endStr = end.toLocaleDateString('en-GB', { ...opts, month: 'short' });
        return `${startStr} – ${endStr}`;
    } catch {
        return null;
    }
}

function daysLeftLabel(daysLeft: number): string {
    if (daysLeft === 1) return tr('1 day left');
    return tr('{n} days left').replace('{n}', String(daysLeft));
}

function StatusBadge({ label, tone }: { label: string; tone: 'under' | 'on' | 'over' }) {
    const bg =
        tone === 'over' ? '#EF444420' : tone === 'on' ? '#F59E0B20' : '#10B98120';
    const border =
        tone === 'over' ? '#EF444455' : tone === 'on' ? '#F59E0B55' : '#10B98155';
    const textColor =
        tone === 'over' ? '#FCA5A5' : tone === 'on' ? '#FCD34D' : '#6EE7B7';

    return (
        <View
            style={[styles.statusBadge, { backgroundColor: bg, borderColor: border }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            <Text style={[styles.statusBadgeText, { color: textColor }]}>{label}</Text>
        </View>
    );
}

function BudgetBar({
    spent,
    limit,
    dayFraction,
    expectedPct,
    accessibilityLabel,
}: {
    spent: number;
    limit: number;
    dayFraction: number;
    expectedPct: number;
    accessibilityLabel: string;
}) {
    const geom = computeBudgetBarGeometry(spent, limit, dayFraction);

    return (
        <View
            style={styles.barWrap}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={accessibilityLabel}
            accessibilityValue={{
                min: 0,
                max: Math.max(limit, spent),
                now: spent,
                text: geom.isOver
                    ? tr('{pct}% used').replace('{pct}', String(geom.usagePctRounded))
                    : undefined,
            }}
        >
            <View style={styles.barOuter}>
                <View style={styles.summaryTrack}>
                    <View
                        style={[
                            styles.summaryFill,
                            { width: `${geom.fillPct}%`, backgroundColor: geom.color },
                        ]}
                    />
                    {geom.overflowPct > 0 ? (
                        <View
                            style={[
                                styles.overflowFill,
                                {
                                    left: `${geom.overflowLeftPct}%`,
                                    width: `${geom.overflowPct}%`,
                                },
                            ]}
                        />
                    ) : null}
                </View>
                {expectedPct > 1 && expectedPct < 99 ? (
                    <View
                        style={[styles.paceMarker, { left: `${expectedPct}%` }]}
                        accessibilityLabel={tr('Expected spend by today')}
                    />
                ) : null}
            </View>
            {geom.isOver ? (
                <Text style={styles.usagePctText}>
                    {tr('{pct}% used').replace('{pct}', String(geom.usagePctRounded))}
                </Text>
            ) : null}
        </View>
    );
}

export const CategoryBudgetProgress = React.memo(function CategoryBudgetProgress({
    budgets,
    currencyCode,
    summary,
    onEditPress,
}: CategoryBudgetProgressProps) {
    const [focusedChip, setFocusedChip] = useState<string | null>(null);
    const sortedBudgets = useMemo(
        () => sortCategoryBudgets(budgets ?? []),
        [budgets],
    );

    if (!budgets || budgets.length === 0) {
        if (!onEditPress) return null;
        return (
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        <Text style={styles.headerTitle}>{tr('Weekly Budgets')}</Text>
                    </View>
                </View>
                <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>{tr('No budgets yet')}</Text>
                    <Text style={styles.emptyBody}>
                        {tr('Set a monthly limit per category — or let Stash build one from how you actually spend.')}
                    </Text>
                    <Pressable
                        onPress={onEditPress}
                        style={({ pressed }) => [
                            styles.emptyBtn,
                            pressed && styles.emptyBtnPressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={tr('Set up budget')}
                    >
                        <Sparkles size={16} color="#000" />
                        <Text style={styles.emptyBtnText}>{tr('Set up budget')}</Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    const dayFraction = summary?.dayFraction ?? 1;
    const range = weekRangeLabel(summary?.weekStartISO, summary?.weekEndISO);
    const daysLeft = summary?.daysLeft;

    const budgetedLimit = summary?.limit ?? budgets.reduce((s, b) => s + b.limit, 0);
    const budgetedSpent = summary?.spent ?? budgets.reduce((s, b) => s + b.spent, 0);
    const totalWeekSpent = summary?.totalSpent ?? budgetedSpent;
    const unbudgetedSpend = computeUnbudgetedSpend(totalWeekSpent, budgetedSpent);
    const expectedPct = Math.min(dayFraction * 100, 100);
    const summaryGeom = computeBudgetBarGeometry(budgetedSpent, budgetedLimit, dayFraction);
    const summaryStatusLabel = tr(PACE_STATUS_LABEL[summaryGeom.pace]);
    const summaryPaceHint = tr(PACE_HINT_LABEL[summaryGeom.pace]);
    const remaining = budgetedLimit - budgetedSpent;
    const money = (n: number) => formatMoney(n, currencyCode as CurrencyCode);

    return (
        <View style={styles.container}>
            <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                    <Text style={styles.headerTitle}>{tr('Weekly Budgets')}</Text>
                    {range ? <Text style={styles.headerRange}>{range}</Text> : null}
                </View>
                {onEditPress ? (
                    <Pressable
                        onPress={onEditPress}
                        style={({ pressed }) => [styles.editBtn, pressed && styles.editBtnPressed]}
                        hitSlop={4}
                        accessibilityRole="button"
                        accessibilityLabel={tr('Edit budgets')}
                    >
                        <Pencil size={14} color="#10B981" />
                        <Text style={styles.editBtnText}>{tr('Edit')}</Text>
                    </Pressable>
                ) : null}
            </View>

            {budgetedLimit > 0 ? (
                <View style={styles.summaryCard}>
                    <View style={styles.summaryTopRow}>
                        <View style={styles.summaryMainCol}>
                            <View style={styles.summaryLabelRow}>
                                <Text style={styles.summaryKicker}>{tr('Budgeted spend')}</Text>
                                <StatusBadge label={summaryStatusLabel} tone={summaryGeom.pace} />
                            </View>
                            <Text style={styles.summarySpent}>
                                {money(budgetedSpent)}
                                <Text style={styles.summaryOf}>
                                    {' '}
                                    {tr('of {limit}').replace('{limit}', money(budgetedLimit))}
                                </Text>
                            </Text>
                            <Text style={styles.summaryCaption}>
                                {remaining >= 0
                                    ? tr('{amount} left this week').replace('{amount}', money(remaining))
                                    : tr('{amount} over budget').replace('{amount}', money(Math.abs(remaining)))}
                            </Text>
                            {totalWeekSpent > budgetedSpent + 0.005 ? (
                                <Text style={styles.totalWeekLine}>
                                    {tr('Total this week')}: {money(totalWeekSpent)}
                                </Text>
                            ) : null}
                            {unbudgetedSpend > 0 ? (
                                <View style={styles.unbudgetedBox}>
                                    <Text style={styles.unbudgetedAmount}>
                                        {tr('{amount} outside your budgets').replace(
                                            '{amount}',
                                            money(unbudgetedSpend),
                                        )}
                                    </Text>
                                    <Text style={styles.unbudgetedHint}>
                                        {tr(
                                            "Spending without a category budget isn't included in the budgeted total.",
                                        )}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                        {typeof daysLeft === 'number' ? (
                            <View
                                style={styles.daysPill}
                                accessible
                                accessibilityLabel={daysLeftLabel(daysLeft)}
                            >
                                <Text style={styles.daysPillNum}>{daysLeft}</Text>
                                <Text style={styles.daysPillLabel}>
                                    {daysLeft === 1 ? tr('day left') : tr('days left')}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    <BudgetBar
                        spent={budgetedSpent}
                        limit={budgetedLimit}
                        dayFraction={dayFraction}
                        expectedPct={expectedPct}
                        accessibilityLabel={`${tr('Budgeted spend')}: ${money(budgetedSpent)} ${tr('of {limit}').replace('{limit}', money(budgetedLimit))}. ${summaryStatusLabel}`}
                    />

                    <Text style={styles.paceHint}>{summaryPaceHint}</Text>
                </View>
            ) : null}

            {sortedBudgets.length > 1 ? (
                <View style={styles.scrollHintRow}>
                    <Text style={styles.scrollHintText}>{tr('Swipe for more categories')}</Text>
                    <ChevronRight size={14} color="#6B7280" />
                </View>
            ) : null}

            <ScrollView
                horizontal
                directionalLockEnabled
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                accessibilityRole="list"
            >
                {sortedBudgets.map((budget) => {
                    const geom = computeBudgetBarGeometry(budget.spent, budget.limit, dayFraction);
                    const isOverspent = geom.isOver;
                    const overage = budget.spent - budget.limit;
                    const statusLabel = tr(PACE_STATUS_LABEL[geom.pace]);
                    const focused = focusedChip === budget.category;

                    return (
                        <Pressable
                            key={budget.category}
                            style={({ pressed }) => [
                                styles.chip,
                                (pressed || focused) && styles.chipActive,
                            ]}
                            onPress={onEditPress}
                            onFocus={() => setFocusedChip(budget.category)}
                            onBlur={() => setFocusedChip((c) => (c === budget.category ? null : c))}
                            focusable
                            accessible
                            accessibilityRole="button"
                            accessibilityLabel={`${budget.category}: ${money(budget.spent)} of ${money(budget.limit)} per week. ${statusLabel}`}
                            accessibilityHint={tr('Tap to edit {category} budget').replace(
                                '{category}',
                                budget.category,
                            )}
                        >
                            <View style={styles.chipHeader}>
                                <Text style={styles.emoji}>{budget.emoji}</Text>
                                <Text
                                    style={styles.categoryName}
                                    numberOfLines={1}
                                    ellipsizeMode="tail"
                                >
                                    {budget.category}
                                </Text>
                            </View>
                            <StatusBadge label={statusLabel} tone={geom.pace} />
                            <View style={styles.chipTrack}>
                                <View
                                    style={[
                                        styles.fill,
                                        {
                                            width: `${geom.fillPct}%`,
                                            backgroundColor: geom.color,
                                        },
                                    ]}
                                />
                                {geom.overflowPct > 0 ? (
                                    <View
                                        style={[
                                            styles.chipOverflowFill,
                                            {
                                                left: `${geom.overflowLeftPct}%`,
                                                width: `${geom.overflowPct}%`,
                                            },
                                        ]}
                                    />
                                ) : null}
                            </View>
                            <Text
                                style={[styles.amountText, isOverspent && styles.amountOver]}
                                numberOfLines={1}
                            >
                                {money(budget.spent)}
                                <Text style={styles.dimmed}>
                                    {' '}
                                    / {money(budget.limit)}
                                </Text>
                            </Text>
                            {isOverspent ? (
                                <Text style={styles.overageText}>
                                    {tr('+{amount} over').replace('{amount}', money(overage))}
                                    {' · '}
                                    {tr('{pct}% used').replace('{pct}', String(geom.usagePctRounded))}
                                </Text>
                            ) : (
                                <Text style={styles.leftText}>
                                    {tr('{amount} left').replace(
                                        '{amount}',
                                        money(budget.limit - budget.spent),
                                    )}
                                </Text>
                            )}
                        </Pressable>
                    );
                })}
            </ScrollView>
        </View>
    );
});

const styles = StyleSheet.create({
    container: {
        marginBottom: 20,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        marginBottom: 12,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 10,
        flex: 1,
        flexWrap: 'wrap',
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    headerRange: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    editBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        minHeight: 44,
        minWidth: 44,
        paddingHorizontal: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    editBtnPressed: {
        backgroundColor: '#10B98115',
        borderColor: '#10B98155',
    },
    editBtnText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_500Medium',
    },

    emptyCard: {
        marginHorizontal: 20,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 16,
        gap: 8,
    },
    emptyTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    emptyBody: {
        fontSize: 13,
        color: '#9CA3AF',
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
    },
    emptyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        minHeight: 44,
        marginTop: 6,
    },
    emptyBtnPressed: {
        opacity: 0.85,
    },
    emptyBtnText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },

    summaryCard: {
        marginHorizontal: 20,
        marginBottom: 14,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 16,
        gap: 10,
    },
    summaryTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    summaryMainCol: {
        flex: 1,
        gap: 4,
    },
    summaryLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
    },
    summaryKicker: {
        fontSize: 11,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    summarySpent: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.3,
    },
    summaryOf: {
        fontSize: 14,
        fontWeight: '400',
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    summaryCaption: {
        fontSize: 12.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    totalWeekLine: {
        fontSize: 12,
        color: '#D1D5DB',
        fontFamily: 'Inter_500Medium',
        marginTop: 2,
    },
    unbudgetedBox: {
        marginTop: 6,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#374151',
        gap: 3,
    },
    unbudgetedAmount: {
        fontSize: 12.5,
        color: '#FCD34D',
        fontFamily: 'Inter_600SemiBold',
    },
    unbudgetedHint: {
        fontSize: 11,
        color: '#6B7280',
        lineHeight: 15,
        fontFamily: 'Inter_400Regular',
    },
    daysPill: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingVertical: 8,
        paddingHorizontal: 12,
        minWidth: 56,
        minHeight: 44,
    },
    daysPillNum: {
        fontSize: 18,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        lineHeight: 20,
    },
    daysPillLabel: {
        fontSize: 9.5,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        marginTop: 1,
    },
    barWrap: {
        gap: 4,
    },
    barOuter: {
        position: 'relative',
        height: 8,
        justifyContent: 'center',
    },
    summaryTrack: {
        height: 8,
        backgroundColor: COLORS.trackBg,
        borderRadius: 4,
        overflow: 'hidden',
    },
    summaryFill: {
        position: 'absolute',
        left: 0,
        height: 8,
        borderRadius: 4,
    },
    overflowFill: {
        position: 'absolute',
        height: 8,
        borderTopRightRadius: 4,
        borderBottomRightRadius: 4,
        backgroundColor: COLORS.overflow,
    },
    chipOverflowFill: {
        position: 'absolute',
        height: '100%',
        borderTopRightRadius: 3,
        borderBottomRightRadius: 3,
        backgroundColor: COLORS.overflow,
    },
    paceMarker: {
        position: 'absolute',
        width: 2,
        height: 14,
        borderRadius: 1,
        backgroundColor: '#E5E7EB',
        top: -3,
        opacity: 0.7,
    },
    usagePctText: {
        fontSize: 11,
        color: '#FCA5A5',
        fontFamily: 'Inter_600SemiBold',
    },
    paceHint: {
        fontSize: 11.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    statusBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        borderWidth: 1,
    },
    statusBadgeText: {
        fontSize: 10,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        letterSpacing: 0.2,
    },

    scrollHintRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 2,
        paddingHorizontal: 20,
        marginBottom: 6,
    },
    scrollHintText: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    scrollContent: {
        paddingHorizontal: 20,
        gap: 10,
        paddingBottom: 2,
    },
    chip: {
        width: 152,
        minHeight: 132,
        backgroundColor: '#1F2937',
        borderRadius: 14,
        padding: 12,
        gap: 7,
        borderWidth: 1,
        borderColor: '#374151',
    },
    chipActive: {
        borderColor: '#10B981',
        backgroundColor: '#1a2e28',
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
    chipTrack: {
        height: 5,
        backgroundColor: COLORS.trackBg,
        borderRadius: 3,
        overflow: 'hidden',
    },
    fill: {
        position: 'absolute',
        left: 0,
        height: '100%',
        borderRadius: 3,
    },
    amountText: {
        fontSize: 11.5,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    amountOver: {
        color: COLORS.over,
    },
    dimmed: {
        color: '#6B7280',
        fontWeight: '400',
        fontFamily: 'Inter_400Regular',
    },
    overageText: {
        fontSize: 10,
        color: '#FCA5A5',
        fontFamily: 'Inter_600SemiBold',
    },
    leftText: {
        fontSize: 10,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
});

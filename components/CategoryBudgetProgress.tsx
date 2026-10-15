import { ChevronRight, Pencil, Sparkles } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatUiMoney } from '../lib/i18n/formatting';
import { useUiLanguage } from '../lib/i18n/useUiLanguage';
import type { LanguageCode } from '../constants/i18n/languages';
import { budgetPace } from '../lib/budgetPeriod';
import { translateUiString } from '../lib/i18n/translationStore';
import { CategoryBudgetStatus, WeeklyBudgetSummary } from '../hooks/useDashboardData';

interface CategoryBudgetProgressProps {
    budgets: CategoryBudgetStatus[];
    currencySymbol: string;
    currencyCode: string;
    /** Whole-week context for the header + pace bar. */
    summary?: WeeklyBudgetSummary;
    onEditPress?: () => void;
    /** A chip opens the editor on that category (falls back to onEditPress). */
    onEditCategory?: (category: string) => void;
    /** The home hero's weekly safe-to-spend (lib/weeklySafeToSpend.ts). The category
     *  bars only compare this week's spend with a flat share of each monthly limit,
     *  so they can show room the pay cycle no longer has. When the hero's figure is
     *  the lower one, the card says so instead of contradicting it. */
    safeWeek?: { left: number; noAllowance: boolean } | null;
}

// No alarm red: a blown weekly budget is a plan problem, not a character
// problem, and red "over budget" states are the documented top trigger of the
// ostrich effect → 30-day churn (docs/STUDENT_RESEARCH_AND_STRATEGY_2026-08-24
// .md §4.2, §9.2.4). Orange keeps the signal without the verdict — same scale
// app/net-worth.tsx uses for utilization.
const COLORS = {
    under: '#10B981',
    on: '#F59E0B',
    over: '#F97316',
};

function paceColor(spent: number, limit: number, dayFraction: number): string {
    return COLORS[budgetPace(spent, limit, dayFraction)];
}

/** "Mon 9 – Sun 15 Jun" range label for the active week. */
function weekRangeLabel(startISO: string | undefined, endISO: string | undefined, language: LanguageCode): string | null {
    if (!startISO || !endISO) return null;
    try {
        const start = new Date(startISO);
        const end = new Date(endISO);
        end.setDate(end.getDate() - 1); // end is exclusive (next Monday) → last day is Sunday
        const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric' };
        const startStr = start.toLocaleDateString(language === 'en' ? 'en-GB' : language, opts);
        const endStr = end.toLocaleDateString(language === 'en' ? 'en-GB' : language, { ...opts, month: 'short' });
        return `${startStr} – ${endStr}`;
    } catch {
        return null;
    }
}

export const CategoryBudgetProgress = React.memo(function CategoryBudgetProgress({ budgets, currencySymbol, currencyCode, summary, safeWeek, onEditPress, onEditCategory }: CategoryBudgetProgressProps) {
    const language = useUiLanguage();
    const money = (amount: number) => formatUiMoney(amount, currencyCode, language);
    // No budgets yet: don't vanish — EditBudgetModal is only reachable from
    // this card, so without a CTA a new user has no way to create a budget.
    if (!budgets || budgets.length === 0) {
        if (!onEditPress) return null;
        return (
            <View style={styles.container}>
                <View style={styles.headerRow}>
                    <View style={styles.headerLeft}>
                        <Text style={styles.headerTitle}>Weekly Budgets</Text>
                    </View>
                </View>
                <View style={styles.emptyCard}>
                    <Text style={styles.emptyTitle}>No budgets yet</Text>
                    <Text style={styles.emptyBody}>
                        Set a monthly limit per category — or let Stash build one from how you actually spend.
                    </Text>
                    <Pressable
                        onPress={onEditPress}
                        style={({ pressed }) => [styles.emptyBtn, pressed && styles.emptyBtnPressed]}
                        accessibilityRole="button"
                        accessibilityLabel="Set up budget"
                    >
                        <Sparkles size={16} color="#000" />
                        <Text style={styles.emptyBtnText}>Set up budget</Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    const dayFraction = summary?.dayFraction ?? 1;
    const range = weekRangeLabel(summary?.weekStartISO, summary?.weekEndISO, language);
    const daysLeft = summary?.daysLeft;

    // Whole-week totals (fall back to summing the chips if no summary passed).
    const totalLimit = summary?.limit ?? budgets.reduce((s, b) => s + b.limit, 0);
    const totalSpent = summary?.spent ?? budgets.reduce((s, b) => s + b.spent, 0);
    const totalPct = totalLimit > 0 ? Math.min((totalSpent / totalLimit) * 100, 100) : 0;
    const expectedPct = Math.min(dayFraction * 100, 100);
    const totalColor = paceColor(totalSpent, totalLimit, dayFraction);
    const remaining = totalLimit - totalSpent;
    // The hero is the one that decides what is safe to spend; the bars never overrule it.
    const safeLeft = safeWeek && Number.isFinite(safeWeek.left)
        ? (safeWeek.noAllowance ? 0 : Math.max(0, safeWeek.left))
        : null;
    const showSafeNote = safeLeft != null && remaining > 0 && safeLeft + 0.005 < remaining;

    return (
        <View style={styles.container}>
            {/* Pencil only, to keep the header compact (owner call, 2026-10-14).
                It keeps a full 44pt target and a spoken "Edit budget" label;
                the chips' chevrons are the second cue. */}
            <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                    <Text style={styles.headerTitle}>Weekly Budgets</Text>
                    <Text style={styles.headerRange}>
                        {range ? `${range} · ${translateUiString('from your monthly limits')}` : translateUiString('from your monthly limits')}
                    </Text>
                </View>
                {onEditPress && (
                    <Pressable
                        ph-label="home.budgets-edit"
                        onPress={onEditPress}
                        style={({ pressed }) => [styles.editBtn, pressed && styles.editBtnPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Edit budget')}
                    >
                        <Pencil size={18} color="#34D399" />
                    </Pressable>
                )}
            </View>

            {/* Whole-week summary card with a pace marker */}
            {totalLimit > 0 && (
                <View style={styles.summaryCard}>
                    <View style={styles.summaryTopRow}>
                        <View>
                            <Text style={styles.summarySpent}>
                                {translateUiString('{spent} of {limit}').replace('{spent}', money(totalSpent)).replace('{limit}', money(totalLimit))}
                            </Text>
                            <Text style={styles.summaryCaption}>
                                {remaining >= 0
                                    ? translateUiString('{amount} left this week').replace('{amount}', money(remaining))
                                    : translateUiString('{amount} past the plan').replace('{amount}', money(Math.abs(remaining)))}
                            </Text>
                            {showSafeNote && safeLeft != null ? (
                                <Text style={styles.safeNote}>
                                    {`${translateUiString('Weekly Safe to Spend')}: ${money(safeLeft)}`}
                                </Text>
                            ) : null}
                        </View>
                        {typeof daysLeft === 'number' && (
                            <View style={styles.daysPill}>
                                <Text style={styles.daysPillNum}>{daysLeft}</Text>
                                <Text style={styles.daysPillLabel}>{daysLeft === 1 ? 'day left' : 'days left'}</Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.summaryTrack}>
                        <View style={[styles.summaryFill, { width: `${totalPct}%`, backgroundColor: totalColor }]} />
                        {/* "Expected by today" pace marker — past it = trending over. */}
                        {expectedPct > 1 && expectedPct < 99 && (
                            <View style={[styles.paceMarker, { left: `${expectedPct}%` }]} />
                        )}
                    </View>
                    <Text style={styles.paceHint}>
                        {budgetPace(totalSpent, totalLimit, dayFraction) === 'over'
                            ? 'Past the plan — tweak it or ease off'
                            : budgetPace(totalSpent, totalLimit, dayFraction) === 'on'
                                ? 'Ahead of pace — ease off to stay on track'
                                : 'On track for the week'}
                    </Text>
                </View>
            )}

            <ScrollView
                horizontal
                directionalLockEnabled
                showsHorizontalScrollIndicator={false}
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
            >
                {budgets.map((budget) => {
                    const progress = Math.min(Math.max((budget.spent / budget.limit) * 100, 0), 100);
                    const color = paceColor(budget.spent, budget.limit, dayFraction);
                    const isOverspent = budget.spent > budget.limit;
                    const overage = budget.spent - budget.limit;
                    const monthly = budget.monthlyLimit ?? 0;
                    const monthlyText = `${money(monthly)} ${translateUiString('a month')}`;

                    return (
                        <Pressable
                            key={budget.category}
                            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                            onPress={onEditCategory ? () => onEditCategory(budget.category) : onEditPress}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString(budget.category)}: ${money(budget.spent)} ${translateUiString('of')} ${money(budget.limit)} ${translateUiString('this week')}. ${monthlyText}`}
                            accessibilityHint={translateUiString('Opens the budget editor on this category')}
                        >
                            <View style={styles.chipHeader}>
                                <Text style={styles.emoji}>{budget.emoji}</Text>
                                <Text style={styles.categoryName} numberOfLines={1} ellipsizeMode="tail">
                                    {budget.category}
                                </Text>
                                <ChevronRight size={12} color="#6B7280" />
                            </View>
                            <View style={styles.track}>
                                <View style={[styles.fill, { width: `${progress}%`, backgroundColor: color }]} />
                            </View>
                            <Text style={[styles.amountText, isOverspent && { color: COLORS.over }]} numberOfLines={1}>
                                {money(budget.spent)}
                                <Text style={styles.dimmed}> / {money(budget.limit)}</Text>
                            </Text>
                            {isOverspent ? (
                                <Text style={styles.overageText}>
                                    {translateUiString('{amount} over').replace('{amount}', money(overage))}
                                </Text>
                            ) : (
                                <Text style={styles.leftText}>
                                    {translateUiString('{amount} left').replace('{amount}', money(budget.limit - budget.spent))}
                                </Text>
                            )}
                            {/* The bridge to the editor, which works in months. */}
                            <Text style={styles.monthlyText} numberOfLines={1} translate={false}>{monthlyText}</Text>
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
    // No side inset anywhere in this section: the dashboard's scroll content
    // already pads by 20, so an extra 20 left it narrower than every card
    // above and below it.
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    headerLeft: {
        gap: 2,
        flex: 1,
        minWidth: 0,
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
    // 44pt target; the negative end margin lines the glyph up with the
    // card edge below instead of floating 12pt inside it.
    editBtn: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginEnd: -12,
    },
    editBtnPressed: {
        opacity: 0.6,
    },

    // Empty state
    emptyCard: {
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
        paddingVertical: 12,
        marginTop: 6,
    },
    emptyBtnPressed: {
        opacity: 0.8,
    },
    emptyBtnText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },

    // Summary card
    summaryCard: {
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
        marginTop: 3,
    },
    safeNote: {
        fontSize: 12.5,
        color: COLORS.on,
        fontFamily: 'Inter_500Medium',
        marginTop: 2,
    },
    daysPill: {
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingVertical: 6,
        paddingHorizontal: 12,
        minWidth: 56,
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
    summaryTrack: {
        height: 8,
        backgroundColor: '#111827',
        borderRadius: 4,
        overflow: 'visible',
        justifyContent: 'center',
    },
    summaryFill: {
        position: 'absolute',
        left: 0,
        height: 8,
        borderRadius: 4,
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
    paceHint: {
        fontSize: 11.5,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },

    // Per-category chips: the strip bleeds to the screen edges so it scrolls
    // edge to edge, and its padding puts the first chip on the card edge.
    scroll: {
        marginHorizontal: -20,
    },
    scrollContent: {
        paddingHorizontal: 20,
        gap: 10,
    },
    chip: {
        width: 144,
        backgroundColor: '#1F2937',
        borderRadius: 14,
        padding: 12,
        gap: 7,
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
        height: 5,
        backgroundColor: '#111827',
        borderRadius: 3,
        overflow: 'hidden',
    },
    fill: {
        height: '100%',
        borderRadius: 3,
    },
    amountText: {
        fontSize: 11.5,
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
        fontFamily: 'Inter_500Medium',
    },
    leftText: {
        fontSize: 10,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    monthlyText: {
        fontSize: 10,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
});

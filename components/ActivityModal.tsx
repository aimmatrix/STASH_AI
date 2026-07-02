import { useRouter } from 'expo-router';
import { Pin, Plus, Sparkles, Users, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, FlatList, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { PieChart } from 'react-native-chart-kit';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CATEGORY_EMOJIS } from '../constants/Categories';
import { ActivityItem, CategorySpending } from '../hooks/useActivityFeed';
import { useTransactionRules } from '../hooks/useTransactionRules';
import { TidyUpSheet } from './TidyUpSheet';
import { EditTransactionSheet, type EditableTransaction } from './EditTransactionSheet';
import { filterActivitiesByCategory, categoryOutflowTotal } from '../lib/activityFilter';
import { translateUiString } from '../lib/i18n/translationStore';

interface ActivityModalProps {
    visible: boolean;
    onClose: () => void;
    activities: ActivityItem[];
    categorySpending: CategorySpending[];
    currencySymbol: string;
    currencyCode: string;
    loading: boolean;
    /** Refetch the feed + dashboard after a transaction is edited or deleted. */
    onTransactionChanged?: () => void;
    /** Called when the user wants to add money — closes the modal, opens AddCashModal. */
    onAddMoney?: () => void;
}

const screenWidth = Dimensions.get('window').width;

const formatActivityDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    });
};

/**
 * Memoized feed row. Pulled out of ActivityModal so the FlatList only
 * reconciles the rows whose `item` actually changed instead of every visible
 * row on each parent state change (tidy banner open/close, AI enrichment tick).
 * Handlers are passed in already-stabilized (useCallback) from the parent.
 */
const ActivityRow = React.memo(function ActivityRow({
    item,
    currencyCode,
    onPin,
    onSplit,
    onEdit,
}: {
    item: ActivityItem;
    currencyCode: string;
    onPin: (item: ActivityItem) => void;
    onSplit: (item: ActivityItem) => void;
    onEdit?: (item: ActivityItem) => void;
}) {
    const isOutflow = item.amount < 0;
    const editable = item.type === 'transaction' && !!onEdit;
    return (
        <View style={styles.activityItem}>
            <Pressable
                style={styles.activityLeft}
                onPress={editable ? () => onEdit!(item) : undefined}
                accessibilityRole={editable ? 'button' : undefined}
                accessibilityLabel={editable ? `${translateUiString('Edit')} ${item.description}` : undefined}
            >
                <Text style={styles.activityEmoji}>{item.emoji}</Text>
                <View style={styles.activityInfo}>
                    <Text style={styles.activityDescription} numberOfLines={1}>
                        {item.description}
                    </Text>
                    <Text style={styles.activityDate}>{formatActivityDate(item.created_at)}</Text>
                </View>
            </Pressable>
            <View style={styles.activityRight}>
                <Text style={[
                    styles.activityAmount,
                    isOutflow ? styles.amountNegative : styles.amountPositive,
                ]}>
                    {isOutflow ? '-' : '+'}{formatMoney(Math.abs(item.amount), currencyCode as CurrencyCode)}
                </Text>
                <View style={styles.rowActions}>
                    {item.type === 'transaction' && item.category ? (
                        <Pressable
                            onPress={() => onPin(item)}
                            hitSlop={8}
                            style={({ pressed }) => [styles.pinButton, pressed && styles.splitButtonPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Always categorise like')} ${item.description} ${translateUiString('as')} ${item.category}`}
                        >
                            <Pin size={12} color="#A78BFA" />
                            <Text style={styles.pinButtonText}>Always</Text>
                        </Pressable>
                    ) : null}
                    {isOutflow ? (
                        <Pressable
                            onPress={() => onSplit(item)}
                            hitSlop={8}
                            style={({ pressed }) => [styles.splitButton, pressed && styles.splitButtonPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={`${translateUiString('Split')} ${item.description}`}
                        >
                            <Users size={12} color="#10B981" />
                            <Text style={styles.splitButtonText}>Split</Text>
                        </Pressable>
                    ) : null}
                </View>
            </View>
        </View>
    );
});

export function ActivityModal({
    visible,
    onClose,
    activities,
    categorySpending,
    currencySymbol,
    currencyCode,
    loading,
    onTransactionChanged,
    onAddMoney,
}: ActivityModalProps) {
    const router = useRouter();
    const { categories, createRule, applyRuleToHistory, getUncategorizedClusters } = useTransactionRules();
    const [tidyOpen, setTidyOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<EditableTransaction | null>(null);
    const handleEdit = useCallback((item: ActivityItem) => {
        setEditTarget({ id: item.id, amount: item.amount, description: item.description, category: item.category });
    }, []);
    const [tidyCount, setTidyCount] = useState<number | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const listRef = useRef<FlatList<ActivityItem>>(null);

    // Probe how many merchant clusters are waiting to be categorised. We only
    // surface the Tidy-Up CTA when there are ≥3 — the same threshold the hook
    // uses for "worth a rule." Refreshes every time the modal opens.
    useEffect(() => {
        if (!visible) return;
        let cancelled = false;
        (async () => {
            const cs = await getUncategorizedClusters();
            if (cancelled) return;
            const pending = cs.filter(c => !c.hasExistingRule).length;
            setTidyCount(pending);
        })();
        return () => { cancelled = true; };
    }, [visible, getUncategorizedClusters]);

    // Reset the category filter each time the modal opens, so a fresh view is
    // always presented — mirrors the tidyCount reset pattern above.
    useEffect(() => {
        if (visible) {
            setSelectedCategory(null);
        }
    }, [visible]);

    // Build a sensible auto-categorisation pattern from the item's description.
    // Strategy: take the first significant word and append a wildcard. Falls
    // back to the full string for one-word merchants.
    const patternFromItem = (description: string): string => {
        const first = description.trim().split(/\s+/)[0] ?? description;
        if (!first || first.length < 3) return description.trim();
        return `${first}*`;
    };

    const handlePin = useCallback((item: ActivityItem) => {
        if (!item.category) {
            Alert.alert('No category yet', 'Wait for this transaction to be categorised first, then try again.');
            return;
        }
        const category = categories.find(c => c.name === item.category);
        if (!category) {
            Alert.alert('Cannot create rule', `"${item.category}" isn't in your available categories. Pick a different transaction or set this one's category manually first.`);
            return;
        }
        const pattern = patternFromItem(item.description);

        Alert.alert(
            'Always categorise this?',
            `Future transactions matching "${pattern}" will be categorised as ${item.emoji} ${item.category} automatically. We'll also update past matching transactions.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Always',
                    onPress: async () => {
                        const rule = await createRule({
                            match_pattern: pattern,
                            target_category_id: category.id,
                            priority: 10,
                            is_active: true,
                        });
                        if (!rule) {
                            // createRule already surfaced its own error via setError; show a
                            // generic toast here so the user knows the tap didn't silently
                            // do nothing.
                            Alert.alert('Could not save rule', 'You may already have a rule for this pattern. Check Profile → Categorisation Rules.');
                            return;
                        }
                        const updated = await applyRuleToHistory({
                            ...rule,
                            category_name: item.category!,
                        });
                        Alert.alert(
                            'Rule saved',
                            updated > 0
                                ? `Updated ${updated} past transaction${updated === 1 ? '' : 's'}. Manage rules from Profile.`
                                : 'New transactions matching this pattern will use the rule.',
                        );
                    },
                },
            ],
        );
    }, [categories, createRule, applyRuleToHistory]);

    const handleSplit = useCallback((item: ActivityItem) => {
        // Pre-fill the split-bill create screen with this transaction's
        // merchant + absolute amount. Only meaningful for outflows.
        const amountAbs = Math.abs(item.amount);
        onClose();
        router.push({
            pathname: '/split-bill/create',
            params: {
                merchant: item.description,
                amount: amountAbs.toFixed(2),
            },
        } as never);
    }, [onClose, router]);

    // Select a category chip; tap the same one again to deselect ("All").
    const handleChipPress = useCallback((name: string | null) => {
        setSelectedCategory(prev => (name === null || prev === name ? null : name));
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }, []);

    // Tap a legend row to jump to that category filter.
    const handleLegendPress = useCallback((name: string) => {
        setSelectedCategory(name);
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }, []);

    const filteredActivities = filterActivitiesByCategory(activities, selectedCategory);

    const renderActivityItem = useCallback(({ item }: { item: ActivityItem }) => (
        <ActivityRow item={item} currencyCode={currencyCode} onPin={handlePin} onSplit={handleSplit} onEdit={handleEdit} />
    ), [currencyCode, handlePin, handleSplit, handleEdit]);

    const chartConfig = {
        backgroundGradientFrom: '#111827',
        backgroundGradientTo: '#111827',
        color: (opacity = 1) => `rgba(16, 185, 129, ${opacity})`,
        labelColor: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
    };

    // Summary line text for the selected category. Template format mirrors the
    // SubscriptionCarousel pattern (split/join to keep placeholder substitution
    // compatible with translateUiString).
    const summaryText = selectedCategory
        ? translateUiString('{amount} in {category} · last 30 days')
            .split('{amount}').join(formatMoney(categoryOutflowTotal(activities, selectedCategory), currencyCode as CurrencyCode))
            .split('{category}').join(translateUiString(selectedCategory))
        : null;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                {/* Header */}
                <View style={styles.header}>
                    <View style={styles.headerTitleBlock}>
                        <Text style={styles.headerTitle}>Activity Feed</Text>
                        <Text style={styles.headerSubtitle}>
                            Bank purchases sync hourly. Pot moves and added expenses appear instantly.
                        </Text>
                    </View>
                    <View style={styles.headerActions}>
                        {onAddMoney ? (
                            <Pressable
                                onPress={onAddMoney}
                                style={styles.addMoneyBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Add money to your account"
                            >
                                <Plus size={14} color="#10B981" strokeWidth={2.5} />
                                <Text style={styles.addMoneyBtnText}>Add money</Text>
                            </Pressable>
                        ) : null}
                        <Pressable onPress={onClose} style={styles.closeButton}>
                            <X color="#FFFFFF" size={24} />
                        </Pressable>
                    </View>
                </View>

                {/* Category filter chips — pinned between header and list, hidden while
                    loading or when there's nothing to filter by. */}
                {!loading && categorySpending.length > 0 ? (
                    <View style={styles.filterBar}>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.chipRow}
                        >
                            {/* "All" chip */}
                            <Pressable
                                onPress={() => handleChipPress(null)}
                                style={[styles.chip, selectedCategory === null && styles.chipActive]}
                                accessibilityRole="button"
                                accessibilityLabel="Show all categories"
                            >
                                <Text style={[styles.chipText, selectedCategory === null && styles.chipTextActive]}>
                                    All
                                </Text>
                            </Pressable>

                            {categorySpending.map((cat) => {
                                const isActive = selectedCategory === cat.name;
                                const emoji = CATEGORY_EMOJIS[cat.name];
                                return (
                                    <Pressable
                                        key={cat.name}
                                        onPress={() => handleChipPress(cat.name)}
                                        style={[styles.chip, isActive && styles.chipActive]}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${translateUiString('Filter by')} ${cat.name}`}
                                    >
                                        {/* Emoji + name concatenated would defeat exact-match
                                            auto-translation, so translate the name explicitly. */}
                                        <Text style={[styles.chipText, isActive && styles.chipTextActive]} translate={false}>
                                            {emoji ? `${emoji} ` : ''}{translateUiString(cat.name)}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>

                        {/* Summary line — shown only when a filter is active */}
                        {summaryText ? (
                            <View style={styles.summaryLine}>
                                <Text style={styles.summaryText} translate={false}>
                                    {summaryText}
                                </Text>
                            </View>
                        ) : null}
                    </View>
                ) : null}

                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color="#10B981" />
                        <Text style={styles.loadingText}>Loading activity...</Text>
                    </View>
                ) : (
                    <FlatList
                        ref={listRef}
                        data={filteredActivities}
                        renderItem={renderActivityItem}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                        removeClippedSubviews
                        initialNumToRender={12}
                        maxToRenderPerBatch={10}
                        windowSize={11}
                        ListHeaderComponent={
                            tidyCount != null && tidyCount >= 3 ? (
                                <Pressable
                                    onPress={() => setTidyOpen(true)}
                                    style={styles.tidyBanner}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${translateUiString('Open Tidy-Up sweep —')} ${tidyCount} ${translateUiString('merchants need a category')}`}
                                >
                                    <Sparkles size={16} color="#10B981" />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.tidyBannerTitle}>
                                            Tidy up {tidyCount} merchant{tidyCount === 1 ? '' : 's'}
                                        </Text>
                                        <Text style={styles.tidyBannerBody}>
                                            Pick a category once → applies to all matching transactions.
                                        </Text>
                                    </View>
                                </Pressable>
                            ) : null
                        }
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No activity in the last 30 days</Text>
                            </View>
                        }
                        ListFooterComponent={
                            // Hide the chart while a category filter is active — it's
                            // redundant when viewing a single category slice.
                            categorySpending.length > 0 && selectedCategory === null ? (
                                <View style={styles.chartSection}>
                                    <Text style={styles.chartTitle}>Spending by Category</Text>
                                    <Text style={styles.chartSubtitle}>Last 30 days</Text>
                                    <View style={styles.chartContainer}>
                                        <PieChart
                                            data={categorySpending}
                                            width={screenWidth - 40}
                                            height={220}
                                            chartConfig={chartConfig}
                                            accessor="amount"
                                            backgroundColor="transparent"
                                            paddingLeft="15"
                                            absolute
                                        />
                                    </View>
                                    {/* Legend — each row is tappable to activate that category filter */}
                                    <View style={styles.legendContainer}>
                                        {categorySpending.map((item, index) => (
                                            <Pressable
                                                key={index}
                                                onPress={() => handleLegendPress(item.name)}
                                                style={styles.legendItem}
                                                accessibilityRole="button"
                                                accessibilityLabel={`${translateUiString('Filter by')} ${item.name}`}
                                            >
                                                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                                                <Text style={styles.legendText}>{item.name}</Text>
                                                <Text style={styles.legendAmount}>
                                                    {formatMoney(item.amount, currencyCode as CurrencyCode)}
                                                </Text>
                                            </Pressable>
                                        ))}
                                    </View>
                                </View>
                            ) : null
                        }
                    />
                )}
            </View>

            <TidyUpSheet
                visible={tidyOpen}
                onClose={() => setTidyOpen(false)}
                onSaved={() => setTidyCount(0)}
            />
            <EditTransactionSheet
                visible={!!editTarget}
                transaction={editTarget}
                currencySymbol={currencySymbol}
                onClose={() => setEditTarget(null)}
                onChanged={() => onTransactionChanged?.()}
            />
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 60,
        paddingBottom: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
    },
    headerTitleBlock: {
        flex: 1,
        paddingRight: 12,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    headerSubtitle: {
        marginTop: 4,
        fontSize: 12,
        lineHeight: 16,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexShrink: 0,
    },
    addMoneyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#10B98120',
        borderWidth: 1,
        borderColor: '#10B98155',
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 20,
    },
    addMoneyBtnText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    closeButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#1a1a1a',
        alignItems: 'center',
        justifyContent: 'center',
    },
    // ── Category filter bar ───────────────────────────────────────────────────
    filterBar: {
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
        paddingBottom: 8,
    },
    chipRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingTop: 12,
        gap: 8,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: '#1A1A1A',
        borderWidth: 1,
        borderColor: '#2A2A2A',
    },
    chipActive: {
        backgroundColor: '#10B98120',
        borderColor: '#10B981',
    },
    chipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    chipTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    summaryLine: {
        paddingHorizontal: 20,
        paddingTop: 8,
    },
    summaryText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    // ─────────────────────────────────────────────────────────────────────────
    loadingContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    loadingText: {
        marginTop: 12,
        fontSize: 14,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    listContent: {
        padding: 20,
        paddingBottom: 40,
    },
    activityItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
    },
    activityLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    activityEmoji: {
        fontSize: 24,
        marginRight: 12,
    },
    activityInfo: {
        flex: 1,
    },
    activityDescription: {
        fontSize: 15,
        fontWeight: '500',
        color: '#FFFFFF',
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
    },
    activityDate: {
        fontSize: 12,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    activityRight: {
        alignItems: 'flex-end',
        gap: 4,
        marginLeft: 12,
    },
    activityAmount: {
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    splitButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    splitButtonPressed: { opacity: 0.7 },
    splitButtonText: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    rowActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    pinButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        backgroundColor: 'rgba(167, 139, 250, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(167, 139, 250, 0.3)',
    },
    pinButtonText: {
        color: '#A78BFA',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    tidyBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        marginBottom: 16,
        borderRadius: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.10)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    tidyBannerTitle: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 2,
        fontFamily: 'Inter_600SemiBold',
    },
    tidyBannerBody: {
        color: '#9CA3AF',
        fontSize: 12,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    amountPositive: {
        color: '#10B981',
    },
    amountNegative: {
        color: '#EF4444',
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: 60,
    },
    emptyText: {
        fontSize: 16,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
    },
    chartSection: {
        marginTop: 32,
        paddingTop: 24,
        borderTopWidth: 1,
        borderTopColor: '#1a1a1a',
    },
    chartTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    chartSubtitle: {
        fontSize: 13,
        color: '#666666',
        fontFamily: 'Inter_400Regular',
        marginBottom: 20,
    },
    chartContainer: {
        alignItems: 'center',
        marginBottom: 16,
    },
    legendContainer: {
        marginTop: 8,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
    },
    legendDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        marginRight: 12,
    },
    legendText: {
        flex: 1,
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_400Regular',
    },
    legendAmount: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});

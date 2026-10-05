import { useRouter } from 'expo-router';
import { ChevronRight, MoreHorizontal, Pencil, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { CATEGORY_EMOJIS } from '../constants/Categories';
import { ActivityItem, CategorySpending } from '../hooks/useActivityFeed';
import { useTransactionRules } from '../hooks/useTransactionRules';
import { TidyUpSheet } from './TidyUpSheet';
import { EditTransactionSheet, type EditableTransaction } from './EditTransactionSheet';
import { filterActivitiesByCategory, categoryOutflowTotal } from '../lib/activityFilter';
import { translateUiString } from '../lib/i18n/translationStore';
import { isFeatureInNav } from '../lib/featureGates';

interface ActivityModalProps {
    visible: boolean;
    onClose: () => void;
    activities: ActivityItem[];
    categorySpending: CategorySpending[];
    currencySymbol: string;
    currencyCode: string;
    loading: boolean;
    error: string | null;
    onRetry: () => void;
    /** Refetch the feed + dashboard after a transaction is edited or deleted. */
    onTransactionChanged?: () => void;
}

const formatActivityDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
    });
};

const formatMetadataLine = (item: ActivityItem) => {
    const date = formatActivityDate(item.created_at);
    const excluded = item.exclude_from_budget === true ? ` · ${translateUiString('Not in budgets')}` : '';
    if (item.category) {
        return `${translateUiString(item.category)} · ${date}${excluded}`;
    }
    return `${date}${excluded}`;
};

function ActivitySkeleton() {
    return (
        <View style={styles.skeletonContainer}>
            {[0, 1, 2, 3].map((i) => (
                <View key={i} style={styles.skeletonRow}>
                    <View style={styles.skeletonEmoji} />
                    <View style={styles.skeletonTextBlock}>
                        <View style={styles.skeletonLinePrimary} />
                        <View style={styles.skeletonLineSecondary} />
                    </View>
                    <View style={styles.skeletonAmount} />
                </View>
            ))}
        </View>
    );
}

/**
 * Memoized feed row. Pulled out of ActivityModal so the FlatList only
 * reconciles the rows whose `item` actually changed instead of every visible
 * row on each parent state change (tidy banner open/close, AI enrichment tick).
 * Handlers are passed in already-stabilized (useCallback) from the parent.
 */
const ActivityRow = React.memo(function ActivityRow({
    item,
    currencyCode,
    onEdit,
    onShowOverflow,
}: {
    item: ActivityItem;
    currencyCode: string;
    onEdit?: (item: ActivityItem) => void;
    onShowOverflow: (item: ActivityItem) => void;
}) {
    const isOutflow = item.amount < 0;
    const editable = item.type === 'transaction' && !!onEdit;
    const hasOverflow =
        isOutflow || (item.type === 'transaction' && !!item.category);
    // One string for what the amount shows and what VoiceOver reads.
    const signedAmount = `${isOutflow ? '-' : '+'}${formatMoney(Math.abs(item.amount), currencyCode as CurrencyCode)}`;

    return (
        <View style={styles.activityItem}>
            {/* The edit target and the "…" button are SIBLINGS, not nested: an
                accessible element hides its descendants from VoiceOver, so a
                "…" inside the edit Pressable could not be reached, and siblings
                also leave no nested-touchable priority to reason about. The
                edit Pressable covers the description, amount and pen, so a tap
                on any of them edits. A non-editable row is not accessible as a
                whole, so its description and amount are still read out. */}
            <Pressable
                testID={`activity-row-${item.id}`}
                style={({ pressed }) => [styles.activityEdit, editable && pressed && styles.activityItemPressed]}
                onPress={editable ? () => onEdit!(item) : undefined}
                accessible={editable}
                accessibilityRole={editable ? 'button' : undefined}
                accessibilityLabel={editable ? `${translateUiString('Edit')} ${item.description}, ${signedAmount}` : undefined}
            >
                <View style={styles.activityLeft}>
                    <Text style={styles.activityEmoji}>{item.emoji}</Text>
                    <View style={styles.activityInfo}>
                        <Text style={styles.activityDescription} numberOfLines={1}>
                            {item.description}
                        </Text>
                        <Text style={styles.activityMeta} translate={false}>
                            {formatMetadataLine(item)}
                        </Text>
                    </View>
                </View>
                <View style={styles.activityRight}>
                    <Text style={[
                        styles.activityAmount,
                        isOutflow ? styles.amountNegative : styles.amountPositive,
                    ]}>
                        {signedAmount}
                    </Text>
                    {editable ? (
                        // A visual cue inside the edit target, same grey as "…" so
                        // it reads as tappable. Not a Pressable of its own.
                        <Pencil
                            testID={`activity-row-edit-${item.id}`}
                            size={14}
                            color="#9CA3AF"
                            style={styles.editAffordanceIcon}
                        />
                    ) : null}
                </View>
            </Pressable>
            {hasOverflow ? (
                <Pressable
                    testID={`activity-row-more-${item.id}`}
                    onPress={() => onShowOverflow(item)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.overflowButton, pressed && styles.overflowButtonPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`${translateUiString('More actions for')} ${item.description}`}
                >
                    <MoreHorizontal size={16} color="#9CA3AF" />
                </Pressable>
            ) : null}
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
    error,
    onRetry,
    onTransactionChanged,
}: ActivityModalProps) {
    const router = useRouter();
    const { categories, createRule, applyRuleToHistory, getUncategorizedClusters } = useTransactionRules();
    const [tidyOpen, setTidyOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<EditableTransaction | null>(null);
    const handleEdit = useCallback((item: ActivityItem) => {
        setEditTarget({ id: item.id, amount: item.amount, description: item.description, category: item.category, created_at: item.created_at, exclude_from_budget: item.exclude_from_budget });
    }, []);
    const [tidyCount, setTidyCount] = useState<number | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const listRef = useRef<FlatList<ActivityItem>>(null);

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

    useEffect(() => {
        if (visible) {
            setSelectedCategory(null);
        }
    }, [visible]);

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

    const handleShowOverflow = useCallback((item: ActivityItem) => {
        const isOutflow = item.amount < 0;
        const isTransaction = item.type === 'transaction';
        const actions: { text: string; style?: 'cancel'; onPress?: () => void }[] = [];

        // FIX (push-notif-batch U4a): the "…" button previously opened a
        // split/pin/delete sheet with no way to reach the edit sheet from it —
        // misleading, since the row itself IS editable. "Edit" now leads,
        // reusing the exact same onEdit path as tapping the row.
        if (isTransaction) {
            actions.push({
                text: translateUiString('Edit'),
                onPress: () => handleEdit(item),
            });
        }
        if (isOutflow && isFeatureInNav('splitBill')) {
            actions.push({
                text: translateUiString('Split expense'),
                onPress: () => handleSplit(item),
            });
        }
        if (isTransaction && item.category) {
            actions.push({
                text: translateUiString('Always categorise like this'),
                onPress: () => handlePin(item),
            });
        }
        actions.push({ text: translateUiString('Cancel'), style: 'cancel' });

        Alert.alert(
            item.description,
            undefined,
            actions,
        );
    }, [handlePin, handleSplit, handleEdit]);

    const handleChipPress = useCallback((name: string | null) => {
        setSelectedCategory(prev => (name === null || prev === name ? null : name));
        listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }, []);

    const filteredActivities = filterActivitiesByCategory(activities, selectedCategory);

    const renderActivityItem = useCallback(({ item }: { item: ActivityItem }) => (
        <ActivityRow
            item={item}
            currencyCode={currencyCode}
            onEdit={handleEdit}
            onShowOverflow={handleShowOverflow}
        />
    ), [currencyCode, handleEdit, handleShowOverflow]);

    const summaryText = selectedCategory
        ? translateUiString('{amount} in {category} · last 30 days')
            .split('{amount}').join(formatMoney(categoryOutflowTotal(activities, selectedCategory), currencyCode as CurrencyCode))
            .split('{category}').join(translateUiString(selectedCategory))
        : null;

    const emptyTitle = selectedCategory
        ? translateUiString('No activity in {category}')
            .split('{category}').join(translateUiString(selectedCategory))
        : translateUiString('No activity yet');

    const emptySubtitle = selectedCategory
        ? translateUiString('No recent transactions in this category.')
        : translateUiString('Your recent transactions will appear here.');

    const showFilterBar = !loading && !error && categorySpending.length > 0;

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={onClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <View style={styles.headerTitleBlock}>
                        <Text style={styles.headerTitle}>Activity</Text>
                        <Text style={styles.headerSubtitle}>Recent transactions</Text>
                    </View>
                    <Pressable
                        onPress={onClose}
                        style={styles.closeButton}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Close activity')}
                    >
                        <X color="#FFFFFF" size={22} />
                    </Pressable>
                </View>

                {showFilterBar ? (
                    <View style={styles.filterBar}>
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.chipRow}
                        >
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
                                        <Text style={[styles.chipText, isActive && styles.chipTextActive]} translate={false}>
                                            {emoji ? `${emoji} ` : ''}{translateUiString(cat.name)}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </ScrollView>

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
                    <ActivitySkeleton />
                ) : error ? (
                    <View style={styles.errorContainer}>
                        <Text style={styles.errorText} translate={false}>{error}</Text>
                        <Pressable
                            onPress={onRetry}
                            style={({ pressed }) => [styles.retryButton, pressed && styles.retryButtonPressed]}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Retry')}
                        >
                            <Text style={styles.retryButtonText}>{translateUiString('Retry')}</Text>
                        </Pressable>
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
                                    style={styles.tidyRow}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${translateUiString('Categorise')} ${tidyCount} ${translateUiString('merchants')}`}
                                >
                                    <Text style={styles.tidyRowText} translate={false}>
                                        {translateUiString('Categorise {count} merchants')
                                            .split('{count}').join(String(tidyCount))}
                                    </Text>
                                    <ChevronRight size={16} color="#6B7280" />
                                </Pressable>
                            ) : null
                        }
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyTitle}>{emptyTitle}</Text>
                                <Text style={styles.emptySubtitle}>{emptySubtitle}</Text>
                            </View>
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
                currencyCode={currencyCode}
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
        paddingTop: 56,
        paddingBottom: 14,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
    },
    headerTitleBlock: {
        flex: 1,
        paddingRight: 12,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    headerSubtitle: {
        marginTop: 2,
        fontSize: 12,
        lineHeight: 16,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    closeButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#1a1a1a',
        alignItems: 'center',
        justifyContent: 'center',
    },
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
    skeletonContainer: {
        padding: 20,
    },
    skeletonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
    },
    skeletonEmoji: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        marginRight: 12,
    },
    skeletonTextBlock: {
        flex: 1,
        gap: 8,
    },
    skeletonLinePrimary: {
        height: 14,
        width: '55%',
        borderRadius: 4,
        backgroundColor: '#1F2937',
    },
    skeletonLineSecondary: {
        height: 10,
        width: '35%',
        borderRadius: 4,
        backgroundColor: '#1A2332',
    },
    skeletonAmount: {
        width: 56,
        height: 14,
        borderRadius: 4,
        backgroundColor: '#1F2937',
        marginLeft: 12,
    },
    errorContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        gap: 16,
    },
    errorText: {
        fontSize: 15,
        color: '#EF4444',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
    },
    retryButton: {
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    retryButtonPressed: {
        opacity: 0.7,
    },
    retryButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    listContent: {
        padding: 20,
        paddingBottom: 40,
        flexGrow: 1,
    },
    activityItem: {
        flexDirection: 'row',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#1a1a1a',
    },
    // Owns the row's vertical padding so the edit tap target spans the full row.
    activityEdit: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
    },
    activityItemPressed: {
        opacity: 0.7,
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
        minWidth: 0,
    },
    activityDescription: {
        fontSize: 15,
        fontWeight: '500',
        color: '#FFFFFF',
        fontFamily: 'Inter_500Medium',
        marginBottom: 2,
    },
    activityMeta: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    activityRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginLeft: 12,
        flexShrink: 0,
    },
    activityAmount: {
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    editAffordanceIcon: {
        opacity: 0.9,
    },
    overflowButton: {
        width: 28,
        height: 28,
        borderRadius: 14,
        marginLeft: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overflowButtonPressed: {
        opacity: 0.7,
        backgroundColor: '#1F2937',
    },
    amountPositive: {
        color: '#10B981',
    },
    amountNegative: {
        color: '#EF4444',
    },
    tidyRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        paddingHorizontal: 14,
        marginBottom: 12,
        borderRadius: 10,
        backgroundColor: '#1A1F2E',
        borderWidth: 1,
        borderColor: '#252B3B',
    },
    tidyRowText: {
        fontSize: 14,
        color: '#D1D5DB',
        fontFamily: 'Inter_500Medium',
    },
    emptyContainer: {
        alignItems: 'center',
        paddingVertical: 60,
        paddingHorizontal: 24,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 6,
        textAlign: 'center',
    },
    emptySubtitle: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 18,
    },
});

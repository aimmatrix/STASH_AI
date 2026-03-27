import { X } from 'lucide-react-native';
import React from 'react';
import {
    ActivityIndicator,
    Dimensions,
    FlatList,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { PieChart } from 'react-native-chart-kit';
import { formatMoney, type CurrencyCode } from '../constants/Currencies';
import { ActivityItem, CategorySpending } from '../hooks/useActivityFeed';

interface ActivityModalProps {
    visible: boolean;
    onClose: () => void;
    activities: ActivityItem[];
    categorySpending: CategorySpending[];
    currencySymbol: string;
    currencyCode: string;
    loading: boolean;
}

const screenWidth = Dimensions.get('window').width;

export function ActivityModal({
    visible,
    onClose,
    activities,
    categorySpending,
    currencySymbol,
    currencyCode,
    loading,
}: ActivityModalProps) {

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
        });
    };

    const renderActivityItem = ({ item }: { item: ActivityItem }) => (
        <View style={styles.activityItem}>
            <View style={styles.activityLeft}>
                <Text style={styles.activityEmoji}>{item.emoji}</Text>
                <View style={styles.activityInfo}>
                    <Text style={styles.activityDescription} numberOfLines={1}>
                        {item.description}
                    </Text>
                    <Text style={styles.activityDate}>{formatDate(item.created_at)}</Text>
                </View>
            </View>
            <Text style={[
                styles.activityAmount,
                item.amount < 0 ? styles.amountNegative : styles.amountPositive
            ]}>
                {item.amount < 0 ? '-' : '+'}{formatMoney(Math.abs(item.amount), currencyCode as CurrencyCode)}
            </Text>
        </View>
    );

    const chartConfig = {
        backgroundGradientFrom: '#111827',
        backgroundGradientTo: '#111827',
        color: (opacity = 1) => `rgba(16, 185, 129, ${opacity})`,
        labelColor: (opacity = 1) => `rgba(255, 255, 255, ${opacity})`,
    };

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
                    <Text style={styles.headerTitle}>Activity Feed</Text>
                    <Pressable onPress={onClose} style={styles.closeButton}>
                        <X color="#FFFFFF" size={24} />
                    </Pressable>
                </View>

                {loading ? (
                    <View style={styles.loadingContainer}>
                        <ActivityIndicator size="large" color="#10B981" />
                        <Text style={styles.loadingText}>Loading activity...</Text>
                    </View>
                ) : (
                    <FlatList
                        data={activities}
                        renderItem={renderActivityItem}
                        keyExtractor={(item) => item.id}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                        ListEmptyComponent={
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No activity in the last 30 days</Text>
                            </View>
                        }
                        ListFooterComponent={
                            categorySpending.length > 0 ? (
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
                                    {/* Legend */}
                                    <View style={styles.legendContainer}>
                                        {categorySpending.map((item, index) => (
                                            <View key={index} style={styles.legendItem}>
                                                <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                                                <Text style={styles.legendText}>{item.name}</Text>
                                                <Text style={styles.legendAmount}>
                                                    {formatMoney(item.amount, currencyCode as CurrencyCode)}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                </View>
                            ) : null
                        }
                    />
                )}
            </View>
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
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    closeButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#1a1a1a',
        alignItems: 'center',
        justifyContent: 'center',
    },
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
    activityAmount: {
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 12,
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

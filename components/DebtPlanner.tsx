import { Flame, Snowflake } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, LayoutAnimation, Platform, ScrollView, StyleSheet, UIManager, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { useCurrency } from '../context/CurrencyContext';
import { useProStatus } from '../context/ProStatusContext';
import { ProGate } from './ProGate';

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

export type DebtStrategy = 'snowball' | 'avalanche';

// One entry of the edge function's payoff_schedule, mapped for display.
// payoff_date and debt_free_date arrive as preformatted "March 2027" strings —
// they are NOT parseable dates and must never go through `new Date()`.
export interface DebtItem {
    id: string;
    name: string;
    balance: number;
    interest_rate: number;
    payoff_date: string;
    months_to_payoff: number;
    total_interest_paid: number;
}

interface PayoffScheduleEntry {
    pot_id: string;
    name: string;
    original_balance: number;
    interest_rate: number;
    payoff_date: string;
    months_to_payoff: number;
    total_interest_paid: number;
}

export const DebtPlanner = () => {
    const { viewerIsPro } = useProStatus();
    const { formatMoney } = useCurrency();
    const [strategy, setStrategy] = useState<DebtStrategy>('snowball');
    const [debts, setDebts] = useState<DebtItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [debtFreeDate, setDebtFreeDate] = useState<string | null>(null);
    // Names of debts that never amortize at their current minimum payment
    // (all_debts_cleared === false from the server). No honest date exists then.
    const [unresolvedDebts, setUnresolvedDebts] = useState<string[]>([]);

    const fetchDebtStrategy = async (currentStrategy: DebtStrategy) => {
        setLoading(true);
        setLoadError(false);
        try {
            const { data, error } = await invokeAuthedFunction('calculate-debt-payoff', {
                body: { strategy: currentStrategy },
            });

            if (error) {
                throw error;
            }
            if (!data || !Array.isArray(data.payoff_schedule)) {
                throw new Error('Unexpected calculate-debt-payoff response shape');
            }

            // payoff_schedule is emitted in chronological payoff order, which is
            // the strategy's priority order — render it as-is.
            const schedule: DebtItem[] = (data.payoff_schedule as PayoffScheduleEntry[]).map(entry => ({
                id: entry.pot_id,
                name: entry.name,
                balance: entry.original_balance,
                interest_rate: entry.interest_rate,
                payoff_date: entry.payoff_date,
                months_to_payoff: entry.months_to_payoff,
                total_interest_paid: entry.total_interest_paid,
            }));

            // Smoothly animate the reordering
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
            setDebts(schedule);
            setDebtFreeDate(data.debt_free_date ?? null);
            setUnresolvedDebts(
                data.all_debts_cleared === false && Array.isArray(data.unresolved_debts)
                    ? data.unresolved_debts
                    : []
            );
        } catch (err) {
            console.warn('[DebtPlanner] Failed to fetch debt strategy', err);
            setDebts([]);
            setDebtFreeDate(null);
            setUnresolvedDebts([]);
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        // Pro gate: the calculate-debt-payoff edge function 402s for free users.
        // Never call it for non-Pro viewers — the AI strategy section is gated below.
        if (!viewerIsPro) {
            setLoading(false);
            return;
        }
        fetchDebtStrategy(strategy);
    }, [strategy, viewerIsPro]);

    const toggleStrategy = (newStrategy: DebtStrategy) => {
        if (newStrategy !== strategy) {
            setStrategy(newStrategy);
        }
    };

    // Free users: the AI strategy optimizer (strategy toggle, projected
    // debt-free date, AI-reordered payoff cards) is Stash Pro. Basic debt
    // tracking (add / edit / view debts) stays free elsewhere.
    if (!viewerIsPro) {
        return (
            <View style={styles.container}>
                <ProGate featureKey="debtPlanner" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Debt Free Date Header */}
            <View style={styles.headerContainer}>
                <Text style={styles.headerSubtitle}>Projected Debt Free Date</Text>
                <Text style={styles.headerTitle}>
                    {loading && !debtFreeDate ? 'Calculating...' : debtFreeDate || '—'}
                </Text>
                {!loading && unresolvedDebts.length > 0 && (
                    <Text style={styles.unresolvedWarning}>
                        {unresolvedDebts.join(', ')} won't be paid off at the current minimum
                        payment — increase the payment to get a projection.
                    </Text>
                )}
            </View>

            {/* Premium Toggle Switch */}
            <View style={styles.toggleContainer}>
                <Pressable
                    onPress={() => toggleStrategy('snowball')}
                    style={[styles.toggleButton, strategy === 'snowball' && styles.toggleActiveSnowball]}
                >
                    <Snowflake size={16} color={strategy === 'snowball' ? '#FFFFFF' : '#888888'} />
                    <Text style={[styles.toggleText, strategy === 'snowball' && styles.toggleTextActive]}>
                        Snowball
                    </Text>
                </Pressable>

                <Pressable
                    onPress={() => toggleStrategy('avalanche')}
                    style={[styles.toggleButton, strategy === 'avalanche' && styles.toggleActiveAvalanche]}
                >
                    <Flame size={16} color={strategy === 'avalanche' ? '#FFFFFF' : '#888888'} />
                    <Text style={[styles.toggleText, strategy === 'avalanche' && styles.toggleTextActive]}>
                        Avalanche
                    </Text>
                </Pressable>
            </View>

            {/* Strategy Description */}
            <Text style={styles.strategyDescription}>
                {strategy === 'snowball'
                    ? "Fastest Wins: Tackling smallest balances first for psychological momentum."
                    : "Most Money Saved: Tackling highest interest rates first to minimize total cost."}
            </Text>

            {/* Debt Cards List */}
            <ScrollView style={styles.listContainer} showsVerticalScrollIndicator={false}>
                {loading && debts.length === 0 ? (
                    <ActivityIndicator color="#10B981" style={{ marginTop: 40 }} />
                ) : loadError ? (
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyStateText}>
                            Couldn't calculate your payoff plan. Check your connection and try again.
                        </Text>
                        <Pressable onPress={() => fetchDebtStrategy(strategy)} style={styles.retryButton}>
                            <Text style={styles.retryButtonText}>Retry</Text>
                        </Pressable>
                    </View>
                ) : debts.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Text style={styles.emptyStateText}>
                            No active debts to plan — add a debt payoff pot to see your strategy.
                        </Text>
                    </View>
                ) : (
                    debts.map((item, index) => (
                        <View key={item.id} style={styles.debtCard}>
                            <View style={styles.rankBadge}>
                                <Text style={styles.rankText}>#{index + 1}</Text>
                            </View>

                            <View style={styles.debtInfo}>
                                <Text style={styles.debtName}>{item.name}</Text>
                                <View style={styles.debtDetailsRow}>
                                    <Text style={styles.debtDetailText}>
                                        Bal: <Text style={styles.debtDetailValue}>{formatMoney(item.balance)}</Text>
                                    </Text>
                                    <Text style={styles.debtDetailDivider}>•</Text>
                                    <Text style={styles.debtDetailText}>
                                        APR: <Text style={styles.debtDetailValue}>{item.interest_rate}%</Text>
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.paymentInfo}>
                                <Text style={styles.paymentLabel}>Paid off</Text>
                                <Text style={styles.paymentValue}>{item.payoff_date}</Text>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
        padding: 16,
    },
    headerContainer: {
        alignItems: 'center',
        marginBottom: 24,
        paddingVertical: 16,
        backgroundColor: '#111111',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#222222',
    },
    headerSubtitle: {
        color: '#888888',
        fontSize: 14,
        textTransform: 'uppercase',
        letterSpacing: 1,
        fontFamily: 'Inter_500Medium',
        marginBottom: 4,
    },
    headerTitle: {
        color: '#10B981',
        fontSize: 28,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    toggleContainer: {
        flexDirection: 'row',
        backgroundColor: '#111111',
        borderRadius: 12,
        padding: 4,
        marginBottom: 16,
    },
    toggleButton: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 8,
        gap: 8,
    },
    toggleActiveSnowball: {
        backgroundColor: '#3B82F6', // Blue for snowball / freeze
    },
    toggleActiveAvalanche: {
        backgroundColor: '#EF4444', // Red for avalanche / fire
    },
    toggleText: {
        color: '#888888',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    toggleTextActive: {
        color: '#FFFFFF',
    },
    strategyDescription: {
        color: '#AAAAAA',
        fontSize: 13,
        textAlign: 'center',
        marginBottom: 24,
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 16,
    },
    listContainer: {
        flex: 1,
    },
    debtCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111111',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    rankBadge: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#222222',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    rankText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    debtInfo: {
        flex: 1,
    },
    debtName: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    debtDetailsRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    debtDetailText: {
        color: '#666666',
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
    },
    debtDetailValue: {
        color: '#AAAAAA',
        fontWeight: '500',
    },
    debtDetailDivider: {
        color: '#444444',
        marginHorizontal: 6,
        fontSize: 12,
    },
    paymentInfo: {
        alignItems: 'flex-end',
        paddingLeft: 12,
        borderLeftWidth: 1,
        borderLeftColor: '#222222',
    },
    paymentLabel: {
        color: '#666666',
        fontSize: 12,
        fontFamily: 'Inter_400Regular',
        marginBottom: 4,
    },
    paymentValue: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    unresolvedWarning: {
        color: '#F59E0B',
        fontSize: 12,
        textAlign: 'center',
        marginTop: 8,
        paddingHorizontal: 16,
        fontFamily: 'Inter_400Regular',
    },
    emptyState: {
        alignItems: 'center',
        paddingVertical: 40,
        paddingHorizontal: 24,
    },
    emptyStateText: {
        color: '#888888',
        fontSize: 14,
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
    },
    retryButton: {
        backgroundColor: '#222222',
        borderRadius: 8,
        paddingVertical: 10,
        paddingHorizontal: 24,
    },
    retryButtonText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
